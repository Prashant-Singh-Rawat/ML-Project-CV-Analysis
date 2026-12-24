import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FiMessageSquare,
  FiX,
  FiVolume2,
  FiVolumeX,
  FiMic,
  FiMicOff,
  FiSend,
  FiRefreshCw,
} from 'react-icons/fi';
import api from '../services/api';

const INITIAL_FOLLOWUPS = [
  'How can I improve soft skills in my CV?',
  'Explain my placement score breakdown',
  'Rewrite my project bullets for impact',
];

function formatInlineMarkdown(line, keyPrefix) {
  const parts = String(line).split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={`${keyPrefix}-${idx}`} className="italic text-slate-800">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="px-1 py-0.5 rounded bg-slate-100 text-violet-700 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
  });
}

function MessageContent({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, idx) =>
        line.trim() === '' ? (
          <div key={idx} className="h-1" />
        ) : (
          <p key={idx}>{formatInlineMarkdown(line, idx)}</p>
        )
      )}
    </div>
  );
}

const AIAvatar = ({ placement_probability = 0, missing_skills = [], result = {} }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [speechSupported] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [followups, setFollowups] = useState(INITIAL_FOLLOWUPS);
  const [activeModelLabel, setActiveModelLabel] = useState('GPT Career Coach');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const sendMessageRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping, isOpen, scrollToBottom]);

  const speak = useCallback(
    (text) => {
      if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const plain = String(text || '').replace(/\*\*/g, '');
        const utterance = new SpeechSynthesisUtterance(plain);
        utterance.rate = 1.02;
        utterance.onstart = () => setSpeaking(true);
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeaking(false);
      }
    },
    [voiceEnabled]
  );

  useEffect(() => {
    if (!voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  }, [voiceEnabled]);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const prob = Math.round(Number(placement_probability || result?.placement_probability || 0));
      const role = result?.target_role || result?.jd_context?.matched_role || 'your target role';
      const company = result?.target_company || result?.jd_context?.company || '';
      const targetText = company ? `${role} at ${company}` : role;
      const probText =
        prob > 0
          ? ` Your current placement match for ${targetText} is ${prob}%.`
          : '';
      const welcome =
        `Hi! I'm Tony, your AI Recruiter & Career Coach.${probText} Ask me any question about your CV, soft skills, projects, salary, ATS score, or interview prep—I'm here to help.`;
      setMessages([{ role: 'ai', text: welcome }]);
    }
  }, [isOpen, messages.length, placement_probability, result]);

  const buildChatContext = useCallback(() => {
    return {
      cv_text: result?.cv_text || '',
      placement_probability: placement_probability ?? result?.placement_probability ?? 0,
      skill_match_pct: result?.skill_match_pct,
      target_company: result?.target_company || result?.jd_context?.company || '',
      target_role: result?.target_role || result?.jd_context?.matched_role || '',
      matched_skills: result?.matched_skills || [],
      missing_skills:
        (result?.missing_skills && result.missing_skills.length > 0
          ? result.missing_skills
          : missing_skills) || [],
      score_explanation: result?.score_explanation || [],
      ats_breakdown: result?.ats_breakdown || {},
      salary_estimate: result?.salary_estimate || {},
      jd_context: result?.jd_context || {},
    };
  }, [missing_skills, placement_probability, result]);

  const handleSendMessage = useCallback(
    async (e, overrideText = null) => {
      if (e) e.preventDefault();
      const textToSend = (overrideText ?? inputText).trim();
      if (!textToSend || isTyping) return;

      const userMsg = { role: 'user', text: textToSend };
      const historyForApi = messages.slice(-10).map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.text,
      }));

      setMessages((prev) => [...prev, userMsg]);
      if (!overrideText) setInputText('');
      setLastFailedPrompt('');
      setIsTyping(true);

      try {
        const { data } = await api.post(
          '/features/chat',
          {
            message: textToSend,
            history: historyForApi,
            context: buildChatContext(),
          },
          { timeout: 35000 }
        );

        const replyText =
          data?.reply ||
          'I could not generate a complete answer right now. Please try rephrasing your question.';
        setMessages((prev) => [...prev, { role: 'ai', text: replyText }]);
        if (Array.isArray(data?.suggested_followups) && data.suggested_followups.length > 0) {
          setFollowups(data.suggested_followups);
        }
        if (data?.provider === 'openai' && data?.model) {
          setActiveModelLabel(`GPT (${data.model})`);
        } else if (data?.provider && data?.model && data.provider !== 'tony-coach') {
          setActiveModelLabel(`${data.provider} • ${data.model}`);
        } else {
          setActiveModelLabel('Tony Career Coach');
        }
        speak(replyText);
      } catch {
        setLastFailedPrompt(textToSend);
        setMessages((prev) => [
          ...prev,
          {
            role: 'ai',
            text: "Sorry, I hit a brief connection issue reaching the AI server. Click retry below or send your question again!",
            isError: true,
          },
        ]);
      } finally {
        setIsTyping(false);
      }
    },
    [buildChatContext, inputText, isTyping, messages, speak]
  );

  useEffect(() => {
    sendMessageRef.current = handleSendMessage;
  }, [handleSendMessage]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return undefined;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setIsListening(false);
      if (transcript.trim()) {
        setInputText(transcript);
        sendMessageRef.current?.(null, transcript);
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const toggleAvatar = () => {
    if (isOpen && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    setIsOpen((prev) => !prev);
  };

  const startListening = () => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    try {
      setIsListening(true);
      recognitionRef.current.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={toggleAvatar}
          aria-label="Open AI Recruiter Chat"
          className="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-tr from-violet-600 to-fuchsia-600 text-white shadow-[0_8px_30px_rgba(124,58,237,0.45)] z-50 flex items-center justify-center hover:scale-110 transition-transform group"
        >
          <span className="absolute inset-0 rounded-full border border-white/40 animate-ping opacity-40" />
          <FiMessageSquare className="relative z-10" size={22} />
          <span className="absolute right-full mr-3 bg-slate-900 text-white text-xs px-3 py-1.5 rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity shadow-lg pointer-events-none">
            Ask Tony (AI Coach)
          </span>
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-5 right-4 sm:right-6 w-[calc(100vw-2rem)] sm:w-[400px] bg-white rounded-2xl overflow-hidden z-50 shadow-2xl border border-slate-200 flex flex-col max-h-[82vh] animate-fade-in-up">
          {/* Header */}
          <div className="bg-gradient-to-r from-violet-700 via-purple-700 to-fuchsia-600 p-4 text-white flex justify-between items-center relative">
            <div className="flex items-center gap-3 relative z-10">
              <div className="w-10 h-10 rounded-full bg-white/20 p-0.5 flex-shrink-0">
                <div className="w-full h-full bg-slate-950 rounded-full flex items-center justify-center relative overflow-hidden">
                  <div
                    className={`w-4 h-4 bg-white rounded-full shadow-[0_0_12px_white] ${
                      speaking ? 'animate-pulse scale-125' : ''
                    } transition-transform`}
                  />
                </div>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white leading-tight">
                  Tony — AI Career Coach
                </h3>
                <p className="text-[11px] text-emerald-200 flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                  <span>{activeModelLabel}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 relative z-10">
              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                title={voiceEnabled ? 'Mute voice reply' : 'Read replies aloud'}
                aria-label={voiceEnabled ? 'Mute voice reply' : 'Enable voice reply'}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                {voiceEnabled ? <FiVolume2 size={16} /> : <FiVolumeX size={16} />}
              </button>
              <button
                type="button"
                onClick={toggleAvatar}
                aria-label="Close AI Recruiter Chat"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <FiX size={18} />
              </button>
            </div>
          </div>

          {/* Conversation History */}
          <div className="flex-1 overflow-y-auto p-4 bg-slate-50 space-y-3 min-h-[260px] max-h-[380px]">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold text-white shadow-sm ${
                    m.role === 'ai' ? 'bg-violet-600' : 'bg-fuchsia-600'
                  }`}
                >
                  {m.role === 'ai' ? 'AI' : 'YOU'}
                </div>
                <div
                  className={`px-3.5 py-2.5 rounded-2xl text-[13px] shadow-sm max-w-[82%] ${
                    m.role === 'ai'
                      ? 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                      : 'bg-violet-600 text-white rounded-tr-sm'
                  }`}
                >
                  {m.role === 'ai' ? <MessageContent text={m.text} /> : m.text}
                </div>
              </div>
            ))}

            {lastFailedPrompt && !isTyping && (
              <div className="flex justify-start pl-9">
                <button
                  type="button"
                  onClick={() => handleSendMessage(null, lastFailedPrompt)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <FiRefreshCw size={12} />
                  Retry last question
                </button>
              </div>
            )}

            {isTyping && (
              <div className="flex gap-2.5 items-center">
                <div className="w-7 h-7 rounded-full bg-violet-100 text-violet-700 flex-shrink-0 flex items-center justify-center text-[10px] font-bold">
                  AI
                </div>
                <div className="bg-white border border-slate-200 px-3.5 py-2.5 rounded-2xl rounded-tl-sm shadow-sm">
                  <div className="flex gap-1 items-center h-4">
                    <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce" />
                    <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:120ms]" />
                    <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:240ms]" />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Follow-up Prompts */}
          {followups.length > 0 && !isTyping && (
            <div className="px-3 py-2 bg-white border-t border-slate-100 flex flex-wrap gap-1.5">
              {followups.slice(0, 3).map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(null, prompt)}
                  className="text-[11px] font-medium text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200/80 rounded-full px-2.5 py-1 text-left transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Chat Input */}
          <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-slate-200 flex gap-2">
            {speechSupported && (
              <button
                type="button"
                onClick={startListening}
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all flex-shrink-0 ${
                  isListening
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                {isListening ? <FiMicOff size={18} /> : <FiMic size={18} />}
              </button>
            )}
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isListening ? 'Listening...' : 'Ask anything — CV, coding, career, startup...'
              }
              disabled={isTyping}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-violet-500 transition-colors"
            />
            <button
              type="submit"
              disabled={isTyping || !inputText.trim()}
              aria-label="Send message"
              className="w-10 h-10 rounded-xl bg-violet-600 flex items-center justify-center text-white hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md shadow-violet-600/20 flex-shrink-0"
            >
              <FiSend size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

export default AIAvatar;
