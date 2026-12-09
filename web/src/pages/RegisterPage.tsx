import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { register } from '../api/client';
import { TopBar } from '../components/Layout';
import { Alert } from '../components/Bits';

export function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.email.trim()) return setError('Enter your email.');
    if (form.password.length < 6) return setError('Password needs at least 6 characters.');
    if (form.password !== form.confirm) return setError("The passwords don't match.");

    setBusy(true);
    try {
      await register(form.name.trim(), form.email.trim(), form.password);
      navigate('/', { replace: true });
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
        <form className="auth-card" id="register-form" noValidate onSubmit={submit}>
          <div>
            <h1>Join OtterSync</h1>
            <p className="small" style={{ margin: '4px 0 0 0' }}>
              Plan things with your friends without the group chat chaos.
            </p>
          </div>
          <Alert id="error-box" message={error} />
          <label className="field">
            Name <small>Optional</small>
            <input type="text" id="name" autoComplete="name" maxLength={100} value={form.name} onChange={set('name')} />
          </label>
          <label className="field">
            Email
            <input type="email" id="email" autoComplete="email" value={form.email} onChange={set('email')} />
          </label>
          <label className="field">
            Password <small>At least 6 characters</small>
            <input type="password" id="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
          </label>
          <label className="field">
            Type it again
            <input type="password" id="confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
          </label>
          <button type="submit" className="btn" id="submit-btn" disabled={busy}>
            {busy ? 'Making your account...' : 'Make my account'}
          </button>
          <p className="small" style={{ margin: 0 }}>
            Already have one? <Link to="/login">Log in</Link>
          </p>
        </form>
      </div>
    </>
  );
}
