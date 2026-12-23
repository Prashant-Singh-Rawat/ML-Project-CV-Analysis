import React, { useState, useEffect, useRef } from 'react';
import { FiCheck, FiEye, FiEyeOff, FiGithub, FiArrowLeft, FiMail } from 'react-icons/fi';
import api, { AUTH_TIMEOUT_MS } from '../services/api';
import { ensureBackendReady, markBackendUnhealthy } from '../services/backendReady';
import { classifyError } from '../utils/errorClassifier';
import { getDeviceFingerprint } from '../utils/deviceFingerprint';
import { TonyCVLogoMark } from './layout/PremiumNavbar';

const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '132721264540-a2794sbnqvens788p1tqe26asn0q1i9r.apps.googleusercontent.com';

const RegisterPopup = ({ isOpen, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState('login'); // 'register' | 'login' | 'forgot'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [updatesEnabled, setUpdatesEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [authStage, setAuthStage] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [deviceFingerprint, setDeviceFingerprint] = useState('');
  const abortRef = useRef(null);
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.race([
      getDeviceFingerprint(),
      new Promise((resolve) => setTimeout(() => resolve('fp-' + Date.now()), 2000)),
    ])
      .then((fp) => {
        if (active) setDeviceFingerprint(fp);
      })
      .catch(() => {
        if (active) setDeviceFingerprint('fp-' + Date.now());
      });

    return () => {
      active = false;
      abortRef.current?.abort();
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      setLoading(false);
      setAuthStage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const cancelPendingRequest = () => {
    abortRef.current?.abort();
    setLoading(false);
    setAuthStage(null);
    setError('Request cancelled. You can retry whenever you are ready.');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Please enter your registered email address.');
        return;
      }
      setError('');
      setSuccessMsg(
        `Password reset instructions are handled via support. Please contact rawatnaksh67@gmail.com from ${email.trim()} or sign in with Google/GitHub.`
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setAuthStage('connecting');
    setError('');
    setSuccessMsg('');

    try {
      setAuthStage('signing-in');
      const fp = deviceFingerprint || 'web-fingerprint-' + email;
      const postAuth = async () => {
        if (mode === 'register') {
          return api.post(
            '/auth/register',
            {
              email,
              name,
              password,
              device_fingerprint: fp,
              phone: phone || null,
              updates_enabled: updatesEnabled,
            },
            { timeout: AUTH_TIMEOUT_MS, signal: controller.signal }
          );
        }
        return api.post(
          '/auth/login',
          {
            email,
            password,
            device_fingerprint: fp,
          },
          { timeout: AUTH_TIMEOUT_MS, signal: controller.signal }
        );
      };

      let response;
      try {
        response = await postAuth();
      } catch (firstErr) {
        if (
          !firstErr.response &&
          firstErr.name !== 'AbortError' &&
          firstErr.name !== 'CanceledError' &&
          !controller.signal.aborted
        ) {
          const isReady = await ensureBackendReady(setAuthStage, controller.signal);
          if (!isReady) {
            if (!controller.signal.aborted) {
              setError('TonyCV API server is still warming up. Please try again in a few seconds.');
            }
            return;
          }
          setAuthStage('signing-in');
          response = await postAuth();
        } else {
          throw firstErr;
        }
      }

      const data = response.data;
      localStorage.setItem('tonycv_token', data.access_token);
      localStorage.setItem('tonycv_user', JSON.stringify(data.user));
      setSuccessMsg(mode === 'register' ? 'Account registered successfully!' : 'Logged in successfully!');
      redirectTimerRef.current = setTimeout(() => {
        if (onAuthSuccess) onAuthSuccess(data.user);
        onClose();
      }, 600);
    } catch (err) {
      if (err.name === 'AbortError' || err.name === 'CanceledError' || controller.signal.aborted) {
        return;
      }
      if (!err.response) {
        markBackendUnhealthy();
      }
      if (err.response?.status === 401 && mode === 'login') {
        setError('Invalid email or password. If you are new to the live cloud server, click "Create Account" or "Continue with Google".');
      } else {
        setError(classifyError(err));
      }
    } finally {
      setLoading(false);
      setAuthStage(null);
    }
  };

  const handleGoogleAuth = async () => {
    if (loading) return;
    setError('');
    setSuccessMsg('');
    try {
      if (!window.google) {
        throw new Error('Google Sign-In library is not loaded. Please refresh the page.');
      }

      const submitGooglePayload = async ({ google_id_token = '', google_access_token = '', payload }) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setLoading(true);
        setAuthStage('connecting');
        setError('');
        try {
          setEmail(payload.email || '');
          setName(payload.name || '');

          setAuthStage('signing-in');
          const fpToUse = deviceFingerprint || 'fp-' + (payload.email || Date.now());
          const postGoogle = () =>
            api.post(
              '/auth/google',
              {
                google_id_token,
                google_access_token,
                name: payload.name || (payload.email ? payload.email.split('@')[0] : 'Google User'),
                email: payload.email || '',
                google_id: payload.sub || '',
                device_fingerprint: fpToUse,
              },
              { timeout: AUTH_TIMEOUT_MS, signal: controller.signal }
            );

          let authRes;
          try {
            authRes = await postGoogle();
          } catch (firstErr) {
            if (
              !firstErr.response &&
              firstErr.name !== 'AbortError' &&
              firstErr.name !== 'CanceledError' &&
              !controller.signal.aborted
            ) {
              const isReady = await ensureBackendReady(setAuthStage, controller.signal);
              if (!isReady) {
                throw new Error('TonyCV API server is still warming up. Please try again.');
              }
              setAuthStage('signing-in');
              authRes = await postGoogle();
            } else {
              throw firstErr;
            }
          }

          const data = authRes.data;
          localStorage.setItem('tonycv_token', data.access_token);
          localStorage.setItem('tonycv_user', JSON.stringify(data.user));
          setSuccessMsg('Verified with Google successfully!');
          redirectTimerRef.current = setTimeout(() => {
            if (onAuthSuccess) onAuthSuccess(data.user);
            onClose();
          }, 700);
        } catch (innerErr) {
          if (innerErr.name !== 'AbortError' && innerErr.name !== 'CanceledError') {
            if (!innerErr.response) markBackendUnhealthy();
            setError(classifyError(innerErr));
          }
        } finally {
          setLoading(false);
          setAuthStage(null);
        }
      };

      const launchOAuthPopup = () => {
        if (!window.google?.accounts?.oauth2?.initTokenClient) {
          setError('Google popup sign-in unavailable. Please allow popups or sign in with email/password.');
          return;
        }
        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: 'openid email profile',
          callback: async (tokenResponse) => {
            if (tokenResponse?.error || !tokenResponse?.access_token) {
              setError('Google sign-in was cancelled or blocked.');
              return;
            }
            try {
              const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
              });
              const info = infoRes.ok ? await infoRes.json() : {};
              await submitGooglePayload({
                google_access_token: tokenResponse.access_token,
                payload: info,
              });
            } catch {
              setError('Failed to verify Google profile. Please try again.');
            }
          },
        });
        tokenClient.requestAccessToken({ prompt: 'select_account' });
      };

      if (window.google?.accounts?.oauth2?.initTokenClient) {
        launchOAuthPopup();
        return;
      }

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response) => {
          if (!response?.credential) {
            setError('Google verification cancelled.');
            return;
          }
          const base64Url = response.credential.split('.')[1];
          const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
          const payload = JSON.parse(window.atob(base64));
          await submitGooglePayload({ google_id_token: response.credential, payload });
        },
      });
      window.google.accounts.id.prompt((notification) => {
        if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
          launchOAuthPopup();
        }
      });
    } catch (err) {
      setLoading(false);
      setAuthStage(null);
      setError(err.message || 'Google verification failed.');
    }
  };

  const handleGithubAuth = () => {
    const base = api.defaults.baseURL || '';
    window.location.href = `${base}/auth/github/login`;
  };

  return (
    <div
      className="fixed inset-0 z-[80] overflow-y-auto bg-black/55 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative w-full max-w-md p-7 sm:p-8 bg-white border border-[#101114]/10 shadow-[0_28px_70px_rgba(16,17,20,0.22)] rounded-3xl">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="absolute top-4 right-4 text-[#525560] hover:text-[#101114] transition flex items-center justify-center w-8 h-8 rounded-full bg-[#F5F3EF] hover:bg-[#E7EDFF] text-sm font-bold cursor-pointer"
          >
            ✕
          </button>

          <div className="flex flex-col items-center text-center mb-6">
            <TonyCVLogoMark size={38} />
            <h3
              id="auth-modal-title"
              className="font-display text-2xl font-extrabold text-[#101114] tracking-tight mt-3"
            >
              {mode === 'register'
                ? 'Create your TonyCV account'
                : mode === 'forgot'
                ? 'Reset your password'
                : 'Welcome back'}
            </h3>
            <p className="text-xs text-[#525560] mt-1">
              {mode === 'register'
                ? 'Save resume analyses, compare versions, and track your career growth'
                : mode === 'forgot'
                ? 'Recover access to your TonyCV account'
                : 'Sign in to access your saved resume history and insights'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs font-semibold text-center"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mb-4 p-3 bg-[#E3EDDF] border border-[#1E7348]/25 text-[#1E7348] rounded-2xl text-xs font-semibold text-center flex items-center justify-center gap-1.5"
            >
              <FiCheck size={14} className="shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="space-y-2.5 mb-5">
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleAuth}
                className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 border border-[#101114]/14 rounded-full text-xs font-semibold text-[#101114] bg-white hover:bg-[#F5F3EF] transition cursor-pointer disabled:opacity-50"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={handleGithubAuth}
                className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 border border-[#101114]/14 rounded-full text-xs font-semibold text-[#101114] bg-white hover:bg-[#F5F3EF] transition cursor-pointer disabled:opacity-50"
              >
                <FiGithub size={15} aria-hidden="true" />
                <span>Continue with GitHub</span>
              </button>

              <div className="flex items-center gap-2 pt-2">
                <div className="flex-1 h-px bg-[#101114]/10" />
                <span className="text-[10px] text-[#787B87] font-bold uppercase tracking-wider">
                  Or with email
                </span>
                <div className="flex-1 h-px bg-[#101114]/10" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#525560] uppercase tracking-wider mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full p-3 text-sm bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white transition"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[#525560] uppercase tracking-wider mb-1">
                Email Address
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full p-3 text-sm bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white transition"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#525560] uppercase tracking-wider mb-1">
                  Phone Number (Optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full p-3 text-sm bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white transition"
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-[11px] font-semibold text-[#525560] uppercase tracking-wider">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setSuccessMsg('');
                        setMode('forgot');
                      }}
                      className="text-[11px] font-semibold text-[#3569F6] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full p-3 pr-10 text-sm bg-[#FBF6EF]/60 border border-[#101114]/12 rounded-xl text-[#101114] focus:outline-none focus:border-[#3569F6] focus:bg-white transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#787B87] hover:text-[#101114] cursor-pointer"
                  >
                    {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div className="flex items-start gap-2 pt-1 select-none">
                <input
                  type="checkbox"
                  id="popup-updates"
                  checked={updatesEnabled}
                  onChange={(e) => setUpdatesEnabled(e.target.checked)}
                  className="mt-0.5 cursor-pointer accent-[#3569F6]"
                />
                <label htmlFor="popup-updates" className="text-[11px] text-[#525560] cursor-pointer">
                  Send product updates &amp; feature announcements to my email.
                </label>
              </div>
            )}

            {authStage === 'waking' && (
              <div className="p-2.5 bg-[#FAF3D3] border border-[#D49A1A]/30 text-[#9A6E04] rounded-xl text-xs font-semibold text-center flex items-center justify-between gap-2">
                <span>Connecting to TonyCV cloud backend…</span>
                <button
                  type="button"
                  onClick={cancelPendingRequest}
                  className="px-2 py-0.5 rounded bg-white/80 text-[#101114] text-[11px] font-bold hover:bg-white cursor-pointer shrink-0"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-[#101114] hover:bg-[#3569F6] text-white font-semibold rounded-full text-sm shadow-md transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {mode === 'forgot' ? (
                <>
                  <FiMail size={15} />
                  <span>Request Password Reset</span>
                </>
              ) : loading ? (
                authStage === 'connecting' ? (
                  'Connecting to server...'
                ) : authStage === 'waking' ? (
                  'Waking server...'
                ) : authStage === 'ready' ? (
                  'Server ready...'
                ) : mode === 'register' ? (
                  'Creating Account...'
                ) : (
                  'Signing In...'
                )
              ) : mode === 'register' ? (
                'Create Account'
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-[#101114]/8 text-center text-xs text-[#525560]">
            {mode === 'forgot' ? (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setSuccessMsg('');
                  setMode('login');
                }}
                className="inline-flex items-center gap-1.5 text-[#3569F6] font-semibold hover:underline cursor-pointer"
              >
                <FiArrowLeft size={13} /> Back to Sign In
              </button>
            ) : mode === 'register' ? (
              <p>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('login');
                  }}
                  className="text-[#3569F6] font-semibold hover:underline cursor-pointer"
                >
                  Sign In Instead
                </button>
              </p>
            ) : (
              <p>
                New to TonyCV?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('register');
                  }}
                  className="text-[#3569F6] font-semibold hover:underline cursor-pointer"
                >
                  Create Account
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPopup;
