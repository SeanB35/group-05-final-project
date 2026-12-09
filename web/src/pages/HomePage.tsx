import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { Alert } from '../components/Bits';
import { GroupForm, type GroupFormValues } from '../components/GroupForm';
import { Modal } from '../components/Modal';
import { loadSchedule, safeColor, saveSchedule } from '../lib/schedule';
import { DAYS_SUN_FIRST, HOURS, formatLocal, hourLabel } from '../lib/time';
import type { HomeData, Notification, WeekAvailability } from '../types';

export function HomePage() {
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState('');
  const [busyInvite, setBusyInvite] = useState<number | null>(null);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  const loadHome = useCallback(async () => {
    try {
      setHome(await api<HomeData>('GET', '/home'));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  async function answerGroupInvite(id: number, action: 'accept' | 'decline') {
    setError('');
    setBusyInvite(id);
    try {
      await api('POST', `/group-invites/${id}/${action}`);
      await loadHome();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyInvite(null);
    }
  }

  async function createGroup(values: GroupFormValues) {
    await api('POST', '/groups', values);
    setShowNewGroup(false);
    await loadHome();
  }

  const hasInvites = Boolean(home && (home.groupInvites.length || home.invites.length));

  return (
    <>
      <div className="banner">
        <div className="banner-text">
          <h1>OtterSync</h1>
          <p>Find a time that works for the whole raft.</p>
        </div>
      </div>

      <Alert message={error} />

      <div className="spread">
        <button className="btn" onClick={() => setShowNewGroup(true)}>+ New group</button>
        <button className="btn btn-light" id="notif-btn" onClick={() => setShowNotes(true)}>
          Notifications<span className="badge" id="notif-count">{home?.unreadNotificationsCount ?? 0}</span>
        </button>
      </div>

      <div className="two-col">
        <section className="box-sea">
          {hasInvites && home && (
            <div id="invites-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              <h2 style={{ margin: 0 }}>Waiting on you</h2>
              {home.groupInvites.map((inv) => (
                <div className="invite-row" key={'g' + inv.id}>
                  <span>
                    <strong>{inv.invitedBy}</strong> invited you to <strong>{inv.groupName}</strong>
                  </span>
                  <div className="row">
                    <button className="btn btn-yes" disabled={busyInvite === inv.id} onClick={() => answerGroupInvite(inv.id, 'accept')}>
                      Join
                    </button>
                    <button className="btn btn-no" disabled={busyInvite === inv.id} onClick={() => answerGroupInvite(inv.id, 'decline')}>
                      No thanks
                    </button>
                  </div>
                </div>
              ))}
              {home.invites.map((inv) => (
                <div className="invite-row" key={'e' + inv.id}>
                  <span>
                    <strong>{inv.name}</strong> ({inv.group}). {inv.rule}
                  </span>
                  <Link to={`/events/${inv.id}`} className="btn">Reply</Link>
                </div>
              ))}
            </div>
          )}

          <h2>Your groups</h2>
          <div id="groups-list" className="group-grid">
            {!home && !error && <div className="empty">Loading your groups...</div>}
            {home && home.groups.length === 0 && (
              <div className="empty">You're not in any groups yet. Make one, or accept an invite.</div>
            )}
            {home?.groups.map((g) => (
              <Link key={g.id} to={`/groups/${g.id}`} className="group-tile" style={{ background: safeColor(g.bg, '#e0d7f1') }}>
                <h3 style={{ color: safeColor(g.fg, '#3a2c28') }}>{g.name}</h3>
                <p>
                  <strong>Next: </strong>
                  {g.nextStart ? formatLocal(g.nextStart) : g.next.replace(/^Next:\s*/, '') || 'Nothing planned yet'}
                </p>
                <p className="members">{g.membersLabel}</p>
              </Link>
            ))}
          </div>
        </section>

        <FreeToday onError={setError} />
      </div>

      {showNewGroup && (
        <GroupForm
          mode="create"
          onClose={() => setShowNewGroup(false)}
          onSave={async (values) => {
            await createGroup(values);
          }}
        />
      )}

      {showNotes && (
        <NotificationsModal
          onClose={() => setShowNotes(false)}
          onCount={(n) => setHome((h) => (h ? { ...h, unreadNotificationsCount: n } : h))}
        />
      )}
    </>
  );
}

// Today's hours from the weekly schedule. Saves after every click.
function FreeToday({ onError }: { onError: (msg: string) => void }) {
  const today = DAYS_SUN_FIRST[new Date().getDay()];
  const [week, setWeek] = useState<WeekAvailability | null>(null);
  const [status, setStatus] = useState('');
  const saveChain = useRef(Promise.resolve());

  const load = useCallback(async () => {
    try {
      setWeek(await loadSchedule());
    } catch (err) {
      onError('Could not load your schedule. ' + (err as Error).message);
    }
  }, [onError]);

  useEffect(() => {
    load();
  }, [load]);

  function toggle(hour: string) {
    if (!week) return;
    const set = new Set(week[today] || []);
    if (set.has(hour)) set.delete(hour);
    else set.add(hour);
    const next = { ...week, [today]: [...set] };
    setWeek(next);
    setStatus('Saving...');
    // Saves run one after another, so a fast double click can't save out of order
    saveChain.current = saveChain.current
      .then(() => saveSchedule(next))
      .then(
        () => setStatus('Saved'),
        async (err) => {
          setStatus('');
          onError('Could not save your schedule. ' + (err as Error).message);
          await load();
        },
      );
  }

  const selected = new Set(week?.[today] || []);
  return (
    <section className="box">
      <h2>Free today?</h2>
      <p className="small" id="day-note" style={{ margin: 0 }}>
        Tap the hours you are free this {today}. Edit the whole week on My Schedule.
      </p>
      <div className="hour-grid" id="schedule-matrix-target">
        {week &&
          HOURS.map((hour) => (
            <div
              key={hour}
              className={'hour' + (selected.has(hour) ? ' on' : '')}
              role="button"
              tabIndex={0}
              aria-pressed={selected.has(hour)}
              onClick={() => toggle(hour)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggle(hour);
                }
              }}
            >
              {hourLabel(hour)}
            </div>
          ))}
      </div>
      <p className="status-text" id="schedule-status">{status}</p>
    </section>
  );
}

function NotificationsModal({ onClose, onCount }: { onClose: () => void; onCount: (n: number) => void }) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState('');
  // Kept in a ref so a new onCount from the parent doesn't reload the list
  const onCountRef = useRef(onCount);
  onCountRef.current = onCount;

  const load = useCallback(async () => {
    try {
      const data = await api<{ items: Notification[]; unreadCount: number }>('GET', '/notifications');
      setItems(data.items);
      onCountRef.current(data.unreadCount || 0);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markAllRead() {
    try {
      await api('POST', '/notifications/mark-all-read');
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Modal id="notif-modal" title="Notifications" onClose={onClose}>
      <div id="notif-list" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {error && <p className="error-text">{error}</p>}
        {!items && !error && <p className="status-text">Loading...</p>}
        {items && items.length === 0 && <p className="status-text">Nothing new.</p>}
        {items?.map((n) => {
          const cls = 'notif-item' + (n.isRead ? '' : ' unread');
          const body = (
            <>
              <strong>{n.title}</strong>
              <div>{n.body}</div>
              <small className="small">{n.when}</small>
            </>
          );
          const to = n.eventId ? `/events/${n.eventId}` : n.groupId ? `/groups/${n.groupId}` : null;
          return to ? (
            <Link key={n.id} to={to} className={cls}>{body}</Link>
          ) : (
            <div key={n.id} className={cls}>{body}</div>
          );
        })}
      </div>
      <div className="modal-buttons">
        <button className="btn btn-light" onClick={markAllRead}>Mark all as read</button>
        <button className="btn" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
