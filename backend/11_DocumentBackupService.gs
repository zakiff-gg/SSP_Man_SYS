/**
 * 11_DocumentBackupService.gs — Pengelolaan Dokumen, Surat Menyurat & Backup Terjadwal
 */
const DocumentBackupService = (function () {
  function setupDriveFolderStructure() {
    if (!ENV_CONFIG.DRIVE_ROOT_FOLDER_ID) return null;
    const root = DriveApp.getFolderById(ENV_CONFIG.DRIVE_ROOT_FOLDER_ID);
    const tree = {
      '00_SYSTEM_BACKUP': ['DATABASE', 'DOCUMENTS', 'BACKUP_LOG'],
      '01_PERUSAHAAN': ['LEGALITAS', 'PERBANKAN', 'ADMINISTRASI'],
      '02_PROYEK': [],
      '03_KARYAWAN': [],
      '04_INVOICE': [],
      '05_PURCHASING': [],
      '06_SURAT_MENYURAT': ['SURAT_MASUK', 'SURAT_KELUAR'],
      '07_ARSIP_UMUM': []
    };

    Object.keys(tree).forEach(topName => {
      const it = root.getFoldersByName(topName);
      const topFolder = it.hasNext() ? it.next() : root.createFolder(topName);
      tree[topName].forEach(subName => {
        const subIt = topFolder.getFoldersByName(subName);
        if (!subIt.hasNext()) topFolder.createFolder(subName);
      });
    });
    return { status: 'DRIVE_TREE_READY', root_id: ENV_CONFIG.DRIVE_ROOT_FOLDER_ID };
  }

  function createDocument(authCtx, payload, reqId) {
    if (!payload.title) throw new Error('VALIDATION_ERROR: Judul dokumen wajib diisi.');
    const doc = DB.insert('SSP_DOCUMENT_DB', 'documents', {
      doc_code: payload.doc_code || IdGenerator.nextBusinessNumber('DOC', 'DOC'),
      title: payload.title,
      category: payload.category || 'UMUM',
      entity_type: payload.entity_type || 'COMPANY',
      entity_id: payload.entity_id || '',
      doc_date: payload.doc_date || new Date().toISOString().slice(0, 10),
      expiry_date: payload.expiry_date || '',
      drive_file_id: payload.drive_file_id || '',
      drive_url: payload.drive_url || '',
      version: Number(payload.version || 1),
      status: 'ACTIVE',
      created_by: authCtx.user.email
    });
    AuditService.log(authCtx.user.email, 'DOCUMENT', 'CREATE_DOCUMENT', doc.id, null, doc, '', reqId);
    return doc;
  }

  function createLetter(authCtx, payload, reqId) {
    if (!payload.subject) throw new Error('VALIDATION_ERROR: Perihal surat wajib diisi.');
    const letter = DB.insert('SSP_DOCUMENT_DB', 'letters', {
      direction: payload.direction || 'IN',
      letter_no: payload.letter_no || IdGenerator.nextBusinessNumber('LETTER', 'SRT'),
      letter_date: payload.letter_date || new Date().toISOString().slice(0, 10),
      party_name: payload.party_name || '',
      subject: payload.subject,
      summary: payload.summary || '',
      follow_up_status: payload.follow_up_status || 'OPEN',
      drive_file_id: payload.drive_file_id || '',
      created_by: authCtx.user.email
    });
    AuditService.log(authCtx.user.email, 'DOCUMENT', 'CREATE_LETTER', letter.id, null, letter, '', reqId);
    return letter;
  }

  /**
   * Fungsi Backup Otomatis Harian (dijalankan via Time-Driven Trigger pukul 02.00 WIB)
   */
  function runDailyBackup(actorEmail) {
    const dateTag = new Date().toISOString().slice(0, 10);
    let targetFolder = null;

    if (ENV_CONFIG.DRIVE_ROOT_FOLDER_ID) {
      const root = DriveApp.getFolderById(ENV_CONFIG.DRIVE_ROOT_FOLDER_ID);
      const bkpIt = root.getFoldersByName('00_SYSTEM_BACKUP');
      const bkpRoot = bkpIt.hasNext() ? bkpIt.next() : root.createFolder('00_SYSTEM_BACKUP');
      const dbIt = bkpRoot.getFoldersByName('DATABASE');
      const dbRoot = dbIt.hasNext() ? dbIt.next() : bkpRoot.createFolder('DATABASE');
      targetFolder = dbRoot.createFolder(`BACKUP_${ENV_CONFIG.ENV}_${dateTag}`);
    }

    const backedUp = [];
    Object.keys(ENV_CONFIG.DB_IDS).forEach(dbName => {
      const id = ENV_CONFIG.DB_IDS[dbName];
      if (!id) return;
      const file = DriveApp.getFileById(id);
      if (targetFolder) {
        file.makeCopy(`${dbName}_${dateTag}`, targetFolder);
      }
      backedUp.push(dbName);
    });

    const log = DB.insert('SSP_SYS_DB', 'backup_logs', {
      timestamp: new Date().toISOString(),
      backup_type: 'DAILY_FULL_DB',
      status: 'SUCCESS',
      details: `Backed up ${backedUp.length} databases: ${backedUp.join(', ')}`,
      drive_folder_id: targetFolder ? targetFolder.getId() : ''
    });

    if (actorEmail) {
      AuditService.log(actorEmail, 'SYSTEM', 'RUN_BACKUP', log.id, null, log, '', '');
    }
    return log;
  }

  return { setupDriveFolderStructure, createDocument, createLetter, runDailyBackup };
})();
