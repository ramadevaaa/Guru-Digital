"""Anti-Cheat Exam Engine: deterministic shuffling, violation penalties, auto-lock, and auto-grading."""
from __future__ import annotations

import json
import logging
import random
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, List

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.gemini_pool import extract_token_usage, gemini_pool
from app.models.entities import AiUsageLog, Exam, ExamSession, ExamViolation
from app.services.curriculum_templates import _strip_json_fences
from app.services.rag_service import hybrid_search

logger = logging.getLogger(__name__)
GRACE = timedelta(seconds=60)


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def make_exam_code() -> str:
    return "EXM-" + secrets.token_hex(3).upper()


def prepare_questions_for_session(exam: Exam, session: ExamSession) -> List[dict[str, Any]]:
    """Returns student-safe questions (without answer keys) deterministically shuffled per session."""
    qs = [dict(q) for q in (exam.questions_json or [])]
    if exam.shuffle_questions and qs:
        rng = random.Random(session.session_token)
        rng.shuffle(qs)
    sanitized = []
    for q in qs:
        sanitized.append(
            {
                "id": q.get("id"),
                "kind": q.get("kind", "mcq"),
                "prompt": q.get("prompt", ""),
                "options": q.get("options", []),
                "points": float(q.get("points", 10)),
            }
        )
    return sanitized


def record_violation(
    db: Session,
    *,
    exam: Exam,
    session: ExamSession,
    event_type: str,
    detail: str = "",
) -> dict[str, Any]:
    """Logs an anti-cheat violation, applies penalty points, and locks session if threshold exceeded."""
    if session.status in ("SUBMITTED", "GRADED"):
        return {"status": session.status, "violation_count": session.violation_count, "penalty_points": session.penalty_points}

    db.add(ExamViolation(session_id=session.id, event_type=event_type, detail=detail[:240]))
    session.violation_count += 1
    session.penalty_points = round(session.violation_count * float(exam.penalty_per_violation), 2)

    if session.violation_count >= exam.max_violations_before_lock:
        session.status = "LOCKED"

    db.commit()
    db.refresh(session)
    return {
        "status": session.status,
        "violation_count": session.violation_count,
        "max_violations": exam.max_violations_before_lock,
        "penalty_points": session.penalty_points,
        "locked": session.status == "LOCKED",
    }


def grade_and_submit_session(db: Session, *, exam: Exam, session: ExamSession) -> ExamSession:
    """Auto-grades MCQ answers and applies anti-cheat penalty deduction (clamped at 0)."""
    answers = session.answers_json or {}
    total_pts = 0.0
    earned_pts = 0.0
    has_essay = False

    for q in exam.questions_json or []:
        pts = float(q.get("points", 10))
        total_pts += pts
        qid = str(q.get("id"))
        if q.get("kind", "mcq") == "mcq":
            chosen = answers.get(qid)
            if chosen is not None and int(chosen) == int(q.get("correct_index", -1)):
                earned_pts += pts
        else:
            has_essay = True
            # Simple length heuristic for prototype preview; teacher can override
            if isinstance(answers.get(qid), str) and len(answers[qid].strip()) >= 20:
                earned_pts += pts * 0.7

    raw_pct = round((earned_pts / total_pts) * 100.0, 1) if total_pts > 0 else 0.0
    final_pct = round(max(0.0, raw_pct - float(session.penalty_points or 0.0)), 1)

    session.raw_score = raw_pct
    session.final_score = final_pct
    session.submitted_at = utcnow()
    session.status = "SUBMITTED" if has_essay else "GRADED"
    db.commit()
    db.refresh(session)
    return session


def settle_if_expired(db: Session, *, exam: Exam, session: ExamSession) -> bool:
    if session.status != "IN_PROGRESS":
        return False
    deadline = session.started_at + timedelta(minutes=exam.duration_minutes) + GRACE
    if utcnow() > deadline:
        grade_and_submit_session(db, exam=exam, session=session)
        return True
    return False


def generate_exam_questions_with_ai(
    db: Session,
    *,
    classroom_id: int,
    user_id: int,
    topic: str,
    mcq_count: int = 5,
    essay_count: int = 1,
) -> List[dict[str, Any]]:
    """Generates RAG-grounded exam questions using Gemini Flash."""
    hits = hybrid_search(db, classroom_id=classroom_id, query=topic, top_k=4)
    context = "\n".join(f"[{h['doc_title']} Hal.{h['page_number']}] {h['text']}" for h in hits) or topic

    prompt = (
        f"Buat {mcq_count} soal pilihan ganda (4 opsi) dan {essay_count} soal uraian HOTS berbahasa Indonesia "
        f"tentang '{topic}' berdasarkan materi berikut:\n{context[:2500]}\n"
        "Kembalikan HANYA JSON array valid dengan format:\n"
        '[{"id":"q1","kind":"mcq","prompt":"...","options":["...","...","...","..."],"correct_index":0,"points":15},'
        '{"id":"q_essay","kind":"essay","prompt":"...","points":25}]'
    )
    try:
        from google.genai import types

        def _call(client):
            return client.models.generate_content(
                model=settings.AI_MODEL_STANDARD,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.4,
                    max_output_tokens=2000,
                    response_mime_type="application/json",
                ),
            )

        resp, slot = gemini_pool.execute(_call)
        inp_tok, out_tok = extract_token_usage(resp)
        db.add(
            AiUsageLog(
                user_id=user_id,
                classroom_id=classroom_id,
                feature="generate_exam_questions",
                model=settings.AI_MODEL_STANDARD,
                key_slot=slot,
                prompt_tokens=inp_tok,
                output_tokens=out_tok,
            )
        )
        db.commit()
        qs = json.loads(_strip_json_fences(resp.text or "[]"))
        if isinstance(qs, list) and qs:
            return qs
    except Exception as exc:
        logger.warning("Exam AI generator fallback: %s", exc)

    fallback = [
        {
            "id": f"q{i}",
            "kind": "mcq",
            "prompt": f"Manakah pernyataan yang paling tepat mengenai konsep {topic} (Butir {i})?",
            "options": [
                f"Penerapan sistematis prinsip {topic} sesuai tujuan pembelajaran",
                "Mengabaikan struktur dan data pendukung",
                "Menyalin hasil tanpa analisis",
                "Tidak berkaitan dengan konteks materi",
            ],
            "correct_index": 0,
            "points": 15,
        }
        for i in range(1, mcq_count + 1)
    ]
    if essay_count > 0:
        fallback.append(
            {
                "id": "q_essay_1",
                "kind": "essay",
                "prompt": f"Jelaskan dengan bahasamu sendiri bagaimana {topic} dapat diterapkan untuk memecahkan masalah nyata di sekolah atau industri!",
                "points": 25,
            }
        )
    return fallback
