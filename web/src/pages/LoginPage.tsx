import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { login } from '../api/client';
import { TopBar } from '../components/Layout';
import { Alert } from '../components/Bits';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      await login(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar guest />
      <div className="auth-wrap">
        <div className="auth-art" aria-hidden="true" />
        <form className="auth-card" id="login-form" noValidate onSubmit={submit}>
          <div>
            <h1>Welcome back</h1>
            <p className="small" style={{ margin: '4px 0 0 0' }}>Log in to see what your groups are up to.</p>
          </div>
          <Alert id="error-box" message={error} />
          <label className="field">
            Email
            <input type="email" id="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            Password
            <input type="password" id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" className="btn" id="submit-btn" disabled={busy}>
            {busy ? 'Logging in...' : 'Log in'}
          </button>
          <p className="small" style={{ margin: 0 }}>
            New here? <Link to="/register">Make an account</Link>
          </p>
        </form>
      </div>
    </>
  );
}
