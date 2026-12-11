/**
 * api-client.js — Komunikasi Langsung ke Google Apps Script dengan Firebase ID Token
 */
window.ApiClient = (function () {
  async function call(moduleName, action, payload = {}) {
    const user = firebase.auth().currentUser;
    if (!user) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');

    const idToken = await user.getIdToken();
    const response = await fetch(window.SSP_CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        idToken: idToken,
        module: moduleName,
        action: action,
        payload: payload
      })
    });

    const json = await response.json();
    if (!json.success) {
      const msg = (json.error && json.error.message) || 'Terjadi kesalahan pada server.';
      throw new Error(msg);
    }
    return json.data;
  }

  async function fullSync() {
    const syncPayload = await call('sync', 'bootstrap', {});
    await LocalDB.hydrateFromSyncPayload(syncPayload);
    return syncPayload;
  }

  return { call, fullSync };
})();
