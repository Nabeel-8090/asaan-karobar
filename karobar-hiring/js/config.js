/**
 * Karobar Hiring, Training & Onboarding Configuration
 *
 * Default AI Model: gemini-3.5-flash-lite (15 RPM, 250K TPM, 500 RPD)
 * External Connections:
 *   1. Admin Website API (friend's module) -> externalAdminApiUrl
 *   2. Attendance Website (karobar-attendance) -> BroadcastChannel + attendanceApiUrl
 */
(function (global) {
  'use strict';

  const HiringConfig = {
    companyName: 'Karobar SMB',
    defaultGeminiModel: 'gemini-3.5-flash-lite',
    geminiApiKey: '',
    // Leave null for in-memory + live payload preview until friend's Admin API is wired
    externalAdminApiUrl: 'https://neon-hackathon.onrender.com/api',
    attendanceApiUrl: 'https://neon-hackathon.onrender.com/api',
    defaultRubric: {
      targetRole: 'Store & Operations Associate',
      requiredSkills: ['inventory', 'customer service', 'pos', 'whatsapp', 'excel', 'urdu', 'cash handling'],
      minYearsExperience: 1,
      passingAtsScore: 70
    }
  };

  global.KarobarHiring = global.KarobarHiring || {};
  global.KarobarHiring.Config = HiringConfig;
})(window);
