const apiBase = process.env.REACT_APP_API_URL || import.meta.env.VITE_API_URL || '';

function withApiBase(url) {
  if (!apiBase) return url;
  return `${apiBase.replace(/\/$/, '')}${url}`;
}

// Thin fetch wrapper. credentials: 'include' is critical for the session
// cookie to ride along.
async function call(method, url, body) {
  const res = await fetch(withApiBase(url), {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = { error: text }; }
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.body = data;
    throw err;
  }
  return data;
}

export const api = {
  get:    (u)    => call('GET', u),
  post:   (u, b) => call('POST', u, b),
  patch:  (u, b) => call('PATCH', u, b),
  del:    (u)    => call('DELETE', u),
};

// SQLite stores 'YYYY-MM-DD HH:MM:SS' (UTC). Normalize for Date parsing.
function parseDbDate(s) {
  if (!s) return null;
  if (s.includes('T')) return new Date(s);
  return new Date(s.replace(' ', 'T') + 'Z');
}

export function timeAgo(s) {
  const d = parseDbDate(s);
  if (!d) return '';
  const sec = (Date.now() - d.getTime()) / 1000;
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  if (sec < 86400 * 7) return `${Math.floor(sec / 86400)}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function fmtDue(iso) {
  if (!iso) return '—';
  const d = parseDbDate(iso);
  if (!d) return '—';
  const now = new Date();
  const diffH = (d - now) / 36e5;
  const datePart = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (diffH < -24) return `${datePart} · ${Math.round(-diffH / 24)}d late`;
  if (diffH < 0) return `${datePart} · ${Math.round(-diffH)}h late`;
  if (diffH < 24) return `${datePart} · in ${Math.round(diffH)}h`;
  return `${datePart} · in ${Math.round(diffH / 24)}d`;
}

// Formats a Date for input[type=datetime-local].
export function dateForInput(iso) {
  const d = parseDbDate(iso);
  if (!d) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
