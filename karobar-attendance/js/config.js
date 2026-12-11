/**
 * Application Configuration — Karobar Hazri Face Attendance Terminal
 *
 * Deployment Note:
 * Update `externalApiBaseUrl` below (or inject via `window.__ENV__.ADMIN_API_BASE_URL`)
 * with your teammate's live Admin & Database API URL after deploying.
 */
(function (global) {
  'use strict';

  const env = global.__ENV__ || {};

  const AppConfig = {
    terminalId: 'TERM-HQ-BLDG4-01',
    terminalLocation: 'Building 4 · Main Lobby',
    // Leave null to run in pure in-memory adapter mode until the external DB module is connected.
    externalApiBaseUrl: 'https://neon-hackathon.onrender.com/api',
    // Face recognition thresholds (Euclidean distance for 128-D descriptors: lower = stricter match)
    faceMatchMaxDistance: 0.52,
    autoDetectIntervalMs: 900,
    autoLogCooldownMs: 8000,
    faceModelCdnUrl: 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/model/'
  };

  global.MetaAttendance = global.MetaAttendance || {};
  global.MetaAttendance.Config = AppConfig;
})(window);
