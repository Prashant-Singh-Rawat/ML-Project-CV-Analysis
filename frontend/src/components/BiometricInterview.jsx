import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  FiMic,
  FiMicOff,
  FiClock,
  FiX,
  FiCheckCircle,
  FiAlertCircle,
  FiAward,
  FiArrowRight,
  FiVideo,
  FiVideoOff,
  FiUploadCloud,
  FiCpu,
  FiEye,
  FiActivity,
} from 'react-icons/fi';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { useFaceLandmarkerMonitor } from '../hooks/useFaceLandmarkerMonitor';
import CompanySearchCombobox from './common/CompanySearchCombobox';

const DEFAULT_QUESTIONS = [
  {
    id: 1,
    category: 'Technical Deep-Dive',
    text: 'Walk me through a project on your CV where you designed or improved a backend API or ML pipeline. What tradeoffs did you make?',
    duration: 240,
    difficulty: 'Medium',
    rubric: {
      key_concepts: ['architecture', 'API', 'database', 'latency', 'tradeoffs', 'testing'],
      expected_depth: 'Explains system components, design choices, and measurable outcomes.',
      ideal_answer_points: [
        'Describes architecture and data flow clearly',
        'Explains technical tradeoffs and constraints',
        'Includes measurable results or testing strategy',
      ],
      evaluation_criteria: 'Technical clarity, depth, and ownership.',
    },
  },
  {
    id: 2,
    category: 'Problem Solving',
    text: 'Tell me about a time you had to diagnose and optimize a slow query, memory bottleneck, or frontend rendering issue.',
    duration: 240,
    difficulty: 'Hard',
    rubric: {
      key_concepts: ['profiling', 'caching', 'optimization', 'metrics', 'debugging'],
      expected_depth: 'Demonstrates structured debugging with metrics before and after optimization.',
      ideal_answer_points: [
        'Identifies bottleneck using profiling or logs',
        'Implements targeted optimization',
        'Verifies improvement with metrics',
      ],
      evaluation_criteria: 'Systematic debugging and measurable engineering impact.',
    },
  },
  {
    id: 3,
    category: 'Behavioral (STAR)',
    text: 'Describe a situation where requirements changed mid-project or teammates disagreed on an approach. How did you handle it?',
    duration: 240,
    difficulty: 'Medium',
    rubric: {
      key_concepts: ['situation', 'action', 'result', 'collaboration', 'communication'],
      expected_depth: 'Clear STAR story showing empathy, alignment, and positive outcome.',
      ideal_answer_points: [
        'Sets clear context and stakeholder perspectives',
        'Describes constructive personal actions',
        'States concrete result and lesson learned',
      ],
      evaluation_criteria: 'Communication clarity and teamwork.',
    },
  },
];

const BiometricInterview = ({
  isOpen,
  onClose,
  cvText = '',
  targetCompany = '',
  targetRole = 'Software Engineer',
  jdText = '',
  skills = [],
}) => {
  // Phase: 'setup' | 'interview' | 'results'
  const [phase, setPhase] = useState('setup');

  // Setup & Question generation state
  const [companyInput, setCompanyInput] = useState(targetCompany || '');
  const [roleInput, setRoleInput] = useState(targetRole || 'Software Engineer');
  const [customCvFile, setCustomCvFile] = useState(null);
  const [questions, setQuestions] = useState(DEFAULT_QUESTIONS);
  const [questionEngine, setQuestionEngine] = useState('default');
  const [pdfParserUsed, setPdfParserUsed] = useState(cvText ? 'dashboard_cv' : 'default');
  const [interviewRounds, setInterviewRounds] = useState([]);
  const [generatingQuestions, setGeneratingQuestions] = useState(false);

  // Interview question & answering state
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isAnswering, setIsAnswering] = useState(false);
  const [loadingEvaluation, setLoadingEvaluation] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Timers & Transcripts
  const [timeLeft, setTimeLeft] = useState(240);
  const [currentAnswer, setCurrentAnswer] = useState('');
  const [transcriptSource, setTranscriptSource] = useState('Browser Speech / Manual');
  const [questionScores, setQuestionScores] = useState([]);
  const [finalScore, setFinalScore] = useState(0);
  const [isListening, setIsListening] = useState(false);

  // Webcam & Audio MediaRefs
  const [streamActive, setStreamActive] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const streamRef = useRef(null);
  const videoElRef = useRef(null);
  const canvasRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recognitionRef = useRef(null);
  const timerRef = useRef(null);
  const isListeningRef = useRef(false);

  // Sync role & company when props change
  useEffect(() => {
    if (targetRole) setRoleInput(targetRole);
    if (targetCompany) setCompanyInput(targetCompany);
  }, [targetRole, targetCompany]);

  // Attach MediaStream reliably whenever the <video> element mounts or stream changes
  const attachVideoRef = useCallback((node) => {
    videoElRef.current = node;
    if (node && streamRef.current) {
      if (node.srcObject !== streamRef.current) {
        node.srcObject = streamRef.current;
      }
      node.play?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (videoElRef.current && streamRef.current) {
      if (videoElRef.current.srcObject !== streamRef.current) {
        videoElRef.current.srcObject = streamRef.current;
      }
      videoElRef.current.play?.().catch(() => {});
    }
  }, [streamActive, phase]);

  // MediaPipe FaceLandmarker monitoring hook
  const { modelStatus, telemetry, resetTelemetry } = useFaceLandmarkerMonitor({
    videoRef: videoElRef,
    canvasRef,
    enabled: isOpen && phase === 'interview',
    streamActive: streamActive && cameraActive,
  });

  // Stop all camera + mic tracks cleanly
  const stopMediaStreams = useCallback(() => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    isListeningRef.current = false;
    setIsListening(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setStreamActive(false);
    setCameraActive(false);
  }, []);

  // Cleanup when modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopMediaStreams();
      clearInterval(timerRef.current);
      setPhase('setup');
      setQuestionScores([]);
      setCurrentQuestionIndex(0);
      setCurrentAnswer('');
      setIsAnswering(false);
      setErrorMsg('');
      setMediaError('');
    }
    return () => {
      stopMediaStreams();
      clearInterval(timerRef.current);
    };
  }, [isOpen, stopMediaStreams]);

  // Request webcam + microphone access
  const startCameraAndMic = useCallback(async () => {
    setMediaError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMediaError('Camera/microphone APIs require localhost or HTTPS in this browser.');
      return false;
    }

    try {
      // Try video + audio first
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const hasVideo = stream.getVideoTracks().length > 0;
      setCameraActive(hasVideo);
      setStreamActive(true);
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        videoElRef.current.play?.().catch(() => {});
      }
      return true;
    } catch (err) {
      // Fallback to audio-only if webcam hardware is missing or blocked
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = audioStream;
        setCameraActive(false);
        setStreamActive(true);
        setMediaError(
          `Webcam unavailable (${err?.message || 'permission denied'}). Continuing with microphone + voice grading.`
        );
        return true;
      } catch (audioErr) {
        setMediaError(
          `Microphone & camera unavailable (${audioErr?.message || 'permission denied'}). You can still type your answers below.`
        );
        setCameraActive(false);
        setStreamActive(false);
        return false;
      }
    }
  }, []);

  // Setup Web Speech API for live captions
  useEffect(() => {
    if (!isOpen) return undefined;
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript + ' ';
          }
        }
        if (finalTranscript) {
          setCurrentAnswer((prev) => prev + finalTranscript);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed') {
          setErrorMsg('Microphone permission denied. Please allow mic access or type your answer.');
        }
      };

      recognition.onend = () => {
        if (isListeningRef.current) {
          try {
            recognition.start();
          } catch {
            // ignore
          }
        }
      };

      recognitionRef.current = recognition;
    }
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, [isOpen]);

  // Start recording audio with MediaRecorder for Whisper Large v3 Turbo
  const startRecordingAnswer = useCallback(() => {
    setErrorMsg('');
    audioChunksRef.current = [];
    isListeningRef.current = true;
    setIsListening(true);

    try {
      recognitionRef.current?.start();
    } catch {
      // ignore if already running
    }

    if (streamRef.current && streamRef.current.getAudioTracks().length > 0 && typeof MediaRecorder !== 'undefined') {
      try {
        const audioOnlyStream = new MediaRecorder(
          new MediaStream(streamRef.current.getAudioTracks()),
          MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? { mimeType: 'audio/webm;codecs=opus' }
            : undefined
        );
        audioOnlyStream.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };
        audioOnlyStream.start(500);
        mediaRecorderRef.current = audioOnlyStream;
      } catch (err) {
        console.warn('MediaRecorder start failed, using SpeechRecognition fallback:', err);
      }
    }
  }, []);

  const stopRecordingAnswer = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }

    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        resolve(null);
        return;
      }
      recorder.onstop = () => {
        if (audioChunksRef.current.length > 0) {
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          resolve(blob);
        } else {
          resolve(null);
        }
      };
      try {
        recorder.stop();
      } catch {
        resolve(null);
      }
    });
  }, []);

  // Generate tailored CV questions + rubrics (PyMuPDF + Gemini 2.5 Flash / Llama 3.3 70B) and launch webcam
  const handleStartSession = async () => {
    setGeneratingQuestions(true);
    setErrorMsg('');
    try {
      const isReady = await ensureBackendReady();
      if (isReady) {
        const fd = new FormData();
        if (customCvFile) {
          fd.append('cv_file', customCvFile);
        } else {
          fd.append('cv_text', cvText || '');
        }
        fd.append('target_role', roleInput || 'Software Engineer');
        fd.append('target_company', companyInput || '');
        fd.append('job_description', jdText || '');
        fd.append('skills', Array.isArray(skills) ? skills.join(', ') : '');
        fd.append('num_questions', '5');

        const res = await api.post('/interview/generate-questions', fd);
        if (res.data?.questions?.length) {
          setQuestions(res.data.questions);
          setQuestionEngine(res.data.engine || 'cv-rubric-local');
          setPdfParserUsed(res.data.pdf_parser || 'provided_text');
          setInterviewRounds(res.data.interview_rounds || res.data.jd_context?.interview_rounds || []);
        }
      }
    } catch (err) {
      console.warn('Falling back to default interview questions:', err);
      setQuestions(DEFAULT_QUESTIONS);
      setQuestionEngine('default-rubric');
    } finally {
      setGeneratingQuestions(false);
    }

    await startCameraAndMic();
    resetTelemetry();
    setCurrentQuestionIndex(0);
    setQuestionScores([]);
    setCurrentAnswer('');
    setIsAnswering(false);
    setTimeLeft((questions[0]?.duration) || 240);
    setPhase('interview');
  };

  // Timer countdown while answering
  useEffect(() => {
    if (isOpen && phase === 'interview' && isAnswering && timeLeft > 0) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [isOpen, phase, isAnswering, timeLeft]);

  const handleBeginAnswering = async () => {
    if (!streamActive) {
      await startCameraAndMic();
    }
    resetTelemetry();
    setIsAnswering(true);
    startRecordingAnswer();
  };

  const handleToggleListening = async () => {
    if (isListening) {
      await stopRecordingAnswer();
    } else {
      startRecordingAnswer();
    }
  };

  const handleSubmitAnswer = async () => {
    setLoadingEvaluation(true);
    setErrorMsg('');

    // 1. Stop recording & transcribe via Whisper Large v3 Turbo if audio captured
    setTranscribing(true);
    setStatusLabel('Transcribing speech with Whisper Large v3 Turbo…');
    const audioBlob = await stopRecordingAnswer();

    let finalAnswerText = currentAnswer.trim();
    let usedTranscriptSource = finalAnswerText ? 'Live Speech / Typed' : 'No response captured';

    if (audioBlob && audioBlob.size > 1500) {
      try {
        const fd = new FormData();
        fd.append('audio', audioBlob, 'answer.webm');
        const trRes = await api.post('/interview/transcribe', fd);
        if (trRes.data?.transcript && !trRes.data?.fallback_required) {
          finalAnswerText = trRes.data.transcript.trim();
          setCurrentAnswer(finalAnswerText);
          usedTranscriptSource = `${trRes.data.model} (${trRes.data.provider})`;
        }
      } catch (trErr) {
        console.warn('Whisper transcribe skipped, keeping browser transcript:', trErr);
      }
    }
    setTranscribing(false);
    setTranscriptSource(usedTranscriptSource);

    // 2. Grade answer against question rubric with Qwen 2.5/3.3 + MediaPipe telemetry
    setStatusLabel('Grading answer against rubric with Qwen / Rubric Engine…');
    const activeQ = questions[currentQuestionIndex];
    const telemetryPayload = {
      eye_contact_pct: telemetry.eyeContactPct,
      head_stability_pct: telemetry.headStabilityPct,
      face_presence_pct: telemetry.facePresencePct,
      frames_analyzed: telemetry.framesAnalyzed,
    };

    let evaluation;
    try {
      const res = await api.post('/interview/grade', {
        question: activeQ.text,
        user_answer: finalAnswerText || 'No answer provided.',
        rubric: activeQ.rubric || {},
        checkpoints: activeQ.checkpoints || activeQ.rubric?.checkpoints || [],
        cv_context: cvText || '',
        jd_context: jdText || '',
        answer_mode: 'voice',
        telemetry: telemetryPayload,
      });

      const d = res.data;
      evaluation = {
        question: activeQ.text,
        category: activeQ.category || 'Technical',
        answer: finalAnswerText || 'No answer provided.',
        transcriptSource: usedTranscriptSource,
        score: d.technical_score ?? d.score,
        classification: d.classification || ((d.score ?? 0) >= 75 ? 'Correct' : (d.score ?? 0) >= 40 ? 'Partially Correct' : 'Incorrect'),
        contentScore: d.technical_score ?? d.content_score,
        communicationScore: d.communication_score,
        biometricScore: d.biometric_score,
        rubricCoveragePct: d.rubric_coverage_pct,
        checkpointResults: d.checkpoint_results || [],
        matchedConcepts: d.matched_concepts || [],
        missingConcepts: d.missing_concepts || [],
        coveredPoints: d.covered_points || [],
        missingPoints: d.missing_points || [],
        feedback: d.improvement_advice || d.feedback,
        engine: d.engine || 'rubric-evaluator',
        telemetry: telemetryPayload,
      };
    } catch (err) {
      console.error('Interview grading error:', err);
      const wordCount = (finalAnswerText || '').split(/\s+/).filter(Boolean).length;
      const fallbackScore = wordCount > 25 ? 72 : wordCount > 8 ? 54 : 20;
      evaluation = {
        question: activeQ.text,
        category: activeQ.category || 'Technical',
        answer: finalAnswerText || 'No answer provided.',
        transcriptSource: usedTranscriptSource,
        score: fallbackScore,
        contentScore: fallbackScore,
        communicationScore: fallbackScore,
        biometricScore: telemetry.framesAnalyzed > 0 ? telemetry.eyeContactPct : null,
        rubricCoveragePct: 0,
        matchedConcepts: [],
        missingConcepts: activeQ.rubric?.key_concepts || [],
        feedback: 'Answer recorded locally while grading backend was unreachable.',
        engine: 'local-fallback',
        telemetry: telemetryPayload,
      };
    } finally {
      setLoadingEvaluation(false);
      setStatusLabel('');
    }

    const updatedScores = [...questionScores, evaluation];
    setQuestionScores(updatedScores);

    if (currentQuestionIndex < questions.length - 1) {
      const nextIdx = currentQuestionIndex + 1;
      setCurrentQuestionIndex(nextIdx);
      setCurrentAnswer('');
      setIsAnswering(false);
      setTimeLeft(questions[nextIdx]?.duration || 240);
      resetTelemetry();
    } else {
      const total = updatedScores.reduce((acc, item) => acc + Number(item.score || 0), 0);
      const avg = Math.round(total / updatedScores.length);
      setFinalScore(avg);
      try {
        localStorage.setItem(
          'tonycv_latest_interview',
          JSON.stringify({
            finalScore: avg,
            questionScores: updatedScores,
            questionEngine,
            timestamp: new Date().toISOString(),
          })
        );
      } catch {
        // ignore storage errors
      }
      stopMediaStreams();
      setPhase('results');
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!isOpen) return null;

  const currentQuestion = questions[currentQuestionIndex] || DEFAULT_QUESTIONS[0];

  return (
    <div
      className="fixed inset-0 z-[90] overflow-y-auto bg-[#101114]/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="AI Webcam Mock Interview"
    >
      <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
        <div className="relative w-full max-w-5xl rounded-3xl bg-[#FBF6EF] text-[#101114] border border-[#101114]/12 shadow-[0_28px_80px_rgba(0,0,0,0.45)] overflow-hidden">
          {/* Top Modal Header */}
          <div className="flex items-center justify-between gap-4 px-6 py-4 bg-white border-b border-[#101114]/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E7EDFF] text-[#3569F6] flex items-center justify-center shrink-0">
                <FiVideo size={19} aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#101114] leading-tight">
                  AI Webcam Mock Interview
                </h2>
                <p className="text-[11px] sm:text-xs text-[#525560]">
                  PyMuPDF CV Parser · Gemini 2.5 Flash / Llama 3.3 · MediaPipe Landmarker · Whisper v3 Turbo · Qwen Grading
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {phase === 'interview' && (
                <div className="inline-flex items-center gap-1.5 bg-[#E7EDFF] text-[#3569F6] px-3.5 py-1.5 rounded-full text-xs font-mono font-bold">
                  <FiClock size={13} aria-hidden="true" />
                  <span>{formatTime(timeLeft)}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  stopMediaStreams();
                  onClose();
                }}
                aria-label="Close mock interview"
                className="w-9 h-9 rounded-full bg-[#F5F3EF] hover:bg-red-50 hover:text-red-600 text-[#101114] flex items-center justify-center transition-colors cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>
          </div>

          {/* ── PHASE 1: SETUP & CV QUESTION GENERATION ── */}
          {phase === 'setup' && (
            <div className="p-6 sm:p-8 space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-[#101114]/10 p-6 space-y-4">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#EDE5F5] text-[#6D28D9] text-[11px] font-bold uppercase tracking-wider">
                    Step 1 · CV &amp; Rubric Generation
                  </span>
                  <h3 className="font-display text-xl font-bold text-[#101114]">
                    Tailor Questions to Your Resume
                  </h3>
                  <p className="text-xs sm:text-sm text-[#525560] leading-relaxed">
                    Your analyzed CV text is preloaded. You can also upload a fresh PDF here (extracted via <strong>PyMuPDF</strong>) to generate tailored interview questions and grading rubrics via <strong>Gemini 2.5 Flash</strong> / <strong>Llama 3.3 70B</strong>.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                        Target Company (Any Worldwide)
                      </label>
                      <CompanySearchCombobox
                        value={companyInput}
                        onChange={setCompanyInput}
                        placeholder="e.g. Stripe, Razorpay, Atlassian..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                        Target Position / Post
                      </label>
                      <input
                        type="text"
                        value={roleInput}
                        onChange={(e) => setRoleInput(e.target.value)}
                        placeholder="Type any position (e.g. SDE Intern, ML Engineer...)"
                        className="w-full bg-[#FBF6EF] border border-[#101114]/12 rounded-xl px-4 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#3569F6]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#525560] uppercase tracking-wider mb-1.5">
                      Optional: Upload Fresh CV (PDF, DOCX, or Image)
                    </label>
                    <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-dashed border-[#3569F6]/40 bg-[#E7EDFF]/25 hover:bg-[#E7EDFF]/45 cursor-pointer transition-colors">
                      <span className="flex items-center gap-2 text-xs font-semibold text-[#101114] truncate">
                        <FiUploadCloud size={16} className="text-[#3569F6] shrink-0" />
                        {customCvFile
                          ? customCvFile.name
                          : cvText
                          ? 'Using CV from your current analysis (click to replace)'
                          : 'Choose PDF, DOCX, or Resume Photo…'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={(e) => setCustomCvFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#101114]/10 p-6 space-y-4 flex flex-col justify-between">
                  <div className="space-y-4">
                    <span className="inline-block px-3 py-1 rounded-full bg-[#E3EDDF] text-[#1E7348] text-[11px] font-bold uppercase tracking-wider">
                      Step 2 · Live AI Stack
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#101114]">
                      Multimodal Evaluation Pipeline
                    </h3>
                    <ul className="space-y-3 text-xs sm:text-sm text-[#525560]">
                      <li className="flex items-start gap-2.5">
                        <FiVideo className="text-[#3569F6] mt-0.5 shrink-0" size={16} />
                        <span>
                          <strong className="text-[#101114]">MediaPipe FaceLandmarker:</strong> Monitors live webcam eye contact, head stability, and presence.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <FiMic className="text-[#6D28D9] mt-0.5 shrink-0" size={16} />
                        <span>
                          <strong className="text-[#101114]">Whisper Large v3 Turbo:</strong> Transcribes recorded spoken answers with live caption preview.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <FiCpu className="text-[#1E7348] mt-0.5 shrink-0" size={16} />
                        <span>
                          <strong className="text-[#101114]">Qwen 2.5/3.3 + Rubric Scoring:</strong> Evaluates what you said against CV-generated rubrics.
                        </span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartSession}
                    disabled={generatingQuestions}
                    className="w-full py-3.5 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white font-semibold text-sm shadow-md transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {generatingQuestions ? (
                      <>
                        <span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" />
                        <span>Generating CV Questions &amp; Rubrics…</span>
                      </>
                    ) : (
                      <>
                        <FiVideo size={16} />
                        <span>Enable Camera &amp; Start Interview</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── PHASE 2: LIVE WEBCAM INTERVIEW ── */}
          {phase === 'interview' && (
            <div className="p-5 sm:p-7 space-y-5">
              {/* Progress Bar */}
              <div>
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-[#525560] mb-2 font-semibold uppercase tracking-wider">
                  <span>
                    Question {currentQuestionIndex + 1} of {questions.length} · {currentQuestion.category || 'Interview'}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#101114]/10 text-[10px] text-[#525560] normal-case">
                      Questions: {questionEngine} ({pdfParserUsed})
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        currentQuestion.difficulty === 'Hard'
                          ? 'bg-[#F8DCC7] text-[#C2561A]'
                          : currentQuestion.difficulty === 'Medium'
                          ? 'bg-[#FAF3D3] text-[#9A6E04]'
                          : 'bg-[#E3EDDF] text-[#1E7348]'
                      }`}
                    >
                      {currentQuestion.difficulty}
                    </span>
                  </div>
                </div>
                <div className="h-2 bg-[#101114]/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#3569F6] transition-all duration-300 rounded-full"
                    style={{ width: `${((currentQuestionIndex + 1) / questions.length) * 100}%` }}
                  />
                </div>
              </div>

              {/* Split View: Webcam + MediaPipe Left | Question + Voice Transcript Right */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* LEFT: Live Webcam + MediaPipe FaceLandmarker Telemetry */}
                <div className="lg:col-span-5 flex flex-col gap-3">
                  <div className="relative aspect-video w-full rounded-2xl bg-[#101114] overflow-hidden border border-[#101114]/15 shadow-md">
                    {cameraActive ? (
                      <>
                        <video
                          ref={attachVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover scale-x-[-1]"
                        />
                        <canvas
                          ref={canvasRef}
                          className="absolute inset-0 w-full h-full pointer-events-none scale-x-[-1]"
                        />
                      </>
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-white/75 p-4 text-center space-y-2">
                        <FiVideoOff size={28} className="text-white/50" />
                        <p className="text-xs font-semibold">Camera feed inactive</p>
                        <button
                          type="button"
                          onClick={startCameraAndMic}
                          className="px-3.5 py-1.5 rounded-full bg-[#3569F6] text-white text-xs font-semibold cursor-pointer"
                        >
                          Retry Camera Access
                        </button>
                      </div>
                    )}

                    {/* Live MediaPipe Status Pill */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                      <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur text-white text-[10px] font-semibold flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            telemetry.faceDetectedNow ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        {cameraActive ? telemetry.liveHint : 'Audio / Text Mode'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-black/65 text-white/80 text-[10px] font-mono">
                        {modelStatus === 'ready' ? 'MediaPipe ON' : `MP: ${modelStatus}`}
                      </span>
                    </div>
                  </div>

                  {/* Biometric Telemetry Cards */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-white rounded-xl border border-[#101114]/8 p-3 text-center">
                      <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-[#525560] uppercase">
                        <FiEye size={11} className="text-[#3569F6]" /> Eye Contact
                      </div>
                      <div className="font-display text-lg font-extrabold text-[#101114] mt-0.5">
                        {telemetry.framesAnalyzed > 0 ? `${telemetry.eyeContactPct}%` : '—'}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl border border-[#101114]/8 p-3 text-center">
                      <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-[#525560] uppercase">
                        <FiActivity size={11} className="text-[#1E7348]" /> Stability
                      </div>
                      <div className="font-display text-lg font-extrabold text-[#101114] mt-0.5">
                        {telemetry.framesAnalyzed > 0 ? `${telemetry.headStabilityPct}%` : '—'}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl border border-[#101114]/8 p-3 text-center">
                      <div className="text-[10px] font-semibold text-[#525560] uppercase">Presence</div>
                      <div className="font-display text-lg font-extrabold text-[#101114] mt-0.5">
                        {telemetry.framesAnalyzed > 0 ? `${telemetry.facePresencePct}%` : '—'}
                      </div>
                    </div>
                  </div>

                  {mediaError && (
                    <div className="flex items-start gap-2 text-xs text-[#9A3412] bg-[#F8DCC7]/60 border border-[#C2561A]/25 rounded-xl p-2.5">
                      <FiAlertCircle size={14} className="shrink-0 mt-0.5" />
                      <span>{mediaError}</span>
                    </div>
                  )}
                </div>

                {/* RIGHT: Question Prompt & Spoken Transcript */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                  <div className="bg-white rounded-2xl border border-[#101114]/10 p-5 shadow-xs">
                    <p className="text-[#3569F6] text-xs font-bold uppercase tracking-wider mb-1.5">
                      Interview Prompt
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-[#101114] leading-snug">
                      "{currentQuestion.text}"
                    </h3>
                    {currentQuestion.rubric?.key_concepts?.length > 0 && (
                      <p className="text-[11px] text-[#787B87] mt-2">
                        Rubric focuses on: {currentQuestion.rubric.key_concepts.slice(0, 4).join(' · ')}
                      </p>
                    )}
                    {interviewRounds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {interviewRounds.map((rnd) => (
                          <span key={rnd} className="px-2 py-0.5 rounded-full bg-[#EDE5F5] text-[#6D28D9] text-[10px] font-semibold">
                            {rnd}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {!isAnswering ? (
                    <div className="flex-1 bg-white rounded-2xl border-2 border-dashed border-[#3569F6]/25 p-6 flex flex-col items-center justify-center text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#E7EDFF] text-[#3569F6] flex items-center justify-center">
                        <FiMic size={22} />
                      </div>
                      <div>
                        <h4 className="font-display font-bold text-base text-[#101114]">
                          Ready to record your answer?
                        </h4>
                        <p className="text-xs text-[#525560] mt-1 max-w-md">
                          Click Start Answer to record audio for <strong>Whisper Large v3 Turbo</strong> transcription with live captions, while MediaPipe tracks your webcam delivery.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleBeginAnswering}
                        className="px-6 py-3 rounded-full bg-[#101114] hover:bg-[#3569F6] text-white text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        <FiMic size={14} /> Start Answer Recording
                      </button>
                    </div>
                  ) : (
                    <div className="flex-1 bg-white rounded-2xl border border-[#101114]/10 p-4 flex flex-col gap-3">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-2.5 w-2.5 relative">
                            {isListening && (
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                            )}
                            <span
                              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                                isListening ? 'bg-red-500' : 'bg-slate-400'
                              }`}
                            />
                          </span>
                          <span className="text-xs font-bold text-[#101114]">
                            {isListening ? 'Recording Mic + Live Captions' : 'Recording Paused'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={handleToggleListening}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${
                            isListening
                              ? 'bg-red-50 text-red-600 border-red-200'
                              : 'bg-[#E3EDDF] text-[#1E7348] border-[#1E7348]/25'
                          }`}
                        >
                          {isListening ? (
                            <>
                              <FiMicOff size={12} /> Pause Mic
                            </>
                          ) : (
                            <>
                              <FiMic size={12} /> Resume Mic
                            </>
                          )}
                        </button>
                      </div>

                      <textarea
                        value={currentAnswer}
                        onChange={(e) => setCurrentAnswer(e.target.value)}
                        placeholder="Speak clearly — live captions appear here, and Whisper Large v3 Turbo refines your audio when you submit. You can also type or edit directly."
                        className="flex-1 w-full p-3.5 bg-[#FBF6EF]/60 rounded-xl border border-[#101114]/12 text-[#101114] placeholder-[#787B87] text-sm focus:outline-none focus:border-[#3569F6] focus:bg-white resize-none min-h-[135px]"
                      />

                      {errorMsg && (
                        <div className="flex items-center gap-2 text-red-600 text-xs bg-red-50 border border-red-200 p-2.5 rounded-xl">
                          <FiAlertCircle size={14} className="shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <span className="text-[11px] text-[#787B87]">
                          {statusLabel || `Transcript mode: ${transcriptSource}`}
                        </span>
                        <button
                          type="button"
                          onClick={handleSubmitAnswer}
                          disabled={loadingEvaluation || transcribing}
                          className="px-6 py-2.5 rounded-full bg-[#101114] hover:bg-[#3569F6] disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer shrink-0"
                        >
                          {loadingEvaluation || transcribing ? (
                            <>
                              <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full" />
                              <span>{transcribing ? 'Transcribing…' : 'Grading…'}</span>
                            </>
                          ) : (
                            <>
                              <span>
                                {currentQuestionIndex < questions.length - 1
                                  ? 'Submit & Next'
                                  : 'Finish & Grade Interview'}
                              </span>
                              <FiArrowRight size={14} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── PHASE 3: FINAL EVALUATION REPORT ── */}
          {phase === 'results' && (
            <div className="p-6 sm:p-8 max-h-[82vh] overflow-y-auto space-y-6">
              <div className="bg-white rounded-3xl border border-[#101114]/10 p-6 sm:p-8 text-center space-y-3">
                <div
                  className={`w-24 h-24 rounded-full mx-auto flex flex-col items-center justify-center border-4 ${
                    finalScore >= 75
                      ? 'bg-[#E3EDDF] border-[#1E7348]/30 text-[#1E7348]'
                      : finalScore >= 50
                      ? 'bg-[#FAF3D3] border-[#D49A1A]/30 text-[#9A6E04]'
                      : 'bg-[#F8DCC7] border-[#C2561A]/30 text-[#C2561A]'
                  }`}
                >
                  <span className="font-display text-3xl font-extrabold">{finalScore}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">/ 100</span>
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[#101114]">
                  Interview Evaluation Complete
                </h3>
                <p className="text-sm text-[#525560] max-w-xl mx-auto">
                  Scores combine what you spoke against CV-generated rubrics with your MediaPipe FaceLandmarker webcam delivery telemetry.
                </p>
              </div>

              <div className="space-y-4">
                <h4 className="font-display text-lg font-bold text-[#101114]">
                  Question-by-Question Breakdown
                </h4>
                {questionScores.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white p-5 rounded-2xl border border-[#101114]/10 space-y-3 shadow-xs"
                  >
                    <div className="flex flex-wrap justify-between items-start gap-3">
                      <div>
                        <span className="text-[#3569F6] font-bold text-xs uppercase tracking-wider">
                          Question {idx + 1} · {item.category}
                        </span>
                        <p className="font-display text-[#101114] text-base font-bold mt-1">
                          "{item.question}"
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-bold text-xs px-3 py-1 rounded-full ${
                            item.classification === 'Correct'
                              ? 'bg-[#E3EDDF] text-[#1E7348]'
                              : item.classification === 'Partially Correct'
                              ? 'bg-[#FAF3D3] text-[#9A6E04]'
                              : 'bg-[#F8DCC7] text-[#C2561A]'
                          }`}
                        >
                          {item.classification || (item.score >= 75 ? 'Correct' : item.score >= 40 ? 'Partially Correct' : 'Incorrect')}
                        </span>
                        <span className="bg-[#E7EDFF] text-[#3569F6] font-bold text-xs px-3.5 py-1.5 rounded-full">
                          Technical Score: {item.score}%
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="bg-[#F5F3EF] rounded-xl p-2.5">
                        <div className="text-[10px] text-[#525560] font-semibold">Content</div>
                        <div className="font-bold text-sm text-[#101114]">{item.contentScore}%</div>
                      </div>
                      <div className="bg-[#F5F3EF] rounded-xl p-2.5">
                        <div className="text-[10px] text-[#525560] font-semibold">Communication</div>
                        <div className="font-bold text-sm text-[#101114]">{item.communicationScore}%</div>
                      </div>
                      <div className="bg-[#F5F3EF] rounded-xl p-2.5">
                        <div className="text-[10px] text-[#525560] font-semibold">Rubric Coverage</div>
                        <div className="font-bold text-sm text-[#101114]">{item.rubricCoveragePct}%</div>
                      </div>
                      <div className="bg-[#F5F3EF] rounded-xl p-2.5">
                        <div className="text-[10px] text-[#525560] font-semibold">Webcam Delivery</div>
                        <div className="font-bold text-sm text-[#101114]">
                          {item.biometricScore != null ? `${item.biometricScore}%` : 'N/A'}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#FBF6EF] p-3.5 rounded-xl border border-[#101114]/8">
                      <p className="text-[#525560] text-[11px] font-bold uppercase mb-1">
                        What You Said ({item.transcriptSource}):
                      </p>
                      <p className="text-[#101114] text-xs italic leading-relaxed">"{item.answer}"</p>
                    </div>

                    {(item.matchedConcepts?.length > 0 || item.missingConcepts?.length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.matchedConcepts?.map((c) => (
                          <span
                            key={`m-${c}`}
                            className="px-2.5 py-0.5 rounded-full bg-[#E3EDDF] text-[#1E7348] text-[11px] font-semibold"
                          >
                            ✓ {c}
                          </span>
                        ))}
                        {item.missingConcepts?.slice(0, 4).map((c) => (
                          <span
                            key={`x-${c}`}
                            className="px-2.5 py-0.5 rounded-full bg-[#F8DCC7]/70 text-[#9A3412] text-[11px] font-semibold"
                          >
                            Missing: {c}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-start gap-2 text-xs text-[#525560]">
                      <FiAward className="text-[#6D28D9] mt-0.5 shrink-0" size={14} />
                      <div>
                        <span className="font-bold text-[#6D28D9]">Feedback: </span>
                        {item.feedback}
                      </div>
                    </div>

                    <div className="text-[10px] text-[#787B87] font-mono">
                      Graded by: {item.engine}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  stopMediaStreams();
                  onClose();
                }}
                className="w-full py-3.5 bg-[#101114] hover:bg-[#3569F6] text-white text-sm font-semibold rounded-full transition-colors flex justify-center items-center gap-2 cursor-pointer"
              >
                <FiCheckCircle size={16} /> Return to Dashboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BiometricInterview;
