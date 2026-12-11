/**
 * 12_ApiRouter.gs — Entry Point HTTP Web App (doGet / doPost) & Routing Terpusat
 */
function doGet(e) {
  return _jsonResponse({
    success: true,
    data: {
      service: 'SSP Management System API',
      env: ENV_CONFIG.ENV,
      status: 'ONLINE'
    },
    message: 'API siap menerima request POST.',
    request_id: Utilities.getUuid()
  });
}

function doPost(e) {
  const requestId = Utilities.getUuid();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('VALIDATION_ERROR: Payload request kosong.');
    }

    const req = JSON.parse(e.postData.contents);
    const idToken = req.idToken;
    const moduleName = String(req.module || '').toLowerCase();
    const action = String(req.action || '');
    const payload = req.payload || {};

    // Tentukan permission minimal berdasarkan aksi
    const requiredPerm = _resolveRequiredPermission(moduleName, action);
    const authCtx = AuthService.authenticateAndAuthorize(idToken, requiredPerm);

    const result = _dispatch(authCtx, moduleName, action, payload, requestId);

    return _jsonResponse({
      success: true,
      data: result,
      message: 'Permintaan berhasil diproses.',
      request_id: requestId
    });
  } catch (err) {
    const rawMsg = err && err.message ? err.message : String(err);
    let code = 'INTERNAL_ERROR';
    if (rawMsg.startsWith('UNAUTHORIZED:')) code = 'UNAUTHORIZED';
    else if (rawMsg.startsWith('FORBIDDEN:')) code = 'FORBIDDEN';
    else if (rawMsg.startsWith('VALIDATION_ERROR:')) code = 'VALIDATION_ERROR';
    else if (rawMsg.startsWith('NOT_FOUND:')) code = 'NOT_FOUND';
    else if (rawMsg.startsWith('ACCOUNTING_ERROR:')) code = 'ACCOUNTING_ERROR';

    return _jsonResponse({
      success: false,
      error: {
        code: code,
        message: rawMsg.replace(/^[A-Z_]+:\s*/, '')
      },
      request_id: requestId
    });
  }
}

function _resolveRequiredPermission(moduleName, action) {
  if (moduleName === 'sync') return 'view';
  if (moduleName === 'system') {
    if (action === 'manageUser') return 'manage_users';
    return 'manage_settings';
  }
  if (action.startsWith('get') || action.startsWith('list')) return 'view';
  if (action.startsWith('archive') || action.startsWith('delete')) return 'archive';
  if (action.startsWith('update') || action.startsWith('correct')) return 'update';
  return 'create';
}

function _dispatch(authCtx, moduleName, action, payload, reqId) {
  switch (moduleName) {
    case 'sync':
      if (action === 'bootstrap') return SyncService.bootstrap(authCtx);
      break;

    case 'project':
      if (action === 'createClient') return ProjectService.createClient(authCtx, payload, reqId);
      if (action === 'createProject') return ProjectService.createProject(authCtx, payload, reqId);
      if (action === 'updateProject') return ProjectService.updateProject(authCtx, payload, reqId);
      if (action === 'addRabItem') return ProjectService.addRabItem(authCtx, payload, reqId);
      if (action === 'recordProgress') return ProjectService.recordProgress(authCtx, payload, reqId);
      if (action === 'recordExpense') return ProjectService.recordExpense(authCtx, payload, reqId);
      if (action === 'archiveProject') {
        const res = DB.softDelete('SSP_PROJECT_DB', 'projects', payload.id, authCtx.user.email);
        AuditService.log(authCtx.user.email, 'PROJECT', 'ARCHIVE_PROJECT', payload.id, null, res, '', reqId);
        return res;
      }
      break;

    case 'finance':
      if (action === 'createJournal') return FinanceService.createJournal(authCtx, payload, reqId);
      if (action === 'transferFunds') return FinanceService.transferFunds(authCtx, payload, reqId);
      break;

    case 'hr':
      if (action === 'createEmployee') return HrAttendanceService.createEmployee(authCtx, payload, reqId);
      if (action === 'generatePayroll') return HrAttendanceService.generatePayrollPeriod(authCtx, payload, reqId);
      if (action === 'payPayroll') return HrAttendanceService.finalizeAndPayPayroll(authCtx, payload, reqId);
      break;

    case 'attendance':
      if (action === 'syncAttendance') return HrAttendanceService.syncAttendanceFromSource(authCtx, payload, reqId);
      if (action === 'correctAttendance') return HrAttendanceService.correctAttendance(authCtx, payload, reqId);
      break;

    case 'invoice':
      if (action === 'createInvoice') return InvoicePurchasingService.createInvoice(authCtx, payload, reqId);
      if (action === 'recordPayment') return InvoicePurchasingService.recordInvoicePayment(authCtx, payload, reqId);
      break;

    case 'purchasing':
      if (action === 'createVendor') return InvoicePurchasingService.createVendor(authCtx, payload, reqId);
      if (action === 'createPO') return InvoicePurchasingService.createPurchaseOrder(authCtx, payload, reqId);
      if (action === 'recordInventory') return InvoicePurchasingService.recordInventoryMovement(authCtx, payload, reqId);
      break;

    case 'document':
      if (action === 'createDocument') return DocumentBackupService.createDocument(authCtx, payload, reqId);
      if (action === 'createLetter') return DocumentBackupService.createLetter(authCtx, payload, reqId);
      break;

    case 'system':
      if (action === 'runBackup') return DocumentBackupService.runDailyBackup(authCtx.user.email);
      if (action === 'manageUser') {
        if (payload.id) {
          const upd = DB.update('SSP_SYS_DB', 'users', payload.id, {
            full_name: payload.full_name,
            role_code: payload.role_code,
            status: payload.status,
            updated_by: authCtx.user.email
          });
          AuditService.log(authCtx.user.email, 'SYSTEM', 'UPDATE_USER', upd.id, null, upd, '', reqId);
          return upd;
        } else {
          const usr = DB.insert('SSP_SYS_DB', 'users', {
            email: String(payload.email).toLowerCase().trim(),
            full_name: payload.full_name,
            role_code: payload.role_code || 'ADMIN',
            status: 'ACTIVE',
            created_by: authCtx.user.email
          });
          AuditService.log(authCtx.user.email, 'SYSTEM', 'CREATE_USER', usr.id, null, usr, '', reqId);
          return usr;
        }
      }
      break;
  }
  throw new Error(`VALIDATION_ERROR: Endpoint ${moduleName}.${action} tidak dikenali.`);
}

function _jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Jalankan fungsi ini 1x secara manual dari Editor Apps Script untuk menyiapkan
 * seluruh sheet, role, COA, struktur folder Drive, dan Super Admin pertama.
 */
function runInitialSetup() {
  const SUPER_ADMIN_EMAIL = 'admin@sirlasirliputeri.co.id'; // GANTI dengan email Firebase Anda
  const SUPER_ADMIN_NAME = 'Super Admin SSP';
  const dbInit = DB.initializeAllSchemas(SUPER_ADMIN_EMAIL, SUPER_ADMIN_NAME);
  const driveInit = DocumentBackupService.setupDriveFolderStructure();
  Logger.log(JSON.stringify({ dbInit, driveInit }));
}
