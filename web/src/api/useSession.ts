import { useEffect, useState } from 'react';
import { getSession, onSessionChange } from './session';
import type { Session } from '../types';

// The current login session; the component re-renders on login/logout.
export function useSession(): Session | null {
  const [session, setState] = useState<Session | null>(getSession);
  useEffect(() => onSessionChange(setState), []);
  return session;
}
