# Checklist UAT & Kesiapan Production

- [ ] **Keamanan:** Request tanpa `idToken` mengembalikan error `UNAUTHORIZED`.
- [ ] **RBAC:** User `DIRECTOR` dapat melihat Executive Dashboard dan laporan, namun ditolak (`FORBIDDEN`) saat mencoba membuat proyek/pengeluaran/invoice.
- [ ] **Performa Sync-on-Login:** Login berhasil mengunduh seluruh dataset ke IndexedDB < 3 detik, dan perpindahan antar-11 menu berjalan instan tanpa request jaringan ulang.
- [ ] **Akuntansi Double-Entry:** Setiap pengeluaran proyek, penerimaan pembayaran invoice, pembelian PO, transfer kas, dan finalisasi payroll menghasilkan jurnal seimbang (`total_debit === total_credit`).
- [ ] **Idempotency:** Pengiriman ulang transaksi yang sama tidak membuat jurnal ganda.
- [ ] **Weighted Progress:** Perubahan progress pada item RAB menghitung ulang persentase progress proyek berdasarkan bobot (`weight_pct`), bukan rata-rata sederhana.
- [ ] **Absensi & Payroll:** Sinkronisasi absensi tidak menduplikasi `source_tx_id`; koreksi absensi tercatat di `attendance_corrections`; payroll harian & borongan terhitung akurat.
- [ ] **Backup:** Eksekusi `runDailyBackup()` berhasil membuat salinan spreadsheet di folder `00_SYSTEM_BACKUP` dan menulis baris di `backup_logs`.
