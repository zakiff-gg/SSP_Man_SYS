/**
 * 06_SyncService.gs — Bootstrap & Delta Sync untuk Arsitektur Local-First IndexedDB
 * Mengirim seluruh paket data yang diizinkan RBAC dalam 1 kali panggilan saat login.
 */
const SyncService = (function () {
  function bootstrap(authCtx) {
    // Update last_login_at
    DB.update('SSP_SYS_DB', 'users', authCtx.user.id, {
      last_login_at: new Date().toISOString()
    });

    const canViewSensitiveHr = authCtx.permissions.includes('*') || authCtx.permissions.includes('view_sensitive_hr');
    const canManageUsers = authCtx.permissions.includes('*') || authCtx.permissions.includes('manage_users');

    // Sanitasi data HR jika user tidak punya akses dokumen sensitif
    const rawEmployees = DB.getAll('SSP_HR_DB', 'employees');
    const employees = rawEmployees.map(emp => {
      if (canViewSensitiveHr) return emp;
      const sanitized = Object.assign({}, emp);
      sanitized.nik = '***TERBATAS***';
      sanitized.emergency_contact = '***TERBATAS***';
      return sanitized;
    });

    const employeeDocuments = canViewSensitiveHr
      ? DB.getAll('SSP_HR_DB', 'employee_documents')
      : [];

    const users = canManageUsers
      ? DB.getAll('SSP_SYS_DB', 'users')
      : [{
          id: authCtx.user.id,
          email: authCtx.user.email,
          full_name: authCtx.user.full_name,
          role_code: authCtx.user.role_code,
          status: authCtx.user.status
        }];

    return {
      synced_at: new Date().toISOString(),
      env: ENV_CONFIG.ENV,
      profile: {
        id: authCtx.user.id,
        email: authCtx.user.email,
        full_name: authCtx.user.full_name,
        role_code: authCtx.user.role_code,
        role_name: authCtx.role.name,
        is_readonly: authCtx.isReadonly,
        permissions: authCtx.permissions
      },
      tables: {
        users: users,
        roles: DB.getAll('SSP_SYS_DB', 'roles'),
        company_settings: DB.getAll('SSP_SYS_DB', 'company_settings'),
        audit_logs: DB.getAll('SSP_SYS_DB', 'audit_logs').slice(-100),
        backup_logs: DB.getAll('SSP_SYS_DB', 'backup_logs').slice(-20),

        projects: DB.getAll('SSP_PROJECT_DB', 'projects'),
        project_clients: DB.getAll('SSP_PROJECT_DB', 'project_clients'),
        project_contracts: DB.getAll('SSP_PROJECT_DB', 'project_contracts'),
        project_rab_items: DB.getAll('SSP_PROJECT_DB', 'project_rab_items'),
        project_progress: DB.getAll('SSP_PROJECT_DB', 'project_progress'),
        project_expenses: DB.getAll('SSP_PROJECT_DB', 'project_expenses'),

        accounts: DB.getAll('SSP_FINANCE_DB', 'accounts'),
        journal_entries: DB.getAll('SSP_FINANCE_DB', 'journal_entries'),
        journal_lines: DB.getAll('SSP_FINANCE_DB', 'journal_lines'),
        fund_transfers: DB.getAll('SSP_FINANCE_DB', 'fund_transfers'),
        receivables: DB.getAll('SSP_FINANCE_DB', 'receivables'),
        payables: DB.getAll('SSP_FINANCE_DB', 'payables'),

        employees: employees,
        employee_documents: employeeDocuments,
        payroll_periods: DB.getAll('SSP_HR_DB', 'payroll_periods'),
        payrolls: DB.getAll('SSP_HR_DB', 'payrolls'),

        attendance_records: DB.getAll('SSP_ATTENDANCE_DB', 'attendance_records'),
        attendance_corrections: DB.getAll('SSP_ATTENDANCE_DB', 'attendance_corrections'),
        attendance_sync_logs: DB.getAll('SSP_ATTENDANCE_DB', 'attendance_sync_logs').slice(-20),

        invoices: DB.getAll('SSP_INVOICE_DB', 'invoices'),
        invoice_items: DB.getAll('SSP_INVOICE_DB', 'invoice_items'),
        invoice_payments: DB.getAll('SSP_INVOICE_DB', 'invoice_payments'),

        vendors: DB.getAll('SSP_PURCHASING_DB', 'vendors'),
        purchase_orders: DB.getAll('SSP_PURCHASING_DB', 'purchase_orders'),
        purchase_order_items: DB.getAll('SSP_PURCHASING_DB', 'purchase_order_items'),
        inventory_items: DB.getAll('SSP_PURCHASING_DB', 'inventory_items'),
        inventory_movements: DB.getAll('SSP_PURCHASING_DB', 'inventory_movements'),

        documents: DB.getAll('SSP_DOCUMENT_DB', 'documents'),
        letters: DB.getAll('SSP_DOCUMENT_DB', 'letters')
      }
    };
  }

  return { bootstrap };
})();
