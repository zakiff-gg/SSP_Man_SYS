/**
 * 04_AuthAndRbac.gs — Verifikasi Firebase ID Token & Penegakan RBAC Backend
 */
const AuthService = (function () {
  function verifyFirebaseToken(idToken) {
    if (!idToken) throw new Error('UNAUTHORIZED: Token tidak disertakan.');

    const cache = CacheService.getScriptCache();
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, idToken);
    const cacheKey = 'fb_tok_' + digest.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join('');
    const cachedEmail = cache.get(cacheKey);
    if (cachedEmail) return cachedEmail;

    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
    const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) {
      throw new Error('UNAUTHORIZED: Firebase ID Token tidak valid atau kedaluwarsa.');
    }

    const payload = JSON.parse(resp.getContentText());
    if (payload.aud !== ENV_CONFIG.FIREBASE_PROJECT_ID) {
      throw new Error('UNAUTHORIZED: Token bukan milik project Firebase SSP.');
    }
    if (!payload.email || String(payload.email_verified) !== 'true') {
      throw new Error('UNAUTHORIZED: Email pada akun belum terverifikasi.');
    }

    const email = payload.email.toLowerCase().trim();
    cache.put(cacheKey, email, 300);
    return email;
  }

  function authenticateAndAuthorize(idToken, requiredPermission) {
    const email = verifyFirebaseToken(idToken);
    const users = DB.getAll('SSP_SYS_DB', 'users', false);
    const user = users.find(u => String(u.email).toLowerCase() === email);

    if (!user) throw new Error(`FORBIDDEN: Akun ${email} tidak terdaftar di sistem SSP.`);
    if (user.status !== 'ACTIVE') throw new Error(`FORBIDDEN: Akun ${email} berstatus nonaktif.`);

    const roles = DB.getAll('SSP_SYS_DB', 'roles');
    const role = roles.find(r => r.code === user.role_code);
    if (!role) throw new Error('FORBIDDEN: Role pengguna tidak valid.');

    const permissions = DB.getAll('SSP_SYS_DB', 'role_permissions')
      .filter(rp => rp.role_code === user.role_code)
      .map(rp => rp.permission_code);

    const isSuper = permissions.includes('*');
    const isReadonly = String(role.is_readonly) === 'true' || role.is_readonly === true;

    if (requiredPermission && requiredPermission !== 'view') {
      if (isReadonly) {
        throw new Error(`FORBIDDEN: Role ${role.name} bersifat read-only dan tidak diizinkan melakukan aksi '${requiredPermission}'.`);
      }
      if (!isSuper && !permissions.includes(requiredPermission)) {
        throw new Error(`FORBIDDEN: Anda tidak memiliki hak akses '${requiredPermission}'.`);
      }
    } else if (requiredPermission === 'view') {
      if (!isSuper && !permissions.includes('view')) {
        throw new Error('FORBIDDEN: Tidak memiliki izin melihat data.');
      }
    }

    return {
      user: user,
      role: role,
      permissions: isSuper ? ['*'] : permissions,
      isReadonly: isReadonly
    };
  }

  return { verifyFirebaseToken, authenticateAndAuthorize };
})();
