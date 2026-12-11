/**
 * Session Preview Sample Profiles & Avatars
 *
 * Purely in-memory seed records so the UI and External DB Adapter payload
 * can be demonstrated immediately. Real 128-D face embeddings are extracted
 * when enrolling via webcam or photo upload.
 */
(function (global) {
  'use strict';

  function createPortraitAvatar(initials, bgA, bgB) {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
        <defs>
          <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${bgA}" />
            <stop offset="100%" stop-color="${bgB}" />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="url(#g)" />
        <circle cx="200" cy="118" r="54" fill="rgba(255,255,255,0.22)" />
        <path d="M110 265 C110 202, 290 202, 290 265" fill="rgba(255,255,255,0.18)" />
        <text x="200" y="132" text-anchor="middle" fill="#FFFFFF"
              font-family="Montserrat, Helvetica, Arial, sans-serif"
              font-size="40" font-weight="700">${initials}</text>
      </svg>
    `.trim();
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  const SAMPLE_EMPLOYEES = [
    {
      employeeId: 'EMP-1042',
      name: 'Maya Lin',
      role: 'Staff Hardware Engineer',
      department: 'Reality Labs',
      avatarDataUrl: createPortraitAvatar('ML', '#0064E0', '#1B365D'),
      faceDescriptor: null,
      hasBiometricDescriptor: false,
      enrolledAt: new Date(Date.now() - 86400000 * 3).toISOString(),
      syncStatus: 'PENDING_EXTERNAL_DB'
    },
    {
      employeeId: 'EMP-1088',
      name: 'Arjun Patel',
      role: 'Product Design Lead',
      department: 'Workplace Systems',
      avatarDataUrl: createPortraitAvatar('AP', '#1C2B33', '#465A69'),
      faceDescriptor: null,
      hasBiometricDescriptor: false,
      enrolledAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      syncStatus: 'PENDING_EXTERNAL_DB'
    },
    {
      employeeId: 'EMP-1105',
      name: 'Elena Rostova',
      role: 'Computer Vision Researcher',
      department: 'Applied AI',
      avatarDataUrl: createPortraitAvatar('ER', '#0143B5', '#2ABBA7'),
      faceDescriptor: null,
      hasBiometricDescriptor: false,
      enrolledAt: new Date(Date.now() - 86400000).toISOString(),
      syncStatus: 'PENDING_EXTERNAL_DB'
    }
  ];

  const now = Date.now();
  const SAMPLE_LOGS = [
    {
      eventId: 'ATT-SEED-001',
      employeeId: 'EMP-1042',
      name: 'Maya Lin',
      role: 'Staff Hardware Engineer',
      department: 'Reality Labs',
      avatarDataUrl: SAMPLE_EMPLOYEES[0].avatarDataUrl,
      eventType: 'CHECK_IN',
      timestamp: new Date(now - 3600000 * 2).toISOString(),
      localTimestamp: new Date(now - 3600000 * 2).toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }),
      confidence: 98.4,
      method: 'DEMO_SIMULATION',
      terminalId: 'TERM-HQ-BLDG4-01',
      terminalLocation: 'Building 4 · Main Lobby',
      syncStatus: 'PENDING_EXTERNAL_DB'
    },
    {
      eventId: 'ATT-SEED-002',
      employeeId: 'EMP-1088',
      name: 'Arjun Patel',
      role: 'Product Design Lead',
      department: 'Workplace Systems',
      avatarDataUrl: SAMPLE_EMPLOYEES[1].avatarDataUrl,
      eventType: 'CHECK_IN',
      timestamp: new Date(now - 3600000).toISOString(),
      localTimestamp: new Date(now - 3600000).toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }),
      confidence: 97.1,
      method: 'DEMO_SIMULATION',
      terminalId: 'TERM-HQ-BLDG4-01',
      terminalLocation: 'Building 4 · Main Lobby',
      syncStatus: 'PENDING_EXTERNAL_DB'
    }
  ];

  global.MetaAttendance = global.MetaAttendance || {};
  global.MetaAttendance.SampleData = {
    SAMPLE_EMPLOYEES,
    SAMPLE_LOGS,
    createPortraitAvatar
  };
})(window);
