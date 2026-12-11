/**
 * Browser Face Recognition Service
 *
 * Uses @vladmandic/face-api (TinyFaceDetector + 68-Point Landmarks + 128-D FaceRecognitionNet)
 * directly in the browser for real-time webcam and photo recognition.
 * Gracefully falls back to Simulation / Demo mode if offline or if CDN weights cannot be fetched.
 */
(function (global) {
  'use strict';

  class FaceRecognitionService {
    constructor(config) {
      this.config = config;
      this.status = 'IDLE'; // IDLE | LOADING | NEURAL_READY | FALLBACK_MODE
      this.statusMessage = 'Initializing face recognition engine...';
      this._initPromise = null;
      this._activeStream = null;
    }

    async init() {
      if (this._initPromise) return this._initPromise;

      this._initPromise = (async () => {
        this.status = 'LOADING';
        this.statusMessage = 'Loading neural face detection & 128-D recognition models...';

        if (!global.faceapi) {
          this.status = 'FALLBACK_MODE';
          this.statusMessage = 'Neural library unavailable offline — running in Demo / Simulation mode.';
          return { ready: false, mode: this.status };
        }

        try {
          const modelUrl = this.config.faceModelCdnUrl;
          await Promise.all([
            global.faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
            global.faceapi.nets.faceLandmark68Net.loadFromUri(modelUrl),
            global.faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl)
          ]);
          this.status = 'NEURAL_READY';
          this.statusMessage = '128-D Neural Face Engine active (TinyFaceDetector + Landmark68).';
          return { ready: true, mode: this.status };
        } catch (err) {
          console.warn('[FaceRecognitionService] Model load failed, switching to fallback:', err);
          this.status = 'FALLBACK_MODE';
          this.statusMessage = 'Could not load remote model weights — Demo / Simulation mode active.';
          return { ready: false, mode: this.status };
        }
      })();

      return this._initPromise;
    }

    async startWebcam(videoElement) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access requires HTTPS or http://localhost in a modern browser.');
      }
      this.stopWebcam(videoElement);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      this._activeStream = stream;
      videoElement.srcObject = stream;
      await videoElement.play();
      return stream;
    }

    stopWebcam(videoElement) {
      if (this._activeStream) {
        this._activeStream.getTracks().forEach((track) => track.stop());
        this._activeStream = null;
      }
      if (videoElement) {
        videoElement.srcObject = null;
      }
    }

    captureSnapshotDataUrl(sourceElement, mirrorHorizontal = false) {
      const width = sourceElement.videoWidth || sourceElement.naturalWidth || 640;
      const height = sourceElement.videoHeight || sourceElement.naturalHeight || 480;
      const targetW = 480;
      const targetH = Math.round((height / width) * targetW) || 360;

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');

      if (mirrorHorizontal) {
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(sourceElement, 0, 0, targetW, targetH);
      return canvas.toDataURL('image/jpeg', 0.88);
    }

    async detectFace(mediaElement) {
      if (this.status !== 'NEURAL_READY' || !global.faceapi) {
        return { detected: false, reason: 'FALLBACK_MODE' };
      }

      const options = new global.faceapi.TinyFaceDetectorOptions({
        inputSize: 320,
        scoreThreshold: 0.45
      });

      const result = await global.faceapi
        .detectSingleFace(mediaElement, options)
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (!result) {
        return { detected: false, reason: 'NO_FACE_IN_FRAME' };
      }

      return {
        detected: true,
        box: result.detection.box,
        score: result.detection.score,
        landmarks: result.landmarks.positions,
        descriptor: Array.from(result.descriptor)
      };
    }

    euclideanDistance(vecA, vecB) {
      if (!vecA || !vecB || vecA.length !== vecB.length) return Infinity;
      let sum = 0;
      for (let i = 0; i < vecA.length; i++) {
        const diff = vecA[i] - vecB[i];
        sum += diff * diff;
      }
      return Math.sqrt(sum);
    }

    matchDescriptor(queryDescriptor, employees, maxDistance) {
      const threshold = typeof maxDistance === 'number'
        ? maxDistance
        : this.config.faceMatchMaxDistance;

      const biometricRoster = (employees || []).filter(
        (emp) => Array.isArray(emp.faceDescriptor) && emp.faceDescriptor.length === 128
      );

      if (!queryDescriptor || biometricRoster.length === 0) {
        return {
          matched: false,
          reason: biometricRoster.length === 0 ? 'NO_BIOMETRIC_PROFILES' : 'NO_DESCRIPTOR',
          bestDistance: null,
          confidence: 0,
          employee: null
        };
      }

      let bestEmployee = null;
      let bestDistance = Infinity;

      for (const emp of biometricRoster) {
        const dist = this.euclideanDistance(queryDescriptor, emp.faceDescriptor);
        if (dist < bestDistance) {
          bestDistance = dist;
          bestEmployee = emp;
        }
      }

      if (bestEmployee && bestDistance <= threshold) {
        const confidence = Math.max(
          55,
          Math.min(99.8, Number(((1 - bestDistance * 0.55) * 100).toFixed(1)))
        );
        return {
          matched: true,
          employee: bestEmployee,
          bestDistance: Number(bestDistance.toFixed(4)),
          confidence
        };
      }

      return {
        matched: false,
        reason: 'UNKNOWN_FACE',
        bestDistance: Number(bestDistance.toFixed(4)),
        confidence: 0,
        employee: null
      };
    }

    drawOverlay(canvasEl, sourceEl, detection, matchResult, options = {}) {
      const ctx = canvasEl.getContext('2d');
      const displayW = canvasEl.clientWidth || 640;
      const displayH = canvasEl.clientHeight || 400;

      if (canvasEl.width !== displayW || canvasEl.height !== displayH) {
        canvasEl.width = displayW;
        canvasEl.height = displayH;
      }

      ctx.clearRect(0, 0, displayW, displayH);
      if (!detection || !detection.detected || !detection.box) return;

      const srcW = sourceEl.videoWidth || sourceEl.naturalWidth || displayW;
      const srcH = sourceEl.videoHeight || sourceEl.naturalHeight || displayH;

      // Match CSS object-fit: cover scaling
      const scale = Math.max(displayW / srcW, displayH / srcH);
      const renderedW = srcW * scale;
      const renderedH = srcH * scale;
      const offsetX = (displayW - renderedW) / 2;
      const offsetY = (displayH - renderedH) / 2;

      const mirror = Boolean(options.mirror);
      const box = detection.box;
      const boxW = box.width * scale;
      const boxH = box.height * scale;
      const rawX = box.x * scale + offsetX;
      const boxX = mirror ? displayW - (rawX + boxW) : rawX;
      const boxY = box.y * scale + offsetY;

      const isMatch = matchResult && matchResult.matched;
      const color = isMatch ? '#31A24C' : '#47A5FA';

      // Draw smooth rounded detection frame
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      this._roundRect(ctx, boxX, boxY, boxW, boxH, 16);
      ctx.stroke();

      // Draw optional 68-point facial landmarks
      if (options.showLandmarks && Array.isArray(detection.landmarks)) {
        ctx.fillStyle = isMatch ? 'rgba(110, 231, 135, 0.85)' : 'rgba(71, 165, 250, 0.85)';
        for (const pt of detection.landmarks) {
          const rawPtX = pt.x * scale + offsetX;
          const ptX = mirror ? displayW - rawPtX : rawPtX;
          const ptY = pt.y * scale + offsetY;
          ctx.beginPath();
          ctx.arc(ptX, ptY, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Label pill above detection box
      const labelText = isMatch
        ? `${matchResult.employee.name} · ${matchResult.confidence}%`
        : 'Face Detected — Ready';

      ctx.font = '700 13px Montserrat, Helvetica, Arial, sans-serif';
      const textWidth = ctx.measureText(labelText).width;
      const pillW = textWidth + 24;
      const pillH = 28;
      const pillX = Math.max(8, Math.min(displayW - pillW - 8, boxX));
      const pillY = Math.max(8, boxY - pillH - 8);

      ctx.fillStyle = isMatch ? 'rgba(0, 125, 30, 0.92)' : 'rgba(0, 100, 224, 0.92)';
      this._roundRect(ctx, pillX, pillY, pillW, pillH, 14);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(labelText, pillX + 12, pillY + 18);
    }

    clearOverlay(canvasEl) {
      if (!canvasEl) return;
      const ctx = canvasEl.getContext('2d');
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }
  }

  global.MetaAttendance = global.MetaAttendance || {};
  global.MetaAttendance.FaceRecognitionService = FaceRecognitionService;
  global.MetaAttendance.faceService = new FaceRecognitionService(global.MetaAttendance.Config);
})(window);
