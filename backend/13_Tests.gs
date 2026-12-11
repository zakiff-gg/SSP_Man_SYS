/**
 * 13_Tests.gs — Pengujian Otomatis Fungsi Kritis (Jalankan di Environment DEV)
 */
function runAllIntegrationTests() {
  if (ENV_CONFIG.ENV === 'PROD') {
    throw new Error('Dilarang menjalankan test suite di lingkungan PRODUCTION!');
  }

  const results = [];
  function assert(condition, label) {
    if (!condition) throw new Error('TEST FAILED: ' + label);
    results.push('PASS: ' + label);
  }

  // 1. Uji ID Generator
  const num1 = IdGenerator.nextBusinessNumber('TEST_DOC', 'TST');
  const num2 = IdGenerator.nextBusinessNumber('TEST_DOC', 'TST');
  assert(num1 !== num2, 'ID Generator menghasilkan nomor bisnis unik berurutan');

  // 2. Uji Validasi Jurnal Tidak Seimbang Ditolak
  const mockAdmin = { user: { email: 'test@ssp.local' }, isReadonly: false, permissions: ['*'] };
  let unbalancedRejected = false;
  try {
    FinanceService.createJournal(mockAdmin, {
      description: 'Test Jurnal Pincang',
      lines: [
        { account_id: 'acc_kas_kantor', debit: 100000, credit: 0 },
        { account_id: 'acc_modal', debit: 0, credit: 50000 }
      ]
    }, 'test-req-1');
  } catch (e) {
    unbalancedRejected = e.message.includes('tidak seimbang');
  }
  assert(unbalancedRejected, 'Jurnal tidak seimbang otomatis ditolak');

  // 3. Uji Idempotency Key Mencegah Jurnal Ganda
  const idemKey = 'test_idem_' + Utilities.getUuid();
  const j1 = FinanceService.createJournal(mockAdmin, {
    description: 'Setoran Modal Uji',
    source_module: 'TEST',
    source_id: 's1',
    idempotency_key: idemKey,
    lines: [
      { account_id: 'acc_kas_kantor', debit: 500000, credit: 0 },
      { account_id: 'acc_modal', debit: 0, credit: 500000 }
    ]
  }, 'test-req-2');

  const j2 = FinanceService.createJournal(mockAdmin, {
    description: 'Setoran Modal Uji Duplikat',
    source_module: 'TEST',
    source_id: 's1',
    idempotency_key: idemKey,
    lines: [
      { account_id: 'acc_kas_kantor', debit: 500000, credit: 0 },
      { account_id: 'acc_modal', debit: 0, credit: 500000 }
    ]
  }, 'test-req-3');
  assert(j1.entry.id === j2.entry.id && j2.deduplicated === true, 'Idempotency key mencegah pembuatan jurnal ganda');

  Logger.log(results.join('\n'));
  return results;
}
