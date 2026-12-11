/**
 * Karobar People — Tabbed Hiring, Training & Onboarding Controller
 */
(function (global) {
  'use strict';

  const { Config, SampleData, atsService, bridge } = global.KarobarHiring;

  const state = {
    activeTab: 'hiring',
    applicants: [],
    nextEmpNum: 2001
  };

  const dom = {};

  function cacheDom() {
    dom.tabButtons = document.querySelectorAll('[data-tab-target]');
    dom.tabPanels = {
      hiring: document.getElementById('tab-hiring'),
      training: document.getElementById('tab-training'),
      onboarding: document.getElementById('tab-onboarding')
    };
    dom.navStatsSummary = document.getElementById('nav-stats-summary');

    dom.geminiApiKeyInput = document.getElementById('gemini-api-key-input');
    dom.geminiModelSelect = document.getElementById('gemini-model-select');
    dom.adminApiUrlInput = document.getElementById('admin-api-url-input');
    dom.saveAiConfigBtn = document.getElementById('save-ai-config-btn');
    dom.syncIncomingCvsBtn = document.getElementById('sync-incoming-cvs-btn');

    dom.applicantList = document.getElementById('applicant-list');
    dom.trainingGrid = document.getElementById('training-grid');
    dom.onboardingGrid = document.getElementById('onboarding-grid');
    dom.toastStack = document.getElementById('toast-stack');
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    dom.tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tabTarget === tabName;
      btn.className = isActive ? 'btn btn-primary' : 'btn btn-secondary';
      btn.setAttribute('aria-selected', String(isActive));
    });
    Object.entries(dom.tabPanels).forEach(([key, panel]) => {
      if (panel) panel.hidden = key !== tabName;
    });
  }

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(title, message, variant = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${variant === 'success' ? 'toast--success' : ''}`;
    el.innerHTML = `
      <div class="type-caption-bold" style="color: #FFFFFF;">${escapeHtml(title)}</div>
      <div class="type-small" style="color: #CBD2D9; margin-top: 2px;">${escapeHtml(message)}</div>
    `;
    dom.toastStack.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  async function processAndScoreApplicant({ applicantId, name, phone, roleApplied, source, cvText }) {
    const ats = await atsService.scoreCv({
      applicantName: name,
      roleApplied,
      cvText,
      rubric: Config.defaultRubric,
      apiKey: Config.geminiApiKey,
      model: Config.defaultGeminiModel
    });

    const applicant = {
      applicantId: applicantId || `APP-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      name,
      phone: phone || 'N/A',
      roleApplied: roleApplied || Config.defaultRubric.targetRole,
      source: source || 'PARTNER_API',
      cvText,
      atsScore: ats.atsScore,
      experienceYears: ats.experienceYears,
      extractedSkills: ats.extractedSkills,
      matchedSkills: ats.matchedSkills,
      missingSkills: ats.missingSkills,
      strengths: ats.strengths,
      recommendation: ats.recommendation,
      summary: ats.summary,
      engine: ats.engine,
      status: 'PENDING_ADMIN_APPROVAL',
      trainingDays: [false, false, false, false, false, false, false],
      employeeId: null,
      submittedAt: new Date().toISOString()
    };

    state.applicants.push(applicant);
    state.applicants.sort((a, b) => b.atsScore - a.atsScore);

    await bridge.sendScoredApplicantToAdmin(applicant);
    renderAll();
    showToast(
      `Analyzed ${applicant.name}: ${applicant.atsScore}/100`,
      `Skills extracted via ${applicant.engine}`,
      'success'
    );
    return applicant;
  }

  function renderAll() {
    const trainingList = state.applicants.filter(
      (a) => a.status === 'APPROVED_FOR_TRAINING' || a.status === 'TRAINING_COMPLETED'
    );
    const onboardedList = state.applicants.filter((a) => a.status === 'ONBOARDED');

    dom.navStatsSummary.textContent =
      `${state.applicants.length} Screened · ${trainingList.length} Training · ${onboardedList.length} Onboarded`;

    renderApplicants();
    renderTraining(trainingList);
    renderOnboarded(onboardedList);
  }

  function renderApplicants() {
    if (state.applicants.length === 0) {
      dom.applicantList.innerHTML = `
        <div class="dark-card">
          <h3 class="type-h3">Waiting for Incoming CVs</h3>
          <p class="type-caption" style="margin-top: 6px;">
            CVs sent from your teammate's module API (or via <code>KarobarHiring.receiveCvFromApi(...)</code>)
            will be analyzed here for skills and ATS score.
          </p>
        </div>
      `;
      return;
    }

    dom.applicantList.innerHTML = state.applicants
      .map((app) => {
        const badgeClass =
          app.recommendation === 'STRONG_FIT'
            ? 'ats-badge--strong'
            : app.recommendation === 'REVIEW'
            ? 'ats-badge--review'
            : 'ats-badge--low';

        const skillsList = (app.extractedSkills && app.extractedSkills.length ? app.extractedSkills : app.matchedSkills) || [];
        const skillsHtml = skillsList
          .slice(0, 8)
          .map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`)
          .join('');

        return `
          <article class="applicant-card">
            <div class="applicant-card__top">
              <div>
                <h3 class="type-h3">${escapeHtml(app.name)}</h3>
                <div class="type-small" style="color: #9AA5B1; margin-top: 2px;">
                  ${escapeHtml(app.roleApplied)} · ${app.experienceYears || 0} yrs exp · ${escapeHtml(app.source)}
                </div>
              </div>
              <span class="ats-badge ${badgeClass}">
                ATS ${app.atsScore}/100 · ${escapeHtml(app.recommendation.replace('_', ' '))}
              </span>
            </div>

            <p class="type-caption">${escapeHtml(app.summary)}</p>
            <div class="skill-tags">${skillsHtml}</div>

            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08);">
              <span class="type-small" style="color: #9AA5B1;">
                Status: <strong>${escapeHtml(app.status)}</strong>
              </span>
              ${
                app.status === 'PENDING_ADMIN_APPROVAL'
                  ? `<button type="button" class="btn btn-primary-dark" data-admin-approve="${escapeHtml(app.applicantId)}">
                      Approve for Training
                    </button>`
                  : ''
              }
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderTraining(list) {
    if (list.length === 0) {
      dom.trainingGrid.innerHTML = `
        <div class="surface-card" style="grid-column: 1 / -1;">
          <p class="type-body">No candidates in Training yet. Approve a candidate from the Hiring tab.</p>
        </div>
      `;
      return;
    }

    dom.trainingGrid.innerHTML = list
      .map((cand) => {
        const doneCount = cand.trainingDays.filter(Boolean).length;
        const daysHtml = SampleData.TRAINING_CURRICULUM.map(
          (mod, idx) => `
            <button
              type="button"
              class="day-pill ${cand.trainingDays[idx] ? 'is-done' : ''}"
              data-toggle-day="${escapeHtml(cand.applicantId)}:${idx}"
              title="${escapeHtml(mod.title)}"
            >
              M${mod.day}
            </button>
          `
        ).join('');

        return `
          <article class="training-card">
            <div>
              <h3 class="type-h3">${escapeHtml(cand.name)}</h3>
              <p class="type-caption">${escapeHtml(cand.roleApplied)} · ${doneCount}/7 Modules Completed</p>
            </div>
            <div class="day-checklist">${daysHtml}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              ${
                doneCount < 7
                  ? `<button type="button" class="btn btn-secondary" data-complete-all-days="${escapeHtml(cand.applicantId)}">
                      Complete Training
                    </button>`
                  : `<button type="button" class="btn btn-primary" data-onboard-final="${escapeHtml(cand.applicantId)}">
                      Final Onboard → Attendance
                    </button>`
              }
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderOnboarded(list) {
    if (list.length === 0) {
      dom.onboardingGrid.innerHTML = `
        <div class="surface-card surface-card--white" style="grid-column: 1 / -1;">
          <p class="type-body">Onboarded staff appear here and auto-register in Karobar Hazri.</p>
        </div>
      `;
      return;
    }

    dom.onboardingGrid.innerHTML = list
      .map(
        (emp) => `
        <article class="surface-card surface-card--white">
          <span class="eyebrow-pill eyebrow-pill--light" style="margin-bottom: 12px;">
            Registered in Karobar Hazri
          </span>
          <h3 class="type-h3">${escapeHtml(emp.name)}</h3>
          <p class="type-caption" style="margin-top: 4px;">
            ID: <strong>${escapeHtml(emp.employeeId)}</strong> · ${escapeHtml(emp.roleApplied)}
          </p>
        </article>
      `
      )
      .join('');
  }

  function bindEvents() {
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
    });

    dom.saveAiConfigBtn.addEventListener('click', () => {
      Config.geminiApiKey = dom.geminiApiKeyInput.value.trim();
      Config.defaultGeminiModel = dom.geminiModelSelect.value;
      Config.externalAdminApiUrl = dom.adminApiUrlInput.value.trim() || null;
      showToast(
        'Configuration Saved',
        Config.geminiApiKey ? `Using ${Config.defaultGeminiModel}` : 'Using Local ATS Fallback',
        'success'
      );
    });

    dom.syncIncomingCvsBtn.addEventListener('click', async () => {
      try {
        const incoming = await bridge.fetchIncomingCvsFromApi();
        if (!incoming || incoming.length === 0) {
          showToast('No New CVs', 'Configure Teammate API URL or push via receiveCvFromApi().', 'info');
          return;
        }
        for (const cv of incoming) {
          await processAndScoreApplicant(cv);
        }
      } catch (err) {
        showToast('API Sync Error', err.message, 'info');
      }
    });

    dom.applicantList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-admin-approve]');
      if (!btn) return;
      const cand = state.applicants.find((a) => a.applicantId === btn.dataset.adminApprove);
      if (cand) {
        cand.status = 'APPROVED_FOR_TRAINING';
        renderAll();
        showToast('Approved', `${cand.name} moved to Training.`, 'success');
      }
    });

    dom.trainingGrid.addEventListener('click', async (e) => {
      const dayBtn = e.target.closest('[data-toggle-day]');
      if (dayBtn) {
        const [id, dayIdxStr] = dayBtn.dataset.toggleDay.split(':');
        const cand = state.applicants.find((a) => a.applicantId === id);
        if (cand) {
          const idx = Number(dayIdxStr);
          cand.trainingDays[idx] = !cand.trainingDays[idx];
          if (cand.trainingDays.every(Boolean)) {
            cand.status = 'TRAINING_COMPLETED';
            await bridge.notifyAdminTrainingCompleted(cand);
            showToast('Training Completed', `Notified Admin Website for ${cand.name}.`, 'success');
          }
          renderAll();
        }
        return;
      }

      const completeBtn = e.target.closest('[data-complete-all-days]');
      if (completeBtn) {
        const cand = state.applicants.find((a) => a.applicantId === completeBtn.dataset.completeAllDays);
        if (cand) {
          cand.trainingDays = [true, true, true, true, true, true, true];
          cand.status = 'TRAINING_COMPLETED';
          await bridge.notifyAdminTrainingCompleted(cand);
          renderAll();
          showToast('Training Completed', `Notified Admin Website for ${cand.name}.`, 'success');
        }
        return;
      }

      const onboardBtn = e.target.closest('[data-onboard-final]');
      if (onboardBtn) {
        const cand = state.applicants.find((a) => a.applicantId === onboardBtn.dataset.onboardFinal);
        if (cand) {
          cand.status = 'ONBOARDED';
          cand.employeeId = `EMP-${state.nextEmpNum++}`;
          await bridge.registerOnboardedStaffInAttendance(cand);
          renderAll();
          showToast(
            'Onboarded & Synced',
            `${cand.name} (${cand.employeeId}) registered in Karobar Hazri.`,
            'success'
          );
        }
      }
    });
  }

  function bootstrap() {
    cacheDom();
    bindEvents();
    switchTab('hiring');
    renderAll();

    // Public API hook for incoming CVs from partner module
    global.KarobarHiring.receiveCvFromApi = processAndScoreApplicant;
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
