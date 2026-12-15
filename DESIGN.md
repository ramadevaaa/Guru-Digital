# DESIGN.md — Sistem Desain, Navigasi, dan Standar Visual Buku Cetak

Dokumen ini mengikat seluruh tampilan antarmuka (`apps/web` dan `apps/exam`). Setiap komponen baru maupun hasil perbaikan **WAJIB** mematuhi ukuran, tata letak, bahasa, dan estetika di bawah ini.

---

## 1. Filosofi Visual: Tenang, Manusiawi, Ramah Guru Senior (45–65 Tahun)

1. **Anti-AI-Slop:**
   - **DILARANG** memakai gradien mencolok di latar kartu, bayangan tebal (`shadow-xl` di kartu biasa), efek kaca mengambang berlebihan, atau spam badge warna-warni.
   - **Permukaan:** Latar aplikasi abu lembut `#F8FAFC`, kartu & panel putih bersih `#FFFFFF`, garis tepi tipis `1px solid #E2E8F0`.
   - **Warna Aksen Tunggal:** Hijau Teal Tenang `#0F766E` (hover `#115E59`), latar highlight aktif `#F0FDFA`. Warna status hanya dipakai seperlunya: Berhasil `#15803D`, Peringatan `#B45309`, Bahaya/Keluar `#B91C1C`.
2. **Tipografi Nyaman Dibaca Lansia:**
   - **UI Aplikasi (`Plus Jakarta Sans`):**
     - Teks isi utama & isi form: minimal `15px` (`text-[15px]`) dengan warna gelap kontras tinggi `#0F172A` / `#334155`.
     - Label input & subjudul: `13px–14px` tegas (`font-semibold text-slate-700`).
     - Judul halaman (`h1`): `24px` (`text-2xl font-bold`).
     - **LARANGAN:** Jangan memakai `text-[10px]` atau `text-[11px]` untuk informasi yang harus dibaca guru!
   - **Kertas Buku E-Book (`Merriweather` / `Georgia` serif):**
     - Ukuran huruf bacaan `16px–17px`, jarak baris lega `line-height: 1.8`, warna tinta `#1F2937` di atas kertas hangat `#FFFDF8` atau putih `#FFFFFF`.
3. **Target Klik & Keterbacaan Aksi:**
   - Tinggi minimum tombol primer, item menu sidebar, dan input form adalah **`44px`**.
   - Setiap tombol aksi penting WAJIB memakai **ikon + label kata Bahasa Indonesia** (hindari tombol ikon sendirian tanpa teks untuk aksi krusial seperti *Keluar*, *Simpan*, *Perbaiki*).

---

## 2. Kamus Bahasa Antarmuka (Wajib Bebas Jargon Teknis)

Setiap istilah teknis di backend **WAJIB** diterjemahkan di UI guru dan siswa:

| Istilah Teknis (DILARANG di UI Utama) | Bahasa Manusia di UI Aplikasi |
| :--- | :--- |
| `RAG / Bank Referensi RAG` | **Bank Referensi Buku / PDF** |
| `Chunk Vektor / Terindeks` | **Siap Dipakai AI** |
| `OCR Verified / NO_TEXT` | **Gambar Bersih** *(atau tidak perlu tampil ke user)* |
| `Delta Fill / Template + AI Delta` | **Buat dari Template + AI** |
| `Live Proctor / Violation` | **Pengawas Ujian / Catatan Pelanggaran** |
| `Token AI / 5-Key Pool / Slot` | **Info Kuota AI** *(hanya di `Pengaturan > Sistem`)* |
| `Lesson Plan` | **RPS / Modul Ajar** |
| `Formative Quiz` | **Kuis Latihan** |
| `Teacher Agent` | **AI Asisten Guru** |

---

## 3. Arsitektur Navigasi & Sidebar Desktop Guru (EXACT SPEC)

Struktur sidebar kiri pada desktop lebar **`264px`** (`w-66`) dan **HARUS** mengikuti susunan segmen persis berikut ini:

```text
┌────────────────────────────────────────┐
│  [GD] Guru Digital                     │
├────────────────────────────────────────┤
│  MENU UTAMA                            │
│   [Home]    Dashboard                  │
│   [Doc]     RPS / Modul Ajar           │
│   [Book]    E-Book Ajar                │
│   [Bot]     AI Asisten Guru            │
│                                        │
│  KELAS DIAJAR                     [+]  │
│   (I)  Informatika X-A                 │
│   (B)  Biologi XI-IPA 1                │
│                                        │
│  SISTEM & SUMBER BELAJAR               │
│   [Upload]  Bank Referensi Buku / PDF  │
│   [Drive]   Google Drive Guru          │
├────────────────────────────────────────┤ (tersemat di bawah / mt-auto)
│   [Gear]    Pengaturan                 │
│             Profil, Kuota AI & Keluar  │
└────────────────────────────────────────┘
```

### Aturan Header & Responsivitas PWA
- **Top Bar (`56px`):** Hanya menampilkan tombol buka menu (mobile), breadcrumb lokasi saat ini (mis. `Guru Digital / RPS & Modul Ajar`), dan tombol aksi primer kontekstual bila diperlukan. **Tidak ada** ikon panah keluar kecil misterius di pojok kanan atas — tombol **Keluar dari Akun** berada jelas di halaman **`Pengaturan`** (atau menu profil berlabel teks `"Keluar"`).
- **Mobile / iOS PWA:**
  - Sidebar menjadi *slide-out drawer* dari tombol menu kiri atas.
  - Bottom Navigation (`4` tombol dengan tinggi `60px`, ikon + teks jelas) tampil pada layar utama Guru (`Dashboard`, `RPS`, `E-Book`, `Asisten`) dan layar utama Siswa (`Beranda`, `Perpustakaan`, `AI Tutor`).
  - Bottom Navigation **otomatis disembunyikan** saat membuka **Pembaca Buku E-Book** maupun layar **AI Asisten / AI Tutor**, dan digantikan tombol jelas **`← Kembali`** di kiri atas.

---

## 4. Spesifikasi Visual Layar Kritis Guru

### 4.1 Dashboard Guru
- **Maksimal 3 blok vertikal yang lapang:**
  1. **Header Sapaan + 3 Tombol Aksi Cepat** (*Buat RPS / Modul Ajar*, *Susun E-Book*, *Tanya AI Asisten*).
  2. **Daftar Kelas yang Diajar (Kartu/Tabel Sederhana):** Menampilkan nama kelas, jumlah siswa, status kelengkapan nyata (`1 RPS · 1 Buku Ajar · 2 Tugas`), dan tombol besar **`Buka Kelas`**. **Dilarang** menampilkan kolom berisi `— — —`.
  3. **Tugas Menunggu Dinilai:** Ditampilkan hanya jika ada pengumpulan siswa yang belum dinilai (berisi nama siswa, judul tugas, dan tombol `Beri Nilai`).

### 4.2 Halaman RPS / Modul Ajar (Anti-Form-Menumpuk)
Halaman ini **TIDAK BOLEH** menumpuk form pembuatan dan 10 kotak input sekaligus dalam satu layar. Gunakan **3 tampilan mode terpisah**:
1. **Mode Daftar (Default):** Daftar RPS/Modul Ajar yang dimiliki guru dalam bentuk kartu bersih + tombol utama **`+ Buat RPS / Modul Ajar Baru`**.
2. **Mode Wizard Buat Baru (3 Langkah Sederhana):**
   - *Langkah 1:* Pilih Jenis (*Modul Ajar SMA/SMK* / *RPS Kampus*), Kelas, dan Cara (*Dari Template* / *Unggah RPS Lama PDF/DOCX*).
   - *Langkah 2:* Isi Topik Pokok & Jumlah Pertemuan (atau pilih file lama).
   - *Langkah 3:* Proses selesai → langsung masuk ke **Mode Dokumen**.
3. **Mode Dokumen & Edit Bagian:**
   - Menampilkan isi RPS seperti **dokumen Microsoft Word yang bersih di atas kertas putih**.
   - Di kanan tiap bagian (*Identitas*, *Capaian & Tujuan*, *Pertemuan 1..N*, *Asesmen*), terdapat tombol kecil jelas **`Ubah`** untuk membuka panel edit bagian tersebut saja.
   - Toolbar atas menyediakan tombol jelas: **`Simpan ke Drive`**, **`Cetak PDF`**, dan tombol utama **`Buat E-Book dari RPS Ini →`**.

### 4.3 Pembaca & Editor E-Book — "Beneran Buku Cetak 2 Halaman"
Mengacu langsung pada contoh buku cetak nyata yang diberikan pengguna (*Pengantar Bahasa Arab* dan *Atomic Habits*):

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [← Kembali]  Basis Data Relasional   [Perbaiki Bab Ini] [2 Hal] [Fullscreen]│
├─────────────────────────────────────┬──────────────────────────────────────┤
│  1 | BASIS DATA RELASIONAL          │  2 | PENGANTAR DBMS                  │
│                                     │                                      │
│  BAB 1                              │    Untuk mengelola basis data secara │
│  Pengantar Basis Data & DBMS        │  efisien, digunakan perangkat lunak  │
│  ─────────────────────────────────  │  bernama DBMS [1].                   │
│                                     │                                      │
│  B ayangkan sekolahmu memiliki      │  ┌────────────────────────────────┐  │
│    1.200 siswa dan puluhan ribu     │  │ [Ilustrasi / Diagram Bersih]   │  │
│  nilai ujian. Jika semua dicatat di │  └────────────────────────────────┘  │
│  buku tulis, berapa lama waktu yang │    Gambar 1.1 Alur kerja basis data  │
│  dibutuhkan untuk mencari satu data?│                                      │
│                                     │  ┌────────────────────────────────┐  │
│  1.1 Mengapa Basis Data Penting     │  │ Catatan Penting & Latihan      │  │
│    Basis data adalah kumpulan data  │  │ • Poin ringkas berbingkai      │  │
│  terorganisir yang disimpan secara  │  │   tipis ala buku cetak         │  │
│  elektronik [1].                    │  └────────────────────────────────┘  │
│                                     │                                      │
│               hal. 3                │                hal. 4                │
├─────────────────────────────────────┴──────────────────────────────────────┤
│  [‹ Sebelumnya]    Daftar Isi  ━━━━●━━━━━━━━━━  Hal. 3–4 / 12   [Berikutnya ›]│
└────────────────────────────────────────────────────────────────────────────┘
```

- **Aturan Ketat Tipografi & Layout Kertas Buku:**
  - **2 Halaman Terbuka (Open Book Spread):** Pada layar desktop (lebar `>= 900px`) dan saat mode **Layar Penuh**, tampil 2 halaman berdampingan dengan **bayangan lipatan tengah buku (book spine shadow)** yang halus.
  - **Geser / Page-Flip (Bukan Scroll Panjang):** Pindah halaman dilakukan dengan klik panah kiri/kanan, swipe jari (layar sentuh), tombol keyboard `←` / `→`, atau penggeser halaman di bawah. **Konten tiap halaman dipaginasi rapi agar pas dalam tinggi halaman buku.**
  - **Running Header & Footer Nomor Halaman:** Atas halaman menampilkan `Nomor Bab | Judul` berukuran kecil tenang; bawah tengah halaman menampilkan `hal. X` persis seperti buku cetak.
  - **Paragraf Buku Nyata:** Menggunakan font serif (`Merriweather` / `Georgia`), rata kiri-kanan (`text-justify`), indentasi baris pertama (`indent-6`), huruf pertama awal bab dapat memakai **Drop Cap** elegan, dan spasi baris `1.8`.
  - **Tanpa Kotak Warna-Warni HTML:** Kotak *Tujuan Pembelajaran*, *Tahukah Kamu*, *Contoh Penerapan*, dan *Latihan* menggunakan **garis bingkai tipis editorial (`1px`) atau aksen kertas hangat `#FAF7F0`** — bukan kartu Tailwind berwarna mencolok.
  - **Kertas Bersih dari UI Editor:** Jangan menaruh tombol edit di dalam kertas buku. Seluruh kontrol perbaikan berada di tombol **`Perbaiki Bab Ini`** pada toolbar atas yang membuka **Panel Perbaikan Samping (Slide-Over Drawer)** dengan 3 pilihan:
    1. `Edit Teks Langsung`
    2. `Minta AI Perbaiki` (tulis catatan perbaikan singkat → pratinjau → Terapkan)
    3. `Ganti Gambar` (Unggah gambar sendiri atau Generate AI bila aktif)

### 4.4 AI Asisten Guru (Tanpa Pemilih Kelas)
- Tampilan percakapan bersih seperti asisten kerja pribadi.
- **Tidak ada bar filter/pilihan kelas.** AI langsung tahu semua kelas yang diajar guru.
- Saat ruang obrolan kosong, tampilkan 3–4 kartu contoh permintaan nyata guru (mis. *"Bagaimana kondisi nilai semua kelasku saat ini?"*, *"Buatkan draf pengumuman ujian untuk Informatika X-A"*).

### 4.5 Pengaturan (Menu Paling Bawah Sidebar)
- Satu halaman rapi berisi 4 bagian jelas:
  1. **Profil Saya:** Ubah nama lengkap (beserta gelar) dan nama sekolah.
  2. **Google Drive Guru:** Status sambungan Drive pribadi untuk menyimpan RPS & E-Book.
  3. **Info Sistem & Penghematan AI:** Status 5 API key gratis dan total token yang dihemat dari cache (informasi teknis dipindah ke sini agar tidak membingungkan layar utama).
  4. **Keluar Akun:** Tombol merah tenang **`Keluar dari Akun`** dengan konfirmasi aman.
