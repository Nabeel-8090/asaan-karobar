# Karobar People & Karobar Hazri — Track 04 (People & Teams)

Built for **AWSome Build Hackathon 1.0 ("Karobar, Redefined.")**.

This repository contains the **People & Teams** frontend modules, designed to connect directly to the separate **Admin Website & Database** module (handled by a teammate).

---

## Modules Included

### 1. `karobar-hiring/` — **Karobar People** (AI Hiring, 7-Day Training & Onboarding)
- **AI Hiring & ATS Screening**: Accepts CVs from WhatsApp or direct website upload and scores them against the company's ATS rubric using **Gemini 3.5 Flash Lite** (with a built-in local ATS rubric fallback).
- **Human-in-the-Loop Approval**: AI scores and recommends candidates; the Admin approves candidates before training.
- **7-Day Training Portal**: Approved candidates complete their 7-day curriculum (`D1`–`D7`), which notifies the Admin Website upon completion.
- **Onboarding → Attendance Sync**: Once onboarded, the employee (`employeeId`, `name`, `role`, `department`) is automatically registered into `karobar-attendance`.

### 2. `karobar-attendance/` — **Karobar Hazri** (Face Recognition Attendance)
- **Live Face Recognition Terminal**: Webcam and photo verification for employee Check-In and Check-Out.
- **Duplicate Punch Prevention**: Prevents writing duplicate Check-In or Check-Out records for the same employee in the same session.
- **Capture-First Enrollment**: Step 1 captures/uploads the employee's face photo; Step 2 records Name, Employee ID, Department, and Role.
- **Attendance Feed & Exports**: Search/filter attendance logs and export to **CSV** or **JSON**.

---

## External Admin & Database Integration Space

**No internal database is included in this repository.** Both modules leave dedicated adapter hooks so the teammate's **Admin Website & Database** module can be attached cleanly:

- **Hiring & Training → Admin Bridge**: `karobar-hiring/js/adapters/adminAndAttendanceBridge.js`
  - Emits `hiring.applicant_scored`, `training.completed`, and `staff.auto_onboarded_to_attendance`.
  - Configure `externalAdminApiUrl` and `attendanceApiUrl` in `karobar-hiring/js/config.js`.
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
