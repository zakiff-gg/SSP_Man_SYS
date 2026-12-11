# SSP Management System — PT Sirla Sirli Puteri

Aplikasi web internal terintegrasi untuk mengelola operasional perusahaan, proyek, keuangan (double-entry akrual), HR & payroll, sinkronisasi absensi, invoice, purchasing, vendor, inventori sederhana, serta dokumen & surat menyurat.

## Arsitektur Sistem (Ringkas & Cepat)

1. **Frontend (GitHub Pages — Vanilla HTML/CSS/JS):**
   - **Sync-on-Login (Local-First dengan IndexedDB):** Saat pengguna berhasil login, aplikasi menarik seluruh paket data sesuai hak aksesnya dalam satu kali panggilan (`syncBootstrap`) dan menyimpannya ke **IndexedDB** di browser.
   - Seluruh perpindahan menu, pencarian, filter tabel, dan perhitungan grafik Dashboard berjalan **instan (0 ms latency)** langsung dari database lokal browser.
   - Setiap perubahan data (Create/Update/Archive) memperbarui tampilan lokal secara instan sekaligus mengirim transaksi ke backend untuk validasi RBAC, penomoran resmi, pencatatan jurnal akuntansi, dan Audit Log.
2. **Authentication (Firebase Authentication):**
   - Login menggunakan email & password. Frontend mengirim **Firebase ID Token** langsung ke Google Apps Script tanpa lapisan gateway perantara.
3. **Backend (Google Apps Script):**
   - Memverifikasi keaslian Firebase ID Token, memeriksa status akun dan permission RBAC di `SSP_SYS_DB`, menjalankan logika bisnis, menjaga keseimbangan jurnal akrual, dan menulis Audit Log.
4. **Database & File Storage (Google Sheets & Google Drive):**
   - 8 Spreadsheet terpisah per domain (`SSP_SYS_DB` s/d `SSP_DOCUMENT_DB`) + 1 folder pusat Google Drive (`SSP_MANAGEMENT`).

---

## Panduan Setup Cepat (Development & Production)

### Langkah 1: Siapkan 8 Google Spreadsheets
Buat 8 file Google Sheets kosong di Google Drive (pisahkan folder untuk `DEV` dan `PROD`), lalu catat masing-masing **Spreadsheet ID**-nya:
1. `SSP_SYS_DB`
2. `SSP_PROJECT_DB`
3. `SSP_FINANCE_DB`
4. `SSP_HR_DB`
5. `SSP_ATTENDANCE_DB`
6. `SSP_INVOICE_DB`
7. `SSP_PURCHASING_DB`
8. `SSP_DOCUMENT_DB`

### Langkah 2: Setup Google Apps Script (Backend)
1. Buka [script.google.com](https://script.google.com) -> **New Project** (beri nama `SSP-Backend-DEV`).
2. Salin seluruh file di folder `backend/*.gs` dan `backend/appsscript.json` ke project tersebut.
3. Buka **Project Settings (ikon gerigi) -> Script Properties**, tambahkan properti berikut:
   - `APP_ENV` = `DEV` (atau `PROD`)
   - `FIREBASE_PROJECT_ID` = `<ID Project Firebase Anda>`
   - `DRIVE_ROOT_FOLDER_ID` = `<ID Folder Induk Google Drive untuk SSP>`
   - `ATTENDANCE_SOURCE_SHEET_ID` = `<ID Spreadsheet Sumber Absensi Lama>`
   - `DB_SSP_SYS_DB` = `<Spreadsheet ID>`
   - `DB_SSP_PROJECT_DB` = `<Spreadsheet ID>`
   - `DB_SSP_FINANCE_DB` = `<Spreadsheet ID>`
   - `DB_SSP_HR_DB` = `<Spreadsheet ID>`
   - `DB_SSP_ATTENDANCE_DB` = `<Spreadsheet ID>`
   - `DB_SSP_INVOICE_DB` = `<Spreadsheet ID>`
   - `DB_SSP_PURCHASING_DB` = `<Spreadsheet ID>`
   - `DB_SSP_DOCUMENT_DB` = `<Spreadsheet ID>`
4. Jalankan fungsi `runInitialSetup()` dari editor Apps Script (isi email Super Admin pertama di dalam fungsi tersebut) untuk membuat seluruh tab sheet, header kolom, role RBAC, COA standar, dan struktur folder Google Drive secara otomatis.
5. Klik **Deploy -> New deployment -> Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` (keamanan ditangani oleh verifikasi Firebase ID Token di dalam kode).
   - Salin **Web App URL** yang dihasilkan.

### Langkah 3: Setup Firebase Authentication
1. Buat project di [Firebase Console](https://console.firebase.google.com).
2. Aktifkan **Authentication -> Sign-in method -> Email/Password**.
3. Daftarkan user pertama (harus sama dengan email Super Admin yang didaftarkan di `SSP_SYS_DB`).
4. Salin konfigurasi Web App Firebase (`apiKey`, `authDomain`, `projectId`, dll.).

### Langkah 4: Konfigurasi Frontend & Deploy ke GitHub Pages
1. Buka `frontend/assets/js/config.js`, masukkan `FIREBASE_CONFIG` dan `APPS_SCRIPT_URL` dari langkah sebelumnya.
2. Push repository ini ke GitHub (private/public).
3. Aktifkan **Settings -> Pages -> Deploy from branch (`main` / `/frontend`)**.
4. Tambahkan domain GitHub Pages Anda ke **Firebase Console -> Authentication -> Settings -> Authorized domains**.

### Langkah 5: Jadwalkan Backup Otomatis Harian
1. Di editor Apps Script, buka menu **Triggers (ikon jam)** -> **Add Trigger**.
2. Pilih fungsi `runDailyBackup`, event source **Time-driven**, **Day timer**, pukul **02:00 - 03:00 WIB**.
