import type { UserRole, UserSession } from '../types';

const SESSION_KEY = 'kidneysense_session_v1';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

interface BackendAuthResponse {
  message: string;
  access_token: string;
  token_type: string;
  expires_at: string;
  user: {
    id: number;
    email: string;
    role: UserRole;
    patient_id: number | null;
    full_name: string;
  };
}

function createSession(data: BackendAuthResponse): UserSession {
  return {
    name: data.user.full_name,
    email: data.user.email,
    role: data.user.role,
    signedInAt: new Date().toISOString(),
    accessToken: data.access_token,
    userId: data.user.id,
    patientId: data.user.patient_id,
  };
}

async function handleAuthRequest(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<UserSession> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    const detail = data?.detail;

    throw new Error(
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((item: { msg?: string }) => item.msg).join(', ')
          : data?.message || 'Authentication failed. Please try again.'
    );
  }

  const session = createSession(data as BackendAuthResponse);
  saveSession(session);

  return session;
}

export function loginWithBackend(
  email: string,
  password: string
): Promise<UserSession> {
  return handleAuthRequest('/api/auth/login', {
    email: email.trim().toLowerCase(),
    password,
  });
}

export function registerWithBackend(
  fullName: string,
  email: string,
  password: string,
  role: 'patient' | 'doctor' = 'patient',
  doctorIdCode?: string
): Promise<UserSession> {
  return handleAuthRequest('/api/auth/register', {
    full_name: fullName.trim(),
    email: email.trim().toLowerCase(),
    password,
    role,
    ...(doctorIdCode ? { doctor_id_code: doctorIdCode.trim() } : {}),
  });
}

export function loadSavedSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);

    if (!raw) return null;

    const parsed = JSON.parse(raw) as UserSession;

    if (
      parsed &&
      parsed.email &&
      parsed.accessToken &&
      typeof parsed.userId === 'number' &&
      (parsed.role === 'patient' || parsed.role === 'doctor')
    ) {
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
    // Storage may be unavailable.
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage may be unavailable.
  }
}

export async function logoutFromBackend(): Promise<void> {
  const session = loadSavedSession();

  try {
    if (session?.accessToken) {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          Accept: 'application/json',
        },
      });
    }
  } finally {
    clearSession();
  }
}

export async function getCurrentBackendUser(): Promise<unknown> {
  const session = loadSavedSession();

  if (!session?.accessToken) {
    throw new Error('You are not signed in.');
  }

  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      Accept: 'application/json',
    },
  });

  const data = await response.json();

  if (!response.ok) {
    clearSession();
    throw new Error(data?.detail || 'Your session has expired.');
  }

  return data;
}