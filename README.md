# Karobar People & Karobar Hazri — Track 04 (People & Teams)

Built for **AWSome Build Hackathon 1.0 ("Karobar, Redefined.")**.

This repository contains the **People & Teams** frontend modules, designed to connect directly to the separate **Admin Website & Database** module (handled by a teammate).

---

## Modules Included

### 1. `karobar-hiring/` — **Karobar People** (Tabbed: Hiring · Training · Onboarding)
Organized into **three separate top-bar tabs** (`Hiring`, `Training`, `Onboarding`):
- **Hiring Tab**: Receives CVs directly via **API call** from the teammate's intake module (`GET /hiring/incoming-cvs` or `KarobarHiring.receiveCvFromApi(...)` — no local device CV upload). **Gemini 3.5 Flash Lite** extracts applicant skills, experience, strengths, and ATS score, then sends recommendations to the Admin Website.
- **Training Tab**: Admin-approved candidates complete their assigned training modules (`M1`–`M7`), which notifies the Admin Website upon completion.
- **Onboarding Tab**: Once onboarded, the employee (`employeeId`, `name`, `role`, `department`) is automatically registered into `karobar-attendance`.

### 2. `karobar-attendance/` — **Karobar Hazri** (Face Recognition Attendance)
- **Live Face Recognition Terminal**: Webcam and photo verification for employee Check-In and Check-Out, with audio capture sound and voice greeting.
- **Duplicate Punch Prevention**: Prevents writing duplicate Check-In or Check-Out records for the same employee in the same session.
- **Capture-First Enrollment**: Step 1 captures/uploads the employee's face photo; Step 2 records Name, Employee ID, Department, and Role.
- **Attendance Feed & Exports**: Search/filter attendance logs and export to **CSV** or **JSON**.

---

## External Admin & Database Integration Space

**No internal database is included in this repository.** Both modules leave dedicated adapter hooks so the teammate's **Admin Website & Database** module can be attached cleanly:

- **Hiring & Training → Admin Bridge**: `karobar-hiring/js/adapters/adminAndAttendanceBridge.js`
  - Automated API integration hook: incoming WhatsApp CVs are received via `fetchIncomingCvsFromApi()` / `KarobarHiring.receiveCvFromApi(...)` and emit `hiring.applicant_scored`, `training.completed`, and `staff.auto_onboarded_to_attendance`.
  - Wire `externalAdminApiUrl` and `attendanceApiUrl` via environment/config in `karobar-hiring/js/config.js` (not entered manually in the UI).
- **Attendance → Admin Database Bridge**: `karobar-attendance/js/adapters/databaseBridge.js`
  - Configure `externalApiBaseUrl` in `karobar-attendance/js/config.js` or attach a custom transport via `window.MetaAttendance.databaseBridge.attachTransport(...)`.
  - See `karobar-attendance/INTEGRATION.md` for full payload schemas.

---

## Running Locally

Copy `.env.example` to `.env` if storing keys locally (never commit `.env`), then start both servers:

```powershell
# Terminal 1 — Karobar Hazri (Attendance)
powershell -ExecutionPolicy Bypass -File ".\karobar-attendance\start.ps1" -Port 8080

# Terminal 2 — Karobar People (Hiring, Training & Onboarding)
powershell -ExecutionPolicy Bypass -File ".\karobar-hiring\start.ps1" -Port 8081
```

Open **`http://localhost:8080`** and **`http://localhost:8081`** in your browser.
