const AUTH_STORAGE_KEY = 'pf_auth_session_v1';
const AUTH_TTL_MS = 24 * 60 * 60 * 1000; // 24h

type StoredAuthSession = {
  authenticated?: boolean;
  expiresAt?: number;
};

const canUseStorage = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

const parseStoredSession = (): StoredAuthSession | null => {
  if (!canUseStorage()) return null;
  const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredAuthSession;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
};

export const clearAuthSession = () => {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
};

export const hasValidAuthSession = (now = Date.now()) => {
  const session = parseStoredSession();
  if (!session) return false;
  const authenticated = session.authenticated === true;
  const expiresAt = Number(session.expiresAt);
  const valid = authenticated && Number.isFinite(expiresAt) && expiresAt > now;
  if (!valid) clearAuthSession();
  return valid;
};

export const persistAuthSession = (now = Date.now()) => {
  if (!canUseStorage()) return;
  const session: StoredAuthSession = {
    authenticated: true,
    expiresAt: now + AUTH_TTL_MS,
  };
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
};

