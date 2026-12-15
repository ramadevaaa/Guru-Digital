# Guru Digital (Project RPS) — All-in-One EdTech PWA

Prototype lokal lengkap untuk platform SaaS **Guru Digital**:
- **Modul Ajar Kurikulum Merdeka (SMA/SMK) & RPS (SN-Dikti)** — Template-First + AI Delta Fill + Impor PDF/DOCX.
- **E-Book Interaktif Gaya Buku Kurikulum** — 3 gaya buku (*Kurikulum Merdeka*, *Akademik Klasik*, *Modul Praktikum SMK*), Peta Konsep Mermaid.js, ilustrasi AI seizin guru (OCR verified), Mini-Quiz, sitasi `[REF:n]`, ekspor ke Google Drive guru.
- **Chatbot RAG Hemat Token** — 5-Key Gemini Round-Robin + Cooldown Failover, model `flash-lite`, semantic cache (0 token untuk pertanyaan berulang), sitasi halaman.
- **Subdomain Ujian Anti-Curang PWA (`apps/exam`)** — Fullscreen lock, deteksi pindah tab / split-screen / copy-paste, penalti otomatis, auto-lock + kode buka kunci guru, offline autosave.
- **Portal Orang Tua & Kepala Sekolah** — Pantauan progres baca, skor & integritas ujian, serta audit kesiapan guru.

## Cara Menjalankan Lokal (3 Terminal PowerShell)

### 1. Backend API (Port `8000`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 2. Main Studio PWA (Port `5173`)
```powershell
cd apps\web
npm run dev
```
Buka: `http://localhost:5173`

### 3. Subdomain Exam PWA (Port `5174`)
```powershell
cd apps\exam
npm run dev
```
Buka: `http://localhost:5174/?code=EXM-DEMO01`

## Akun Demo Siap Pakai (Password: `demo1234`)
- **Guru:** `guru@sekolah.id`
- **Siswa:** `siswa@sekolah.id` (Kode kelas: `INF10A`)
- **Orang Tua:** `ortu@sekolah.id`
- **Kepala Sekolah:** `kepsek@sekolah.id`
- **Kode Ujian Demo:** `EXM-DEMO01` (Kode Buka Kunci Guru: `BUKA123`)
