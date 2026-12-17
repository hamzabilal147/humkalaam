// Talks to the Apps Script web app. POST with a text/plain body, so the browser
// makes no CORS preflight request (Apps Script cannot answer one).

const KEY = 'hk.connection';

export function getConnection() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}

export function setConnection(url, token) {
  localStorage.setItem(KEY, JSON.stringify({ url: url.trim(), token: token.trim() }));
}

export function clearConnection() {
  localStorage.removeItem(KEY);
}

export function validateUrl(url) {
  const u = String(url || '').trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) {
    return 'This does not look like an Apps Script web app URL. It should start with ' +
      'https://script.google.com/macros/s/ and end with /exec.';
  }
  return '';
}

export class ApiError extends Error {
  constructor(message, kind) { super(message); this.kind = kind; }
}

export async function call(action, payload = {}, conn = getConnection()) {
  if (!conn) throw new ApiError('Not set up yet.', 'setup');
  if (!navigator.onLine) throw new ApiError('You are offline. Connect to the internet and try again.', 'offline');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  let res;
  try {
    res = await fetch(conn.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, action, token: conn.token }),
      redirect: 'follow',
      cache: 'no-store',
      signal: ctrl.signal
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new ApiError('The server took too long to answer. Try again.', 'timeout');
    throw new ApiError('Could not reach the Apps Script. Check: the URL is the /exec one, the deployment ' +
      'has "Who has access: Anyone", and you are online.', 'network');
  } finally {
    clearTimeout(timer);
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new ApiError('The server did not send app data. The deployment may not be set to ' +
      '"Who has access: Anyone", or the URL is wrong.', 'format');
  }
  if (!data.ok) {
    if (data.error === 'unauthorized') {
      throw new ApiError('Token rejected. Copy it again from the Sheet: Humkalaam → Show API token.', 'auth');
    }
    throw new ApiError(data.error || 'The server reported an error.', 'server');
  }
  return data;
}
