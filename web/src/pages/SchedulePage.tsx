import { useEffect, useState } from 'react';
import { Alert } from '../components/Bits';
import { loadSchedule, saveSchedule } from '../lib/schedule';
import { DAYS, HOURS, WEEK_GRID_STYLE, hourLabel, scrollToStartHour } from '../lib/time';
import type { WeekAvailability } from '../types';

// Your usual week. It repeats every week and is used to fill in event times.
export function SchedulePage() {
  const [week, setWeek] = useState<WeekAvailability | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadSchedule().then(setWeek, (err) => setError('Could not load your schedule. ' + err.message));
  }, []);

  function toggle(day: string, hour: string) {
    if (!week) return;
    const set = new Set(week[day] || []);
    if (set.has(hour)) set.delete(hour);
    else set.add(hour);
    setWeek({ ...week, [day]: [...set] });
    setStatus('You have unsaved changes.');
  }

  // Clicking a day's name fills the whole day, or clears it if it's already all free
  function toggleDay(day: string) {
    if (!week) return;
    const current = new Set(week[day] || []);
    const allFree = HOURS.every((h) => current.has(h));
    setWeek({ ...week, [day]: allFree ? [] : [...HOURS] });
    setStatus('You have unsaved changes.');
  }

  async function save() {
    if (!week) return;
    setError('');
    setBusy(true);
    setStatus('Saving...');
    try {
      await saveSchedule(week);
      setStatus('Saved.');
    } catch (err) {
      setStatus('');
      setError('Could not save your schedule. ' + (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="schedule-layout">
      <section className="box" style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        <Alert message={error} />
        <div className="spread">
          <h2 style={{ margin: 0 }}>Your usual week</h2>
          <div className="legend">
            <span><i className="key" style={{ background: '#eeffff' }} /> Busy</span>
            <span><i className="key" style={{ background: '#affc41' }} /> Free</span>
          </div>
        </div>

        <div className="week-wrap" ref={scrollToStartHour}>
          <div className="week" id="week-grid" style={WEEK_GRID_STYLE}>
            <div className="head" />
            {HOURS.map((h) => (
              <div className="head" key={h}>{hourLabel(h)}</div>
            ))}
            {week &&
              DAYS.map((day) => (
                <WeekRow
                  key={day}
                  day={day}
                  hours={week[day] || []}
                  onToggle={(h) => toggle(day, h)}
                  onToggleDay={() => toggleDay(day)}
                />
              ))}
          </div>
        </div>

        <div className="row">
          <button className="btn" id="save-btn" disabled={!week || busy} onClick={save}>Save my week</button>
          <p className="status-text" id="save-status" style={{ margin: 0 }}>{status}</p>
        </div>
      </section>

      <aside className="box-sea">
        <h3>How it works</h3>
        <p className="small">
          Click an hour to mark yourself free (green). Click it again to clear it. Click a day's name to fill or clear the whole day. This is your normal week and it
          repeats every week. Hours are in your own time zone. Hit Save when you're done.
        </p>
        <p className="small">On an event page, "Fill from my usual week" copies these hours in for you.</p>
      </aside>
    </div>
  );
}

function WeekRow({
  day,
  hours,
  onToggle,
  onToggleDay,
}: {
  day: string;
  hours: string[];
  onToggle: (hour: string) => void;
  onToggleDay: () => void;
}) {
  const selected = new Set(hours);
  return (
    <>
      <div
        className="day"
        role="button"
        tabIndex={0}
        title="Fill or clear the whole day"
        onClick={onToggleDay}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleDay();
          }
        }}
      >
        {day}
      </div>
      {HOURS.map((hour) => (
        <div
          key={hour}
          className={'slot' + (selected.has(hour) ? ' on' : '')}
          role="button"
          tabIndex={0}
          aria-pressed={selected.has(hour)}
          aria-label={day + ' ' + hourLabel(hour)}
          onClick={() => onToggle(hour)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggle(hour);
            }
          }}
        />
      ))}
    </>
  );
}
