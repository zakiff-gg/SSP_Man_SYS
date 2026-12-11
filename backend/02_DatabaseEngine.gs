/**
 * 02_DatabaseEngine.gs — Repository Pattern & Batch Operations untuk Google Sheets
 */
const DB = (function () {
  const _ssCache = {};

  function _getSpreadsheet(dbName) {
    if (_ssCache[dbName]) return _ssCache[dbName];
    const id = ENV_CONFIG.DB_IDS[dbName];
    if (!id) throw new Error(`Spreadsheet ID untuk ${dbName} belum dikonfigurasi di Script Properties.`);
    const ss = SpreadsheetApp.openById(id);
    _ssCache[dbName] = ss;
    return ss;
  }

  function _getSheet(dbName, tableName) {
    const ss = _getSpreadsheet(dbName);
    let sheet = ss.getSheetByName(tableName);
    const expectedHeaders = SCHEMA_DEF[dbName] && SCHEMA_DEF[dbName][tableName];
    if (!expectedHeaders) throw new Error(`Tabel ${dbName}.${tableName} tidak terdaftar di SCHEMA_DEF.`);
    if (!sheet) {
      sheet = ss.insertSheet(tableName);
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
      sheet.setFrozenRows(1);
    }
    return { sheet, headers: expectedHeaders };
  }

  function getAll(dbName, tableName, includeDeleted = false) {
    const { sheet, headers } = _getSheet(dbName, tableName);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];

    const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    const deletedIdx = headers.indexOf('deleted_at');

    const rows = [];
    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      if (!row[0]) continue;
      if (!includeDeleted && deletedIdx !== -1 && row[deletedIdx]) continue;

      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        let val = row[c];
        if (val instanceof Date) val = val.toISOString();
        obj[headers[c]] = val;
      }
      rows.push(obj);
    }
    return rows;
  }

  function getById(dbName, tableName, id) {
    const all = getAll(dbName, tableName, true);
    return all.find(r => String(r.id) === String(id)) || null;
  }

  function insert(dbName, tableName, dataObj) {
    const { sheet, headers } = _getSheet(dbName, tableName);
    const now = new Date().toISOString();
    const record = Object.assign({}, dataObj);
    if (!record.id) record.id = Utilities.getUuid();
    if (headers.includes('created_at') && !record.created_at) record.created_at = now;
    if (headers.includes('updated_at') && !record.updated_at) record.updated_at = now;

    const row = headers.map(h => (record[h] !== undefined && record[h] !== null ? record[h] : ''));
    sheet.appendRow(row);
    return record;
  }

  function batchInsert(dbName, tableName, dataArray) {
    if (!dataArray || dataArray.length === 0) return [];
    const { sheet, headers } = _getSheet(dbName, tableName);
    const now = new Date().toISOString();
    const inserted = [];
    const rows = dataArray.map(item => {
      const record = Object.assign({}, item);
      if (!record.id) record.id = Utilities.getUuid();
      if (headers.includes('created_at') && !record.created_at) record.created_at = now;
      if (headers.includes('updated_at') && !record.updated_at) record.updated_at = now;
      inserted.push(record);
      return headers.map(h => (record[h] !== undefined && record[h] !== null ? record[h] : ''));
    });
    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rows.length, headers.length).setValues(rows);
    return inserted;
  }

  function update(dbName, tableName, id, patchObj) {
    const { sheet, headers } = _getSheet(dbName, tableName);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) throw new Error(`Record ${id} tidak ditemukan di ${tableName}`);

    const idCol = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    let targetRow = -1;
    for (let i = 0; i < idCol.length; i++) {
      if (String(idCol[i][0]) === String(id)) {
        targetRow = i + 2;
        break;
      }
    }
    if (targetRow === -1) throw new Error(`Record ${id} tidak ditemukan di ${tableName}`);

    const currentValues = sheet.getRange(targetRow, 1, 1, headers.length).getValues()[0];
    const updatedRecord = {};
    headers.forEach((h, idx) => {
      let val = currentValues[idx];
      if (val instanceof Date) val = val.toISOString();
      updatedRecord[h] = val;
    });

    Object.assign(updatedRecord, patchObj);
    if (headers.includes('updated_at')) updatedRecord.updated_at = new Date().toISOString();

    const newRow = headers.map(h => (updatedRecord[h] !== undefined && updatedRecord[h] !== null ? updatedRecord[h] : ''));
    sheet.getRange(targetRow, 1, 1, headers.length).setValues([newRow]);
    return updatedRecord;
  }

  function softDelete(dbName, tableName, id, actorEmail) {
    const patch = {
      deleted_at: new Date().toISOString(),
      deleted_by: actorEmail
    };
    const { headers } = _getSheet(dbName, tableName);
    if (headers.includes('status')) patch.status = 'ARCHIVED';
    return update(dbName, tableName, id, patch);
  }

  function initializeAllSchemas(superAdminEmail, superAdminName) {
    Object.keys(SCHEMA_DEF).forEach(dbName => {
      Object.keys(SCHEMA_DEF[dbName]).forEach(tableName => {
        _getSheet(dbName, tableName);
      });
    });

    if (getAll('SSP_SYS_DB', 'roles').length === 0) {
      batchInsert('SSP_SYS_DB', 'roles', [
        { id: 'role_super', code: 'SUPER_ADMIN', name: 'Super Administrator', description: 'Akses penuh seluruh sistem & pengaturan', is_readonly: false },
        { id: 'role_admin', code: 'ADMIN', name: 'Admin Kantor', description: 'Operasional harian proyek, keuangan, HR, invoice, purchasing', is_readonly: false },
        { id: 'role_director', code: 'DIRECTOR', name: 'Direktur / Manajemen', description: 'Monitoring dashboard dan laporan (Read-Only)', is_readonly: true }
      ]);

      batchInsert('SSP_SYS_DB', 'role_permissions', [
        { id: 'rp_1', role_code: 'SUPER_ADMIN', permission_code: '*' },
        { id: 'rp_2', role_code: 'ADMIN', permission_code: 'view' },
        { id: 'rp_3', role_code: 'ADMIN', permission_code: 'create' },
        { id: 'rp_4', role_code: 'ADMIN', permission_code: 'update' },
        { id: 'rp_5', role_code: 'ADMIN', permission_code: 'archive' },
        { id: 'rp_6', role_code: 'ADMIN', permission_code: 'export' },
        { id: 'rp_7', role_code: 'ADMIN', permission_code: 'view_sensitive_hr' },
        { id: 'rp_8', role_code: 'DIRECTOR', permission_code: 'view' },
        { id: 'rp_9', role_code: 'DIRECTOR', permission_code: 'export' }
      ]);
    }

    if (getAll('SSP_SYS_DB', 'company_settings').length === 0) {
      batchInsert('SSP_SYS_DB', 'company_settings', [
        { id: 'cfg_1', key: 'company_name', value: 'PT Sirla Sirli Puteri (SSP)', updated_by: 'SYSTEM_INIT' },
        { id: 'cfg_2', key: 'default_tax_pct', value: '11', updated_by: 'SYSTEM_INIT' },
        { id: 'cfg_3', key: 'backup_retention_days', value: '30', updated_by: 'SYSTEM_INIT' }
      ]);
    }

    if (getAll('SSP_FINANCE_DB', 'accounts').length === 0) {
      batchInsert('SSP_FINANCE_DB', 'accounts', [
        { id: 'acc_kas_kantor', code: '1101', name: 'Kas Kantor', type: 'ASSET', normal_balance: 'DEBIT', is_fund_source: true, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_bank_utama', code: '1102', name: 'Rekening Bank Perusahaan', type: 'ASSET', normal_balance: 'DEBIT', is_fund_source: true, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_kas_proyek', code: '1103', name: 'Kas Proyek', type: 'ASSET', normal_balance: 'DEBIT', is_fund_source: true, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_piutang', code: '1201', name: 'Piutang Usaha', type: 'ASSET', normal_balance: 'DEBIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_persediaan', code: '1301', name: 'Persediaan Material', type: 'ASSET', normal_balance: 'DEBIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_hutang_usaha', code: '2101', name: 'Hutang Usaha / Vendor', type: 'LIABILITY', normal_balance: 'CREDIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_hutang_gaji', code: '2102', name: 'Kewajiban Payroll / Upah', type: 'LIABILITY', normal_balance: 'CREDIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_modal', code: '3101', name: 'Modal Disetor', type: 'EQUITY', normal_balance: 'CREDIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_pendapatan_proyek', code: '4101', name: 'Pendapatan Kontrak Proyek', type: 'REVENUE', normal_balance: 'CREDIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_beban_proyek', code: '5101', name: 'Beban Langsung Proyek', type: 'EXPENSE', normal_balance: 'DEBIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_beban_upah', code: '5102', name: 'Beban Upah & Payroll', type: 'EXPENSE', normal_balance: 'DEBIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' },
        { id: 'acc_beban_ops', code: '5201', name: 'Beban Operasional Kantor', type: 'EXPENSE', normal_balance: 'DEBIT', is_fund_source: false, current_balance: 0, status: 'ACTIVE' }
      ]);
    }

    if (superAdminEmail) {
      const existing = getAll('SSP_SYS_DB', 'users', true).find(u => u.email.toLowerCase() === superAdminEmail.toLowerCase());
      if (!existing) {
        insert('SSP_SYS_DB', 'users', {
          email: superAdminEmail.toLowerCase(),
          full_name: superAdminName || 'Super Admin SSP',
          role_code: 'SUPER_ADMIN',
          status: 'ACTIVE',
          created_by: 'SYSTEM_INIT'
        });
      }
    }
    return { status: 'INITIALIZED', env: ENV_CONFIG.ENV };
  }

  return { getAll, getById, insert, batchInsert, update, softDelete, initializeAllSchemas };
})();
