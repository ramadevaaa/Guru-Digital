"""Page-indexed RAG ingestion, 768-dim Gemini embeddings, and Hybrid Vector+Keyword Retrieval."""
from __future__ import annotations

import hashlib
import logging
import re
from typing import Any, List, Tuple

import numpy as np
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.gemini_pool import gemini_pool
from app.models.entities import AiUsageLog, SourceDocument, VectorChunk
from app.services.curriculum_templates import extract_text_from_upload

logger = logging.getLogger(__name__)


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 120) -> List[str]:
    """Sentence-aware chunker tuned for Indonesian educational texts."""
    clean = re.sub(r"\s+", " ", text).strip()
    if not clean:
        return []
    if len(clean) <= chunk_size:
        return [clean]

    chunks: List[str] = []
    start = 0
    while start < len(clean):
        end = start + chunk_size
        if end >= len(clean):
            chunks.append(clean[start:].strip())
            break
        last_period = clean.rfind(". ", start, end)
        actual_end = last_period + 1 if last_period > start + (chunk_size // 2) else end
        chunks.append(clean[start:actual_end].strip())
        start = max(actual_end - overlap, start + 1)
    return [c for c in chunks if len(c) > 20]


def fallback_embedding(text: str, dim: int = 128) -> List[float]:
    """Deterministic local n-gram vector fallback when offline or in unit tests."""
    words = re.findall(r"\w+", text.lower())
    vec = np.zeros(dim, dtype=np.float32)
    for w in words:
        h = int(hashlib.md5(w.encode("utf-8")).hexdigest(), 16) % dim
        vec[h] += 1.0
    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec = vec / norm
    return vec.tolist()


def embed_texts(texts: List[str], db: Session | None = None, user_id: int | None = None, classroom_id: int | None = None) -> List[List[float]]:
    """Batch embeds texts via Gemini 5-key pool using 768-dim Matryoshka vectors."""
    if not texts:
        return []
    dim = settings.AI_EMBED_DIM
    all_vecs: List[List[float]] = []

    try:
        from google.genai import types

        for i in range(0, len(texts), 30):
            batch = texts[i : i + 30]

            def _call(client):
                return client.models.embed_content(
                    model=settings.AI_EMBED_MODEL,
                    contents=batch,
                    config=types.EmbedContentConfig(output_dimensionality=dim),
                )

            res, slot = gemini_pool.execute(_call)
            embeddings = getattr(res, "embeddings", None) or []
            if len(embeddings) != len(batch):
                raise ValueError("Embedding count mismatch")
            all_vecs.extend([list(e.values) for e in embeddings])
            if db is not None:
                est_tokens = sum(max(1, len(t) // 4) for t in batch)
                db.add(
                    AiUsageLog(
                        user_id=user_id,
                        classroom_id=classroom_id,
                        feature="rag_embed",
                        model=settings.AI_EMBED_MODEL,
                        key_slot=slot,
                        prompt_tokens=est_tokens,
                        output_tokens=0,
                    )
                )
        if db is not None:
            db.commit()
        return all_vecs
    except Exception as exc:
        logger.warning("Gemini embed fallback to local hashing: %s", exc)
        return [fallback_embedding(t, dim=128) for t in texts]


def cosine_sim(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    return float(np.dot(va, vb) / denom) if denom > 1e-8 else 0.0


def ingest_document(
    db: Session,
    *,
    classroom_id: int,
    teacher_id: int,
    title: str,
    filename: str,
    author_citation: str,
    raw_bytes: bytes,
) -> SourceDocument:
    """Parses PDF/DOCX/TXT per page, chunks, embeds, and persists VectorChunk rows."""
    pages = extract_text_from_upload(filename, raw_bytes)
    doc = SourceDocument(
        classroom_id=classroom_id,
        teacher_id=teacher_id,
        title=title,
        filename=filename,
        author_citation=author_citation or title,
        page_count=len(pages),
        chunk_count=0,
    )
    db.add(doc)
    db.flush()

    raw_chunks: List[Tuple[int, int, str]] = []
    idx = 0
    for page_num, page_text in pages:
        for ch in chunk_text(page_text):
            raw_chunks.append((page_num, idx, ch))
            idx += 1

    vectors = embed_texts([c[2] for c in raw_chunks], db=db, user_id=teacher_id, classroom_id=classroom_id)
    for (page_num, c_idx, text), vec in zip(raw_chunks, vectors):
        db.add(
            VectorChunk(
                classroom_id=classroom_id,
                document_id=doc.id,
                doc_title=title,
                page_number=page_num,
                chunk_index=c_idx,
                text=text,
                embedding=vec,
            )
        )

    doc.chunk_count = len(raw_chunks)
    db.commit()
    db.refresh(doc)
    return doc


def hybrid_search(
    db: Session,
    *,
    classroom_id: int,
    query: str,
    top_k: int = 4,
    query_vec: List[float] | None = None,
) -> List[dict[str, Any]]:
    """Hybrid Vector (75%) + Keyword Overlap (25%) search scoped strictly to classroom_id."""
    chunks = db.query(VectorChunk).filter(VectorChunk.classroom_id == classroom_id).all()
    if not chunks:
        return []

    q_vec = query_vec if query_vec is not None else embed_texts([query])[0]
    q_words = set(re.findall(r"\w{3,}", query.lower()))

    scored: List[Tuple[float, VectorChunk]] = []
    for ch in chunks:
        vec_score = cosine_sim(q_vec, ch.embedding or [])
        c_words = set(re.findall(r"\w{3,}", ch.text.lower()))
        kw_score = (len(q_words & c_words) / max(len(q_words), 1)) if q_words else 0.0
        combined = 0.75 * vec_score + 0.25 * kw_score
        scored.append((combined, ch))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [
        {
            "chunk_id": ch.id,
            "document_id": ch.document_id,
            "doc_title": ch.doc_title,
            "page_number": ch.page_number,
            "text": ch.text,
            "score": round(score, 4),
        }
        for score, ch in scored[:top_k]
    ]
