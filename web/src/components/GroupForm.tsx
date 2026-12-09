import { useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { splitEmails } from '../lib/schedule';
import { GROUP_COLORS, type GroupColor } from '../types';

export interface GroupFormValues {
  name: string;
  description: string;
  color: GroupColor;
  inviteEmails?: string[];
}

// Pop-up for making a new group or editing one (no invites when editing).
export function GroupForm({
  mode,
  initial,
  onSave,
  onClose,
}: {
  mode: 'create' | 'edit';
  initial?: Partial<GroupFormValues>;
  onSave: (values: GroupFormValues) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [color, setColor] = useState<GroupColor>(initial?.color ?? 'blue');
  const [emails, setEmails] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Give your group a name.');
    const values: GroupFormValues = { name: name.trim(), description: description.trim(), color };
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
    <Modal id="group-modal" title={mode === 'create' ? 'New group' : 'Edit group'} onClose={onClose}>
      <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="field">
          Group name
          <input type="text" id="group-name" maxLength={150} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          Description <small>Optional</small>
          <input type="text" id="group-desc-input" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="field">
          Color
          <select id="group-color" value={color} onChange={(e) => setColor(e.target.value as GroupColor)}>
            {GROUP_COLORS.map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>
        {mode === 'create' && (
          <label className="field">
            Invite people <small>Emails, separated by commas</small>
            <input type="text" id="group-emails" value={emails} onChange={(e) => setEmails(e.target.value)} />
          </label>
        )}
        <p className="error-text" id="group-error" role="alert">{error}</p>
        <div className="modal-buttons">
          <button type="button" className="btn btn-light" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" id="build-btn" disabled={busy}>
            {mode === 'create' ? 'Create group' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
