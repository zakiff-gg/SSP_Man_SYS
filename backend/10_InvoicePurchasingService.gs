/**
 * 10_InvoicePurchasingService.gs — Invoice, Pembayaran Parsial, Vendor, PO & Persediaan Sederhana
 */
const InvoicePurchasingService = (function () {
  function createInvoice(authCtx, payload, reqId) {
    if (!payload.project_id || !payload.client_id) {
      throw new Error('VALIDATION_ERROR: Proyek dan Klien wajib dipilih untuk membuat invoice.');
    }
    const items = payload.items || [];
    const subtotal = items.length > 0
      ? items.reduce((s, it) => s + (Number(it.qty || 1) * Number(it.unit_price || 0)), 0)
      : Number(payload.subtotal || 0);

    const taxPct = Number(payload.tax_pct || 0);
    const taxAmount = Math.round((subtotal * taxPct) / 100);
    const retentionAmount = Number(payload.retention_amount || 0);
    const totalAmount = subtotal + taxAmount - retentionAmount;

    const invId = Utilities.getUuid();
    const invNo = payload.invoice_no || IdGenerator.nextBusinessNumber('INVOICE', 'INV');

    // Jurnal Akrual saat Invoice Diterbitkan: Debit Piutang Usaha, Kredit Pendapatan Kontrak
    const journal = FinanceService.createJournal(authCtx, {
      entry_date: payload.issue_date || new Date().toISOString().slice(0, 10),
      project_id: payload.project_id,
      description: `Penerbitan Invoice ${invNo} (${payload.term_label || 'Termin'})`,
      source_module: 'INVOICE_ISSUED',
      source_id: invId,
      idempotency_key: `inv_issue_${invId}`,
      lines: [
        { account_id: 'acc_piutang', debit: totalAmount, credit: 0, memo: invNo },
        { account_id: 'acc_pendapatan_proyek', debit: 0, credit: totalAmount, memo: invNo }
      ]
    }, reqId);

    const invoice = DB.insert('SSP_INVOICE_DB', 'invoices', {
      id: invId,
      invoice_no: invNo,
      project_id: payload.project_id,
      client_id: payload.client_id,
      issue_date: payload.issue_date || new Date().toISOString().slice(0, 10),
      due_date: payload.due_date || '',
      term_label: payload.term_label || 'Termin 1',
      subtotal: subtotal,
      tax_pct: taxPct,
      tax_amount: taxAmount,
      retention_amount: retentionAmount,
      total_amount: totalAmount,
      paid_amount: 0,
      status: 'ISSUED',
      journal_id: journal.entry.id,
      created_by: authCtx.user.email
    });

    const savedItems = DB.batchInsert('SSP_INVOICE_DB', 'invoice_items', items.map(it => ({
      invoice_id: invId,
      rab_item_id: it.rab_item_id || '',
      description: it.description,
      qty: Number(it.qty || 1),
      unit: it.unit || 'ls',
      unit_price: Number(it.unit_price || 0),
      total_price: Number(it.qty || 1) * Number(it.unit_price || 0)
    })));

    const receivable = DB.insert('SSP_FINANCE_DB', 'receivables', {
      invoice_id: invId,
      project_id: payload.project_id,
      client_id: payload.client_id,
      due_date: payload.due_date || '',
      amount: totalAmount,
      paid_amount: 0,
      balance: totalAmount,
      status: 'OPEN'
    });

    AuditService.log(authCtx.user.email, 'INVOICE', 'CREATE_INVOICE', invId, null, invoice, '', reqId);
    return { invoice, items: savedItems, receivable, journal };
  }

  function recordInvoicePayment(authCtx, payload, reqId) {
    const invoice = DB.getById('SSP_INVOICE_DB', 'invoices', payload.invoice_id);
    if (!invoice) throw new Error('NOT_FOUND: Invoice tidak ditemukan.');

    const amount = Number(payload.amount || 0);
    if (amount <= 0) throw new Error('VALIDATION_ERROR: Nominal pembayaran harus lebih dari 0.');

    const fundAccountId = payload.fund_account_id || 'acc_bank_utama';
    const payId = Utilities.getUuid();

    const journal = FinanceService.createJournal(authCtx, {
      entry_date: payload.payment_date || new Date().toISOString().slice(0, 10),
      project_id: invoice.project_id,
      description: `Pembayaran Invoice ${invoice.invoice_no}`,
      source_module: 'INVOICE_PAYMENT',
      source_id: payId,
      idempotency_key: payload.idempotency_key || `inv_pay_${payId}`,
      lines: [
        { account_id: fundAccountId, debit: amount, credit: 0, memo: `Terima pembayaran ${invoice.invoice_no}` },
        { account_id: 'acc_piutang', debit: 0, credit: amount, memo: `Pelunasan piutang ${invoice.invoice_no}` }
      ]
    }, reqId);

    const payment = DB.insert('SSP_INVOICE_DB', 'invoice_payments', {
      id: payId,
      invoice_id: invoice.id,
      payment_date: payload.payment_date || new Date().toISOString().slice(0, 10),
      amount: amount,
      method: payload.method || 'TRANSFER',
      fund_account_id: fundAccountId,
      reference_no: payload.reference_no || '',
      proof_drive_id: payload.proof_drive_id || '',
      journal_id: journal.entry.id,
      notes: payload.notes || '',
      created_by: authCtx.user.email
    });

    const newPaid = Number(invoice.paid_amount || 0) + amount;
    const total = Number(invoice.total_amount || 0);
    const newStatus = newPaid >= total ? 'PAID' : 'PARTIALLY_PAID';

    const updatedInvoice = DB.update('SSP_INVOICE_DB', 'invoices', invoice.id, {
      paid_amount: newPaid,
      status: newStatus
    });

    const recs = DB.getAll('SSP_FINANCE_DB', 'receivables').filter(r => r.invoice_id === invoice.id);
    if (recs.length > 0) {
      const bal = Math.max(0, total - newPaid);
      DB.update('SSP_FINANCE_DB', 'receivables', recs[0].id, {
        paid_amount: newPaid,
        balance: bal,
        status: bal === 0 ? 'PAID' : 'PARTIAL'
      });
    }

    AuditService.log(authCtx.user.email, 'INVOICE', 'RECORD_PAYMENT', payment.id, invoice, updatedInvoice, '', reqId);
    return { payment, invoice: updatedInvoice, journal };
  }

  function createVendor(authCtx, payload, reqId) {
    if (!payload.name) throw new Error('VALIDATION_ERROR: Nama vendor wajib diisi.');
    const vendor = DB.insert('SSP_PURCHASING_DB', 'vendors', {
      vendor_code: payload.vendor_code || IdGenerator.nextBusinessNumber('VENDOR', 'VND'),
      name: payload.name,
      address: payload.address || '',
      contact_person: payload.contact_person || '',
      phone: payload.phone || '',
      npwp: payload.npwp || '',
      bank_account: payload.bank_account || '',
      notes: payload.notes || '',
      status: 'ACTIVE'
    });
    AuditService.log(authCtx.user.email, 'PURCHASING', 'CREATE_VENDOR', vendor.id, null, vendor, '', reqId);
    return vendor;
  }

  function createPurchaseOrder(authCtx, payload, reqId) {
    if (!payload.vendor_id) throw new Error('VALIDATION_ERROR: Vendor wajib dipilih.');
    const items = payload.items || [];
    const subtotal = items.length > 0
      ? items.reduce((s, it) => s + (Number(it.qty || 1) * Number(it.unit_price || 0)), 0)
      : Number(payload.subtotal || 0);
    const taxAmount = Number(payload.tax_amount || 0);
    const totalAmount = subtotal + taxAmount;

    const poId = Utilities.getUuid();
    const poNo = payload.po_no || IdGenerator.nextBusinessNumber('PO', 'PO');
    const isPaidDirect = Boolean(payload.fund_account_id);
    const creditAccount = isPaidDirect ? payload.fund_account_id : 'acc_hutang_usaha';
    const debitAccount = payload.project_id ? 'acc_beban_proyek' : 'acc_beban_ops';

    const journal = FinanceService.createJournal(authCtx, {
      entry_date: payload.po_date || new Date().toISOString().slice(0, 10),
      project_id: payload.project_id || '',
      description: `Purchase Order ${poNo}`,
      source_module: 'PURCHASE_ORDER',
      source_id: poId,
      idempotency_key: `po_${poId}`,
      lines: [
        { account_id: debitAccount, debit: totalAmount, credit: 0, memo: poNo },
        { account_id: creditAccount, debit: 0, credit: totalAmount, memo: poNo }
      ]
    }, reqId);

    const po = DB.insert('SSP_PURCHASING_DB', 'purchase_orders', {
      id: poId,
      po_no: poNo,
      po_date: payload.po_date || new Date().toISOString().slice(0, 10),
      project_id: payload.project_id || '',
      vendor_id: payload.vendor_id,
      subtotal: subtotal,
      tax_amount: taxAmount,
      total_amount: totalAmount,
      fund_account_id: payload.fund_account_id || '',
      status: isPaidDirect ? 'PAID' : 'ISSUED',
      journal_id: journal.entry.id,
      created_by: authCtx.user.email
    });

    const savedItems = DB.batchInsert('SSP_PURCHASING_DB', 'purchase_order_items', items.map(it => ({
      po_id: poId,
      inventory_item_id: it.inventory_item_id || '',
      description: it.description,
      qty: Number(it.qty || 1),
      unit: it.unit || 'pcs',
      unit_price: Number(it.unit_price || 0),
      total_price: Number(it.qty || 1) * Number(it.unit_price || 0)
    })));

    if (!isPaidDirect) {
      DB.insert('SSP_FINANCE_DB', 'payables', {
        po_id: poId,
        vendor_id: payload.vendor_id,
        project_id: payload.project_id || '',
        due_date: payload.due_date || '',
        amount: totalAmount,
        paid_amount: 0,
        balance: totalAmount,
        status: 'OPEN'
      });
    }

    AuditService.log(authCtx.user.email, 'PURCHASING', 'CREATE_PO', poId, null, po, '', reqId);
    return { po, items: savedItems, journal };
  }

  function recordInventoryMovement(authCtx, payload, reqId) {
    let item = payload.item_id ? DB.getById('SSP_PURCHASING_DB', 'inventory_items', payload.item_id) : null;
    if (!item && payload.name) {
      item = DB.insert('SSP_PURCHASING_DB', 'inventory_items', {
        sku: IdGenerator.nextBusinessNumber('SKU', 'MAT'),
        name: payload.name,
        unit: payload.unit || 'pcs',
        current_stock: 0,
        min_stock: Number(payload.min_stock || 5),
        avg_cost: Number(payload.unit_cost || 0),
        status: 'ACTIVE'
      });
    }
    if (!item) throw new Error('VALIDATION_ERROR: Item persediaan tidak ditemukan.');

    const qty = Number(payload.qty || 0);
    const delta = payload.type === 'OUT' ? -Math.abs(qty) : Math.abs(qty);
    const newStock = Number(item.current_stock || 0) + delta;
    if (newStock < 0) throw new Error('VALIDATION_ERROR: Stok barang tidak mencukupi untuk pengeluaran.');

    const updatedItem = DB.update('SSP_PURCHASING_DB', 'inventory_items', item.id, {
      current_stock: newStock
    });

    const mov = DB.insert('SSP_PURCHASING_DB', 'inventory_movements', {
      item_id: item.id,
      movement_date: payload.movement_date || new Date().toISOString().slice(0, 10),
      type: payload.type || 'IN',
      qty: Math.abs(qty),
      project_id: payload.project_id || '',
      reference_id: payload.reference_id || '',
      reason: payload.reason || '',
      created_by: authCtx.user.email
    });

    AuditService.log(authCtx.user.email, 'INVENTORY', 'MOVEMENT', mov.id, item, updatedItem, payload.reason || '', reqId);
    return { item: updatedItem, movement: mov };
  }

  return { createInvoice, recordInvoicePayment, createVendor, createPurchaseOrder, recordInventoryMovement };
})();
