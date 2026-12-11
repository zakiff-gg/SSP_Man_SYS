/**
 * 03_IdGenerator.gs — Generator Nomor Bisnis Aman Konkurensi (LockService)
 */
const IdGenerator = (function () {
  function nextBusinessNumber(docType, prefix) {
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const periodKey = `${yyyy}${mm}`;

      const sequences = DB.getAll('SSP_SYS_DB', 'number_sequences');
      const existing = sequences.find(s => s.doc_type === docType && String(s.period_key) === periodKey);

      let nextNum = 1;
      if (existing) {
        nextNum = Number(existing.last_number || 0) + 1;
        DB.update('SSP_SYS_DB', 'number_sequences', existing.id, { last_number: nextNum });
      } else {
        DB.insert('SSP_SYS_DB', 'number_sequences', {
          doc_type: docType,
          prefix: prefix,
          period_key: periodKey,
          last_number: nextNum
        });
      }

      const padded = String(nextNum).padStart(4, '0');
      return `${prefix}-${periodKey}-${padded}`;
    } finally {
      lock.releaseLock();
    }
  }

  return { nextBusinessNumber };
})();
