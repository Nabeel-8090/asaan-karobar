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
