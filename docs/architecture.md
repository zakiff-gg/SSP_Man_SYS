# Arsitektur Teknis SSP Management System

## 1. Pola Local-First / Sync-on-Login
- **Bootstrap Sync (`sync.bootstrap`):** Dipanggil 1 kali segera setelah autentikasi Firebase berhasil. Server Apps Script mengumpulkan seluruh entitas yang diizinkan oleh RBAC pengguna dan mengirimkannya dalam satu payload terkompresi.
- **Browser IndexedDB (`SSP_LocalDB`):** Menyimpan seluruh tabel secara terindeks di sisi klien. Pencarian, filter rentang tanggal, kalkulasi grafik Executive Dashboard, dan navigasi antar-modul berjalan langsung di memori lokal tanpa menunggu jaringan.
- **Optimistic UI + Background Persistence:** Saat Admin menyimpan data baru atau melakukan perubahan, IndexedDB diperbarui segera dan request mutasi dikirim ke Apps Script. Jika server mengembalikan nomor bisnis resmi (`PRJ-...`, `INV-...`, `JRN-...`) atau ID jurnal, record lokal disinkronkan ulang dengan respons server.

## 2. Alur Request & Autentikasi (Opsi 1)
```text
Browser (GitHub Pages + IndexedDB)
  │
  ├── 1. Login Email/Password ──> Firebase Authentication (mengembalikan ID Token)
  │
  └── 2. POST JSON { idToken, module, action, payload } ──> Google Apps Script Web App
                                                              ├── Verify Firebase ID Token (Google TokenInfo + Cache)
                                                              ├── Load User & RBAC Permissions dari SSP_SYS_DB
                                                              ├── Execute Service Layer + Double-Entry Accounting
                                                              ├── Write Audit Log
                                                              └── Return Standard JSON Envelope
```
