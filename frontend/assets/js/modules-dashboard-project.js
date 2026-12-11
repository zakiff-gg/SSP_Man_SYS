/**
 * modules-dashboard-project.js — Executive Dashboard & Modul Proyek (RAB, Weighted Progress, Pengeluaran)
 */
window.ModulesDashboardProject = (function () {
  let _selectedProjectId = null;
  let _activeProjectTab = 'summary';

  function renderDashboard() {
    const projects = LocalDB.getTable('projects');
    const activeProjects = projects.filter(p => p.status === 'ACTIVE');
    const totalContract = activeProjects.reduce((s, p) => s + Number(p.contract_value || 0), 0);
    const avgProgress = activeProjects.length
      ? (activeProjects.reduce((s, p) => s + Number(p.progress_pct || 0), 0) / activeProjects.length).toFixed(1)
      : 0;

    const rabItems = LocalDB.getTable('project_rab_items');
    const totalRab = rabItems.reduce((s, r) => s + Number(r.total_price || 0), 0);
    const expenses = LocalDB.getTable('project_expenses');
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    const invoices = LocalDB.getTable('invoices');
    const totalInvoiced = invoices.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const totalPaidInv = invoices.reduce((s, i) => s + Number(i.paid_amount || 0), 0);

    const receivables = LocalDB.getTable('receivables');
    const totalReceivables = receivables.reduce((s, r) => s + Number(r.balance || 0), 0);

    const payables = LocalDB.getTable('payables');
    const totalPayables = payables.reduce((s, p) => s + Number(p.balance || 0), 0);

    const accounts = LocalDB.getTable('accounts');
    const kasKantor = (accounts.find(a => a.id === 'acc_kas_kantor') || {}).current_balance || 0;
    const bankUtama = (accounts.find(a => a.id === 'acc_bank_utama') || {}).current_balance || 0;
    const kasProyek = (accounts.find(a => a.id === 'acc_kas_proyek') || {}).current_balance || 0;

    const employees = LocalDB.getTable('employees').filter(e => e.status === 'ACTIVE');
    const today = new Date().toISOString().slice(0, 10);
    const todayAtt = LocalDB.getTable('attendance_records').filter(a => a.att_date === today && a.direction === 'IN');

    // Dokumen kedaluwarsa dalam 30 hari
    const docs = LocalDB.getTable('documents').filter(d => d.expiry_date);
    const overdueInvoices = invoices.filter(i => i.status !== 'PAID' && i.due_date && i.due_date < today);
    const recentJournals = LocalDB.getTable('journal_entries').slice(-6).reverse();

    return `
      <div class="page-header">
        <div>
          <h1>Executive Dashboard</h1>
          <p class="subtitle">Ringkasan operasional & keuangan real-time PT Sirla Sirli Puteri</p>
        </div>
        ${AuthController.isReadOnly() ? '<span class="badge badge-info">Mode Direktur (Read-Only)</span>' : ''}
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Proyek Aktif</div>
          <div class="kpi-value">${activeProjects.length} Proyek</div>
          <div class="kpi-sub">Rata-rata Progress: ${avgProgress}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Nilai Kontrak</div>
          <div class="kpi-value">${formatRupiah(totalContract)}</div>
          <div class="kpi-sub">Total RAB: ${formatRupiah(totalRab)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Realisasi Biaya Proyek</div>
          <div class="kpi-value">${formatRupiah(totalExpenses)}</div>
          <div class="kpi-sub">Sisa RAB: ${formatRupiah(Math.max(0, totalRab - totalExpenses))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Kas Kantor & Kas Proyek</div>
          <div class="kpi-value">${formatRupiah(Number(kasKantor) + Number(kasProyek))}</div>
          <div class="kpi-sub">Kantor: ${formatRupiah(kasKantor)} | Proyek: ${formatRupiah(kasProyek)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Saldo Rekening Bank</div>
          <div class="kpi-value">${formatRupiah(bankUtama)}</div>
          <div class="kpi-sub">Total Likuiditas: ${formatRupiah(Number(kasKantor) + Number(kasProyek) + Number(bankUtama))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Piutang & Invoice</div>
          <div class="kpi-value">${formatRupiah(totalReceivables)}</div>
          <div class="kpi-sub">Tertagih: ${formatRupiah(totalInvoiced)} | Lunas: ${formatRupiah(totalPaidInv)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Hutang Vendor</div>
          <div class="kpi-value">${formatRupiah(totalPayables)}</div>
          <div class="kpi-sub">Invoice Jatuh Tempo: ${overdueInvoices.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Karyawan Aktif</div>
          <div class="kpi-value">${employees.length} Orang</div>
          <div class="kpi-sub">Hadir Hari Ini: ${todayAtt.length} Catatan</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>Progress Proyek Aktif (Weighted)</h3>
          ${activeProjects.length === 0 ? '<p class="muted">Belum ada proyek aktif.</p>' : activeProjects.map(p => `
            <div class="progress-row">
              <div class="flex-between">
                <strong>${p.project_code} — ${p.name}</strong>
                <span>${p.progress_pct || 0}%</span>
              </div>
              <div class="progress-bar"><div class="progress-fill" style="width:${p.progress_pct || 0}%"></div></div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h3>Aktivitas Jurnal & Transaksi Terbaru</h3>
          <table class="data-table">
            <thead><tr><th>No Jurnal</th><th>Tanggal</th><th>Keterangan</th><th>Nominal</th></tr></thead>
            <tbody>
              ${recentJournals.length === 0 ? '<tr><td colspan="4" class="muted">Belum ada transaksi jurnal.</td></tr>' : recentJournals.map(j => `
                <tr>
                  <td><code>${j.journal_no}</code></td>
                  <td>${j.entry_date}</td>
                  <td>${j.description}</td>
                  <td>${formatRupiah(j.total_debit)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>Invoice Jatuh Tempo / Belum Lunas</h3>
          <table class="data-table">
            <thead><tr><th>No Invoice</th><th>Jatuh Tempo</th><th>Sisa Tagihan</th><th>Status</th></tr></thead>
            <tbody>
              ${invoices.filter(i => i.status !== 'PAID').slice(0, 5).map(i => `
                <tr>
                  <td>${i.invoice_no}</td>
                  <td>${i.due_date || '-'}</td>
                  <td>${formatRupiah(Number(i.total_amount) - Number(i.paid_amount))}</td>
                  <td><span class="badge badge-warn">${i.status}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="4" class="muted">Semua invoice lunas.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="card">
          <h3>Pengingat Dokumen & Masa Berlaku</h3>
          <table class="data-table">
            <thead><tr><th>Kode</th><th>Judul Dokumen</th><th>Kedaluwarsa</th></tr></thead>
            <tbody>
              ${docs.slice(0, 5).map(d => `
                <tr>
                  <td>${d.doc_code}</td>
                  <td>${d.title}</td>
                  <td><span class="badge badge-info">${d.expiry_date}</span></td>
                </tr>
              `).join('') || '<tr><td colspan="3" class="muted">Tidak ada dokumen dengan batas kedaluwarsa.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderProjects() {
    const projects = LocalDB.getTable('projects');
    const clients = LocalDB.getTable('project_clients');

    if (_selectedProjectId) {
      const proj = projects.find(p => p.id === _selectedProjectId);
      if (proj) return renderProjectDetail(proj);
    }

    return `
      <div class="page-header">
        <div>
          <h1>Manajemen Proyek</h1>
          <p class="subtitle">Daftar proyek, klien, RAB, weighted progress & biaya proyek</p>
        </div>
        ${AuthController.can('create') ? `
          <div class="btn-group">
            <button class="btn btn-secondary" onclick="ModulesDashboardProject.openNewClientModal()">+ Klien Baru</button>
            <button class="btn btn-primary" onclick="ModulesDashboardProject.openNewProjectModal()">+ Proyek Baru</button>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <table class="data-table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama Proyek</th>
              <th>Klien</th>
              <th>Nilai Kontrak</th>
              <th>Progress</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${projects.length === 0 ? '<tr><td colspan="7" class="muted">Belum ada data proyek.</td></tr>' : projects.map(p => {
              const client = clients.find(c => c.id === p.client_id);
              return `
                <tr>
                  <td><code>${p.project_code}</code></td>
                  <td><strong>${p.name}</strong><br><small class="muted">${p.location || ''}</small></td>
                  <td>${client ? client.name : '-'}</td>
                  <td>${formatRupiah(p.contract_value)}</td>
                  <td><strong>${p.progress_pct || 0}%</strong></td>
                  <td><span class="badge badge-success">${p.status}</span></td>
                  <td><button class="btn btn-sm btn-primary" onclick="ModulesDashboardProject.selectProject('${p.id}')">Detail</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function selectProject(id, tab = 'summary') {
    _selectedProjectId = id;
    _activeProjectTab = tab;
    Router.refreshCurrentView();
  }

  function renderProjectDetail(proj) {
    const rabItems = LocalDB.getTable('project_rab_items').filter(r => r.project_id === proj.id);
    const progressLogs = LocalDB.getTable('project_progress').filter(l => l.project_id === proj.id);
    const expenses = LocalDB.getTable('project_expenses').filter(e => e.project_id === proj.id);
    const totalRab = rabItems.reduce((s, r) => s + Number(r.total_price || 0), 0);
    const totalExp = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    return `
      <div class="page-header">
        <div>
          <button class="btn btn-sm btn-secondary" onclick="ModulesDashboardProject.selectProject(null)">&larr; Kembali ke Daftar</button>
          <h1 style="margin-top:8px">${proj.project_code} — ${proj.name}</h1>
          <p class="subtitle">Lokasi: ${proj.location || '-'} | Nilai Kontrak: ${formatRupiah(proj.contract_value)} | Progress: <strong>${proj.progress_pct || 0}%</strong></p>
        </div>
        ${AuthController.can('create') ? `
          <div class="btn-group">
            <button class="btn btn-secondary" onclick="ModulesDashboardProject.openAddRabModal('${proj.id}')">+ Item RAB</button>
            <button class="btn btn-secondary" onclick="ModulesDashboardProject.openProgressModal('${proj.id}')">+ Input Progress</button>
            <button class="btn btn-primary" onclick="ModulesDashboardProject.openExpenseModal('${proj.id}')">+ Pengeluaran Proyek</button>
          </div>
        ` : ''}
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Nilai Kontrak</div><div class="kpi-value">${formatRupiah(proj.contract_value)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Anggaran RAB</div><div class="kpi-value">${formatRupiah(totalRab)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Realisasi Biaya</div><div class="kpi-value">${formatRupiah(totalExp)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Sisa Anggaran RAB</div><div class="kpi-value">${formatRupiah(totalRab - totalExp)}</div></div>
      </div>

      <div class="card">
        <h3>Rencana Anggaran Biaya (RAB) & Bobot Pekerjaan</h3>
        <table class="data-table">
          <thead><tr><th>Kode</th><th>Uraian Pekerjaan</th><th>Vol & Satuan</th><th>Harga Satuan</th><th>Jumlah</th><th>Bobot (%)</th><th>Realisasi</th></tr></thead>
          <tbody>
            ${rabItems.map(r => `
              <tr>
                <td>${r.item_code}</td>
                <td>${r.description}</td>
                <td>${r.volume} ${r.unit}</td>
                <td>${formatRupiah(r.unit_price)}</td>
                <td>${formatRupiah(r.total_price)}</td>
                <td><strong>${r.weight_pct}%</strong></td>
                <td>${formatRupiah(r.actual_cost)}</td>
              </tr>
            `).join('') || '<tr><td colspan="7" class="muted">Belum ada item RAB.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>Riwayat Progress Pekerjaan</h3>
          <table class="data-table">
            <thead><tr><th>Tanggal</th><th>Item RAB</th><th>Progress</th><th>Kontribusi</th><th>Catatan</th></tr></thead>
            <tbody>
              ${progressLogs.slice().reverse().map(l => {
                const it = rabItems.find(r => r.id === l.rab_item_id);
                return `<tr>
                  <td>${l.report_date}</td>
                  <td>${it ? it.description : 'Umum'}</td>
                  <td>${l.progress_pct}%</td>
                  <td>+${l.weighted_contribution}%</td>
                  <td>${l.notes || '-'}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="5" class="muted">Belum ada laporan progress.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="card">
          <h3>Pengeluaran Proyek</h3>
          <table class="data-table">
            <thead><tr><th>Tanggal</th><th>Uraian</th><th>Sumber Dana</th><th>Nominal</th></tr></thead>
            <tbody>
              ${expenses.slice().reverse().map(e => `
                <tr>
                  <td>${e.expense_date}</td>
                  <td>${e.description}</td>
                  <td><code>${e.fund_account_id}</code></td>
                  <td>${formatRupiah(e.amount)}</td>
                </tr>
              `).join('') || '<tr><td colspan="4" class="muted">Belum ada pengeluaran proyek.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function openNewClientModal() {
    openModal('Tambah Klien Baru', `
      <form onsubmit="ModulesDashboardProject.submitClient(event)">
        <div class="form-group"><label>Nama Perusahaan / Klien *</label><input name="name" required></div>
        <div class="form-group"><label>PIC / Kontak</label><input name="pic_name"></div>
        <div class="form-group"><label>Telepon</label><input name="phone"></div>
        <div class="form-group"><label>Alamat</label><input name="address"></div>
        <button type="submit" class="btn btn-primary">Simpan Klien</button>
      </form>
    `);
  }

  async function submitClient(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const res = await ApiClient.call('project', 'createClient', fd);
      await LocalDB.upsertRecord('project_clients', res);
      closeModal();
      showToast('Klien berhasil ditambahkan.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openNewProjectModal() {
    const clients = LocalDB.getTable('project_clients');
    openModal('Buat Proyek Baru', `
      <form onsubmit="ModulesDashboardProject.submitProject(event)">
        <div class="form-group"><label>Nama Proyek *</label><input name="name" required></div>
        <div class="form-group"><label>Klien</label>
          <select name="client_id">
            <option value="">-- Pilih Klien --</option>
            ${clients.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Lokasi Proyek</label><input name="location"></div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal Mulai</label><input type="date" name="start_date"></div>
          <div class="form-group"><label>Tanggal Selesai</label><input type="date" name="end_date"></div>
        </div>
        <div class="form-group"><label>Nilai Kontrak (Rp)</label><input type="number" name="contract_value" value="0" required></div>
        <div class="form-group"><label>Deskripsi</label><textarea name="description"></textarea></div>
        <button type="submit" class="btn btn-primary">Simpan Proyek</button>
      </form>
    `);
  }

  async function submitProject(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const res = await ApiClient.call('project', 'createProject', fd);
      await LocalDB.upsertRecord('projects', res);
      closeModal();
      showToast('Proyek baru berhasil dibuat: ' + res.project_code);
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openAddRabModal(projectId) {
    openModal('Tambah Item Pekerjaan RAB', `
      <form onsubmit="ModulesDashboardProject.submitRab(event, '${projectId}')">
        <div class="form-group"><label>Uraian Pekerjaan *</label><input name="description" required></div>
        <div class="form-row">
          <div class="form-group"><label>Satuan</label><input name="unit" value="m2" required></div>
          <div class="form-group"><label>Volume</label><input type="number" step="0.01" name="volume" value="1" required></div>
          <div class="form-group"><label>Harga Satuan (Rp)</label><input type="number" name="unit_price" required></div>
        </div>
        <button type="submit" class="btn btn-primary">Simpan Item RAB</button>
      </form>
    `);
  }

  async function submitRab(e, projectId) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    fd.project_id = projectId;
    try {
      const res = await ApiClient.call('project', 'addRabItem', fd);
      for (const it of res.rab_items) {
        await LocalDB.upsertRecord('project_rab_items', it);
      }
      closeModal();
      showToast('Item RAB ditambahkan & bobot dihitung ulang.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openProgressModal(projectId) {
    const rabs = LocalDB.getTable('project_rab_items').filter(r => r.project_id === projectId);
    openModal('Input Progress Pekerjaan', `
      <form onsubmit="ModulesDashboardProject.submitProgress(event, '${projectId}')">
        <div class="form-group"><label>Item Pekerjaan RAB</label>
          <select name="rab_item_id">
            ${rabs.map(r => `<option value="${r.id}">${r.item_code} - ${r.description} (Bobot ${r.weight_pct}%)</option>`).join('')}
          </select>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal Laporan</label><input type="date" name="report_date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="form-group"><label>Progress Item (%)</label><input type="number" min="0" max="100" step="0.1" name="progress_pct" required></div>
        </div>
        <div class="form-group"><label>Uraian Pekerjaan</label><textarea name="notes"></textarea></div>
        <div class="form-group"><label>Kendala Lapangan</label><input name="issues"></div>
        <button type="submit" class="btn btn-primary">Simpan Progress</button>
      </form>
    `);
  }

  async function submitProgress(e, projectId) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    fd.project_id = projectId;
    try {
      const res = await ApiClient.call('project', 'recordProgress', fd);
      await LocalDB.upsertRecord('project_progress', res.progress_entry);
      await LocalDB.upsertRecord('projects', res.project);
      closeModal();
      showToast('Progress proyek diperbarui menjadi ' + res.project.progress_pct + '%');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  function openExpenseModal(projectId) {
    const rabs = LocalDB.getTable('project_rab_items').filter(r => r.project_id === projectId);
    const funds = LocalDB.getTable('accounts').filter(a => String(a.is_fund_source) === 'true' || a.is_fund_source === true);
    openModal('Catat Pengeluaran Proyek', `
      <form onsubmit="ModulesDashboardProject.submitExpense(event, '${projectId}')">
        <div class="form-group"><label>Deskripsi Pengeluaran *</label><input name="description" required></div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal</label><input type="date" name="expense_date" value="${new Date().toISOString().slice(0,10)}" required></div>
          <div class="form-group"><label>Nominal (Rp) *</label><input type="number" name="amount" required></div>
        </div>
        <div class="form-group"><label>Sumber Dana</label>
          <select name="fund_account_id">
            ${funds.map(f => `<option value="${f.id}">${f.code} - ${f.name} (${formatRupiah(f.current_balance)})</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Kaitkan ke Item RAB (Opsional)</label>
          <select name="rab_item_id">
            <option value="">-- Umum / Non-Item --</option>
            ${rabs.map(r => `<option value="${r.id}">${r.item_code} - ${r.description}</option>`).join('')}
          </select>
        </div>
        <button type="submit" class="btn btn-primary">Simpan & Posting Jurnal</button>
      </form>
    `);
  }

  async function submitExpense(e, projectId) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    fd.project_id = projectId;
    try {
      const res = await ApiClient.call('project', 'recordExpense', fd);
      await LocalDB.upsertRecord('project_expenses', res.expense);
      if (res.journal && res.journal.entry) {
        await LocalDB.upsertRecord('journal_entries', res.journal.entry);
      }
      await AuthController.triggerManualSync(true);
      closeModal();
      showToast('Pengeluaran proyek & jurnal akuntansi berhasil dicatat.');
      Router.refreshCurrentView();
    } catch (err) { showToast(err.message, true); }
  }

  return {
    renderDashboard, renderProjects, selectProject,
    openNewClientModal, submitClient,
    openNewProjectModal, submitProject,
    openAddRabModal, submitRab,
    openProgressModal, submitProgress,
    openExpenseModal, submitExpense
  };
})();
