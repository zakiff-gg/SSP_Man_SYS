/**
 * modules-finance-hr.js — Keuangan (Double-Entry, Kas/Bank, Transfer) & HR / Absensi / Payroll
 */
window.ModulesFinanceHr = (function () {
  function renderFinance() {
    const accounts = LocalDB.getTable('accounts');
    const journals = LocalDB.getTable('journal_entries').slice().reverse();
    const transfers = LocalDB.getTable('fund_transfers').slice().reverse();

    return `
      <div class="page-header">
        <div>
          <h1>Keuangan & Akuntansi (Double-Entry)</h1>
          <p class="subtitle">Bagan Akun (COA), saldo kas/bank, transfer antar-dana, dan jurnal umum</p>
        </div>
        ${AuthController.can('create') ? `
          <div class="btn-group">
            <button class="btn btn-secondary" onclick="ModulesFinanceHr.openTransferModal()">Transfer Kas / Bank</button>
            <button class="btn btn-primary" onclick="ModulesFinanceHr.openJournalModal()">+ Jurnal Umum Manual</button>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <h3>Bagan Akun (Chart of Accounts) & Saldo Berjalan</h3>
        <table class="data-table">
          <thead><tr><th>Kode</th><th>Nama Akun</th><th>Tipe</th><th>Saldo Normal</th><th>Sumber Dana</th><th>Saldo Saat Ini</th></tr></thead>
          <tbody>
            ${accounts.map(a => `
              <tr>
                <td><code>${a.code}</code></td>
                <td><strong>${a.name}</strong></td>
                <td>${a.type}</td>
                <td>${a.normal_balance}</td>
                <td>${String(a.is_fund_source) === 'true' || a.is_fund_source === true ? '<span class="badge badge-info">Kas/Bank</span>' : '-'}</td>
                <td><strong>${formatRupiah(a.current_balance)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>Jurnal Umum</h3>
          <table class="data-table">
            <thead><tr><th>No Jurnal</th><th>Tanggal</th><th>Keterangan</th><th>Modul Sumber</th><th>Debit / Kredit</th></tr></thead>
            <tbody>
              ${journals.slice(0, 15).map(j => `
                <tr>
                  <td><code>${j.journal_no}</code></td>
                  <td>${j.entry_date}</td>
                  <td>${j.description}</td>
                  <td><span class="badge badge-secondary">${j.source_module}</span></td>
                  <td>${formatRupiah(j.total_debit)}</td>
                </tr>
              `).join('') || '<tr><td colspan="5" class="muted">Belum ada jurnal tercatat.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="card">
          <h3>Mutasi Transfer Antar-Kas / Bank</h3>
          <table class="data-table">
            <thead><tr><th>No Transfer</th><th>Tanggal</th><th>Dari &rarr; Ke</th><th>Nominal</th></tr></thead>
            <tbody>
              ${transfers.map(t => {
                const fromAcc = accounts.find(a => a.id === t.from_account_id);
                const toAcc = accounts.find(a => a.id === t.to_account_id);
                return `<tr>
                  <td><code>${t.transfer_no}</code></td>
                  <td>${t.transfer_date}</td>
                  <td>${fromAcc ? fromAcc.name : t.from_account_id} &rarr; ${toAcc ? toAcc.name : t.to_account_id}</td>
                  <td>${formatRupiah(t.amount)}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="4" class="muted">Belum ada mutasi transfer.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function openTransferModal() {
    const funds = LocalDB.getTable('accounts').filter(a => String(a.is_fund_source) === 'true' || a.is_fund_source === true);
    openModal('Transfer Antar-Kas / Bank', `
      <form onsubmit="ModulesFinanceHr.submitTransfer(event)">
        <div class="form-group"><label>Dari Sumber Dana</label>
          <select name="from_account_id">${funds.map(f => `<option value="${f.id}">${f.name} (${formatRupiah(f.current_balance)})</option>`).join('')}</select>
        </div>
        <div class="form-group"><label>Ke Tujuan Dana</label>
          <select name="to_account_id">${funds.slice().reverse().map(f => `<option value="${f.id}">${f.name}</option>`).join('')}</select>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal</label><input type="date" name="transfer_date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="form-group"><label>Nominal (Rp)</label><input type="number" name="amount" required></div>
        </div>
        <div class="form-group"><label>Catatan</label><input name="notes" placeholder="Misal: Drop kas operasional proyek"></div>
        <button type="submit" class="btn btn-primary">Proses Transfer</button>
      </form>
    `);
  }

  async function submitTransfer(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      await ApiClient.call('finance', 'transferFunds', fd);
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Transfer antar-kas/bank berhasil dicatat.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openJournalModal() {
    const accounts = LocalDB.getTable('accounts');
    const opts = accounts.map(a => `<option value="${a.id}">${a.code} - ${a.name}</option>`).join('');
    openModal('Buat Jurnal Umum (Double-Entry)', `
      <form onsubmit="ModulesFinanceHr.submitManualJournal(event)">
        <div class="form-row">
          <div class="form-group"><label>Tanggal</label><input type="date" name="entry_date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="form-group"><label>Nominal (Rp)</label><input type="number" name="amount" required></div>
        </div>
        <div class="form-group"><label>Keterangan Transaksi *</label><input name="description" required></div>
        <div class="form-group"><label>Akun DEBIT</label><select name="debit_account">${opts}</select></div>
        <div class="form-group"><label>Akun KREDIT</label><select name="credit_account">${opts}</select></div>
        <button type="submit" class="btn btn-primary">Posting Jurnal</button>
      </form>
    `);
  }

  async function submitManualJournal(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const amt = Number(fd.amount || 0);
    try {
      await ApiClient.call('finance', 'createJournal', {
        entry_date: fd.entry_date,
        description: fd.description,
        source_module: 'MANUAL_JOURNAL',
        lines: [
          { account_id: fd.debit_account, debit: amt, credit: 0 },
          { account_id: fd.credit_account, debit: 0, credit: amt }
        ]
      });
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Jurnal umum berhasil diposting.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function renderHr() {
    const employees = LocalDB.getTable('employees');
    const periods = LocalDB.getTable('payroll_periods').slice().reverse();
    const payrolls = LocalDB.getTable('payrolls');

    return `
      <div class="page-header">
        <div>
          <h1>Human Resources (HR) & Payroll</h1>
          <p class="subtitle">Data karyawan harian/borongan, dokumen sensitif terbatas, dan penggajian fleksibel</p>
        </div>
        ${AuthController.can('create') ? `
          <div class="btn-group">
            <button class="btn btn-secondary" onclick="ModulesFinanceHr.openPayrollModal()">+ Generate Payroll</button>
            <button class="btn btn-primary" onclick="ModulesFinanceHr.openEmployeeModal()">+ Karyawan Baru</button>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <h3>Daftar Karyawan</h3>
        <table class="data-table">
          <thead><tr><th>Kode</th><th>UID NFC</th><th>Nama Lengkap</th><th>Jabatan</th><th>Tipe</th><th>Tarif Harian</th><th>Status</th></tr></thead>
          <tbody>
            ${employees.map(e => `
              <tr>
                <td><code>${e.emp_code}</code></td>
                <td>${e.nfc_uid || '-'}</td>
                <td><strong>${e.full_name}</strong><br><small class="muted">NIK: ${e.nik || '-'}</small></td>
                <td>${e.position}</td>
                <td><span class="badge badge-info">${e.worker_type}</span></td>
                <td>${formatRupiah(e.daily_rate)}</td>
                <td><span class="badge badge-success">${e.status}</span></td>
              </tr>
            `).join('') || '<tr><td colspan="7" class="muted">Belum ada data karyawan.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>Periode Payroll (Harian & Borongan)</h3>
        <table class="data-table">
          <thead><tr><th>Periode</th><th>Rentang Tanggal</th><th>Total Penggajian</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${periods.map(p => `
              <tr>
                <td><strong>${p.period_name}</strong></td>
                <td>${p.start_date} s/d ${p.end_date}</td>
                <td>${formatRupiah(p.total_amount)}</td>
                <td><span class="badge ${p.status === 'PAID' ? 'badge-success' : 'badge-warn'}">${p.status}</span></td>
                <td>
                  ${p.status !== 'PAID' && AuthController.can('create')
                    ? `<button class="btn btn-sm btn-primary" onclick="ModulesFinanceHr.payPayroll('${p.id}')">Bayar & Jurnal</button>`
                    : '-'}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5" class="muted">Belum ada periode payroll.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  function openEmployeeModal() {
    openModal('Tambah Karyawan Baru', `
      <form onsubmit="ModulesFinanceHr.submitEmployee(event)">
        <div class="form-group"><label>Nama Lengkap *</label><input name="full_name" required></div>
        <div class="form-row">
          <div class="form-group"><label>UID Kartu NFC</label><input name="nfc_uid"></div>
          <div class="form-group"><label>NIK</label><input name="nik"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Jabatan</label><input name="position" value="Pekerja Lapangan"></div>
          <div class="form-group"><label>Jenis Tenaga Kerja</label>
            <select name="worker_type">
              <option value="HARIAN">Harian (Basis Absensi)</option>
              <option value="BORONGAN">Kontrak / Borongan</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Tarif Harian (Rp)</label><input type="number" name="daily_rate" value="150000"></div>
          <div class="form-group"><label>No. Telepon</label><input name="phone"></div>
        </div>
        <button type="submit" class="btn btn-primary">Simpan Karyawan</button>
      </form>
    `);
  }

  async function submitEmployee(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const emp = await ApiClient.call('hr', 'createEmployee', fd);
      await LocalDB.upsertRecord('employees', emp);
      closeModal();
      showToast('Karyawan berhasil ditambahkan: ' + emp.emp_code);
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openPayrollModal() {
    openModal('Generate Payroll Periode Fleksibel', `
      <form onsubmit="ModulesFinanceHr.submitPayroll(event)">
        <div class="form-group"><label>Nama Periode *</label><input name="period_name" placeholder="Misal: Minggu 1 Des 2026" required></div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal Mulai</label><input type="date" name="start_date" required></div>
          <div class="form-group"><label>Tanggal Selesai</label><input type="date" name="end_date" required></div>
        </div>
        <p class="muted" style="font-size:12px">Upah karyawan harian akan dihitung otomatis berdasarkan catatan absensi Berangkat (IN) pada rentang tanggal di atas.</p>
        <button type="submit" class="btn btn-primary">Hitung & Buat Draft Payroll</button>
      </form>
    `);
  }

  async function submitPayroll(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      await ApiClient.call('hr', 'generatePayroll', fd);
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Draft payroll berhasil dihitung dari data absensi.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  async function payPayroll(periodId) {
    if (!confirm('Finalisasi pembayaran payroll dan catat ke jurnal pengeluaran upah?')) return;
    try {
      await ApiClient.call('hr', 'payPayroll', { period_id: periodId, fund_account_id: 'acc_bank_utama' });
      await AuthController.triggerManualSync(true);
      showToast('Payroll dibayar & jurnal akuntansi diposting.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function renderAttendance() {
    const records = LocalDB.getTable('attendance_records').slice().reverse();
    const employees = LocalDB.getTable('employees');

    return `
      <div class="page-header">
        <div>
          <h1>Absensi Karyawan</h1>
          <p class="subtitle">Sinkronisasi data dari sistem absensi SSP & koreksi dengan jejak audit</p>
        </div>
        ${AuthController.can('create') ? `
          <button class="btn btn-primary" onclick="ModulesFinanceHr.syncAttendanceNow()">Sinkronkan dari Sheet Sumber</button>
        ` : ''}
      </div>

      <div class="card">
        <table class="data-table">
          <thead><tr><th>ID Sumber</th><th>Tanggal</th><th>Jam</th><th>Karyawan</th><th>Jenis</th><th>Catatan</th></tr></thead>
          <tbody>
            ${records.slice(0, 50).map(r => {
              const emp = employees.find(e => e.id === r.employee_id);
              return `<tr>
                <td><code>${r.source_tx_id}</code></td>
                <td>${r.att_date}</td>
                <td>${r.att_time}</td>
                <td>${emp ? emp.full_name : r.nfc_uid}</td>
                <td><span class="badge ${r.direction === 'IN' ? 'badge-success' : 'badge-secondary'}">${r.direction}</span></td>
                <td>${r.notes || '-'}</td>
              </tr>`;
            }).join('') || '<tr><td colspan="6" class="muted">Belum ada catatan absensi tersinkron.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  async function syncAttendanceNow() {
    try {
      const res = await ApiClient.call('attendance', 'syncAttendance', {});
      await AuthController.triggerManualSync(true);
      showToast(`Sinkronisasi selesai: ${res.sync_log.records_inserted} baris baru ditambahkan.`);
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  return {
    renderFinance, openTransferModal, submitTransfer, openJournalModal, submitManualJournal,
    renderHr, openEmployeeModal, submitEmployee, openPayrollModal, submitPayroll, payPayroll,
    renderAttendance, syncAttendanceNow
  };
})();
