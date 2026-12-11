/**
 * AI ATS Scoring Service
 *
 * Uses Gemini 3.5 Flash Lite (15 RPM, 250K TPM, 500 RPD) when an API key is provided.
 * Automatically falls back to a local deterministic ATS rubric scorer if no key is set.
 * Note: Per Hackathon Rule #3, AI only scores and recommends — Admin always approves/rejects.
 */
(function (global) {
  'use strict';

  class AtsScoringService {
    constructor(config) {
      this.config = config;
    }

    async scoreCv({ applicantName, roleApplied, cvText, rubric, apiKey, model }) {
      const activeKey = (apiKey || this.config.geminiApiKey || '').trim();
      const activeModel = model || this.config.defaultGeminiModel || 'gemini-3.5-flash-lite';

      if (activeKey) {
        try {
          return await this._scoreWithGemini({
            applicantName,
            roleApplied,
            cvText,
            rubric,
            apiKey: activeKey,
            model: activeModel
          });
        } catch (err) {
          console.warn('[AtsScoringService] Gemini API failed, using local ATS fallback:', err);
        }
      }

      return this._scoreLocally({ applicantName, roleApplied, cvText, rubric });
    }

    async _scoreWithGemini({ applicantName, roleApplied, cvText, rubric, apiKey, model }) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const prompt = [
        'You are an ATS (Applicant Tracking System) evaluator for a Pakistani SMB.',
        `Target Role: ${rubric.targetRole}`,
        `Required Skills: ${rubric.requiredSkills.join(', ')}`,
        `Passing ATS Score: ${rubric.passingAtsScore}/100`,
        `Applicant Name: ${applicantName}`,
        `Applied Role: ${roleApplied}`,
        'CV Content:',
        cvText.slice(0, 6000),
        '',
        'Return ONLY valid JSON with keys:',
        '{ "atsScore": number (0-100), "matchedSkills": string[], "missingSkills": string[], "recommendation": "STRONG_FIT" | "REVIEW" | "LOW_FIT", "summary": string (max 2 sentences) }'
      ].join('\n');

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json'
          }
        })
      });

      if (!res.ok) {
        throw new Error(`Gemini HTTP ${res.status}`);
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(rawText);

      const score = Math.max(0, Math.min(100, Math.round(Number(parsed.atsScore) || 0)));
      return {
        atsScore: score,
        matchedSkills: Array.isArray(parsed.matchedSkills) ? parsed.matchedSkills : [],
        missingSkills: Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [],
        recommendation: parsed.recommendation || (score >= rubric.passingAtsScore ? 'STRONG_FIT' : score >= 50 ? 'REVIEW' : 'LOW_FIT'),
        summary: parsed.summary || 'Evaluated against company ATS rubric.',
        engine: `Gemini (${model})`
      };
    }

    _scoreLocally({ roleApplied, cvText, rubric }) {
      const normalized = (cvText || '').toLowerCase();
      const skills = rubric.requiredSkills || [];
      const matchedSkills = skills.filter((s) => normalized.includes(s.toLowerCase()));
      const missingSkills = skills.filter((s) => !normalized.includes(s.toLowerCase()));

      const skillRatio = skills.length > 0 ? matchedSkills.length / skills.length : 0.5;
      const expMatch = normalized.match(/(\d+)\s*\+?\s*(year|yr)/i);
      const years = expMatch ? parseInt(expMatch[1], 10) : 0;
      const expBonus = Math.min(20, years * 8);
      const roleBonus = roleApplied && normalized.includes(roleApplied.toLowerCase().split(' ')[0]) ? 10 : 5;

      const atsScore = Math.max(25, Math.min(98, Math.round(skillRatio * 70 + expBonus + roleBonus)));
      const recommendation =
        atsScore >= rubric.passingAtsScore ? 'STRONG_FIT' : atsScore >= 50 ? 'REVIEW' : 'LOW_FIT';

      return {
        atsScore,
        matchedSkills,
        missingSkills,
        recommendation,
        summary: `Matched ${matchedSkills.length}/${skills.length} required skills${years ? ` with ${years}+ yrs experience` : ''}. Pending Admin approval.`,
        engine: 'Local ATS Rubric Engine'
      };
    }
  }

  global.KarobarHiring = global.KarobarHiring || {};
  global.KarobarHiring.AtsScoringService = AtsScoringService;
  global.KarobarHiring.atsService = new AtsScoringService(global.KarobarHiring.Config);
})(window);
