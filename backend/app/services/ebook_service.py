"""Chapter-by-Chapter Grounded Textbook (E-Book) Generator with Kurikulum Merdeka Design Blocks.

Features:
- 3 Book Design Styles: kurikulum_merdeka | akademik_klasik | modul_smk_tech
- Pedagogical boxes: Tujuan Pembelajaran, Peta Konsep (Mermaid), Apersepsi, Tahukah Kamu,
  Studi Kasus, Aktivitas LKPD, Rangkuman, Mini-Quiz Interaktif, Glosarium, Sitasi Wajib.
- Rolling 3-sentence chapter summary to save tokens across sequential chapters.
- Optional teacher-approved AI Hero Illustration via gemini-2.5-flash-image + OCR NO_TEXT check.
"""
from __future__ import annotations

import json
import logging
import re
import uuid
from pathlib import Path
from typing import Any, List, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.gemini_pool import extract_token_usage, gemini_pool
from app.models.entities import AiUsageLog, Ebook, EbookChapter, LessonPlan
from app.services.curriculum_templates import _strip_json_fences
from app.services.rag_service import hybrid_search

logger = logging.getLogger(__name__)

BOOK_STYLES = {
    "kurikulum_merdeka": {
        "name": "Kurikulum Merdeka (Modern Ceria)",
        "description": "Gaya buku teks resmi Kemendikbud: pita bab berwarna, kotak Tahukah Kamu, Peta Konsep, Aktivitas LKPD, dan tipografi modern ramah siswa.",
    },
    "akademik_klasik": {
        "name": "Buku Teks Akademik / Editorial",
        "description": "Gaya buku ajar universitas & penerbit klasik: kertas hangat, serif editorial, sitasi catatan kaki formal, dan struktur analitis.",
    },
    "modul_smk_tech": {
        "name": "Modul Praktikum SMK / Industri",
        "description": "Gaya modul teknis & vokasi: kartu blueprint modern, langkah kerja bernomor, kotak tips industri, dan checklist praktikum.",
    },
}


def build_outline_from_lesson_plan(lesson_plan: Optional[LessonPlan], title: str, chapters_count: int = 4) -> list[dict[str, Any]]:
    """Derives an editable chapter outline directly from a LessonPlan (0 AI tokens!)."""
    if lesson_plan and isinstance(lesson_plan.content_json, dict):
        meetings = (
            lesson_plan.content_json.get("komponen_inti", {}).get("pertemuan")
            or lesson_plan.content_json.get("pertemuan")
            or []
        )
        if meetings:
            return [
                {
                    "chapter_number": idx,
                    "title": m.get("judul_pertemuan") or f"Bab {idx}: {lesson_plan.topic}",
                    "focus": m.get("inti") or m.get("bahan_kajian") or lesson_plan.topic,
                }
                for idx, m in enumerate(meetings, start=1)
            ]

    return [
        {
            "chapter_number": i,
            "title": f"Bab {i}: {title} — Bagian {i}",
            "focus": f"Pembahasan terstruktur bagian {i} mengenai {title}.",
        }
        for i in range(1, chapters_count + 1)
    ]


def _fallback_chapter_content(chapter_number: int, chapter_title: str, focus: str, hits: List[dict]) -> dict[str, Any]:
    citations = [
        {"ref_id": idx, "source": h["doc_title"], "page": h["page_number"], "excerpt": h["text"][:160]}
        for idx, h in enumerate(hits, start=1)
    ]
    ref_tag = " [REF:1]" if citations else ""
    return {
        "learning_objectives": [
            f"Memahami konsep utama pada {chapter_title}.",
            f"Menganalisis penerapan {focus} dalam studi kasus nyata.",
            "Menyelesaikan latihan mandiri dan refleksi pemahaman bab.",
        ],
        "apersepsi": f"Pernahkah kamu melihat bagaimana {chapter_title} bekerja di sekitar kita? Pada bab ini kita akan membedahnya langkah demi langkah.",
        "concept_map_mermaid": (
            f"flowchart TD\n"
            f"  A[\"{chapter_title}\"] --> B[\"Konsep Dasar\"]\n"
            f"  A --> C[\"Penerapan Nyata\"]\n"
            f"  B --> D[\"Analisis & Evaluasi\"]\n"
            f"  C --> D"
        ),
        "sections": [
            {
                "heading": f"{chapter_number}.1 Konsep Inti dan Landasan",
                "paragraphs": [
                    f"{chapter_title} merupakan fondasi penting dalam memahami {focus}.{ref_tag}",
                    hits[0]["text"] if hits else f"Materi ini disusun bertahap agar siswa mudah mengaitkan teori dengan praktik sehari-hari.",
                ],
                "key_points": [
                    f"Definisi operasional {chapter_title}",
                    "Komponen utama dan hubungan antar elemen",
                    "Kesalahan umum yang perlu dihindari",
                ],
            },
            {
                "heading": f"{chapter_number}.2 Penerapan dan Contoh Terstruktur",
                "paragraphs": [
                    f"Dalam praktik di sekolah maupun industri, {focus} diterapkan secara sistematis untuk memecahkan masalah nyata.{ref_tag}",
                    hits[1]["text"] if len(hits) > 1 else "Langkah implementasi dimulai dari identifikasi masalah, perancangan, hingga evaluasi hasil.",
                ],
                "key_points": [
                    "Tahap identifikasi kebutuhan",
                    "Langkah implementasi terukur",
                    "Evaluasi hasil dan perbaikan",
                ],
            },
        ],
        "did_you_know": f"Tahukah kamu? Penguasaan {chapter_title} menjadi salah satu kompetensi yang paling banyak dicari di proyek nyata dan asesmen modern.",
        "case_study": {
            "title": f"Studi Kasus: Penerapan {chapter_title}",
            "scenario": f"Sebuah tim siswa diminta merancang solusi sederhana menggunakan prinsip {focus} dalam waktu 1 minggu.",
            "discussion_prompt": "Langkah pertama apa yang paling krusial sebelum mulai mengeksekusi solusi?",
        },
        "activity_lkpd": {
            "title": f"Aktivitas Mandiri / Diskusi Bab {chapter_number}",
            "steps": [
                "Baca kembali bagian konsep inti dan peta konsep di atas.",
                "Diskusikan bersama teman sebangku 2 contoh penerapan nyata di lingkungan sekolah.",
                "Tuliskan ringkasan 1 paragraf menggunakan bahasamu sendiri.",
            ],
        },
        "summary": f"Bab {chapter_number} membahas konsep dasar, peta pemikiran, dan penerapan nyata dari {chapter_title}.",
        "mini_quiz": [
            {
                "question": f"Apa tujuan utama mempelajari {chapter_title} pada bab ini?",
                "options": [
                    "Memahami konsep inti dan menerapkannya pada masalah nyata",
                    "Menghafal istilah tanpa memahami konteks",
                    "Mengabaikan referensi sumber belajar",
                    "Menghindari praktik dan evaluasi",
                ],
                "correct_index": 0,
                "explanation": "Pembelajaran Kurikulum Merdeka menekankan pemahaman bermakna dan penerapan nyata.",
            }
        ],
        "glossary": [{"term": chapter_title, "definition": f"Pokok bahasan utama pada Bab {chapter_number}."}],
        "citations": citations,
        "rolling_summary": f"Bab {chapter_number} memperkenalkan {chapter_title} dan penerapannya secara bertahap.",
    }


def generate_chapter(
    db: Session,
    *,
    ebook: Ebook,
    chapter_number: int,
    chapter_title: str,
    focus: str,
    user_id: int,
) -> EbookChapter:
    """Generates ONE grounded, Kurikulum-style chapter using RAG + rolling summary."""
    hits = hybrid_search(db, classroom_id=ebook.classroom_id, query=f"{chapter_title} {focus}", top_k=4)

    # Fetch rolling summary of previous chapter (compact context, saves tokens!)
    prev_ch = (
        db.query(EbookChapter)
        .filter(EbookChapter.ebook_id == ebook.id, EbookChapter.chapter_number == chapter_number - 1)
        .first()
    )
    prev_summary = prev_ch.rolling_summary if prev_ch and prev_ch.rolling_summary else "Ini adalah bab pertama."

    ref_block = "\n".join(
        f"[REF:{idx}] (Sumber: {h['doc_title']}, Hal. {h['page_number']}): {h['text']}"
        for idx, h in enumerate(hits, start=1)
    ) or "Belum ada PDF referensi yang diunggah; gunakan pengetahuan kurikulum resmi Indonesia yang akurat dan tandai sebagai [REF:Kurikulum]."

    style_desc = BOOK_STYLES.get(ebook.book_style, BOOK_STYLES["kurikulum_merdeka"])["name"]

    prompt = f"""Kamu adalah penulis buku teks pendidikan Indonesia profesional bergaya '{style_desc}' (seperti buku teks resmi Kurikulum Merdeka Kemendikbud).
Susun Bab {chapter_number}: "{chapter_title}" untuk E-Book "{ebook.title}".
Fokus materi: {focus}
Ringkasan bab sebelumnya (untuk kesinambungan alur): {prev_summary}

REFERENSI WAJIB (GROUNDING):
{ref_block}

ATURAN KETAT:
1. Setiap definisi, klasifikasi, atau konsep penting WAJIB menyertakan tag sitasi inline seperti [REF:1] yang merujuk pada REFERENSI WAJIB di atas. Jangan mengarang fakta di luar referensi.
2. Buat penjelasan yang kaya, terstruktur, mengalir enak dibaca siswa (2-3 sub-bab dengan paragraf substantif), plus diagram Mermaid.js valid (gunakan tanda kutip ganda untuk semua label node, misal A["Label"]).
3. Kembalikan HANYA JSON valid sesuai schema ini:
{{
  "keywords": ["Kata Kunci 1", "Kata Kunci 2", "Kata Kunci 3", "Kata Kunci 4"],
  "learning_objectives": ["...", "...", "..."],
  "apersepsi": "Paragraf pemantik rasa ingin tahu siswa...",
  "concept_map_mermaid": "flowchart TD\\n  A[\\"Topik\\"] --> B[\\"Sub 1\\"]",
  "sections": [
    {{
      "heading": "{chapter_number}.1 Judul Sub-bab",
      "paragraphs": ["Paragraf 1 lengkap dengan sitasi [REF:1].", "Paragraf 2 mendalam..."],
      "key_points": ["Poin 1", "Poin 2", "Poin 3"],
      "comparison_table": {{"headers": ["Aspek", "Konsep A", "Konsep B"], "rows": [["Fungsi", "...", "..."]]}},
      "worked_example": {{"problem": "Contoh soal terapan...", "steps": ["Langkah 1...", "Langkah 2..."], "conclusion": "Hasil akhir..."}}
    }}
  ],
  "did_you_know": "Fakta menarik/kontekstual...",
  "case_study": {{"title": "...", "scenario": "...", "discussion_prompt": "..."}},
  "activity_lkpd": {{"title": "...", "steps": ["Langkah 1...", "Langkah 2...", "Langkah 3..."]}},
  "reflection_prompts": ["Hal baru apa yang kamu pahami?", "Bagian mana yang masih perlu kamu latih?"],
  "summary": "Rangkuman padat bab ini...",
  "mini_quiz": [
    {{"question": "...", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "..."}}
  ],
  "glossary": [{{"term": "...", "definition": "..."}}],
  "rolling_summary": "Ringkasan 2-3 kalimat untuk kesinambungan bab berikutnya."
}}"""

    content = None
    try:
        from google.genai import types

        def _call(client):
            return client.models.generate_content(
                model=settings.AI_MODEL_STANDARD,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.45,
                    max_output_tokens=3200,
                    response_mime_type="application/json",
                ),
            )

        resp, slot = gemini_pool.execute(_call)
        inp_tok, out_tok = extract_token_usage(resp)
        db.add(
            AiUsageLog(
                user_id=user_id,
                classroom_id=ebook.classroom_id,
                feature="generate_ebook_chapter",
                model=settings.AI_MODEL_STANDARD,
                key_slot=slot,
                prompt_tokens=inp_tok,
                output_tokens=out_tok,
            )
        )
        content = json.loads(_strip_json_fences(resp.text or "{}"))
        content["citations"] = [
            {"ref_id": idx, "source": h["doc_title"], "page": h["page_number"], "excerpt": h["text"][:180]}
            for idx, h in enumerate(hits, start=1)
        ]
    except Exception as exc:
        logger.warning("E-Book chapter AI generation fallback: %s", exc)
        content = _fallback_chapter_content(chapter_number, chapter_title, focus, hits)

    # Upsert chapter
    existing = (
        db.query(EbookChapter)
        .filter(EbookChapter.ebook_id == ebook.id, EbookChapter.chapter_number == chapter_number)
        .first()
    )
    if existing:
        existing.title = chapter_title
        existing.content_json = content
        existing.rolling_summary = content.get("rolling_summary", "")
        if not existing.hero_image_url:
            existing.hero_image_url = create_editorial_chapter_svg(ebook.id, chapter_number, ebook.cover_accent or "teal")
            existing.image_ocr_status = "editorial_svg"
        chapter = existing
    else:
        chapter = EbookChapter(
            ebook_id=ebook.id,
            chapter_number=chapter_number,
            title=chapter_title,
            content_json=content,
            rolling_summary=content.get("rolling_summary", ""),
            hero_image_url=create_editorial_chapter_svg(ebook.id, chapter_number, ebook.cover_accent or "teal"),
            image_ocr_status="editorial_svg",
        )
        db.add(chapter)

    # Update aggregated bibliography on ebook
    bib_map = {b.get("source"): b for b in (ebook.bibliography_json or []) if isinstance(b, dict)}
    for c in content.get("citations", []):
        bib_map[c["source"]] = {"source": c["source"], "pages": sorted(set(bib_map.get(c["source"], {}).get("pages", []) + [c["page"]]))}
    ebook.bibliography_json = list(bib_map.values())

    db.commit()
    db.refresh(chapter)
    return chapter


ALLOWED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}
MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def save_uploaded_ebook_image(raw_bytes: bytes, filename: str, prefix: str) -> str:
    """Validates and saves a teacher-uploaded cover or chapter illustration locally."""
    if not raw_bytes:
        raise ValueError("File gambar kosong.")
    if len(raw_bytes) > MAX_UPLOAD_IMAGE_BYTES:
        raise ValueError("Ukuran gambar maksimal 5 MB.")
    ext = Path(filename or "gambar.png").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise ValueError("Format gambar harus PNG, JPG, JPEG, WEBP, atau SVG.")
    img_dir = Path(settings.UPLOAD_DIR) / "ebook_images"
    img_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{prefix}_{uuid.uuid4().hex[:8]}{ext}"
    (img_dir / fname).write_bytes(raw_bytes)
    return f"/uploads/ebook_images/{fname}"


def create_editorial_chapter_svg(ebook_id: int, chapter_number: int, accent: str = "teal") -> str:
    """Creates a clean, zero-token book-style editorial SVG illustration so every chapter has a visual aid."""
    palettes = {
        "teal": ("#f0fdfa", "#0f766e", "#14b8a6", "#ccfbf1", "#d97706"),
        "emerald": ("#ecfdf5", "#047857", "#10b981", "#d1fae5", "#b45309"),
        "indigo": ("#eef2ff", "#3730a3", "#6366f1", "#e0e7ff", "#d97706"),
        "amber": ("#fffbeb", "#92400e", "#d97706", "#fef3c7", "#0f766e"),
    }
    bg, primary, secondary, soft, warm = palettes.get(accent, palettes["teal"])
    variant = chapter_number % 3
    if variant == 1:
        shapes = f"""
          <rect x="95" y="120" width="210" height="170" rx="14" fill="{primary}" fill-opacity="0.12" stroke="{primary}" stroke-width="4"/>
          <rect x="125" y="152" width="150" height="22" rx="6" fill="{primary}"/>
          <rect x="125" y="192" width="115" height="14" rx="5" fill="{secondary}"/>
          <rect x="125" y="220" width="140" height="14" rx="5" fill="{secondary}" fill-opacity="0.65"/>
          <path d="M325 205 H415" stroke="{primary}" stroke-width="5" stroke-dasharray="10 8" stroke-linecap="round"/>
          <polygon points="415,195 435,205 415,215" fill="{primary}"/>
          <circle cx="535" cy="205" r="82" fill="{primary}" fill-opacity="0.1" stroke="{primary}" stroke-width="4"/>
          <circle cx="535" cy="205" r="36" fill="{secondary}" fill-opacity="0.35"/>
          <circle cx="535" cy="205" r="14" fill="{warm}"/>
          <path d="M635 205 H715" stroke="{primary}" stroke-width="5" stroke-dasharray="10 8" stroke-linecap="round"/>
          <polygon points="715,195 735,205 715,215" fill="{primary}"/>
          <rect x="745" y="135" width="135" height="140" rx="14" fill="#ffffff" stroke="{primary}" stroke-width="4"/>
          <circle cx="812" cy="188" r="24" fill="{soft}" stroke="{primary}" stroke-width="3"/>
          <path d="M800 188 l9 9 l16 -18" fill="none" stroke="{primary}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="772" y="232" width="80" height="12" rx="6" fill="{secondary}" fill-opacity="0.7"/>
        """
    elif variant == 2:
        shapes = f"""
          <rect x="105" y="105" width="230" height="210" rx="16" fill="#ffffff" stroke="{primary}" stroke-width="4"/>
          <rect x="105" y="105" width="230" height="46" rx="14" fill="{primary}"/>
          <line x1="135" y1="185" x2="305" y2="185" stroke="{soft}" stroke-width="10" stroke-linecap="round"/>
          <line x1="135" y1="220" x2="275" y2="220" stroke="{soft}" stroke-width="10" stroke-linecap="round"/>
          <line x1="135" y1="255" x2="295" y2="255" stroke="{soft}" stroke-width="10" stroke-linecap="round"/>
          <circle cx="135" cy="185" r="7" fill="{warm}"/>
          <path d="M350 185 C430 185, 430 155, 510 155" fill="none" stroke="{primary}" stroke-width="5"/>
          <path d="M350 245 C430 245, 430 265, 510 265" fill="none" stroke="{secondary}" stroke-width="5" stroke-dasharray="8 6"/>
          <rect x="520" y="95" width="330" height="105" rx="14" fill="#ffffff" stroke="{primary}" stroke-width="4"/>
          <circle cx="568" cy="147" r="22" fill="{soft}" stroke="{primary}" stroke-width="3"/>
          <rect x="610" y="130" width="205" height="14" rx="6" fill="{primary}"/>
          <rect x="610" y="156" width="155" height="12" rx="6" fill="{secondary}" fill-opacity="0.6"/>
          <rect x="520" y="220" width="330" height="105" rx="14" fill="#ffffff" stroke="{secondary}" stroke-width="4"/>
          <circle cx="568" cy="272" r="22" fill="{soft}" stroke="{secondary}" stroke-width="3"/>
          <rect x="610" y="255" width="185" height="14" rx="6" fill="{secondary}"/>
          <rect x="610" y="281" width="140" height="12" rx="6" fill="{primary}" fill-opacity="0.45"/>
        """
    else:
        shapes = f"""
          <circle cx="480" cy="210" r="128" fill="#ffffff" stroke="{primary}" stroke-width="4"/>
          <circle cx="480" cy="210" r="74" fill="{soft}" stroke="{secondary}" stroke-width="3"/>
          <circle cx="480" cy="210" r="26" fill="{warm}"/>
          <circle cx="215" cy="150" r="54" fill="#ffffff" stroke="{primary}" stroke-width="4"/>
          <circle cx="215" cy="150" r="22" fill="{secondary}" fill-opacity="0.5"/>
          <circle cx="215" cy="285" r="46" fill="#ffffff" stroke="{secondary}" stroke-width="4"/>
          <circle cx="745" cy="150" r="54" fill="#ffffff" stroke="{primary}" stroke-width="4"/>
          <circle cx="745" cy="150" r="22" fill="{primary}" fill-opacity="0.35"/>
          <circle cx="745" cy="285" r="46" fill="#ffffff" stroke="{secondary}" stroke-width="4"/>
          <line x1="268" y1="164" x2="356" y2="188" stroke="{primary}" stroke-width="4" stroke-dasharray="8 6"/>
          <line x1="260" y1="274" x2="360" y2="240" stroke="{secondary}" stroke-width="4"/>
          <line x1="604" y1="188" x2="692" y2="164" stroke="{primary}" stroke-width="4" stroke-dasharray="8 6"/>
          <line x1="600" y1="240" x2="700" y2="274" stroke="{secondary}" stroke-width="4"/>
        """
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 420">
      <rect width="960" height="420" rx="18" fill="{bg}"/>
      <circle cx="885" cy="65" r="95" fill="{soft}" opacity="0.65"/>
      <circle cx="75" cy="365" r="90" fill="{soft}" opacity="0.65"/>
      {shapes}
    </svg>"""
    img_dir = Path(settings.UPLOAD_DIR) / "ebook_images"
    img_dir.mkdir(parents=True, exist_ok=True)
    fname = f"editorial_eb{ebook_id}_ch{chapter_number}.svg"
    (img_dir / fname).write_text(svg.strip(), encoding="utf-8")
    return f"/uploads/ebook_images/{fname}"


def revise_chapter_with_ai(
    db: Session,
    *,
    ebook: Ebook,
    chapter: EbookChapter,
    instruction: str,
    target_section_index: Optional[int] = None,
    user_id: int,
) -> dict[str, Any]:
    """Token-efficient targeted revision of a single chapter or sub-chapter using AI_MODEL_LITE."""
    clean_inst = instruction.strip()[:800]
    if not clean_inst:
        raise ValueError("Catatan perbaikan tidak boleh kosong.")

    base_content = json.loads(json.dumps(chapter.content_json or {}))
    sections = list(base_content.get("sections") or [])
    scoped_section = (
        target_section_index is not None
        and 0 <= target_section_index < len(sections)
    )

    if scoped_section:
        assert target_section_index is not None
        sec = sections[target_section_index]
        # Send ONLY this sub-chapter to save tokens
        sec_payload = {
            "heading": sec.get("heading", ""),
            "paragraphs": sec.get("paragraphs", []),
            "key_points": sec.get("key_points", []),
        }
        prompt = f"""Kamu adalah editor buku teks pendidikan Indonesia untuk guru SMA/SMK.
Perbaiki HANYA satu sub-bab berikut pada buku "{ebook.title}" Bab {chapter.chapter_number}: "{chapter.title}".

SUB-BAB SAAT INI (JSON):
{json.dumps(sec_payload, ensure_ascii=False)}

CATATAN PERBAIKAN GURU:
{clean_inst}

ATURAN:
1. Pertahankan tag sitasi seperti [REF:1] jika ada, dan gunakan Bahasa Indonesia yang jelas bagi siswa.
2. Kembalikan HANYA JSON valid dengan struktur:
{{
  "heading": "...",
  "paragraphs": ["...", "..."],
  "key_points": ["...", "..."],
  "revision_note": "Ringkasan 1 kalimat apa yang diperbaiki"
}}"""
    else:
        compact_chapter = {
            "title": chapter.title,
            "apersepsi": base_content.get("apersepsi", ""),
            "sections": [
                {
                    "heading": s.get("heading", ""),
                    "paragraphs": s.get("paragraphs", []),
                    "key_points": s.get("key_points", []),
                }
                for s in sections
            ],
            "did_you_know": base_content.get("did_you_know", ""),
            "summary": base_content.get("summary", ""),
        }
        prompt = f"""Kamu adalah editor buku teks pendidikan Indonesia untuk guru SMA/SMK.
Perbaiki isi Bab {chapter.chapter_number} buku "{ebook.title}" sesuai catatan guru berikut.

ISI BAB SAAT INI (JSON):
{json.dumps(compact_chapter, ensure_ascii=False)}

CATATAN PERBAIKAN GURU:
{clean_inst}

ATURAN:
1. Hanya ubah bagian yang diminta guru; pertahankan struktur sub-bab dan tag sitasi [REF:n].
2. Bahasa Indonesia yang mengalir seperti buku cetak sekolah, mudah dipahami siswa.
3. Kembalikan HANYA JSON valid dengan struktur:
{{
  "title": "{chapter.title}",
  "apersepsi": "...",
  "sections": [{{"heading": "...", "paragraphs": ["..."], "key_points": ["..."]}}],
  "did_you_know": "...",
  "summary": "...",
  "revision_note": "Ringkasan 1 kalimat apa yang diperbaiki"
}}"""

    draft_title = chapter.title
    revision_note = ""
    used_fallback = False

    try:
        from google.genai import types

        def _call(client):
            return client.models.generate_content(
                model=settings.AI_MODEL_LITE,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.35,
                    max_output_tokens=1600,
                    response_mime_type="application/json",
                ),
            )

        resp, slot = gemini_pool.execute(_call)
        inp_tok, out_tok = extract_token_usage(resp)
        db.add(
            AiUsageLog(
                user_id=user_id,
                classroom_id=ebook.classroom_id,
                feature="revise_ebook_chapter",
                model=settings.AI_MODEL_LITE,
                key_slot=slot,
                prompt_tokens=inp_tok,
                output_tokens=out_tok,
            )
        )
        parsed = json.loads(_strip_json_fences(resp.text or "{}"))
        if scoped_section:
            assert target_section_index is not None
            updated_sec = dict(sections[target_section_index])
            if isinstance(parsed.get("heading"), str) and parsed["heading"].strip():
                updated_sec["heading"] = parsed["heading"].strip()
            if isinstance(parsed.get("paragraphs"), list) and parsed["paragraphs"]:
                updated_sec["paragraphs"] = [str(p).strip() for p in parsed["paragraphs"] if str(p).strip()]
            if isinstance(parsed.get("key_points"), list):
                updated_sec["key_points"] = [str(k).strip() for k in parsed["key_points"] if str(k).strip()]
            sections[target_section_index] = updated_sec
            base_content["sections"] = sections
        else:
            if isinstance(parsed.get("title"), str) and parsed["title"].strip():
                draft_title = parsed["title"].strip()
            for field in ("apersepsi", "did_you_know", "summary"):
                if isinstance(parsed.get(field), str) and parsed[field].strip():
                    base_content[field] = parsed[field].strip()
            if isinstance(parsed.get("sections"), list) and parsed["sections"]:
                merged_sections = []
                for idx, new_s in enumerate(parsed["sections"]):
                    # Preserve existing section extras (image_url, comparison_table, worked_example)
                    old_s = dict(sections[idx]) if idx < len(sections) else {}
                    if isinstance(new_s, dict):
                        if new_s.get("heading"):
                            old_s["heading"] = str(new_s["heading"]).strip()
                        if isinstance(new_s.get("paragraphs"), list) and new_s["paragraphs"]:
                            old_s["paragraphs"] = [str(p).strip() for p in new_s["paragraphs"] if str(p).strip()]
                        if isinstance(new_s.get("key_points"), list):
                            old_s["key_points"] = [str(k).strip() for k in new_s["key_points"] if str(k).strip()]
                    merged_sections.append(old_s)
                base_content["sections"] = merged_sections
        revision_note = str(parsed.get("revision_note") or "Draf revisi telah disiapkan sesuai catatan Anda.").strip()
    except Exception as exc:
        logger.warning("E-Book chapter targeted revision fallback: %s", exc)
        used_fallback = True
        revision_note = "AI sedang sibuk/offline; catatan revisi disiapkan sebagai draf tambahan agar dapat Anda sunting langsung."
        if scoped_section and target_section_index is not None:
            updated_sec = dict(sections[target_section_index])
            paras = list(updated_sec.get("paragraphs") or [])
            paras.append(f"Penjelasan tambahan ({clean_inst}): materi ini dapat dikaitkan langsung dengan contoh aktivitas sehari-hari di sekolah agar lebih mudah dipahami siswa.")
            updated_sec["paragraphs"] = paras
            sections[target_section_index] = updated_sec
            base_content["sections"] = sections
        else:
            base_content["summary"] = (
                (base_content.get("summary") or "").strip()
                + f" (Catatan revisi guru: {clean_inst})"
            ).strip()

    db.commit()
    return {
        "chapter_id": chapter.id,
        "draft_title": draft_title,
        "draft_content_json": base_content,
        "revision_note": revision_note,
        "target_section_index": target_section_index if scoped_section else None,
        "model": settings.AI_MODEL_LITE,
        "fallback": used_fallback,
    }


def _generate_verified_image_bytes(
    db: Session,
    *,
    prompt: str,
    aspect_ratio: str,
    user_id: int,
    classroom_id: int,
    feature: str,
) -> tuple[Optional[bytes], str]:
    """Generates rich editorial textbook artwork across live Gemini image models with OCR NO_TEXT check."""
    from google.genai import types

    candidate_models = list(
        dict.fromkeys(
            [
                settings.AI_IMAGE_MODEL,
                "gemini-3.1-flash-image",
                "gemini-2.5-flash-image",
                "gemini-3.1-flash-lite-image",
            ]
        )
    )

    def _draw_once(p: str) -> tuple[Optional[bytes], int, str]:
        from google import genai

        last_err: Optional[Exception] = None
        dedicated_key = (settings.IMAGE_GEN_API_KEY or "").strip()
        for model_name in candidate_models:
            try:
                def _call(client, m=model_name):
                    return client.models.generate_content(
                        model=m,
                        contents=p,
                        config=types.GenerateContentConfig(
                            response_modalities=["IMAGE"],
                            image_config=types.ImageConfig(aspect_ratio=aspect_ratio),
                        ),
                    )

                if dedicated_key:
                    client = genai.Client(api_key=dedicated_key)
                    resp = _call(client)
                    slot = 99
                else:
                    resp, slot = gemini_pool.execute(_call)
                for cand in resp.candidates or []:
                    for part in cand.content.parts or []:
                        if part.inline_data and part.inline_data.data:
                            return part.inline_data.data, slot, model_name
            except Exception as exc:
                last_err = exc
                logger.warning("Image model %s failed: %s", model_name, exc)
                if "limit: 0" in str(exc):
                    break
                continue
        if last_err:
            raise last_err
        return None, 0, candidate_models[0]

    def _ocr_has_text(img: bytes) -> bool:
        try:
            def _ocr(client):
                return client.models.generate_content(
                    model=settings.AI_MODEL_LITE,
                    contents=[
                        types.Part.from_bytes(data=img, mime_type="image/png"),
                        "Apakah ada huruf, kata, atau tulisan terbaca di gambar ini? Jawab HANYA: TIDAK ADA atau ADA.",
                    ],
                    config=types.GenerateContentConfig(temperature=0, max_output_tokens=16),
                )

            r, _ = gemini_pool.execute(_ocr)
            return "TIDAK ADA" not in (r.text or "").upper()
        except Exception:
            return False

    try:
        img_bytes, slot, used_model = _draw_once(prompt)
        if not img_bytes:
            return None, "no_image_returned"

        has_txt = _ocr_has_text(img_bytes)
        status = "clean_verified"
        if has_txt:
            # One automatic redraw with stronger no-text constraint
            retry_img, slot2, used_model = _draw_once(
                prompt + " STRICT REQUIREMENT: pure visual scene only, zero letters, zero numbers, zero labels, zero signs."
            )
            if retry_img:
                img_bytes = retry_img
                slot = slot2
                status = "clean_verified" if not _ocr_has_text(img_bytes) else "generated_with_minor_text"
            else:
                status = "generated_with_minor_text"

        db.add(
            AiUsageLog(
                user_id=user_id,
                classroom_id=classroom_id,
                feature=feature,
                model=used_model,
                key_slot=slot,
                prompt_tokens=180,
                output_tokens=1,
            )
        )
        return img_bytes, status
    except Exception as exc:
        logger.warning("Gemini AI image generation failed (%s): %s", feature, exc)
        if "limit: 0" in str(exc):
            return None, "butuh_IMAGE_GEN_API_KEY_berbayar (Free Tier limit: 0)"
        return None, f"error: {str(exc)[:80]}"


def generate_chapter_hero_image(db: Session, *, chapter: EbookChapter, ebook: Ebook, user_id: int) -> EbookChapter:
    """Teacher-approved rich editorial textbook illustration (16:9) with OCR NO_TEXT verification."""
    idea = (chapter.content_json or {}).get("apersepsi") or chapter.title
    style_hint = {
        "kurikulum_merdeka": "vibrant modern editorial storybook textbook illustration (like acclaimed Indonesian Kemendikbud or DK Eyewitness science books), rich daylight shading, detailed expressive objects and Indonesian high-school learning context, warm teal, emerald, and sunlit amber palette",
        "akademik_klasik": "refined classical editorial scientific textbook engraving-meets-modern-gouache illustration, museum quality depth, warm ivory and deep navy lighting",
        "modul_smk_tech": "crisp modern isometric technical workshop and engineering textbook illustration, clean studio lighting, detailed equipment and workflow scene, teal and slate palette",
    }.get(ebook.book_style, "rich modern editorial educational textbook illustration, studio lighting, detailed visual storytelling")

    prompt = (
        f"A wide 16:9 {style_hint}. "
        f"Visually depict the real-world educational scene and core concept of '{chapter.title}' in '{ebook.title}': {idea[:260]}. "
        "Rich depth, clean composition, high visual clarity, engaging for students. "
        "Pure visual artwork: absolutely NO text, NO letters, NO words, NO numbers, NO UI labels, NO speech bubbles, NO watermarks anywhere in the image."
    )
    img_dir = Path(settings.UPLOAD_DIR) / "ebook_images"
    img_dir.mkdir(parents=True, exist_ok=True)

    img_bytes, ocr_status = _generate_verified_image_bytes(
        db,
        prompt=prompt,
        aspect_ratio="16:9",
        user_id=user_id,
        classroom_id=ebook.classroom_id,
        feature="generate_chapter_image",
    )
    if img_bytes:
        fname = f"ebook_{ebook.id}_ch{chapter.chapter_number}_{uuid.uuid4().hex[:8]}.png"
        (img_dir / fname).write_bytes(img_bytes)
        chapter.hero_image_url = f"/uploads/ebook_images/{fname}"
    chapter.image_ocr_status = ocr_status
    db.commit()
    db.refresh(chapter)
    return chapter


def generate_section_concept_image(
    db: Session, *, chapter: EbookChapter, ebook: Ebook, section_index: int, user_id: int
) -> EbookChapter:
    """Generates a 4:3 visual concept illustration embedded inside a specific sub-chapter."""
    content = dict(chapter.content_json or {})
    sections = list(content.get("sections") or [])
    if section_index < 0 or section_index >= len(sections):
        return chapter

    sec = dict(sections[section_index])
    heading = sec.get("heading", chapter.title)
    desc = " ".join(sec.get("paragraphs", []))[:260]
    prompt = (
        "High-quality modern educational textbook illustration (DK Eyewitness / Kurikulum Merdeka editorial art style), "
        "detailed isometric or cutaway visual explanation with warm studio lighting and rich colors. "
        f"Depict the concept of '{heading}': {desc}. "
        "Pure picture only: absolutely NO text, NO letters, NO words, NO numbers, NO labels, NO watermarks."
    )
    img_dir = Path(settings.UPLOAD_DIR) / "ebook_images"
    img_dir.mkdir(parents=True, exist_ok=True)
    img_bytes, status = _generate_verified_image_bytes(
        db,
        prompt=prompt,
        aspect_ratio="4:3",
        user_id=user_id,
        classroom_id=ebook.classroom_id,
        feature="generate_section_image",
    )
    if img_bytes:
        fname = f"ebook_{ebook.id}_ch{chapter.chapter_number}_s{section_index}_{uuid.uuid4().hex[:8]}.png"
        (img_dir / fname).write_bytes(img_bytes)
        sec["image_url"] = f"/uploads/ebook_images/{fname}"
        sec["image_ocr_status"] = status
        sections[section_index] = sec
        content["sections"] = sections
        chapter.content_json = content
        db.commit()
        db.refresh(chapter)
    return chapter


def generate_ebook_cover_image(db: Session, *, ebook: Ebook, user_id: int) -> Ebook:
    """Generates a rich 3:4 published-quality textbook cover illustration (NO_TEXT; title overlaid by app)."""
    prompt = (
        "Award-winning modern Indonesian Kurikulum Merdeka textbook cover artwork, vertical 3:4 portrait composition, "
        "rich editorial digital painting / refined vector illustration with warm studio lighting and visual depth. "
        f"Visually represent the subject and central theme of '{ebook.title}' ({ebook.subtitle}). "
        "Leave clean calm negative space in the upper third and bottom margin so book typography sits legibly. "
        "Rich teal, deep emerald, and warm golden accent lighting. "
        "Pure illustration: absolutely NO text, NO letters, NO words, NO numbers, NO book titles, NO logos, NO watermark."
    )
    img_dir = Path(settings.UPLOAD_DIR) / "ebook_images"
    img_dir.mkdir(parents=True, exist_ok=True)

    img_bytes, _ = _generate_verified_image_bytes(
        db,
        prompt=prompt,
        aspect_ratio="3:4",
        user_id=user_id,
        classroom_id=ebook.classroom_id,
        feature="generate_ebook_cover",
    )
    if img_bytes:
        fname = f"cover_{ebook.id}_{uuid.uuid4().hex[:8]}.png"
        (img_dir / fname).write_bytes(img_bytes)
        ebook.cover_image_url = f"/uploads/ebook_images/{fname}"
        db.commit()
        db.refresh(ebook)
    return ebook
