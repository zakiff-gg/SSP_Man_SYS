/**
 * db-local.js — Mesin Penyimpanan Lokal IndexedDB (Sync-on-Login)
 * Seluruh tabel hasil sinkronisasi disimpan di IndexedDB agar navigasi & filter berjalan instan (0 ms).
 */
window.LocalDB = (function () {
  const DB_NAME = 'SSP_Management_LocalDB';
  const DB_VERSION = 1;
  const TABLES = [
    'meta', 'users', 'roles', 'company_settings', 'audit_logs', 'backup_logs',
    'projects', 'project_clients', 'project_contracts', 'project_rab_items', 'project_progress', 'project_expenses',
    'accounts', 'journal_entries', 'journal_lines', 'fund_transfers', 'receivables', 'payables',
    'employees', 'employee_documents', 'payroll_periods', 'payrolls',
    'attendance_records', 'attendance_corrections', 'attendance_sync_logs',
    'invoices', 'invoice_items', 'invoice_payments',
    'vendors', 'purchase_orders', 'purchase_order_items', 'inventory_items', 'inventory_movements',
    'documents', 'letters'
  ];

  let _dbPromise = null;
  let _memCache = {}; // Mirror in-memory untuk akses sinkron super cepat

  function open() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        TABLES.forEach(t => {
          if (!db.objectStoreNames.contains(t)) {
            db.createObjectStore(t, { keyPath: 'id' });
          }
        });
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error);
    });
    return _dbPromise;
  }

  async function hydrateFromSyncPayload(syncData) {
    const db = await open();
    const tableNames = Object.keys(syncData.tables || {});
    _memCache = {};

    return new Promise((resolve, reject) => {
      const storesToOpen = ['meta', ...tableNames.filter(t => TABLES.includes(t))];
      const tx = db.transaction(storesToOpen, 'readwrite');

      // Simpan metadata profil & waktu sinkronisasi
      const metaStore = tx.objectStore('meta');
      metaStore.clear();
      metaStore.put({ id: 'profile', value: syncData.profile });
      metaStore.put({ id: 'synced_at', value: syncData.synced_at });
      metaStore.put({ id: 'env', value: syncData.env });
      _memCache.meta = {
        profile: syncData.profile,
        synced_at: syncData.synced_at,
        env: syncData.env
      };

      tableNames.forEach(tName => {
        if (!TABLES.includes(tName)) return;
        const store = tx.objectStore(tName);
        store.clear();
        const rows = syncData.tables[tName] || [];
        rows.forEach(r => store.put(r));
        _memCache[tName] = rows;
      });

      tx.oncomplete = () => resolve(true);
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async function loadMemoryCacheFromDisk() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(TABLES, 'readonly');
      _memCache = { meta: {} };

      TABLES.forEach(tName => {
        const req = tx.objectStore(tName).getAll();
        req.onsuccess = () => {
          if (tName === 'meta') {
            (req.result || []).forEach(item => {
              _memCache.meta[item.id] = item.value;
            });
          } else {
            _memCache[tName] = req.result || [];
          }
        };
      });

      tx.oncomplete = () => resolve(_memCache);
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  function getTable(tableName) {
    return _memCache[tableName] || [];
  }

  function getMeta(key) {
    return _memCache.meta ? _memCache.meta[key] : null;
  }

  async function upsertRecord(tableName, record) {
    if (!record || !record.id) return;
    const list = _memCache[tableName] || [];
    const idx = list.findIndex(r => r.id === record.id);
    if (idx >= 0) list[idx] = record;
    else list.push(record);
    _memCache[tableName] = list;

    const db = await open();
    const tx = db.transaction([tableName], 'readwrite');
    tx.objectStore(tableName).put(record);
  }

  async function clearAll() {
    _memCache = {};
    const db = await open();
    const tx = db.transaction(TABLES, 'readwrite');
    TABLES.forEach(t => tx.objectStore(t).clear());
  }

  return {
    open,
    hydrateFromSyncPayload,
    loadMemoryCacheFromDisk,
    getTable,
    getMeta,
    upsertRecord,
    clearAll
  };
})();
