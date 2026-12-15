"""Curriculum templates (Kurikulum Merdeka SMA/SMK Modul Ajar & SN-Dikti RPS PT) + AI Delta Fill."""
from __future__ import annotations

import json
import logging
import re
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.gemini_pool import extract_token_usage, gemini_pool
from app.models.entities import AiUsageLog

logger = logging.getLogger(__name__)


def blank_modul_ajar_template(
    *,
    teacher_name: str,
    school_name: str,
    subject: str,
    level: str,
    grade_phase: str,
    topic: str,
    meetings_count: int = 4,
) -> dict[str, Any]:
    """Static Kurikulum Merdeka SMA/SMK skeleton (Template-First -> saves prompt & output tokens)."""
    return {
        "plan_type": "modul_ajar_sma_smk",
        "informasi_umum": {
            "nama_penyusun": teacher_name,
            "satuan_pendidikan": school_name,
            "tahun_penyusunan": "2026/2027",
            "jenjang": level,
            "fase_kelas": grade_phase,
            "mata_pelajaran": subject,
            "topik": topic,
            "alokasi_waktu": f"{meetings_count * 2} JP ({meetings_count} Pertemuan)",
            "kompetensi_awal": f"Peserta didik memahami konsep dasar pengantar {subject}.",
            "profil_pelajar_pancasila": ["Bernalar Kritis", "Mandiri", "Kreatif", "Gotong Royong"],
            "sarana_prasarana": ["Laptop/HP", "Proyektor LCD", "E-Book Interaktif Guru Digital", "LKPD"],
            "target_peserta_didik": "Peserta didik reguler, dengan dukungan diferensiasi konten dan proses",
            "model_pembelajaran": "Problem Based Learning (PBL) & Project Based Learning (PjBL)",
        },
        "komponen_inti": {
            "capaian_pembelajaran": f"Peserta didik mampu memahami, menganalisis, dan menerapkan konsep {topic} dalam konteks nyata.",
            "tujuan_pembelajaran": [
                f"Menjelaskan konsep dasar dan ruang lingkup {topic}.",
                f"Menganalisis studi kasus nyata yang berkaitan dengan {topic}.",
                f"Menyusun solusi atau produk sederhana berbasis {topic}.",
            ],
            "pemahaman_bermakna": f"Penguasaan {topic} membantu siswa memecahkan masalah nyata di kehidupan dan dunia kerja.",
            "pertanyaan_pemantik": [
                f"Mengapa {topic} penting dalam kehidupan sehari-hari saat ini?",
                f"Masalah apa yang muncul jika prinsip {topic} tidak diterapkan dengan benar?",
            ],
            "pertemuan": [
                {
                    "pertemuan_ke": i,
                    "judul_pertemuan": f"Pertemuan {i}: Eksplorasi {topic} (Bagian {i})",
                    "pendahuluan": "Apersepsi, penyampaian tujuan belajar, dan pertanyaan pemantik (15 menit).",
                    "inti": f"Eksplorasi E-Book interaktif, diskusi kelompok terpandu, dan praktik terbimbing terkait {topic} (60 menit).",
                    "penutup": "Refleksi, rangkuman bersama, dan kuis singkat formatif (15 menit).",
                    "diferensiasi": "Visual: peta konsep & infografis; Praktik: latihan studi kasus bertahap.",
                }
                for i in range(1, meetings_count + 1)
            ],
            "asesmen": {
                "diagnostik": "Kuis awal 3 pertanyaan singkat untuk memetakan kesiapan belajar siswa.",
                "formatif": "Observasi keaktifan diskusi, mini-quiz E-Book, dan umpan balik LKPD.",
                "sumatif": "Ujian akhir berbasis Anti-Cheat Exam PWA (Pilihan Ganda + Uraian) dan proyek mini.",
            },
            "pengayaan_remedial": {
                "pengayaan": "Tantangan studi kasus lanjutan untuk siswa yang telah melampaui KKTP.",
                "remedial": "Pendampingan ulang menggunakan Chatbot RAG materi inti dan latihan terstruktur.",
            },
        },
        "lampiran": {
            "lkpd_ringkas": f"Lembar kerja analisis kasus dan praktik mandiri topik {topic}.",
            "glosarium": [{"istilah": topic, "definisi": f"Topik utama pembelajaran pada mata pelajaran {subject}."}],
            "daftar_pustaka": [f"Kemendikdasmen RI. Buku Panduan Guru {subject} Kurikulum Merdeka."],
        },
    }


def blank_rps_pt_template(
    *,
    teacher_name: str,
    school_name: str,
    subject: str,
    grade_phase: str,
    topic: str,
    meetings_count: int = 8,
) -> dict[str, Any]:
    """Static SN-Dikti / OBE University RPS skeleton."""
    return {
        "plan_type": "rps_pt",
        "identitas": {
            "institusi": school_name,
            "program_studi": grade_phase or "Informatika / Teknik",
            "mata_kuliah": subject,
            "kode_mk": "MK-101",
            "sks": "3 SKS (2 Teori, 1 Praktikum)",
            "dosen_pengampu": teacher_name,
            "topik_fokus": topic,
        },
        "capaian": {
            "cpl": f"Mampu menerapkan prinsip keilmuan {subject} secara sistematis dan bertanggung jawab.",
            "cpmk": [
                f"CPMK-1: Memahami landasan teori dan arsitektur {topic}.",
                f"CPMK-2: Mengimplementasikan dan mengevaluasi solusi berbasis {topic}.",
            ],
        },
        "pertemuan": [
            {
                "pertemuan_ke": i,
                "judul_pertemuan": f"Minggu {i}: {topic} — Modul {i}",
                "sub_cpmk": f"Mahasiswa mampu menjelaskan dan mempraktikkan sub-topik {i} dari {topic}.",
                "bahan_kajian": f"Materi inti bagian {i} pada topik {topic}.",
                "metode": "Case-Based Learning & Diskusi Interaktif",
                "estimasi_waktu": "TM: 150 menit, PT: 180 menit, BM: 180 menit",
                "bobot_persen": round(100 / max(meetings_count, 1), 1),
            }
            for i in range(1, meetings_count + 1)
        ],
        "bobot_penilaian": {"partisipasi_tugas": 30, "uts": 30, "uas": 40},
        "daftar_pustaka": [f"Referensi Utama Mata Kuliah {subject}."],
    }


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def generate_lesson_plan_with_ai(
    db: Session,
    *,
    user_id: int,
    classroom_id: int,
    plan_type: str,
    teacher_name: str,
    school_name: str,
    subject: str,
    level: str,
    grade_phase: str,
    topic: str,
    meetings_count: int = 4,
    extra_instructions: str = "",
    reference_context: str = "",
) -> dict[str, Any]:
    """Template-First, AI-Fill-Delta: fills pedagogical fields in compact JSON to minimize tokens."""
    if plan_type == "rps_pt":
        base = blank_rps_pt_template(
            teacher_name=teacher_name,
            school_name=school_name,
            subject=subject,
            grade_phase=grade_phase,
            topic=topic,
            meetings_count=meetings_count,
        )
        prompt = (
            f"Lengkapi isi RPS SN-Dikti/OBE untuk Mata Kuliah '{subject}', topik '{topic}', "
            f"{meetings_count} pertemuan. {extra_instructions}\n"
            f"Konteks referensi guru (jika ada): {reference_context[:1500]}\n"
            "Kembalikan HANYA JSON valid dengan struktur persis seperti berikut (isi spesifik, ringkas, akademis, bahasa Indonesia):\n"
            + json.dumps(
                {
                    "cpl": "...",
                    "cpmk": ["...", "..."],
                    "pertemuan": [
                        {
                            "pertemuan_ke": 1,
                            "judul_pertemuan": "...",
                            "sub_cpmk": "...",
                            "bahan_kajian": "...",
                            "metode": "...",
                        }
                    ],
                    "daftar_pustaka": ["..."],
                },
                ensure_ascii=False,
            )
        )
    else:
        base = blank_modul_ajar_template(
            teacher_name=teacher_name,
            school_name=school_name,
            subject=subject,
            level=level,
            grade_phase=grade_phase,
            topic=topic,
            meetings_count=meetings_count,
        )
        prompt = (
            f"Lengkapi Modul Ajar Kurikulum Merdeka ({level} {grade_phase}) mapel '{subject}', "
            f"topik '{topic}', jumlah {meetings_count} pertemuan. {extra_instructions}\n"
            f"Konteks referensi guru (jika ada): {reference_context[:1500]}\n"
            "Kembalikan HANYA JSON valid (bahasa Indonesia, praktis untuk guru) dengan key:\n"
            + json.dumps(
                {
                    "kompetensi_awal": "...",
                    "model_pembelajaran": "...",
                    "capaian_pembelajaran": "...",
                    "tujuan_pembelajaran": ["...", "...", "..."],
                    "pemahaman_bermakna": "...",
                    "pertanyaan_pemantik": ["...", "..."],
                    "pertemuan": [
                        {
                            "pertemuan_ke": 1,
                            "judul_pertemuan": "...",
                            "pendahuluan": "...",
                            "inti": "...",
                            "penutup": "...",
                            "diferensiasi": "...",
                        }
                    ],
                    "lkpd_ringkas": "...",
                    "glosarium": [{"istilah": "...", "definisi": "..."}],
                    "daftar_pustaka": ["..."],
                },
                ensure_ascii=False,
            )
        )

    try:
        from google.genai import types

        def _call(client):
            return client.models.generate_content(
                model=settings.AI_MODEL_STANDARD,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.4,
                    max_output_tokens=2500,
                    response_mime_type="application/json",
                ),
            )

        resp, slot = gemini_pool.execute(_call)
        inp_tok, out_tok = extract_token_usage(resp)
        db.add(
            AiUsageLog(
                user_id=user_id,
                classroom_id=classroom_id,
                feature="generate_lesson_plan",
                model=settings.AI_MODEL_STANDARD,
                key_slot=slot,
                prompt_tokens=inp_tok,
                output_tokens=out_tok,
            )
        )
        db.commit()

        delta = json.loads(_strip_json_fences(resp.text or "{}"))
        if plan_type == "rps_pt":
            if delta.get("cpl"):
                base["capaian"]["cpl"] = delta["cpl"]
            if delta.get("cpmk"):
                base["capaian"]["cpmk"] = delta["cpmk"]
            if delta.get("pertemuan"):
                base["pertemuan"] = delta["pertemuan"]
            if delta.get("daftar_pustaka"):
                base["daftar_pustaka"] = delta["daftar_pustaka"]
        else:
            for k in ("kompetensi_awal", "model_pembelajaran"):
                if delta.get(k):
                    base["informasi_umum"][k] = delta[k]
            for k in ("capaian_pembelajaran", "tujuan_pembelajaran", "pemahaman_bermakna", "pertanyaan_pemantik", "pertemuan"):
                if delta.get(k):
                    base["komponen_inti"][k] = delta[k]
            for k in ("lkpd_ringkas", "glosarium", "daftar_pustaka"):
                if delta.get(k):
                    base["lampiran"][k] = delta[k]
    except Exception as exc:
        logger.warning("AI lesson plan delta fill fallback to template: %s", exc)
        base["_ai_note"] = "Menggunakan template standar (AI sedang tidak tersedia/offline)."

    return base


def extract_text_from_upload(filename: str, data: bytes) -> list[tuple[int, str]]:
    """Extracts [(page_number, text), ...] from PDF, DOCX, or TXT/MD."""
    lower = filename.lower()
    if lower.endswith(".pdf"):
        import fitz  # PyMuPDF

        doc = fitz.open(stream=data, filetype="pdf")
        pages = []
        for idx, page in enumerate(doc, start=1):
            txt = (page.get_text("text") or "").strip()
            if txt:
                pages.append((idx, txt))
        return pages or [(1, "")]

    if lower.endswith(".docx"):
        import io
        from docx import Document

        doc = Document(io.BytesIO(data))
        lines = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                if row_text:
                    lines.append(row_text)
        joined = "\n".join(lines)
        # Split pseudo-pages every ~2500 chars for citation readability
        pages = [(i + 1, joined[i * 2500 : (i + 1) * 2500]) for i in range(max(1, (len(joined) + 2499) // 2500))]
        return pages

    text = data.decode("utf-8", errors="ignore").strip()
    return [(1, text)]
