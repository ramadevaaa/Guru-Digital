# ARCHITECTURE.md — Arsitektur Teknis, Ekonomi Token, dan Peta Perbaikan

Dokumen ini menjelaskan struktur teknis proyek **Guru Digital (`Project RPS`)** saat ini serta daftar perbaikan spesifik yang **wajib** diselesaikan untuk menyelaraskan kode dengan `PRD.md` dan `DESIGN.md`.

---

## 1. Struktur Monorepo & Deployment

```text
Project RPS/
├── AGENTS.md                 # Konstitusi & larangan keras agen AI
├── PRD.md                    # Kebutuhan produk hulu ke hilir
├── DESIGN.md                 # Sistem desain ramah guru senior & layout buku cetak
├── ARCHITECTURE.md           # Arsitektur teknis & peta refactoring (dokumen ini)
├── backend/                  # FastAPI + SQLAlchemy + RAG + 5-Key Gemini Pool + Exam Engine
│   ├── app/
│   │   ├── api/routes.py
│   │   ├── core/             # config.py, database.py, auth.py, gemini_pool.py
│   │   ├── models/entities.py
│   │   └── services/         # curriculum_templates, rag_service, ebook_service,
│   │                         # chatbot_service, teacher_agent_service, exam_service,
│   │                         # drive_service, seed_service
│   └── tests/test_core.py
├── apps/
│   ├── web/                  # Main PWA (React 19 + Vite 6 + Tailwind v4 + PWA) -> :5173
│   └── exam/                 # Subdomain Exam PWA Anti-Curang (ringan ~74kB gzip) -> :5174
```

### Target Lingkungan Eksekusi
- **Local Development (Zero-Setup):** Python 3.12 (`backend/.venv` via `uv`), SQLite (`backend/data/guru_digital.db`), vector chunk tersimpan di tabel SQLite (`VectorChunk`), mirror Google Drive lokal di `backend/uploads/drive_mirror/`.
- **Production (Cloudways / PaaS):** PostgreSQL + ekstensi `pgvector`, Google Drive API v3 (`scope: drive.file`), dua domain PWA terpisah (`app.<domain>.id` dan `exam.<domain>.id`).

---

## 2. Arsitektur AI, Rotasi 5 API Key, dan Penghematan Token

### A. Pool 5 API Key Gemini (`backend/app/core/gemini_pool.py`)
- Membaca 5 slot environment: `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`, `GEMINI_API_KEY_4`, `GEMINI_API_KEY_5`.
- **Round-Robin Thread-Safe:** Membagi request secara merata antar key sehat.
- **Penanganan Kuota (`429`):**
  - Jika error `429` biasa (per-menit), key terkait masuk *cooldown* **65 detik** dan otomatis pindah ke key berikutnya.
  - Jika error mengandung `limit: 0` (model tidak diizinkan pada paket gratis), sistem **fail-fast** tanpa membuang waktu tidur/retry antar key.
  - Kesalahan sementara (`500/503`) di-retry singkat (2s, 4s).
- **Keamanan Key:** Nilai key tidak pernah dicetak di log maupun dikirim ke API; hanya nomor slot (`1..5`).

### B. Kebijakan Gambar AI (Temuan Free Tier)
- Hasil uji langsung menunjukkan **Google AI Studio Free Tier memiliki `limit: 0` untuk model gambar Gemini** (`gemini-2.5-flash-image`, `gemini-3.1-flash-image`).
- Oleh karena itu, `backend/app/services/ebook_service.py` memisahkan pemanggilan gambar:
  1. Jika `IMAGE_GEN_API_KEY` (key berbayar khusus gambar) diisi oleh pemilik proyek di `backend/.env`, sistem memakai Gemini Image + cek OCR agar gambar bebas teks rusak.
  2. Jika tidak diisi (mode gratis), sistem **tidak** memanggil layanan gambar publik pihak ketiga yang tidak terkendali; guru dapat **mengunggah gambar ilustrasi sendiri** dari perangkatnya atau memakai diagram alur Mermaid yang hemat 0 token gambar.

### C. Routing Model 3-Tier & 7 Lapis Hemat Token
1. **Model Ringan (`AI_MODEL_LITE=gemini-2.5-flash-lite`):** Chatbot RAG Siswa, AI Asisten Guru, revisi paragraf E-Book terarah, dan verifikasi OCR gambar.
2. **Model Standar (`AI_MODEL_STANDARD=gemini-2.5-flash`):** Pengisian konten Modul Ajar/RPS, penulisan Bab E-Book ter-grounding, dan pembangkitan soal.
3. **Model Embedding (`AI_EMBED_MODEL=gemini-embedding-001`, `AI_EMBED_DIM=768`):** Menghemat 4× kapasitas vektor dibanding 3072-dim.
4. **7 Lapis Hemat Token:** Template-First Delta (`curriculum_templates.py`), Exact & Semantic Cache `>= 0.94` (`RagResponseCache`), Chunking 800 char + `top_k=4`, Rolling Chapter Summary 2–3 kalimat antar bab, Hard `max_output_tokens`, Pre-LLM Prompt Injection Guard, dan `AiUsageLog` + batas kuota harian siswa.

---

## 3. Arsitektur Data (Entitas Utama di `backend/app/models/entities.py`)

- **Pengguna & Relasi:** `User` (`teacher | student | parent | principal`), `ParentStudentLink`, `Classroom`, `Enrollment`.
- **Perangkat Ajar & Referensi:** `LessonPlan` (`modul_ajar_sma_smk | rps_pt`), `SourceDocument`, `VectorChunk` (page-indexed untuk sitasi).
- **E-Book & Progres:** `Ebook`, `EbookChapter`, `StudentReadProgress`.
- **Operasional Kelas:** `Announcement`, `AnnouncementComment`, `Topic`, `Assignment`, `AssignmentSubmission`, `PracticeQuiz`, `PracticeQuizAttempt`.
- **Ujian Anti-Curang:** `Exam`, `ExamSession`, `ExamViolation`.
- **AI & Cache:** `RagResponseCache`, `ChatMessage` (Tutor Siswa), `TeacherAgentMessage` (Asisten Guru), `AiUsageLog`.

---

## 4. Kontrak API & Daftar Gap Perbaikan (Fase Eksekusi Berikutnya)

### A. Endpoint Baru yang Wajib Ditambahkan di Backend (`backend/app/api/routes.py`)
1. **`POST /api/v1/ebooks/{ebook_id}/chapters/{chapter_id}/revise`**
   - Menerima `instruction` (catatan perbaikan guru, mis. *"Sederhanakan penjelasan sub-bab 1 dan tambah contoh nyata"*) dan opsional `target_section_index`.
   - Menggunakan `AI_MODEL_LITE` + konteks bab tersebut saja (bukan seluruh buku) agar sangat hemat token, lalu mengembalikan draf revisi untuk ditinjau/disimpan guru.
2. **`POST /api/v1/ebooks/{ebook_id}/upload-cover` & `POST /api/v1/ebooks/{ebook_id}/chapters/{chapter_id}/upload-image`**
   - Memungkinkan guru mengunggah file gambar (`.png/.jpg/.webp`) langsung sebagai sampul buku atau ilustrasi bab tanpa bergantung pada kuota API gambar.
3. **`PATCH /api/v1/auth/profile`**
   - Mengubah `name` dan `school_name` guru dari halaman `Pengaturan`.
4. **Penyempurnaan `POST /api/v1/teacher/agent/ask` & `backend/app/services/teacher_agent_service.py`:**
   - Menghilangkan ketergantungan pada filter `classroom_id` dari UI.
   - Secara otomatis membekali agen dengan ringkasan seluruh kelas yang diajar guru, dan bila guru menyebut nama kelas/mapel dalam teks pesannya, backend otomatis mencocokkan kelas tersebut untuk menarik cuplikan dokumen referensi terkait.

### B. Audit Peta Perombakan Frontend (`apps/web/src/`)
Tabel ini memetakan kondisi kode saat ini terhadap spesifikasi wajib di `DESIGN.md` dan `PRD.md`:

| File Saat Ini | Masalah Saat Ini (Harus Dihapus/Diubah) | Target Wajib Setelah Perombakan |
| :--- | :--- | :--- |
| `apps/web/src/App.tsx` | `Bank Referensi` dan `Token AI` ditaruh bersama di pojok paling bawah; tidak ada halaman `Pengaturan` terpusat; tombol keluar hanya ikon panah kecil di pojok kanan atas. | Sidebar exact spec: **Menu Utama** → **Kelas Diajar** → **Sistem & Sumber Belajar** (`Bank Referensi Buku/PDF`, `Google Drive Guru`) → **`Pengaturan`** dipin di paling bawah (berisi Profil, Drive, Info Kuota AI, dan tombol **Keluar dari Akun**). |
| `apps/web/src/components/teacher/TeacherDashboard.tsx` | Mengulang 4 kartu langkah sidebar (`1. HULU`, `2. PRODUKSI`...) dan menampilkan 6 KPI / tabel penuh tanda strip `—`. | Dashboard bersih maks 3 blok: Sapaan + Aksi Cepat, daftar kelas dengan status nyata bebas tanda `—`, dan antrean tugas perlu dinilai (hanya muncul jika ada). |
| `apps/web/src/components/teacher/TeacherRpsStudio.tsx` | Menumpuk form generator di kiri dan puluhan kotak `<textarea>` editor sekaligus di kanan. | Dipisah menjadi **Mode Daftar RPS**, **Wizard Buat Baru 3 Langkah**, dan **Mode Dokumen Rapi** (tampak seperti lembar Word, dengan tombol **`Ubah`** per bagian). |
| `apps/web/src/components/EbookReader.tsx` | Tampil seperti halaman web HTML penuh kotak warna-warni (`bg-teal-50 border-l-4`, badge, dll.), bukan buku cetak; belum ada panel perbaikan bab di dalam pembaca. | **Buku Cetak 2 Halaman Terbuka** (default `2 halaman` di desktop & fullscreen) bergaya buku cetak nyata (*running header*, `hal. X` di tengah bawah, serif `Merriweather`, paragraf rata kiri-kanan ber-indentasi, bingkai tipis monokrom/kertas hangat) + tombol **`Perbaiki Bab Ini`** membuka Drawer 3 tab (*Edit Teks*, *Minta AI Perbaiki*, *Ganti Gambar*). |
| `apps/web/src/components/teacher/TeacherEbookStudio.tsx` | Belum terhubung dengan alur revisi AI terarah & unggah gambar manual. | Terhubung penuh ke endpoint revisi bab, unggah gambar/sampul manual, dan pratinjau buku 2 halaman. |
| `apps/web/src/components/teacher/TeacherAgentView.tsx` | Memiliki bar pemilih `Konteks: Semua Kelas | Kelas A | Kelas B`. | Pemilih kelas **dihapus total**. AI Asisten Guru langsung menerima konteks umum seluruh kelas yang diajar guru. |
| *(Baru)* `apps/web/src/components/teacher/TeacherSettingsView.tsx` | Belum ada. | Halaman **`Pengaturan`** yang menampung Profil Guru, Google Drive, Info Sistem & Hemat AI, serta tombol **`Keluar dari Akun`**. |

---

## 5. Arsitektur Anti-Curang Ujian (`apps/exam`)

- **Fase 1 (Berjalan di Subdomain PWA `localhost:5174`):**
  - Pre-flight check & Fullscreen Lock.
  - Deteksi `visibilitychange` (`TAB_SWITCH`), `window.blur` (`WINDOW_BLUR`), `fullscreenchange` (`FULLSCREEN_EXIT`), rasio layar (`SPLIT_SCREEN`), blokir `copy/contextmenu/shortcut` (`COPY_ATTEMPT`).
  - Autosave ganda (`localStorage` + sync berkala ke `/api/v1/exam-runner/{token}/save`).
  - Kebijakan penalti otomatis per pelanggaran + kunci sesi otomatis (`LOCKED`) yang hanya terbuka dengan kode buka kunci guru (`unlock_code`).
- **Fase 2 (Rencana Lanjutan):** Pembungkus aplikasi mobile ringan sekali pakai berbasis token untuk memblokir aplikasi mengambang, VPN, emulator, dan tombol navigasi sistem OS.
