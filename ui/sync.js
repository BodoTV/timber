'use strict';
// Shared state for the web version.
// The timer state lives in state.json on the repo's `state` branch. Everyone reads it
// through the GitHub API; whoever has entered a GitHub token for the repo controls the
// timer, everyone else watches. The countdown and the animation run in each browser
// from the absolute end times in the state, so it only has to be fetched when it changes.
//
// The repo comes from the GitHub Pages address (<owner>.github.io/<repo>/). For testing:
// ?repo=owner/name&api=http://localhost:8000&poll=2 (seconds).
// Not used in the desktop app, which keeps its state locally.

const Sync = (() => {
  const q = new URLSearchParams(location.search);
  const host = location.hostname;
  const repo = q.get('repo') ||
    (host.endsWith('.github.io') ? host.split('.')[0] + '/' + (location.pathname.split('/')[1] || host) : '');
  const API = (q.get('api') || 'https://api.github.com').replace(/\/$/, '');
  const BRANCH = 'state', FILE = 'state.json', TOKEN_KEY = 'timber.token';
  const enabled = /^[\w.-]+\/[\w.-]+$/.test(repo) && !window.__TAURI__;
  const url = `${API}/repos/${repo}/contents/${FILE}`;
  // GitHub allows 60 unauthenticated API calls per hour and address, 5000 with a token
  const POLL = q.get('poll') ? +q.get('poll') * 1000 : null;
  const interval = () => POLL || (token ? 15000 : 75000);

  let token = enabled ? localStorage.getItem(TOKEN_KEY) || '' : '';
  let sha = null, text = null;        // the state.json last seen on the server
  let gen = 0;                        // bumps when we write, so an older read can't undo it
  let ready = false;                  // read the server once: only then may we write
  let dirty = false, pushing = false, pushTimer = 0, pollTimer = 0;
  let lastSync = 0, error = '', writeError = '', waitUntil = 0;
  const listeners = [];
  const emit = () => listeners.forEach(f => f());

  const enc = str => { let b = ''; for (const x of new TextEncoder().encode(str)) b += String.fromCharCode(x); return btoa(b); };
  const dec = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));
  const auth = () => (token ? { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } : {});

  function rateLimited(res) {
    if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
      waitUntil = (+res.headers.get('x-ratelimit-reset') || 0) * 1000 || Date.now() + 600000;
      return true;
    }
    return false;
  }
  function failure(res, what) {
    if (rateLimited(res)) return new Error('GitHub rate limit, waiting');
    if (what === 'write to' && [401, 403, 404].includes(res.status)) return Object.assign(new Error(res.status === 401
      ? 'the token was rejected' : `the token can't write to ${repo}`), { fatal: true });
    if (res.status === 401) return new Error('the token was rejected');
    if (res.status === 403 || res.status === 404) return new Error(`the token can't ${what} ${repo}`);
    return new Error(`GitHub answered ${res.status}`);
  }

  async function read() {
    const res = await fetch(`${url}?ref=${BRANCH}`, { cache: 'no-cache', headers: auth() });
    if (res.status === 404 && !token) return { missing: true };
    if (res.status === 404) {                         // missing file, or a token without access?
      const r2 = await fetch(`${API}/repos/${repo}/branches/${BRANCH}`, { cache: 'no-cache', headers: auth() });
      if (r2.ok) return { missing: true };
      throw failure(r2, 'read');
    }
    if (!res.ok) throw failure(res, 'read');
    const j = await res.json();
    return { sha: j.sha, text: dec(j.content) };
  }

  function apply(t) {
    try { Timer.replace(JSON.parse(t)); } catch (e) { error = 'state.json is broken'; }
  }

  async function poll() {
    clearTimeout(pollTimer);
    if (!enabled) return;
    if (Date.now() < waitUntil) return schedule(waitUntil - Date.now() + 2000);
    const g = gen;
    try {
      const r = await read();
      if (g === gen) {                                // no write of ours finished meanwhile
        error = ''; lastSync = Date.now();
        if (r.missing) { sha = null; text = null; }
        else if (r.sha !== sha) {
          sha = r.sha;
          if (r.text !== text) { text = r.text; if (!dirty && !pushing) apply(r.text); }
        }
        if (!ready) { ready = true; if (r.missing && token) { dirty = true; push(); } }
      }
    } catch (e) { error = e.message || 'offline'; }
    emit();
    schedule();
  }
  function schedule(ms) {
    clearTimeout(pollTimer);
    if (!document.hidden) pollTimer = setTimeout(poll, ms || interval());
  }

  // Timer saved a change: send it (batched, scrolling the clock makes many in a row)
  function changed() {
    if (!enabled || !token || !ready || writeError) return;
    dirty = true;
    clearTimeout(pushTimer); pushTimer = setTimeout(push, 800);
  }
  function put(body) {
    const s = Timer.state;
    const msg = `${s.timerState === 'idle' ? 'idle' : s.mode + ' ' + s.timerState} · ${s.sessions} trees`;
    return fetch(url, {
      method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, auth()),
      body: JSON.stringify(Object.assign({ message: msg, content: enc(body), branch: BRANCH }, sha ? { sha } : {})),
    });
  }
  async function push() {
    clearTimeout(pushTimer);
    if (pushing || !dirty || !token) return;
    pushing = true; dirty = false;
    const body = JSON.stringify(Timer.state, null, 1) + '\n';
    let retry = 800;
    try {
      let res = await put(body);
      if (res.status === 409 || res.status === 422) {   // written elsewhere meanwhile: ours is newer, overwrite
        const r = await read(); sha = r.missing ? null : r.sha;
        res = await put(body);
      }
      if (!res.ok) throw failure(res, 'write to');
      const j = await res.json();
      sha = j.content.sha; text = body; gen++;
      error = ''; lastSync = Date.now();
    } catch (e) {
      if (e.fatal) { writeError = e.message; if (text) apply(text); }   // no point retrying: back to the shared state
      else { error = e.message || 'offline'; dirty = true; retry = 20000; }
    }
    pushing = false;
    emit();
    if (dirty) pushTimer = setTimeout(push, retry);
  }

  function setToken(t) {
    token = (t || '').trim();
    if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY);
    error = ''; writeError = ''; dirty = false; ready = false; sha = null; text = null; gen++;
    emit(); poll();
  }

  if (enabled) {
    Timer.onSave(changed);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearTimeout(pollTimer);
      else if (Date.now() - lastSync > Math.min(15000, interval())) poll(); else schedule();
    });
    poll();
  }

  return {
    enabled, repo,
    canControl: () => !enabled || (!!token && !writeError),
    hasToken: () => !!token,
    setToken,
    pollNow: poll,
    status: () => ({ ready, error: writeError || error, lastSync, pending: dirty || pushing, waitUntil }),
    onChange(fn) { listeners.push(fn); },
  };
})();
