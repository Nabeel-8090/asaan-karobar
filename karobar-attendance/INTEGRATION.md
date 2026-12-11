# Karobar Hazri — External Database Integration Guide

This frontend module intentionally contains **no embedded database** (no SQLite, IndexedDB, or server database). All employee profiles and attendance logs exist strictly in transient in-memory session arrays via `MetaAttendance.databaseBridge` (`js/adapters/databaseBridge.js`) and emit standardized JSON payloads ready for your separate database module.

---

## Option A: Connect via REST API (`js/config.js`)

Set `externalApiBaseUrl` in `js/config.js`:

```js
externalApiBaseUrl: 'https://your-db-service.internal/api'
```

Expected endpoints on your database module:
- `GET /employees` → returns `EmployeeRecord[]`
- `POST /employees` → persists `EmployeeRecord` (`employeeId`, `name`, `role`, `department`, `faceDescriptor`, `enrolledAt`)
- `DELETE /employees/:employeeId` → deletes employee
- `GET /attendance` → returns `AttendanceRecord[]`
- `POST /attendance` → persists `AttendanceRecord` (`eventId`, `employeeId`, `name`, `role`, `department`, `eventType`, `timestamp`, `confidence`, `method`, `terminalId`, `terminalLocation`)

---

## Option B: Attach a Custom JS Transport (`DatabaseBridge`)

If your database module exposes an SDK or WebSocket/IPC client in the browser, plug it in without editing the UI:

```js
window.MetaAttendance.databaseBridge.attachTransport({
  async fetchEmployees() {
    return await yourDbModule.getAllEmployees();
  },
  async createEmployee(employeePayload) {
    return await yourDbModule.insertEmployee(employeePayload);
  },
  async deleteEmployee(employeeId) {
    await yourDbModule.removeEmployee(employeeId);
  },
  async fetchAttendanceLogs() {
    return await yourDbModule.getAttendanceHistory();
  },
  async createAttendanceLog(attendancePayload) {
    return await yourDbModule.insertAttendanceEvent(attendancePayload);
  }
});
```

---

## Option C: Auto-Register Onboarded Staff from Hiring/Training Module

When a candidate completes hiring + 1-week training + onboarding in your other module, call:

```js
await window.MetaAttendance.databaseBridge.onboardStaffFromHiringModule({
  employeeId: 'EMP-2041',
  name: 'Sara Khan',
  role: 'Store Associate',
  department: 'Retail Operations'
});
```

This registers them directly into the attendance staff directory (and forwards to the Admin DB if connected).

---

## Emitted Event Payloads

Subscribe to real-time events via:

```js
const unsubscribe = window.MetaAttendance.databaseBridge.subscribe((envelope) => {
  console.log(envelope.event, envelope.payload);
});
```

### `attendance.recorded` Example
```json
{
  "schemaVersion": "1.0.0",
  "event": "attendance.recorded",
  "emittedAt": "2026-12-11T15:15:00.000Z",
  "integrationMode": "IN_MEMORY_ADAPTER_ONLY",
  "payload": {
    "eventId": "ATT-M9X1K2-AB12",
    "employeeId": "EMP-1042",
    "name": "Maya Lin",
    "role": "Staff Hardware Engineer",
    "department": "Reality Labs",
    "eventType": "CHECK_IN",
    "timestamp": "2026-12-11T15:15:00.000Z",
    "localTimestamp": "Dec 11, 2026, 08:15:00 PM",
    "confidence": 98.7,
    "method": "LIVE_CAMERA",
    "terminalId": "TERM-HQ-BLDG4-01",
    "terminalLocation": "Building 4 · Main Lobby",
    "syncStatus": "PENDING_EXTERNAL_DB"
  }
}
```

---

## Running Locally (for Webcam Access)

Browsers require `http://localhost` (or HTTPS) for `navigator.mediaDevices.getUserMedia` webcam access. Run the included zero-dependency PowerShell server:

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Then open `http://localhost:8080`.
