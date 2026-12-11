# Panduan Deployment & Pemeliharaan

1. **Inisialisasi Awal:** Jalankan `runInitialSetup()` satu kali di Apps Script setelah mengisi seluruh `Script Properties`.
2. **Update Kode Backend:** Setelah mengubah kode `.gs`, pilih **Deploy -> Manage deployments -> Edit (ikon pensil) -> Version: New version -> Deploy** agar URL Web App tetap sama namun menjalankan kode terbaru.
3. **Backup & Pemulihan:**
   - Trigger otomatis `runDailyBackup` menyalin ke-8 spreadsheet ke folder `00_SYSTEM_BACKUP/DATABASE/YYYY-MM-DD` dan mencatat log ke `backup_logs`.
   - Untuk restore: buka file backup spreadsheet pada tanggal yang diinginkan, salin sheet terkait atau ganti ID Spreadsheet pada `Script Properties`.
