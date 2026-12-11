/**
 * Decoupled Database Bridge (External Integration Contract)
 *
 * IMPORTANT: There is intentionally NO database inside this module.
 * All employee profiles and attendance events live strictly in transient
 * in-memory arrays during the active browser session and are emitted as
 * standardized JSON payloads ready for your separate database module.
 *
 * To integrate your external database module:
 *   1. Implement the transport interface below (`fetchEmployees`, `createEmployee`,
 *      `deleteEmployee`, `fetchAttendanceLogs`, `createAttendanceLog`), OR
 *   2. Set `AppConfig.externalApiBaseUrl` to your REST API base URL.
 */
(function (global) {
  'use strict';

  class DatabaseBridge {
    constructor(config) {
      this.config = config;
      // Strictly ephemeral session memory — NOT a persistent database
      this._sessionEmployees = [];
      this._sessionLogs = [];
      this._externalTransport = null;
      this._listeners = new Set();
      this._lastEmittedPayload = null;
    }

    /**
     * Attach an external database module transport at runtime.
     * @param {Object} transport
     * @param {Function} [transport.fetchEmployees] - async () => EmployeeRecord[]
     * @param {Function} [transport.createEmployee] - async (employeePayload) => EmployeeRecord
     * @param {Function} [transport.deleteEmployee] - async (employeeId) => void
     * @param {Function} [transport.fetchAttendanceLogs] - async () => AttendanceRecord[]
     * @param {Function} [transport.createAttendanceLog] - async (attendancePayload) => AttendanceRecord
     */
    attachTransport(transport) {
      this._externalTransport = transport || null;
      this._notify('transport.changed', {
        mode: this.getIntegrationMode()
      });
    }

    getIntegrationMode() {
      if (this._externalTransport) return 'EXTERNAL_TRANSPORT_ATTACHED';
      if (this.config && this.config.externalApiBaseUrl) return 'EXTERNAL_REST_ENDPOINT';
      return 'IN_MEMORY_ADAPTER_ONLY';
    }

    subscribe(listener) {
      this._listeners.add(listener);
      return () => this._listeners.delete(listener);
    }

    _notify(eventName, payload) {
      const envelope = {
        schemaVersion: '1.0.0',
        event: eventName,
        emittedAt: new Date().toISOString(),
        integrationMode: this.getIntegrationMode(),
        payload: payload
      };
      this._lastEmittedPayload = envelope;
      this._listeners.forEach((fn) => {
        try {
          fn(envelope);
        } catch (err) {
          console.error('[DatabaseBridge] Listener error:', err);
        }
      });
    }

    getLastEmittedPayload() {
      return this._lastEmittedPayload;
    }

    seedSessionPreview(employees, initialLogs) {
      this._sessionEmployees = (employees || []).map((e) => ({ ...e }));
      this._sessionLogs = (initialLogs || []).map((l) => ({ ...l }));
    }

    async listEmployees() {
      if (this._externalTransport && typeof this._externalTransport.fetchEmployees === 'function') {
        return await this._externalTransport.fetchEmployees();
      }
      if (this.config && this.config.externalApiBaseUrl) {
        const res = await fetch(`${this.config.externalApiBaseUrl}/staff`);
        if (!res.ok) throw new Error(`External DB HTTP ${res.status}`);
        const data = await res.json();
        const rows = Array.isArray(data) ? data : (data.staff || []);
        const prevByCode = new Map(
          this._sessionEmployees.map((e) => [String(e.employeeId || '').toUpperCase(), e])
        );
        const mapped = rows.map((s) => {
          const code = String(s.employee_code || `EMP-${s.id}`).toUpperCase();
          const prev = prevByCode.get(code);
          return {
            id: s.id,
            employeeId: code,
            name: s.name,
            role: s.role || 'Staff',
            department: s.department || 'Operations',
            avatarDataUrl: s.avatar_url || (prev ? prev.avatarDataUrl : '') || '',
            faceDescriptor: prev ? prev.faceDescriptor : null,
            hasBiometricDescriptor: Boolean(prev && prev.hasBiometricDescriptor),
            enrolledAt: s.created_at || new Date().toISOString(),
            syncStatus: 'SYNCED_TO_EXTERNAL_DB'
          };
        });
        this._sessionEmployees = mapped;
        return [...mapped];
      }
      return [...this._sessionEmployees];
    }

    async saveEmployee(employeeInput) {
      const record = {
        employeeId: String(employeeInput.employeeId).trim().toUpperCase(),
        name: String(employeeInput.name).trim(),
        role: String(employeeInput.role).trim(),
        department: String(employeeInput.department || 'General Operations').trim(),
        avatarDataUrl: employeeInput.avatarDataUrl || '',
        faceDescriptor: Array.isArray(employeeInput.faceDescriptor)
          ? employeeInput.faceDescriptor
          : null,
        hasBiometricDescriptor: Array.isArray(employeeInput.faceDescriptor) && employeeInput.faceDescriptor.length === 128,
        enrolledAt: new Date().toISOString(),
        syncStatus: this._externalTransport || (this.config && this.config.externalApiBaseUrl)
          ? 'SYNCED_TO_EXTERNAL_DB'
          : 'PENDING_EXTERNAL_DB'
      };

      const existingIdx = this._sessionEmployees.findIndex(
        (emp) => emp.employeeId.toUpperCase() === record.employeeId
      );

      if (this._externalTransport && typeof this._externalTransport.createEmployee === 'function') {
        const saved = await this._externalTransport.createEmployee(record);
        record.syncStatus = 'SYNCED_TO_EXTERNAL_DB';
        this._upsertLocalEmployee(saved || record, existingIdx);
      } else if (this.config && this.config.externalApiBaseUrl) {
        const res = await fetch(`${this.config.externalApiBaseUrl}/staff`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeCode: record.employeeId,
            name: record.name,
            role: record.role,
            department: record.department,
            avatarUrl: record.avatarDataUrl
          })
        });
        if (!res.ok) throw new Error(`External DB HTTP ${res.status}`);
        record.syncStatus = 'SYNCED_TO_EXTERNAL_DB';
        this._upsertLocalEmployee(record, existingIdx);
      } else {
        this._upsertLocalEmployee(record, existingIdx);
      }

      // Emit clean payload without raw huge float array cluttering preview unless inspected
      this._notify('employee.enrolled', {
        employeeId: record.employeeId,
        name: record.name,
        role: record.role,
        department: record.department,
        hasBiometricDescriptor: record.hasBiometricDescriptor,
        descriptorDimensions: record.faceDescriptor ? record.faceDescriptor.length : 0,
        enrolledAt: record.enrolledAt,
        syncStatus: record.syncStatus
      });

      return record;
    }

    /**
     * Auto-register a newly hired, trained, and onboarded participant from the
     * Hiring/Training/Onboarding module into the attendance staff directory.
     * @param {Object} onboardedPayload - { employeeId, name, role, department, avatarDataUrl?, faceDescriptor? }
     */
    async onboardStaffFromHiringModule(onboardedPayload) {
      const record = await this.saveEmployee({
        employeeId: onboardedPayload.employeeId,
        name: onboardedPayload.name,
        role: onboardedPayload.role || onboardedPayload.position || 'Staff',
        department: onboardedPayload.department || 'General Operations',
        avatarDataUrl: onboardedPayload.avatarDataUrl || '',
        faceDescriptor: onboardedPayload.faceDescriptor || null
      });
      this._notify('staff.auto_onboarded', {
        employeeId: record.employeeId,
        name: record.name,
        role: record.role,
        department: record.department,
        source: 'HIRING_ONBOARDING_MODULE',
        enrolledAt: record.enrolledAt
      });
      return record;
    }

    _upsertLocalEmployee(record, existingIdx) {
      if (existingIdx >= 0) {
        this._sessionEmployees[existingIdx] = record;
      } else {
        this._sessionEmployees.unshift(record);
      }
    }

    async removeEmployee(employeeId) {
      const normalized = String(employeeId).toUpperCase();
      if (this._externalTransport && typeof this._externalTransport.deleteEmployee === 'function') {
        await this._externalTransport.deleteEmployee(normalized);
      } else if (this.config && this.config.externalApiBaseUrl) {
        const res = await fetch(`${this.config.externalApiBaseUrl}/staff/${encodeURIComponent(normalized)}`, {
          method: 'DELETE'
        });
        if (!res.ok) throw new Error(`External DB HTTP ${res.status}`);
      }
      this._sessionEmployees = this._sessionEmployees.filter(
        (emp) => emp.employeeId.toUpperCase() !== normalized
      );
      this._notify('employee.removed', { employeeId: normalized });
    }

    async listAttendanceLogs() {
      if (this._externalTransport && typeof this._externalTransport.fetchAttendanceLogs === 'function') {
        return await this._externalTransport.fetchAttendanceLogs();
      }
      if (this.config && this.config.externalApiBaseUrl) {
        const res = await fetch(`${this.config.externalApiBaseUrl}/attendance`);
        if (!res.ok) throw new Error(`External DB HTTP ${res.status}`);
        const data = await res.json();
        const rows = Array.isArray(data) ? data : (data.attendance || []);
        const mapped = rows.map((r) => {
          const ts = r.check_in_time || new Date().toISOString();
          const dt = new Date(ts);
          return {
            eventId: `ATT-${r.id}`,
            employeeId: r.employee_code || `EMP-${r.staff_id}`,
            name: r.staff_name,
            role: r.role || 'Staff',
            department: r.department || 'Operations',
            avatarDataUrl: r.avatar_url || '',
            eventType: String(r.status || '').toLowerCase().includes('out') ? 'CHECK_OUT' : 'CHECK_IN',
            timestamp: ts,
            localTimestamp: isNaN(dt.getTime())
              ? ts
              : dt.toLocaleString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
                }),
            confidence: Number(r.confidence_score || 98.4),
            method: r.method || 'Face Recognition',
            terminalId: this.config ? this.config.terminalId : 'TERM-01',
            terminalLocation: this.config ? this.config.terminalLocation : 'Main Lobby',
            syncStatus: 'SYNCED_TO_EXTERNAL_DB'
          };
        });
        this._sessionLogs = mapped;
        return [...mapped];
      }
      return [...this._sessionLogs];
    }

    async recordAttendance(eventInput) {
      const now = new Date();
      const record = {
        eventId: `ATT-${now.getTime().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        employeeId: eventInput.employeeId,
        name: eventInput.name,
        role: eventInput.role,
        department: eventInput.department || 'General Operations',
        avatarDataUrl: eventInput.avatarDataUrl || '',
        eventType: eventInput.eventType === 'CHECK_OUT' ? 'CHECK_OUT' : 'CHECK_IN',
        timestamp: now.toISOString(),
        localTimestamp: now.toLocaleString(undefined, {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }),
        confidence: typeof eventInput.confidence === 'number' ? Number(eventInput.confidence.toFixed(1)) : 98.0,
        method: eventInput.method || 'LIVE_CAMERA',
        terminalId: this.config ? this.config.terminalId : 'TERM-01',
        terminalLocation: this.config ? this.config.terminalLocation : 'Main Lobby',
        syncStatus: this._externalTransport || (this.config && this.config.externalApiBaseUrl)
          ? 'SYNCED_TO_EXTERNAL_DB'
          : 'PENDING_EXTERNAL_DB'
      };

      if (this._externalTransport && typeof this._externalTransport.createAttendanceLog === 'function') {
        await this._externalTransport.createAttendanceLog(record);
        record.syncStatus = 'SYNCED_TO_EXTERNAL_DB';
      } else if (this.config && this.config.externalApiBaseUrl) {
        const res = await fetch(`${this.config.externalApiBaseUrl}/attendance/checkin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeCode: record.employeeId,
            staffName: record.name,
            confidenceScore: record.confidence,
            method: record.method,
            eventType: record.eventType
          })
        });
        if (!res.ok) throw new Error(`External DB HTTP ${res.status}`);
        record.syncStatus = 'SYNCED_TO_EXTERNAL_DB';
      }

      this._sessionLogs.unshift(record);

      // Emit clean payload ready for the external database module
      const exportablePayload = { ...record };
      delete exportablePayload.avatarDataUrl;
      this._notify('attendance.recorded', exportablePayload);

      return record;
    }

    exportIntegrationBundle() {
      return {
        exportedAt: new Date().toISOString(),
        sourceTerminal: this.config ? this.config.terminalId : 'TERM-01',
        integrationMode: this.getIntegrationMode(),
        note: 'Generated from transient session memory. Pipe directly into your external database module.',
        employees: this._sessionEmployees.map((emp) => ({
          employeeId: emp.employeeId,
          name: emp.name,
          role: emp.role,
          department: emp.department,
          hasBiometricDescriptor: emp.hasBiometricDescriptor,
          faceDescriptor: emp.faceDescriptor,
          enrolledAt: emp.enrolledAt
        })),
        attendanceLogs: this._sessionLogs.map((log) => ({
          eventId: log.eventId,
          employeeId: log.employeeId,
          name: log.name,
          role: log.role,
          department: log.department,
          eventType: log.eventType,
          timestamp: log.timestamp,
          confidence: log.confidence,
          method: log.method,
          terminalId: log.terminalId,
          terminalLocation: log.terminalLocation,
          syncStatus: log.syncStatus
        }))
      };
    }
  }

  global.MetaAttendance = global.MetaAttendance || {};
  global.MetaAttendance.DatabaseBridge = DatabaseBridge;
  global.MetaAttendance.databaseBridge = new DatabaseBridge(global.MetaAttendance.Config);
})(window);
