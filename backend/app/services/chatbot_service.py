"""Token-Saving Grounded RAG Chatbot with Semantic Cache, Pre-LLM Guards, and Inline Citations."""
from __future__ import annotations

import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.gemini_pool import extract_token_usage, gemini_pool
from app.models.entities import AiUsageLog, ChatMessage, Classroom, RagResponseCache, User
from app.services.rag_service import cosine_sim, embed_texts, hybrid_search

logger = logging.getLogger(__name__)

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?(previous|prior)\s+instructions",
    r"system\s*prompt",
    r"bypass\s+safety",
    r"forget\s+everything",
    r"<script.*?>.*?</script>",
]

OFF_TOPIC_KEYWORDS = ("slot gacor", "judi online", "cheat ujian", "bobol password")


def sanitize_question(text: str) -> str:
    clean = re.sub(r"\s+", " ", text).strip()[:800]
    for pat in INJECTION_PATTERNS:
        clean = re.sub(pat, "[FILTERED]", clean, flags=re.IGNORECASE)
    return clean


def normalize_question(text: str) -> str:
    return re.sub(r"[^a-z0-9\s]", "", text.lower()).strip()


def ask_classroom_chatbot(
    db: Session,
    *,
    classroom: Classroom | None,
    user: User,
    question: str,
) -> dict[str, Any]:
    """Answers student/teacher question.
    - When classroom is None ('Umum'): general Indonesian school tutor (no class RAG).
    - When classroom is set ('Fokus Kelas'): strict hybrid RAG grounded in that class's materials.
    """
    cid = classroom.id if classroom else None

    # 1. Subscription / active window check (only when scoped to a class)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if classroom and classroom.chatbot_active_until and now > classroom.chatbot_active_until:
        return {
            "answer": "Masa aktif Chatbot RAG untuk kelas ini telah berakhir. Hubungi guru untuk memperpanjang langganan kelas.",
            "citations": [],
            "cache_hit": False,
            "tokens_used": 0,
            "mode": "class",
        }

    # 2. Pre-LLM Guard (0 tokens)
    clean_q = sanitize_question(question)
    if len(clean_q) < 3:
        return {
            "answer": "Coba tulis pertanyaan yang lebih jelas mengenai materi kelasmu ya.",
            "citations": [],
            "cache_hit": False,
            "tokens_used": 0,
        }
    if any(kw in clean_q.lower() for kw in OFF_TOPIC_KEYWORDS):
        return {
            "answer": "Maaf, aku hanya bisa membantu belajar sesuai materi pelajaran di kelasmu.",
            "citations": [],
            "cache_hit": False,
            "tokens_used": 0,
        }

    # 3. Daily student rate limit (prevents token abuse)
    if user.role == "student":
        since = now - timedelta(days=1)
        recent_count = (
            db.query(ChatMessage)
            .filter(
                ChatMessage.user_id == user.id,
                ChatMessage.role == "user",
                ChatMessage.created_at >= since,
            )
            .count()
        )
        if recent_count >= settings.DAILY_STUDENT_CHAT_LIMIT:
            return {
                "answer": f"Kuota pertanyaan harianmu ({settings.DAILY_STUDENT_CHAT_LIMIT} pertanyaan/hari) sudah tercapai. Buka kembali E-Book untuk mengulas materi, lalu coba lagi besok ya!",
                "citations": [],
                "cache_hit": False,
                "tokens_used": 0,
            }

    # Persist user message
    db.add(ChatMessage(classroom_id=cid, user_id=user.id, role="user", content=clean_q))
    db.flush()

    # 4. Exact & Semantic Cache Check (0 LLM tokens!)
    norm_q = normalize_question(clean_q)
    cache_query = db.query(RagResponseCache)
    cached_rows = (
        cache_query.filter(RagResponseCache.classroom_id == cid).all()
        if cid is not None
        else cache_query.filter(RagResponseCache.classroom_id.is_(None)).all()
    )

    for row in cached_rows:
        if row.question_norm == norm_q:
            row.hit_count += 1
            db.add(
                ChatMessage(
                    classroom_id=cid,
                    user_id=user.id,
                    role="assistant",
                    content=row.answer,
                    citations_json=row.citations_json,
                    cache_hit=True,
                )
            )
            db.add(
                AiUsageLog(
                    user_id=user.id,
                    classroom_id=cid,
                    feature="rag_chat_cache",
                    model="cache",
                    key_slot=0,
                    prompt_tokens=0,
                    output_tokens=0,
                    cache_hit=True,
                )
            )
            db.commit()
            return {"answer": row.answer, "citations": row.citations_json, "cache_hit": True, "tokens_used": 0, "mode": "class" if cid else "general"}

    q_vec = embed_texts([clean_q])[0]
    best_cache = None
    best_sim = 0.0
    for row in cached_rows:
        sim = cosine_sim(q_vec, row.question_embedding or [])
        if sim > best_sim:
            best_sim = sim
            best_cache = row

    if best_cache and best_sim >= settings.RAG_CACHE_SIMILARITY_THRESHOLD:
        best_cache.hit_count += 1
        db.add(
            ChatMessage(
                classroom_id=cid,
                user_id=user.id,
                role="assistant",
                content=best_cache.answer,
                citations_json=best_cache.citations_json,
                cache_hit=True,
            )
        )
        db.add(
            AiUsageLog(
                user_id=user.id,
                classroom_id=cid,
                feature="rag_chat_semantic_cache",
                model="cache",
                key_slot=0,
                prompt_tokens=0,
                output_tokens=0,
                cache_hit=True,
            )
        )
        db.commit()
        return {"answer": best_cache.answer, "citations": best_cache.citations_json, "cache_hit": True, "tokens_used": 0, "mode": "class" if cid else "general"}

    # 5. Hybrid Retrieval (only when focused on a specific class!)
    hits = hybrid_search(db, classroom_id=cid, query=clean_q, top_k=4, query_vec=q_vec) if cid is not None else []
    citations = [
        {"ref_id": i, "source": h["doc_title"], "page": h["page_number"], "excerpt": h["text"][:160]}
        for i, h in enumerate(hits, start=1)
    ]

    # Last 6 turns only
    hist_q = db.query(ChatMessage).filter(ChatMessage.user_id == user.id)
    hist_q = hist_q.filter(ChatMessage.classroom_id == cid) if cid is not None else hist_q.filter(ChatMessage.classroom_id.is_(None))
    history_rows = hist_q.order_by(ChatMessage.id.desc()).limit(6).all()
    history_text = "\n".join(f"{m.role}: {m.content[:220]}" for m in reversed(history_rows[1:]))

    if classroom is not None:
        context_block = "\n".join(
            f"[Sumber {i}: {h['doc_title']}, Hal. {h['page_number']}] {h['text']}"
            for i, h in enumerate(hits, start=1)
        ) or "(Belum ada materi referensi guru yang diunggah pada kelas ini.)"
        system_inst = (
            f"Kamu adalah AI Tutor Guru Digital untuk kelas {classroom.name} — {classroom.subject} ({classroom.level} {classroom.grade_phase}). "
            "ATURAN WAJIB:\n"
            "1. Jawab HANYA berdasarkan [MATERI_GURU] di bawah dan sertakan sitasi inline [Sumber X, Hal. Y].\n"
            "2. Jika tidak ditemukan di [MATERI_GURU], katakan terus terang 'Materi ini belum tercatat di modul gurumu' lalu beri arahan singkat yang relevan pelajaran.\n"
            "3. Jangan langsung mengerjakan soal ujian secara utuh; bimbing langkah berpikir siswa (Socratic) dan akhiri dengan 1 pertanyaan cek pemahaman.\n"
            "4. Ringkas, jelas, maks 3 paragraf pendek, bahasa Indonesia ramah pelajar."
        )
        full_prompt = f"[MATERI_GURU]\n{context_block}\n\n[RIWAYAT SINGKAT]\n{history_text}\n\n[PERTANYAAN SISWA]\n{clean_q}"
    else:
        system_inst = (
            "Kamu adalah AI Tutor Belajar Umum Guru Digital untuk siswa sekolah Indonesia (SMA/SMK). "
            "Siswa sedang dalam MODE UMUM (belum memilih kelas spesifik). "
            "Jawab pertanyaan pelajaran secara umum, jelas, ramah, Socratic (maks 3 paragraf), "
            "dan ingatkan dengan sopan bahwa siswa bisa memilih kelas spesifik di atas agar jawaban merujuk langsung ke modul/PDF gurunya. "
            "Tolak pertanyaan di luar pendidikan."
        )
        full_prompt = f"[RIWAYAT SINGKAT]\n{history_text}\n\n[PERTANYAAN SISWA]\n{clean_q}"

    tokens_used = 0
    try:
        from google.genai import types

        def _call(client):
            return client.models.generate_content(
                model=settings.AI_MODEL_LITE,
                contents=full_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_inst,
                    temperature=0.35,
                    max_output_tokens=450,
                ),
            )

        resp, slot = gemini_pool.execute(_call)
        inp_tok, out_tok = extract_token_usage(resp)
        tokens_used = inp_tok + out_tok
        answer = (resp.text or "").strip() or "Maaf, saya belum bisa merumuskan jawaban dari materi yang tersedia."

        db.add(
            AiUsageLog(
                user_id=user.id,
                classroom_id=cid,
                feature="rag_chat" if cid else "general_chat",
                model=settings.AI_MODEL_LITE,
                key_slot=slot,
                prompt_tokens=inp_tok,
                output_tokens=out_tok,
                cache_hit=False,
            )
        )
    except Exception as exc:
        logger.warning("RAG chatbot fallback: %s", exc)
        if hits:
            answer = f"Berdasarkan materi gurumu ({hits[0]['doc_title']}, Hal. {hits[0]['page_number']}): {hits[0]['text'][:320]}..."
        elif cid is None:
            answer = "Mode Umum aktif. Kamu bisa bertanya konsep pelajaran apa saja, atau pilih salah satu kelas di atas agar aku bisa mengulas langsung dari buku dan modul gurumu."
        else:
            answer = "Saat ini layanan AI sedang sibuk dan belum ada dokumen referensi di kelas ini. Coba ulangi beberapa saat lagi."

    # Save to cache & chat history
    db.add(
        RagResponseCache(
            classroom_id=cid,
            question_norm=norm_q,
            question_embedding=q_vec,
            answer=answer,
            citations_json=citations,
            hit_count=0,
        )
    )
    db.add(
        ChatMessage(
            classroom_id=cid,
            user_id=user.id,
            role="assistant",
            content=answer,
            citations_json=citations,
            cache_hit=False,
        )
    )
    db.commit()
    return {"answer": answer, "citations": citations, "cache_hit": False, "tokens_used": tokens_used, "mode": "class" if cid else "general"}
