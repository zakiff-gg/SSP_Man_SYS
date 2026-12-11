# Spesifikasi API Backend (Google Apps Script)

Semua request dikirim via `HTTP POST` dengan `Content-Type: text/plain;charset=utf-8` (untuk menghindari preflight CORS OPTIONS pada Apps Script Web App) berisi string JSON:

```json
{
  "idToken": "<FIREBASE_ID_TOKEN>",
  "module": "project",
  "action": "createProject",
  "payload": {
    "name": "Pembangunan Gudang Tahap II",
    "client_id": "uuid-client",
    "contract_value": 450000000
  }
}
```

### Format Response Sukses
```json
{
  "success": true,
  "data": { ... },
  "message": "Data berhasil disimpan",
  "request_id": "req-9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"
}
```

### Format Response Error
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Role DIRECTOR bersifat read-only dan tidak dapat mengubah data."
  },
  "request_id": "req-9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"
}
```
