# CampusSpace — Cloud Room & Gear Lending (Kelompok Cincau)

Aplikasi web peminjaman ruangan diskusi dan perangkat penunjang kegiatan kampus yang memisahkan **Front-End** dan **Back-End** melalui **HTTP REST API**, terhubung ke **Supabase PostgreSQL**, di-deploy pada **Vercel (PaaS)**, dan menerapkan prinsip **Twelve-Factor App** (**Codebase**, **Dependencies**, **Config**).

## Penerapan 3 Prinsip Twelve-Factor App (Tugas 13)
1. **Codebase**: Satu repository Git (`https://github.com/frizyy7/campusspace-app`) yang di-deploy ke beberapa lingkungan (Development lokal, Vercel Backend, dan Vercel Frontend).
2. **Dependencies**:
   - **Back-End (Python)**: Dependensi dideklarasikan eksplisit di `backend/requirements.txt` dan diisolasi menggunakan Python *virtual environment* (`venv`).
   - **Front-End (JavaScript)**: Dependensi dan skrip build dideklarasikan di `frontend/package.json` menggunakan **Vite**.
3. **Config (Development Configuration)**:
   - Seluruh konfigurasi spesifik lingkungan disimpan di *environment variables* (`.env` lokal / Vercel Environment Variables), tidak di-hardcode di kode sumber.
   - Template dokumentasi tersedia pada `backend/.env.example` dan `frontend/.env.example`, sementara file `.env` asli dikecualikan di `.gitignore`.

## Struktur Folder
- `backend/app.py` : REST API Back-End menggunakan Python Flask + Supabase PostgreSQL (`Users`, `Items`, `Bookings`, Join 3 Entitas, dan `/api/health`).
- `backend/requirements.txt` : Daftar dependensi Python dengan versi eksplisit.
- `backend/.env.example` : Template konfigurasi environment Back-End (`APP_ENV`, `HOST`, `PORT`, `FLASK_DEBUG`, `CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_KEY`).
- `backend/supabase_schema.sql` : Skema tabel PostgreSQL & seed data awal untuk Supabase.
- `frontend/package.json` : Deklarasi dependensi dan skrip build Front-End (Vite).
- `frontend/.env.example` : Template konfigurasi environment Front-End (`VITE_API_URL`).
- `frontend/index.html` & `frontend/src/main.js` : Antarmuka web (Login, Register, Dashboard, Inventaris, Peminjaman, Profil Anggota, Manajemen Pengguna).
- `frontend/vercel.json` : Konfigurasi build Vite untuk deployment Vercel.

## Cara Menjalankan di Lokal (Development)

### 1. Back-End (Python Flask + Virtual Environment)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # lalu isi SUPABASE_URL & SUPABASE_KEY (opsional, fallback in-memory jika kosong)
python app.py
```
Server Back-End berjalan di `http://localhost:5000`.

### 2. Front-End (Vite + `package.json`)
```bash
cd frontend
npm install
copy .env.example .env   # atur VITE_API_URL=http://localhost:5000/api (atau URL Vercel)
npm run dev
```
Server Front-End berjalan di `http://localhost:5500`.

## Akun Demo
- **Student:** Student ID `103112430021`, Password `123`
- **Admin:** Student ID `19880101`, Password `admin`
