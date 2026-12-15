"""Seeds 2 realistic classrooms, 3 students, Forum posts/comments, Topics, Assignments, Practice Quiz,
2 rich Kurikulum-style E-Books (with editorial SVG cover/chapter illustrations ready out of the box),
RAG reference documents, and an Anti-Cheat Exam.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.auth import hash_password
from app.core.config import settings
from app.models.entities import (
    Announcement,
    AnnouncementComment,
    Assignment,
    Classroom,
    Ebook,
    EbookChapter,
    Enrollment,
    Exam,
    LessonPlan,
    ParentStudentLink,
    PracticeQuiz,
    SourceDocument,
    Topic,
    User,
    VectorChunk,
)
from app.services.curriculum_templates import blank_modul_ajar_template
from app.services.rag_service import chunk_text, fallback_embedding

SAMPLE_INFO_REF = """
Basis data (database) adalah kumpulan data terorganisir yang disimpan secara elektronik di dalam sistem komputer dan dikelola oleh Database Management System (DBMS). Komponen utama arsitektur basis data meliputi blok input pengguna, mesin pemroses query (query engine), pengelola penyimpanan (storage manager), dan katalog metadata.

Structured Query Language (SQL) adalah bahasa standar untuk berinteraksi dengan basis data relasional. Secara fungsional, SQL dibagi menjadi dua kelompok utama: Data Definition Language (DDL) yang mencakup perintah CREATE, ALTER, dan DROP untuk mendefinisikan struktur tabel, serta Data Manipulation Language (DML) yang mencakup perintah SELECT, INSERT, UPDATE, dan DELETE untuk mengolah isi data.

Primary Key (kunci utama) adalah kolom atau kombinasi kolom yang nilainya unik untuk mengidentifikasi setiap baris (record) pada tabel dan tidak boleh bernilai NULL. Foreign Key (kunci asing) menghubungkan satu tabel dengan Primary Key pada tabel lain guna menjaga integritas referensial antar tabel.

Normalisasi basis data adalah proses pengorganisasian tabel dan relasi untuk mengurangi redundansi data dan mencegah anomali insert, update, maupun delete. Bentuk normal yang paling umum diterapkan di sekolah dan industri adalah 1NF (nilai atomik), 2NF (menghilangkan ketergantungan parsial), dan 3NF (menghilangkan ketergantungan transitif).
""".strip()

SAMPLE_BIO_REF = """
Sel merupakan unit struktural dan fungsional terkecil penyusun makhluk hidup. Berdasarkan ada tidaknya membran inti, sel dibedakan menjadi sel prokariotik (tidak bermembran inti, contoh bakteri) dan sel eukariotik (memiliki membran inti, contoh sel hewan dan sel tumbuhan).

Organel utama dalam sel eukariotik meliputi nukleus (pusat pengendali genetik DNA), mitokondria (pusat respirasi seluler penghasil energi ATP), ribosom (tempat sintesis protein), retikulum endoplasma, badan Golgi, serta kloroplas dan dinding sel selulosa yang khas pada sel tumbuhan.
""".strip()


def _write_editorial_svg(filename: str, svg_body: str) -> str:
    img_dir = Path(settings.UPLOAD_DIR) / "ebook_images"
    img_dir.mkdir(parents=True, exist_ok=True)
    (img_dir / filename).write_text(svg_body.strip(), encoding="utf-8")
    return f"/uploads/ebook_images/{filename}"


def _create_seed_artworks() -> dict[str, str]:
    """Creates crisp, zero-token editorial textbook cover & chapter illustrations for initial demo."""
    cover_inf = _write_editorial_svg(
        "seed_cover_informatika.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">
          <defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f766e"/><stop offset="100%" stop-color="#134e4a"/></linearGradient></defs>
          <rect width="600" height="800" fill="url(#g1)"/>
          <circle cx="480" cy="180" r="170" fill="#14b8a6" opacity="0.18"/>
          <circle cx="110" cy="670" r="210" fill="#2dd4bf" opacity="0.12"/>
          <g transform="translate(130,360)" fill="none" stroke="#ccfbf1" stroke-width="6">
            <ellipse cx="170" cy="40" rx="130" ry="38" fill="#0d9488" fill-opacity="0.45"/>
            <path d="M40 40 v90 c0 22 58 38 130 38 s130-16 130-38 v-90" fill="#0d9488" fill-opacity="0.25"/>
            <path d="M40 130 v90 c0 22 58 38 130 38 s130-16 130-38 v-90" fill="#115e59" fill-opacity="0.35"/>
            <circle cx="85" cy="95" r="8" fill="#fde68a" stroke="none"/>
            <circle cx="85" cy="185" r="8" fill="#5eead4" stroke="none"/>
          </g>
        </svg>""",
    )
    cover_bio = _write_editorial_svg(
        "seed_cover_biologi.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">
          <defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#047857"/><stop offset="100%" stop-color="#064e3b"/></linearGradient></defs>
          <rect width="600" height="800" fill="url(#g2)"/>
          <circle cx="460" cy="210" r="180" fill="#34d399" opacity="0.16"/>
          <g transform="translate(120,340)">
            <ellipse cx="180" cy="150" rx="155" ry="115" fill="#10b981" fill-opacity="0.28" stroke="#a7f3d0" stroke-width="6"/>
            <circle cx="175" cy="145" r="52" fill="#fde68a" fill-opacity="0.85"/>
            <circle cx="165" cy="138" r="18" fill="#d97706" fill-opacity="0.7"/>
            <ellipse cx="265" cy="195" rx="34" ry="18" transform="rotate(-25 265 195)" fill="#6ee7b7" fill-opacity="0.75"/>
            <ellipse cx="95" cy="115" rx="28" ry="15" transform="rotate(20 95 115)" fill="#6ee7b7" fill-opacity="0.75"/>
          </g>
        </svg>""",
    )
    ch_dbms = _write_editorial_svg(
        "seed_ch_dbms.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 420">
          <rect width="960" height="420" rx="24" fill="#f0fdfa"/>
          <circle cx="840" cy="80" r="120" fill="#99f6e4" opacity="0.35"/>
          <circle cx="120" cy="360" r="110" fill="#ccfbf1" opacity="0.6"/>
          <rect x="90" y="135" width="190" height="145" rx="18" fill="#0f766e"/>
          <rect x="115" y="160" width="140" height="75" rx="8" fill="#ccfbf1"/>
          <rect x="145" y="250" width="80" height="10" rx="5" fill="#5eead4"/>
          <path d="M295 208 H385" stroke="#0d9488" stroke-width="8" stroke-dasharray="10 8" stroke-linecap="round"/>
          <rect x="400" y="115" width="180" height="185" rx="22" fill="#134e4a"/>
          <circle cx="490" cy="185" r="36" fill="none" stroke="#5eead4" stroke-width="8"/>
          <circle cx="490" cy="185" r="14" fill="#fde68a"/>
          <rect x="445" y="245" width="90" height="14" rx="7" fill="#99f6e4"/>
          <path d="M595 208 H685" stroke="#0d9488" stroke-width="8" stroke-dasharray="10 8" stroke-linecap="round"/>
          <g transform="translate(700,115)" fill="none" stroke="#0f766e" stroke-width="6">
            <ellipse cx="85" cy="30" rx="75" ry="22" fill="#2dd4bf" fill-opacity="0.35"/>
            <path d="M10 30 v65 c0 14 34 22 75 22 s75-8 75-22 v-65" fill="#14b8a6" fill-opacity="0.22"/>
            <path d="M10 95 v65 c0 14 34 22 75 22 s75-8 75-22 v-65" fill="#0d9488" fill-opacity="0.25"/>
          </g>
        </svg>""",
    )
    ch_sql = _write_editorial_svg(
        "seed_ch_sql.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 420">
          <rect width="960" height="420" rx="20" fill="#f8fafc"/>
          <rect x="65" y="75" width="330" height="270" rx="14" fill="#ffffff" stroke="#0f766e" stroke-width="4"/>
          <rect x="65" y="75" width="330" height="52" rx="12" fill="#0f766e"/>
          <circle cx="102" cy="101" r="10" fill="#fde68a"/>
          <rect x="128" y="94" width="150" height="14" rx="7" fill="#ccfbf1"/>
          <rect x="92" y="152" width="276" height="42" rx="8" fill="#f0fdfa" stroke="#99f6e4" stroke-width="2"/>
          <circle cx="116" cy="173" r="8" fill="#d97706"/>
          <rect x="138" y="167" width="130" height="12" rx="6" fill="#0f766e"/>
          <rect x="92" y="210" width="276" height="36" rx="8" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
          <rect x="112" y="222" width="175" height="11" rx="5" fill="#64748b"/>
          <rect x="92" y="262" width="276" height="36" rx="8" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
          <rect x="112" y="274" width="150" height="11" rx="5" fill="#94a3b8"/>
          <path d="M395 173 C475 173, 485 228, 565 228" fill="none" stroke="#d97706" stroke-width="6" stroke-dasharray="10 6"/>
          <polygon points="562,217 584,228 562,239" fill="#d97706"/>
          <rect x="585" y="75" width="310" height="270" rx="14" fill="#ffffff" stroke="#0f766e" stroke-width="4"/>
          <rect x="585" y="75" width="310" height="52" rx="12" fill="#134e4a"/>
          <rect x="615" y="94" width="165" height="14" rx="7" fill="#99f6e4"/>
          <rect x="612" y="152" width="256" height="38" rx="8" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
          <rect x="632" y="165" width="130" height="11" rx="5" fill="#64748b"/>
          <rect x="612" y="208" width="256" height="42" rx="8" fill="#fffbeb" stroke="#fcd34d" stroke-width="2"/>
          <circle cx="636" cy="229" r="8" fill="#d97706"/>
          <rect x="658" y="223" width="145" height="12" rx="6" fill="#92400e"/>
          <rect x="612" y="266" width="256" height="38" rx="8" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>
          <rect x="632" y="279" width="160" height="11" rx="5" fill="#94a3b8"/>
        </svg>""",
    )
    ch_bio = _write_editorial_svg(
        "seed_ch_bio.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 420">
          <rect width="960" height="420" rx="20" fill="#ecfdf5"/>
          <g transform="translate(80,65)">
            <ellipse cx="165" cy="145" rx="145" ry="95" fill="#ffffff" stroke="#047857" stroke-width="5"/>
            <ellipse cx="165" cy="145" rx="124" ry="74" fill="#d1fae5" fill-opacity="0.55" stroke="#10b981" stroke-width="3" stroke-dasharray="8 6"/>
            <path d="M95 145 Q130 105 165 145 T235 145" fill="none" stroke="#047857" stroke-width="6" stroke-linecap="round"/>
            <circle cx="115" cy="175" r="7" fill="#059669"/>
            <circle cx="205" cy="118" r="7" fill="#059669"/>
            <circle cx="220" cy="170" r="6" fill="#059669"/>
          </g>
          <path d="M425 210 H505" stroke="#047857" stroke-width="5" stroke-dasharray="9 7"/>
          <g transform="translate(520,45)">
            <ellipse cx="185" cy="165" rx="170" ry="128" fill="#ffffff" stroke="#047857" stroke-width="5"/>
            <ellipse cx="185" cy="165" rx="152" ry="110" fill="#d1fae5" fill-opacity="0.4"/>
            <circle cx="170" cy="155" r="56" fill="#fef3c7" stroke="#d97706" stroke-width="4"/>
            <circle cx="160" cy="148" r="20" fill="#d97706" fill-opacity="0.7"/>
            <ellipse cx="282" cy="122" rx="34" ry="17" transform="rotate(-24 282 122)" fill="#10b981" fill-opacity="0.55" stroke="#047857" stroke-width="3"/>
            <ellipse cx="272" cy="222" rx="36" ry="18" transform="rotate(20 272 222)" fill="#34d399" fill-opacity="0.6" stroke="#047857" stroke-width="3"/>
            <path d="M72 195 Q105 225 138 205" fill="none" stroke="#0f766e" stroke-width="6" stroke-linecap="round"/>
            <path d="M68 214 Q105 244 142 224" fill="none" stroke="#0f766e" stroke-width="5" stroke-linecap="round"/>
            <circle cx="95" cy="120" r="14" fill="#6ee7b7" stroke="#047857" stroke-width="3"/>
          </g>
        </svg>""",
    )
    return {"cover_inf": cover_inf, "cover_bio": cover_bio, "ch_dbms": ch_dbms, "ch_sql": ch_sql, "ch_bio": ch_bio}


def seed_demo_data(db: Session) -> None:
    """Idempotent demo seed so all 4 roles, 2 classrooms, Library, Forum, and Exam work immediately."""
    arts = _create_seed_artworks()
    if db.query(User).filter(User.email == "guru@sekolah.id").first():
        # Ensure existing demo chapters always have their editorial illustrations populated
        title_art_map = {
            "Pengantar Basis Data & Arsitektur DBMS": arts["ch_dbms"],
            "Bahasa SQL: DDL, DML & Relasi Kunci": arts["ch_sql"],
            "Sel Prokariotik, Eukariotik & Organel Inti": arts["ch_bio"],
        }
        changed = False
        for ch in db.query(EbookChapter).filter(EbookChapter.hero_image_url.is_(None)).all():
            if ch.title in title_art_map:
                ch.hero_image_url = title_art_map[ch.title]
                ch.image_ocr_status = "clean_verified"
                changed = True
        if changed:
            db.commit()
        return

    pw = hash_password("demo1234")
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    expires = now + timedelta(days=90)

    guru = User(
        name="Sari Wijaya, S.Pd.",
        email="guru@sekolah.id",
        password_hash=pw,
        role="teacher",
        school_name="SMA Negeri 1 Nusantara",
        drive_connected=True,
        drive_email="sari.wijaya@belajar.id",
        subscription_plan="guru_pro",
        subscription_expires_at=expires,
    )
    siswa = User(name="Raka Pratama", email="siswa@sekolah.id", password_hash=pw, role="student", school_name="SMA Negeri 1 Nusantara")
    siswa2 = User(name="Nadia Putri", email="nadia@sekolah.id", password_hash=pw, role="student", school_name="SMA Negeri 1 Nusantara")
    siswa3 = User(name="Bima Santoso", email="bima@sekolah.id", password_hash=pw, role="student", school_name="SMA Negeri 1 Nusantara")
    ortu = User(name="Hendra Pratama", email="ortu@sekolah.id", password_hash=pw, role="parent", school_name="SMA Negeri 1 Nusantara")
    kepsek = User(name="Drs. Made Suryawan, M.Pd.", email="kepsek@sekolah.id", password_hash=pw, role="principal", school_name="SMA Negeri 1 Nusantara")
    db.add_all([guru, siswa, siswa2, siswa3, ortu, kepsek])
    db.flush()

    db.add(ParentStudentLink(parent_id=ortu.id, student_id=siswa.id))

    # --- CLASSROOM 1: INFORMATIKA X-A ---
    k1 = Classroom(
        teacher_id=guru.id,
        name="Informatika X-A",
        subject="Informatika",
        level="SMA",
        grade_phase="Fase E / Kelas X",
        class_code="INF10A",
        banner_color="teal",
        chatbot_active_until=expires,
    )
    # --- CLASSROOM 2: BIOLOGI XI-IPA 1 ---
    k2 = Classroom(
        teacher_id=guru.id,
        name="Biologi XI-IPA 1",
        subject="Biologi",
        level="SMA",
        grade_phase="Fase F / Kelas XI",
        class_code="BIO11A",
        banner_color="emerald",
        chatbot_active_until=expires,
    )
    db.add_all([k1, k2])
    db.flush()

    for s in (siswa, siswa2, siswa3):
        db.add(Enrollment(classroom_id=k1.id, student_id=s.id))
    for s in (siswa, siswa2):
        db.add(Enrollment(classroom_id=k2.id, student_id=s.id))

    # Topics for K1
    t_guide = Topic(classroom_id=k1.id, name="Panduan & RPS", position=1)
    t_mat = Topic(classroom_id=k1.id, name="Materi & E-Book", position=2)
    t_task = Topic(classroom_id=k1.id, name="Tugas", position=3)
    t_quiz = Topic(classroom_id=k1.id, name="Kuis Latihan", position=4)
    t_exam = Topic(classroom_id=k1.id, name="Penilaian / Ujian", position=5)
    db.add_all([t_guide, t_mat, t_task, t_quiz, t_exam])
    db.flush()

    # Forum announcements + comments
    ann1 = Announcement(
        classroom_id=k1.id,
        author_id=guru.id,
        content="Selamat datang di kelas Informatika X-A! Silakan baca Modul Ajar (RPS) di tab Tugas Kelas → Panduan & RPS, lalu pelajari E-Book Bab 1 sebelum pertemuan hari Rabu.",
    )
    ann2 = Announcement(
        classroom_id=k1.id,
        author_id=guru.id,
        content="Pengingat: Kuis Latihan SQL sudah dibuka (bisa dikerjakan santai untuk latihan sebelum Ujian Sumatif anti-curang minggu depan).",
    )
    db.add_all([ann1, ann2])
    db.flush()
    db.add(AnnouncementComment(announcement_id=ann1.id, author_id=siswa.id, content="Siap Bu! E-Book Bab 1 sudah bisa dibuka dan Peta Konsepnya jelas sekali."))
    db.add(AnnouncementComment(announcement_id=ann1.id, author_id=siswa2.id, content="Baik Bu Sari, terima kasih informasinya."))

    # Assignments
    db.add_all([
        Assignment(
            classroom_id=k1.id,
            topic_id=t_task.id,
            teacher_id=guru.id,
            title="Tugas 1: Merancang Skema Tabel Perpustakaan Sekolah",
            instructions="Buat minimal 3 tabel (Buku, Anggota, Peminjaman), tentukan Primary Key dan Foreign Key masing-masing tabel, lalu jelaskan relasinya dalam 1 paragraf atau unggah PDF/gambar skema.",
            due_at=now + timedelta(days=3),
            max_score=100.0,
        ),
        Assignment(
            classroom_id=k1.id,
            topic_id=t_task.id,
            teacher_id=guru.id,
            title="Tugas 2: Klasifikasi Perintah SQL (DDL vs DML)",
            instructions="Kelompokkan 10 perintah SQL yang ada di E-Book Bab 2 ke dalam DDL atau DML beserta contoh penggunaannya.",
            due_at=now + timedelta(days=6),
            max_score=100.0,
        ),
    ])

    # Formative Practice Quiz (Non-Exam)
    db.add(
        PracticeQuiz(
            classroom_id=k1.id,
            topic_id=t_quiz.id,
            teacher_id=guru.id,
            title="Kuis Latihan Cepat: Dasar DBMS & SQL",
            description="Latihan formatif santai (bukan ujian anti-curang). Langsung keluar skor dan pembahasan setelah selesai.",
            questions_json=[
                {
                    "id": "pq1",
                    "prompt": "Perangkat lunak khusus yang mengelola penyimpanan dan pencarian basis data disebut...",
                    "options": ["DBMS", "Browser", "Compiler", "Spreadsheet"],
                    "correct_index": 0,
                    "explanation": "DBMS (Database Management System) bertugas mengelola, mengamankan, dan mengeksekusi query basis data.",
                },
                {
                    "id": "pq2",
                    "prompt": "Perintah CREATE TABLE dan DROP TABLE termasuk kelompok...",
                    "options": ["DDL (Data Definition Language)", "DML (Data Manipulation Language)", "CSS", "HTTP"],
                    "correct_index": 0,
                    "explanation": "DDL dipakai untuk mendefinisikan atau mengubah struktur tabel.",
                },
                {
                    "id": "pq3",
                    "prompt": "Mengapa kolom Nama Siswa tidak cocok dijadikan Primary Key?",
                    "options": [
                        "Karena dua siswa bisa memiliki nama persis sama (tidak unik)",
                        "Karena teks tidak bisa disimpan di tabel",
                        "Karena Primary Key harus berupa gambar",
                        "Karena SQL tidak mendukung huruf",
                    ],
                    "correct_index": 0,
                    "explanation": "Primary Key wajib unik untuk setiap baris, sehingga NISN lebih tepat daripada nama.",
                },
            ],
        )
    )

    # Lesson Plan (Modul Ajar Kurikulum Merdeka)
    plan_json = blank_modul_ajar_template(
        teacher_name=guru.name,
        school_name=guru.school_name,
        subject="Informatika",
        level="SMA",
        grade_phase="Fase E / Kelas X",
        topic="Basis Data Relasional & SQL Dasar",
        meetings_count=3,
    )
    plan_json["komponen_inti"]["pertemuan"] = [
        {
            "pertemuan_ke": 1,
            "judul_pertemuan": "Pengantar Basis Data & Arsitektur DBMS",
            "pendahuluan": "Apersepsi penggunaan data di aplikasi sekolah (e-rapor, perpustakaan) dan pertanyaan pemantik (15 menit).",
            "inti": "Eksplorasi E-Book Bab 1, membaca Peta Konsep DBMS, dan diskusi identifikasi entitas data sekolah (60 menit).",
            "penutup": "Refleksi pemahaman dan Mini-Quiz interaktif di E-Book (15 menit).",
            "diferensiasi": "Visual: diagram arsitektur Mermaid; Praktik: merancang skema tabel perpustakaan.",
        },
        {
            "pertemuan_ke": 2,
            "judul_pertemuan": "Bahasa SQL: DDL, DML & Relasi Kunci",
            "pendahuluan": "Review cepat konsep tabel dan Primary Key (10 menit).",
            "inti": "Praktik membedakan DDL (CREATE/ALTER) dan DML (SELECT/INSERT) serta relasi Foreign Key (65 menit).",
            "penutup": "Tanya jawab bersama AI Tutor RAG kelas dan umpan balik LKPD (15 menit).",
            "diferensiasi": "Kelompok cepat: tantangan query JOIN; Kelompok terbimbing: latihan template SELECT.",
        },
        {
            "pertemuan_ke": 3,
            "judul_pertemuan": "Normalisasi Data & Evaluasi Sumatif",
            "pendahuluan": "Studi kasus data ganda pada pendaftaran ekstrakurikuler (10 menit).",
            "inti": "Latihan normalisasi 1NF–3NF dan ujian sumatif via Exam PWA anti-curang (65 menit).",
            "penutup": "Pembahasan hasil ujian dan refleksi capaian belajar (15 menit).",
            "diferensiasi": "Pengayaan: desain ERD kantin digital; Remedial: review terpandu bersama AI Tutor.",
        },
    ]
    lp = LessonPlan(
        classroom_id=k1.id,
        teacher_id=guru.id,
        plan_type="modul_ajar_sma_smk",
        title="Modul Ajar: Basis Data Relasional & SQL Dasar",
        topic="Basis Data Relasional & SQL Dasar",
        meetings_count=3,
        content_json=plan_json,
        is_template=True,
        is_published=True,
    )
    db.add(lp)
    db.flush()

    # RAG Documents (K1 & K2)
    doc1 = SourceDocument(
        classroom_id=k1.id,
        teacher_id=guru.id,
        title="Buku Pegangan Guru: Pengantar Basis Data & SQL",
        filename="pengantar_basis_data_sql.pdf",
        author_citation="Sari Wijaya & Tim Informatika (2026)",
        page_count=4,
        chunk_count=0,
    )
    doc2 = SourceDocument(
        classroom_id=k2.id,
        teacher_id=guru.id,
        title="Modul Referensi Biologi: Struktur & Fungsi Sel",
        filename="biologi_sel_fase_f.pdf",
        author_citation="Kemendikdasmen RI & Tim Biologi (2026)",
        page_count=2,
        chunk_count=0,
    )
    db.add_all([doc1, doc2])
    db.flush()

    chunks1 = chunk_text(SAMPLE_INFO_REF, chunk_size=420, overlap=60)
    for idx, ch in enumerate(chunks1):
        db.add(VectorChunk(classroom_id=k1.id, document_id=doc1.id, doc_title=doc1.title, page_number=idx + 1, chunk_index=idx, text=ch, embedding=fallback_embedding(ch, dim=128)))
    doc1.chunk_count = len(chunks1)

    chunks2 = chunk_text(SAMPLE_BIO_REF, chunk_size=420, overlap=60)
    for idx, ch in enumerate(chunks2):
        db.add(VectorChunk(classroom_id=k2.id, document_id=doc2.id, doc_title=doc2.title, page_number=idx + 1, chunk_index=idx, text=ch, embedding=fallback_embedding(ch, dim=128)))
    doc2.chunk_count = len(chunks2)

    # E-BOOK 1: INFORMATIKA (Rich Kurikulum Merdeka Textbook!)
    eb1 = Ebook(
        classroom_id=k1.id,
        lesson_plan_id=lp.id,
        teacher_id=guru.id,
        title="Basis Data Relasional & SQL Dasar",
        subtitle="Buku Ajar Interaktif Informatika Fase E (Kelas X SMA)",
        book_style="kurikulum_merdeka",
        cover_accent="teal",
        cover_image_url=arts["cover_inf"],
        outline_json=[
            {"chapter_number": 1, "title": "Pengantar Basis Data & Arsitektur DBMS", "focus": "Konsep basis data dan komponen DBMS"},
            {"chapter_number": 2, "title": "Bahasa SQL: DDL, DML & Relasi Kunci", "focus": "Perbedaan DDL dan DML, Primary Key, Foreign Key"},
            {"chapter_number": 3, "title": "Normalisasi Basis Data (1NF–3NF)", "focus": "Mencegah redundansi dan anomali data"},
        ],
        bibliography_json=[{"source": doc1.title, "pages": [1, 2, 3, 4]}],
        is_published=True,
    )
    # E-BOOK 2: BIOLOGI (So the Digital Library shows books grouped by class!)
    eb2 = Ebook(
        classroom_id=k2.id,
        teacher_id=guru.id,
        title="Struktur & Fungsi Sel Makhluk Hidup",
        subtitle="Buku Ajar Interaktif Biologi Fase F (Kelas XI SMA)",
        book_style="kurikulum_merdeka",
        cover_accent="emerald",
        cover_image_url=arts["cover_bio"],
        outline_json=[
            {"chapter_number": 1, "title": "Sel Prokariotik, Eukariotik & Organel Inti", "focus": "Perbedaan struktur sel dan fungsi organel"},
        ],
        bibliography_json=[{"source": doc2.title, "pages": [1, 2]}],
        is_published=True,
    )
    db.add_all([eb1, eb2])
    db.flush()

    db.add_all([
        EbookChapter(
            ebook_id=eb1.id,
            chapter_number=1,
            title="Pengantar Basis Data & Arsitektur DBMS",
            hero_image_url=arts["ch_dbms"],
            image_ocr_status="clean_verified",
            rolling_summary="Bab 1 menjelaskan pengertian basis data, peran DBMS, dan 4 komponen utama arsitektur basis data.",
            content_json={
                "keywords": ["Basis Data", "DBMS", "Query Engine", "Storage Manager", "Metadata"],
                "learning_objectives": [
                    "Menjelaskan pengertian basis data dan perannya di aplikasi sehari-hari.",
                    "Mengidentifikasi empat komponen utama arsitektur DBMS.",
                    "Membedakan penyimpanan berkas manual dengan sistem basis data relasional.",
                ],
                "apersepsi": "Bayangkan sekolahmu memiliki 1.200 siswa, 40 mata pelajaran, dan puluhan ribu nilai ujian. Jika semua dicatat di buku tulis terpisah, berapa lama waktu yang dibutuhkan untuk mencari rapor satu siswa? Di sinilah basis data bekerja di balik layar!",
                "concept_map_mermaid": 'flowchart TD\n  A["Basis Data & DBMS"] --> B["Blok Input Pengguna"]\n  A --> C["Mesin Query (Query Engine)"]\n  A --> D["Storage Manager"]\n  A --> E["Katalog Metadata"]\n  B --> C\n  C --> D',
                "sections": [
                    {
                        "heading": "1.1 Apa Itu Basis Data dan DBMS?",
                        "paragraphs": [
                            "Basis data (database) adalah kumpulan data terorganisir yang disimpan secara elektronik di dalam sistem komputer agar mudah dicari, diperbarui, dan dijaga keamanannya [REF:1].",
                            "Untuk mengelola basis data secara efisien, digunakan perangkat lunak khusus bernama Database Management System (DBMS) seperti PostgreSQL, MySQL, atau SQLite [REF:1].",
                        ],
                        "key_points": [
                            "Data tersusun rapi dalam bentuk tabel (baris/record dan kolom/atribut)",
                            "DBMS menjamin akses cepat, konsisten, dan aman bagi banyak pengguna",
                            "Mengurangi pencatatan berulang (redundansi) dibanding arsip manual",
                        ],
                        "comparison_table": {
                            "headers": ["Aspek", "Arsip File / Spreadsheet Biasa", "Sistem Basis Data (DBMS)"],
                            "rows": [
                                ["Redundansi Data", "Tinggi (sering duplikat antar file)", "Rendah (terpusat & terelasi)"],
                                ["Akses Bersamaan", "Rentan bentrok saat diedit banyak orang", "Aman (transaksi & locking)"],
                                ["Keamanan & Hak Akses", "Terbatas per file", "Detail per tabel & peran pengguna"],
                            ],
                        },
                    },
                    {
                        "heading": "1.2 Komponen Utama Arsitektur Basis Data",
                        "paragraphs": [
                            "Sebuah sistem basis data modern terdiri atas empat blok penting: blok input pengguna, mesin pemroses query (query engine), pengelola penyimpanan (storage manager), serta katalog metadata yang mencatat struktur tabel [REF:1].",
                            "Saat siswa membuka nilai di aplikasi sekolah, permintaan tersebut diterjemahkan oleh query engine lalu diambil secara presisi dari storage manager dalam hitungan milidetik.",
                        ],
                        "key_points": [
                            "Blok Input: antarmuka aplikasi/pengguna",
                            "Query Engine: menerjemahkan perintah SQL menjadi rencana eksekusi",
                            "Storage Manager & Metadata: mengatur file fisik dan struktur skema",
                        ],
                        "worked_example": {
                            "problem": "Seorang guru mencari nilai Informatika siswa bernama Raka Pratama melalui aplikasi sekolah. Urutkan alur kerja komponen DBMS yang terlibat!",
                            "steps": [
                                "Aplikasi mengirim perintah pencarian melalui Blok Input Pengguna.",
                                "Query Engine memeriksa struktur kolom pada Katalog Metadata dan menyusun rencana pencarian tercepat.",
                                "Storage Manager mengambil baris data milik Raka Pratama dari penyimpanan dan mengembalikannya ke layar guru.",
                            ],
                            "conclusion": "Keempat komponen bekerja berurutan sehingga pencarian ribuan data selesai dalam hitungan milidetik.",
                        },
                    },
                ],
                "did_you_know": "Tahukah kamu? Setiap kali kamu mengirim pesan WhatsApp atau mengecek saldo e-wallet, sistem DBMS di server memproses ribuan transaksi per detik tanpa data saling tertukar!",
                "case_study": {
                    "title": "Studi Kasus: Perpustakaan Digital Sekolah",
                    "scenario": "Perpustakaan SMA Nusantara sering kesulitan melacak buku yang terlambat dikembalikan karena masih dicatat di buku tulis. Petugas ingin memindahkan pencatatan ke basis data relasional.",
                    "discussion_prompt": "Tabel apa saja yang minimal harus dibuat agar data buku, anggota, dan peminjaman tidak bercampur?",
                },
                "activity_lkpd": {
                    "title": "Aktivitas Kelompok (LKPD): Memetakan Entitas Sekolah",
                    "steps": [
                        "Bentuk kelompok beranggotakan 3–4 siswa.",
                        "Pilih satu unit di sekolah (Kantin, UKS, atau Ekstrakurikuler).",
                        "Tuliskan minimal 2 tabel beserta 4 kolom atribut yang dibutuhkan untuk menyimpan datanya.",
                    ],
                },
                "reflection_prompts": [
                    "Bagian mana dari arsitektur DBMS yang menurutmu paling mudah dipahami?",
                    "Berikan 1 contoh aplikasi di HP-mu yang menurutmu pasti menggunakan basis data!",
                ],
                "summary": "Basis data menyimpan informasi secara terstruktur melalui DBMS yang terdiri dari blok input, query engine, storage manager, dan katalog metadata.",
                "mini_quiz": [
                    {
                        "question": "Komponen DBMS yang bertugas menerjemahkan dan memproses perintah pencarian data disebut...",
                        "options": ["Query Engine", "Kertas Arsip", "Printer Driver", "Antivirus"],
                        "correct_index": 0,
                        "explanation": "Query Engine bertugas mengurai dan mengeksekusi perintah query (seperti SQL) terhadap data yang tersimpan.",
                    }
                ],
                "glossary": [
                    {"term": "DBMS", "definition": "Database Management System, perangkat lunak pengelola basis data."},
                    {"term": "Metadata", "definition": "Data yang mendeskripsikan struktur tabel, tipe kolom, dan relasi di dalam basis data."},
                ],
                "citations": [{"ref_id": 1, "source": doc1.title, "page": 1, "excerpt": chunks1[0][:150] if chunks1 else ""}],
            },
        ),
        EbookChapter(
            ebook_id=eb1.id,
            chapter_number=2,
            title="Bahasa SQL: DDL, DML & Relasi Kunci",
            hero_image_url=arts["ch_sql"],
            image_ocr_status="clean_verified",
            rolling_summary="Bab 2 membedakan perintah SQL DDL dan DML serta menjelaskan fungsi Primary Key dan Foreign Key.",
            content_json={
                "keywords": ["SQL", "DDL", "DML", "Primary Key", "Foreign Key"],
                "learning_objectives": [
                    "Membedakan perintah DDL (CREATE, ALTER, DROP) dan DML (SELECT, INSERT, UPDATE, DELETE).",
                    "Menentukan Primary Key dan Foreign Key pada rancangan tabel relasional.",
                ],
                "apersepsi": "Jika basis data adalah sebuah perpustakaan raksasa, maka SQL adalah bahasa yang kamu pakai untuk meminta pustakawan mengambilkan buku tertentu dalam sekejap.",
                "concept_map_mermaid": 'flowchart LR\n  SQL["Bahasa SQL"] --> DDL["DDL: Struktur Tabel<br/>CREATE, ALTER, DROP"]\n  SQL --> DML["DML: Olah Isi Data<br/>SELECT, INSERT, UPDATE, DELETE"]\n  SQL --> KEY["Relasi Kunci<br/>Primary Key & Foreign Key"]',
                "sections": [
                    {
                        "heading": "2.1 Pembagian SQL: DDL vs DML",
                        "paragraphs": [
                            "Structured Query Language (SQL) merupakan bahasa standar untuk berinteraksi dengan basis data relasional. SQL dibagi menjadi dua kelompok utama: Data Definition Language (DDL) dan Data Manipulation Language (DML) [REF:1].",
                            "DDL (CREATE, ALTER, DROP) digunakan untuk membangun atau mengubah kerangka tabel, sedangkan DML (SELECT, INSERT, UPDATE, DELETE) digunakan untuk membaca dan memanipulasi baris data di dalamnya [REF:1].",
                        ],
                        "key_points": [
                            "DDL mengatur struktur (ibarat membangun rak buku)",
                            "DML mengatur isi data (ibarat menaruh, mencari, dan mengambil buku)",
                        ],
                        "comparison_table": {
                            "headers": ["Kelompok", "Perintah Utama", "Objek yang Dipengaruhi"],
                            "rows": [
                                ["DDL", "CREATE, ALTER, DROP", "Struktur tabel & skema basis data"],
                                ["DML", "SELECT, INSERT, UPDATE, DELETE", "Baris isi data di dalam tabel"],
                            ],
                        },
                    },
                    {
                        "heading": "2.2 Primary Key & Foreign Key",
                        "paragraphs": [
                            "Primary Key adalah kolom unik yang membedakan setiap baris data (misalnya NISN siswa) dan tidak boleh kosong (NULL) [REF:2].",
                            "Foreign Key menghubungkan satu tabel dengan Primary Key tabel lain untuk menjaga integritas referensial sehingga tidak ada data peminjaman yang menunjuk ke siswa fiktif [REF:2].",
                        ],
                        "key_points": ["Primary Key wajib unik dan NOT NULL", "Foreign Key mengikat relasi antar tabel"],
                    },
                ],
                "did_you_know": "Tahukah kamu? Hampir semua aplikasi web modern—mulai dari e-commerce hingga sistem perbankan—masih mengandalkan perintah SELECT, INSERT, UPDATE, dan DELETE yang diciptakan sejak tahun 1970-an!",
                "case_study": {
                    "title": "Studi Kasus: Memilih Primary Key Siswa",
                    "scenario": "Dua siswa di kelas X memiliki nama persis sama: 'Andi Saputra'. Jika guru menjadikan kolom 'Nama' sebagai Primary Key, sistem menolak pendaftaran siswa kedua.",
                    "discussion_prompt": "Kolom apa yang seharusnya dipilih sebagai Primary Key dan mengapa?",
                },
                "activity_lkpd": {
                    "title": "Aktivitas Mandiri: Klasifikasi Perintah SQL",
                    "steps": [
                        "Kelompokkan perintah berikut ke DDL atau DML: CREATE TABLE, SELECT, DROP TABLE, UPDATE, INSERT.",
                        "Tuliskan 1 contoh relasi Primary Key -> Foreign Key antara tabel Siswa dan tabel Nilai.",
                    ],
                },
                "reflection_prompts": ["Apa beda utama DDL dan DML dalam satu kalimat versimu sendiri?"],
                "summary": "SQL terdiri dari DDL untuk struktur tabel dan DML untuk pengolahan isi data, sedangkan Primary Key dan Foreign Key menjaga keunikan serta relasi antar tabel.",
                "mini_quiz": [
                    {
                        "question": "Manakah kelompok perintah SQL yang termasuk Data Manipulation Language (DML)?",
                        "options": ["SELECT, INSERT, UPDATE, DELETE", "CREATE, ALTER, DROP", "PING, TRACEROUTE", "HTML, CSS, JS"],
                        "correct_index": 0,
                        "explanation": "DML berfokus pada manipulasi isi data di dalam tabel.",
                    }
                ],
                "glossary": [
                    {"term": "DDL", "definition": "Data Definition Language — perintah SQL untuk mendefinisikan struktur tabel."},
                    {"term": "DML", "definition": "Data Manipulation Language — perintah SQL untuk mengolah isi data tabel."},
                ],
                "citations": [
                    {"ref_id": 1, "source": doc1.title, "page": 2, "excerpt": chunks1[1][:150] if len(chunks1) > 1 else ""},
                    {"ref_id": 2, "source": doc1.title, "page": 3, "excerpt": chunks1[2][:150] if len(chunks1) > 2 else ""},
                ],
            },
        ),
        EbookChapter(
            ebook_id=eb2.id,
            chapter_number=1,
            title="Sel Prokariotik, Eukariotik & Organel Inti",
            hero_image_url=arts["ch_bio"],
            image_ocr_status="clean_verified",
            rolling_summary="Bab 1 membedakan sel prokariotik dan eukariotik beserta fungsi organel inti sel.",
            content_json={
                "keywords": ["Sel Prokariotik", "Sel Eukariotik", "Mitokondria", "Nukleus", "Kloroplas"],
                "learning_objectives": [
                    "Membedakan struktur sel prokariotik dan sel eukariotik.",
                    "Menjelaskan fungsi organel utama penyusun sel hewan dan tumbuhan.",
                ],
                "apersepsi": "Tubuh manusia tersusun dari sekitar 37 triliun sel yang bekerja seperti kota kecil dengan pembangkit listrik, pusat komando, dan pabrik proteinnya sendiri.",
                "concept_map_mermaid": 'flowchart TD\n  S["Sel Makhluk Hidup"] --> P["Prokariotik<br/>(Tanpa membran inti)"]\n  S --> E["Eukariotik<br/>(Bermembran inti)"]\n  E --> O1["Nukleus (DNA)"]\n  E --> O2["Mitokondria (ATP)"]\n  E --> O3["Ribosom (Protein)"]',
                "sections": [
                    {
                        "heading": "1.1 Perbedaan Sel Prokariotik dan Eukariotik",
                        "paragraphs": [
                            "Sel merupakan unit struktural dan fungsional terkecil penyusun makhluk hidup [REF:1]. Berdasarkan ada tidaknya membran inti, sel dibedakan menjadi prokariotik (bakteri) dan eukariotik (hewan, tumbuhan, fungi) [REF:1].",
                        ],
                        "key_points": ["Prokariotik: tidak bermembran inti", "Eukariotik: bermembran inti & organel lengkap"],
                        "comparison_table": {
                            "headers": ["Ciri", "Sel Prokariotik", "Sel Eukariotik"],
                            "rows": [
                                ["Membran Inti", "Tidak ada", "Ada (Nukleus sejati)"],
                                ["Contoh Organisme", "Bakteri & Archaea", "Hewan, Tumbuhan, Jamur"],
                            ],
                        },
                    }
                ],
                "did_you_know": "Tahukah kamu? Mitokondria memiliki DNA-nya sendiri dan dipercaya berasal dari bakteri purba yang bersimbiosis di dalam sel jutaan tahun lalu!",
                "summary": "Sel terbagi menjadi prokariotik dan eukariotik; organel seperti nukleus, mitokondria, dan ribosom menjalankan fungsi vital kehidupan.",
                "mini_quiz": [
                    {
                        "question": "Organel yang berperan sebagai pusat respirasi seluler penghasil energi ATP adalah...",
                        "options": ["Mitokondria", "Dinding Sel", "Vakuola", "Sitoplasma"],
                        "correct_index": 0,
                        "explanation": "Mitokondria menghasilkan sebagian besar energi sel dalam bentuk ATP.",
                    }
                ],
                "glossary": [{"term": "ATP", "definition": "Adenosin Trifosfat, molekul pembawa energi utama di dalam sel."}],
                "citations": [{"ref_id": 1, "source": doc2.title, "page": 1, "excerpt": chunks2[0][:150] if chunks2 else ""}],
            },
        ),
    ])

    # Anti-Cheat Exam
    db.add(
        Exam(
            classroom_id=k1.id,
            teacher_id=guru.id,
            title="Ujian Sumatif: Basis Data Relasional & SQL Dasar",
            exam_code="EXM-DEMO01",
            duration_minutes=30,
            penalty_per_violation=5.0,
            max_violations_before_lock=3,
            shuffle_questions=True,
            is_active=True,
            unlock_code="BUKA123",
            questions_json=[
                {"id": "q1", "kind": "mcq", "prompt": "Perintah SQL yang digunakan untuk mengambil dan menampilkan data dari tabel adalah...", "options": ["SELECT", "CREATE", "DROP", "ALTER"], "correct_index": 0, "points": 20},
                {"id": "q2", "kind": "mcq", "prompt": "Manakah syarat mutlak dari sebuah Primary Key pada tabel relasional?", "options": ["Nilainya unik dan tidak boleh NULL", "Boleh kosong dan boleh duplikat", "Harus berupa teks panjang", "Hanya boleh dipakai di perintah DROP"], "correct_index": 0, "points": 20},
                {"id": "q3", "kind": "mcq", "prompt": "Perintah CREATE TABLE dan ALTER TABLE termasuk ke dalam kelompok...", "options": ["DDL (Data Definition Language)", "DML (Data Manipulation Language)", "HTML", "Network Protocol"], "correct_index": 0, "points": 20},
                {"id": "q4", "kind": "mcq", "prompt": "Tujuan utama normalisasi basis data (1NF–3NF) adalah...", "options": ["Mengurangi redundansi data dan mencegah anomali perubahan", "Memperbesar ukuran file basis data", "Menghapus seluruh Foreign Key", "Mengganti semua tabel menjadi file teks biasa"], "correct_index": 0, "points": 20},
                {"id": "q5", "kind": "essay", "prompt": "Jelaskan dengan bahasamu sendiri perbedaan Primary Key dan Foreign Key serta berikan 1 contoh pada sistem perpustakaan sekolah!", "points": 20},
            ],
        )
    )
    db.commit()
