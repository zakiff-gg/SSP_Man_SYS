/**
 * 05_AuditLog.gs — Pencatatan Audit Trail & Idempotency Guard
 */
const AuditService = (function () {
  function log(actorEmail, module, action, recordId, beforeObj, afterObj, reason, requestId) {
    try {
      DB.insert('SSP_SYS_DB', 'audit_logs', {
        timestamp: new Date().toISOString(),
        actor_email: actorEmail,
        module: module,
        action: action,
        record_id: recordId || '',
        before_json: beforeObj ? JSON.stringify(beforeObj) : '',
        after_json: afterObj ? JSON.stringify(afterObj) : '',
        reason: reason || '',
        request_id: requestId || ''
      });
    } catch (e) {
      console.error('Gagal menulis audit log:', e);
    }
  }

  function checkIdempotency(idempotencyKey) {
    if (!idempotencyKey) return null;
    const keys = DB.getAll('SSP_SYS_DB', 'idempotency_keys');
    return keys.find(k => k.idempotency_key === idempotencyKey) || null;
  }

  function recordIdempotency(idempotencyKey, sourceModule, sourceId, resultId) {
    if (!idempotencyKey) return;
    DB.insert('SSP_SYS_DB', 'idempotency_keys', {
      idempotency_key: idempotencyKey,
      source_module: sourceModule,
      source_id: sourceId,
      result_id: resultId
    });
  }

  return { log, checkIdempotency, recordIdempotency };
})();
