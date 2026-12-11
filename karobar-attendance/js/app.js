/**
 * Karobar Hazri Attendance Application Controller
 *
 * Connects the UI, FaceRecognitionService, decoupled DatabaseBridge,
 * duplicate punch prevention, and auto-onboarding from Karobar People.
 */
(function (global) {
  'use strict';

  const { Config, databaseBridge, faceService, SampleData } = global.MetaAttendance;

  const state = {
    employees: [],
    logs: [],
    actionMode: 'CHECK_IN',
    cameraActive: false,
    autoDetectTimer: null,
    lastAutoLoggedByEmployee: new Map(),
    pendingEnrollment: {
      avatarDataUrl: '',
      faceDescriptor: null,
      hasBiometric: false
    },
    searchQuery: '',
    typeFilter: 'ALL'
  };

  const dom = {};

  function cacheDom() {
    dom.mobileMenuToggle = document.getElementById('mobile-menu-toggle');
    dom.mobileDrawer = document.getElementById('mobile-drawer');

    dom.statEnrolledCount = document.getElementById('stat-enrolled-count');
    dom.statLogsCount = document.getElementById('stat-logs-count');
    dom.statAdapterMode = document.getElementById('stat-adapter-mode');
    dom.heroEngineText = document.getElementById('hero-engine-text');
    dom.heroLatestName = document.getElementById('hero-latest-name');
    dom.heroLatestMeta = document.getElementById('hero-latest-meta');

    dom.engineStatusChip = document.getElementById('engine-status-chip');
    dom.engineStatusLabel = document.getElementById('engine-status-label');
    dom.modeCheckinBtn = document.getElementById('mode-checkin-btn');
    dom.modeCheckoutBtn = document.getElementById('mode-checkout-btn');
    dom.terminalLocationLabel = document.getElementById('terminal-location-label');

    dom.video = document.getElementById('scanner-video');
    dom.photoPreview = document.getElementById('scanner-photo-preview');
    dom.overlay = document.getElementById('scanner-overlay');
    dom.cameraIdleState = document.getElementById('camera-idle-state');
    dom.hudFeedStatus = document.getElementById('hud-feed-status');
    dom.hudClock = document.getElementById('hud-clock');
    dom.hudMatchChip = document.getElementById('hud-match-chip');

    dom.idleStartCameraBtn = document.getElementById('idle-start-camera-btn');
    dom.idleUploadPhotoBtn = document.getElementById('idle-upload-photo-btn');
    dom.toggleCameraBtn = document.getElementById('toggle-camera-btn');
    dom.manualScanBtn = document.getElementById('manual-scan-btn');
    dom.cameraCaptureEnrollBtn = document.getElementById('camera-capture-enroll-btn');
    dom.uploadVerifyBtn = document.getElementById('upload-verify-btn');
    dom.verifyPhotoInput = document.getElementById('verify-photo-input');
    dom.autoDetectToggle = document.getElementById('auto-detect-toggle');

    dom.verificationBanner = document.getElementById('verification-status-banner');
    dom.verificationStatusText = document.getElementById('verification-status-text');
    dom.verificationConfidence = document.getElementById('verification-confidence');
    dom.verifiedAvatarBox = document.getElementById('verified-avatar-box');
    dom.verifiedName = document.getElementById('verified-name');
    dom.verifiedRoleSummary = document.getElementById('verified-role-summary');
    dom.verifiedId = document.getElementById('verified-id');
    dom.verifiedRole = document.getElementById('verified-role');
    dom.verifiedDepartment = document.getElementById('verified-department');
    dom.verifiedAction = document.getElementById('verified-action');
    dom.verifiedTimestamp = document.getElementById('verified-timestamp');
    dom.verifiedSync = document.getElementById('verified-sync');

    dom.enrollmentForm = document.getElementById('enrollment-form');
    dom.empName = document.getElementById('emp-name');
    dom.empId = document.getElementById('emp-id');
    dom.empDepartment = document.getElementById('emp-department');
    dom.empRole = document.getElementById('emp-role');
    dom.errEmpName = document.getElementById('err-emp-name');
    dom.errEmpId = document.getElementById('err-emp-id');
    dom.errEmpRole = document.getElementById('err-emp-role');
    dom.errEmpFace = document.getElementById('err-emp-face');
    dom.enrollFacePreview = document.getElementById('enroll-face-preview');
    dom.enrollCaptureStatus = document.getElementById('enroll-capture-status');
    dom.enrollDescriptorStatus = document.getElementById('enroll-descriptor-status');
    dom.enrollUploadBtn = document.getElementById('enroll-upload-btn');
    dom.enrollPhotoInput = document.getElementById('enroll-photo-input');
    dom.enrollStepDetails = document.getElementById('enroll-step-details');
    dom.biometricCountSummary = document.getElementById('biometric-count-summary');
    dom.employeeRosterGrid = document.getElementById('employee-roster-grid');

    dom.feedSearchInput = document.getElementById('feed-search-input');
    dom.feedTypeFilter = document.getElementById('feed-type-filter');
    dom.exportCsvBtn = document.getElementById('export-csv-btn');
    dom.exportJsonBtn = document.getElementById('export-json-btn');
    dom.attendanceTableBody = document.getElementById('attendance-table-body');
    dom.attendanceEmptyState = document.getElementById('attendance-empty-state');
    dom.toastStack = document.getElementById('toast-stack');
  }

  let audioCtx = null;

  function getAudioContext() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playCaptureSound() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.08);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function playConfirmChime(isCheckout) {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isCheckout ? [659.25, 523.25] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.14, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.22);
    });
  }

  function speakGreeting(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.02;
      utter.pitch = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore if speech synthesis is blocked
    }
  }

  function showToast(title, message, variant = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${variant === 'success' ? 'toast--success' : variant === 'error' ? 'toast--error' : ''}`;
    toast.innerHTML = `
      <div>
        <div class="type-caption-bold" style="color: #FFFFFF;">${escapeHtml(title)}</div>
        <div class="type-small" style="color: #CBD2D9; margin-top: 2px;">${escapeHtml(message)}</div>
      </div>
    `;
    dom.toastStack.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4200);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function startClock() {
    const tick = () => {
      dom.hudClock.textContent = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    };
    tick();
    setInterval(tick, 1000);
  }

  async function initFaceEngine() {
    const result = await faceService.init();
    if (result.mode === 'NEURAL_READY') {
      dom.engineStatusLabel.textContent = '128-D Neural Engine Ready';
      dom.engineStatusChip.classList.add('hud-chip--success');
      dom.heroEngineText.textContent = '128-D Neural Face Engine Active';
    } else {
      dom.engineStatusLabel.textContent = 'Simulation Mode (Offline Fallback)';
      dom.engineStatusChip.classList.add('hud-chip--warning');
      dom.heroEngineText.textContent = 'Demo / Simulation Mode Active';
    }
  }

  async function refreshDataFromBridge() {
    state.employees = await databaseBridge.listEmployees();
    state.logs = await databaseBridge.listAttendanceLogs();
    renderStats();
    renderEmployeeRoster();
    renderAttendanceFeed();
  }

  function renderStats() {
    dom.statEnrolledCount.textContent = String(state.employees.length);
    dom.statLogsCount.textContent = String(state.logs.length);
    const mode = databaseBridge.getIntegrationMode();
    dom.statAdapterMode.textContent = mode === 'IN_MEMORY_ADAPTER_ONLY' ? 'In-Memory' : 'Connected';

    const biometricCount = state.employees.filter((e) => e.hasBiometricDescriptor).length;
    dom.biometricCountSummary.textContent =
      `${biometricCount} live 128-D biometric ${biometricCount === 1 ? 'profile' : 'profiles'} · ${state.employees.length} total in session`;

    if (state.logs.length > 0) {
      const latest = state.logs[0];
      dom.heroLatestName.textContent = latest.name;
      dom.heroLatestMeta.innerHTML = `
        <span>ID: ${escapeHtml(latest.employeeId)}</span>
        <span>·</span>
        <span>${escapeHtml(latest.role)}</span>
        <span>·</span>
        <span>${latest.eventType === 'CHECK_OUT' ? 'Checked Out' : 'Checked In'} ${escapeHtml(latest.localTimestamp)}</span>
      `;
    }
  }

  function renderEmployeeRoster() {
    dom.employeeRosterGrid.innerHTML = '';
    if (state.employees.length === 0) {
      dom.employeeRosterGrid.innerHTML = `
        <div class="surface-card" style="grid-column: 1 / -1; text-align: center;">
          <p class="type-body">No employees in session yet. Add one using the enrollment form.</p>
        </div>
      `;
      return;
    }

    for (const emp of state.employees) {
      const card = document.createElement('article');
      card.className = 'employee-card';
      card.innerHTML = `
        <div class="employee-card__media">
          <img src="${escapeHtml(emp.avatarDataUrl)}" alt="${escapeHtml(emp.name)}" loading="lazy" />
          <span class="employee-card__badge ${emp.hasBiometricDescriptor ? 'employee-card__badge--biometric' : ''}">
            ${emp.hasBiometricDescriptor ? '128-D Biometric' : 'Demo Profile'}
          </span>
        </div>
        <div class="employee-card__body">
          <h3 class="employee-card__title">${escapeHtml(emp.name)}</h3>
          <p class="employee-card__subtitle">
            ${escapeHtml(emp.employeeId)} · ${escapeHtml(emp.role)} · ${escapeHtml(emp.department)}
          </p>
          <div class="employee-card__footer">
            <button type="button" class="btn btn-ghost" data-verify-id="${escapeHtml(emp.employeeId)}">
              Log ${state.actionMode === 'CHECK_OUT' ? 'Check-Out' : 'Check-In'}
            </button>
            <button type="button" class="btn btn-ghost" style="color: var(--store-error);" data-remove-id="${escapeHtml(emp.employeeId)}">
              Remove
            </button>
          </div>
        </div>
      `;
      dom.employeeRosterGrid.appendChild(card);
    }
  }

  function renderAttendanceFeed() {
    const query = state.searchQuery.trim().toLowerCase();
    const filtered = state.logs.filter((log) => {
      if (state.typeFilter !== 'ALL' && log.eventType !== state.typeFilter) return false;
      if (!query) return true;
      return (
        log.name.toLowerCase().includes(query) ||
        log.employeeId.toLowerCase().includes(query) ||
        log.role.toLowerCase().includes(query) ||
        (log.department && log.department.toLowerCase().includes(query))
      );
    });

    dom.attendanceTableBody.innerHTML = '';
    if (filtered.length === 0) {
      dom.attendanceEmptyState.hidden = false;
      return;
    }
    dom.attendanceEmptyState.hidden = true;

    for (const log of filtered) {
      const tr = document.createElement('tr');
      const isOut = log.eventType === 'CHECK_OUT';
      const isSynced = log.syncStatus === 'SYNCED_TO_EXTERNAL_DB';
      tr.innerHTML = `
        <td>
          <div class="table-employee">
            <img class="table-avatar" src="${escapeHtml(log.avatarDataUrl || SampleData.createPortraitAvatar('ID', '#0064E0', '#1C2B33'))}" alt="${escapeHtml(log.name)}" />
            <span class="type-caption-bold">${escapeHtml(log.name)}</span>
          </div>
        </td>
        <td><code>${escapeHtml(log.employeeId)}</code></td>
        <td>
          <div class="type-caption-bold">${escapeHtml(log.role)}</div>
          <div class="type-small">${escapeHtml(log.department || 'General')}</div>
        </td>
        <td>
          <span class="status-pill ${isOut ? 'status-pill--out' : 'status-pill--in'}">
            ${isOut ? 'Check-Out' : 'Check-In'}
          </span>
        </td>
        <td>
          <div>${escapeHtml(log.localTimestamp)}</div>
          <div class="type-small">${escapeHtml(log.timestamp)}</div>
        </td>
        <td>
          <div class="type-caption-bold">${escapeHtml(log.confidence)}%</div>
          <div class="type-small">${escapeHtml(log.method)}</div>
        </td>
        <td>
          <span class="status-pill ${isSynced ? 'status-pill--synced' : 'status-pill--pending'}">
            ${isSynced ? 'Synced' : 'Pending External DB'}
          </span>
        </td>
      `;
      dom.attendanceTableBody.appendChild(tr);
    }
  }

  function updatePayloadInspector(envelope) {
    if (!envelope) return;
    dom.inspectorEventName.textContent = envelope.event;
    dom.inspectorModeTag.textContent = `Mode: ${envelope.integrationMode}`;
    dom.payloadInspectorJson.textContent = JSON.stringify(envelope, null, 2);
  }

  function setVerificationCardMatched(logRecord) {
    const isOut = logRecord.eventType === 'CHECK_OUT';
    dom.verificationBanner.className = 'status-banner status-banner--success';
    dom.verificationStatusText.textContent = isOut
      ? `Thank you, ${logRecord.name}! Check-Out Recorded`
      : `Welcome, ${logRecord.name}! Check-In Recorded`;
    dom.verificationConfidence.textContent = `${logRecord.confidence}% match`;

    dom.verifiedAvatarBox.innerHTML = `<img src="${escapeHtml(logRecord.avatarDataUrl)}" alt="${escapeHtml(logRecord.name)}" />`;
    dom.verifiedName.textContent = logRecord.name;
    dom.verifiedRoleSummary.textContent = `${logRecord.role} · ${logRecord.department}`;
    dom.verifiedId.textContent = logRecord.employeeId;
    dom.verifiedRole.textContent = logRecord.role;
    dom.verifiedDepartment.textContent = logRecord.department;
    dom.verifiedAction.textContent = logRecord.eventType === 'CHECK_OUT' ? 'Check-Out' : 'Check-In';
    dom.verifiedTimestamp.textContent = logRecord.localTimestamp;
    dom.verifiedSync.textContent =
      logRecord.syncStatus === 'SYNCED_TO_EXTERNAL_DB' ? 'Synced to DB' : 'Queued (No Local DB)';
  }

  function setVerificationCardUnknown(detailText) {
    dom.verificationBanner.className = 'status-banner status-banner--error';
    dom.verificationStatusText.textContent = 'Unrecognized Face — Access Not Logged';
    dom.verificationConfidence.textContent = 'No match';
    dom.verifiedAvatarBox.innerHTML = '<span>?</span>';
    dom.verifiedName.textContent = 'Unknown Individual';
    dom.verifiedRoleSummary.textContent = detailText || 'Face did not match any enrolled profile in session.';
    dom.verifiedId.textContent = 'UNVERIFIED';
    dom.verifiedRole.textContent = '—';
    dom.verifiedDepartment.textContent = '—';
    dom.verifiedAction.textContent = 'Rejected';
    dom.verifiedTimestamp.textContent = new Date().toLocaleTimeString();
    dom.verifiedSync.textContent = 'Not Queued';
  }

  function setVerificationCardDuplicate(employee, existingLog) {
    const actionLabel = state.actionMode === 'CHECK_OUT' ? 'Check-Out' : 'Check-In';
    dom.verificationBanner.className = 'status-banner status-banner--info';
    dom.verificationStatusText.textContent = `Duplicate Punch — Already ${actionLabel === 'Check-Out' ? 'Checked Out' : 'Checked In'}`;
    dom.verificationConfidence.textContent = 'Not Logged Again';

    dom.verifiedAvatarBox.innerHTML = `<img src="${escapeHtml(employee.avatarDataUrl)}" alt="${escapeHtml(employee.name)}" />`;
    dom.verifiedName.textContent = employee.name;
    dom.verifiedRoleSummary.textContent = `${employee.role} · ${employee.department}`;
    dom.verifiedId.textContent = employee.employeeId;
    dom.verifiedRole.textContent = employee.role;
    dom.verifiedDepartment.textContent = employee.department;
    dom.verifiedAction.textContent = `Duplicate ${actionLabel}`;
    dom.verifiedTimestamp.textContent = existingLog.localTimestamp;
    dom.verifiedSync.textContent = 'Skipped (Already Recorded)';
  }

  async function recordVerifiedEmployee(employee, confidence, method) {
    const existingLog = state.logs.find(
      (log) =>
        log.employeeId.toUpperCase() === employee.employeeId.toUpperCase() &&
        log.eventType === state.actionMode
    );

    if (existingLog) {
      setVerificationCardDuplicate(employee, existingLog);
      dom.hudMatchChip.textContent = `Duplicate Punch: ${employee.name}`;
      dom.hudMatchChip.className = 'hud-chip hud-chip--warning';
      showToast(
        'Duplicate Punch',
        `${employee.name} (${employee.employeeId}) already ${state.actionMode === 'CHECK_OUT' ? 'checked out' : 'checked in'}. Details not written twice.`,
        'info'
      );
      return;
    }

    const logRecord = await databaseBridge.recordAttendance({
      employeeId: employee.employeeId,
      name: employee.name,
      role: employee.role,
      department: employee.department,
      avatarDataUrl: employee.avatarDataUrl,
      eventType: state.actionMode,
      confidence,
      method
    });

    await refreshDataFromBridge();
    setVerificationCardMatched(logRecord);
    const isOut = logRecord.eventType === 'CHECK_OUT';
    playConfirmChime(isOut);
    speakGreeting(
      isOut
        ? `Thank you, ${logRecord.name}. Check-out recorded.`
        : `Welcome, ${logRecord.name}. Check-in recorded.`
    );
    showToast(
      isOut ? `Thank you, ${logRecord.name}!` : `Welcome, ${logRecord.name}!`,
      `${logRecord.employeeId} · ${logRecord.role} (${logRecord.confidence}%)`,
      'success'
    );
    if (isOut && method === 'LIVE_CAMERA' && state.cameraActive) {
      handleStopCamera();
    }
  }

  async function handleStartCamera() {
    try {
      dom.photoPreview.hidden = true;
      dom.video.hidden = false;
      await faceService.startWebcam(dom.video);
      state.cameraActive = true;
      dom.cameraIdleState.hidden = true;
      dom.toggleCameraBtn.textContent = 'Stop Camera';
      dom.manualScanBtn.disabled = false;
      dom.cameraCaptureEnrollBtn.disabled = false;
      dom.hudFeedStatus.textContent = 'Live Camera Feed';
      dom.hudFeedStatus.className = 'hud-chip hud-chip--success';
      startAutoDetectLoop();
    } catch (err) {
      dom.video.hidden = true;
      state.cameraActive = false;
      showToast('Camera Unavailable', err.message, 'error');
    }
  }

  function handleStopCamera() {
    stopAutoDetectLoop();
    faceService.stopWebcam(dom.video);
    faceService.clearOverlay(dom.overlay);
    state.cameraActive = false;
    dom.video.hidden = true;
    dom.photoPreview.hidden = true;
    dom.cameraIdleState.hidden = false;
    dom.toggleCameraBtn.textContent = 'Start Camera';
    dom.manualScanBtn.disabled = true;
    dom.cameraCaptureEnrollBtn.disabled = true;
    dom.hudFeedStatus.textContent = 'Camera Standby';
    dom.hudFeedStatus.className = 'hud-chip';
    dom.hudMatchChip.textContent = 'Awaiting face frame';
    dom.hudMatchChip.className = 'hud-chip';
  }

  function startAutoDetectLoop() {
    stopAutoDetectLoop();
    state.autoDetectTimer = setInterval(async () => {
      if (!state.cameraActive || dom.video.readyState < 2) return;
      await runVerificationPass(dom.video, true, true);
    }, Config.autoDetectIntervalMs);
  }

  function stopAutoDetectLoop() {
    if (state.autoDetectTimer) {
      clearInterval(state.autoDetectTimer);
      state.autoDetectTimer = null;
    }
  }

  async function runVerificationPass(sourceEl, isAuto, mirrorOverlay) {
    if (faceService.status !== 'NEURAL_READY') {
      if (!isAuto) {
        showToast(
          'Neural Models Unavailable',
          'Use the Quick Demo Simulation buttons or check network connectivity for 128-D recognition.',
          'error'
        );
      }
      return;
    }

    const detection = await faceService.detectFace(sourceEl);
    if (!detection.detected) {
      faceService.clearOverlay(dom.overlay);
      dom.hudMatchChip.textContent = 'No face in frame';
      dom.hudMatchChip.className = 'hud-chip';
      if (!isAuto) {
        showToast('No Face Detected', 'Center a clear face inside the frame and try again.', 'error');
      }
      return;
    }

    const match = faceService.matchDescriptor(detection.descriptor, state.employees);
    faceService.drawOverlay(dom.overlay, sourceEl, detection, match, {
      mirror: mirrorOverlay,
      showLandmarks: true
    });

    if (match.matched) {
      dom.hudMatchChip.textContent = `Matched: ${match.employee.name} (${match.confidence}%)`;
      dom.hudMatchChip.className = 'hud-chip hud-chip--success';

      const shouldAutoLog = !isAuto || dom.autoDetectToggle.checked;
      if (shouldAutoLog) {
        const lastTs = state.lastAutoLoggedByEmployee.get(match.employee.employeeId) || 0;
        const now = Date.now();
        if (!isAuto || now - lastTs >= Config.autoLogCooldownMs) {
          state.lastAutoLoggedByEmployee.set(match.employee.employeeId, now);
          await recordVerifiedEmployee(
            match.employee,
            match.confidence,
            sourceEl === dom.video ? 'LIVE_CAMERA' : 'PHOTO_UPLOAD'
          );
        }
      }
    } else {
      dom.hudMatchChip.textContent =
        match.reason === 'NO_BIOMETRIC_PROFILES'
          ? 'Face detected · Enroll a biometric profile first'
          : 'Unrecognized Face';
      dom.hudMatchChip.className = 'hud-chip hud-chip--error';
      if (!isAuto) {
        setVerificationCardUnknown(
          match.reason === 'NO_BIOMETRIC_PROFILES'
            ? 'No employees have a 128-D face capture yet. Enroll a photo or webcam capture below.'
            : `Closest Euclidean distance (${match.bestDistance}) exceeded match threshold (${Config.faceMatchMaxDistance}).`
        );
      }
    }
  }

  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve({ img, dataUrl: reader.result });
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleVerifyPhotoFile(file) {
    if (!file) return;
    handleStopCamera();
    try {
      const { dataUrl } = await loadImageFile(file);
      dom.photoPreview.src = dataUrl;
      dom.photoPreview.hidden = false;
      dom.cameraIdleState.hidden = true;
      dom.hudFeedStatus.textContent = 'Photo Verification Frame';
      dom.hudFeedStatus.className = 'hud-chip';
      if (typeof dom.photoPreview.decode === 'function') {
        await dom.photoPreview.decode().catch(() => {});
      }
      await new Promise((r) => requestAnimationFrame(r));
      await runVerificationPass(dom.photoPreview, false, false);
    } catch (err) {
      showToast('Photo Verification Failed', err.message, 'error');
    }
  }

  async function handleEnrollmentCameraSnap() {
    if (!state.cameraActive || dom.video.readyState < 2) {
      await handleStartCamera();
      showToast('Camera Ready', 'Position the employee in frame and click Capture Webcam again.', 'info');
      return;
    }

    const dataUrl = faceService.captureSnapshotDataUrl(dom.video, true);
    playCaptureSound();
    let descriptor = null;
    if (faceService.status === 'NEURAL_READY') {
      const det = await faceService.detectFace(dom.video);
      if (det.detected) {
        descriptor = det.descriptor;
      }
    }
    applyPendingEnrollmentPhoto(dataUrl, descriptor);
    handleStopCamera();
    const enrollSection = document.getElementById('enrollment');
    if (enrollSection) {
      enrollSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleEnrollmentPhotoFile(file) {
    if (!file) return;
    try {
      const { img, dataUrl } = await loadImageFile(file);
      let descriptor = null;
      if (faceService.status === 'NEURAL_READY') {
        const det = await faceService.detectFace(img);
        if (det.detected) {
          descriptor = det.descriptor;
        }
      }
      applyPendingEnrollmentPhoto(dataUrl, descriptor);
    } catch (err) {
      showToast('Image Error', err.message, 'error');
    }
  }

  function applyPendingEnrollmentPhoto(dataUrl, descriptor) {
    state.pendingEnrollment = {
      avatarDataUrl: dataUrl,
      faceDescriptor: descriptor,
      hasBiometric: Array.isArray(descriptor) && descriptor.length === 128
    };
    dom.enrollFacePreview.innerHTML = `<img src="${escapeHtml(dataUrl)}" alt="Pending employee portrait" />`;
    dom.errEmpFace.classList.remove('is-visible');
    dom.enrollStepDetails.hidden = false;
    dom.empName.focus();

    if (state.pendingEnrollment.hasBiometric) {
      dom.enrollCaptureStatus.textContent = '128-D Face Descriptor Extracted';
      dom.enrollDescriptorStatus.textContent = 'Ready for live webcam & photo face matching.';
      showToast('Biometric Captured', '128-D face embedding extracted successfully.', 'success');
    } else {
      dom.enrollCaptureStatus.textContent = 'Portrait Attached (No 128-D Face Detected)';
      dom.enrollDescriptorStatus.textContent =
        faceService.status === 'NEURAL_READY'
          ? 'Try a clearer front-facing photo for biometric matching.'
          : 'Saved as visual profile in Demo / Offline mode.';
    }
  }

  function clearValidationErrors() {
    [dom.empName, dom.empId, dom.empRole].forEach((el) => el.classList.remove('is-error'));
    [dom.errEmpName, dom.errEmpId, dom.errEmpRole, dom.errEmpFace].forEach((el) =>
      el.classList.remove('is-visible')
    );
  }

  async function handleEnrollmentSubmit(event) {
    event.preventDefault();
    clearValidationErrors();

    const name = dom.empName.value.trim();
    const employeeId = dom.empId.value.trim();
    const role = dom.empRole.value.trim();
    const department = dom.empDepartment.value.trim() || 'General Operations';

    let valid = true;
    if (!name) {
      dom.empName.classList.add('is-error');
      dom.errEmpName.classList.add('is-visible');
      valid = false;
    }
    if (!employeeId) {
      dom.empId.classList.add('is-error');
      dom.errEmpId.classList.add('is-visible');
      valid = false;
    }
    if (!role) {
      dom.empRole.classList.add('is-error');
      dom.errEmpRole.classList.add('is-visible');
      valid = false;
    }
    if (!state.pendingEnrollment.avatarDataUrl) {
      dom.errEmpFace.classList.add('is-visible');
      valid = false;
    }
    if (!valid) return;

    const saved = await databaseBridge.saveEmployee({
      name,
      employeeId,
      role,
      department,
      avatarDataUrl: state.pendingEnrollment.avatarDataUrl,
      faceDescriptor: state.pendingEnrollment.faceDescriptor
    });

    await refreshDataFromBridge();
    dom.enrollmentForm.reset();
    dom.enrollStepDetails.hidden = true;
    state.pendingEnrollment = { avatarDataUrl: '', faceDescriptor: null, hasBiometric: false };
    dom.enrollFacePreview.innerHTML = `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    `;
    dom.enrollCaptureStatus.textContent = 'No face snapshot attached';
    dom.enrollDescriptorStatus.textContent = 'Capture from live webcam or upload a clear front-facing photo.';

    showToast(
      `Enrolled ${saved.name}`,
      `${saved.employeeId} · Queued for external DB module`,
      'success'
    );
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportAttendanceCsv() {
    const headers = [
      'eventId',
      'employeeId',
      'name',
      'role',
      'department',
      'eventType',
      'timestamp',
      'confidence',
      'method',
      'terminalId',
      'syncStatus'
    ];
    const rows = state.logs.map((log) =>
      headers
        .map((key) => `"${String(log[key] == null ? '' : log[key]).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    downloadFile(`attendance-export-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('CSV Exported', `${state.logs.length} attendance records downloaded.`, 'success');
  }

  function exportDatabaseJson() {
    const bundle = databaseBridge.exportIntegrationBundle();
    downloadFile(
      `attendance-db-payload-${Date.now()}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json'
    );
    showToast('JSON Payload Exported', 'Ready to ingest into your external database module.', 'success');
  }

  function bindEvents() {
    dom.mobileMenuToggle.addEventListener('click', () => {
      const isOpen = dom.mobileDrawer.classList.toggle('is-open');
      dom.mobileMenuToggle.setAttribute('aria-expanded', String(isOpen));
      dom.mobileDrawer.setAttribute('aria-hidden', String(!isOpen));
    });

    dom.mobileDrawer.querySelectorAll('.mobile-drawer__link').forEach((link) => {
      link.addEventListener('click', () => {
        dom.mobileDrawer.classList.remove('is-open');
        dom.mobileMenuToggle.setAttribute('aria-expanded', 'false');
        dom.mobileDrawer.setAttribute('aria-hidden', 'true');
      });
    });

    [dom.modeCheckinBtn, dom.modeCheckoutBtn].forEach((btn) => {
      btn.addEventListener('click', () => {
        state.actionMode = btn.dataset.actionMode;
        dom.modeCheckinBtn.classList.toggle('is-active', state.actionMode === 'CHECK_IN');
        dom.modeCheckoutBtn.classList.toggle('is-active', state.actionMode === 'CHECK_OUT');
        renderEmployeeRoster();
      });
    });

    dom.idleStartCameraBtn.addEventListener('click', handleStartCamera);
    dom.toggleCameraBtn.addEventListener('click', () => {
      if (state.cameraActive) handleStopCamera();
      else handleStartCamera();
    });

    dom.manualScanBtn.addEventListener('click', async () => {
      if (state.cameraActive) {
        await runVerificationPass(dom.video, false, true);
      }
    });

    dom.idleUploadPhotoBtn.addEventListener('click', () => dom.verifyPhotoInput.click());
    dom.uploadVerifyBtn.addEventListener('click', () => dom.verifyPhotoInput.click());
    dom.verifyPhotoInput.addEventListener('change', (e) => {
      handleVerifyPhotoFile(e.target.files && e.target.files[0]);
      e.target.value = '';
    });

    dom.cameraCaptureEnrollBtn.addEventListener('click', handleEnrollmentCameraSnap);
    dom.enrollUploadBtn.addEventListener('click', () => dom.enrollPhotoInput.click());
    dom.enrollPhotoInput.addEventListener('change', (e) => {
      handleEnrollmentPhotoFile(e.target.files && e.target.files[0]);
      e.target.value = '';
    });
    dom.enrollmentForm.addEventListener('submit', handleEnrollmentSubmit);

    dom.employeeRosterGrid.addEventListener('click', async (e) => {
      const verifyBtn = e.target.closest('[data-verify-id]');
      if (verifyBtn) {
        const emp = state.employees.find((item) => item.employeeId === verifyBtn.dataset.verifyId);
        if (emp) await recordVerifiedEmployee(emp, 98.2, 'MANUAL_ROSTER_VERIFY');
        return;
      }

      const removeBtn = e.target.closest('[data-remove-id]');
      if (removeBtn) {
        const id = removeBtn.dataset.removeId;
        await databaseBridge.removeEmployee(id);
        await refreshDataFromBridge();
        showToast('Profile Removed', `${id} removed from session directory.`, 'info');
      }
    });

    dom.feedSearchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderAttendanceFeed();
    });

    dom.feedTypeFilter.addEventListener('change', (e) => {
      state.typeFilter = e.target.value;
      renderAttendanceFeed();
    });

    dom.exportCsvBtn.addEventListener('click', exportAttendanceCsv);
    dom.exportJsonBtn.addEventListener('click', exportDatabaseJson);
  }

  async function bootstrap() {
    cacheDom();
    startClock();
    dom.terminalLocationLabel.textContent = `${Config.terminalId} · ${Config.terminalLocation}`;

    bindEvents();
    await refreshDataFromBridge();
    initFaceEngine();

    if (typeof BroadcastChannel !== 'undefined') {
      const syncChannel = new BroadcastChannel('karobar_people_sync');
      syncChannel.onmessage = async (event) => {
        if (event.data && event.data.type === 'ONBOARD_STAFF' && event.data.payload) {
          await databaseBridge.onboardStaffFromHiringModule(event.data.payload);
          await refreshDataFromBridge();
          showToast(
            'Staff Auto-Onboarded',
            `${event.data.payload.name} (${event.data.payload.employeeId}) added from Hiring module.`,
            'success'
          );
        }
      };
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
