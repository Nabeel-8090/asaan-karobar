/**
 * Karobar People — Hiring, Training & Onboarding Configuration
 *
 * Deployment Note:
 * Update `externalAdminApiUrl` and `attendanceApiUrl` below (or inject via
 * `window.__ENV__`) with your live Vercel / Admin API URLs.
 */
(function (global) {
  'use strict';

  const env = global.__ENV__ || {};

  const HiringConfig = {
    companyName: 'Karobar SMB',
    defaultGeminiModel: 'gemini-3.5-flash-lite',
    geminiApiKey: env.GEMINI_API_KEY || '',
    externalAdminApiUrl: env.ADMIN_API_BASE_URL || null,
    attendanceApiUrl: env.ATTENDANCE_API_BASE_URL || null,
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
