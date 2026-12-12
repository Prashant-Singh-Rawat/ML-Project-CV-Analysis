import React, { useState, useRef, useCallback, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FiVideo,
  FiVideoOff,
  FiMic,
  FiMicOff,
  FiCode,
  FiFileText,
  FiCheckCircle,
  FiAlertCircle,
  FiUploadCloud,
  FiEye,
  FiActivity,
  FiCompass,
} from 'react-icons/fi';
import api from '../services/api';
import { ensureBackendReady } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import { useFaceLandmarkerMonitor } from '../hooks/useFaceLandmarkerMonitor';
import EditorialPageHeader from '../components/layout/EditorialPageHeader';
import CompanySearchCombobox from '../components/common/CompanySearchCombobox';

const STAGES = ['technical', 'hr', 'behavioral'];
const ANSWER_MODES = [
  { id: 'text', label: 'Text', icon: FiFileText },
  { id: 'voice', label: 'Voice', icon: FiMic },
  { id: 'code', label: 'Code', icon: FiCode },
];

export default function InterviewSimulatorPage() {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [stage, setStage] = useState('technical');
  const [cvFile, setCvFile] = useState(null);
  const [cvText, setCvText] = useState('');
  const [jdText, setJdText] = useState('');
  const [jdMeta, setJdMeta] = useState(null);
  const [fetchingJd, setFetchingJd] = useState(false);

  // Dynamic open / recommended positions for selected company + CV
  const [discoveredPositions, setDiscoveredPositions] = useState([]);
  const [discoverSource, setDiscoverSource] = useState('');
  const [discoveringPositions, setDiscoveringPositions] = useState(false);

  const [question, setQuestion] = useState('');
  const [checkpoints, setCheckpoints] = useState([]);
  const [questionMeta, setQuestionMeta] = useState(null);
  const [interviewRounds, setInterviewRounds] = useState([]);
  const [answerMode, setAnswerMode] = useState('text');
  const [answer, setAnswer] = useState('');
  const [evaluation, setEvaluation] = useState(null);
  const [loadingQ, setLoadingQ] = useState(false);
  const [loadingE, setLoadingE] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');

  // Separate Camera & Voice state
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [streamActive, setStreamActive] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recognitionRef = useRef(null);

  const attachVideoRef = useCallback((node) => {
    videoRef.current = node;
    if (node && streamRef.current) {
      if (node.srcObject !== streamRef.current) node.srcObject = streamRef.current;
      node.play?.().catch(() => {});
    }
  }, []);

  const { modelStatus, telemetry, resetTelemetry } = useFaceLandmarkerMonitor({
    videoRef,
    canvasRef,
    enabled: cameraEnabled && streamActive,
    streamActive: cameraEnabled && streamActive,
  });

  const stopCameraAndMic = useCallback(() => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setStreamActive(false);
    setCameraEnabled(false);
    setIsRecordingVoice(false);
  }, []);

  useEffect(() => {
    return () => stopCameraAndMic();
  }, [stopCameraAndMic]);

  const toggleCamera = async () => {
    if (cameraEnabled) {
      stopCameraAndMic();
      return;
    }
    setMediaNotice('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: true,
      });
      streamRef.current = stream;
      setCameraEnabled(true);
      setStreamActive(true);
      resetTelemetry();
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play?.().catch(() => {});
      }
    } catch (err) {
      setMediaNotice(`Camera/mic unavailable (${err?.message || 'permission denied'}). Technical grading continues normally.`);
    }
  };

  const toggleVoiceCapture = async () => {
    if (isRecordingVoice) {
      setIsRecordingVoice(false);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      const blob = await new Promise((resolve) => {
        const rec = recorderRef.current;
        if (!rec || rec.state === 'inactive') return resolve(null);
        rec.onstop = () => resolve(new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' }));
        rec.stop();
      });
      if (blob && blob.size > 1500) {
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'answer.webm');
          const res = await api.post('/interview/transcribe', fd);
          if (res.data?.transcript && !res.data?.fallback_required) {
            setAnswer(res.data.transcript.trim());
          }
        } catch {
          // keep browser caption transcript
        }
      }
      return;
    }

    setMediaNotice('');
    try {
      if (!streamRef.current) {
        streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      audioChunksRef.current = [];
      const audioTracks = streamRef.current.getAudioTracks();
      if (audioTracks.length && typeof MediaRecorder !== 'undefined') {
        const rec = new MediaRecorder(new MediaStream(audioTracks));
        rec.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        rec.start(500);
        recorderRef.current = rec;
      }
      if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        const recog = new SR();
        recog.continuous = true;
        recog.interimResults = true;
        recog.lang = 'en-US';
        recog.onresult = (event) => {
          let finalTxt = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) finalTxt += event.results[i][0].transcript + ' ';
          }
          if (finalTxt) setAnswer((prev) => prev + finalTxt);
        };
        recog.start();
        recognitionRef.current = recog;
      }
      setAnswerMode('voice');
      setIsRecordingVoice(true);
    } catch (err) {
      setMediaNotice(`Microphone unavailable (${err?.message || 'blocked'}). You can type your response below.`);
    }
  };

  const handleDiscoverPositions = async () => {
    setDiscoveringPositions(true);
    setError('');
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please retry.');
        return;
      }
      const fd = new FormData();
      fd.append('company', company.trim());
      fd.append('query', role.trim());
      fd.append('cv_text', cvText);
      if (cvFile) fd.append('cv_file', cvFile);

      const res = await api.post('/interview/discover-positions', fd);
      const list = Array.isArray(res.data?.positions) ? res.data.positions : [];
      setDiscoveredPositions(list);
      setDiscoverSource(res.data?.source || '');
      if (res.data?.cv_excerpt && !cvText) setCvText(res.data.cv_excerpt);
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setDiscoveringPositions(false);
    }
  };

  const handleSelectPosition = (pos) => {
    setRole(pos.title);
    if (pos.company && !company) setCompany(pos.company);
    if (pos.jd_text) setJdText(pos.jd_text);
    if (pos.interview_rounds?.length) setInterviewRounds(pos.interview_rounds);
    setJdMeta({
      jd_title: pos.title,
      jd_company: pos.company || company,
      jd_source: pos.source,
      jd_url: pos.url || '',
    });
  };

  const handleFetchLiveJd = async () => {
    if (!company.trim()) {
      setError('Type or select a target company name first.');
      return;
    }
    setFetchingJd(true);
    setError('');
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is waking up. Please retry.');
        return;
      }
      const res = await api.get('/features/live-jd', {
        params: { company: company.trim(), role: role.trim() || 'Software Engineer' },
      });
      setJdText(res.data.jd_text || '');
      setJdMeta(res.data);
      if (res.data.interview_rounds?.length) {
        setInterviewRounds(res.data.interview_rounds);
      }
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setFetchingJd(false);
    }
  };

  const fetchQuestion = async () => {
    const targetRole = role.trim() || 'Software Engineer';
    const targetComp = company.trim();
    setLoadingQ(true);
    setEvaluation(null);
    setAnswer('');
    setError('');
    resetTelemetry();
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }

      if (cvFile) {
        const fd = new FormData();
        fd.append('cv_file', cvFile);
        fd.append('target_role', targetRole);
        fd.append('target_company', targetComp);
        fd.append('job_description', jdText);
        fd.append('stage', stage);
        fd.append('num_questions', '5');
        const res = await api.post('/interview/generate-questions', fd);
        const qList = res.data?.questions || [];
        const picked = qList[history.length % Math.max(1, qList.length)];
        if (picked) {
          setQuestion(picked.text);
          setCheckpoints(picked.checkpoints || picked.rubric?.checkpoints || []);
          setQuestionMeta({ category: picked.category, round: picked.round, difficulty: picked.difficulty, engine: res.data.engine });
          if (res.data.interview_rounds?.length) setInterviewRounds(res.data.interview_rounds);
          if (res.data.jd_context) setJdMeta(res.data.jd_context);
          if (res.data.cv_excerpt && !cvText) setCvText(res.data.cv_excerpt);
        }
      } else {
        const res = await api.post('/features/interview/question', {
          role: targetRole,
          stage,
          company: targetComp,
          cv_text: cvText,
          job_description: jdText,
          previous_answers: history,
        });
        setQuestion(res.data.question);
        setCheckpoints(res.data.checkpoints || res.data.rubric?.checkpoints || []);
        setQuestionMeta({ category: res.data.category, difficulty: res.data.difficulty, engine: res.data.engine });
        if (res.data.interview_rounds?.length) setInterviewRounds(res.data.interview_rounds);
        if (res.data.jd_context) setJdMeta(res.data.jd_context);
      }
      setSessionActive(true);
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setLoadingQ(false);
    }
  };

  const submitAnswer = async () => {
    if (!answer.trim()) {
      setError('Please provide your answer before submitting.');
      return;
    }
    setLoadingE(true);
    setError('');
    try {
      const isReady = await ensureBackendReady();
      if (!isReady) {
        setError('TonyCV server is taking longer than expected to wake up. Please try again.');
        return;
      }
      const telemetryPayload = cameraEnabled
        ? {
            eye_contact_pct: telemetry.eyeContactPct,
            head_stability_pct: telemetry.headStabilityPct,
            face_presence_pct: telemetry.facePresencePct,
            frames_analyzed: telemetry.framesAnalyzed,
          }
        : null;

      const res = await api.post('/features/interview/evaluate', {
        question,
        answer,
        role: role.trim() || 'Software Engineer',
        stage,
        checkpoints,
        cv_context: cvText,
        job_description: jdText,
        answer_mode: answerMode,
        telemetry: telemetryPayload,
      });
      const data = res.data;
      setEvaluation(data);
      const numericScore = Number(data.technical_score ?? data.score ?? data.confidence_score ?? 0);
      setHistory((prev) => [
        ...prev,
        {
          question,
          answer,
          score: numericScore,
          classification: data.classification,
        },
      ]);
    } catch (err) {
      setError(classifyError(err));
    } finally {
      setLoadingE(false);
    }
  };

  const bandStyle = (classification, s) => {
    const cls = classification || (s >= 75 ? 'Correct' : s >= 40 ? 'Partially Correct' : 'Incorrect');
    if (cls === 'Correct') return { text: 'text-[#1E7348]', bg: 'bg-[#E3EDDF]', bar: 'bg-[#1E7348]', label: 'Correct (75–100%)' };
    if (cls === 'Partially Correct') return { text: 'text-[#9A6E04]', bg: 'bg-[#FAF3D3]', bar: 'bg-[#D49A1A]', label: 'Partially Correct (40–74%)' };
    return { text: 'text-[#C2561A]', bg: 'bg-[#F8DCC7]', bar: 'bg-[#C2561A]', label: 'Incorrect (0–39%)' };
  };

  return (
    <div className="min-h-screen bg-[#FBF6EF] pt-10 pb-20 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto">
        <EditorialPageHeader
          badge="Worldwide Live JD + CV Mock Interview"
          badgeBg="#F8DCC7"
          badgeColor="#C2561A"
          title="AI Mock Interview & Rubric Grader"
          subtitle="Search any company worldwide, discover matching open positions for your CV, and get deterministic 0–100% checkpoint grading."
        />

        {/* Configuration Card: Worldwide Company Combobox, Any Position + Live Discovery & CV Context */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { delay: 0.06 } }}
          className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm mb-6 space-y-5"
        >
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#525560] uppercase tracking-wider mb-1.5">
                Target Company (Any Worldwide)
              </label>
              <CompanySearchCombobox
                value={company}
                onChange={setCompany}
                placeholder="Type any company (Stripe, Razorpay, Zomato...)"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#525560] uppercase tracking-wider mb-1.5">
                Position / Post (Type Any Role)
              </label>
              <input
                type="text"
                list="sim-discovered-roles"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Frontend Engineer, SDE Intern, ML Engineer..."
                className="w-full bg-white border border-[#101114]/14 rounded-xl px-3.5 py-2.5 text-[#101114] text-sm focus:outline-none focus:border-[#3569F6]"
              />
              {discoveredPositions.length > 0 && (
                <datalist id="sim-discovered-roles">
                  {discoveredPositions.map((p, idx) => <option key={idx} value={p.title} />)}
                </datalist>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-[#525560] uppercase tracking-wider mb-1.5">Interview Stage</label>
              <div className="flex gap-1.5">
                {STAGES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStage(s)}
                    className={`flex-1 py-2.5 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                      stage === s
                        ? 'bg-[#101114] text-white'
                        : 'bg-[#F5F3EF] text-[#525560] border border-[#101114]/8 hover:text-[#101114]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#525560] uppercase tracking-wider">Your CV (Upload or Paste Summary)</label>
                <label className="inline-flex items-center gap-1 text-xs font-semibold text-[#3569F6] cursor-pointer hover:underline">
                  <FiUploadCloud size={13} />
                  <span>{cvFile ? cvFile.name : 'Upload PDF/DOCX/Img'}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <textarea
                rows={3}
                value={cvText}
                onChange={(e) => setCvText(e.target.value)}
                placeholder="Paste key CV skills/projects here or upload a resume above..."
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-3.5 py-2.5 text-xs text-[#101114] focus:outline-none focus:border-[#3569F6]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-[#525560] uppercase tracking-wider">Target Job Description</label>
                <button
                  type="button"
                  onClick={handleFetchLiveJd}
                  disabled={fetchingJd}
                  className="text-xs font-semibold text-[#3569F6] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {fetchingJd ? 'Fetching Live JD…' : `Fetch Live ${company || 'Company'} JD`}
                </button>
              </div>
              <textarea
                rows={3}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="Optional: click Fetch Live JD or paste specific JD requirements..."
                className="w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl px-3.5 py-2.5 text-xs text-[#101114] focus:outline-none focus:border-[#3569F6]"
              />
            </div>
          </div>

          {/* Feature 3 Action: Dynamic Position Discovery & Recommendation */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#101114]/8">
            <div className="text-xs text-[#525560]">
              Discover open or CV-recommended roles for <strong>{company || 'your CV profile'}</strong> before starting.
            </div>
            <button
              type="button"
              onClick={handleDiscoverPositions}
              disabled={discoveringPositions}
              className="px-4 py-2 rounded-full bg-[#EDE5F5] hover:bg-[#6D28D9] text-[#6D28D9] hover:text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FiCompass size={13} />
              <span>{discoveringPositions ? 'Discovering Matching Roles…' : 'Discover Open & Recommended Roles'}</span>
            </button>
          </div>

          {discoveredPositions.length > 0 && (
            <div className="bg-[#FBF6EF]/70 border border-[#101114]/10 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#101114] uppercase tracking-wider">
                  Recommended &amp; Open Positions ({discoveredPositions.length} · {discoverSource})
                </p>
                <span className="text-[11px] text-[#525560]">Click a position to configure this mock interview</span>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {discoveredPositions.slice(0, 6).map((pos, idx) => {
                  const selected = role.trim().toLowerCase() === pos.title.toLowerCase();
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectPosition(pos)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#E7EDFF] border-[#3569F6]'
                          : 'bg-white border-[#101114]/10 hover:border-[#3569F6]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#101114] leading-snug">{pos.title}</p>
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#E3EDDF] text-[#1E7348] shrink-0">
                          {pos.match_pct}% fit
                        </span>
                      </div>
                      <p className="text-[10px] text-[#787B87] mt-1 truncate">
                        {pos.company}{pos.location ? ` · ${pos.location}` : ''} ({pos.source})
                      </p>
                      {pos.matched_skills?.length > 0 && (
                        <p className="text-[10px] text-[#3569F6] mt-1 truncate">
                          Matched: {pos.matched_skills.slice(0, 3).join(', ')}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {jdMeta && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-xl bg-[#E3EDDF]/50 border border-[#1E7348]/20 text-xs text-[#1E7348]">
              <span>
                JD Grounding: <strong>{jdMeta.jd_title}</strong> at {jdMeta.jd_company} ({jdMeta.jd_source})
              </span>
              {jdMeta.jd_url && (
                <a href={jdMeta.jd_url} target="_blank" rel="noreferrer" className="font-bold underline">
                  Open Live Posting ↗
                </a>
              )}
            </div>
          )}

          {interviewRounds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#525560] uppercase tracking-wider mr-1">Inferred Rounds:</span>
              {interviewRounds.map((rnd) => (
                <span key={rnd} className="px-2.5 py-0.5 rounded-full bg-[#EDE5F5] text-[#6D28D9] text-[11px] font-semibold">
                  {rnd}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={fetchQuestion}
              disabled={loadingQ}
              className="flex-1 min-w-[220px] bg-[#101114] hover:bg-[#3569F6] text-white font-semibold py-3.5 px-6 rounded-full shadow-[0_10px_24px_rgba(16,17,20,0.16)] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loadingQ ? (
                <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Generating Tailored Question &amp; Rubric…</>
              ) : sessionActive ? 'Generate Next Tailored Question' : 'Generate Tailored Question & Start'}
            </button>

            <button
              type="button"
              onClick={toggleCamera}
              className={`px-5 py-3.5 rounded-full text-xs font-bold flex items-center gap-2 border cursor-pointer transition-colors ${
                cameraEnabled
                  ? 'bg-[#E3EDDF] text-[#1E7348] border-[#1E7348]/30'
                  : 'bg-[#F5F3EF] text-[#101114] border-[#101114]/12 hover:bg-[#E7EDFF]'
              }`}
            >
              {cameraEnabled ? <FiVideo size={14} /> : <FiVideoOff size={14} />}
              <span>{cameraEnabled ? 'Camera Monitor ON' : 'Enable Camera Monitor'}</span>
            </button>
          </div>
        </motion.div>

        {mediaNotice && (
          <div className="mb-5 p-3 rounded-2xl bg-[#FAF3D3] border border-[#D49A1A]/30 text-[#9A6E04] text-xs font-semibold flex items-center gap-2">
            <FiAlertCircle size={14} className="shrink-0" />
            <span>{mediaNotice}</span>
          </div>
        )}

        {/* Separate Camera Integrity Monitor Panel */}
        {cameraEnabled && streamActive && (
          <div className="bg-white border border-[#101114]/10 rounded-3xl p-5 mb-6 shadow-xs grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 relative aspect-video rounded-2xl overflow-hidden bg-[#101114]">
              <video ref={attachVideoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
              <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none scale-x-[-1]" />
              <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-mono">
                {modelStatus === 'ready' ? 'MediaPipe FaceLandmarker ON' : `MP: ${modelStatus}`}
              </span>
            </div>
            <div className="sm:col-span-7 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#101114] uppercase tracking-wider">
                  Camera Delivery &amp; Integrity Monitor
                </p>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E7EDFF] text-[#3569F6]">
                  Reported separately from Technical Score
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-[#FBF6EF] rounded-xl p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[10px] text-[#525560] font-semibold uppercase"><FiEye size={11} /> Gaze</div>
                  <div className="font-display font-bold text-base text-[#101114]">{telemetry.framesAnalyzed > 0 ? `${telemetry.eyeContactPct}%` : '—'}</div>
                </div>
                <div className="bg-[#FBF6EF] rounded-xl p-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[10px] text-[#525560] font-semibold uppercase"><FiActivity size={11} /> Stability</div>
                  <div className="font-display font-bold text-base text-[#101114]">{telemetry.framesAnalyzed > 0 ? `${telemetry.headStabilityPct}%` : '—'}</div>
                </div>
                <div className="bg-[#FBF6EF] rounded-xl p-2.5 text-center">
                  <div className="text-[10px] text-[#525560] font-semibold uppercase">Face Presence</div>
                  <div className="font-display font-bold text-base text-[#101114]">{telemetry.framesAnalyzed > 0 ? `${telemetry.facePresencePct}%` : '—'}</div>
                </div>
              </div>
              <p className="text-[11px] text-[#525560]">{telemetry.liveHint}</p>
            </div>
          </div>
        )}

        <AnimatePresence>
          {question && (
            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
              {/* Question + Atomic 100% Rubric Card */}
              <div className="bg-[#F8DCC7]/40 border border-[#C2561A]/20 rounded-3xl p-6 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#C2561A] uppercase tracking-wider">
                    {questionMeta?.round || questionMeta?.category || stage} · {questionMeta?.difficulty || 'Medium'}
                  </span>
                  <span className="text-[11px] font-mono text-[#525560]">
                    Engine: {questionMeta?.engine || 'rubric'}
                  </span>
                </div>
                <p className="font-display text-[#101114] text-xl font-bold leading-relaxed">{question}</p>

                {checkpoints.length > 0 && (
                  <div className="pt-2 border-t border-[#C2561A]/15">
                    <p className="text-[11px] font-bold text-[#9A3412] uppercase tracking-wider mb-2">
                      Atomic Grading Rubric (Total Weight: 100%)
                    </p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {checkpoints.map((cp) => (
                        <div key={cp.id} className="bg-white/85 border border-[#C2561A]/15 rounded-xl px-3 py-2 flex items-start justify-between gap-2 text-xs">
                          <span className="text-[#101114] font-medium">{cp.criterion}</span>
                          <span className="font-mono font-bold text-[#C2561A] shrink-0">{cp.weight}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Answer Box (Text / Voice / Code) */}
              {!evaluation && (
                <div className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="text-sm font-bold text-[#101114]">Your Response</label>
                    <div className="flex items-center gap-2">
                      {ANSWER_MODES.map((m) => {
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setAnswerMode(m.id)}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${
                              answerMode === m.id
                                ? 'bg-[#101114] text-white border-[#101114]'
                                : 'bg-[#F5F3EF] text-[#525560] border-[#101114]/10'
                            }`}
                          >
                            <Icon size={12} /> {m.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={toggleVoiceCapture}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${
                          isRecordingVoice
                            ? 'bg-red-50 text-red-600 border-red-200'
                            : 'bg-[#E7EDFF] text-[#3569F6] border-[#3569F6]/25'
                        }`}
                      >
                        {isRecordingVoice ? <FiMicOff size={12} /> : <FiMic size={12} />}
                        <span>{isRecordingVoice ? 'Stop Voice' : 'Record Voice'}</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={7}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder={
                      answerMode === 'code'
                        ? '// Write pseudocode, SQL, Python/JS architecture & complexity tradeoffs...'
                        : 'Explain your architecture, tradeoffs, implementation steps, and measurable results...'
                    }
                    className={`w-full bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-2xl px-4 py-3 text-[#101114] placeholder-[#787B87] text-sm focus:outline-none focus:border-[#3569F6] focus:bg-white transition-all ${
                      answerMode === 'code' ? 'font-mono text-xs' : ''
                    }`}
                  />
                  {error && <p className="text-red-600 text-xs font-semibold">{error}</p>}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={submitAnswer}
                      disabled={loadingE}
                      className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-8 py-3 rounded-full transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {loadingE ? (
                        <><span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Grading Checkpoints…</>
                      ) : 'Submit & Grade (0–100%)'}
                    </button>
                  </div>
                </div>
              )}

              {/* Deterministic 0-100% Evaluation Result */}
              {evaluation && (() => {
                const techScore = Number(evaluation.technical_score ?? evaluation.score ?? 0);
                const band = bandStyle(evaluation.classification, techScore);
                return (
                  <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="bg-white border border-[#101114]/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#101114]/8 pb-5">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#525560]">Technical Answer Score</p>
                        <div className="flex items-baseline gap-3 mt-1">
                          <span className={`font-display text-5xl font-extrabold ${band.text}`}>{techScore}%</span>
                          <span className={`px-3.5 py-1 rounded-full text-xs font-bold ${band.bg} ${band.text}`}>
                            {evaluation.classification || band.label}
                          </span>
                        </div>
                      </div>
                      <div className="text-right text-xs text-[#525560]">
                        <p>Classification Bands:</p>
                        <p className="font-mono text-[11px]">0–39% Incorrect · 40–74% Partial · 75–100% Correct</p>
                      </div>
                    </div>

                    {evaluation.checkpoint_results?.length > 0 && (
                      <div>
                        <h4 className="font-display text-sm font-bold text-[#101114] mb-3">Atomic Checkpoint Scoring</h4>
                        <div className="space-y-2">
                          {evaluation.checkpoint_results.map((cp) => (
                            <div key={cp.id} className="p-3 rounded-xl bg-[#FBF6EF]/70 border border-[#101114]/8 flex items-center justify-between gap-3 text-xs">
                              <div className="flex items-center gap-2">
                                <FiCheckCircle
                                  size={14}
                                  className={cp.status === 'covered' ? 'text-[#1E7348]' : cp.status === 'partial' ? 'text-[#D49A1A]' : 'text-[#787B87]'}
                                />
                                <span className="font-medium text-[#101114]">{cp.criterion}</span>
                              </div>
                              <span className="font-mono font-bold shrink-0 text-[#101114]">
                                {cp.earned} / {cp.weight}% ({cp.status})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="bg-[#E3EDDF]/45 border border-[#1E7348]/20 rounded-2xl p-4">
                        <p className="text-[#1E7348] text-xs font-bold uppercase tracking-wider mb-2">What Was Covered</p>
                        <ul className="space-y-1 text-xs text-[#101114]">
                          {(evaluation.covered_points || []).length > 0
                            ? evaluation.covered_points.map((p, i) => <li key={i}>✓ {p}</li>)
                            : <li>No rubric checkpoints clearly covered yet.</li>}
                        </ul>
                      </div>
                      <div className="bg-[#F8DCC7]/40 border border-[#C2561A]/20 rounded-2xl p-4">
                        <p className="text-[#C2561A] text-xs font-bold uppercase tracking-wider mb-2">What Was Missing</p>
                        <ul className="space-y-1 text-xs text-[#101114]">
                          {(evaluation.missing_points || []).length > 0
                            ? evaluation.missing_points.map((p, i) => <li key={i}>• {p}</li>)
                            : <li>All major rubric checkpoints addressed.</li>}
                        </ul>
                      </div>
                    </div>

                    <div className="bg-[#E7EDFF]/60 border border-[#3569F6]/20 rounded-2xl p-4">
                      <p className="text-[#3569F6] text-xs font-bold mb-1 uppercase tracking-wider">How to Improve</p>
                      <p className="text-[#101114] text-sm leading-relaxed">
                        {evaluation.improvement_advice || evaluation.speaking_improvement}
                      </p>
                    </div>

                    {evaluation.camera_monitoring && (
                      <div className="bg-[#F5F3EF] border border-[#101114]/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-bold text-[#101114]">Separate Camera Monitoring Signal: </span>
                          <span className="text-[#525560]">
                            {evaluation.camera_monitoring.integrity_status} · Gaze {evaluation.camera_monitoring.eye_contact_pct}% · Face Presence {evaluation.camera_monitoring.face_presence_pct}%
                          </span>
                        </div>
                        <span className="font-mono font-bold text-[#3569F6]">
                          Delivery: {evaluation.camera_monitoring.delivery_score}%
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-mono text-[#787B87]">
                        Graded by: {evaluation.engine || 'rubric-checkpoint-evaluator'}
                      </span>
                      <button
                        type="button"
                        onClick={fetchQuestion}
                        className="flex items-center gap-2 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold px-6 py-2.5 rounded-full transition-all text-sm cursor-pointer"
                      >
                        Next Question →
                      </button>
                    </div>
                  </motion.div>
                );
              })()}
            </motion.div>
          )}
        </AnimatePresence>

        {history.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-8">
            <h3 className="font-display text-[#101114] font-bold text-base mb-4">Session History ({history.length} answered)</h3>
            <div className="space-y-2">
              {history.map((h, i) => {
                const band = bandStyle(h.classification, h.score);
                return (
                  <div key={i} className="bg-white border border-[#101114]/8 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                    <p className="text-[#525560] text-sm truncate flex-1">{h.question}</p>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${band.bg} ${band.text}`}>
                      {Math.round(h.score)}% · {h.classification || band.label.split(' ')[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
