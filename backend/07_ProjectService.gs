/**
 * 07_ProjectService.gs — Manajemen Proyek, Klien, Kontrak, RAB, Weighted Progress & Pengeluaran
 */
const ProjectService = (function () {
  function createClient(authCtx, payload, reqId) {
    if (!payload.name) throw new Error('VALIDATION_ERROR: Nama klien wajib diisi.');
    const client = DB.insert('SSP_PROJECT_DB', 'project_clients', {
      name: payload.name,
      address: payload.address || '',
      pic_name: payload.pic_name || '',
      phone: payload.phone || '',
      email: payload.email || '',
      npwp: payload.npwp || '',
      status: 'ACTIVE'
    });
    AuditService.log(authCtx.user.email, 'PROJECT', 'CREATE_CLIENT', client.id, null, client, '', reqId);
    return client;
  }

  function createProject(authCtx, payload, reqId) {
    if (!payload.name) throw new Error('VALIDATION_ERROR: Nama proyek wajib diisi.');
    const projectCode = payload.project_code || IdGenerator.nextBusinessNumber('PROJECT', 'PRJ');
    const project = DB.insert('SSP_PROJECT_DB', 'projects', {
      project_code: projectCode,
      name: payload.name,
      client_id: payload.client_id || '',
      location: payload.location || '',
      start_date: payload.start_date || '',
      end_date: payload.end_date || '',
      contract_value: Number(payload.contract_value || 0),
      status: payload.status || 'ACTIVE',
      pic_employee_id: payload.pic_employee_id || '',
      description: payload.description || '',
      progress_pct: 0,
      created_by: authCtx.user.email
    });
    AuditService.log(authCtx.user.email, 'PROJECT', 'CREATE_PROJECT', project.id, null, project, '', reqId);
    return project;
  }

  function updateProject(authCtx, payload, reqId) {
    const existing = DB.getById('SSP_PROJECT_DB', 'projects', payload.id);
    if (!existing) throw new Error('NOT_FOUND: Proyek tidak ditemukan.');
    const patch = {
      name: payload.name !== undefined ? payload.name : existing.name,
      client_id: payload.client_id !== undefined ? payload.client_id : existing.client_id,
      location: payload.location !== undefined ? payload.location : existing.location,
      start_date: payload.start_date !== undefined ? payload.start_date : existing.start_date,
      end_date: payload.end_date !== undefined ? payload.end_date : existing.end_date,
      contract_value: payload.contract_value !== undefined ? Number(payload.contract_value) : existing.contract_value,
      status: payload.status !== undefined ? payload.status : existing.status,
      description: payload.description !== undefined ? payload.description : existing.description,
      updated_by: authCtx.user.email
    };
    const updated = DB.update('SSP_PROJECT_DB', 'projects', payload.id, patch);
    AuditService.log(authCtx.user.email, 'PROJECT', 'UPDATE_PROJECT', updated.id, existing, updated, '', reqId);
    return updated;
  }

  function addRabItem(authCtx, payload, reqId) {
    if (!payload.project_id || !payload.description) {
      throw new Error('VALIDATION_ERROR: project_id dan uraian item RAB wajib diisi.');
    }
    const vol = Number(payload.volume || 0);
    const price = Number(payload.unit_price || 0);
    const total = vol * price;

    const item = DB.insert('SSP_PROJECT_DB', 'project_rab_items', {
      project_id: payload.project_id,
      revision_no: Number(payload.revision_no || 1),
      item_code: payload.item_code || 'ITEM-' + Math.floor(100 + Math.random() * 900),
      description: payload.description,
      unit: payload.unit || 'ls',
      volume: vol,
      unit_price: price,
      total_price: total,
      weight_pct: Number(payload.weight_pct || 0),
      actual_cost: 0
    });

    // Hitung ulang bobot otomatis jika total RAB > 0
    const allItems = DB.getAll('SSP_PROJECT_DB', 'project_rab_items')
      .filter(i => i.project_id === payload.project_id);
    const grandTotal = allItems.reduce((acc, cur) => acc + Number(cur.total_price || 0), 0);
    const updatedItems = allItems.map(it => {
      const w = grandTotal > 0 ? Number(((Number(it.total_price || 0) / grandTotal) * 100).toFixed(2)) : 0;
      return DB.update('SSP_PROJECT_DB', 'project_rab_items', it.id, { weight_pct: w });
    });

    AuditService.log(authCtx.user.email, 'PROJECT', 'ADD_RAB_ITEM', item.id, null, item, '', reqId);
    return { item, rab_items: updatedItems };
  }

  /**
   * Weighted Progress Calculation:
   * Progress proyek = SUM(item_progress_pct * item_weight_pct / 100)
   */
  function recordProgress(authCtx, payload, reqId) {
    const project = DB.getById('SSP_PROJECT_DB', 'projects', payload.project_id);
    if (!project) throw new Error('NOT_FOUND: Proyek tidak ditemukan.');

    const rabItems = DB.getAll('SSP_PROJECT_DB', 'project_rab_items')
      .filter(i => i.project_id === payload.project_id);
    const targetItem = rabItems.find(i => i.id === payload.rab_item_id);
    const weight = targetItem ? Number(targetItem.weight_pct || 0) : 100;
    const pct = Math.min(100, Math.max(0, Number(payload.progress_pct || 0)));
    const weightedContrib = Number(((pct * weight) / 100).toFixed(2));

    const entry = DB.insert('SSP_PROJECT_DB', 'project_progress', {
      project_id: payload.project_id,
      rab_item_id: payload.rab_item_id || '',
      report_date: payload.report_date || new Date().toISOString().slice(0, 10),
      progress_pct: pct,
      weighted_contribution: weightedContrib,
      notes: payload.notes || '',
      issues: payload.issues || '',
      photo_drive_id: payload.photo_drive_id || '',
      created_by: authCtx.user.email
    });

    // Hitung progress proyek berdasarkan progress terbaru per item RAB
    const allLogs = DB.getAll('SSP_PROJECT_DB', 'project_progress')
      .filter(l => l.project_id === payload.project_id);

    let totalProjectProgress = 0;
    if (rabItems.length > 0) {
      rabItems.forEach(item => {
        const itemLogs = allLogs.filter(l => l.rab_item_id === item.id);
        if (itemLogs.length > 0) {
          const latest = itemLogs[itemLogs.length - 1];
          totalProjectProgress += (Number(latest.progress_pct || 0) * Number(item.weight_pct || 0)) / 100;
        }
      });
    } else {
      totalProjectProgress = pct;
    }

    const roundedProgress = Number(totalProjectProgress.toFixed(2));
    const updatedProject = DB.update('SSP_PROJECT_DB', 'projects', project.id, {
      progress_pct: roundedProgress,
      updated_by: authCtx.user.email
    });

    AuditService.log(authCtx.user.email, 'PROJECT', 'RECORD_PROGRESS', entry.id, null, entry, '', reqId);
    return { progress_entry: entry, project: updatedProject };
  }

  function recordExpense(authCtx, payload, reqId) {
    const amount = Number(payload.amount || 0);
    if (!payload.project_id || amount <= 0) {
      throw new Error('VALIDATION_ERROR: Proyek dan nominal pengeluaran > 0 wajib diisi.');
    }
    const fundAccountId = payload.fund_account_id || 'acc_kas_proyek';
    const expId = Utilities.getUuid();

    // Buat Jurnal Akuntansi Otomatis (Debit: Beban Proyek 5101, Kredit: Kas/Bank Sumber Dana)
    const journal = FinanceService.createJournal(authCtx, {
      entry_date: payload.expense_date || new Date().toISOString().slice(0, 10),
      project_id: payload.project_id,
      description: `Pengeluaran Proyek: ${payload.description || 'Biaya Operasional Proyek'}`,
      source_module: 'PROJECT_EXPENSE',
      source_id: expId,
      idempotency_key: payload.idempotency_key || `pexp_${expId}`,
      lines: [
        { account_id: 'acc_beban_proyek', debit: amount, credit: 0, memo: payload.description || '' },
        { account_id: fundAccountId, debit: 0, credit: amount, memo: 'Pembayaran biaya proyek' }
      ]
    }, reqId);

    const expense = DB.insert('SSP_PROJECT_DB', 'project_expenses', {
      id: expId,
      project_id: payload.project_id,
      rab_item_id: payload.rab_item_id || '',
      expense_date: payload.expense_date || new Date().toISOString().slice(0, 10),
      category_id: payload.category_id || 'OPERASIONAL_PROYEK',
      description: payload.description || '',
      amount: amount,
      fund_account_id: fundAccountId,
      journal_id: journal.entry.id,
      created_by: authCtx.user.email
    });

    // Update actual_cost pada item RAB terkait
    if (payload.rab_item_id) {
      const rab = DB.getById('SSP_PROJECT_DB', 'project_rab_items', payload.rab_item_id);
      if (rab) {
        DB.update('SSP_PROJECT_DB', 'project_rab_items', rab.id, {
          actual_cost: Number(rab.actual_cost || 0) + amount
        });
      }
    }

    AuditService.log(authCtx.user.email, 'PROJECT', 'RECORD_EXPENSE', expense.id, null, expense, '', reqId);
    return { expense, journal };
  }

  return { createClient, createProject, updateProject, addRabItem, recordProgress, recordExpense };
})();
