/*
 * auth.js - shared login helpers for every page in src/client.
 *
 * Add this to the <head> of each page:
 *   Protected page:  <script src="auth.js" data-require-login></script>
 *   Login/register:  <script src="auth.js" data-guest-only></script>
 */
(function () {
  const API = '/api';
  const LOGIN_PAGE = 'login.html';
  const LANDING_PAGE = 'index.html'; // where users go after logging in
  const SESSION_KEY = 'huddleSession';

  // ---------- session storage ----------
  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  }
  function setSession(session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    // The old mock schedule is stored per browser, not per account.
    localStorage.removeItem('globalWeeklyAvailability');
  }
  function getUser() {
    const s = getSession();
    return s ? s.user : null;
  }

  const HOPS_KEY = 'huddleRedirectHops';

  function currentPage() {
    return window.location.pathname.split('/').pop() || LANDING_PAGE;
  }

  // Go to another page, but never to the page we are already on, and break
  // out if the browser keeps bouncing between pages (a redirect loop).
  function goTo(page) {
    if (currentPage() === page) return;

    const now = Date.now();
    let hops = [];
    try {
      hops = JSON.parse(sessionStorage.getItem(HOPS_KEY)) || [];
    } catch {
      hops = [];
    }
    hops = hops.filter((t) => now - t < 5000);
    hops.push(now);
    try {
      sessionStorage.setItem(HOPS_KEY, JSON.stringify(hops));
    } catch {
      /* ignore */
    }

    if (hops.length > 4) {
      // Loop detected: drop the saved session so the login page stays put.
      clearSession();
      try {
        sessionStorage.removeItem(HOPS_KEY);
      } catch {
        /* ignore */
      }
      window.location.replace(LOGIN_PAGE);
      return;
    }
    window.location.replace(page);
  }

  function redirectToLogin() {
    goTo(LOGIN_PAGE);
  }

  // ---------- errors ----------
  // API errors look like { error: { code, message, details? } }
  function errorMessage(data, fallback) {
    const e = data && data.error;
    if (!e) return fallback;
    if (Array.isArray(e.details) && e.details.length) {
      return e.details.map((d) => d.message).join(' ');
    }
    return e.message || fallback;
  }

  async function readJson(res) {
    try {
      return await res.json();
    } catch {
      return null;
    }
  }

  // ---------- login / register / logout ----------
  async function authRequest(path, body) {
    let res;
    try {
      res = await fetch(API + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error('Could not reach the server. Check your connection and try again.');
    }
    const data = await readJson(res);
    if (!res.ok) {
      throw new Error(errorMessage(data, 'Something went wrong. Please try again.'));
    }
    return data;
  }

  function saveAuthResponse(data) {
    setSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
    });
    return data.user;
  }

  async function login(email, password) {
    return saveAuthResponse(await authRequest('/auth/login', { email, password }));
  }

  async function register(name, email, password) {
    const body = { email, password };
    if (name) body.name = name; // name is optional on the API
    return saveAuthResponse(await authRequest('/auth/register', body));
  }

  async function logout() {
    const s = getSession();
    if (s && s.refreshToken) {
      try {
        await fetch(API + '/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: s.refreshToken }),
        });
      } catch {
        /* sign out locally even if the request fails */
      }
    }
    clearSession();
    window.location.replace(LOGIN_PAGE);
  }

  // ---------- token refresh ----------
  // Refresh tokens are single use, so concurrent 401s must share one refresh call.
  let refreshInFlight = null;

  function refreshTokens() {
    if (refreshInFlight) return refreshInFlight;
    const s = getSession();
    if (!s || !s.refreshToken) return Promise.resolve(false);

    refreshInFlight = (async () => {
      try {
        const res = await fetch(API + '/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: s.refreshToken }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        setSession({
          ...s,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
        return true;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  }

  /*
   * apiFetch('/groups') -> normal fetch Response.
   * Adds the bearer token, refreshes once on 401, and sends the user to the
   * login page if the session cannot be recovered.
   * Pass a plain object as options.body and it is sent as JSON.
   */
  async function apiFetch(path, options = {}) {
    const send = () => {
      const s = getSession();
      const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
      if (s && s.accessToken) headers.Authorization = 'Bearer ' + s.accessToken;
      const body =
        options.body && typeof options.body === 'object'
          ? JSON.stringify(options.body)
          : options.body;
      return fetch(API + path, { ...options, headers, body });
    };

    let res = await send();
    if (res.status === 401) {
      if (await refreshTokens()) res = await send();
      if (res.status === 401) {
        clearSession();
        redirectToLogin();
      }
    }
    return res;
  }

  // ---------- page setup ----------
  function renderNavUser() {
    const nav = document.querySelector('nav');
    const user = getUser();
    if (!nav || !user) return;

    const box = document.createElement('div');
    box.style.cssText =
      'margin-left:auto;display:flex;align-items:center;gap:12px;color:#fff;font-size:14px;';

    const name = document.createElement('span');
    name.textContent = user.name || user.email;

    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Log out';
    button.style.cssText =
      'background:#475569;color:#fff;border:none;border-radius:4px;padding:6px 12px;cursor:pointer;font-weight:bold;';
    button.addEventListener('click', logout);

    box.append(name, button);
    nav.appendChild(box);
  }

  const script = document.currentScript;
  if (script && script.hasAttribute('data-require-login')) {
    if (!getSession()) {
      redirectToLogin();
    } else {
      document.addEventListener('DOMContentLoaded', renderNavUser);
      // Confirm the session is still valid (apiFetch redirects if it is not).
      apiFetch('/auth/me').catch(() => {});
    }
  }
  if (script && script.hasAttribute('data-guest-only') && getSession()) {
    // Only skip the form if the saved session still works.
    apiFetch('/auth/me')
      .then((res) => {
        if (res.ok) goTo(LANDING_PAGE);
      })
      .catch(() => {});
  }

  window.Auth = {
    login,
    register,
    logout,
    apiFetch,
    getUser,
    LANDING_PAGE,
  };
})();
