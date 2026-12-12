/**
 * backendReady.js — Single-flight backend readiness manager
 *
 * Ensures multiple concurrent components share ONE health-poll loop without
 * letting one caller's abort cancel another caller's wait, and broadcasts
 * stage transitions ('connecting' | 'waking' | 'ready' | 'timeout') to all
 * active subscribers.
 */

import { pollUntilHealthy } from './health';

let _readinessPromise = null;
let _confirmedHealthy = false;
let _lastHealthyAt = 0;
let _currentStage = null;
const _stageListeners = new Set();

const HEALTHY_TTL_MS = 3 * 60 * 1000;

function _emitStage(stage) {
  _currentStage = stage;
  _stageListeners.forEach((cb) => {
    try {
      cb?.(stage);
    } catch {
      // ignore listener errors
    }
  });
}

/**
 * Ensure the backend is ready before performing an operation.
 *
 * @param {function} [onStageChange]
 * @param {AbortSignal} [signal]
 * @returns {Promise<boolean>}
 */
export async function ensureBackendReady(onStageChange, signal) {
  if (signal?.aborted) {
    return false;
  }

  if (_confirmedHealthy && Date.now() - _lastHealthyAt < HEALTHY_TTL_MS) {
    onStageChange?.('ready');
    return true;
  }

  if (onStageChange) {
    _stageListeners.add(onStageChange);
  }

  if (_readinessPromise) {
    onStageChange?.(_currentStage || 'connecting');
  } else {
    onStageChange?.('connecting');
    _readinessPromise = _runHealthCheck(_emitStage)
      .then((ok) => {
        if (ok) {
          _confirmedHealthy = true;
          _lastHealthyAt = Date.now();
          _emitStage('ready');
        }
        return ok;
      })
      .finally(() => {
        _readinessPromise = null;
        _currentStage = null;
      });
  }

  try {
    if (!signal) {
      return await _readinessPromise;
    }

    return await new Promise((resolve) => {
      const onAbort = () => {
        signal.removeEventListener('abort', onAbort);
        resolve(false);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      _readinessPromise.then((res) => {
        signal.removeEventListener('abort', onAbort);
        resolve(Boolean(res) && !signal.aborted);
      });
    });
  } finally {
    if (onStageChange) {
      _stageListeners.delete(onStageChange);
    }
  }
}

export function isBackendCurrentlyReady() {
  return _confirmedHealthy && Date.now() - _lastHealthyAt < HEALTHY_TTL_MS;
}

export function markBackendUnhealthy() {
  _confirmedHealthy = false;
  _lastHealthyAt = 0;
}

export function resetBackendState() {
  _confirmedHealthy = false;
  _lastHealthyAt = 0;
  _readinessPromise = null;
  _currentStage = null;
  _stageListeners.clear();
}

async function _runHealthCheck(onStageChange) {
  try {
    return await pollUntilHealthy(onStageChange);
  } catch {
    return false;
  }
}
