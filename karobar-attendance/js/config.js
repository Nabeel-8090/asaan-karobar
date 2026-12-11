/**
 * Application Configuration — Karobar Hazri Face Attendance Terminal
 *
 * Integration Note:
 * This frontend module intentionally contains NO internal database.
 * Configure `externalApiBaseUrl` or attach a custom transport via
 * `window.MetaAttendance.databaseBridge.attachTransport(...)` when integrating
 * with your separate Admin database module.
 */
(function (global) {
  'use strict';

  const AppConfig = {
    terminalId: 'TERM-HQ-BLDG4-01',
    terminalLocation: 'Building 4 · Main Lobby',
    // Leave null to run in pure in-memory adapter mode until the external DB module is connected.
    externalApiBaseUrl: 'https://neon-hackathon.onrender.com/api',
    // Face recognition thresholds (Euclidean distance for 128-D descriptors: lower = stricter match)
    faceMatchMaxDistance: 0.52,
    autoDetectIntervalMs: 900,
    autoLogCooldownMs: 8000,
    // CDN URL for @vladmandic/face-api model weights (gracefully falls back if offline)
    faceModelCdnUrl: 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/model/'
  };

  global.MetaAttendance = global.MetaAttendance || {};
  global.MetaAttendance.Config = AppConfig;
})(window);
