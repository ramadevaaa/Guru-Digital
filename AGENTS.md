# AGENTS.md — Konstitusi Wajib Pengembangan Proyek Guru Digital (Project RPS)

Dokumen ini adalah **aturan pengikat tertinggi** bagi setiap AI coding agent maupun developer yang menyentuh repositori ini. Jika terjadi perbedaan antara ide implementasi agen dengan isi dokumen ini, **dokumen ini selalu menang**.

---

## Aturan 0 — Bahasa, Kejujuran, dan Verifikasi

1. **Wajib Bahasa Indonesia:** Seluruh komunikasi dengan pengguna, dokumentasi produk, label tombol, pesan error, dan teks antarmuka pengguna (UI) aplikasi WAJIB menggunakan **Bahasa Indonesia** yang sopan, lugas, dan mudah dipahami guru usia 45–65 tahun.
2. **Jujur terhadap Kondisi Nyata:** Jangan pernah mengklaim fitur sudah selesai, diuji, atau didengar/dibaca jika belum benar-benar dijalankan dan diverifikasi di sesi ini.
3. **Verifikasi Wajib Sebelum Melapor Selesai:**
   - Backend: jalankan `pytest` di `backend/` menggunakan `.venv\Scripts\python.exe -m pytest -v` (harus lulus semua).
   - Frontend: jalankan `npm run build` di `apps/web/` dan/atau `apps/exam/` (harus `0` error TypeScript & Vite).
4. **Dilarang Menembak Live Gemini API di Automated Test:** Semua pengujian otomatis (`pytest`) wajib me-mock panggilan LLM agar menghabiskan **0 token**.

---

## Aturan 1 — Hierarki Dokumen Kebenaran

Sebelum menulis atau mengubah kode, agen WAJIB membaca dan menyelaraskan perubahan dengan urutan hierarki berikut:
1. `AGENTS.md` (Konstitusi & Larangan Keras)
2. `PRD.md` (Kebutuhan Produk, Alur Hulu–Hilir, & Scope Fitur)
3. `DESIGN.md` (Sistem Desain, Navigasi Exact Spec, Tipografi, & Layout Buku Cetak)
4. `ARCHITECTURE.md` (Arsitektur Teknis, 5-Key Gemini Pool, Token Economy, API Contract, & Daftar Perbaikan)

---

## Aturan 2 — Daftar Larangan Keras Anti-UI-Sampah (HARD BAN)

Pelanggaran terhadap salah satu poin di bawah ini dianggap **gagal total** dan wajib ditolak:

1. **DILARANG Menyamakan Tampilan Guru dengan Siswa:**
   - Guru adalah pembuat perangkat ajar (*creator*) dan pengelola kelas (*admin*).
   - Siswa adalah pembelajar (tampilan ala Google Classroom: Beranda, Forum, Tugas Kelas, Perpustakaan, AI Tutor, Orang).
   - Keduanya memiliki sidebar, dashboard, dan alur kerja yang berbeda total.
2. **DILARANG Menumpuk Form & Banyak Kotak Input Sekaligus:**
   - Jangan meletakkan form generator di sebelah kiri lalu menumpuk 8–12 kotak `<textarea>` editor di sebelah kanan dalam satu layar penuh (kesalahan pada `TeacherRpsStudio.tsx` lama).
   - Wajib gunakan pola **Daftar → Wizard Bertahap (1 langkah per layar)** untuk membuat baru, dan **Tampilan Dokumen Rapi dengan tombol `Ubah Bagian Ini`** untuk menyunting.
3. **DILARANG Membuat Dashboard Guru yang Kosong & Mengulang Menu:**
   - Dilarang membuat 4 kotak langkah raksasa (`1. HULU`, `2. PRODUKSI`, dst.) yang isinya hanya mengulang menu sidebar.
   - Dilarang menampilkan 6 kartu angka atau tabel penuh tanda strip kosong (`— — —`). Hanya tampilkan data bermakna dan antrean tugas yang memang ada.
4. **DILARANG Membuat E-Book Berbentuk Halaman Web HTML Biasa:**
   - Dilarang memakai kotak warna-warni Tailwind (`bg-teal-50 border-l-4`, `bg-amber-50`, `bg-cyan-50 border-dashed`), chip/pill badge di tengah bacaan, atau scroll vertikal panjang.
   - E-Book WAJIB tampil seperti **buku cetak sungguhan** (kertas serif bersih, *running header*, nomor halaman rapi di tengah bawah, margin lega, bingkai editorial tipis) dengan mode **geser halaman (page-flip)** dan **Layar Penuh 2 Halaman Terbuka** (kiri + lipatan tengah buku + kanan) sesuai `DESIGN.md`.
5. **DILARANG Membuat E-Book Tanpa Fitur Perbaikan oleh Guru:**
   - Guru WAJIB dapat memperbaiki isi bab yang salah/kurang tepat melalui 3 cara di **Panel Perbaikan Samping (`Perbaiki Bab Ini`)**:
     1. **Edit Teks Langsung** (ubah judul, paragraf, tabel, rangkuman secara ramah tanpa JSON/kode).
     2. **Minta AI Perbaiki** (instruksi revisi terarah — AI hanya merevisi bagian tersebut agar hemat token).
     3. **Ganti / Unggah Gambar** (generate AI jika key gambar tersedia, atau unggah gambar manual dari komputer guru).
6. **DILARANG Salah Menempatkan Bank Referensi & Pengaturan di Sidebar:**
   - `Bank Referensi Buku/PDF` dan `Google Drive Guru` WAJIB diletakkan pada segmen **Sistem & Sumber Belajar** tepat di bawah segmen **Kelas Diajar** (bukan disembunyikan di pojok bawah bersama token teknis).
   - Bagian **paling bawah** sidebar guru yang dipin HANYA **`Pengaturan`** (berisi Profil Guru, Koneksi Google Drive, Info Kuota & Token AI, serta tombol **Keluar** yang jelas).
7. **DILARANG Memasang Pemilih Kelas pada AI Asisten Guru:**
   - AI Asisten Guru adalah asisten pribadi umum yang otomatis memahami seluruh kelas yang diajar guru tersebut, rekap nilai, siswa remedial, dan tugas belum dinilai.
   - Dilarang memaksa guru mengklik filter/pill `Semua Kelas | Kelas A | Kelas B` sebelum bertanya (berbeda dengan **AI Tutor Siswa** yang memang punya pemilih fokus *Umum* vs *Kelas Spesifik*).
8. **DILARANG Menampilkan Jargon Teknis ke Guru maupun Siswa:**
   - Kata-kata seperti `RAG`, `Chunk Vektor`, `OCR`, `Delta Fill`, `Token Pool`, `JSON`, `Key Slot`, `Matryoshka` **HARAM** muncul di layar utama guru atau siswa.
   - Gunakan bahasa manusia sesuai kamus di `DESIGN.md`. Detail teknis hanya boleh tampil di dalam `Pengaturan > Info Sistem`.
9. **DILARANG Menggunakan Layanan Gambar Pihak Ketiga Tak Terkendali & DILARANG Mengambil Key Berbayar Tanpa Izin:**
   - Dilarang memakai API gambar gratisan publik seperti Pollinations yang sering menghasilkan gambar melenceng/berwatermark.
   - Dilarang menyalin atau memakai API key berbayar dari proyek lain milik pengguna tanpa izin tertulis eksplisit.
10. **DILARANG Membocorkan Secret / `.env`:**
    - Jangan pernah mencetak isi mentah `GEMINI_API_KEY*`, `JWT_SECRET`, atau `IMAGE_GEN_API_KEY` ke kode sumber, log aplikasi, pesan error API, markdown, maupun commit Git.

---

## Aturan 3 — Disiplin Hemat Token, Fokus Prioritas, dan Kode Minimalis

1. **Prioritas Pengembangan Saat Ini:** Fokus mematangkan 100% pengalaman **Guru (Hulu ke Hilir)** hingga ramah bagi guru senior (usia 45–65 tahun), baru kemudian menyempurnakan tampilan Siswa, Orang Tua, dan Kepala Sekolah.
2. **Hemat Token AI Secara Ketat:**
   - Semua pemanggilan Gemini wajib melalui `backend/app/core/gemini_pool.py` (rotasi round-robin 5 key gratis + cooldown 65 detik saat `429` + fail-fast saat `limit: 0`).
   - Pertahankan 7 lapis penghematan token (Template-First, Exact/Semantic Cache, Rolling Chapter Summary, batas konteks RAG ketat, `max_output_tokens`, Pre-LLM Guard, Usage Ledger).
   - Revisi E-Book oleh AI wajib hanya mengirim konteks bab/sub-bab yang sedang diperbaiki, bukan meregenerasi seluruh buku.
3. **Kode Minimalis & Bersih:**
   - Gunakan komponen dan helper yang sudah ada di repo; hindari duplikasi logika atau abstraksi berlebih.
   - Setiap perubahan pada UI atau API wajib tetap menjaga kompatibilitas schema backend kecuali memang diperlukan endpoint baru yang tercantum di `ARCHITECTURE.md`.

---

## Checklist Wajib Sebelum Agen Melapor Selesai

- [ ] Sudah membaca `AGENTS.md`, `PRD.md`, `DESIGN.md`, dan `ARCHITECTURE.md` sebelum mulai mengedit kode.
- [ ] Seluruh label UI memakai Bahasa Indonesia manusiawi tanpa jargon teknis (`RAG`, `Chunk Vektor`, `OCR`, `JSON`).
- [ ] Sidebar Guru sesuai persis dengan struktur di `DESIGN.md` (`Pengaturan` paling bawah, `Sistem & Sumber Belajar` di bawah `Kelas Diajar`).
- [ ] E-Book tampil seperti buku cetak asli (2 halaman terbuka pada mode layar penuh, geser kiri-kanan, ada tombol `Perbaiki Bab Ini`).
- [ ] AI Asisten Guru bebas dari pemilih kelas manual.
- [ ] Tidak ada API key/secret yang tertulis di kode, log, atau dokumen.
- [ ] `pytest` backend lulus dan `npm run build` frontend lulus tanpa error.
