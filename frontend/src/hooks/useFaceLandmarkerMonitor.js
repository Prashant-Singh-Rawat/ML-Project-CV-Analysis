import { useState, useEffect, useRef, useCallback } from 'react';

const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const INITIAL_TELEMETRY = {
  eyeContactPct: 0,
  headStabilityPct: 0,
  facePresencePct: 0,
  framesAnalyzed: 0,
  faceDetectedNow: false,
  liveHint: 'Initializing MediaPipe Face Landmarker…',
};

/**
 * Real-time webcam monitor powered by MediaPipe FaceLandmarker.
 * Tracks face presence, eye-contact alignment, and head posture stability
 * at ~5 FPS with zero blocking on the main UI thread.
 */
export function useFaceLandmarkerMonitor({ videoRef, canvasRef, enabled, streamActive }) {
  const [modelStatus, setModelStatus] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'unavailable'
  const [telemetry, setTelemetry] = useState(INITIAL_TELEMETRY);

  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);
  const lastSampleTimeRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);

  const statsRef = useRef({
    totalFrames: 0,
    faceFrames: 0,
    eyeContactSum: 0,
    stabilitySum: 0,
    prevNose: null,
  });

  const resetTelemetry = useCallback(() => {
    statsRef.current = {
      totalFrames: 0,
      faceFrames: 0,
      eyeContactSum: 0,
      stabilitySum: 0,
      prevNose: null,
    };
    setTelemetry({
      ...INITIAL_TELEMETRY,
      liveHint:
        modelStatus === 'ready'
          ? 'Tracking face landmarks…'
          : modelStatus === 'unavailable'
          ? 'Camera active (MediaPipe offline)'
          : 'Initializing MediaPipe Face Landmarker…',
    });
  }, [modelStatus]);

  // Lazy-load MediaPipe FaceLandmarker when interview opens
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;

    (async () => {
      if (landmarkerRef.current) {
        setModelStatus('ready');
        return;
      }
      setModelStatus('loading');
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const { FilesetResolver, FaceLandmarker } = vision;
        const base = import.meta.env.BASE_URL || '/';
        const wasmPath = `${base.replace(/\/$/, '')}/mediapipe/wasm`;

        let filesetResolver;
        try {
          filesetResolver = await FilesetResolver.forVisionTasks(wasmPath);
        } catch {
          filesetResolver = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm'
          );
        }

        let instance;
        try {
          instance = await FaceLandmarker.createFromOptions(filesetResolver, {
            baseOptions: {
              modelAssetPath: FACE_LANDMARKER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
          });
        } catch {
          // Fallback to CPU delegate if WebGL GPU delegate isn't available
          instance = await FaceLandmarker.createFromOptions(filesetResolver, {
            baseOptions: {
              modelAssetPath: FACE_LANDMARKER_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
          });
        }

        if (cancelled) {
          instance?.close?.();
          return;
        }
        landmarkerRef.current = instance;
        setModelStatus('ready');
      } catch (err) {
        console.warn('[MediaPipe] FaceLandmarker unavailable, continuing with webcam only:', err);
        if (!cancelled) {
          setModelStatus('unavailable');
          setTelemetry((prev) => ({
            ...prev,
            liveHint: 'Camera active (MediaPipe model offline)',
          }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  // Run detection loop when camera stream is active
  useEffect(() => {
    if (!enabled || !streamActive) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return undefined;
    }

    const tick = (now) => {
      rafRef.current = requestAnimationFrame(tick);

      const video = videoRef.current;
      const canvas = canvasRef?.current;
      const landmarker = landmarkerRef.current;

      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      // Throttle to ~5 FPS (200ms) for smooth performance
      if (now - lastSampleTimeRef.current < 200) return;
      lastSampleTimeRef.current = now;

      if (!landmarker || modelStatus !== 'ready') return;
      if (video.currentTime === lastVideoTimeRef.current) return;
      lastVideoTimeRef.current = video.currentTime;

      try {
        const result = landmarker.detectForVideo(video, now);
        const landmarks = result?.faceLandmarks?.[0];
        const stats = statsRef.current;
        stats.totalFrames += 1;

        // Draw subtle overlay on canvas if mounted
        if (canvas) {
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (landmarks) {
              // Draw key tracking points (eyes, nose bridge, cheeks) subtly
              const keyIndices = [1, 33, 133, 362, 263, 61, 291, 10, 152];
              ctx.fillStyle = 'rgba(53, 105, 246, 0.85)';
              for (const idx of keyIndices) {
                const pt = landmarks[idx];
                if (!pt) continue;
                ctx.beginPath();
                ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 3, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }

        if (landmarks) {
          stats.faceFrames += 1;
          const nose = landmarks[1];
          const leftOuter = landmarks[33];
          const rightOuter = landmarks[263];

          // Symmetry-based yaw + centering check for eye contact
          const eyeMidX = (leftOuter.x + rightOuter.x) / 2;
          const eyeMidY = (leftOuter.y + rightOuter.y) / 2;
          const eyeSpan = Math.max(0.05, Math.hypot(rightOuter.x - leftOuter.x, rightOuter.y - leftOuter.y));

          const yawOffset = Math.abs(nose.x - eyeMidX) / eyeSpan;
          const pitchOffset = Math.abs(nose.y - (eyeMidY + eyeSpan * 0.35)) / eyeSpan;
          const centerOffset = Math.hypot(eyeMidX - 0.5, eyeMidY - 0.45);

          const frameEyeScore = Math.max(
            0,
            Math.min(100, 100 - yawOffset * 115 - pitchOffset * 70 - centerOffset * 45)
          );
          stats.eyeContactSum += frameEyeScore;

          // Head movement stability relative to previous sample
          let frameStability = 94;
          if (stats.prevNose) {
            const delta = Math.hypot(nose.x - stats.prevNose.x, nose.y - stats.prevNose.y) / eyeSpan;
            frameStability = Math.max(20, Math.min(100, 100 - delta * 260));
          }
          stats.prevNose = { x: nose.x, y: nose.y };
          stats.stabilitySum += frameStability;

          const presencePct = Math.round((stats.faceFrames / stats.totalFrames) * 100);
          const eyePct = Math.round(stats.eyeContactSum / stats.faceFrames);
          const stabilityPct = Math.round(stats.stabilitySum / stats.faceFrames);

          setTelemetry({
            eyeContactPct: eyePct,
            headStabilityPct: stabilityPct,
            facePresencePct: presencePct,
            framesAnalyzed: stats.totalFrames,
            faceDetectedNow: true,
            liveHint: frameEyeScore >= 65 ? 'Strong eye contact & framing' : 'Look toward the camera lens',
          });
        } else {
          const presencePct = Math.round((stats.faceFrames / stats.totalFrames) * 100);
          const eyePct = stats.faceFrames > 0 ? Math.round(stats.eyeContactSum / stats.faceFrames) : 0;
          const stabilityPct = stats.faceFrames > 0 ? Math.round(stats.stabilitySum / stats.faceFrames) : 0;

          setTelemetry({
            eyeContactPct: eyePct,
            headStabilityPct: stabilityPct,
            facePresencePct: presencePct,
            framesAnalyzed: stats.totalFrames,
            faceDetectedNow: false,
            liveHint: 'Face not centered — move into camera view',
          });
        }
      } catch {
        // Ignore transient video frame errors
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [enabled, streamActive, modelStatus, videoRef, canvasRef]);

  // Dispose FaceLandmarker on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try {
        landmarkerRef.current?.close?.();
      } catch {
        // ignore
      }
      landmarkerRef.current = null;
    };
  }, []);

  return {
    modelStatus,
    telemetry,
    resetTelemetry,
  };
}
