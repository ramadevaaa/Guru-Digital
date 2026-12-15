# PRD.md — Product Requirements Document: SaaS "Guru Digital" (Project RPS)

Dokumen kebutuhan produk ini disusun berdasarkan **Voice Note Dosen (`WhatsApp Ptt 2026-12-03 at 12.58.11.ogg`)** dan arahan pemilik proyek sebagai acuan tunggal ruang lingkup fitur, persona, dan prioritas pengembangan.

---

## 1. Visi & Latar Belakang Produk

**Guru Digital** adalah platform SaaS pendidikan berbasis **PWA (Progressive Web App)** yang menyatukan seluruh alur kerja mengajar dari **hulu ke hilir** dalam satu sistem terpadu — menggantikan kebiasaan guru berpindah-pindah antara Microsoft Word, Google Classroom, Google Drive, Google Form, dan aplikasi ExamBro pihak ketiga.

### Pilar Utama Produk (Dari Arahan Dosen & Pemilik Proyek)
1. **Hulu ke Hilir untuk Guru:** Mulai dari merancang perencanaan mengajar (**RPS / Modul Ajar**), memproduksi **E-Book ajar ter-grounding referensi asli** (yang ke depannya juga diturunkan menjadi **PPT + Voice Over**), mengelola **kelas belajar & latihan**, menyediakan **Chatbot AI yang patuh pada materi guru**, hingga menyelenggarakan **ujian aman anti-curang** di subdomain terpisah.
2. **Biaya Server Mendekati Nol (BYO Storage):** Hasil dokumen akhir guru (RPS, E-Book, bahan ajar) disimpan di **Google Drive pribadi milik masing-masing guru**, sehingga server aplikasi murni berfungsi sebagai *engine* pemroses tanpa terbebani biaya penyimpanan jangka panjang.
3. **Target Pasar Awal:** **Guru Sekolah SMA/SMK (Kurikulum Merdeka)** sebagai prioritas utama (karena kampus umumnya sudah memiliki LMS internal), namun struktur tetap mendukung **RPS Perguruan Tinggi (SN-Dikti / OBE)**.
4. **Model Bisnis:** Langganan SaaS personal per guru (mis. per proyek/semester/2 bulan untuk mengaktifkan penuh generator + Chatbot kelas) serta paket institusi B2B untuk sekolah/yayasan (dengan portal pemantauan Orang Tua & Kepala Sekolah).
5. **Prioritas Pengembangan Saat Ini:** Mematangkan **100% pengalaman & fungsionalitas GURU** hingga benar-benar mudah dipahami, rapi, dan tidak membingungkan, baru melanjutkan pemolesan tampilan Siswa, Orang Tua, dan Kepala Sekolah.

---

## 2. Persona Pengguna Utama & Prinsip Aksesibilitas

### Persona Prioritas: Guru Senior SMA/SMK (Usia 45–65 Tahun)
- **Kebiasaan:** Terbiasa menggunakan Microsoft Word, buku paket cetak, WhatsApp, dan Google Classroom. Tidak paham istilah teknis AI/pemrograman.
- **Kendala yang Harus Diselesaikan:**
  - Layar penuh kotak input, form bertumpuk, dan jargon teknis (`RAG`, `Chunk Vektor`, `OCR`, `Token Pool`) membuat guru langsung menutup aplikasi.
  - Jika AI menghasilkan paragraf E-Book atau RPS yang salah, guru harus tahu dalam 1 detik di mana tombol untuk memperbaikinya.
- **Target UX:** *Aturan 3 Detik* — begitu membuka halaman apa pun, guru langsung melihat tujuan halaman tersebut dan maksimal 1–2 aksi utama yang jelas.

---

## 3. Kebutuhan Fungsional Hulu ke Hilir (Workspace Guru)

### 3.1 Dashboard Guru
- Menampilkan sapaan singkat + nama sekolah + **2–3 tombol aksi utama** (*Buat RPS Baru*, *Buat E-Book Baru*, *Tanya AI Asisten*).
- Menampilkan **daftar kelas yang diajar** lengkap dengan jumlah siswa dan status perangkat ajar nyata (mis. `1 RPS tersedia · 1 Buku Ajar · 2 Tugas`) — **dilarang** menampilkan kolom statistik kosong penuh tanda `—`.
- Menampilkan **Tugas Perlu Dinilai** hanya jika ada pengumpulan siswa yang belum diberi nilai.

### 3.2 Pembuatan & Kustomisasi RPS / Modul Ajar (Hulu)
- **3 Jalur Pembuatan:**
  1. **Dari Template Resmi:** Wizard bertahap memilih kelas, standar (*Modul Ajar Kurikulum Merdeka SMA/SMK Fase E/F* atau *RPS SN-Dikti Perguruan Tinggi*), topik pokok, dan jumlah pertemuan → AI mengisi draf pedagogisnya.
  2. **Adaptasi RPS/Modul Lama:** Guru mengunggah file RPS/Modul lama (PDF/DOCX) → sistem mengekstrak struktur & gayanya untuk topik/semester baru.
  3. **Duplikat/Salin:** Menyalin RPS yang sudah ada untuk kelas lain.
- **Tampilan & Penyuntingan Ramah Guru:**
  - Hasil ditampilkan seperti **lembar dokumen bersih** (bukan kumpulan kotak textarea!).
  - Di tiap bagian (*Identitas*, *Capaian & Tujuan Pembelajaran*, *Pertemuan 1–N*, *Asesmen*, *LKPD*), terdapat tombol **`Ubah`** untuk membuka panel edit bagian tersebut saja.
- **Aksi Lanjutan:** Simpan ke Google Drive guru, Cetak PDF, Terbitkan ke topik *Panduan & RPS* di kelas, serta tombol langsung **`Lanjut Buat E-Book dari RPS Ini`**.

### 3.3 Pembuatan, Pembacaan & Perbaikan E-Book Ajar (Inti)
- **Ter-grounding & Bab per Bab:**
  - Outline bab ditarik otomatis dari RPS/Modul Ajar (atau disusun manual).
  - Generasi dilakukan **satu bab per satu bab** (bukan satu buku sekaligus) agar materi mendalam, terstruktur, dan wajib merujuk dokumen referensi guru (`[1]`, `[2]` dengan keterangan sumber & halaman).
- **Tampilan Buku Cetak Asli (Bukan Halaman Web HTML):**
  - Halaman buku **digeser kiri–kanan** (swipe, tombol panah, atau tombol keyboard), bukan scroll panjang.
  - Mendukung mode **Layar Penuh 2 Halaman Terbuka** (halaman kiri + lipatan tengah buku + halaman kanan) lengkap dengan *running header*, judul bab editorial, paragraf rata kiri-kanan yang nyaman dibaca, ilustrasi berbingkai ber-caption, tabel perbandingan rapi, dan nomor halaman di tengah bawah.
- **Mekanisme Perbaikan Isi E-Book oleh Guru (Wajib):**
  - Melalui tombol **`Perbaiki Bab Ini`** di toolbar atas (di luar kertas buku), guru dapat:
    1. **Edit Teks Langsung:** Mengubah judul bab, apersepsi, isi paragraf sub-bab, atau rangkuman secara langsung dengan editor yang bersih.
    2. **Minta AI Perbaiki (Revisi Terarah):** Menuliskan catatan singkat (mis. *"Penjelasan bagian 1.2 terlalu rumit, buat lebih sederhana untuk kelas X dan tambahkan contoh kantin sekolah"*) → AI merevisi hanya bagian tersebut (hemat token).
    3. **Ganti / Kelola Gambar:** Mengunggah gambar ilustrasi sendiri dari komputer guru, atau memanggil AI gambar jika key gambar berbayar (`IMAGE_GEN_API_KEY`) dikonfigurasi.
- **Gaya Buku & Penyimpanan:** Mendukung pilihan gaya buku cetak (*Buku Teks Kurikulum*, *Buku Ajar Akademik*, *Modul Praktikum Vokasi*), ekspor cetak PDF, dan simpan ke **Google Drive guru**.

### 3.4 Operasional Kelas (`Kelas Diajar`)
Saat guru mengklik salah satu kelas di sidebar, terbuka ruang kelas ala Google Classroom Admin:
- **Forum:** Memposting pengumuman ke kelas dan membalas komentar siswa; kode undangan kelas terlihat jelas.
- **Tugas Kelas:** Pengelompokan rapi per topik (*Panduan & RPS*, *Materi & E-Book*, *Tugas*, *Kuis Latihan*, *Penilaian / Ujian*) + tombol **`+ Buat`** untuk menambah topik, tugas, kuis latihan, atau ujian.
- **Tugas & Penilaian:** Melihat siapa saja siswa yang sudah mengumpulkan (teks & lampiran file), memberi nilai `0–100`, dan menulis umpan balik.
- **Kuis Latihan (Formatif):** Kuis santai di dalam aplikasi utama (bukan ujian anti-curang) dengan pembahasan instan; guru bisa melihat dan menyunting butir soal.
- **Penilaian / Ujian Anti-Curang:** Membuat ujian dengan pengacakan soal, batas waktu, penalti per pelanggaran, batas kunci otomatis, serta kode buka kunci guru. Link/kode ujian mengarah ke **Subdomain Exam PWA (`apps/exam`)**, disertai **Pengawas Ujian (Live Proctor)** untuk memantau pelanggaran siswa.
- **Siswa (Orang) & Buku Nilai:** Daftar siswa terdaftar + matriks nilai Tugas & Ujian.

### 3.5 AI Asisten Guru (Umum — Tanpa Pemilih Kelas)
- Berbeda total dari AI Tutor siswa.
- **Tanpa pemilih kelas di UI:** AI Asisten Guru secara otomatis membaca profil guru, seluruh kelas yang diajar, ringkasan nilai, antrean tugas belum dinilai, siswa remedial, dan kelengkapan RPS/E-Book.
- Guru dapat bertanya secara alami tanpa memilih filter kelas (mis. *"Kelas mana yang tugasnya banyak belum kuperiksa?"*, *"Buatkan draf pengumuman persiapan UTS untuk Informatika X-A"*, *"Buatkan 5 soal latihan pilihan ganda tentang SQL"*).
- Jika AI menghasilkan draf pengumuman, tersedia tombol cepat **`Posting ke Forum Kelas`**.

### 3.6 Sistem & Sumber Belajar + Pengaturan
- **Segmen `Sistem & Sumber Belajar`** berada tepat di bawah `Kelas Diajar` di sidebar agar terlihat jelas dan mudah dijangkau:
  - **`Bank Referensi Buku / PDF`:** Tempat guru mengunggah buku pegangan, diktat, atau PDF materi (menampilkan status bahasa manusia seperti *"Siap Dipakai AI • 4 Halaman"*).
  - **`Google Drive Guru`:** Mengelola tautan penyimpanan output ke Drive pribadi guru.
- **Menu `Pengaturan` (Paling Bawah Sidebar):**
  - Mengubah **Profil Guru** (nama lengkap, sekolah).
  - Mengatur **Koneksi Google Drive**.
  - Melihat **Info Sistem & Penghematan AI** (status 5 API key & ringkasan penggunaan token — dipindah ke sini agar tidak membingungkan guru di menu utama).
  - Tombol **`Keluar dari Akun`** yang besar, jelas, dan mudah ditemukan.

---

## 4. Ringkasan Peran Pendukung (Setelah Fase Guru Matang)

1. **Siswa:** Beranda Google Classroom (tenggat 7 hari + kartu kelas), masuk kelas (`Forum`, `Tugas Kelas`, `E-Book`, `Orang`), **Perpustakaan E-Book** (rak sampul dikelompokkan per kelas → pembaca buku 2 halaman), **AI Tutor Belajar** (punya pemilih fokus *Umum* vs *Kelas Spesifik*, di mobile PWA bottom nav sembunyi + tombol kembali), dan mengerjakan ujian di Subdomain Exam PWA.
2. **Orang Tua:** Melihat progres baca E-Book anak, nilai tugas/ujian, dan catatan integritas ujian anak.
3. **Kepala Sekolah:** Melihat ringkasan kesiapan RPS/Modul Ajar & E-Book seluruh guru di sekolah serta rata-rata nilai lintas kelas.

---

## 5. Roadmap Bertahap

- **Fase 1 (Fokus Saat Ini — Prototype PWA):** Mematangkan 100% UX & alur Guru Hulu–Hilir + E-Book 2 Halaman Sungguhan + Revisi Bab + AI Asisten Guru Umum + Pengaturan + LMS Kelas + Subdomain Exam PWA (deteksi tab/blur/fullscreen/split-screen + penalti nilai).
- **Fase 2 (Ekspansi):**
  - Turunan otomatis E-Book menjadi **Slide PPT** dan **PPT + Voice Over (Video siap upload YouTube)**.
  - **Aplikasi Mobile Ujian Ringan Sekali Pakai** (token-based) untuk deteksi emulator, VPN, kloning perangkat, dan lock-task mode OS.
  - Migrasi produksi: Google Drive OAuth v3 penuh, PostgreSQL + `pgvector`, WhatsApp notifikasi orang tua, dan sistem billing langganan.
