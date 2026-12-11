/**
 * Karobar People — Hiring, 7-Day Training & Onboarding Controller
 */
(function (global) {
  'use strict';

  const { Config, SampleData, atsService, bridge } = global.KarobarHiring;

  const state = {
    applicants: [],
    nextEmpNum: 2001
  };

  const dom = {};

  function cacheDom() {
    dom.statApplicants = document.getElementById('stat-applicants');
    dom.statTraining = document.getElementById('stat-training');
    dom.statOnboarded = document.getElementById('stat-onboarded');

    dom.geminiApiKeyInput = document.getElementById('gemini-api-key-input');
    dom.geminiModelSelect = document.getElementById('gemini-model-select');
    dom.saveAiConfigBtn = document.getElementById('save-ai-config-btn');

    dom.cvIntakeForm = document.getElementById('cv-intake-form');
    dom.appName = document.getElementById('app-name');
    dom.appPhone = document.getElementById('app-phone');
    dom.appRole = document.getElementById('app-role');
    dom.appSource = document.getElementById('app-source');
    dom.appCvFile = document.getElementById('app-cv-file');
    dom.appCvText = document.getElementById('app-cv-text');
    dom.scoreCvBtn = document.getElementById('score-cv-btn');

    dom.applicantList = document.getElementById('applicant-list');
    dom.trainingGrid = document.getElementById('training-grid');
    dom.onboardingGrid = document.getElementById('onboarding-grid');
    dom.toastStack = document.getElementById('toast-stack');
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

  function updateBridgeInspector(envelope) {
    if (!envelope) return;
    dom.bridgeEventName.textContent = envelope.event;
    dom.bridgeTargetName.textContent = `Target: ${envelope.target}`;
    dom.bridgePayloadJson.textContent = JSON.stringify(envelope, null, 2);
  }

  async function processAndScoreApplicant({ name, phone, roleApplied, source, cvText }) {
    const ats = await atsService.scoreCv({
      applicantName: name,
      roleApplied,
      cvText,
      rubric: Config.defaultRubric,
      apiKey: Config.geminiApiKey,
      model: Config.defaultGeminiModel
    });

    const applicant = {
      applicantId: `APP-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      name,
      phone: phone || 'N/A',
      roleApplied,
      source: source || 'DIRECT_WEB',
      cvText,
      atsScore: ats.atsScore,
      matchedSkills: ats.matchedSkills,
      missingSkills: ats.missingSkills,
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
      `Scored ${applicant.name}: ${applicant.atsScore}/100`,
      `Sent to Admin Website (${applicant.engine})`,
      'success'
    );
  }

  function renderAll() {
    const trainingList = state.applicants.filter(
      (a) => a.status === 'APPROVED_FOR_TRAINING' || a.status === 'TRAINING_COMPLETED'
    );
    const onboardedList = state.applicants.filter((a) => a.status === 'ONBOARDED');

    dom.statApplicants.textContent = String(state.applicants.length);
    dom.statTraining.textContent = String(trainingList.length);
    dom.statOnboarded.textContent = String(onboardedList.length);

    renderApplicants();
    renderTraining(trainingList);
    renderOnboarded(onboardedList);
  }

  function renderApplicants() {
    if (state.applicants.length === 0) {
      dom.applicantList.innerHTML = `
        <div class="dark-card">
          <p class="type-caption">No CVs submitted yet. Submit a CV or click "Simulate WhatsApp CV Batch".</p>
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

        const skillsHtml = (app.matchedSkills || [])
          .slice(0, 6)
          .map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`)
          .join('');

        return `
          <article class="applicant-card">
            <div class="applicant-card__top">
              <div>
                <h3 class="type-h3">${escapeHtml(app.name)}</h3>
                <div class="type-small" style="color: #9AA5B1; margin-top: 2px;">
                  ${escapeHtml(app.roleApplied)} · ${escapeHtml(app.source)} · ${escapeHtml(app.phone)}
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
          <p class="type-body">No candidates in training yet. Approve a candidate from Step 1 to unlock their 7-day training.</p>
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
              D${mod.day}
            </button>
          `
        ).join('');

        return `
          <article class="training-card">
            <div>
              <h3 class="type-h3">${escapeHtml(cand.name)}</h3>
              <p class="type-caption">${escapeHtml(cand.roleApplied)} · ${doneCount}/7 Days Completed</p>
            </div>
            <div class="day-checklist">${daysHtml}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              ${
                doneCount < 7
                  ? `<button type="button" class="btn btn-secondary" data-complete-all-days="${escapeHtml(cand.applicantId)}">
                      Complete All 7 Days
                    </button>`
                  : `<button type="button" class="btn btn-primary" data-onboard-final="${escapeHtml(cand.applicantId)}">
                      Admin Final Onboard → Attendance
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
          <p class="type-body">Completed trainees approved by Admin appear here and auto-register in karobar-attendance.</p>
        </div>
      `;
      return;
    }

    dom.onboardingGrid.innerHTML = list
      .map(
        (emp) => `
        <article class="surface-card surface-card--white">
          <span class="eyebrow-pill eyebrow-pill--light" style="margin-bottom: 12px;">
            Registered in Attendance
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
    dom.saveAiConfigBtn.addEventListener('click', () => {
      Config.geminiApiKey = dom.geminiApiKeyInput.value.trim();
      Config.defaultGeminiModel = dom.geminiModelSelect.value;
      showToast(
        'AI Config Updated',
        Config.geminiApiKey
          ? `Using ${Config.defaultGeminiModel}`
          : 'Using Local ATS Rubric Fallback',
        'success'
      );
    });

    dom.appCvFile.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const text = await file.text();
      dom.appCvText.value = text.slice(0, 8000);
    });

    dom.cvIntakeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = dom.appName.value.trim();
      const cvText = dom.appCvText.value.trim();
      if (!name || !cvText) return;

      dom.scoreCvBtn.disabled = true;
      dom.scoreCvBtn.textContent = 'Scoring with AI…';
      await processAndScoreApplicant({
        name,
        phone: dom.appPhone.value.trim(),
        roleApplied: dom.appRole.value.trim(),
        source: dom.appSource.value,
        cvText
      });
      dom.scoreCvBtn.disabled = false;
      dom.scoreCvBtn.textContent = 'Analyze CV with AI ATS';
      dom.cvIntakeForm.reset();
    });

    dom.applicantList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-admin-approve]');
      if (!btn) return;
      const cand = state.applicants.find((a) => a.applicantId === btn.dataset.adminApprove);
      if (cand) {
        cand.status = 'APPROVED_FOR_TRAINING';
        renderAll();
        showToast('Admin Approved', `${cand.name} moved to 7-Day Training.`, 'success');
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
          showToast('7-Day Training Done', `Completion sent to Admin Website for ${cand.name}.`, 'success');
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
            `${cand.name} (${cand.employeeId}) auto-registered in Attendance.`,
            'success'
          );
        }
      }
    });
  }

  function bootstrap() {
    cacheDom();
    bindEvents();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
