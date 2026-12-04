# CampusSpace — Cloud Room & Gear Lending (Kelompok Cincau)

Aplikasi web peminjaman ruangan diskusi dan perangkat penunjang kegiatan kampus yang memisahkan **Front-End** dan **Back-End** melalui komunikasi protokol **HTTP (REST API)** dengan penyimpanan **JSON/Dictionary in-memory** (tanpa database).

## Struktur Folder
- `backend/app.py` : REST API Back-End menggunakan Python Flask (CRUD `Users`, `Items`, `Bookings`, dan Join 3 Entitas).
- `backend/requirements.txt` : Daftar dependensi Python.
- `frontend/index.html` : Antarmuka web (Login, Register, Dashboard Student & Admin) menggunakan HTML/CSS/JS + HTTP `fetch()`.

## Cara Menjalankan di Lokal
1. Masuk ke folder `backend`:
   ```bash
   cd backend
   pip install -r requirements.txt
   python app.py
   ```
2. Server Back-End berjalan di `http://localhost:5000`.
3. Buka file `frontend/index.html` di browser (atau jalankan Live Server / `python -m http.server 8080` di folder `frontend`).
4. Akun Demo:
   - **Student:** Student ID `103112430021`, Password `123`
   - **Admin:** Student ID `19880101`, Password `admin`
