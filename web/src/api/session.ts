// Login session kept in localStorage, plus a tiny subscribe API so React
// re-renders when someone logs in or out (or the session expires).
import type { Session, User } from '../types';

const SESSION_KEY = 'ottersyncSession';
type Listener = (session: Session | null) => void;
const listeners = new Set<Listener>();

export function getSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setSession(session: Session | null) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
  listeners.forEach((fn) => fn(session));
}

export function updateSessionUser(user: Partial<User>) {
  const s = getSession();
  if (s) setSession({ ...s, user: { ...s.user, ...user } });
}

export function onSessionChange(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
