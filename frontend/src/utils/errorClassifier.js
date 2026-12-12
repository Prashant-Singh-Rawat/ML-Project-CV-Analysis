/**
 * errorClassifier.js — Stage-aware error message classification
 *
 * Clearly distinguishes cold-start delays, network/CORS failures, request timeouts,
 * authentication errors (401/403/409/423), and server validation errors (400/413/408/5xx).
 */

export function classifyError(err) {
  if (!err) {
    return 'An unexpected error occurred. Please try again.';
  }

  // User or component unmount cancellation
  if (err.name === 'AbortError' || err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
    return 'Request cancelled.';
  }

  // Cold-start warm-up timeout (backend did not wake within window)
  if (err.code === 'WARMUP_TIMEOUT') {
    return (
      "TonyCV's AI server couldn't be reached after waiting for warm-up. " +
      'If the server is cold-starting on free hosting, please wait a few seconds and retry.'
    );
  }

  const reqUrl = String(err.config?.url || '');
  const isAuthReq = reqUrl.includes('/auth/');

  // Request timeout during active HTTP request
  if (err.code === 'ECONNABORTED' || err.message?.toLowerCase().includes('timeout')) {
    if (isAuthReq) {
      return 'Authentication timed out while waiting for the server. Please verify your connection and click Retry.';
    }
    return (
      'The analysis is taking longer than expected. ' +
      'Your file is still selected — click Retry without re-uploading.'
    );
  }

  // No response at all — offline, server crashed, DNS error, or CORS block
  if (!err.response) {
    if (import.meta.env.DEV) {
      console.error('[TonyCV] Network/CORS error:', err.message, err);
    }
    return (
      'Cannot reach the TonyCV backend server (network or CORS issue). ' +
      'Please check your internet connection or verify the backend is running, then try again.'
    );
  }

  const status = err.response?.status;
  const detail = err.response?.data?.detail;

  if (status === 400) {
    if (detail?.toLowerCase().includes('empty') || detail?.toLowerCase().includes('unreadable')) {
      return 'Your file appears empty or unreadable. Please upload a clear PDF, DOCX, or high-resolution resume image.';
    }
    return detail || 'Invalid request. Please check your file or inputs and try again.';
  }

  if (status === 408) {
    return (
      'Resume parsing timed out. Your file may be too large or complex. ' +
      'Try compressing it or saving as a simpler PDF/DOCX.'
    );
  }

  if (status === 401) {
    if (detail) return detail;
    return isAuthReq
      ? 'Invalid email or password. Please try again.'
      : 'Session expired. Please log in again and retry.';
  }

  if (status === 403) {
    return detail || 'You do not have permission to perform this action.';
  }

  if (status === 409) {
    return detail || 'An account with this email already exists.';
  }

  if (status === 413) {
    return detail || 'Uploaded file exceeds the 10 MB size limit.';
  }

  if (status === 423) {
    return detail || 'Your account is temporarily locked due to too many failed attempts. Please wait 15 minutes.';
  }

  if (status === 429) {
    return detail || 'Too many requests in a short period. Please wait a moment and try again.';
  }

  if (status === 404) {
    return 'The requested service endpoint was not found. Please contact support if this persists.';
  }

  if (status >= 500) {
    return (
      'The AI server encountered an internal error. ' +
      'This is usually temporary — please try again in a few seconds. ' +
      (detail ? `(${detail})` : '')
    ).trim();
  }

  return detail || err.message || 'Request failed. Please try again.';
}
