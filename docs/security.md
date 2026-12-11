# Panduan Keamanan Sistem

1. **Verifikasi Token Server-Side:** Google Apps Script tidak pernah mempercayai email atau role yang dikirim dari browser. Identitas selalu diekstrak dari verifikasi `idToken` ke server otoritas Google (`oauth2.googleapis.com/tokeninfo`) dan dicocokkan dengan `FIREBASE_PROJECT_ID` pada Script Properties.
2. **RBAC di Backend:** Setiap endpoint memvalidasi permission (`view`, `create`, `update`, `archive`, `manage_users`, `manage_settings`, `view_sensitive_hr`). Akun berstatus `INACTIVE` atau memiliki `deleted_at` otomatis ditolak.
3. **Perlindungan Data Sensitif HR:** Pada saat `sync.bootstrap`, field sensitif (`nik`, `emergency_contact`, `employee_documents`) disaring di backend apabila user tidak memiliki permission `view_sensitive_hr` atau `SUPER_ADMIN`/`ADMIN`.
4. **Isolasi Lingkungan:** Spreadsheet ID, Apps Script deployment, Firebase Project, dan Folder Drive untuk `DEV` dan `PROD` wajib dipisah total.
5. **Audit Trail & Soft Delete:** Tidak ada penghapusan fisik baris di Google Sheets. Penghapusan melalui aplikasi mengisi `deleted_at` dan `deleted_by` serta mencatat snapshot `before_json` dan `after_json` di `audit_logs`.
