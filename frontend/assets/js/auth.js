/**
 * auth.js — Firebase Authentication, Sync-on-Login & RBAC Helper
 */
window.AuthController = (function () {
  function init() {
    firebase.initializeApp(window.SSP_CONFIG.FIREBASE_CONFIG);

    const loginForm = document.getElementById('login-form');
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      const errBox = document.getElementById('login-error');
      const btn = document.getElementById('login-submit-btn');

      errBox.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Memverifikasi akun...';

      try {
        await firebase.auth().signInWithEmailAndPassword(email, password);
      } catch (err) {
        errBox.textContent = 'Login gagal: ' + err.message;
        errBox.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Masuk ke Sistem';
      }
    });

    firebase.auth().onAuthStateChanged(async (user) => {
      if (!user) {
        document.getElementById('app-shell').classList.add('hidden');
        document.getElementById('sync-overlay').classList.add('hidden');
        document.getElementById('login-screen').classList.remove('hidden');
        return;
      }

      document.getElementById('login-screen').classList.add('hidden');

      // Cek apakah IndexedDB sudah terisi agar bisa tampil super cepat, lalu sinkronkan di latar belakang atau saat login baru
      await LocalDB.loadMemoryCacheFromDisk();
      const cachedProfile = LocalDB.getMeta('profile');

      if (cachedProfile && cachedProfile.email === user.email.toLowerCase()) {
        bootAppShell(cachedProfile);
        // Tetap lakukan delta/full sync ringan di background agar data selalu segar
        triggerManualSync(true);
      } else {
        document.getElementById('sync-overlay').classList.remove('hidden');
        try {
          const syncData = await ApiClient.fullSync();
          document.getElementById('sync-overlay').classList.add('hidden');
          bootAppShell(syncData.profile);
        } catch (err) {
          document.getElementById('sync-overlay').classList.add('hidden');
          alert('Gagal menyinkronkan data: ' + err.message);
          await firebase.auth().signOut();
        }
      }
    });
  }

  function bootAppShell(profile) {
    document.getElementById('app-shell').classList.remove('hidden');
    document.getElementById('topbar-user-name').textContent = profile.full_name;
    document.getElementById('topbar-user-role').textContent = `${profile.role_name} (${profile.role_code})`;
    updateSyncTimestampLabel();
    Router.buildSidebar(profile);
    Router.navigate('dashboard');
  }

  async function triggerManualSync(silent = false) {
    const syncBtn = document.getElementById('btn-sync-now');
    if (syncBtn) {
      syncBtn.disabled = true;
      syncBtn.textContent = 'Menyinkronkan...';
    }
    try {
      await ApiClient.fullSync();
      updateSyncTimestampLabel();
      Router.refreshCurrentView();
      if (!silent) showToast('Seluruh data berhasil disinkronkan dari server.');
    } catch (err) {
      if (!silent) showToast('Gagal sinkronisasi: ' + err.message, true);
    } finally {
      if (syncBtn) {
        syncBtn.disabled = false;
        syncBtn.textContent = 'Sinkronkan';
      }
    }
  }

  function updateSyncTimestampLabel() {
    const ts = LocalDB.getMeta('synced_at');
    const el = document.getElementById('last-sync-label');
    if (el && ts) {
      const d = new Date(ts);
      el.textContent = 'Tersinkron: ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    }
  }

  async function logout() {
    await LocalDB.clearAll();
    await firebase.auth().signOut();
  }

  function can(perm) {
    const profile = LocalDB.getMeta('profile');
    if (!profile) return false;
    if (profile.is_readonly && perm !== 'view' && perm !== 'export') return false;
    const perms = profile.permissions || [];
    return perms.includes('*') || perms.includes(perm);
  }

  function isReadOnly() {
    const profile = LocalDB.getMeta('profile');
    return profile ? Boolean(profile.is_readonly) : true;
  }

  return { init, triggerManualSync, logout, can, isReadOnly };
})();
