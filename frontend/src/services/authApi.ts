import type { UserRole, UserSession } from '../types';

const SESSION_KEY = 'kidneysense_session_v1';

/**
 * Clean auth boundary ready to swap with a real backend endpoint
 * (e.g., POST /api/auth/login returning JWT + user profile).
 */
export function loadSavedSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserSession;
    if (parsed && parsed.email && (parsed.role === 'patient' || parsed.role === 'doctor')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: UserSession): void {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function createUserSession(
  name: string,
  email: string,
  role: UserRole
): UserSession {
  const cleanEmail = email.trim().toLowerCase();
  const derivedName =
    name.trim() ||
    cleanEmail
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()) ||
    (role === 'doctor' ? 'Dr. Elena Rostova' : 'Sarah Jenkins');

  const session: UserSession = {
    name: derivedName,
    email: cleanEmail || (role === 'doctor' ? 'doctor@kidneysense.org' : 'patient@kidneysense.org'),
    role,
    signedInAt: new Date().toISOString(),
  };

  saveSession(session);
  return session;
}
