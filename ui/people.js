'use strict';
// The two friends: a blond girl in a black beanie, olive jacket and jeans, and a blond guy
// with glasses, a grey beanie and a beige jacket. Drawn procedurally (pixel maps for head and
// torso, Bresenham arms holding tools) so every pose can be animated from a single phase value.
//
//   People.draw(layer, who, c, t)
//     layer: 'back' (back arm, legs, torso) | 'front' (hair, head, front arm, tools)
//     who:   'girl' | 'guy'
//     c:     { x, y, dir, pose, ph, walkF }   x = centre column, y = baseline (feet on row y-1)
//     t:     seconds (blinking, steam, water drops)

const People = (() => {
  const R = PX.R;
  const HEIGHT = 24;         // guy's beanie top is row y-24 (girl: y-23)
  const CARRY_Y = -16;       // top row of a 3 px log carried on the shoulders (rows y-16..y-14)
  const frac = v => v - Math.floor(v);

  // ------------------------------------------------------------------ looks
  // Pixel maps use girl coordinates; the guy's upper body is 1 px higher (u = -1).
  // Head: 9 columns (x -4..4) x 9 rows (y -23..-15). Torso: 8 columns (x -4..3) x 7 rows (y -14..-8).
  const SPEC = {
    girl: {
      u: 0, legTop: -7,
      head: [
        '..kkkk...',
        '.kkKkkk..',
        'kkkkkkkk.',
        'rrrrrrrr.',
        'hhhhhhhs.',
        'hHSssses.',
        'hHsssbsss',
        'hHssssms.',
        'hH.Ssss..',
      ],
      torso: [
        '.Jjccjl.',
        'Jjjjjzjl',
        'Jjjjjzjl',
        'Jjppjzjl',
        'Jjjjjzjl',
        'Jjjjjzjl',
        'JJJJJJJJ',
      ],
      pal: {
        k: '#2a2830', K: '#141318', r: '#4a4754', h: '#f6d76a', H: '#d4ab45', s: '#f8d2b2', S: '#e2a986',
        e: '#2b1d1a', b: '#f2a0a0', m: '#d98a86',
        j: '#6f7d3c', J: '#4f5a2a', l: '#8d9c54', c: '#5d6932', z: '#3c4421', p: '#56622c', o: '#3c4421',
      },
      sleeve: '#5f6c33', sleeveD: '#4f5a2a', cuff: '#434d24', skin: '#f8d2b2', skinD: '#e2a986',
      hair: '#f6d76a', hairD: '#d4ab45',
      leg: '#4f77b0', legD: '#3d5d8e', legL: '#6d93cc', hem: '#33507c',
      boot: '#7a4a2a', bootL: '#96613a', sole: '#462a17',
    },
    guy: {
      u: -1, legTop: -8,
      head: [
        '..BBbbb....',
        '.BBbbbbbd..',
        'Bbbbbbwbd..',
        'dddddddDDDD',
        'hhhsssEEE..',
        'hHEsfFeLF..',
        'HsEssFeLF..',
        '.sssssqss..',
        '..ssssms...',
      ],
      torso: [
        '.Jjccjl.',
        'Jjjjjzjl',
        'Jjjjjojl',
        'Jjppjzjl',
        'Jjjjjojl',
        'Jjjjjzjl',
        'JJJJJJJJ',
      ],
      pal: {
        B: '#7eaaf0', b: '#3f72c9', d: '#2b549e', D: '#22437c', w: '#eef4ff',
        h: '#e6c574', H: '#c09e54', s: '#f6cfac', S: '#e3b08c', E: '#e8b996', q: '#f4a3a0',
        e: '#2b1d1a', F: '#7a5a3c', f: '#8f7458', L: '#e8f7ff', m: '#d98f86',
        j: '#d4be95', J: '#ab966f', l: '#ebdcb9', c: '#c2ab80', z: '#9b8660', p: '#bba47a', o: '#6e5a3c',
      },
      sleeve: '#c2ab80', sleeveD: '#ab966f', cuff: '#958058', skin: '#f2c6a2', skinD: '#d8a07c',
      hair: '#dcbb6e', hairD: '#b6934c',
      leg: '#454852', legD: '#33353d', legL: '#5c5f6b', hem: '#2a2c33',
      boot: '#2e2520', bootL: '#45382f', sole: '#141010',
    },
  };

  // ------------------------------------------------------------------ geometry helpers
  function painter(c) {
    const dir = c.dir < 0 ? -1 : 1, bx = Math.round(c.x), by = Math.round(c.y);
    const B = (lx, ly, w, h, col) => R(dir > 0 ? bx + lx : bx - lx - w, by + ly, w, h, col);
    const P = (lx, ly, col) => B(lx, ly, 1, 1, col);
    return { B, P, dir, bx, by };
  }
  function map(P, rows, x0, y0, pal, swap) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        let ch = row[i];
        if (ch === '.') continue;
        if (swap && swap[ch]) ch = swap[ch];
        const col = pal[ch];
        if (col) P(x0 + i, y0 + j, col);
      }
    }
  }
  const ARM = 5;                                          // shoulder-to-hand length
  const pt = (sx, sy, a, len) => [sx + Math.round(Math.cos(a) * len), sy + Math.round(Math.sin(a) * len)];
  function arm(P, S, sx, sy, ex, ey, back) {
    PX.line(P, sx, sy, ex, ey, (i, n) => i === n - 1 ? S.skin : (i === n - 2 && n > 2) ? S.cuff : back ? S.sleeveD : S.sleeve);
  }

  // ------------------------------------------------------------------ tools
  const WOOD = '#9a6a3a', WOODD = '#734b27', STEEL = ['#5d646b', '#8d969e', '#bcc4ca', '#f4f8fa'];
  function axe(P, hx, hy, a, len) {
    const ca = Math.cos(a), sa = Math.sin(a), tx = hx + Math.round(ca * len), ty = hy + Math.round(sa * len);
    PX.line(P, hx, hy, tx, ty, (i, n) => i === 0 ? null : i > n - 3 ? WOODD : WOOD);
    const px = -sa, py = ca;               // the side the blade faces (direction of the swing)
    for (let k = 0; k < 3; k++) for (let m = -1; m <= 2; m++) {
      if (k === 2 && (m < 0 || m > 1)) continue;
      const col = m === -1 ? STEEL[0] : m === 2 ? STEEL[3] : m === 1 ? STEEL[2] : STEEL[1];
      P(Math.round(tx - k * ca + m * px), Math.round(ty - k * sa + m * py), col);
    }
  }
  function hammer(P, hx, hy, a, len) {
    const ca = Math.cos(a), sa = Math.sin(a), tx = hx + Math.round(ca * len), ty = hy + Math.round(sa * len);
    PX.line(P, hx, hy, tx, ty, (i) => i === 0 ? null : WOOD);
    const px = -sa, py = ca;
    for (let k = 0; k < 2; k++) for (let m = -1; m <= 1; m++)
      P(Math.round(tx - k * ca + m * px), Math.round(ty - k * sa + m * py), m === 1 ? STEEL[2] : k ? STEEL[0] : STEEL[1]);
  }
  // wraps a painter so null colours are skipped (lets PX.line leave the hand pixel alone)
  const skipNull = P => (x, y, col) => { if (col) P(x, y, col); };

  // ------------------------------------------------------------------ poses
  // Returns what the arms do: angles (a*) or explicit hand targets (h*), plus body offsets.
  function poseInfo(who, pose, ph, wf) {
    const S = SPEC[who];
    const sx = 2, sy = -13 + S.u;          // front shoulder (local, before 'up' offset)
    const o = { fa: 1.4, ba: 1.45, up: 0, hop: 0, legs: 'stand' };
    switch (pose) {
      case 'walk': case 'run': {
        const s = Math.sin(wf * Math.PI / 2), sw = pose === 'run' ? 0.8 : 0.45;
        o.fa = (pose === 'run' ? 0.9 : 1.3) + sw * s; o.ba = (pose === 'run' ? 0.9 : 1.3) - sw * s;
        o.up = (wf & 1) ? -1 : 0; o.legs = pose;
        break;
      }
      case 'carry': o.fa = -0.6; o.ba = -0.9; o.legs = 'walk'; o.up = (wf & 1) ? -1 : 0; break;
      case 'chop': {
        const imp = Math.atan2(-7 - sy, 11 - sx);
        let a;
        if (ph < 0.55) a = PX.lerp(1.2, -1.9, PX.easeIO(ph / 0.55));
        else if (ph < 0.68) a = PX.lerp(-1.9, imp, (ph - 0.55) / 0.13);
        else if (ph < 0.8) a = imp;
        else a = PX.lerp(imp, 1.2, (ph - 0.8) / 0.2);
        o.fa = a; o.ba = a + 0.12; o.tool = 'axe';
        o.toolLen = Math.round(Math.hypot(11 - sx, -7 - sy) - ARM);
        break;
      }
      case 'hammer': {
        const imp = Math.atan2(-11 - sy, 10 - sx);
        let a;
        if (ph < 0.7) a = PX.lerp(imp, -1.45, PX.easeOut(ph / 0.7));
        else if (ph < 0.82) a = PX.lerp(-1.45, imp, (ph - 0.7) / 0.12);
        else a = imp;
        o.fa = a; o.ba = 0.55; o.tool = 'hammer';
        o.toolLen = Math.max(3, Math.round(Math.hypot(10 - sx, -11 - sy) - ARM));
        break;
      }
      case 'shovel': {
        // back hand on top of the shaft, blade tip T; front hand 40 % down the shaft
        let hb, tp;
        if (ph < 0.5) { const u = PX.easeIn(ph / 0.5); hb = [PX.lerp(1, 2, u), PX.lerp(-12, -10, u)]; tp = [PX.lerp(8, 9, u), PX.lerp(-5, 0, u)]; o.up = Math.round(u); }
        else if (ph < 0.8) { const u = PX.easeOut((ph - 0.5) / 0.3); hb = [PX.lerp(2, -1, u), PX.lerp(-10, -12, u)]; tp = [PX.lerp(9, 7, u), PX.lerp(0, -8, u)]; }
        else { const u = (ph - 0.8) / 0.2; hb = [PX.lerp(-1, 1, u), -12]; tp = [PX.lerp(7, 8, u), PX.lerp(-8, -5, u)]; }
        o.tool = 'shovel'; o.hb = hb.map(Math.round); o.tip = tp.map(Math.round); o.dirt = ph > 0.55 && ph < 0.95;
        break;
      }
      case 'paint': {
        const yR = Math.round(-12 + 6 * Math.sin(ph * Math.PI * 2));
        o.tool = 'roller'; o.roller = yR;
        o.hf = [5, Math.round(-11 + 0.35 * (yR + 12))]; o.hb = [2, Math.round(-9 + 0.25 * (yR + 12))];
        break;
      }
      case 'water': o.tool = 'can'; o.hf = [5, -10]; o.hb = [3, -8]; break;
      case 'cheer': { const s = Math.sin(ph * Math.PI * 4); o.fa = -1.05 + 0.25 * s; o.ba = -2.2 - 0.25 * s; o.hop = s > 0.2 ? -2 : 0; o.len = 6; break; }
      case 'wave': case 'peek': o.fa = -1.1 + Math.sin(ph * Math.PI * 6) * 0.4; o.ba = 1.4; o.len = 6; break;
      case 'sit': o.fa = -0.35 + Math.sin(ph * Math.PI * 2) * 0.08; o.ba = 0.9; o.up = -S.u; o.legs = 'sit'; o.tool = 'mug'; break;
      case 'jump':
        if (ph < 0.5) { o.fa = -1.05; o.ba = -2.2; } else { o.fa = -0.1; o.ba = 3.25; }
        o.len = 6;
        o.legs = ph > 0.3 && ph < 0.7 ? 'tuck' : 'stand';
        break;
      case 'swim': { const s = Math.sin(ph * Math.PI * 2); o.fa = -0.2 + 0.7 * s; o.ba = -0.2 - 0.7 * s; break; }
      default: if (who === 'guy') o.fa = 1.35;
    }
    return o;
  }

  // ------------------------------------------------------------------ body parts
  function drawLegs(B, S, mode, wf) {
    const top = S.legTop;
    if (mode === 'sit') {
      for (const [dx, back] of [[-1, true], [0, false]]) {
        const leg = back ? S.legD : S.leg;
        B(-3 + dx, -8, 7, 2, leg); B(-3 + dx, -8, 7, 1, back ? S.legD : S.legL);
        B(3 + dx, -6, 3, 4, leg); B(3 + dx, -3, 3, 1, S.hem);
        B(3 + dx, -2, 4, 1, S.boot); B(3 + dx, -1, 4, 1, S.sole);
      }
      return;
    }
    if (mode === 'tuck') {
      B(-3, top, 6, 2, S.legD); B(-2, top, 5, 1, S.leg);
      B(-1, top + 2, 6, 1, S.leg); B(2, top + 3, 3, 1, S.leg);
      B(2, top + 4, 4, 1, S.boot); B(2, top + 5, 4, 1, S.sole);
      return;
    }
    let bk = -3, fr = 0, bkLift = 0, frLift = 0;
    if (mode === 'walk' && !(wf & 1)) { bk = -4; fr = 1; }
    if (mode === 'run') { if (wf & 1) { bk = -3; fr = 0; frLift = 1; } else { bk = -5; fr = 2; bkLift = 1; } }
    const leg = (x, lift, back) => {
      const bot = -3 - lift;
      B(x, top, 3, bot - top, back ? S.legD : S.leg);
      if (!back) { B(x + 2, top, 1, bot - top, S.legD); B(x, top + 1, 1, 2, S.legL); }
      B(x, bot, 3, 1, S.hem);
      B(x, bot + 1, 4, 1, back ? S.boot : S.bootL); B(x + 1, bot + 1, 3, 1, S.boot);
      B(x, bot + 2, 4, 1, S.sole);
    };
    leg(bk, bkLift, true); leg(fr, frLift, false);
  }

  function drawHairBack(B, S, who, U, pose, wf, ph) {
    if (who !== 'girl') return;
    // long blond hair falling from under the beanie over the back of the jacket
    B(-5, -18 + U, 1, 7, S.hair); B(-5, -12 + U, 1, 1, S.hairD);
    B(-4, -14 + U, 2, 4, S.hair); B(-4, -11 + U, 1, 2, S.hairD); B(-3, -11 + U, 1, 1, S.hair);
    const moving = pose === 'walk' || pose === 'run' || pose === 'cheer' || pose === 'jump';
    const sw = moving ? ((wf || Math.floor(ph * 8)) & 1) : 0;
    B(-6, -16 + U + sw, 1, 4, S.hairD);
  }

  function drawHead(B, P, S, U, t, who) {
    const blink = PX.hash(Math.floor(t * 4), who === 'girl' ? 1 : 2, 57) < 0.06;
    map(P, S.head, -4, -23 + U, S.pal, blink ? { e: 'S' } : null);
  }

  function drawTool(P, B, S, o, hand, t) {
    const sp = skipNull(P);
    switch (o.tool) {
      case 'axe': axe(sp, hand[0], hand[1], o.fa, o.toolLen); break;
      case 'hammer': hammer(sp, hand[0], hand[1], o.fa, o.toolLen); break;
      case 'shovel': {
        const [hx, hy] = o.hb, [tx, ty] = o.tip;
        const L = Math.hypot(tx - hx, ty - hy) || 1, dx = (tx - hx) / L, dy = (ty - hy) / L;
        PX.line(sp, hx - Math.round(dx), hy - Math.round(dy), tx - Math.round(dx * 2), ty - Math.round(dy * 2), WOOD);
        P(hx - Math.round(dx * 2), hy - Math.round(dy * 2), WOODD);                 // grip
        const px = -dy, py = dx;
        for (let k = 0; k < 3; k++) for (let m = -1; m <= 1; m++)
          P(Math.round(tx - k * dx + m * px), Math.round(ty - k * dy + m * py), m === -1 ? STEEL[2] : k === 0 ? STEEL[0] : STEEL[1]);
        if (o.dirt) { P(tx - 2, ty - 3, '#7a5434'); P(tx - 1, ty - 3, '#8f6440'); P(tx - 1, ty - 4, '#6b4a2e'); P(tx, ty - 3, '#7a5434'); }
        break;
      }
      case 'roller': {
        const yR = o.roller, [hx, hy] = o.hf;
        PX.line(sp, o.hb[0] - 1, o.hb[1] + 1, hx, hy, (i) => i === 0 ? WOODD : WOOD);  // grip between the hands
        PX.line(sp, hx, hy, 8, yR, (i) => i === 0 ? null : STEEL[1]);                  // metal arm
        B(9, yR - 2, 2, 5, '#f1ede3'); B(10, yR - 2, 1, 5, '#cfc8b8'); B(9, yR - 2, 2, 1, '#ffffff');
        P(8, yR, STEEL[0]);
        if (Math.floor(t * 3) % 4 === 0) P(10, yR + 3 + (Math.floor(t * 6) % 2), '#e9e4d8');  // drip
        break;
      }
      case 'can': {
        const [hx, hy] = o.hf;
        B(hx - 1, hy + 1, 4, 3, '#5e95ad'); B(hx - 1, hy + 1, 4, 1, '#86b8cc'); B(hx - 1, hy + 3, 4, 1, '#457487');
        P(hx, hy, '#457487'); P(hx + 1, hy, '#457487');                                  // handle
        PX.line(P, hx + 3, hy + 2, hx + 5, hy + 1, '#5e95ad');                           // spout
        B(hx + 6, hy, 1, 3, '#86b8cc');                                                   // rose
        for (let i = 0; i < 4; i++) {
          const f = frac(t * 1.8 + i / 4);
          P(hx + 6 + (i % 2), hy + 3 + Math.floor(f * (-hy - 4)), '#8fd0ff');
        }
        break;
      }
      case 'mug': {
        const [hx, hy] = hand;
        B(hx, hy - 2, 2, 3, '#c8553d'); P(hx, hy - 2, '#e07a5f'); P(hx + 2, hy - 1, '#c8553d');
        if (Math.floor(t * 3) % 3 !== 2) PX.alpha(0.75, () => P(hx + (Math.floor(t * 2) % 2), hy - 4, '#ffffff'));
        break;
      }
    }
  }

  // ------------------------------------------------------------------ main entry
  function draw(layer, who, c, t) {
    const S = SPEC[who];
    const pose = c.pose || 'stand', ph = frac(c.ph || 0), wf = c.walkF || 0;
    if (pose === 'swim') return swim(layer, who, c, t, ph);
    const o = poseInfo(who, pose, ph, wf);
    const { B, P } = painter({ x: c.x, y: c.y + o.hop, dir: c.dir });
    const U = S.u + o.up;                                   // upper-body row offset
    const sF = [2, -13 + U], sB = [-2, -13 + U];             // shoulders
    const shift = h => [h[0], h[1] + o.up];                  // explicit hand targets follow the body

    if (layer === 'back') {
      const hb = o.hb ? shift(o.hb) : pt(sB[0], sB[1], o.ba, o.len || ARM);
      arm(P, S, sB[0], sB[1], hb[0], hb[1], true);
      if (o.legs !== 'sit') drawLegs(B, S, o.legs, wf);
      map(P, S.torso, -4, -14 + U, S.pal);
      if (o.legs === 'sit') drawLegs(B, S, 'sit', wf);
      return;
    }
    drawHairBack(B, S, who, U, pose, wf, ph);
    drawHead(B, P, S, U, t, who);
    let hand;
    if (o.tool === 'shovel') {
      const hbS = shift(o.hb), tip = shift(o.tip);
      hand = [Math.round(PX.lerp(hbS[0], tip[0], 0.4)), Math.round(PX.lerp(hbS[1], tip[1], 0.4))];
      drawTool(P, B, S, Object.assign({}, o, { hb: hbS, tip }), hand, t);
      arm(P, S, sF[0], sF[1], hand[0], hand[1], false);
      return;
    }
    if (o.hf) {
      hand = shift(o.hf);
      const oo = Object.assign({}, o, { hf: hand, hb: shift(o.hb), roller: o.roller !== undefined ? o.roller + o.up : undefined });
      drawTool(P, B, S, oo, hand, t);
      arm(P, S, sF[0], sF[1], hand[0], hand[1], false);
      return;
    }
    hand = pt(sF[0], sF[1], o.fa, o.len || ARM);
    arm(P, S, sF[0], sF[1], hand[0], hand[1], false);
    if (o.tool) drawTool(P, B, S, o, hand, t);
  }

  // swimming: head, shoulders and paddling arms above the water line (row c.y)
  function swim(layer, who, c, t, ph) {
    const S = SPEC[who], g = PX.get(), wy = Math.round(c.y);
    const by = wy + 12 - S.u;                               // torso top lands 2 rows above the surface
    const o = poseInfo(who, 'swim', ph, 0);
    const { B, P } = painter({ x: c.x, y: by, dir: c.dir });
    const U = S.u;
    g.save(); g.beginPath(); g.rect(-1000, -1000, 4000, wy + 1 + 1000); g.clip();
    try {
      if (layer === 'back') {
        const hb = pt(-2, -13 + U, o.ba, ARM);
        arm(P, S, -2, -13 + U, hb[0], hb[1], true);
        map(P, S.torso, -4, -14 + U, S.pal);
      } else {
        drawHairBack(B, S, who, U, 'swim', 0, ph);
        drawHead(B, P, S, U, t, who);
        const h = pt(2, -13 + U, o.fa, ARM);
        arm(P, S, 2, -13 + U, h[0], h[1], false);
      }
    } finally { g.restore(); }
    if (layer === 'front') {                                // ripples around the swimmer
      const f = Math.floor(t * 3) % 2, x = Math.round(c.x);
      R(x - 7 + f, wy, 2, 1, '#d8f3ff'); R(x + 5 - f, wy, 2, 1, '#d8f3ff');
    }
  }

  return { HEIGHT, CARRY_Y, draw };
})();

// ---------------------------------------------------------------------- preview sheets
PREVIEWS.people = () => {
  const { R } = PX;
  const sky = (w, h, base) => { R(0, 0, w, h, '#bde5ff'); R(0, base, w, h - base, PX.C.grass); R(0, base, w, 1, PX.C.grassL); };
  const both = (who, c, t) => { People.draw('back', who, c, t); People.draw('front', who, c, t); };
  const FRAMES = [
    ['stand', 0], ['walk', 0, 0], ['walk', 0, 1], ['walk', 0, 2], ['walk', 0, 3], ['run', 0, 0], ['run', 0, 1],
    ['carry', 0, 0], ['chop', 0], ['chop', 0.3], ['chop', 0.55], ['chop', 0.62], ['chop', 0.68], ['chop', 0.9],
    ['hammer', 0], ['hammer', 0.5], ['hammer', 0.7], ['hammer', 0.82],
    ['shovel', 0], ['shovel', 0.45], ['shovel', 0.7], ['shovel', 0.9],
    ['paint', 0], ['paint', 0.25], ['paint', 0.75], ['water', 0], ['cheer', 0.1], ['cheer', 0.3],
    ['wave', 0], ['wave', 0.1], ['sit', 0], ['jump', 0.2], ['jump', 0.5], ['jump', 0.8], ['swim', 0], ['swim', 0.5],
  ];
  const CW = 24, CH = 36, COLS = 12;
  const lineup = (who, dir) => ({
    name: `lineup-${who}-${dir > 0 ? 'right' : 'left'}`, w: CW * COLS, h: CH * Math.ceil(FRAMES.length / COLS), scale: 6,
    draw() {
      FRAMES.forEach(([pose, ph, wf], i) => {
        const x0 = (i % COLS) * CW, y0 = Math.floor(i / COLS) * CH, base = y0 + 29;
        R(x0, y0, CW, CH, '#bde5ff'); R(x0, base, CW, CH - 29, PX.C.grass); R(x0, base, CW, 1, PX.C.grassL);
        R(x0 + CW - 1, y0, 1, CH, '#99aabb'); R(x0, y0 + CH - 1, CW, 1, '#99aabb');
        if (pose === 'sit') { PX.log(x0 + 3, base - 6, 17); R(x0 + 4, base - 3, 2, 3, PX.C.trunkD); R(x0 + 17, base - 3, 2, 3, PX.C.trunkD); }
        if (pose === 'swim') R(x0, base - 6, CW, 12, '#4fb3e0');
        const y = pose === 'swim' ? base - 6 : pose === 'jump' ? base - 2 : base;
        const x = dir > 0 ? x0 + 10 : x0 + 13;
        both(who, { x, y, dir, pose, ph, walkF: wf || 0 }, 12.3);
        PX.text(pose.slice(0, 4).toUpperCase(), x0 + 1, base + 1, '#1e3d1a');
      });
    },
  });
  return [
    lineup('girl', 1), lineup('guy', 1), lineup('girl', -1), lineup('guy', -1),
    { name: 'carry', w: 80, h: 40, scale: 8, draw() {
      sky(80, 40, 34);
      const g = { x: 22, y: 34, dir: 1, pose: 'carry', walkF: 1 }, h = { x: 46, y: 34, dir: 1, pose: 'carry', walkF: 1 };
      People.draw('back', 'guy', g, 1); People.draw('back', 'girl', h, 1);
      PX.log(g.x - 5, 34 + People.CARRY_Y, h.x + 5 - (g.x - 5));
      People.draw('front', 'guy', g, 1); People.draw('front', 'girl', h, 1);
    } },
    { name: 'chop', w: 160, h: 40, scale: 8, draw() {
      sky(160, 40, 34);
      [0.55, 0.62, 0.68].forEach((ph, i) => {
        const tx = 22 + i * 50;
        R(tx - 3, 4, 7, 30, PX.C.trunk); R(tx + 3, 4, 1, 30, PX.C.trunkD);
        both('guy', { x: tx - 11, y: 34, dir: 1, pose: 'chop', ph }, 1);
        both('girl', { x: tx + 11, y: 34, dir: -1, pose: 'chop', ph }, 1);
      });
    } },
    { name: 'tools', w: 160, h: 40, scale: 8, draw() {
      sky(160, 40, 34);
      [['hammer', 0.82, 'guy'], ['shovel', 0.45, 'girl'], ['paint', 0.25, 'guy'], ['water', 0.3, 'girl'], ['hammer', 0.82, 'girl']].forEach(([pose, ph, who], i) => {
        const x = 12 + i * 30;
        if (pose === 'paint' || pose === 'hammer') R(x + 11, 8, 6, 26, '#c98b52');
        both(who, { x, y: 34, dir: 1, pose, ph }, 2.2);
      });
    } },
    { name: 'sit', w: 64, h: 36, scale: 8, draw() {
      sky(64, 36, 30);
      const bx = 18;
      R(bx + 1, 26, 3, 4, PX.C.trunk); R(bx + 18, 26, 3, 4, PX.C.trunk); PX.log(bx, 24, 22);
      both('guy', { x: bx + 3, y: 30, dir: 1, pose: 'sit', ph: 0.2 }, 3.1);
      both('girl', { x: bx + 19, y: 30, dir: -1, pose: 'sit', ph: 0.6 }, 3.4);
    } },
    { name: 'swim', w: 64, h: 30, scale: 8, draw() {
      sky(64, 30, 18); R(0, 20, 64, 10, '#4fb3e0'); R(0, 20, 64, 1, '#8fd6f2');
      both('guy', { x: 18, y: 20, dir: 1, pose: 'swim', ph: 0.1 }, 1);
      both('girl', { x: 44, y: 20, dir: -1, pose: 'swim', ph: 0.6 }, 1.4);
    } },
  ];
};
