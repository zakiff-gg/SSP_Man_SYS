/**
 * router.js — Navigasi SPA Instan (0 ms dari IndexedDB), Pencarian Global, Modal & Toast
 */
window.Router = (function () {
  let _currentRoute = 'dashboard';

  const MENU_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', perm: 'view' },
    { id: 'projects', label: 'Proyek', perm: 'view' },
    { id: 'finance', label: 'Keuangan', perm: 'view' },
    { id: 'hr', label: 'Karyawan & Payroll', perm: 'view' },
    { id: 'attendance', label: 'Absensi', perm: 'view' },
    { id: 'invoices', label: 'Invoice', perm: 'view' },
    { id: 'purchasing', label: 'Purchasing & Stok', perm: 'view' },
    { id: 'vendors', label: 'Vendor', perm: 'view' },
    { id: 'documents', label: 'Dokumen & Surat', perm: 'view' },
    { id: 'reports', label: 'Laporan', perm: 'view' },
    { id: 'settings', label: 'Pengaturan', perm: 'manage_settings' }
  ];

  function buildSidebar(profile) {
    const nav = document.getElementById('sidebar-nav');
    const perms = profile.permissions || [];
    const isSuper = perms.includes('*');

    nav.innerHTML = MENU_ITEMS.filter(item => {
      if (item.id === 'settings') {
        return isSuper || perms.includes('manage_settings') || perms.includes('manage_users');
      }
      return isSuper || perms.includes(item.perm);
    }).map(item => `
      <button class="nav-item" data-route="${item.id}" onclick="Router.navigate('${item.id}')">
        <span>${item.label}</span>
      </button>
    `).join('');
  }

  function navigate(routeId) {
    _currentRoute = routeId;
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.route === routeId);
    });

    const container = document.getElementById('main-view');
    switch (routeId) {
      case 'dashboard': container.innerHTML = ModulesDashboardProject.renderDashboard(); break;
      case 'projects': container.innerHTML = ModulesDashboardProject.renderProjects(); break;
      case 'finance': container.innerHTML = ModulesFinanceHr.renderFinance(); break;
      case 'hr': container.innerHTML = ModulesFinanceHr.renderHr(); break;
      case 'attendance': container.innerHTML = ModulesFinanceHr.renderAttendance(); break;
      case 'invoices': container.innerHTML = ModulesOpsDocs.renderInvoices(); break;
      case 'purchasing': container.innerHTML = ModulesOpsDocs.renderPurchasing(); break;
      case 'vendors': container.innerHTML = ModulesOpsDocs.renderVendors(); break;
      case 'documents': container.innerHTML = ModulesOpsDocs.renderDocuments(); break;
      case 'reports': container.innerHTML = ModulesOpsDocs.renderReports(); break;
      case 'settings': container.innerHTML = ModulesOpsDocs.renderSettings(); break;
      default: container.innerHTML = ModulesDashboardProject.renderDashboard();
    }
  }

  function refreshCurrentView() {
    navigate(_currentRoute);
  }

  function handleGlobalSearch(query) {
    const q = query.trim().toLowerCase();
    const box = document.getElementById('global-search-results');
    if (!q) {
      box.classList.add('hidden');
      return;
    }

    const projects = LocalDB.getTable('projects').filter(p =>
      (p.name + p.project_code).toLowerCase().includes(q)
    ).slice(0, 4);
    const invoices = LocalDB.getTable('invoices').filter(i =>
      (i.invoice_no + i.term_label).toLowerCase().includes(q)
    ).slice(0, 4);
    const employees = LocalDB.getTable('employees').filter(e =>
      (e.full_name + e.emp_code).toLowerCase().includes(q)
    ).slice(0, 4);

    let html = '';
    projects.forEach(p => {
      html += `<div class="search-hit" onclick="Router.navigate('projects');document.getElementById('global-search-results').classList.add('hidden')">
        <strong>[Proyek]</strong> ${p.project_code} — ${p.name}
      </div>`;
    });
    invoices.forEach(i => {
      html += `<div class="search-hit" onclick="Router.navigate('invoices');document.getElementById('global-search-results').classList.add('hidden')">
        <strong>[Invoice]</strong> ${i.invoice_no} (${formatRupiah(i.total_amount)})
      </div>`;
    });
    employees.forEach(e => {
      html += `<div class="search-hit" onclick="Router.navigate('hr');document.getElementById('global-search-results').classList.add('hidden')">
        <strong>[Karyawan]</strong> ${e.emp_code} — ${e.full_name}
      </div>`;
    });

    box.innerHTML = html || '<div class="search-hit muted">Tidak ada hasil ditemukan di cache lokal.</div>';
    box.classList.remove('hidden');
  }

  return { buildSidebar, navigate, refreshCurrentView, handleGlobalSearch };
})();

// Utility Global Helpers
window.formatRupiah = function (num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
};

window.showToast = function (message, isError = false) {
  const el = document.getElementById('toast-box');
  el.textContent = message;
  el.className = 'toast ' + (isError ? 'toast-error' : 'toast-success');
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
};

window.openModal = function (title, bodyHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('app-modal').classList.remove('hidden');
};

window.closeModal = function () {
  document.getElementById('app-modal').classList.add('hidden');
};
