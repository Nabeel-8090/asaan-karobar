/**
 * Admin Website & Attendance Website Integration Bridge
 *
 * Connection 1: Hiring -> Admin Website (scored CVs & AI recommendations)
 * Connection 2: Training -> Admin Website (7-day training completion notification)
 * Connection 3: Onboarding -> Attendance Website (auto-register staff in karobar-attendance)
 */
(function (global) {
  'use strict';

  class AdminAndAttendanceBridge {
    constructor(config) {
      this.config = config;
      this._listeners = new Set();
      this._channel = typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('karobar_people_sync')
        : null;
    }

    subscribe(fn) {
      this._listeners.add(fn);
      return () => this._listeners.delete(fn);
    }

    async fetchIncomingCvsFromApi() {
      if (!this.config.externalAdminApiUrl) {
        return [];
      }
      const res = await fetch(`${this.config.externalAdminApiUrl}/hiring/incoming-cvs`);
      if (!res.ok) throw new Error(`Incoming CV API HTTP ${res.status}`);
      return await res.json();
    }

    _emit(event, payload) {
      const envelope = {
        schemaVersion: '1.0.0',
        event,
        emittedAt: new Date().toISOString(),
        target: event === 'staff.auto_onboarded_to_attendance' ? 'karobar-attendance' : 'admin-website',
        payload
      };
      this._listeners.forEach((fn) => fn(envelope));
      return envelope;
    }

    async sendScoredApplicantToAdmin(applicant) {
      const payload = {
        applicantId: applicant.applicantId,
        name: applicant.name,
        phone: applicant.phone,
        source: applicant.source,
        roleApplied: applicant.roleApplied,
        atsScore: applicant.atsScore,
        recommendation: applicant.recommendation,
        matchedSkills: applicant.matchedSkills,
        summary: applicant.summary,
        status: applicant.status,
        submittedAt: applicant.submittedAt
      };
      if (this.config.externalAdminApiUrl) {
        await fetch(`${this.config.externalAdminApiUrl}/hiring/applicants`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).catch(() => {});
      }
      return this._emit('hiring.applicant_scored', payload);
    }

    async notifyAdminTrainingCompleted(candidate) {
      const payload = {
        applicantId: candidate.applicantId,
        name: candidate.name,
        roleApplied: candidate.roleApplied,
        trainingDaysCompleted: 7,
        completedAt: new Date().toISOString(),
        status: 'TRAINING_COMPLETED_PENDING_ONBOARD'
      };
      if (this.config.externalAdminApiUrl) {
        await fetch(`${this.config.externalAdminApiUrl}/training/completed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).catch(() => {});
      }
      return this._emit('training.completed', payload);
    }

    async registerOnboardedStaffInAttendance(candidate) {
      const staffPayload = {
        employeeId: candidate.employeeId,
        name: candidate.name,
        role: candidate.roleApplied,
        department: candidate.department || 'Operations',
        source: 'HIRING_ONBOARDING_MODULE',
        onboardedAt: new Date().toISOString()
      };

      if (this._channel) {
        this._channel.postMessage({ type: 'ONBOARD_STAFF', payload: staffPayload });
      }

      if (this.config.attendanceApiUrl) {
        await fetch(`${this.config.attendanceApiUrl}/employees`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(staffPayload)
        }).catch(() => {});
      }

      return this._emit('staff.auto_onboarded_to_attendance', staffPayload);
    }
  }

  global.KarobarHiring = global.KarobarHiring || {};
  global.KarobarHiring.bridge = new AdminAndAttendanceBridge(global.KarobarHiring.Config);
})(window);
