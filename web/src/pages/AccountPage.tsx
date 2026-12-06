import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { setSession, updateSessionUser } from '../api/session';
import { Alert } from '../components/Bits';

interface Profile {
  user_id: number;
  name: string;
  email: string;
}
interface Prefs {
  prefInvites: boolean;
  prefConfirmed: boolean;
  prefEmail: boolean;
}

// Your profile (read and update), notification settings, and deleting the
// account. Together with sign-up this is the full CRUD for users.
export function AccountPage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    api<Profile>('GET', '/account/profile').then(
      (p) => {
        setProfile(p);
        setName(p.name);
        setEmail(p.email);
      },
      (err) => setError(err.message),
    );
    api<Prefs>('GET', '/account/preferences').then(setPrefs, () => {});
  }, []);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaved('');
    if (!name.trim()) return setError('Your name cannot be empty.');
    setBusy(true);
    try {
      const updated = await api<Profile>('PUT', '/account/profile', { name: name.trim(), email: email.trim() });
      setProfile(updated);
      updateSessionUser({ name: updated.name, email: updated.email });
      setSaved('Profile saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function togglePref(key: keyof Prefs) {
    if (!prefs) return;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      setPrefs(await api<Prefs>('PUT', '/account/preferences', { [key]: next[key] }));
    } catch (err) {
      setPrefs(prefs);
      setError((err as Error).message);
    }
  }

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    setDeleteError('');
    if (!password) return setDeleteError('Enter your password to confirm.');
    if (!confirm('Delete your account for good? Your events and any groups where you are the only member will be deleted.')) {
      return;
    }
    setBusy(true);
    try {
      await api('DELETE', '/account', { password });
      setSession(null);
      navigate('/login', { replace: true });
    } catch (err) {
      setDeleteError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="title-band">
        <div>
          <h1>Your account</h1>
          <p>{profile ? profile.email : 'Loading...'}</p>
        </div>
      </div>

      <Alert message={error} />

      <div className="two-col">
        <section className="box">
          <h2>Profile</h2>
          <form className="form-stack" id="profile-form" noValidate onSubmit={saveProfile}>
            <label className="field">
              Name
              <input type="text" id="profile-name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              Email
              <input type="email" id="profile-email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <div className="row">
              <button type="submit" className="btn" id="profile-save" disabled={busy || !profile}>Save profile</button>
              <span className="status-text" id="profile-status" style={{ margin: 0 }}>{saved}</span>
            </div>
          </form>
        </section>

        <section className="box-sea">
          <h2>Notifications</h2>
          {prefs ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="check">
                <input type="checkbox" checked={prefs.prefInvites} onChange={() => togglePref('prefInvites')} />
                Tell me when I'm invited to something
              </label>
              <label className="check">
                <input type="checkbox" checked={prefs.prefConfirmed} onChange={() => togglePref('prefConfirmed')} />
                Tell me when an event is confirmed
              </label>
              <label className="check">
                <input type="checkbox" checked={prefs.prefEmail} onChange={() => togglePref('prefEmail')} />
                Also send these by email
              </label>
            </div>
          ) : (
            <p className="small">Loading...</p>
          )}
        </section>
      </div>

      <section className="danger-zone">
        <h2>Delete account</h2>
        <p className="small" style={{ marginTop: 0 }}>
          This removes your account, your free times and events you made. Groups where you are the only member are
          deleted too. In shared groups, someone else becomes admin.
        </p>
        <form className="form-stack" id="delete-form" onSubmit={deleteAccount}>
          <label className="field">
            Password
            <input type="password" id="delete-password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <p className="error-text" id="delete-error" role="alert">{deleteError}</p>
          <div className="row">
            <button type="submit" className="btn btn-danger" id="delete-account-btn" disabled={busy}>Delete my account</button>
          </div>
        </form>
      </section>
    </>
  );
}
