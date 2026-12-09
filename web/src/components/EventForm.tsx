import { useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { splitEmails } from '../lib/schedule';

export interface EventFormValues {
  name: string;
  minDurationMinutes: number;
  minAttendees: number;
  location: string;
  inviteEmails?: string[];
}

// Pop-up for making a new event or editing one (no invites when editing).
export function EventForm({
  mode,
  initial,
  onSave,
  onClose,
}: {
  mode: 'create' | 'edit';
  initial?: Partial<EventFormValues>;
  onSave: (values: EventFormValues) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [duration, setDuration] = useState(String(initial?.minDurationMinutes ?? 60));
  const [people, setPeople] = useState(String(initial?.minAttendees ?? 2));
  const [location, setLocation] = useState(initial?.location ?? '');
  const [emails, setEmails] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const minDurationMinutes = Number(duration);
    const minAttendees = Number(people);
    if (!name.trim()) return setError('Give the event a name.');
    if (!Number.isInteger(minDurationMinutes) || minDurationMinutes < 15 || minDurationMinutes > 1440) {
      return setError('Length has to be between 15 and 1440 minutes.');
    }
    if (!Number.isInteger(minAttendees) || minAttendees < 1 || minAttendees > 50) {
      return setError('Number of people has to be between 1 and 50.');
    }
    const values: EventFormValues = { name: name.trim(), minDurationMinutes, minAttendees, location: location.trim() };
    if (mode === 'create') {
      const list = splitEmails(emails);
      if (list.length) values.inviteEmails = list;
    }
    setBusy(true);
    try {
      await onSave(values);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal id="event-modal" title={mode === 'create' ? 'New event' : 'Edit event'} onClose={onClose}>
      <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="field">
          Event name
          <input type="text" id="event-name" maxLength={200} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          How long? <small>Minutes, at least 15</small>
          <input type="number" id="event-duration" min={15} max={1440} step={15} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
        <label className="field">
          How many people need to come? <small>Counting the person who made it</small>
          <input type="number" id="event-people" min={1} max={50} value={people} onChange={(e) => setPeople(e.target.value)} />
        </label>
        <label className="field">
          Where? <small>Optional. A city, for the weather forecast</small>
          <input type="text" id="event-location" maxLength={120} placeholder="Charlotte, NC" value={location} onChange={(e) => setLocation(e.target.value)} />
        </label>
        {mode === 'create' && (
          <label className="field">
            Invite people <small>Emails, separated by commas</small>
            <input type="text" id="event-emails" value={emails} onChange={(e) => setEmails(e.target.value)} />
          </label>
        )}
        <p className="error-text" id="event-error" role="alert">{error}</p>
        <div className="modal-buttons">
          <button type="button" className="btn btn-light" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" id="event-btn" disabled={busy}>
            {mode === 'create' ? 'Create event' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
