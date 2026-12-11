/**
 * 09_HrAttendanceService.gs — Manajemen Karyawan, Sinkronisasi Absensi & Payroll Harian/Borongan
 */
const HrAttendanceService = (function () {
  function createEmployee(authCtx, payload, reqId) {
    if (!payload.full_name) throw new Error('VALIDATION_ERROR: Nama lengkap karyawan wajib diisi.');
    const empCode = payload.emp_code || IdGenerator.nextBusinessNumber('EMPLOYEE', 'EMP');
    const emp = DB.insert('SSP_HR_DB', 'employees', {
      emp_code: empCode,
      nfc_uid: payload.nfc_uid || '',
      full_name: payload.full_name,
      nik: payload.nik || '',
      address: payload.address || '',
      phone: payload.phone || '',
      position: payload.position || 'Staf Lapangan',
      worker_type: payload.worker_type || 'HARIAN',
      daily_rate: Number(payload.daily_rate || 0),
      project_id: payload.project_id || '',
      emergency_contact: payload.emergency_contact || '',
      join_date: payload.join_date || new Date().toISOString().slice(0, 10),
      exit_date: '',
      status: 'ACTIVE'
    });
    AuditService.log(authCtx.user.email, 'HR', 'CREATE_EMPLOYEE', emp.id, null, emp, '', reqId);
    return emp;
  }

  /**
   * Sinkronisasi data absensi dari Spreadsheet sumber eksternal tanpa duplikasi source_tx_id
   */
  function syncAttendanceFromSource(authCtx, payload, reqId) {
    const existingRecords = DB.getAll('SSP_ATTENDANCE_DB', 'attendance_records');
    const existingTxSet = new Set(existingRecords.map(r => String(r.source_tx_id)));
    const employees = DB.getAll('SSP_HR_DB', 'employees');

    let rawRows = [];
    // Bisa menerima payload manual batch (dari import/API) atau membaca dari ATTENDANCE_SOURCE_SHEET_ID
    if (payload && Array.isArray(payload.records)) {
      rawRows = payload.records;
    } else if (ENV_CONFIG.ATTENDANCE_SOURCE_SHEET_ID) {
      const srcSs = SpreadsheetApp.openById(ENV_CONFIG.ATTENDANCE_SOURCE_SHEET_ID);
      const srcSheet = srcSs.getSheets()[0];
      const lastRow = srcSheet.getLastRow();
      if (lastRow >= 2) {
        const vals = srcSheet.getRange(2, 1, lastRow - 1, 7).getValues();
        rawRows = vals.map(v => ({
          source_tx_id: String(v[0]),
          nfc_uid: String(v[1]),
          att_date: v[2] instanceof Date ? v[2].toISOString().slice(0, 10) : String(v[2]),
          att_time: String(v[3]),
          direction: String(v[4] || 'IN'),
          project_id: String(v[5] || ''),
          notes: String(v[6] || '')
        }));
      }
    }

    const toInsert = [];
    const now = new Date().toISOString();
    rawRows.forEach(r => {
      if (!r.source_tx_id || existingTxSet.has(String(r.source_tx_id))) return;
      const emp = employees.find(e => e.nfc_uid && String(e.nfc_uid) === String(r.nfc_uid));
      toInsert.push({
        source_tx_id: String(r.source_tx_id),
        nfc_uid: r.nfc_uid || '',
        employee_id: r.employee_id || (emp ? emp.id : ''),
        att_date: r.att_date,
        att_time: r.att_time,
        direction: r.direction || 'IN',
        project_id: r.project_id || (emp ? emp.project_id : ''),
        notes: r.notes || '',
        synced_at: now
      });
      existingTxSet.add(String(r.source_tx_id));
    });

    const inserted = DB.batchInsert('SSP_ATTENDANCE_DB', 'attendance_records', toInsert);
    const syncLog = DB.insert('SSP_ATTENDANCE_DB', 'attendance_sync_logs', {
      synced_at: now,
      records_fetched: rawRows.length,
      records_inserted: inserted.length,
      status: 'SUCCESS',
      error_message: ''
    });

    AuditService.log(authCtx.user.email, 'ATTENDANCE', 'SYNC_ATTENDANCE', syncLog.id, null, syncLog, '', reqId);
    return { sync_log: syncLog, inserted_records: inserted };
  }

  function correctAttendance(authCtx, payload, reqId) {
    if (!payload.record_id || !payload.reason) {
      throw new Error('VALIDATION_ERROR: ID absensi dan alasan koreksi wajib diisi.');
    }
    const existing = DB.getById('SSP_ATTENDANCE_DB', 'attendance_records', payload.record_id);
    if (!existing) throw new Error('NOT_FOUND: Data absensi tidak ditemukan.');

    const updated = DB.update('SSP_ATTENDANCE_DB', 'attendance_records', existing.id, {
      att_time: payload.att_time !== undefined ? payload.att_time : existing.att_time,
      direction: payload.direction !== undefined ? payload.direction : existing.direction,
      notes: payload.notes !== undefined ? payload.notes : existing.notes
    });

    const correction = DB.insert('SSP_ATTENDANCE_DB', 'attendance_corrections', {
      record_id: existing.id,
      employee_id: existing.employee_id,
      att_date: existing.att_date,
      before_json: JSON.stringify(existing),
      after_json: JSON.stringify(updated),
      reason: payload.reason,
      corrected_by: authCtx.user.email,
      corrected_at: new Date().toISOString()
    });

    AuditService.log(authCtx.user.email, 'ATTENDANCE', 'CORRECT_ATTENDANCE', existing.id, existing, updated, payload.reason, reqId);
    return { record: updated, correction };
  }

  function generatePayrollPeriod(authCtx, payload, reqId) {
    if (!payload.period_name || !payload.start_date || !payload.end_date) {
      throw new Error('VALIDATION_ERROR: Nama periode, tanggal mulai, dan tanggal selesai wajib diisi.');
    }

    const period = DB.insert('SSP_HR_DB', 'payroll_periods', {
      period_name: payload.period_name,
      start_date: payload.start_date,
      end_date: payload.end_date,
      status: 'DRAFT',
      total_amount: 0,
      journal_id: '',
      created_by: authCtx.user.email
    });

    const employees = DB.getAll('SSP_HR_DB', 'employees').filter(e => e.status === 'ACTIVE');
    const attRecords = DB.getAll('SSP_ATTENDANCE_DB', 'attendance_records');
    const pieceworkMap = payload.piecework_amounts || {};

    let totalPeriodAmount = 0;
    const payrollRows = employees.map(emp => {
      let workDays = 0;
      let basePay = 0;
      let pieceworkPay = 0;

      if (emp.worker_type === 'HARIAN') {
        // Hitung hari unik dengan catatan Berangkat (IN) pada rentang tanggal periode
        const empAtt = attRecords.filter(a =>
          a.employee_id === emp.id &&
          a.direction === 'IN' &&
          a.att_date >= payload.start_date &&
          a.att_date <= payload.end_date
        );
        const uniqueDates = new Set(empAtt.map(a => a.att_date));
        workDays = uniqueDates.size;
        basePay = workDays * Number(emp.daily_rate || 0);
      } else {
        pieceworkPay = Number(pieceworkMap[emp.id] || 0);
      }

      const netPay = basePay + pieceworkPay;
      totalPeriodAmount += netPay;

      return {
        period_id: period.id,
        employee_id: emp.id,
        worker_type: emp.worker_type,
        work_days: workDays,
        daily_rate: Number(emp.daily_rate || 0),
        piecework_amount: pieceworkPay,
        allowances: 0,
        deductions: 0,
        net_pay: netPay,
        correction_reason: '',
        status: 'DRAFT',
        payment_proof_id: ''
      };
    });

    const savedPayrolls = DB.batchInsert('SSP_HR_DB', 'payrolls', payrollRows);
    const updatedPeriod = DB.update('SSP_HR_DB', 'payroll_periods', period.id, {
      total_amount: totalPeriodAmount
    });

    AuditService.log(authCtx.user.email, 'HR', 'GENERATE_PAYROLL', period.id, null, updatedPeriod, '', reqId);
    return { period: updatedPeriod, payrolls: savedPayrolls };
  }

  function finalizeAndPayPayroll(authCtx, payload, reqId) {
    const period = DB.getById('SSP_HR_DB', 'payroll_periods', payload.period_id);
    if (!period) throw new Error('NOT_FOUND: Periode payroll tidak ditemukan.');
    const amount = Number(period.total_amount || 0);
    const fundAccountId = payload.fund_account_id || 'acc_bank_utama';

    let journal = null;
    if (amount > 0) {
      journal = FinanceService.createJournal(authCtx, {
        entry_date: new Date().toISOString().slice(0, 10),
        description: `Pembayaran Payroll: ${period.period_name}`,
        source_module: 'PAYROLL',
        source_id: period.id,
        idempotency_key: `pay_${period.id}`,
        lines: [
          { account_id: 'acc_beban_upah', debit: amount, credit: 0, memo: period.period_name },
          { account_id: fundAccountId, debit: 0, credit: amount, memo: 'Pembayaran gaji/upah' }
        ]
      }, reqId);
    }

    const updatedPeriod = DB.update('SSP_HR_DB', 'payroll_periods', period.id, {
      status: 'PAID',
      journal_id: journal ? journal.entry.id : ''
    });

    AuditService.log(authCtx.user.email, 'HR', 'PAY_PAYROLL', period.id, period, updatedPeriod, '', reqId);
    return { period: updatedPeriod, journal };
  }

  return { createEmployee, syncAttendanceFromSource, correctAttendance, generatePayrollPeriod, finalizeAndPayPayroll };
})();
