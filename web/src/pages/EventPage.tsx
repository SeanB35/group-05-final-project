import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { Alert, Pill, rsvpLabel } from '../components/Bits';
import { EventForm } from '../components/EventForm';
import { loadSchedule } from '../lib/schedule';
import {
  DAYS_SUN_FIRST,
  HOURS,
  WEEK_GRID_STYLE,
  cellsToSlots,
  dateLabel,
  formatRange,
  hourLabel,
  localDate,
  nextDates,
  scrollToStartHour,
  slotsToCells,
  zoneName,
} from '../lib/time';
import type { EventDetail, Slot, Weather } from '../types';

export function EventPage() {
  const { id } = useParams();
  const [ev, setEv] = useState<EventDetail | null>(null);
  const [fatal, setFatal] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [weather, setWeather] = useState<Weather | null>(null);

  // The grid: local "YYYY-MM-DD|HH:00" cells, plus saved times that don't fit
  // the grid (sent back unchanged so they aren't lost).
  const dates = useMemo(() => nextDates(7), []);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [otherSlots, setOtherSlots] = useState<Slot[]>([]);
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    let data: EventDetail;
    try {
      data = await api<EventDetail>('GET', `/events/${id}`);
    } catch (err) {
      const s = (err as ApiError).status;
      setFatal(s === 403 || s === 404 ? "This event doesn't exist, or you weren't invited to it." : (err as Error).message);
      return;
    }
    setEv(data);
    document.title = data.name + ' - OtterSync';

    api<{ slots: Slot[] }>('GET', `/events/${id}/availability`).then(
      (mine) => {
        const { picked: cells, other } = slotsToCells(mine.slots || [], dates);
        setPicked(cells);
        setOtherSlots(other);
      },
      () => setPicked(new Set()),
    );
    api<Weather>('GET', `/events/${id}/weather`).then(setWeather, () => setWeather(null));
  }, [id, dates]);

  useEffect(() => {
    load();
    return () => {
      document.title = 'OtterSync';
    };
  }, [load]);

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

  function toggle(key: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    setStatus('Not sent yet.');
  }

  // Clicking a date fills every hour that day, or clears them if they're already all picked
  function toggleDay(date: string) {
    setPicked((prev) => {
      const keys = HOURS.map((h) => date + '|' + h);
      const allPicked = keys.every((k) => prev.has(k));
      const next = new Set(prev);
      for (const k of keys) {
        if (allPicked) next.delete(k);
        else next.add(k);
      }
      return next;
    });
    setStatus('Not sent yet.');
  }

  async function fillFromWeek() {
    setError('');
    try {
      const week = await loadSchedule();
      const next = new Set(picked);
      for (const date of dates) {
        const dayName = DAYS_SUN_FIRST[localDate(date).getDay()];
        for (const h of week[dayName] || []) if (HOURS.includes(h)) next.add(date + '|' + h);
      }
      setPicked(next);
      setStatus(next.size ? 'Filled in from My Schedule. Not sent yet.' : 'Your usual week is empty. Set it up on My Schedule.');
    } catch (err) {
      setError('Could not load your usual week. ' + (err as Error).message);
    }
  }

  async function sendTimes() {
    setError('');
    const slots = cellsToSlots(picked).concat(otherSlots);
    if (!slots.length) {
      setStatus('Pick at least one hour first.');
      return;
    }
    setBusy(true);
    setStatus('Sending...');
    try {
      const res = await api<{ status: string }>('POST', `/events/${id}/availability`, { slots });
      await load();
      setStatus(
        res.status === 'Confirmed'
          ? 'Sent. There is a time that works, so the event is confirmed.'
          : 'Sent. Waiting on more people.',
      );
    } catch (err) {
      setStatus('');
      setError((err as Error).message);
    } finally {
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
  if (!ev) return <div className="empty">Loading...</div>;

  const cancelled = ev.status === 'Cancelled';
  const isInvitee = ['pending', 'yes', 'no'].includes(ev.myResponse ?? '') && !ev.isCreator;
  const canShare = (ev.isCreator || isInvitee) && !cancelled;
  const maker = ev.isCreator ? 'You' : ev.creatorName || 'Organizer';

  return (
    <>
      <Alert message={error} />

      <div className="title-band">
        <div>
          <h1 id="event-title">
            {ev.name}
            <Pill text={ev.status} bg={ev.pillBg} fg={ev.pillFg} />
          </h1>
          <p id="event-group">
            In <Link to={`/groups/${ev.groupId}`}>{ev.groupName || 'a group'}</Link>
            {ev.location ? ` · ${ev.location}` : ''}
          </p>
        </div>
        <div className="row" id="answer-buttons">
          {isInvitee && !cancelled && (
            <>
              <button
                className={'btn btn-yes' + (ev.myResponse === 'yes' ? ' chosen' : '')}
                aria-pressed={ev.myResponse === 'yes'}
                disabled={busy}
                onClick={() => run(() => api('PUT', `/events/${id}/respond`, { response: 'yes' }))}
              >
                Going
              </button>
              <button
                className={'btn btn-no' + (ev.myResponse === 'no' ? ' chosen' : '')}
                aria-pressed={ev.myResponse === 'no'}
                disabled={busy}
                onClick={() => run(() => api('PUT', `/events/${id}/respond`, { response: 'no' }))}
              >
                Can't go
              </button>
            </>
          )}
        </div>
      </div>

      {(ev.confirmedStartTime || cancelled) && (
        <div className="notice" id="confirmed-note">
          {cancelled ? (
            'This event was cancelled.'
          ) : (
            <>
              <strong>Set for </strong>
              {formatRange(ev.confirmedStartTime, ev.confirmedEndTime)} ({zoneName()})
            </>
          )}
        </div>
      )}

      <div className="two-col">
        {canShare ? (
          <section className="box" id="times-box" style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <div className="spread">
              <h2 style={{ margin: 0 }}>When are you free?</h2>
              <div className="legend">
                <span><i className="key" style={{ background: '#eeffff' }} /> Busy</span>
                <span><i className="key" style={{ background: '#affc41' }} /> Free</span>
              </div>
            </div>
            <p className="small" style={{ margin: 0 }}>
              Click the hours you could make it over the next week, or click a date to pick the whole day. Times are in your time zone (
              <span id="zone-name">{zoneName()}</span>). Sending your times also counts as saying you're going.
            </p>
            <div className="week-wrap" ref={scrollToStartHour}>
              <div className="week" id="days-grid" style={WEEK_GRID_STYLE}>
                <div className="head" />
                {HOURS.map((h) => (
                  <div className="head" key={h}>{hourLabel(h)}</div>
                ))}
                {dates.map((date) => (
                  <DayRow key={date} date={date} picked={picked} onToggle={toggle} onToggleDay={() => toggleDay(date)} />
                ))}
              </div>
            </div>
            <div className="row">
              <button className="btn" id="send-btn" disabled={busy} onClick={sendTimes}>Send my times</button>
              <button className="btn btn-light" id="fill-btn" onClick={fillFromWeek}>Fill from my usual week</button>
              <button
                className="btn btn-light"
                id="clear-btn"
                onClick={() => {
                  setPicked(new Set());
                  setStatus('Cleared. Not sent yet.');
                }}
              >
                Clear
              </button>
            </div>
            <p className="status-text" id="times-status" style={{ margin: 0 }}>{status}</p>
          </section>
        ) : (
          <section className="box">
            <h2>When are you free?</h2>
            <p className="small">
              {cancelled ? 'This event was cancelled.' : 'Only the person who made this event and the people invited can share times.'}
            </p>
          </section>
        )}

        <section className="box-sea">
          <h2>Details</h2>
          <p id="event-rules" style={{ margin: '0 0 6px 0' }}>{[ev.duration, ev.people].filter(Boolean).join(', ')}</p>
          <p className="small" id="event-progress" style={{ margin: '0 0 16px 0' }}>{ev.progress}</p>

          <WeatherCard weather={weather} location={ev.location} />

          <h3 style={{ marginTop: 16 }}>Who's coming</h3>
          <ul className="member-list" id="people-list">
            <li>
              <span>
                {maker}
                <br />
                <small className="small">made this event</small>
              </span>
              <strong className="rsvp-yes">Going</strong>
            </li>
            {ev.invites.map((inv) => {
              const r = rsvpLabel(inv.response);
              return (
                <li key={inv.id}>
                  <span>{inv.isYou ? 'You' : inv.name || inv.email}</span>
                  <strong className={r.cls}>{r.text}</strong>
                </li>
              );
            })}
          </ul>

          {ev.canManage && !cancelled && (
            <div className="row" id="manage-area" style={{ marginTop: 16 }}>
              <button className="btn btn-light" id="edit-event-btn" onClick={() => setEditing(true)}>Edit event</button>
              <button
                className="btn btn-danger"
                disabled={busy}
                onClick={() => {
                  if (confirm(`Cancel "${ev.name}" for everyone?`)) run(() => api('DELETE', `/events/${id}`));
                }}
              >
                Cancel event
              </button>
            </div>
          )}
        </section>
      </div>

      <Link to="/">Back to home</Link>

      {editing && (
        <EventForm
          mode="edit"
          initial={{
            name: ev.name,
            minDurationMinutes: ev.minDurationMinutes,
            minAttendees: ev.minAttendees,
            location: ev.location ?? '',
          }}
          onClose={() => setEditing(false)}
          onSave={async (values) => {
            await api('PUT', `/events/${id}`, values);
            setEditing(false);
            await load();
          }}
        />
      )}
    </>
  );
}

function DayRow({
  date,
  picked,
  onToggle,
  onToggleDay,
}: {
  date: string;
  picked: Set<string>;
  onToggle: (key: string) => void;
  onToggleDay: () => void;
}) {
  return (
    <>
      <div
        className="day"
        role="button"
        tabIndex={0}
        title="Pick or clear the whole day"
        onClick={onToggleDay}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleDay();
          }
        }}
      >
        {dateLabel(date)}
      </div>
      {HOURS.map((hour) => {
        const key = date + '|' + hour;
        const on = picked.has(key);
        return (
          <div
            key={key}
            className={'slot' + (on ? ' on' : '')}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={dateLabel(date) + ' ' + hourLabel(hour)}
            onClick={() => onToggle(key)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggle(key);
              }
            }}
          />
        );
      })}
    </>
  );
}

// Forecast from Open-Meteo for the confirmed time (the "extra" external API)
function WeatherCard({ weather, location }: { weather: Weather | null; location: string | null }) {
  if (!weather) return null;
  if (!weather.available) {
    return (
      <div className="weather" id="weather-box">
        <span className="small">
          <strong>Weather{location ? ` in ${location}` : ''}: </strong>
          {weather.reason}
        </span>
      </div>
    );
  }
  return (
    <div className="weather" id="weather-box">
      <span className="temp">{weather.temperatureF}°F</span>
      <span>
        <strong>{weather.summary}</strong>
        {weather.precipitationChance !== null && <>, {weather.precipitationChance}% chance of rain</>}
        <br />
        <small className="small">
          {weather.place} · forecast by{' '}
          <a
            href={weather.source === 'MET Norway' ? 'https://api.met.no/' : 'https://open-meteo.com/'}
            target="_blank"
            rel="noreferrer"
          >
            {weather.source}
          </a>
        </small>
      </span>
    </div>
  );
}
