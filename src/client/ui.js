/*
 * ui.js - small helpers shared by index.html, group.html and schedule.html.
 * Load it after auth.js:  <script src="ui.js"></script>
 */
(function () {
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const DAYS_SUN_FIRST = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // Hours shown in the schedule grids (24 hour, one hour each, like the API).
  const HOURS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'];

  // Build DOM nodes without innerHTML, so names from the database can never inject markup.
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'style') node.style.cssText = value;
      else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2), value);
      } else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child == null || child === false) continue;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  // JSON request to the API. Returns the parsed body or throws Error(message).
  async function json(method, path, body) {
    const res = await Auth.apiFetch(path, { method, body });
    let data = null;
    if (res.status !== 204) {
      try {
        data = await res.json();
      } catch {
        data = null;
      }
    }
    if (!res.ok) {
      const e = data && data.error;
      let message = 'Something went wrong. Please try again.';
      if (e && Array.isArray(e.details) && e.details.length) {
        message = e.details.map((d) => d.message).join(' ');
      } else if (e && e.message) {
        message = e.message;
      }
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // '13:00' -> '01:00 PM'
  function hourLabel(hour24) {
    const n = parseInt(hour24, 10);
    const suffix = n >= 12 ? 'PM' : 'AM';
    const h12 = n % 12 === 0 ? 12 : n % 12;
    return String(h12).padStart(2, '0') + ':00 ' + suffix;
  }

  // The API sends UTC timestamps. Show them in the viewer's own time zone.
  function formatLocal(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  // Just the clock time, for the end of a range on the same day: "4:00 PM"
  function formatClockLocal(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }

  // "Mon, Dec 7, 3:00 PM to 4:00 PM" (or the full end date if it is another day)
  function formatRange(startIso, endIso) {
    if (!startIso) return '';
    if (!endIso) return formatLocal(startIso);
    const sameDay = new Date(startIso).toDateString() === new Date(endIso).toDateString();
    return formatLocal(startIso) + ' to ' + (sameDay ? formatClockLocal(endIso) : formatLocal(endIso));
  }

  // Short name of the viewer's zone, like "EST", for labels
  function zoneName() {
    const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date());
    const zone = parts.find((p) => p.type === 'timeZoneName');
    return zone ? zone.value : 'your time zone';
  }

  // Only allow plain hex colors from the server into inline styles.
  function safeColor(value, fallback) {
    return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;
  }

  function splitEmails(text) {
    return text
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // ---------- weekly schedule (GET/PUT/DELETE /api/schedule) ----------
  async function loadSchedule() {
    const data = await json('GET', '/schedule');
    const source = (data && data.availability) || {};
    const out = {};
    for (const day of Object.keys(source)) {
      out[day] = (source[day] || []).map((h) => String(h).slice(0, 5));
    }
    return out;
  }

  async function saveSchedule(map) {
    const availability = {};
    for (const day of DAYS) {
      if (map[day] && map[day].length) availability[day] = [...new Set(map[day])].sort();
    }
    if (Object.keys(availability).length === 0) {
      await json('DELETE', '/schedule');
    } else {
      await json('PUT', '/schedule', { availability });
    }
  }

  window.UI = {
    DAYS,
    DAYS_SUN_FIRST,
    HOURS,
    el,
    json,
    hourLabel,
    formatLocal,
    formatClockLocal,
    formatRange,
    zoneName,
    safeColor,
    splitEmails,
    loadSchedule,
    saveSchedule,
  };
})();
