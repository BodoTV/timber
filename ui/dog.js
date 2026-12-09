'use strict';
// The friends' dog: a black-and-tan Doberman with a red collar.
// Drawn procedurally like people.js: pixel maps for head and body, Bresenham lines for legs
// and tail, mirrored by dir. All coordinates below are "local": lx grows towards the nose
// (facing right), ly is relative to the baseline (paws on row ly = -1).
//
//   Dog.draw(c, t)   c = { x, y, dir, pose, ph, walkF, stick }
//   poses: stand walk run sit lie sleep jump bark beg

const Dog = (() => {
  const { R } = PX;
  const HEIGHT = 14;        // baseline to the ear tips when standing (sitting/begging: 15-16)
  const LENGTH = 18;        // nose tip (lx 10) to tail base (lx -8)

  const PAL = {
    k: '#15151b', m: '#252631', h: '#3b4152', H: '#58647e',      // coat: black, mid, cool sheen
    t: '#b5602a', d: '#86421b', l: '#d68a4c',                     // rust/tan markings
    r: '#d63c3c', g: '#ffd84a',                                   // collar + tag
    e: '#f3e2b4', n: '#050507', o: '#3a1210', p: '#e8707e', c: '#4c4c5a',
  };
  const WOOD = '#9a6a3a', WOODD = '#6e4626';

  // head without ears: 9 cols (ox..ox+8), rows oy+2..oy+6 (standing: lx 2..10, ly -12..-8)
  const HEAD = [
    '.khhkk...',
    'kmmtkkk..',
    'mmkekkkkn',
    'rrttkkkto',
    '.gttd....',
  ];
  // standing / walking body: 13 cols lx -8..4, rows ly -9..-5
  const BODY = [
    '.khhhHHhhm...',
    'kmmmmmmmmmmtt',
    'kkkkkkkkkkktt',
    'kkkk....kktt.',
    '.kkk.....kt..',
  ];
  // sitting: 10 cols lx -6..3, rows ly -9..-1
  const SIT = [
    '.....khm..',
    '....khmmt.',
    '...khmmmt.',
    '..khmmmkt.',
    '.khHmmmkt.',
    'khHmmmmk..',
    'kmmmmmmk..',
    'kmmmmmk...',
    '..kkktt...',
  ];
  // lying: 13 cols lx -9..3, rows ly -6..-1
  const LIE = [
    '...khhHhhm...',
    '..kmmmmmmmmt.',
    '.kmmmmmmmmmtt',
    '.kkmmmmmmmktt',
    'dkkkkkkkkkkk.',
    '..tkkkkkkkk..',
  ];

  function painter(c) {
    const dir = c.dir < 0 ? -1 : 1, bx = Math.round(c.x), by = Math.round(c.y);
    const B = (lx, ly, w, h, col) => R(dir > 0 ? bx + lx : bx - lx - w, by + ly, w, h, col);
    const P = (lx, ly, col) => B(lx, ly, 1, 1, col);
    return { B, P };
  }
  function map(P, rows, x0, y0, swap) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        let ch = row[i];
        if (ch === '.') continue;
        if (swap && swap[ch]) ch = swap[ch];
        const col = PAL[ch];
        if (col) P(x0 + i, y0 + j, col);
      }
    }
  }
  // one leg from the hip down to the paw; black above ly -2, tan below
  function leg(P, hx, hy, fx, fy, far) {
    PX.line((x, y) => P(x, y, y <= -3 ? (far ? PAL.m : PAL.k) : (far ? PAL.d : PAL.t)), hx, hy, fx, fy, null);
    if (fy === -1) P(fx + 1, fy, far ? PAL.d : PAL.l);               // the paw, pointing forward
  }
  function tail(P, x0, y0, a, len) {
    const x1 = x0 + Math.round(Math.cos(a) * len), y1 = y0 + Math.round(Math.sin(a) * len);
    PX.line((x, y) => P(x, y, PAL.m), x0, y0, x1, y1, null);
    P(x1, y1, PAL.k);
  }
  // head + ears at origin (ox, oy) = top-left of the 9x7 head box (standing: lx 2, ly -14)
  function head(P, ox, oy, o) {
    map(P, HEAD, ox, oy + 2, o.sleepy ? { e: 'c' } : null);
    const ears = o.ears || 'up';
    if (ears === 'up') { P(ox + 2, oy + 1, PAL.k); P(ox + 3, oy + 1, PAL.m); P(ox + 3, oy, PAL.k); }
    else if (ears === 'twitch') { P(ox + 2, oy + 1, PAL.k); P(ox + 3, oy + 1, PAL.m); P(ox + 2, oy, PAL.k); }
    else if (ears === 'forward') { P(ox + 3, oy + 1, PAL.k); P(ox + 4, oy + 1, PAL.m); P(ox + 4, oy, PAL.k); }
    else { P(ox + 1, oy + 2, PAL.k); P(ox, oy + 2, PAL.m); P(ox + 2, oy + 1, PAL.k); }   // 'back': flattened
    if (o.sleepy) P(ox + 4, oy + 4, PAL.c);                         // closed eye: a short line
    if (o.mouth) {                                                   // barking: jaw drops, tongue shows
      P(ox + 7, oy + 5, PAL.o); P(ox + 8, oy + 5, PAL.p); P(ox + 9, oy + 5, PAL.o);
      P(ox + 6, oy + 6, PAL.d); P(ox + 7, oy + 6, PAL.t); P(ox + 8, oy + 6, PAL.t);
    }
    if (o.stick) {                                                   // a stick across the mouth
      const sy = oy + 5;
      for (let i = 4; i <= 12; i++) P(ox + i, sy, i === 4 || i === 12 ? WOODD : WOOD);
      P(ox + 11, sy - 1, WOOD);                                       // a little twig
    }
  }

  // ---- the standing family of poses: stand, walk, run, jump, bark
  const STAND_LEGS = [[2, -4, 2, -1], [1, -4, 1, -1], [-5, -4, -4, -1], [-7, -4, -6, -1]];  // nearF farF nearH farH
  function standing(P, o) {
    const bd = o.bd || 0;
    const legs = o.legs || STAND_LEGS;
    const lg = (i, far) => { const [hx, hy, fx, fy] = legs[i]; leg(P, hx, hy + bd, fx, fy, far); };
    lg(1, true); lg(3, true);                                       // far legs behind the body
    tail(P, -8, -9 + bd, o.tailA, 5);
    map(P, BODY, -8, -9 + bd);
    head(P, 2 + (o.hx || 0), -14 + bd + (o.hy || 0), o);
    lg(0, false); lg(2, false);
  }
  const wag = (t, speed, amp) => Math.sin(t * speed) * amp;

  function draw(c, t) {
    const { P } = painter(c);
    const ph = PX.frac(c.ph || 0), wf = ((c.walkF || 0) % 4 + 4) % 4;
    const twitch = PX.hash(Math.floor(t * 1.5), 7, 77) < 0.12;
    switch (c.pose) {
      case 'walk': {
        // diagonal pairs: (near front + far hind) and (far front + near hind)
        const A = [1, 0, -1, 0][wf], Bd = [-1, 0, 1, 0][wf], liftA = wf === 3, liftB = wf === 1;
        const legs = [
          [2, -4, 2 + A, liftA ? -2 : -1], [1, -4, 1 + Bd, liftB ? -2 : -1],
          [-5, -4, -4 + Bd, liftB ? -2 : -1], [-7, -4, -6 + A, liftA ? -2 : -1],
        ];
        standing(P, { legs, tailA: -2.5 + wag(t, 7, 0.25), ears: 'up', stick: c.stick });
        break;
      }
      case 'run': {
        const F = [
          { bd: 0, legs: [[2, -4, 5, -2], [1, -4, 4, -1], [-5, -4, -8, -2], [-7, -4, -10, -1]] },   // stretched
          { bd: -1, legs: [[2, -4, 3, -1], [1, -4, 2, -2], [-5, -4, -6, -1], [-7, -4, -7, -2]] },
          { bd: -1, legs: [[2, -4, 0, -2], [1, -4, -1, -1], [-5, -4, -3, -1], [-7, -4, -4, -2]] },   // gathered
          { bd: -1, legs: [[2, -4, 3, -2], [1, -4, 2, -1], [-5, -4, -6, -2], [-7, -4, -7, -1]] },
        ][wf];
        standing(P, { bd: F.bd, legs: F.legs, tailA: -2.95 + wag(t, 10, 0.12), ears: 'back', stick: c.stick });
        break;
      }
      case 'jump': {
        const up = ph < 0.5;
        const legs = up
          ? [[2, -4, 4, -3], [1, -4, 3, -2], [-5, -4, -8, -2], [-7, -4, -10, -3]]     // rising: front tucked, hind pushing
          : [[2, -4, 4, -1], [1, -4, 3, -1], [-5, -4, -4, -2], [-7, -4, -6, -2]];    // landing: front reaching down
        standing(P, { legs, tailA: -2.0 + wag(t, 16, 0.3), ears: up ? 'back' : 'up', hy: up ? -1 : 0, stick: c.stick });
        break;
      }
      case 'bark': {
        const open = ph < 0.5, jerk = ph < 0.2;
        standing(P, { tailA: -2.3 + wag(t, 12, 0.2), ears: 'forward', mouth: open, hy: jerk ? -1 : 0, hx: jerk ? 1 : 0 });
        break;
      }
      case 'sit': case 'beg': {
        const beg = c.pose === 'beg', lift = beg ? -2 : 0;
        const sw = Math.round(wag(t, 5, 1.2));                       // tail lying on the ground, sweeping
        PX.line((x, y) => P(x, y, PAL.m), -6, -2, -10, -1 + Math.min(0, sw), null);
        if (!beg) leg(P, 1, -4, 1, -1, true);
        map(P, SIT, -6, -9 + lift);
        if (beg) {                                                   // haunches still on the ground
          P(-5, -2, PAL.k); P(-4, -2, PAL.m); P(-3, -2, PAL.m); P(-2, -2, PAL.k);
          P(-4, -1, PAL.k); P(-3, -1, PAL.k); P(-1, -1, PAL.t); P(0, -1, PAL.t);
          // front paws raised in front of the chest, bobbing
          const b = ph < 0.5 ? 0 : -1;
          PX.line((x, y) => P(x, y, PAL.m), 1, -7, 3, -9 + b, null); P(4, -9 + b, PAL.d);
          PX.line((x, y) => P(x, y, PAL.k), 2, -6, 4, -7 + b, null); P(5, -7 + b, PAL.t); P(4, -8 + b, PAL.t);
        } else {
          leg(P, 2, -4, 2, -1, false);
        }
        head(P, 1, -15 + lift, { ears: twitch ? 'twitch' : 'up', stick: c.stick });
        break;
      }
      case 'lie': case 'sleep': {
        const sleep = c.pose === 'sleep';
        const sw = sleep ? 0 : Math.round(wag(t, 3, 1));
        PX.line((x, y) => P(x, y, PAL.m), -9, -4, -13, -2 + sw, null);
        map(P, LIE, -9, -6);
        if (sleep && Math.sin(t * 1.6) > 0) { for (let x = -5; x <= 0; x++) P(x, -7, PAL.h); }   // breathing
        // front legs stretched out on the ground
        P(3, -2, PAL.k); P(4, -2, PAL.k); P(5, -2, PAL.k);
        P(3, -1, PAL.k); P(4, -1, PAL.k); P(5, -1, PAL.d); P(6, -1, PAL.t); P(7, -1, PAL.t); P(8, -1, PAL.l);
        if (sleep) head(P, 1, -8, { ears: 'back', sleepy: true });
        else head(P, 0, -10, { ears: twitch ? 'twitch' : 'up', stick: c.stick });
        break;
      }
      default: {                                                     // stand
        const tilt = PX.hash(Math.floor(t / 3), 3, 78) < 0.25 && PX.frac(t / 3) < 0.4;
        standing(P, { tailA: -2.35 + wag(t, 14, 0.35), ears: twitch ? 'twitch' : 'up', hy: tilt ? -1 : 0, stick: c.stick });
      }
    }
  }

  return { HEIGHT, LENGTH, draw };
})();

// ------------------------------------------------------------------ previews (dev only)
PREVIEWS.dog = () => {
  const { R } = PX;
  const CW = 34, CH = 26, BASE = 20;
  const cell = (x0, y0, label) => {
    R(x0, y0, CW, CH, '#bde5ff'); R(x0, y0 + BASE, CW, CH - BASE, PX.C.grass); R(x0, y0 + BASE, CW, 1, PX.C.grassL);
    R(x0 + CW - 1, y0, 1, CH, '#99aabb'); R(x0, y0 + CH - 1, CW, 1, '#99aabb');
    if (label) PX.text(label.slice(0, 8).toUpperCase(), x0 + 1, y0 + BASE + 1, '#1e3d1a');
  };
  const POSES = [['stand', 0, 0, 1.0], ['stand', 0, 0, 3.3], ['walk', 0, 0], ['walk', 0, 1], ['walk', 0, 2], ['walk', 0, 3],
                 ['run', 0, 0], ['run', 0, 1], ['run', 0, 2], ['run', 0, 3], ['sit', 0.2], ['sit', 0.7],
                 ['lie', 0], ['sleep', 0, 0, 0.5], ['sleep', 0, 0, 2.5], ['jump', 0.2], ['jump', 0.7],
                 ['bark', 0.1], ['bark', 0.3], ['bark', 0.7], ['beg', 0], ['beg', 0.5]];
  const COLS = 8;
  const sheet = dir => ({
    name: 'poses-' + (dir > 0 ? 'right' : 'left'), w: CW * COLS, h: CH * Math.ceil(POSES.length / COLS), scale: 6,
    draw() {
      POSES.forEach(([pose, ph, wf, t], i) => {
        const x0 = (i % COLS) * CW, y0 = Math.floor(i / COLS) * CH;
        cell(x0, y0, pose);
        const y = y0 + BASE - (pose === 'jump' ? 4 : 0);
        Dog.draw({ x: x0 + 17, y, dir, pose, ph, walkF: wf || 0 }, t ?? 1.2);
      });
    },
  });
  const strip = (pose, dir) => ({
    name: pose + '-cycle', w: CW * 8, h: CH, scale: 8,
    draw() { for (let f = 0; f < 8; f++) { cell(f * CW, 0, pose + f); Dog.draw({ x: f * CW + 17, y: BASE, dir, pose, ph: 0, walkF: f }, f * 0.25); } },
  });
  return [
    sheet(1), sheet(-1), strip('walk', 1), strip('run', 1),
    { name: 'zoom', w: 4 * CW, h: CH, scale: 14, draw() {
      [['stand', 1, 0], ['sit', 1, 0.2], ['sleep', 1, 0.5], ['beg', 1, 0.5]].forEach(([pose, dir, t], i) => {
        cell(i * CW, 0, pose); Dog.draw({ x: i * CW + 17, y: BASE, dir, pose, ph: 0.2 }, t);
      });
    } },
    { name: 'stick', w: CW * 4, h: CH, scale: 8, draw() {
      [['stand', 1], ['run', 1], ['stand', -1], ['run', -1]].forEach(([pose, dir], i) => {
        cell(i * CW, 0, 'stick'); Dog.draw({ x: i * CW + 17, y: BASE, dir, pose, ph: 0, walkF: 1, stick: true }, 1);
      });
    } },
    { name: 'scale', w: 90, h: 34, scale: 6, draw() {
      R(0, 0, 90, 34, '#bde5ff'); R(0, 28, 90, 6, PX.C.grass); R(0, 28, 90, 1, PX.C.grassL);
      try {
        for (const [who, x] of [['guy', 14], ['girl', 74]]) {
          const c = { x, y: 28, dir: x < 40 ? 1 : -1, pose: 'stand', ph: 0, walkF: 0 };
          People.draw('back', who, c, 1); People.draw('front', who, c, 1);
        }
      } catch (e) { PX.text('NO PEOPLE', 2, 2, '#c00'); }
      Dog.draw({ x: 42, y: 28, dir: 1, pose: 'stand', ph: 0 }, 1.0);
    } },
  ];
};
