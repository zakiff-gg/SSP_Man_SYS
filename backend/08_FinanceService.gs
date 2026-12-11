/**
 * 08_FinanceService.gs — Mesin Akuntansi Double-Entry, Kas/Bank, Transfer & Laporan Keuangan
 */
const FinanceService = (function () {
  function createJournal(authCtx, payload, reqId) {
    if (payload.idempotency_key) {
      const dup = AuditService.checkIdempotency(payload.idempotency_key);
      if (dup) {
        const existingEntry = DB.getById('SSP_FINANCE_DB', 'journal_entries', dup.result_id);
        return { entry: existingEntry, lines: [], deduplicated: true };
      }
    }

    const lines = payload.lines || [];
    if (lines.length < 2) throw new Error('VALIDATION_ERROR: Jurnal minimal memiliki 2 baris (debit & kredit).');

    let totalDebit = 0;
    let totalCredit = 0;
    lines.forEach(l => {
      totalDebit += Number(l.debit || 0);
      totalCredit += Number(l.credit || 0);
    });

    if (Math.abs(totalDebit - totalCredit) > 0.01 || totalDebit <= 0) {
      throw new Error(`ACCOUNTING_ERROR: Jurnal tidak seimbang (Debit: ${totalDebit}, Kredit: ${totalCredit}).`);
    }

    const journalNo = IdGenerator.nextBusinessNumber('JOURNAL', 'JRN');
    const entry = DB.insert('SSP_FINANCE_DB', 'journal_entries', {
      journal_no: journalNo,
      entry_date: payload.entry_date || new Date().toISOString().slice(0, 10),
      project_id: payload.project_id || '',
      description: payload.description || '',
      source_module: payload.source_module || 'MANUAL',
      source_id: payload.source_id || '',
      idempotency_key: payload.idempotency_key || '',
      total_debit: totalDebit,
      total_credit: totalCredit,
      status: 'POSTED',
      created_by: authCtx.user.email
    });

    const accounts = DB.getAll('SSP_FINANCE_DB', 'accounts');
    const savedLines = [];

    lines.forEach(l => {
      const debit = Number(l.debit || 0);
      const credit = Number(l.credit || 0);
      const lineRec = DB.insert('SSP_FINANCE_DB', 'journal_lines', {
        journal_id: entry.id,
        account_id: l.account_id,
        debit: debit,
        credit: credit,
        memo: l.memo || ''
      });
      savedLines.push(lineRec);

      // Update saldo akun
      const acc = accounts.find(a => a.id === l.account_id);
      if (acc) {
        const curBal = Number(acc.current_balance || 0);
        const delta = acc.normal_balance === 'DEBIT' ? (debit - credit) : (credit - debit);
        DB.update('SSP_FINANCE_DB', 'accounts', acc.id, {
          current_balance: curBal + delta
        });
      }
    });

    if (payload.idempotency_key) {
      AuditService.recordIdempotency(payload.idempotency_key, payload.source_module || 'MANUAL', payload.source_id || entry.id, entry.id);
    }

    AuditService.log(authCtx.user.email, 'FINANCE', 'CREATE_JOURNAL', entry.id, null, entry, '', reqId);
    return { entry, lines: savedLines };
  }

  function transferFunds(authCtx, payload, reqId) {
    const amount = Number(payload.amount || 0);
    if (!payload.from_account_id || !payload.to_account_id || amount <= 0) {
      throw new Error('VALIDATION_ERROR: Akun asal, akun tujuan, dan nominal transfer wajib valid.');
    }
    if (payload.from_account_id === payload.to_account_id) {
      throw new Error('VALIDATION_ERROR: Akun asal dan tujuan tidak boleh sama.');
    }

    const tfId = Utilities.getUuid();
    const transferNo = IdGenerator.nextBusinessNumber('TRANSFER', 'TRF');

    const journal = createJournal(authCtx, {
      entry_date: payload.transfer_date || new Date().toISOString().slice(0, 10),
      description: `Transfer Kas/Bank (${transferNo}): ${payload.notes || ''}`,
      source_module: 'FUND_TRANSFER',
      source_id: tfId,
      idempotency_key: payload.idempotency_key || `trf_${tfId}`,
      lines: [
        { account_id: payload.to_account_id, debit: amount, credit: 0, memo: 'Penerimaan transfer internal' },
        { account_id: payload.from_account_id, debit: 0, credit: amount, memo: 'Pengiriman transfer internal' }
      ]
    }, reqId);

    const tf = DB.insert('SSP_FINANCE_DB', 'fund_transfers', {
      id: tfId,
      transfer_no: transferNo,
      transfer_date: payload.transfer_date || new Date().toISOString().slice(0, 10),
      from_account_id: payload.from_account_id,
      to_account_id: payload.to_account_id,
      amount: amount,
      notes: payload.notes || '',
      journal_id: journal.entry.id,
      created_by: authCtx.user.email
    });

    AuditService.log(authCtx.user.email, 'FINANCE', 'TRANSFER_FUNDS', tf.id, null, tf, '', reqId);
    return { transfer: tf, journal };
  }

  return { createJournal, transferFunds };
})();
