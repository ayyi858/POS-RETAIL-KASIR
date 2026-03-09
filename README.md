# Retail POS System - Fullstack Django & Vanilla JS

Sistem Point of Sale (POS) modern, ringan, dan responsif. Dibangun menggunakan Django REST Framework untuk backend API, dan Single Page Application (Vanilla HTML/CSS/JS) untuk frontend dengan UI Premium. Dilengkapi antarmuka terpisah untuk **Owner** dan **Kasir**.

## Fitur Utama

- **Role-Based Access Control:** Fitur terpisah antara akun Owner dan Kasir dengan keamanan autentikasi JWT.
- **Kasir POS Cepat & Responsif:** Kasir memiliki halaman antarmuka transaksi yang dioptimalkan untuk kecepatan dan shortcut. Terdapat **Live Search / Dropdown Autocomplete** produk, kalkulasi tunai dinamis, shortcut kelipatan kembalian, cetak struk otomatis.
- **Dashboard Owner (SPA):** Owner mengakses panel manajemen via _Single Page Application_ (SPA), tanpa reload halaman.
- **Laporan & Grafik Penjualan:** Menyajikan visualisasi tren penjualan mingguan/bulanan (`Chart.js`) dan export data laporan ke `CSV`.
- **Manajemen Toko & Inventori:** Modul lengkap untuk CRUD Manajemen Produk, Penyesuaian Stok (Tambah/Kurang Stok), Kategori, dan Manajemen Kasir.

## Teknologi & Dependensi

- **Backend:** Python + Django + Django REST Framework
- **Database:** SQLite (Default, mendukung PostgreSQL, MySQL)
- **Frontend Stack:** Vanilla HTML5, Vanilla JavaScript (DOM), Custom CSS3 Premium. (TANPA React/Vue/NPM build).
- **Libraries Frontend:** Chart.js

## Panduan Instalasi (Development)

1. Clone repositori atau download source code:
   ```bash
   git clone <repo_url>
   cd "POS KASIR"
   ```
2. Buat _virtual environment_ dan aktifkan:
   ```bash
   python -m venv env
   # Windows
   .\env\Scripts\activate
   # Linux/Mac
   source env/bin/activate
   ```
3. Instal dependencies Python via `pip`:
   ```bash
   pip install django djangorestframework djangorestframework-simplejwt django-cors-headers
   ```
4. Lakukan migrasi skema database:
   ```bash
   python manage.py makemigrations app
   python manage.py migrate
   ```
5. _(Opsional namun disarankan)_ Seed data demo (Akun admin/kasir, Dummy Kategori/Produk/Transaksi):
   ```bash
   python manage.py seed_data
   ```
6. Jalankan mode pengembangan Django:
   ```bash
   python manage.py runserver 8000
   ```
7. Buka browser: `http://127.0.0.1:8000/`

## Akun Pre-Seed (Jika memakai `seed_data`)

| Role  | Username | Password   | Keterangan                         |
| ----- | -------- | ---------- | ---------------------------------- |
| Owner | `admin`  | `admin123` | Akses penuh dashboard administrasi |
| Kasir | `kasir1` | `kasir123` | Antarmuka kasir 1                  |
| Kasir | `kasir2` | `kasir123` | Antarmuka kasir 2                  |

## Struktur Repository Utama

- `app/views.py`: API Endpoints Backend
- `app/templates/index.html`: Login dengan Desain Split-Panel Animatif Premium
- `app/templates/kasir.html`: Tampilan Transaksi Kasir POS (Dark Header / Glass Payment Panel)
- `app/templates/owner.html`: Dashboard SPA Owner Lengkap
- `app/static/js/app.js`: Script Utilitas & API Client Wrapper
- `app/static/js/owner.js` & `app/static/js/kasir.js`: View controller javascript terpisah untuk modul masing-masing akun.
- `app/static/css/style.css`: UI/UX Global Stylesheet

_Telah ditingkatkan dan disempurnakan oleh Antigravity (Advanced Agentic AI)._
