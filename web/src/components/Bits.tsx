import { safeColor } from '../lib/schedule';
import type { Rsvp } from '../types';

// Red error box at the top of a page. Hidden when there is no message.
export function Alert({ id = 'page-error', message }: { id?: string; message: string }) {
  return (
    <div className="alert" id={id} role="alert" style={{ display: message ? 'block' : 'none' }}>
      {message}
    </div>
  );
}

// Colored status label, like "Confirmed"
export function Pill({ text, bg, fg }: { text: string; bg?: string; fg?: string }) {
  return (
    <span className="pill" style={{ background: safeColor(bg, '#83b3cd'), color: safeColor(fg, '#4f345a') }}>
      {text}
    </span>
  );
}

export function rsvpLabel(response: Rsvp) {
  if (response === 'yes') return { text: 'Going', cls: 'rsvp-yes' };
  if (response === 'no') return { text: "Can't go", cls: 'rsvp-no' };
  return { text: 'No answer yet', cls: 'rsvp-wait' };
}
