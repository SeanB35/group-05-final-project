// Talking to the API: adds the login token, refreshes it once when it has
// expired, and turns error responses into ApiError with a readable message.
import { getSession, setSession } from './session';
import type { Session, User } from '../types';

const API = '/api';

export class ApiError extends Error {
  status: number;
  field?: string;
  constructor(message: string, status: number, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

interface ErrorBody {
  error?: { message?: string; details?: { field?: string; message: string }[] };
}

function toError(data: ErrorBody | null, status: number): ApiError {
  const e = data?.error;
  if (e?.details?.length) {
    const field = e.details[0].field?.replace(/^body\./, '');
    return new ApiError(e.details.map((d) => d.message).join(' '), status, field);
  }
  return new ApiError(e?.message || 'Something went wrong. Please try again.', status);
}

async function readJson<T>(res: Response): Promise<T | null> {
  if (res.status === 204) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// Refresh tokens are single use, so requests that fail at the same time
// share one refresh call.
let refreshing: Promise<boolean> | null = null;

function refreshTokens(): Promise<boolean> {
  if (refreshing) return refreshing;
  const s = getSession();
  if (!s?.refreshToken) return Promise.resolve(false);

  refreshing = (async () => {
    try {
      const res = await fetch(API + '/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: s.refreshToken }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      const current = getSession();
      if (!current) return false;
      setSession({ ...current, accessToken: data.accessToken, refreshToken: data.refreshToken });
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

// api('GET', '/groups') -> parsed JSON, or throws ApiError
export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const send = () => {
    const s = getSession();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (s?.accessToken) headers.Authorization = 'Bearer ' + s.accessToken;
    return fetch(API + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  };

  let res: Response;
  try {
    res = await send();
    if (res.status === 401 && getSession()) {
      if (await refreshTokens()) res = await send();
      // Still not allowed: the session is gone, so log out (the app then
      // shows the login page).
      if (res.status === 401) setSession(null);
    }
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }

  const data = await readJson<T & ErrorBody>(res);
  if (!res.ok) throw toError(data, res.status);
  return data as T;
}

// ---------- login, sign up, log out ----------
interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

function save(data: AuthResponse): User {
  const session: Session = { accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user };
  setSession(session);
  return data.user;
}

export async function login(email: string, password: string) {
  return save(await api<AuthResponse>('POST', '/auth/login', { email, password }));
}

export async function register(name: string, email: string, password: string) {
  const body: Record<string, string> = { email, password };
  if (name) body.name = name; // name is optional on the API
  return save(await api<AuthResponse>('POST', '/auth/register', body));
}

export async function logout() {
  const s = getSession();
  if (s?.refreshToken) {
    try {
      await fetch(API + '/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: s.refreshToken }),
      });
    } catch {
      /* log out locally even if the request fails */
    }
  }
  setSession(null);
}
