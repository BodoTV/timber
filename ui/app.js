'use strict';
// Glue: draws the scene + clock, wires up the controls, and talks to the native shell.

(() => {
  const TAURI = window.__TAURI__;
  const invoke = (cmd, args) => TAURI?.core?.invoke ? TAURI.core.invoke(cmd, args).catch(e => console.warn(cmd, e)) : Promise.resolve(null);
  const $ = id => document.getElementById(id);
  const may = () => Sync.canControl();             // web viewers watch, the token holder controls
  function notify(title, body) {
    if (TAURI) return invoke('notify', { title, body });
    if (window.Notification && Notification.permission === 'granted') {
      try { new Notification(title, { body, icon: 'icon.png' }); } catch (e) { /* e.g. Android needs a service worker */ }
    }
  }

  // ---------------------------------------------------------------- canvases
  const off = document.createElement('canvas'); off.width = Scene.W; off.height = Scene.H;
  const octx = off.getContext('2d');
  const sceneCv = $('scene'), sctx = sceneCv.getContext('2d');
  const clockCv = $('clock'), cctx = clockCv.getContext('2d');

  function fitScene() {
    const dpr = window.devicePixelRatio || 1;
    const box = $('stage');
    const maxH = document.body.classList.contains('compact') ? window.innerHeight - $('hud').offsetHeight - 16 : Infinity;
    const scale = Math.max(1, Math.floor(Math.min(box.clientWidth * dpr / Scene.W, maxH * dpr / Scene.H)));
    sceneCv.width = Scene.W * scale; sceneCv.height = Scene.H * scale;
    sceneCv.style.width = Scene.W * scale / dpr + 'px'; sceneCv.style.height = Scene.H * scale / dpr + 'px';
  }

  // 5x7 pixel font for the big clock
  const F5 = {
    0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
    4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    ':': ['0', '0', '1', '0', '1', '0', '0'], '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
    '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  };
  let lastClock = '';
  function drawClock(str, color, dim) {
    const key = str + color + dim + window.devicePixelRatio;
    if (key === lastClock) return; lastClock = key;
    const dpr = window.devicePixelRatio || 1, k = Math.round(6 * dpr);
    const glyphs = [...str].map(ch => F5[ch] || F5['-']);
    const w = glyphs.reduce((a, g) => a + g[0].length + 1, -1);
    clockCv.width = (w + 1) * k; clockCv.height = 8 * k;
    clockCv.style.width = (w + 1) * k / dpr + 'px'; clockCv.style.height = 8 * k / dpr + 'px';
    cctx.globalAlpha = dim ? 0.45 : 1;
    for (const [col, dx] of [['#1a1424', 1], [color, 0]]) {
      let x = 0;
      for (const g of glyphs) {
        g.forEach((row, j) => [...row].forEach((b, i) => { if (b === '1') { cctx.fillStyle = col; cctx.fillRect((x + i + dx) * k, (j + dx) * k, k, k); } }));
        x += g[0].length + 1;
      }
    }
  }

  // ---------------------------------------------------------------- HUD + controls
  const COLORS = { work: '#fff4dc', break: '#8be07a', done: '#ff7a6b' };
  function updateHud(now) {
    const s = Timer.state, st = s.timerState, work = s.mode === 'work';
    const rem = Timer.remaining(now);
    drawClock(st === 'idle' ? '--:--' : Timer.clock(rem), st === 'done' ? COLORS.done : work ? COLORS.work : COLORS.break,
              st === 'idle' || st === 'paused');
    const m = Timer.model(now), what = Scene.describe(m);
    $('status').textContent = st === 'idle' ? 'No timer running'
      : (work ? 'Work' : 'Break') + (st === 'paused' ? ' · paused' : st === 'done' ? " · time's up" : what ? ' · ' + what : '');
    $('bar').style.visibility = st === 'idle' ? 'hidden' : 'visible';
    $('barFill').style.width = (Timer.progress(now) * 100).toFixed(2) + '%';
    $('barFill').className = work ? 'work' : 'break';
    document.body.dataset.state = st;
    $('pauseBtn').textContent = st === 'paused' ? 'Resume' : 'Pause';
    $('stats').innerHTML =
      `<span>Focused today <b>${Timer.hm(Timer.workedToday(now))}</b></span>` +
      `<span>Trees <b>${s.sessions}</b> / ${s.goal}</span>` +
      (Timer.pile() ? `<span>Log pile <b>${Timer.pile()}</b></span>` : '') + aachenLine(now);
    const h = Scene.houseInfo(s.built, s.goal), pc = Timer.pace(now);
    $('houseLine').innerHTML = h.complete
      ? '<span><b>The house is finished!</b> Congratulations on the thesis 🎓</span>'
      : `<span>Building: <b>${h.name}</b> ${h.done}/${h.cost}</span><span>milestone ${h.index + 1}/${h.count}${h.next ? ' · next: ' + h.next : ''}</span>`;
    $('goalFill').style.width = Math.min(100, 100 * s.built / s.goal) + '%';
    $('goalMark').style.left = `calc(${Math.min(100, 100 * pc.expected / s.goal).toFixed(2)}% - 1px)`;
    const diff = Math.round(pc.ahead), when = new Date(s.targetDate + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    $('paceLine').innerHTML = `<span>${h.percent}% · thesis done ${when} (${pc.daysLeft} days)</span>` + (pc.left > 0
      ? `<span class="${diff >= 0 ? 'ahead' : 'behind'}">${Math.abs(diff) < 1 ? 'right on track' : (Math.abs(diff) === 1 ? '1 tree' : Math.abs(diff) + ' trees') + (diff > 0 ? ' ahead' : ' behind')}` +
        ` · ${pc.perDay.toFixed(1)}/workday</span>` : '');
  }

  function aachenLine(now) {
    const w = Aachen.weather(), t = w && w.temp != null ? ' ' + Math.round(w.temp) + ' °C' : '';
    return `<span title="The scene follows the sun and the weather in Aachen">Aachen <b>${Aachen.clock(now)}</b>${w ? ' · ' + w.label + t : ''}</span>`;
  }
  function start(mode, min) { Timer.start(mode, min); refresh(); }
  function refresh() { lastFrame = 0; draw(); pushStatus(true); updateSync(); }
  $('pauseBtn').onclick = () => { Timer.togglePause(); refresh(); };
  $('stopBtn').onclick = () => { Timer.stop(); refresh(); };
  document.querySelectorAll('[data-add]').forEach(b => (b.onclick = () => { Timer.addMinutes(+b.dataset.add); refresh(); }));
  document.querySelectorAll('[data-start]').forEach(b => {
    const [mode, min] = b.dataset.start.split(':');
    b.onclick = () => start(mode, +min);
  });
  const custom = $('custom');
  custom.value = Timer.state.customMinutes;
  custom.onchange = () => { const v = Math.max(1, Math.min(600, Math.round(+custom.value) || 1)); custom.value = v; Timer.setCustomMinutes(v); };
  $('customWork').onclick = () => { custom.onchange(); start('work', +custom.value); };
  $('customBreak').onclick = () => { custom.onchange(); start('break', +custom.value); };
  $('goalDate').value = Timer.state.targetDate; $('goalTrees').value = Timer.state.goal;
  $('goalSave').onclick = () => { Timer.setGoal(+$('goalTrees').value, $('goalDate').value); $('goalTrees').value = Timer.state.goal; refresh(); };
  // ---------------------------------------------------------------- settings: notifications, reset, sync
  const notifyBtn = $('notifyBtn');
  function updateNotifyBtn() {
    if (TAURI || !window.Notification) { notifyBtn.style.display = 'none'; return; }
    const p = Notification.permission;
    notifyBtn.textContent = p === 'granted' ? 'Notifications on ✓' : p === 'denied' ? 'Notifications blocked' : 'Enable notifications';
    notifyBtn.disabled = p !== 'default';
  }
  notifyBtn.onclick = () => Notification.requestPermission().then(updateNotifyBtn);
  updateNotifyBtn();
  $('resetBtn').onclick = () => {
    if (!may()) return;
    if (!confirm('Start over? This removes all trees, the house and the log pile' + (Sync.enabled ? ' for everyone watching' : '') +
                 '. The thesis goal stays.')) return;
    Timer.reset(); $('goalTrees').value = Timer.state.goal; $('goalDate').value = Timer.state.targetDate; refresh();
  };
  $('tokenSave').onclick = () => { const t = $('tokenInput').value.trim(); if (t) { Sync.setToken(t); $('tokenInput').value = ''; } };
  $('tokenForget').onclick = () => Sync.setToken('');
  function ago(ms) { const s = Math.round(ms / 1000); return s < 5 ? 'just now' : s < 90 ? s + ' s ago' : Math.round(s / 60) + ' min ago'; }
  function updateSync() {
    document.body.classList.toggle('web', Sync.enabled);
    document.body.classList.toggle('viewer', !may());
    if (!Sync.enabled) return;
    const st = Sync.status(), now = Date.now();
    const cls = st.error ? 'err' : !st.ready || st.pending ? 'wait' : '';
    const what = Sync.canControl() ? 'controlling' : 'watching';
    const msg = st.error ? st.error : !st.ready ? 'connecting…' : st.pending ? 'saving…' : 'live · updated ' + ago(now - st.lastSync);
    $('syncLine').innerHTML = `<span class="dot ${cls}"></span>${what} · ${msg}`;
    $('tokenForget').style.display = Sync.hasToken() ? '' : 'none';
    $('tokenInput').placeholder = Sync.hasToken() ? 'connected · paste a new token to replace it' : 'GitHub token';
  }
  Sync.onChange(() => {
    $('goalDate').value = Timer.state.targetDate; $('goalTrees').value = Timer.state.goal; custom.value = Timer.state.customMinutes;
    refresh();
  });

  $('compactBtn').onclick = toggleCompact;
  function toggleCompact() {
    document.body.classList.toggle('compact');
    localStorage.setItem('timber.compact', document.body.classList.contains('compact') ? '1' : '');
    fitScene(); refresh();
  }
  if (localStorage.getItem('timber.compact')) document.body.classList.add('compact');

  // scroll on the clock or the scene: +/- 1 minute; middle-click: pause
  let wheelAcc = 0;
  for (const el of [clockCv, sceneCv]) {
    el.addEventListener('wheel', e => {
      e.preventDefault();
      if (!may()) return;
      wheelAcc -= e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      while (wheelAcc >= 60) { Timer.addMinutes(1); wheelAcc -= 60; }
      while (wheelAcc <= -60) { Timer.addMinutes(-1); wheelAcc += 60; }
      refresh();
    }, { passive: false });
    el.addEventListener('auxclick', e => { if (e.button === 1 && may()) { Timer.togglePause(); refresh(); } });
  }
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space' && may()) { e.preventDefault(); Timer.togglePause(); refresh(); }
    else if (e.key === 'h' || e.key === 'H') toggleCompact();
  });

  // ---------------------------------------------------------------- native bridge
  let lastStatus = '';
  function pushStatus(force) {
    const s = Timer.state, st = s.timerState, now = Date.now();
    const c = st === 'idle' ? '' : Timer.clock(Timer.remaining(now));
    const title = st === 'idle' ? 'Timber' : `${c} · ${s.mode === 'work' ? 'Work' : 'Break'}${st === 'paused' ? ' (paused)' : ''} · Timber`;
    const bar = st === 'idle' ? '' : (st === 'paused' ? '⏸ ' : s.mode === 'work' ? '🌱 ' : '☕ ') + c;
    const key = title + '|' + bar;
    if (!force && key === lastStatus) return;
    lastStatus = key;
    document.title = title;
    invoke('set_status', { title, menubar: bar });
  }
  function onDone(mode) {
    const s = Timer.state;
    if (Date.now() - s.endTime > 120000) return;      // ran out long ago (page was closed): no stale notification
    if (mode === 'work') {
      notify('Work session done 🌳', `Nice work: ${Timer.hm(s.durationMs)} focused. Your tree is fully grown. Time for a break!`);
    } else {
      const h = Scene.houseInfo(s.built, s.goal);
      notify('Break is over', h.complete ? 'The house is finished! 🎓'
        : `Ready for the next session? The ${h.name} is at ${h.done}/${h.cost}.`);
    }
  }
  TAURI?.event?.listen?.('tray-action', e => {
    if (!may()) return;
    if (e.payload === 'pause') Timer.togglePause();
    else if (e.payload === 'stop') Timer.stop();
    refresh();
  });

  // ---------------------------------------------------------------- loops
  let lastFrame = 0;
  function draw() {
    const now = Date.now();
    Scene.render(octx, Timer.model(now), now, Aachen.hour(now), Aachen.weather());   // Aachen's sky and weather
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(off, 0, 0, sceneCv.width, sceneCv.height);
    updateHud(now);
  }
  function loop(ts) {
    if (ts - lastFrame >= 1000 / 12) { lastFrame = ts; draw(); }   // 12 fps: proper pixel-art choppiness
    requestAnimationFrame(loop);
  }
  setInterval(() => {                                            // keeps ticking while the window is hidden
    const ev = Timer.tick(Date.now());
    if (ev) { onDone(ev); refresh(); }
    pushStatus();
    if (Sync.enabled) updateSync();
  }, 500);
  window.addEventListener('resize', () => { fitScene(); lastClock = ''; });

  // ---------------------------------------------------------------- dev: TIMBER_SNAPSHOT=dir renders test scenes
  async function snapshots() {
    const GOAL = 220, cs = Progress.costs(House.MILESTONES.map(m => m.weight), GOAL);
    const startOf = m => cs.slice(0, m).reduce((a, b) => a + b, 0), TOTAL = startOf(cs.length);
    const base = { st: 'running', mode: 'work', treeP: 0, elapsedSec: 0, durSec: 1500, plan: null, built: 0, sessions: 0, treeGrown: false, pile: 0, goal: GOAL };
    const at = (plan, dur, kind, u, nth = 0) => {
      const segs = Scene.timeline(plan, dur, GOAL).filter(s => s.k === kind), s = segs[Math.min(nth, segs.length - 1)];
      return s.t0 + (s.d === Infinity ? 30 : s.d * u);
    };
    const brk = (plan, dur, kind, u, extra = {}, nth) => ({ ...base, mode: 'break', durSec: dur, plan, built: plan.to, sessions: plan.to,
                                                         elapsedSec: at(plan, dur, kind, u, nth), ...extra });
    const mid = startOf(8) + 10;                       // somewhere in the second floor
    const P1 = { chop: true, from: mid, to: mid + 1, pileBefore: 0 };
    const idle = (built, extra = {}) => ({ ...base, st: 'idle', built, sessions: built, ...extra });
    const shots = [   // [name, model, hour, crop, t (seconds, for idle leisure), weather]
      ['01-first-start', idle(0), 12],
      ['02-work-seed', { ...base, treeP: 0.02 }, 10],
      ['03-work-sapling', { ...base, treeP: 0.2, built: 20, sessions: 20 }, 10],
      ['04-work-young', { ...base, treeP: 0.45, built: 20, sessions: 20 }, 10],
      ['05-work-mature', { ...base, treeP: 0.8, built: 60, sessions: 60, pile: 2 }, 15],
      ['06-work-done', { ...base, st: 'done', treeP: 1, built: mid, sessions: mid + 1, treeGrown: true }, 15],
      ['07-break-walkin', brk(P1, 300, 'walkIn', 0.6), 13],
      ['08-break-chop', brk(P1, 300, 'chop', 0.45), 13],
      ['09-break-timber', brk(P1, 300, 'warn', 0.7), 13],
      ['10-break-fall', brk(P1, 300, 'fall', 0.7), 13],
      ['11-break-poof', brk(P1, 300, 'poof', 0.6), 13],
      ['12-break-carry', brk(P1, 300, 'carry', 0.5), 13],
      ['13-break-build', brk(P1, 300, 'build', 0.5), 13],
      ['14-break-rest', brk(P1, 300, 'rest', 0), 13],
      ['15-break-overtime', brk(P1, 300, 'rest', 0, { st: 'done', elapsedSec: 320 }), 13],
      ['16-finale', brk({ chop: true, from: TOTAL - 1, to: TOTAL, pileBefore: 0 }, 600, 'cheer', 0.3), 21],
      ['17-sunset-half', idle(startOf(9)), 19.2],
      ['18-night-complete', idle(TOTAL, { sessions: TOTAL + 1, treeGrown: true }), 23],
    ];
    House.MILESTONES.forEach((ms, i) => {
      const g = startOf(i) + Math.ceil(cs[i] / 2);
      shots.push([`20-build-${String(i + 1).padStart(2, '0')}-${ms.id}`, brk({ chop: false, from: g - 1, to: g, pileBefore: 1 }, 300, 'build', 0.6), 12]);
    });
    ['bench', 'tramp', 'pool', 'sauna'].forEach((a, k) => shots.push(['30-leisure-' + a, idle(TOTAL), 14, null, 48 * k + 20]));
    shots.push(['30-leisure-fetch-run', idle(TOTAL), 14, null, 7.2], ['30-leisure-fetch-back', idle(TOTAL), 14, null, 9.3],
               ['30-leisure-fetch-early', idle(5), 14, null, 10.5], ['35-work-dog-nap', { ...base, treeP: 0.5, built: 5, sessions: 5 }, 14, [20, 60, 90, 50]]);
    shots.push(['31-zoom-chop', brk(P1, 300, 'chop', 0.62), 13, [0, 50, 70, 60]]);
    shots.push(['32-zoom-carry', brk(P1, 300, 'carry', 0.4), 13, [20, 60, 90, 50]]);
    shots.push(['33-zoom-rest', brk(P1, 300, 'rest', 0), 13, [45, 70, 55, 40]]);
    const wx = o => ({ cloud: 0, rain: 0, snow: 0, fog: 0, storm: false, wind: 0, snowCover: 0, ...o });
    shots.push(['40-wx-drizzle-dusk', idle(startOf(9)), 17.5, null, 20, wx({ cloud: 1, rain: 0.2, wind: 0.5 })],
               ['41-wx-heavy-rain-day', brk(P1, 300, 'chop', 0.85), 13, null, 0, wx({ cloud: 1, rain: 0.9, wind: 0.7 })],
               ['42-wx-storm-night', idle(TOTAL), 23, null, 36.5, wx({ cloud: 1, rain: 0.8, storm: true, wind: 0.8 })],
               ['42-wx-storm-night-between', idle(TOTAL), 23, null, 30, wx({ cloud: 1, rain: 0.8, storm: true, wind: 0.8 })],
               ['42-wx-storm-day-between', brk(P1, 300, 'carry', 0.5), 15, null, 0, wx({ cloud: 1, rain: 0.6, storm: true, wind: 0.6 })],
               ['43-wx-snow-day', idle(TOTAL), 11, null, 20, wx({ cloud: 0.8, snow: 0.6, snowCover: 0.7, wind: 0.2 })],
               ['43-wx-snow-dusting', { ...base, treeP: 0.6, built: 60, sessions: 60 }, 10, null, 0, wx({ cloud: 0.6, snow: 0.2, snowCover: 0.3 })],
               ['44-wx-snow-night', idle(TOTAL), 22, null, 20, wx({ cloud: 0.7, snow: 0.5, snowCover: 0.5, wind: 0.1 })],
               ['45-wx-fog-morning', { ...base, treeP: 0.5, built: 60, sessions: 60 }, 8, null, 0, wx({ cloud: 0.5, fog: 0.8 })],
               ['45-wx-fog-night', idle(TOTAL), 22.5, null, 20, wx({ cloud: 0.6, fog: 0.7 })],
               ['46-wx-partly-cloudy', idle(startOf(9)), 14, null, 20, wx({ cloud: 0.45, wind: 0.3 })],
               ['46-wx-fair', idle(startOf(9)), 14, null, 20, wx({ cloud: 0.25, wind: 0.1 })],
               ['47-wx-overcast-noon', { ...base, treeP: 0.5, built: 60, sessions: 60 }, 12, null, 0, wx({ cloud: 1, wind: 0.2 })],
               ['48-wx-clear-night', idle(TOTAL), 23, null, 20, wx({})],
               ['48-wx-cloudy-night', idle(TOTAL), 1, null, 20, wx({ cloud: 0.6, wind: 0.3 })]);
    const big = document.createElement('canvas');
    const bctx = big.getContext('2d');
    const T0 = 1e11;                                   // a time where the scene clock t = 0
    for (const [name, m, hour, crop, t, w] of shots) {
      const [cx, cy, cw, ch] = crop || [0, 0, Scene.W, Scene.H], k = crop ? 8 : 3;
      big.width = cw * k; big.height = ch * k; bctx.imageSmoothingEnabled = false;
      Scene.render(octx, m, T0 + ((t ?? 0) + m.elapsedSec) * 1000, hour, w);
      bctx.drawImage(off, cx, cy, cw, ch, 0, 0, big.width, big.height);
      const blob = await new Promise(r => big.toBlob(r, 'image/png'));
      await invoke('save_snapshot', { name, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) });
    }
    invoke('quit');
  }

  fitScene();
  Promise.all([invoke('preview_target'), invoke('snapshot_dir')]).then(([preview, dir]) => {
    if (preview) return;                       // boot.js is switching to preview.html
    if (dir) { snapshots().catch(e => { console.error(e); invoke('quit'); }); return; }
    Aachen.start();
    refresh();
    requestAnimationFrame(loop);
  });
})();
