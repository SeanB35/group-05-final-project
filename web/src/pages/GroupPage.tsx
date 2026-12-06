import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useSession } from '../api/useSession';
import { Alert, Pill, rsvpLabel } from '../components/Bits';
import { EventForm } from '../components/EventForm';
import { GroupForm } from '../components/GroupForm';
import { splitEmails } from '../lib/schedule';
import { formatLocal, formatRange } from '../lib/time';
import type { EventDetail, EventSummary, GroupDetail } from '../types';

export function GroupPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const session = useSession();
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [events, setEvents] = useState<(EventSummary | EventDetail)[] | null>(null);
  const [fatal, setFatal] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<'event' | 'edit' | null>(null);

  const load = useCallback(async () => {
    let g: GroupDetail;
    try {
      g = await api<GroupDetail>('GET', `/groups/${id}`);
    } catch (err) {
      const status = (err as ApiError).status;
      setFatal(status === 403 || status === 404 ? "You aren't in this group, or it doesn't exist." : (err as Error).message);
      return;
    }
    setGroup(g);
    // The group call returns summary cards; each event call adds your RSVP
    // and everyone's answers.
    const results = await Promise.allSettled(g.events.map((e) => api<EventDetail>('GET', `/events/${e.id}`)));
    setEvents(
      results
        .map((r, i) => (r.status === 'fulfilled' ? r.value : g.events[i]))
        .filter((e) => e.status !== 'Cancelled'),
    );
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Runs an action, shows its error if it fails, then reloads the group.
  async function run(action: () => Promise<unknown>) {
    setError('');
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteGroup() {
    if (!group || !confirm(`Delete "${group.name}" and all its events for everyone? This can't be undone.`)) return;
    setBusy(true);
    try {
      await api('DELETE', `/groups/${id}`);
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function leaveGroup() {
    if (!group || !session || !confirm(`Leave "${group.name}"?`)) return;
    setBusy(true);
    try {
      await api('DELETE', `/groups/${id}/members/${session.user.id}`);
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (fatal) {
    return (
      <>
        <div id="fatal" className="empty">{fatal}</div>
        <Link to="/">Back to home</Link>
      </>
    );
  }
  if (!group) return <div className="empty">Loading...</div>;

  const isAdmin = group.role === 'Admin';
  const now = Date.now();
  const soonest = (events ?? [])
    .filter((e) => e.status === 'Confirmed' && e.confirmedStartTime && new Date(e.confirmedStartTime).getTime() >= now)
    .sort((a, b) => new Date(a.confirmedStartTime!).getTime() - new Date(b.confirmedStartTime!).getTime())[0];

  return (
    <>
      <Alert message={error} />

      <div className="title-band">
        <div>
          <h1 id="group-title">{group.name}</h1>
          {group.description && <p id="group-desc">{group.description}</p>}
        </div>
        <div className="row">
          <button className="btn" onClick={() => setModal('event')}>+ New event</button>
          {isAdmin && (
            <button className="btn btn-light" id="edit-group-btn" onClick={() => setModal('edit')}>Edit group</button>
          )}
          {isAdmin && (
            <button className="btn btn-danger" id="delete-group-btn" disabled={busy} onClick={deleteGroup}>Delete group</button>
          )}
          <button className="btn btn-light" id="leave-group-btn" disabled={busy} onClick={leaveGroup}>Leave</button>
        </div>
      </div>

      {soonest && (
        <div className="notice" id="soonest-banner">
          <strong>Up next: </strong>
          {soonest.name} on {formatLocal(soonest.confirmedStartTime)}
        </div>
      )}

      <div className="two-col">
        <section className="box">
          <h2>Events</h2>
          <div id="events-list" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!events && <div className="empty">Loading events...</div>}
            {events?.length === 0 && <div className="empty">No events yet. Make one and OtterSync will find a time.</div>}
            {events?.map((ev) => (
              <EventCard key={ev.id} ev={ev} isAdmin={isAdmin} busy={busy} run={run} />
            ))}
          </div>
        </section>

        <Members group={group} busy={busy} run={run} myId={session?.user.id} />
      </div>

      <Link to="/">Back to home</Link>

      {modal === 'event' && (
        <EventForm
          mode="create"
          onClose={() => setModal(null)}
          onSave={async (values) => {
            await api('POST', `/groups/${id}/events`, values);
            setModal(null);
            await load();
          }}
        />
      )}
      {modal === 'edit' && (
        <GroupForm
          mode="edit"
          initial={{ name: group.name, description: group.description ?? '', color: group.color }}
          onClose={() => setModal(null)}
          onSave={async (values) => {
            await api('PUT', `/groups/${id}`, values);
            setModal(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function EventCard({
  ev,
  isAdmin,
  busy,
  run,
}: {
  ev: EventSummary | EventDetail;
  isAdmin: boolean;
  busy: boolean;
  run: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const detail = 'invites' in ev ? ev : null;
  const isInvitee = Boolean(detail && ['pending', 'yes', 'no'].includes(detail.myResponse ?? '') && !detail.isCreator);
  const canPick = isInvitee || Boolean(detail?.isCreator);

  return (
    <div className="event-card">
      <div className="event-info">
        <div>
          <Link to={`/events/${ev.id}`} style={{ fontSize: 16, fontWeight: 'bold' }}>{ev.name}</Link>
          <Pill text={ev.status} bg={ev.pillBg} fg={ev.pillFg} />
        </div>
        <small className="small">
          {[ev.duration, ev.people, ev.progress, ev.location].filter(Boolean).join(', ')}
        </small>
        {ev.confirmedStartTime && (
          <small style={{ fontWeight: 'bold' }}>Set for {formatRange(ev.confirmedStartTime, ev.confirmedEndTime)}</small>
        )}
        {detail && detail.invites.length > 0 && (
          <div className="rsvp-line">
            {detail.invites.map((inv) => {
              const r = rsvpLabel(inv.response);
              return (
                <span key={inv.id}>
                  {inv.isYou ? 'You' : inv.name || inv.email}: <strong className={r.cls}>{r.text}</strong>
                </span>
              );
            })}
          </div>
        )}
      </div>
      <div className="row">
        {isInvitee && detail && (
          <>
            <button
              className={'btn btn-yes' + (detail.myResponse === 'yes' ? ' chosen' : '')}
              aria-pressed={detail.myResponse === 'yes'}
              disabled={busy}
              onClick={() => run(() => api('PUT', `/events/${ev.id}/respond`, { response: 'yes' }))}
            >
              Going
            </button>
            <button
              className={'btn btn-no' + (detail.myResponse === 'no' ? ' chosen' : '')}
              aria-pressed={detail.myResponse === 'no'}
              disabled={busy}
              onClick={() => run(() => api('PUT', `/events/${ev.id}/respond`, { response: 'no' }))}
            >
              Can't go
            </button>
          </>
        )}
        {canPick && (
          <Link to={`/events/${ev.id}`} className="btn">Pick my times</Link>
        )}
        {(detail?.isCreator || isAdmin) && (
          <button
            className="btn btn-light"
            disabled={busy}
            onClick={() => {
              if (confirm(`Cancel "${ev.name}" for everyone?`)) run(() => api('DELETE', `/events/${ev.id}`));
            }}
          >
            Cancel event
          </button>
        )}
      </div>
    </div>
  );
}

function Members({
  group,
  busy,
  run,
  myId,
}: {
  group: GroupDetail;
  busy: boolean;
  run: (action: () => Promise<unknown>) => Promise<void>;
  myId?: number;
}) {
  const [emails, setEmails] = useState('');
  const [note, setNote] = useState('');
  const isAdmin = group.role === 'Admin';

  async function invite(e: FormEvent) {
    e.preventDefault();
    setNote('');
    const list = splitEmails(emails);
    if (!list.length) return setNote('Type at least one email.');
    await run(async () => {
      const res = await api<{ invited: string[]; alreadyMembers: string[]; alreadyInvited: string[] }>(
        'POST',
        `/groups/${group.id}/invites`,
        { emails: list },
      );
      setEmails('');
      const parts = [];
      if (res.invited.length) parts.push(`Invited ${res.invited.join(', ')}.`);
      if (res.alreadyMembers.length) parts.push(`Already in the group: ${res.alreadyMembers.join(', ')}.`);
      if (res.alreadyInvited.length) parts.push(`Already invited: ${res.alreadyInvited.join(', ')}.`);
      setNote(parts.join(' '));
    });
  }

  return (
    <section className="box-sea">
      <h2>Members</h2>
      <ul className="member-list" id="roster-list">
        {group.members.map((m) => {
          const you = m.id === myId;
          return (
            <li key={m.id}>
              <span>
                {m.displayName || m.email}
                {you ? ' (you)' : ''}
                <br />
                <small className="small">{m.email}</small>
              </span>
              <span className="member-actions">
                <span className="role">{m.role}</span>
                {isAdmin && !you && (
                  <>
                    <button
                      className="btn btn-light btn-small"
                      disabled={busy}
                      onClick={() =>
                        run(() =>
                          api('PATCH', `/groups/${group.id}/members/${m.id}`, {
                            role: m.role === 'Admin' ? 'Member' : 'Admin',
                          }),
                        )
                      }
                    >
                      {m.role === 'Admin' ? 'Make member' : 'Make admin'}
                    </button>
                    <button
                      className="btn btn-danger btn-small"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(`Remove ${m.displayName} from the group?`)) {
                          run(() => api('DELETE', `/groups/${group.id}/members/${m.id}`));
                        }
                      }}
                    >
                      Remove
                    </button>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <form onSubmit={invite} className="form-stack" style={{ marginTop: 16 }}>
        <label className="field">
          Invite people <small>Emails, separated by commas</small>
          <input type="text" id="invite-emails" value={emails} onChange={(e) => setEmails(e.target.value)} />
        </label>
        <div className="row">
          <button type="submit" className="btn" disabled={busy}>Send invites</button>
        </div>
        {note && <p className="small" id="invite-note" style={{ margin: 0 }}>{note}</p>}
      </form>
    </section>
  );
}
