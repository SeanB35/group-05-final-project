import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../api/client';
import { useSession } from '../api/useSession';

// Pages that need a login. Logged-out visitors go to /login.
export function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession();
  const location = useLocation();

  // Make sure the saved session still works. If not, api() logs out and
  // this component sends the visitor to the login page.
  const loggedIn = Boolean(session);
  useEffect(() => {
    if (loggedIn) api('GET', '/auth/me').catch(() => {});
  }, [loggedIn]);

  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

// Login and sign-up pages. Logged-in visitors go home.
export function GuestOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session) return <Navigate to="/" replace />;
  return <>{children}</>;
}
