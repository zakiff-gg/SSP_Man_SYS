/**
 * 01_Config.gs — Konfigurasi Environment & Definisi Schema
 */
const ENV_CONFIG = (function () {
  const props = PropertiesService.getScriptProperties();
  return {
    ENV: props.getProperty('APP_ENV') || 'DEV',
    FIREBASE_PROJECT_ID: props.getProperty('FIREBASE_PROJECT_ID') || 'ssp-mgmt-dev',
    DRIVE_ROOT_FOLDER_ID: props.getProperty('DRIVE_ROOT_FOLDER_ID') || '',
    ATTENDANCE_SOURCE_SHEET_ID: props.getProperty('ATTENDANCE_SOURCE_SHEET_ID') || '',
    DB_IDS: {
      SSP_SYS_DB: props.getProperty('DB_SSP_SYS_DB') || '',
      SSP_PROJECT_DB: props.getProperty('DB_SSP_PROJECT_DB') || '',
      SSP_FINANCE_DB: props.getProperty('DB_SSP_FINANCE_DB') || '',
      SSP_HR_DB: props.getProperty('DB_SSP_HR_DB') || '',
      SSP_ATTENDANCE_DB: props.getProperty('DB_SSP_ATTENDANCE_DB') || '',
      SSP_INVOICE_DB: props.getProperty('DB_SSP_INVOICE_DB') || '',
      SSP_PURCHASING_DB: props.getProperty('DB_SSP_PURCHASING_DB') || '',
      SSP_DOCUMENT_DB: props.getProperty('DB_SSP_DOCUMENT_DB') || ''
    }
  };
})();

const SCHEMA_DEF = {
  SSP_SYS_DB: {
    users: ['id', 'email', 'full_name', 'role_code', 'status', 'last_login_at', 'created_at', 'created_by', 'updated_at', 'updated_by', 'deleted_at', 'deleted_by'],
    roles: ['id', 'code', 'name', 'description', 'is_readonly', 'created_at'],
    role_permissions: ['id', 'role_code', 'permission_code'],
    company_settings: ['id', 'key', 'value', 'updated_at', 'updated_by'],
    number_sequences: ['id', 'doc_type', 'prefix', 'period_key', 'last_number', 'updated_at'],
    audit_logs: ['id', 'timestamp', 'actor_email', 'module', 'action', 'record_id', 'before_json', 'after_json', 'reason', 'request_id'],
    backup_logs: ['id', 'timestamp', 'backup_type', 'status', 'details', 'drive_folder_id'],
    idempotency_keys: ['id', 'idempotency_key', 'source_module', 'source_id', 'result_id', 'created_at']
  },
  SSP_PROJECT_DB: {
    projects: ['id', 'project_code', 'name', 'client_id', 'location', 'start_date', 'end_date', 'contract_value', 'status', 'pic_employee_id', 'description', 'progress_pct', 'created_at', 'created_by', 'updated_at', 'updated_by', 'deleted_at', 'deleted_by'],
    project_clients: ['id', 'name', 'address', 'pic_name', 'phone', 'email', 'npwp', 'status', 'created_at', 'deleted_at'],
    project_contracts: ['id', 'project_id', 'contract_number', 'sign_date', 'value', 'retention_pct', 'document_id', 'status', 'created_at', 'deleted_at'],
    project_rab_items: ['id', 'project_id', 'revision_no', 'item_code', 'description', 'unit', 'volume', 'unit_price', 'total_price', 'weight_pct', 'actual_cost', 'created_at', 'deleted_at'],
    project_progress: ['id', 'project_id', 'rab_item_id', 'report_date', 'progress_pct', 'weighted_contribution', 'notes', 'issues', 'photo_drive_id', 'created_at', 'created_by'],
    project_expenses: ['id', 'project_id', 'rab_item_id', 'expense_date', 'category_id', 'description', 'amount', 'fund_account_id', 'journal_id', 'created_at', 'created_by', 'deleted_at']
  },
  SSP_FINANCE_DB: {
    accounts: ['id', 'code', 'name', 'type', 'normal_balance', 'is_fund_source', 'current_balance', 'status', 'created_at'],
    journal_entries: ['id', 'journal_no', 'entry_date', 'project_id', 'description', 'source_module', 'source_id', 'idempotency_key', 'total_debit', 'total_credit', 'status', 'created_at', 'created_by'],
    journal_lines: ['id', 'journal_id', 'account_id', 'debit', 'credit', 'memo'],
    fund_transfers: ['id', 'transfer_no', 'transfer_date', 'from_account_id', 'to_account_id', 'amount', 'notes', 'journal_id', 'created_at', 'created_by'],
    receivables: ['id', 'invoice_id', 'project_id', 'client_id', 'due_date', 'amount', 'paid_amount', 'balance', 'status', 'updated_at'],
    payables: ['id', 'po_id', 'vendor_id', 'project_id', 'due_date', 'amount', 'paid_amount', 'balance', 'status', 'updated_at']
  },
  SSP_HR_DB: {
    employees: ['id', 'emp_code', 'nfc_uid', 'full_name', 'nik', 'address', 'phone', 'position', 'worker_type', 'daily_rate', 'project_id', 'emergency_contact', 'join_date', 'exit_date', 'status', 'created_at', 'deleted_at'],
    employee_documents: ['id', 'employee_id', 'doc_type', 'doc_number', 'expiry_date', 'drive_file_id', 'version', 'created_at', 'deleted_at'],
    payroll_periods: ['id', 'period_name', 'start_date', 'end_date', 'status', 'total_amount', 'journal_id', 'created_at', 'created_by'],
    payrolls: ['id', 'period_id', 'employee_id', 'worker_type', 'work_days', 'daily_rate', 'piecework_amount', 'allowances', 'deductions', 'net_pay', 'correction_reason', 'status', 'payment_proof_id', 'updated_at']
  },
  SSP_ATTENDANCE_DB: {
    attendance_records: ['id', 'source_tx_id', 'nfc_uid', 'employee_id', 'att_date', 'att_time', 'direction', 'project_id', 'notes', 'synced_at'],
    attendance_corrections: ['id', 'record_id', 'employee_id', 'att_date', 'before_json', 'after_json', 'reason', 'corrected_by', 'corrected_at'],
    attendance_sync_logs: ['id', 'synced_at', 'records_fetched', 'records_inserted', 'status', 'error_message']
  },
  SSP_INVOICE_DB: {
    invoices: ['id', 'invoice_no', 'project_id', 'client_id', 'issue_date', 'due_date', 'term_label', 'subtotal', 'tax_pct', 'tax_amount', 'retention_amount', 'total_amount', 'paid_amount', 'status', 'journal_id', 'created_at', 'created_by', 'deleted_at'],
    invoice_items: ['id', 'invoice_id', 'rab_item_id', 'description', 'qty', "unit", 'unit_price', 'total_price'],
    invoice_payments: ['id', 'invoice_id', 'payment_date', 'amount', 'method', 'fund_account_id', 'reference_no', 'proof_drive_id', 'journal_id', 'notes', 'created_at', 'created_by']
  },
  SSP_PURCHASING_DB: {
    vendors: ['id', 'vendor_code', 'name', 'address', 'contact_person', 'phone', 'npwp', 'bank_account', 'notes', 'status', 'created_at', 'deleted_at'],
    purchase_orders: ['id', 'po_no', 'po_date', 'project_id', 'vendor_id', 'subtotal', 'tax_amount', 'total_amount', 'fund_account_id', 'status', 'journal_id', 'created_at', 'created_by', 'deleted_at'],
    purchase_order_items: ['id', 'po_id', 'inventory_item_id', 'description', 'qty', 'unit', 'unit_price', 'total_price'],
    inventory_items: ['id', 'sku', 'name', 'unit', 'current_stock', 'min_stock', 'avg_cost', 'status', 'updated_at'],
    inventory_movements: ['id', 'item_id', 'movement_date', 'type', 'qty', 'project_id', 'reference_id', 'reason', 'created_at', 'created_by']
  },
  SSP_DOCUMENT_DB: {
    documents: ['id', 'doc_code', 'title', 'category', 'entity_type', 'entity_id', 'doc_date', 'expiry_date', 'drive_file_id', 'drive_url', 'version', 'status', 'created_at', 'created_by', 'deleted_at'],
    letters: ['id', 'direction', 'letter_no', 'letter_date', 'party_name', 'subject', 'summary', 'follow_up_status', 'drive_file_id', 'created_at', 'created_by', 'deleted_at']
  }
};
