/**
 * modules-ops-docs.js — Invoice, Purchasing, Vendor, Inventori, Dokumen/Surat, Laporan & Pengaturan
 */
window.ModulesOpsDocs = (function () {
  function renderInvoices() {
    const invoices = LocalDB.getTable('invoices').slice().reverse();
    const projects = LocalDB.getTable('projects');
    const clients = LocalDB.getTable('project_clients');

    return `
      <div class="page-header">
        <div>
          <h1>Invoice & Billing</h1>
          <p class="subtitle">Penagihan termin proyek, retensi, pajak & pembayaran parsial</p>
        </div>
        ${AuthController.can('create') ? `<button class="btn btn-primary" onclick="ModulesOpsDocs.openInvoiceModal()">+ Buat Invoice</button>` : ''}
      </div>

      <div class="card">
        <table class="data-table">
          <thead><tr><th>No Invoice</th><th>Proyek</th><th>Klien</th><th>Termin</th><th>Total Tagihan</th><th>Terbayar</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${invoices.map(inv => {
              const p = projects.find(x => x.id === inv.project_id);
              const c = clients.find(x => x.id === inv.client_id);
              const sisa = Number(inv.total_amount || 0) - Number(inv.paid_amount || 0);
              return `<tr>
                <td><code>${inv.invoice_no}</code></td>
                <td>${p ? p.name : '-'}</td>
                <td>${c ? c.name : '-'}</td>
                <td>${inv.term_label}</td>
                <td>${formatRupiah(inv.total_amount)}</td>
                <td>${formatRupiah(inv.paid_amount)}</td>
                <td><span class="badge ${inv.status === 'PAID' ? 'badge-success' : 'badge-warn'}">${inv.status}</span></td>
                <td>
                  ${sisa > 0 && AuthController.can('create')
                    ? `<button class="btn btn-sm btn-primary" onclick="ModulesOpsDocs.openPaymentModal('${inv.id}', ${sisa})">Catat Bayar</button>`
                    : '-'}
                </td>
              </tr>`;
            }).join('') || '<tr><td colspan="8" class="muted">Belum ada invoice diterbitkan.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function openInvoiceModal() {
    const projects = LocalDB.getTable('projects');
    const clients = LocalDB.getTable('project_clients');
    openModal('Terbitkan Invoice Baru', `
      <form onsubmit="ModulesOpsDocs.submitInvoice(event)">
        <div class="form-group"><label>Proyek *</label>
          <select name="project_id" required>${projects.map(p => `<option value="${p.id}">${p.project_code} - ${p.name}</option>`).join('')}</select>
        </div>
        <div class="form-group"><label>Klien *</label>
          <select name="client_id" required>${clients.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Termin / Keterangan</label><input name="term_label" value="Termin 1 (DP)" required></div>
          <div class="form-group"><label>Jatuh Tempo</label><input type="date" name="due_date" required></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Subtotal (Rp) *</label><input type="number" name="subtotal" required></div>
          <div class="form-group"><label>PPN (%)</label><input type="number" name="tax_pct" value="11"></div>
          <div class="form-group"><label>Retensi (Rp)</label><input type="number" name="retention_amount" value="0"></div>
        </div>
        <button type="submit" class="btn btn-primary">Terbitkan & Catat Piutang</button>
      </form>
    `);
  }

  async function submitInvoice(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      await ApiClient.call('invoice', 'createInvoice', fd);
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Invoice diterbitkan & piutang otomatis dicatat ke jurnal.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openPaymentModal(invoiceId, sisa) {
    const funds = LocalDB.getTable('accounts').filter(a => String(a.is_fund_source) === 'true' || a.is_fund_source === true);
    openModal('Catat Pembayaran Invoice', `
      <form onsubmit="ModulesOpsDocs.submitPayment(event, '${invoiceId}')">
        <div class="form-row">
          <div class="form-group"><label>Tanggal Bayar</label><input type="date" name="payment_date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="form-group"><label>Nominal Diterima (Rp)</label><input type="number" name="amount" value="${sisa}" required></div>
        </div>
        <div class="form-group"><label>Masuk ke Kas / Rekening</label>
          <select name="fund_account_id">${funds.map(f => `<option value="${f.id}">${f.name}</option>`).join('')}</select>
        </div>
        <div class="form-group"><label>No. Referensi Transfer</label><input name="reference_no"></div>
        <button type="submit" class="btn btn-primary">Simpan Pembayaran</button>
      </form>
    `);
  }

  async function submitPayment(e, invoiceId) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    fd.invoice_id = invoiceId;
    try {
      await ApiClient.call('invoice', 'recordPayment', fd);
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Pembayaran invoice dicatat & saldo piutang diperbarui.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function renderPurchasing() {
    const pos = LocalDB.getTable('purchase_orders').slice().reverse();
    const vendors = LocalDB.getTable('vendors');
    const items = LocalDB.getTable('inventory_items');

    return `
      <div class="page-header">
        <div>
          <h1>Purchasing & Persediaan Sederhana</h1>
          <p class="subtitle">Purchase Order (PO) proyek/kantor dan mutasi stok barang</p>
        </div>
        ${AuthController.can('create') ? `
          <div class="btn-group">
            <button class="btn btn-secondary" onclick="ModulesOpsDocs.openInventoryModal()">+ Mutasi Stok</button>
            <button class="btn btn-primary" onclick="ModulesOpsDocs.openPoModal()">+ Buat PO Baru</button>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <h3>Daftar Purchase Order (PO)</h3>
        <table class="data-table">
          <thead><tr><th>No PO</th><th>Tanggal</th><th>Vendor</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            ${pos.map(po => {
              const v = vendors.find(x => x.id === po.vendor_id);
              return `<tr>
                <td><code>${po.po_no}</code></td>
                <td>${po.po_date}</td>
                <td>${v ? v.name : '-'}</td>
                <td>${formatRupiah(po.total_amount)}</td>
                <td><span class="badge badge-info">${po.status}</span></td>
              </tr>`;
            }).join('') || '<tr><td colspan="5" class="muted">Belum ada Purchase Order.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>Master & Stok Persediaan</h3>
        <table class="data-table">
          <thead><tr><th>SKU</th><th>Nama Barang</th><th>Satuan</th><th>Stok Berjalan</th><th>Stok Min</th></tr></thead>
          <tbody>
            ${items.map(it => `
              <tr>
                <td><code>${it.sku}</code></td>
                <td><strong>${it.name}</strong></td>
                <td>${it.unit}</td>
                <td><strong>${it.current_stock}</strong></td>
                <td>${it.min_stock}</td>
              </tr>
            `).join('') || '<tr><td colspan="5" class="muted">Belum ada data barang persediaan.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function openPoModal() {
    const vendors = LocalDB.getTable('vendors');
    const projects = LocalDB.getTable('projects');
    const funds = LocalDB.getTable('accounts').filter(a => String(a.is_fund_source) === 'true' || a.is_fund_source === true);
    openModal('Buat Purchase Order (PO)', `
      <form onsubmit="ModulesOpsDocs.submitPo(event)">
        <div class="form-group"><label>Vendor *</label>
          <select name="vendor_id" required>${vendors.map(v => `<option value="${v.id}">${v.name}</option>`).join('')}</select>
        </div>
        <div class="form-group"><label>Alokasi Proyek (Kosongkan jika Operasional Kantor)</label>
          <select name="project_id"><option value="">-- Operasional Kantor --</option>${projects.map(p => `<option value="${p.id}">${p.project_code} - ${p.name}</option>`).join('')}</select>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal PO</label><input type="date" name="po_date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="form-group"><label>Total Nilai PO (Rp) *</label><input type="number" name="subtotal" required></div>
        </div>
        <div class="form-group"><label>Metode Pembayaran</label>
          <select name="fund_account_id">
            <option value="">Tempo / Kredit (Masuk Hutang Usaha)</option>
            ${funds.map(f => `<option value="${f.id}">Tunai / Transfer Langsung dari ${f.name}</option>`).join('')}
          </select>
        </div>
        <button type="submit" class="btn btn-primary">Simpan PO & Posting Jurnal</button>
      </form>
    `);
  }

  async function submitPo(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      await ApiClient.call('purchasing', 'createPO', fd);
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Purchase Order berhasil dibuat.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openInventoryModal() {
    const items = LocalDB.getTable('inventory_items');
    openModal('Catat Barang Masuk / Keluar', `
      <form onsubmit="ModulesOpsDocs.submitInventory(event)">
        <div class="form-group"><label>Pilih Barang Eksisting (atau isi Nama Barang Baru di bawah)</label>
          <select name="item_id"><option value="">-- Buat Barang Baru --</option>${items.map(i => `<option value="${i.id}">${i.sku} - ${i.name} (Stok: ${i.current_stock})</option>`).join('')}</select>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Nama Barang Baru</label><input name="name" placeholder="Jika barang baru"></div>
          <div class="form-group"><label>Satuan</label><input name="unit" value="sak"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Jenis Mutasi</label>
            <select name="type"><option value="IN">Barang Masuk (IN)</option><option value="OUT">Barang Keluar / Pakai (OUT)</option></select>
          </div>
          <div class="form-group"><label>Jumlah (Qty)</label><input type="number" name="qty" required></div>
        </div>
        <div class="form-group"><label>Alasan / Keterangan</label><input name="reason" required></div>
        <button type="submit" class="btn btn-primary">Simpan Mutasi Stok</button>
      </form>
    `);
  }

  async function submitInventory(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      await ApiClient.call('purchasing', 'recordInventory', fd);
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Mutasi persediaan berhasil dicatat.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function renderVendors() {
    const vendors = LocalDB.getTable('vendors');
    return `
      <div class="page-header">
        <div><h1>Master Vendor</h1><p class="subtitle">Data supplier, subkontraktor, NPWP & rekening pembayaran</p></div>
        ${AuthController.can('create') ? `<button class="btn btn-primary" onclick="ModulesOpsDocs.openVendorModal()">+ Vendor Baru</button>` : ''}
      </div>
      <div class="card">
        <table class="data-table">
          <thead><tr><th>Kode</th><th>Nama Vendor</th><th>Kontak</th><th>Telepon</th><th>NPWP</th><th>Rekening</th></tr></thead>
          <tbody>
            ${vendors.map(v => `
              <tr>
                <td><code>${v.vendor_code}</code></td>
                <td><strong>${v.name}</strong></td>
                <td>${v.contact_person || '-'}</td>
                <td>${v.phone || '-'}</td>
                <td>${v.npwp || '-'}</td>
                <td>${v.bank_account || '-'}</td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="muted">Belum ada data vendor.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function openVendorModal() {
    openModal('Tambah Vendor Baru', `
      <form onsubmit="ModulesOpsDocs.submitVendor(event)">
        <div class="form-group"><label>Nama Vendor / Badan Usaha *</label><input name="name" required></div>
        <div class="form-row">
          <div class="form-group"><label>Contact Person</label><input name="contact_person"></div>
          <div class="form-group"><label>Telepon</label><input name="phone"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>NPWP</label><input name="npwp"></div>
          <div class="form-group"><label>Rekening Bank</label><input name="bank_account"></div>
        </div>
        <button type="submit" class="btn btn-primary">Simpan Vendor</button>
      </form>
    `);
  }

  async function submitVendor(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const v = await ApiClient.call('purchasing', 'createVendor', fd);
      await LocalDB.upsertRecord('vendors', v);
      closeModal();
      showToast('Vendor berhasil ditambahkan.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function renderDocuments() {
    const docs = LocalDB.getTable('documents').slice().reverse();
    const letters = LocalDB.getTable('letters').slice().reverse();
    return `
      <div class="page-header">
        <div><h1>Dokumen & Surat Menyurat</h1><p class="subtitle">Arsip digital terhubung Google Drive & log surat masuk/keluar</p></div>
        ${AuthController.can('create') ? `
          <div class="btn-group">
            <button class="btn btn-secondary" onclick="ModulesOpsDocs.openLetterModal()">+ Catat Surat</button>
            <button class="btn btn-primary" onclick="ModulesOpsDocs.openDocModal()">+ Metadata Dokumen</button>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <h3>Arsip Dokumen Perusahaan & Proyek</h3>
        <table class="data-table">
          <thead><tr><th>Kode</th><th>Judul Dokumen</th><th>Kategori</th><th>Tanggal</th><th>Kedaluwarsa</th><th>Tautan Drive</th></tr></thead>
          <tbody>
            ${docs.map(d => `
              <tr>
                <td><code>${d.doc_code}</code></td>
                <td><strong>${d.title}</strong></td>
                <td>${d.category}</td>
                <td>${d.doc_date}</td>
                <td>${d.expiry_date || '-'}</td>
                <td>${d.drive_url ? `<a href="${d.drive_url}" target="_blank">Buka File</a>` : '-'}</td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="muted">Belum ada dokumen tercatat.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>Register Surat Masuk & Surat Keluar</h3>
        <table class="data-table">
          <thead><tr><th>Arah</th><th>No Surat</th><th>Tanggal</th><th>Pengirim / Penerima</th><th>Perihal</th><th>Status</th></tr></thead>
          <tbody>
            ${letters.map(l => `
              <tr>
                <td><span class="badge ${l.direction === 'IN' ? 'badge-info' : 'badge-secondary'}">${l.direction === 'IN' ? 'MASUK' : 'KELUAR'}</span></td>
                <td><code>${l.letter_no}</code></td>
                <td>${l.letter_date}</td>
                <td>${l.party_name}</td>
                <td>${l.subject}</td>
                <td>${l.follow_up_status}</td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="muted">Belum ada catatan surat menyurat.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function openDocModal() {
    openModal('Catat Metadata Dokumen Drive', `
      <form onsubmit="ModulesOpsDocs.submitDoc(event)">
        <div class="form-group"><label>Judul Dokumen *</label><input name="title" required></div>
        <div class="form-row">
          <div class="form-group"><label>Kategori</label><input name="category" value="LEGALITAS"></div>
          <div class="form-group"><label>Tanggal Dokumen</label><input type="date" name="doc_date" value="${new Date().toISOString().slice(0,10)}"></div>
          <div class="form-group"><label>Tanggal Kedaluwarsa</label><input type="date" name="expiry_date"></div>
        </div>
        <div class="form-group"><label>URL File Google Drive</label><input name="drive_url" placeholder="https://drive.google.com/..."></div>
        <button type="submit" class="btn btn-primary">Simpan Dokumen</button>
      </form>
    `);
  }

  async function submitDoc(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const doc = await ApiClient.call('document', 'createDocument', fd);
      await LocalDB.upsertRecord('documents', doc);
      closeModal();
      showToast('Metadata dokumen disimpan.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openLetterModal() {
    openModal('Catat Surat Masuk / Keluar', `
      <form onsubmit="ModulesOpsDocs.submitLetter(event)">
        <div class="form-row">
          <div class="form-group"><label>Jenis Surat</label>
            <select name="direction"><option value="IN">Surat Masuk</option><option value="OUT">Surat Keluar</option></select>
          </div>
          <div class="form-group"><label>Tanggal Surat</label><input type="date" name="letter_date" value="${new Date().toISOString().slice(0,10)}" required></div>
        </div>
        <div class="form-group"><label>Pengirim / Penerima *</label><input name="party_name" required></div>
        <div class="form-group"><label>Perihal *</label><input name="subject" required></div>
        <div class="form-group"><label>Ringkasan</label><textarea name="summary"></textarea></div>
        <button type="submit" class="btn btn-primary">Simpan Surat</button>
      </form>
    `);
  }

  async function submitLetter(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const ltr = await ApiClient.call('document', 'createLetter', fd);
      await LocalDB.upsertRecord('letters', ltr);
      closeModal();
      showToast('Surat berhasil dicatat.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function renderReports() {
    const accounts = LocalDB.getTable('accounts');
    const rev = accounts.filter(a => a.type === 'REVENUE').reduce((s, a) => s + Number(a.current_balance || 0), 0);
    const exp = accounts.filter(a => a.type === 'EXPENSE').reduce((s, a) => s + Number(a.current_balance || 0), 0);
    const netProfit = rev - exp;

    const assets = accounts.filter(a => a.type === 'ASSET').reduce((s, a) => s + Number(a.current_balance || 0), 0);
    const liab = accounts.filter(a => a.type === 'LIABILITY').reduce((s, a) => s + Number(a.current_balance || 0), 0);
    const eq = accounts.filter(a => a.type === 'EQUITY').reduce((s, a) => s + Number(a.current_balance || 0), 0);

    return `
      <div class="page-header">
        <div><h1>Laporan Keuangan & Operasional</h1><p class="subtitle">Laba Rugi & Neraca Ringkas dihitung instan dari buku besar</p></div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>Laporan Laba Rugi (Profit & Loss)</h3>
          <table class="data-table">
            <tbody>
              <tr><td>Total Pendapatan</td><td style="text-align:right"><strong>${formatRupiah(rev)}</strong></td></tr>
              <tr><td>Total Beban Operasional & Proyek</td><td style="text-align:right">(${formatRupiah(exp)})</td></tr>
              <tr><td><strong>Laba / (Rugi) Bersih</strong></td><td style="text-align:right"><strong>${formatRupiah(netProfit)}</strong></td></tr>
            </tbody>
          </table>
        </div>

        <div class="card">
          <h3>Neraca Ringkas (Balance Sheet)</h3>
          <table class="data-table">
            <tbody>
              <tr><td>Total Aset (Kas, Bank, Piutang, Persediaan)</td><td style="text-align:right"><strong>${formatRupiah(assets)}</strong></td></tr>
              <tr><td>Total Kewajiban / Hutang</td><td style="text-align:right">${formatRupiah(liab)}</td></tr>
              <tr><td>Ekuitas + Laba Berjalan</td><td style="text-align:right">${formatRupiah(eq + netProfit)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderSettings() {
    const users = LocalDB.getTable('users');
    const backups = LocalDB.getTable('backup_logs').slice().reverse();
    return `
      <div class="page-header">
        <div><h1>Pengaturan Sistem, RBAC & Backup</h1><p class="subtitle">Manajemen akun pengguna, hak akses role, dan backup database</p></div>
        <div class="btn-group">
          <button class="btn btn-secondary" onclick="ModulesOpsDocs.triggerBackupNow()">Jalankan Backup Sekarang</button>
          <button class="btn btn-primary" onclick="ModulesOpsDocs.openUserModal()">+ Tambah Pengguna</button>
        </div>
      </div>

      <div class="card">
        <h3>Daftar Pengguna & Role RBAC</h3>
        <table class="data-table">
          <thead><tr><th>Nama Lengkap</th><th>Email</th><th>Role</th><th>Status</th><th>Login Terakhir</th></tr></thead>
          <tbody>
            ${users.map(u => `
              <tr>
                <td><strong>${u.full_name}</strong></td>
                <td>${u.email}</td>
                <td><span class="badge badge-info">${u.role_code}</span></td>
                <td><span class="badge badge-success">${u.status}</span></td>
                <td>${u.last_login_at ? new Date(u.last_login_at).toLocaleString('id-ID') : '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>Riwayat Backup Database</h3>
        <table class="data-table">
          <thead><tr><th>Waktu</th><th>Tipe</th><th>Status</th><th>Detail</th></tr></thead>
          <tbody>
            ${backups.map(b => `
              <tr>
                <td>${new Date(b.timestamp).toLocaleString('id-ID')}</td>
                <td>${b.backup_type}</td>
                <td><span class="badge badge-success">${b.status}</span></td>
                <td>${b.details}</td>
              </tr>
            `).join('') || '<tr><td colspan="4" class="muted">Belum ada log backup.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function openUserModal() {
    openModal('Tambah Pengguna Sistem', `
      <form onsubmit="ModulesOpsDocs.submitUser(event)">
        <div class="form-group"><label>Nama Lengkap *</label><input name="full_name" required></div>
        <div class="form-group"><label>Email (Harus terdaftar di Firebase Auth) *</label><input type="email" name="email" required></div>
        <div class="form-group"><label>Role Hak Akses</label>
          <select name="role_code">
            <option value="ADMIN">ADMIN (Admin Kantor)</option>
            <option value="DIRECTOR">DIRECTOR (Direktur - Read Only)</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary">Simpan Pengguna</button>
      </form>
    `);
  }

  async function submitUser(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const u = await ApiClient.call('system', 'manageUser', fd);
      await LocalDB.upsertRecord('users', u);
      closeModal();
      showToast('Pengguna baru berhasil didaftarkan.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  async function triggerBackupNow() {
    try {
      const log = await ApiClient.call('system', 'runBackup', {});
      await LocalDB.upsertRecord('backup_logs', log);
      showToast('Backup seluruh spreadsheet berhasil dijalankan.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  return {
    renderInvoices, openInvoiceModal, submitInvoice, openPaymentModal, submitPayment,
    renderPurchasing, openPoModal, submitPo, openInventoryModal, submitInventory,
    renderVendors, openVendorModal, submitVendor,
    renderDocuments, openDocModal, submitDoc, openLetterModal, submitLetter,
    renderReports,
    renderSettings, openUserModal, submitUser, triggerBackupNow
  };
})();
