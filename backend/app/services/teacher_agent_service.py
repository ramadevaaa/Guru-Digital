"""Context-Aware AI Co-Pilot Agent exclusively for Teachers (NOT a student tutor).

Reads live structured teacher data: classes taught, student performance, exam integrity/violations,
ungraded submission backlog, RPS/E-Book inventory, and optional class RAG materials.
"""
from __future__ import annotations

import logging
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.gemini_pool import extract_token_usage, gemini_pool
from app.models.entities import (
    AiUsageLog,
    Assignment,
    AssignmentSubmission,
    Classroom,
    Ebook,
    Enrollment,
    Exam,
    ExamSession,
    LessonPlan,
    PracticeQuiz,
    PracticeQuizAttempt,
    StudentReadProgress,
    TeacherAgentMessage,
    User,
)
from app.services.rag_service import hybrid_search

logger = logging.getLogger(__name__)


def build_teacher_dashboard_stats(db: Session, teacher: User) -> dict[str, Any]:
    """Aggregates real-time statistics across every classroom taught by this teacher."""
    classes = db.query(Classroom).filter(Classroom.teacher_id == teacher.id).all()
    class_ids = [c.id for c in classes]

    ungraded_queue: list[dict[str, Any]] = []
    class_stats: list[dict[str, Any]] = []
    total_students_set: set[int] = set()
    all_exam_scores: list[float] = []
    all_asg_scores: list[float] = []

    for c in classes:
        enrolls = db.query(Enrollment).filter(Enrollment.classroom_id == c.id).all()
        s_ids = [e.student_id for e in enrolls]
        total_students_set.update(s_ids)

        rps_cnt = db.query(LessonPlan).filter(LessonPlan.classroom_id == c.id).count()
        ebooks = db.query(Ebook).filter(Ebook.classroom_id == c.id).all()
        ebook_ids = [e.id for e in ebooks]
        read_cnt = (
            db.query(StudentReadProgress).filter(StudentReadProgress.ebook_id.in_(ebook_ids)).count()
            if ebook_ids
            else 0
        )

        assignments = db.query(Assignment).filter(Assignment.classroom_id == c.id).all()
        c_asg_scores: list[float] = []
        c_ungraded = 0
        for a in assignments:
            subs = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id == a.id).all()
            for sub in subs:
                if sub.score is None:
                    c_ungraded += 1
                    stu = db.get(User, sub.student_id)
                    ungraded_queue.append(
                        {
                            "submission_id": sub.id,
                            "assignment_id": a.id,
                            "assignment_title": a.title,
                            "classroom_id": c.id,
                            "classroom_name": c.name,
                            "student_name": stu.name if stu else f"Siswa #{sub.student_id}",
                            "submitted_at": sub.submitted_at.isoformat(),
                        }
                    )
                else:
                    c_asg_scores.append(float(sub.score))
                    all_asg_scores.append(float(sub.score))

        exams = db.query(Exam).filter(Exam.classroom_id == c.id).all()
        c_exam_scores: list[float] = []
        c_violations = 0
        remedial_students: list[dict[str, Any]] = []
        for ex in exams:
            sessions = db.query(ExamSession).filter(ExamSession.exam_id == ex.id).all()
            for sess in sessions:
                c_violations += sess.violation_count
                if sess.final_score is not None:
                    c_exam_scores.append(float(sess.final_score))
                    all_exam_scores.append(float(sess.final_score))
                    if sess.final_score < 75 or sess.violation_count > 0:
                        stu = db.get(User, sess.student_id)
                        remedial_students.append(
                            {
                                "student_name": stu.name if stu else f"Siswa #{sess.student_id}",
                                "exam_title": ex.title,
                                "score": sess.final_score,
                                "violations": sess.violation_count,
                            }
                        )

        quizzes = db.query(PracticeQuiz).filter(PracticeQuiz.classroom_id == c.id).all()
        quiz_ids = [q.id for q in quizzes]
        q_scores = (
            [a.score for a in db.query(PracticeQuizAttempt).filter(PracticeQuizAttempt.quiz_id.in_(quiz_ids)).all()]
            if quiz_ids
            else []
        )

        class_stats.append(
            {
                "id": c.id,
                "name": c.name,
                "subject": c.subject,
                "level": c.level,
                "grade_phase": c.grade_phase,
                "class_code": c.class_code,
                "banner_color": c.banner_color or "teal",
                "student_count": len(s_ids),
                "rps_count": rps_cnt,
                "ebook_count": len(ebooks),
                "assignment_count": len(assignments),
                "quiz_count": len(quizzes),
                "exam_count": len(exams),
                "ungraded_count": c_ungraded,
                "chapters_read_total": read_cnt,
                "avg_assignment_score": round(sum(c_asg_scores) / len(c_asg_scores), 1) if c_asg_scores else None,
                "avg_quiz_score": round(sum(q_scores) / len(q_scores), 1) if q_scores else None,
                "avg_exam_score": round(sum(c_exam_scores) / len(c_exam_scores), 1) if c_exam_scores else None,
                "exam_violations_total": c_violations,
                "attention_needed": remedial_students[:5],
            }
        )

    return {
        "teacher_name": teacher.name,
        "school_name": teacher.school_name,
        "drive_connected": teacher.drive_connected,
        "drive_email": teacher.drive_email,
        "summary": {
            "total_classes": len(classes),
            "total_students": len(total_students_set),
            "total_rps": db.query(LessonPlan).filter(LessonPlan.teacher_id == teacher.id).count(),
            "total_ebooks": db.query(Ebook).filter(Ebook.teacher_id == teacher.id).count(),
            "total_exams": db.query(Exam).filter(Exam.teacher_id == teacher.id).count(),
            "ungraded_submissions": len(ungraded_queue),
            "avg_exam_score": round(sum(all_exam_scores) / len(all_exam_scores), 1) if all_exam_scores else None,
            "avg_assignment_score": round(sum(all_asg_scores) / len(all_asg_scores), 1) if all_asg_scores else None,
        },
        "classes": class_stats,
        "ungraded_queue": ungraded_queue[:10],
        "class_ids": class_ids,
    }


def _compact_teacher_context(stats: dict[str, Any], focus_classroom_id: Optional[int]) -> str:
    """Formats live teacher metrics into a tight, token-efficient context block."""
    s = stats["summary"]
    lines = [
        f"Guru: {stats['teacher_name']} ({stats['school_name']})",
        f"Ringkasan: {s['total_classes']} kelas, {s['total_students']} siswa unik, {s['total_rps']} RPS/Modul Ajar, "
        f"{s['total_ebooks']} E-Book, {s['total_exams']} Ujian, {s['ungraded_submissions']} tugas belum dinilai.",
    ]
    for c in stats["classes"]:
        if focus_classroom_id is not None and c["id"] != focus_classroom_id:
            continue
        lines.append(
            f"- Kelas {c['name']} ({c['subject']}, {c['grade_phase']}, Kode {c['class_code']}): "
            f"{c['student_count']} siswa, {c['rps_count']} RPS, {c['ebook_count']} E-Book, "
            f"{c['assignment_count']} Tugas ({c['ungraded_count']} belum dinilai), "
            f"Rata2 Tugas={c['avg_assignment_score']}, Rata2 Kuis={c['avg_quiz_score']}, "
            f"Rata2 Ujian={c['avg_exam_score']}, Pelanggaran Ujian={c['exam_violations_total']}x."
        )
        if c["attention_needed"]:
            att = "; ".join(f"{x['student_name']} (Skor {x['score']}, {x['violations']}x pelanggaran)" for x in c["attention_needed"])
            lines.append(f"  Siswa perlu perhatian/remedial: {att}")
    if stats["ungraded_queue"]:
        uq = "; ".join(f"{u['student_name']} - {u['assignment_title']} ({u['classroom_name']})" for u in stats["ungraded_queue"][:5])
        lines.append(f"Antrean tugas belum dinilai: {uq}")
    return "\n".join(lines)


def _detect_mentioned_classroom(message: str, classes: list[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Auto-matches a classroom mentioned naturally by the teacher (by name, subject, or class code)."""
    lower_msg = message.lower()
    best: Optional[tuple[int, dict[str, Any]]] = None
    for c in classes:
        score = 0
        name = (c.get("name") or "").lower().strip()
        subject = (c.get("subject") or "").lower().strip()
        code = (c.get("class_code") or "").lower().strip()
        if name and name in lower_msg:
            score += 10
        if code and code in lower_msg:
            score += 9
        if subject and len(subject) >= 3 and subject in lower_msg:
            score += 6
        for token in name.split():
            if len(token) >= 3 and token in lower_msg:
                score += 2
        if score > 0 and (best is None or score > best[0]):
            best = (score, c)
    return best[1] if best else None


def ask_teacher_agent(
    db: Session,
    *,
    teacher: User,
    message: str,
    classroom_id: Optional[int] = None,
) -> dict[str, Any]:
    """Runs the general context-aware Teacher Co-Pilot Agent (no manual class picker required)."""
    clean_msg = message.strip()[:1200]
    if not clean_msg:
        return {"answer": "Tulis instruksi atau pertanyaan yang ingin kubantu terkait kelas atau perangkat ajarmu.", "suggested_action": None}

    stats = build_teacher_dashboard_stats(db, teacher)
    # Auto-detect mentioned class from message when UI omits classroom_id
    detected_class = None
    if classroom_id is None:
        detected_class = _detect_mentioned_classroom(clean_msg, stats["classes"])
    effective_rag_cid = classroom_id if classroom_id is not None else (detected_class["id"] if detected_class else None)

    db.add(TeacherAgentMessage(teacher_id=teacher.id, classroom_id=effective_rag_cid, role="user", content=clean_msg))
    db.flush()

    # Always include ALL teacher classes in general mode (classroom_id is None)
    ctx_block = _compact_teacher_context(stats, classroom_id)

    # Pull top-3 RAG snippets automatically when a specific class is mentioned or specified
    rag_block = ""
    if effective_rag_cid is not None:
        hits = hybrid_search(db, classroom_id=effective_rag_cid, query=clean_msg, top_k=3)
        if hits:
            rag_block = "\n[MATERI REFERENSI KELAS]\n" + "\n".join(
                f"- ({h['doc_title']}, Hal. {h['page_number']}): {h['text'][:240]}" for h in hits
            )

    history = (
        db.query(TeacherAgentMessage)
        .filter(TeacherAgentMessage.teacher_id == teacher.id)
        .order_by(TeacherAgentMessage.id.desc())
        .limit(6)
        .all()
    )
    hist_text = "\n".join(f"{m.role}: {m.content[:220]}" for m in reversed(history[1:]))

    system_inst = (
        "Kamu adalah AI Asisten Guru pribadi di platform Guru Digital (Kurikulum Merdeka Indonesia). "
        "Kamu otomatis memahami seluruh kelas yang diajar guru ini. Tugasmu membantu guru: menganalisis performa & remedial siswa berdasarkan [DATA_KELAS_GURU], "
        "menyusun draf pengumuman kelas, merancang rubrik penilaian, membuat ide LKPD/soal latihan, dan menyiapkan strategi mengajar.\n"
        "ATURAN:\n"
        "1. Bahasa Indonesia sopan, lugas, bebas jargon teknis, langsung bisa dipakai guru.\n"
        "2. Jika membahas data kelas/siswa/nilai, WAJIB hanya merujuk [DATA_KELAS_GURU]. Jangan mengarang nama siswa atau angka nilai.\n"
        "3. Jika guru meminta draf pengumuman kelas, tulis teks pengumuman yang siap langsung diposting.\n"
        "4. Ringkas, terstruktur dengan poin bernomor yang rapi."
    )
    prompt = f"[DATA_KELAS_GURU]\n{ctx_block}{rag_block}\n\n[RIWAYAT]\n{hist_text}\n\n[PERMINTAAN GURU]\n{clean_msg}"

    try:
        from google.genai import types

        def _call(client):
            return client.models.generate_content(
                model=settings.AI_MODEL_LITE,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_inst,
                    temperature=0.4,
                    max_output_tokens=650,
                ),
            )

        resp, slot = gemini_pool.execute(_call)
        inp_tok, out_tok = extract_token_usage(resp)
        answer = (resp.text or "").strip() or "Maaf, saya belum bisa menyusun respons."
        db.add(
            AiUsageLog(
                user_id=teacher.id,
                classroom_id=effective_rag_cid,
                feature="teacher_agent",
                model=settings.AI_MODEL_LITE,
                key_slot=slot,
                prompt_tokens=inp_tok,
                output_tokens=out_tok,
            )
        )
    except Exception as exc:
        logger.warning("Teacher agent fallback: %s", exc)
        answer = f"Ringkasan konteks kelas Anda saat ini:\n{ctx_block}\n\n(AI sedang dalam mode fallback offline; coba lagi beberapa saat lagi.)"

    # Offer 1-click "Post to Forum" action if teacher asked for an announcement draft
    suggested_action = None
    lower_q = clean_msg.lower()
    if any(k in lower_q for k in ("pengumuman", "umumkan", "info ke kelas", "pesan ke siswa", "ingatkan siswa")):
        target_cls = (
            next((c for c in stats["classes"] if c["id"] == classroom_id), None)
            if classroom_id is not None
            else (detected_class or (stats["classes"][0] if stats["classes"] else None))
        )
        if target_cls:
            suggested_action = {
                "type": "post_announcement",
                "label": f"Posting sebagai Pengumuman ke Forum {target_cls['name']}",
                "classroom_id": target_cls["id"],
                "classroom_name": target_cls["name"],
                "content": answer,
            }

    db.add(
        TeacherAgentMessage(
            teacher_id=teacher.id,
            classroom_id=effective_rag_cid,
            role="assistant",
            content=answer,
            suggested_action_json=suggested_action,
        )
    )
    db.commit()
    return {
        "answer": answer,
        "suggested_action": suggested_action,
        "detected_classroom": (
            {"id": detected_class["id"], "name": detected_class["name"]}
            if detected_class
            else None
        ),
    }
