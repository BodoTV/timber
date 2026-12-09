'use strict';
// Timer state machine, ported from the Focus Timer plasmoid (contents/ui/main.qml),
// plus Timber's progress: grown trees ("sessions") and house build steps ("built"),
// measured against the thesis goal (goal trees by targetDate).
// State lives in localStorage so it survives restarts; time is stored as absolute
// end times, so the countdown stays right even while the app is closed.

const Timer = (() => {
  const KEY = 'timber.state.v1';
  const defaults = {
    timerState: 'idle',      // idle | running | paused | done
    mode: 'work',            // work | break
    endTime: 0, durationMs: 0, pausedRemaining: 0,
    segmentStart: 0,         // start of the current running work stretch
    dayKey: '', workedMs: 0, // focused time today
    customMinutes: 60,
    sessions: 0,             // completed work sessions = trees grown
    built: 0,                // house build steps done (one per tree, at most `goal`)
    treeGrown: false,        // a grown tree is standing, waiting to be chopped
    sessionCounted: false,   // the current work session already produced its tree
    plan: null,              // what the current break's animation does (see start())
    goal: 220,               // trees until the house is complete...
    targetDate: '2027-02-26',// ...by the end of the master thesis
    goalStart: '',           // day the goal was set (for the pace line)
  };
  let s = load();
  let clockFn = () => Date.now();   // swappable for tests

  function load() {
    try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return Object.assign({}, defaults); }
  }
  const listeners = [];
  function save() { localStorage.setItem(KEY, JSON.stringify(s)); listeners.forEach(f => f(s)); }
  // take over a state from elsewhere (the shared state.json); doesn't count as a local change
  function replace(obj) {
    s = Object.assign({}, defaults, obj);
    localStorage.setItem(KEY, JSON.stringify(s));
  }

  const pad = n => (n < 10 ? '0' : '') + n;
  function todayKey() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function remaining(now) {
    return s.timerState === 'running' || s.timerState === 'done' ? s.endTime - now
         : s.timerState === 'paused' ? s.pausedRemaining : 0;
  }
  function progress(now) { return s.durationMs > 0 ? Math.min(1, Math.max(0, 1 - remaining(now) / s.durationMs)) : 0; }
  function pile() { return Math.max(0, s.sessions - s.built - (s.treeGrown ? 1 : 0)); }
  function workedToday(now) {
    return (s.dayKey === todayKey() ? s.workedMs : 0)
         + (s.timerState === 'running' && s.mode === 'work' && s.segmentStart > 0 ? now - s.segmentStart : 0);
  }
  function clock(ms) {               // countdown as MM:SS (minutes uncapped), overtime as +MM:SS
    const over = ms < 0;
    const sec = over ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000);
    return (over ? '+' : '') + pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
  }
  function hm(ms) {
    const m = Math.floor(ms / 60000);
    return m >= 60 ? Math.floor(m / 60) + 'h ' + pad(m % 60) + 'm' : m + 'm';
  }

  // add the work stretch that just ended to today's total
  function bankWork(until) {
    if (s.mode === 'work' && s.segmentStart > 0) {
      if (s.dayKey !== todayKey()) { s.dayKey = todayKey(); s.workedMs = 0; }
      s.workedMs += Math.max(0, until - s.segmentStart);
    }
    s.segmentStart = 0;
  }

  function start(mode, minutes) {
    const now = clockFn();
    if (s.timerState === 'running') bankWork(now);
    if (mode === 'work') {
      // skipping the break: the grown tree goes onto the log pile, a new one gets planted
      s.treeGrown = false; s.sessionCounted = false; s.plan = null;
    } else {
      // the break turns everything not yet built into house stages
      // (once the goal is reached, new trees just end up on the woodpile)
      const chop = s.treeGrown;
      const to = Math.max(s.built, Math.min(s.sessions, s.goal));
      s.plan = { chop, from: s.built, to, pileBefore: Math.max(0, s.sessions - s.built - (chop ? 1 : 0)) };
      s.built = to; s.treeGrown = false;
    }
    s.mode = mode;
    s.durationMs = minutes * 60000;
    s.endTime = now + s.durationMs;
    s.segmentStart = now;
    s.timerState = 'running';
    save();
  }
  function togglePause() {
    const now = clockFn();
    if (s.timerState === 'running') {
      bankWork(now);
      s.pausedRemaining = s.endTime - now;
      s.timerState = 'paused';
    } else if (s.timerState === 'paused') {
      s.endTime = now + s.pausedRemaining;
      s.segmentStart = now;
      s.timerState = 'running';
    }
    save();
  }
  // add (or with a negative number, take away) minutes
  function addMinutes(n) {
    const now = clockFn(), d = n * 60000;
    if (s.timerState === 'running') {
      const end = Math.max(now, s.endTime + d);          // never below 0:00
      s.durationMs = Math.max(1, s.durationMs + (end - s.endTime));
      s.endTime = end;
    } else if (s.timerState === 'paused') {
      const rem = Math.max(1000, s.pausedRemaining + d);
      s.durationMs = Math.max(1, s.durationMs + (rem - s.pausedRemaining));
      s.pausedRemaining = rem;
    } else if (s.timerState === 'done' && n > 0) {        // keep going for n more minutes
      // stretch the session instead of restarting it, so the break animation carries on
      s.durationMs += (now - s.endTime) + d;
      s.endTime = now + d;
      s.segmentStart = now; s.timerState = 'running';
    } else return;
    save();
  }
  function stop() {
    const now = clockFn();
    if (s.timerState === 'running') bankWork(now);
    s.segmentStart = 0; s.timerState = 'idle'; s.plan = null;
    save();
  }
  // start over with an empty plot; the goal settings stay
  function reset() {
    const keep = { goal: s.goal, targetDate: s.targetDate, customMinutes: s.customMinutes, goalStart: todayKey() };
    s = Object.assign({}, defaults, keep);
    save();
  }
  function setCustomMinutes(v) { s.customMinutes = v; save(); }
  function setGoal(goal, targetDate) {
    if (goal) s.goal = Math.max(17, Math.min(5000, Math.round(goal)));
    if (targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)) s.targetDate = targetDate;
    save();
  }

  // how the thesis house is coming along compared to a steady pace from goalStart to targetDate
  function pace(now) {
    const day = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
    const start = day(s.goalStart || todayKey()), end = day(s.targetDate), today = day(todayKey());
    const span = Math.max(1, end - start);
    const expected = s.goal * Math.min(1, Math.max(0, (now - start) / span));
    let workdays = 0;                                   // Mon-Fri from today up to the target day
    for (const d = new Date(today); d <= end; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) workdays++;
    const left = Math.max(0, s.goal - s.sessions);
    return { expected, ahead: s.sessions - expected, perDay: workdays ? left / workdays : left, workdays, left,
             daysLeft: Math.round((end - today) / 86400000) };
  }

  // returns 'work' or 'break' when a timer just ran out
  function tick(now) {
    if (s.timerState === 'running' && now >= s.endTime) {
      bankWork(s.endTime);
      s.timerState = 'done';
      if (s.mode === 'work' && !s.sessionCounted) { s.sessions++; s.treeGrown = true; s.sessionCounted = true; }
      save();
      return s.mode;
    }
    return null;
  }

  // everything the scene needs, in one object
  function model(now) {
    const rem = remaining(now);
    return {
      st: s.timerState, mode: s.mode,
      treeP: s.mode === 'work' ? (s.sessionCounted ? 1 : progress(now)) : 0,
      elapsedSec: Math.max(0, (s.durationMs - rem) / 1000), durSec: s.durationMs / 1000,
      plan: s.plan, built: s.built, sessions: s.sessions, treeGrown: s.treeGrown, pile: pile(), goal: s.goal,
    };
  }

  if (!s.goalStart) { s.goalStart = todayKey(); save(); }

  // reload if another window/tab changed the state
  window.addEventListener('storage', e => { if (e.key === KEY) s = load(); });

  return {
    get state() { return s; },
    remaining, progress, workedToday, clock, hm, pile,
    start, togglePause, addMinutes, stop, tick, model, setCustomMinutes, setGoal, pace, todayKey, reset, replace,
    onSave(fn) { listeners.push(fn); },
    _setClock(fn) { clockFn = fn; },
  };
})();
