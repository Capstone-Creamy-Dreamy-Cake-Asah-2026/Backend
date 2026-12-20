# Creamy Dreamy Cake — Backend API

Repositori REST API backend untuk **Creamy Dreamy Cake**, dibangun menggunakan **Node.js (ES Modules)**, **Express 5**, dan **PostgreSQL (Supabase)**. Backend ini menjadi fondasi untuk website customer maupun Admin Studio, mencakup manajemen katalog & portofolio, transaksi pemesanan custom cake multi-item, integrasi pembayaran **Midtrans Snap**, notifikasi email & faktur PDF otomatis, pengingat pelanggan terjadwal (`node-cron` / Vercel Cron endpoint), serta gateway ke layanan **Creemy AI**.

---

## Daftar Isi

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started (Installation & Running)](#getting-started-installation--running)
- [API Endpoints](#api-endpoints)
- [Usage Examples](#usage-examples)
- [Architecture Overview](#architecture-overview)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)

---

## Features

- **Autentikasi & Otorisasi JWT**: Registrasi, login, refresh token (`30d`), dan logout menggunakan `bcrypt` dan `jsonwebtoken` dengan middleware `authenticateToken`.
- **Manajemen Katalog Produk & Portofolio**:
  - Daftar produk, varian ukuran/harga, kategori, dan opsi kustomisasi (base sponge, rasa, dll.).
  - CRUD portofolio karya admin dengan unggah multi-gambar (maksimal 5 file, `3 MB`/file) melalui `multer` + optimasi `sharp` ke **Supabase Storage**.
- **Pemesanan Custom Cake Transaksional (`orders`)**:
  - Mendukung multi-item kue dalam satu transaksi database (`BEGIN` / `COMMIT` / `ROLLBACK`).
  - Perhitungan ulang harga dasar, opsi kustomisasi, ongkir, dan biaya tambahan langsung di sisi server (anti manipulasi nominal dari client).
  - Penyimpanan gambar referensi ke bucket privat Supabase Storage (`order-uploads`) dengan proxy streaming via `/orders/attachments/:fileName`.
  - Pelacakan pesanan berdasarkan kode unik (`CDC-XXXXXXXX`) dan pembatalan sebelum dikonfirmasi admin beserta alasan pembatalan.
- **Pembayaran Midtrans Snap (`payments`)**:
  - Pembuatan transaksi Snap (`snapToken` & `redirectUrl`), penanganan webhook `/payments/notification`, serta sinkronisasi status pembayaran `/orders/:orderId/payments/refresh`.
- **Notifikasi Email & Invoice PDF Otomatis**:
  - Pengiriman email siklus hidup pesanan (`ORDER_CREATED`, `PRICE_CONFIRMED`, `PAYMENT_PAID`, `ORDER_READY`) melalui **Nodemailer** (SMTP).
  - Pembuatan lampiran dokumen **PDF Tagihan & Invoice Lunas** otomatis menggunakan **PDFKit** (`src/utils/invoicePdf.js`).
- **Dashboard Analitik Admin**: Ringkasan KPI hari ini, tren pesanan, produk favorit, daftar pesanan terbaru, serta panel pengingat.
- **Pengingat Pelanggan Otomatis (`retentions`)**:
  - Sinkronisasi jadwal pengingat otomatis dari pembelian terakhir setiap pelanggan (`in_production`, `ready`, `shipped`, `completed`).
  - Konfigurasi otomatis (H-hari, waktu kirim, saluran, template pesan `[Nama]`, `[Hari]`, `[Tanggal]`).
  - Dijalankan otomatis melalui `node-cron` (server always-on) atau endpoint terproteksi `GET /cron/retention` (Vercel Cron / scheduler eksternal).
- **AI Gateway (`/ai/*`)**: Proxy terpusat ke layanan FastAPI **Creemy AI** untuk fitur chat konsultasi (`/ai/chat`), rekomendasi kue (`/ai/recommend`), daftar label (`/ai/labels`), dan klasifikasi gambar (`/ai/classify`).

---

## Tech Stack

| Kategori | Teknologi | Versi (`package.json`) |
| --- | --- | --- |
| Runtime & Module | Node.js (ES Modules) | `"type": "module"` |
| Web Framework | Express | `^5.2.1` |
| Database & BaaS | PostgreSQL (`pg`), Supabase (`@supabase/supabase-js`) | `^8.20.0` / `^2.106.1` |
| Migrations | `node-pg-migrate` | `^8.0.4` |
| Auth & Security | `jsonwebtoken`, `bcrypt`, `cors` | `^9.0.3` / `^6.0.0` / `^2.8.6` |
| Validation | Joi | `^18.1.2` |
| File & Image Processing | Multer, Sharp | `^2.1.1` / `^0.35.6` |
| Payment Gateway | `midtrans-client` | `^1.4.3` |
| Email & PDF | Nodemailer, PDFKit | `^8.0.11` / `^0.21.0` |
| Scheduler | `node-cron` | `^4.6.0` |
| HTTP Client | Axios | `^1.22.0` |
| ID Generator | `uuid`, `nanoid` | `^14.0.3` / `^5.1.11` |
| Caching / Utilities | Redis client, Dotenv, Nodemon | `^6.0.0` / `^17.4.2` / `^3.1.14` |
| Deployment | Vercel (`@vercel/node` via `vercel.json`) | — |

---

## Project Structure

```text
Backend/
├── migrations/                                       # Migrasi skema database PostgreSQL
│   ├── 20261211223000_add_additional_fee_reason.js
│   └── 20261212190600_add_cancellation_reason.js
├── postman/                                          # Koleksi & environment Postman
│   ├── Capstone Project Asah.postman_collection.json
│   └── Capstone Project Asah.postman_environment.json
├── src/
│   ├── config/
│   │   ├── db.js                                     # Konfigurasi PostgreSQL Pool (pg)
│   │   └── supabase.js                               # Inisialisasi Supabase client
│   ├── exceptions/                                   # Custom HTTP error classes
│   │   ├── authentication-error.js
│   │   ├── authorization-error.js
│   │   ├── client-error.js
│   │   ├── index.js
│   │   ├── invariant-error.js
│   │   └── not-found-error.js
│   ├── jobs/
│   │   └── retention-reminder-job.js                 # Cron job pengiriman email pengingat
│   ├── middlewares/
│   │   ├── auth.js                                   # Verifikasi JWT Bearer Token
│   │   ├── error.js                                  # Centralized ErrorHandler
│   │   ├── upload.js                                 # Konfigurasi Multer (single/multiple max 5)
│   │   └── validator.js                              # Middleware validasi Joi
│   ├── routes/
│   │   └── route.js                                  # Agregator seluruh router domain
│   ├── security/
│   │   └── token-manager.js                          # Generate & verify access/refresh JWT
│   ├── server/
│   │   └── index.js                                  # App Express, CORS, cron hook, & middleware
│   ├── service/                                      # Arsitektur modular berbasis domain
│   │   ├── ai/                                       # Gateway ke Creemy AI Service
│   │   ├── auth/                                     # Register, login, refresh, logout
│   │   ├── cache/                                    # Utilitas cache Redis
│   │   ├── categories/                               # Manajemen kategori kue
│   │   ├── customers/                                # Repository & helper pelanggan
│   │   ├── customization-options/                    # Opsi kustomisasi (sponge, rasa, dll.)
│   │   ├── dashboard/                                # Statistik & tren dashboard admin
│   │   ├── orders/                                   # Transaksi pesanan & attachment proxy
│   │   ├── payments/                                 # Midtrans Snap & webhook notifikasi
│   │   ├── portfolio/                                # Katalog & CRUD portofolio karya
│   │   ├── products/                                 # Produk & varian ukuran/harga
│   │   └── retentions/                               # Pengingat pelanggan & pengaturan otomatisasi
│   └── utils/
│       ├── cakeType.js                               # Matcher kategori jenis kue
│       ├── invoicePdf.js                             # Generator PDF tagihan/invoice lunas
│       ├── mailer.js                                 # Pengirim email Nodemailer (lifecycle & reminder)
│       ├── response.js                               # Helper format response JSON standar
│       ├── storage.js                                # Upload, signed URL, & pemrosesan gambar Supabase
│       └── time.js
├── .env.example
├── package.json
├── server.js                                         # Entry point HTTP server / Vercel export
├── test-email.js                                     # Skrip uji coba pengiriman email SMTP
└── vercel.json
```

---

## Getting Started (Installation & Running)

### Prasyarat
- **Node.js** (disarankan versi LTS 18+) dan **npm**
- Database **PostgreSQL** (misalnya **Supabase**)
- Bucket Supabase Storage: `order-uploads` (private) dan `portfolios`
- Akun **Midtrans Sandbox** (untuk pembayaran) & kredensial **SMTP** (misalnya Gmail App Password) untuk pengiriman email

### Instalasi

1. Clone repositori:
   ```bash
   git clone https://github.com/Capstone-Creamy-Dreamy-Cake-Asah-2026/Backend.git
   cd Backend
   ```

2. Pasang seluruh dependensi:
   ```bash
   npm install
   ```

3. Salin `.env.example` menjadi `.env` lalu isi seluruh variabel yang diperlukan:
   ```bash
   cp .env.example .env
   ```
   *(Di Windows PowerShell, gunakan `Copy-Item .env.example .env`)*

   > **Catatan Koneksi Supabase (IPv4):** Jika jaringan Wi-Fi/ISP Anda tidak mendukung IPv6 dan muncul error `ENOTFOUND db.<project-ref>.supabase.co`, gunakan connection string **Session Pooler** dari Dashboard Supabase pada `DATABASE_URL`.

4. Jalankan migrasi database:
   ```bash
   npm run migrate up
   ```

### Menjalankan Server

- **Mode pengembangan (`nodemon`)**:
  ```bash
  npm run start
  ```
  Server berjalan secara default di `http://localhost:3000`.

- **Mode produksi (tanpa nodemon)**:
  ```bash
  node server.js
  ```

- **Pengujian API**: Anda dapat mengimpor koleksi Postman di folder `postman/` (`Capstone Project Asah.postman_collection.json` beserta environment-nya).

---

## API Endpoints

Seluruh endpoint mengembalikan format JSON standar dari `src/utils/response.js`:
```json
{
  "code": 200,
  "status": "success",
  "message": "Pesan deskriptif",
  "data": {}
}
```

### Auth (`src/service/auth`)
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Publik | Registrasi akun admin baru |
| `POST` | `/auth/login` | Publik | Login dan mendapatkan `accessToken` + `refreshToken` |
| `PUT` | `/auth/refresh` | Bearer JWT | Memperbarui `accessToken` menggunakan `refreshToken` |
| `DELETE` | `/auth/logout` | Bearer JWT | Menghapus `refreshToken` / logout |

### Products, Categories & Customization Options
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `GET` | `/products` | Publik | Mengambil daftar produk kue aktif |
| `GET` | `/products/:productId/variants` | Publik | Mengambil varian ukuran & harga untuk suatu produk |
| `GET` | `/customize-options` | Publik | Mengambil daftar opsi kustomisasi (`base_cake`, `flavor`, dll.) |
| `GET` | `/categories` | Publik | Mengambil daftar kategori |
| `POST` | `/categories` | Bearer JWT | Menambahkan kategori baru |

### Portfolio / Catalog (`src/service/portfolio`)
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `GET` | `/catalog/categories` | Publik | Daftar kategori untuk filter katalog/portofolio |
| `GET` | `/catalog/portfolio-options` | Publik | Opsi dropdown gabungan untuk form portofolio admin |
| `GET` | `/catalog/portfolios` | Publik | Daftar seluruh karya portofolio (signed image URLs) |
| `GET` | `/catalog/portfolios/:id` | Publik | Detail satu karya portofolio |
| `POST` | `/admin/portfolios` | Bearer JWT | Tambah karya baru (`multipart/form-data`, field `images` maks. 5) |
| `PUT` | `/admin/portfolios/:id` | Bearer JWT | Perbarui karya portofolio (`multipart/form-data`) |
| `DELETE` | `/admin/portfolios/:id` | Bearer JWT | Hapus karya portofolio |

### Orders (`src/service/orders`)
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `POST` | `/orders` | Publik | Membuat pesanan custom cake baru (`multipart/form-data`, field `images` maks. 5) |
| `GET` | `/orders/track/:orderCode` | Publik | Melacak detail & status pesanan berdasarkan `order_code` |
| `PUT` | `/orders/track/:orderCode/cancel` | Publik | Membatalkan pesanan yang masih berstatus `pending_confirmation` |
| `GET` | `/orders/attachments/:fileName` | Publik | Streaming file gambar referensi dari private bucket `order-uploads` |
| `GET` | `/admin/orders` | Bearer JWT | Daftar pesanan admin (mendukung query `rentangWaktu`, `jenisKue`, `search`) |
| `GET` | `/admin/orders/status/counts` | Bearer JWT | Agregasi jumlah pesanan berdasarkan status |
| `GET` | `/admin/orders/:orderId` | Bearer JWT | Detail lengkap pesanan berdasarkan UUID atau `order_code` |
| `PUT` | `/admin/orders/:id` | Bearer JWT | Update harga, biaya tambahan, status produksi, atau pembatalan pesanan |

### Payments (`src/service/payments`)
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `POST` | `/orders/:orderId/payments` | Publik | Membuat transaksi Midtrans Snap (`snapToken`, `redirectUrl`) |
| `POST` | `/orders/:orderId/payments/refresh` | Publik | Menyinkronkan status pembayaran terbaru dari Midtrans |
| `POST` | `/payments/notification` | Midtrans Webhook | Menerima callback/notifikasi status transaksi dari Midtrans |

### Dashboard (`src/service/dashboard`)
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `GET` | `/admin/dashboard` | Publik* | Mengambil ringkasan KPI, tren pesanan, kue favorit, pesanan terbaru, dan pengingat *(aktifkan middleware JWT di `dashboard-route.js` bila diperlukan)* |

### Retentions & Cron (`src/service/retentions` & `src/server/index.js`)
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `GET` | `/admin/retention/stats` | Bearer JWT | Statistik pengingat (`scheduled_7_days`, `sent_this_month`, `agreed_customers`) |
| `GET` | `/admin/retention/reminders` | Bearer JWT | Daftar pengingat pelanggan (`page`, `limit`, `status`, `days`) |
| `GET` | `/admin/retention/settings` | Bearer JWT | Mengambil pengaturan otomatisasi pengingat aktif |
| `PUT` | `/admin/retention/settings` | Bearer JWT | Memperbarui pengaturan pengingat & menyinkronkan jadwal |
| `PATCH` | `/admin/retention/reminders/:id/followup` | Bearer JWT | Memperbarui status tindak lanjut admin (`pending`, `contacted`, `completed`, `cancelled`) |
| `GET` | `/cron/retention` | `Bearer <CRON_SECRET>` | Memicu eksekusi manual/eksternal `runRetentionJob()` (digunakan saat deploy serverless Vercel) |

### AI Gateway (`src/service/ai`)
| Method | Endpoint | Auth | Deskripsi |
| --- | --- | --- | --- |
| `POST` | `/ai/chat` | Publik | Percakapan konsultasi desain kue dengan Creemy AI (teks & optional base64 image) |
| `POST` | `/ai/recommend` | Publik | Rekomendasi kue berdasarkan query, label, budget, dan jumlah porsi |
| `GET` | `/ai/labels` | Publik | Mengambil daftar label/kategori yang didukung model AI |
| `POST` | `/ai/classify` | Publik | Klasifikasi gambar kue (string base64) |

---

## Usage Examples

### 1. Login Admin (`POST /auth/login`)
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "password": "your-password"
  }'
```

### 2. Membuat Pesanan Baru (`POST /orders`)
```bash
curl -X POST http://localhost:3000/orders \
  -F "name=Rina" \
  -F "email=rina@example.com" \
  -F "phone=081234567890" \
  -F "deliveryDate=2026-12-25" \
  -F "deliveryTime=14:00" \
  -F "deliveryMethod=self_pickup" \
  -F "occasionType=Ulang Tahun" \
  -F "customerNotes=Kue #1 (Bento Cake): catatan Warna pastel lembut" \
  -F 'items=[{"productId":"<PRODUCT_UUID>","variantId":"<VARIANT_UUID>","quantity":1,"dominantColor":"Cerah","cakeText":"HBD","unitPrice":60000,"subtotal":60000,"options":[]}]' \
  -F "images=@./referensi.jpg" \
  -F 'imageItemIndexes=[0]'
```

### 3. Melacak Pesanan (`GET /orders/track/:orderCode`)
```bash
curl http://localhost:3000/orders/track/CDC-ABCD1234
```

### 4. Konfirmasi Harga / Update Status oleh Admin (`PUT /admin/orders/:id`)
```bash
curl -X PUT http://localhost:3000/admin/orders/<ORDER_UUID> \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "basePrice": 60000,
    "additionalFee": 25000,
    "orderStatus": "pending_payment"
  }'
```

### 5. Membuat Transaksi Pembayaran Midtrans (`POST /orders/:orderId/payments`)
```bash
curl -X POST http://localhost:3000/orders/<ORDER_UUID>/payments
```

### 6. Mengirim Pesan ke Creemy AI (`POST /ai/chat`)
```bash
curl -X POST http://localhost:3000/ai/chat \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      { "role": "user", "content": "Rekomendasi kue ulang tahun pastel untuk 8 orang" }
    ]
  }'
```

---

## Architecture Overview

Backend menerapkan arsitektur berlapis berbasis domain (**Domain-Oriented Layered Architecture**):

```text
Client / Frontend / Midtrans Webhook / Cron
                    │
                    ▼
   server.js ──► src/server/index.js
                 (dotenv, CORS, express.json, /cron/retention)
                    │
                    ▼
          src/routes/route.js
            (Route Aggregator)
                    │
                    ▼
        Middlewares Pipeline
   (auth.js → upload.js → validator.js)
                    │
                    ▼
   src/service/<domain>/
   ├── routes/        (Definisi endpoint & middleware)
   ├── validator/     (Skema validasi payload Joi)
   ├── controller/    (Orchestration request/response, email trigger)
   ├── service/       (Integrasi eksternal: Midtrans, AI, Cron)
   └── repositories/  (Query SQL parameterized PostgreSQL via pg Pool)
                    │
        ┌───────────┼───────────┬───────────────┐
        ▼           ▼           ▼               ▼
   PostgreSQL   Supabase    Midtrans      SMTP / AI Service
   (Supabase)    Storage      Snap        (Nodemailer / FastAPI)
                    │
                    ▼
   src/utils/response.js & src/middlewares/error.js
   (Format JSON konsisten & mapping ClientError/Joi/Multer)
```

- **Keamanan Harga & Transaksi**: Perhitungan subtotal produk, biaya opsi kustomisasi, dan total akhir selalu diverifikasi ulang dari tabel database saat `POST /orders` dan `PUT /admin/orders/:id` di dalam transaksi PostgreSQL (`BEGIN`/`COMMIT`/`ROLLBACK`).
- **Dual Mode Scheduler**: Saat berjalan lokal (`VERCEL !== "1"` dan `NODE_ENV !== "test"`), cron `startRetentionReminderJob()` berjalan in-memory setiap 5 menit (`Asia/Jakarta`). Saat di-deploy serverless ke Vercel, eksekusi dipicu melalui `GET /cron/retention` dengan header `Authorization: Bearer <CRON_SECRET>`.
- **Error Handling Terpusat**: Seluruh error domain (`InvariantError`, `NotFoundError`, `AuthenticationError`, `AuthorizationError`) mewarisi `ClientError` dan ditangani oleh `ErrorHandler` agar respons gagal tetap seragam.

---

## Environment Variables

Salin `.env.example` ke `.env` dan isi nilai sebenarnya (jangan pernah commit `.env` ke repositori).

| Variable | Wajib | Default | Deskripsi |
| --- | --- | --- | --- |
| `HOST` | Tidak | `localhost` | Hostname binding informasi server lokal |
| `PORT` | Tidak | `3000` | Port HTTP server (`server.js`) |
| `NODE_ENV` | Tidak | — | Environment runtime (`development`, `production`, `test`) |
| `VERCEL` | Otomatis di Vercel | — | Jika bernilai `"1"`, server tidak memanggil `listen()` dan menonaktifkan cron in-memory |
| `APP_URL` | Direkomendasikan | `http://localhost:3000` | Base URL publik backend untuk membentuk URL proxy attachment (`src/utils/storage.js`) |
| `FRONTEND_URL` | Ya | `http://localhost:5173` | Daftar origin frontend yang diizinkan CORS (pisahkan dengan koma bila lebih dari satu) serta base URL tautan email & Midtrans callback |
| `DATABASE_URL` | Ya | — | Connection string PostgreSQL (disarankan **Session Pooler** Supabase untuk kompatibilitas IPv4) |
| `SUPABASE_URL` | Ya | — | URL proyek Supabase untuk Supabase client & Storage |
| `SUPABASE_KEY` | Ya | — | API key Supabase (`service_role` disarankan untuk akses private bucket & upload server-side) |
| `ACCESS_TOKEN_KEY` | Ya | — | Secret key penandatanganan JWT access token |
| `REFRESH_TOKEN_KEY` | Ya | — | Secret key penandatanganan JWT refresh token (`30d`) |
| `MIDTRANS_SERVER_KEY` | Ya (pembayaran) | — | Server Key Midtrans Snap |
| `MIDTRANS_CLIENT_KEY` | Ya (pembayaran) | — | Client Key Midtrans Snap |
| `SMTP_HOST` | Tidak | `smtp.gmail.com` | Host server SMTP untuk Nodemailer |
| `SMTP_PORT` | Tidak | `465` | Port SMTP (`465` mengaktifkan `secure: true`) |
| `SMTP_USER` | Ya (email) | — | Username/alamat email pengirim SMTP |
| `SMTP_PASS` | Ya (email) | — | Password / App Password akun SMTP |
| `AI_API_BASE_URL` | Tidak | `http://localhost:8080` | Base URL layanan FastAPI Creemy AI |
| `CRON_SECRET` | Ya (serverless cron) | — | Bearer token rahasia untuk mengakses endpoint `GET /cron/retention` |

---

## Available Scripts

Perintah yang tersedia pada `package.json`:

| Script | Perintah | Fungsi |
| --- | --- | --- |
| `start` | `npm run start` | Menjalankan server pengembangan dengan auto-reload (`nodemon server.js`) |
| `migrate` | `npm run migrate -- <args>` | Menjalankan perintah `node-pg-migrate` (contoh: `npm run migrate up`, `npm run migrate down`, `npm run migrate create <nama>`) |

Selain script npm di atas, untuk menjalankan server secara langsung tanpa `nodemon` gunakan:
```bash
node server.js
```
Dan untuk menguji konfigurasi pengiriman email SMTP secara terpisah:
```bash
node test-email.js
```
