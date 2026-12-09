'use strict';
// Timber homestead: ONE house that grows over many breaks, from an empty plot to a cabin with a
// second floor, balcony, garden, sauna, trampoline and pool, finishing with string lights and an
// "MSC" pennant when the thesis is done. House.draw() gets a progress fraction per milestone.

const House = (() => {
  const { R, P, GY, L, C, hash, clamp } = PX;
  const X0 = L.HOUSE_X, X1 = L.HOUSE_X + L.HOUSE_W - 1;   // 116..167
  const CX = X0 + 25;                                       // 141 = left ridge column (142 is the right one)
  const WT1 = GY - 21, WT2 = WT1 - 18;                      // 83 / 65: top of ground floor / second floor walls
  const DX = L.DOOR_X;                                      // 124: door 124..132
  const SX0 = L.SAUNA_X, SCX = SX0 + 17;                    // sauna 194..228, ridge at 211

  const Q = {
    red: '#a8402f', redD: '#7e2d22', redL: '#c2563f', trim: '#f1ece0', trimD: '#cfc6b4',
    roof: '#56637b', roofD: '#3c4558', roofL: '#7b8aa4',
    door: '#6e4426', doorD: '#4b2c17', doorP: '#3f6e5a', doorPD: '#2b4f40', frame: '#e2c99a', frameD: '#b89a6a',
    glass: '#9fd8f0', glassL: '#e4f6ff', curtain: '#e9b44c', curtainD: '#c98f2c',
    plank: '#c99a63', plankD: '#a67b4b', plankL: '#e0b57d',
    leaf: '#4f9a43', leafL: '#78c25a', leafD: '#336b2e', stem: '#3c7a34',
    soil: '#5e3f27', soilL: '#7a5235',
    sau: '#6a4732', sauD: '#4a3022', sauL: '#86603f', turf: '#5c9e48', turfD: '#3f7a35', turfL: '#86c463',
    metal: '#8a939c', metalD: '#5f666d', metalL: '#c3cad0',
    pad: '#3b7dd8', padL: '#6aa6f0', padD: '#285aa3', mat: '#26262e', matL: '#3a3a46',
    cope: '#e1dccf', copeD: '#b3ad9f', tile: '#bfe3ee', tileD: '#93c9da', tileL: '#dff3f8',
    water: '#43aee6', waterD: '#2f8fcb', waterL: '#9fdcff', hole: '#6b4a2e', holeD: '#4e3520',
    fence: '#efe6d2', fenceD: '#c9bc9f', wire: '#3a3530', navy: '#2c3e7a', navyD: '#1f2c5a',
    lamp: '#ffd36b', lampL: '#fff0b0',
  };
  const FLOWER = ['#ff6f91', '#ffe066', '#ffffff', '#b28dff', '#ff9f43'];
  const BULBS = ['#ffe6a0', '#ff6b6b', '#7be07b', '#7ab8ff', '#ffd84a'];

  // ---------------------------------------------------------------- milestones
  const S = (x, y, dir) => ({ x, y, dir });
  const MILESTONES = [
    { id: 'foundation', name: 'foundation', weight: 4, tool: 'hammer', work: { guy: S(121, GY, 1), girl: S(162, GY, -1) } },
    { id: 'walls', name: 'log walls', weight: 12, tool: 'hammer', work: { guy: S(120, GY, 1), girl: S(163, GY, -1) } },
    { id: 'door', name: 'door and windows', weight: 6, tool: 'hammer', work: { guy: S(120, GY, 1), girl: S(146, GY, -1) } },
    { id: 'roof', name: 'roof', weight: 12, tool: 'hammer', work: { guy: S(113, GY - 16, 1), girl: S(170, GY - 16, -1) }, ladders: [113, 170] },
    { id: 'chimney', name: 'chimney', weight: 5, tool: 'hammer', work: { guy: S(150, GY, 1), girl: S(171, GY - 22, -1) }, ladders: [171] },
    { id: 'flowers', name: 'flower beds', weight: 10, tool: 'water', work: { guy: S(112, GY + 3, 1), girl: S(174, GY + 3, -1) } },
    { id: 'doghouse', name: 'dog house', weight: 8, tool: 'hammer', work: { guy: S(170, GY, 1), girl: S(195, GY, -1) } },
    { id: 'paint', name: 'new paint', weight: 14, tool: 'paint', work: { guy: S(120, GY, 1), girl: S(158, GY, -1) } },
    { id: 'porch', name: 'porch', weight: 10, tool: 'hammer', work: { guy: S(111, GY, 1), girl: S(146, GY, -1) } },
    { id: 'floor2', name: 'second floor', weight: 35, tool: 'hammer', work: { guy: S(111, GY - 21, 1), girl: S(172, GY - 21, -1) }, ladders: [111, 172] },
    { id: 'balcony', name: 'balcony', weight: 14, tool: 'hammer', work: { guy: S(146, GY, 1), girl: S(173, GY - 21, -1) }, ladders: [173] },
    { id: 'ivy', name: 'climbing plants', weight: 12, tool: 'water', work: { guy: S(112, GY + 1, 1), girl: S(171, GY + 1, -1) } },
    { id: 'veggies', name: 'vegetable garden', weight: 12, tool: 'shovel', work: { guy: S(60, GY + 15, 1), girl: S(92, GY + 15, -1) } },
    { id: 'sauna', name: 'sauna', weight: 25, tool: 'hammer', work: { guy: S(189, GY, 1), girl: S(233, GY, -1) } },
    { id: 'trampoline', name: 'trampoline', weight: 10, tool: 'hammer', work: { guy: S(48, GY + 26, -1), girl: S(4, GY + 23, 1) } },
    { id: 'pool', name: 'pool', weight: 25, tool: 'shovel', work: { guy: S(141, GY + 20, 1), girl: S(219, GY + 20, -1) } },
    { id: 'lights', name: 'string lights', weight: 8, tool: 'hammer', work: { guy: S(182, GY - 14, -1), girl: S(172, GY, 1) }, ladders: [182] },
  ];
  const N = MILESTONES.length;
  const IX = {}; MILESTONES.forEach((m, i) => { IX[m.id] = i; });

  // number of drawable pieces for progress f (>= 1 as soon as f > 0)
  const cnt = (f, n) => f >= 1 ? n : f <= 0 ? 0 : clamp(Math.round(f * n), 1, n);
  const norm = fs => MILESTONES.map((_, i) => clamp(+(fs && fs[i]) || 0));

  // ---------------------------------------------------------------- shared geometry
  const roofTop = (x, B) => B - 16 + Math.round((x <= CX ? CX - x : x - CX - 1) * 16 / 30);   // x 112..171
  const roofBase = fs => fs[IX.floor2] > 0 ? WT2 : WT1;
  const sRoof = x => 76 + Math.round(Math.abs(x - SCX) * 10 / 20);                            // sauna, x 191..231
  const WIN = {
    A: [140, 86, 12, 10], B: [154, 86, 12, 10],       // ground floor (outer frame x, y, w, h)
    W1: [119, 68, 11, 11], W2: [134, 68, 11, 11],     // second floor
    S: [213, 88, 10, 7],                              // sauna
  };
  const atticWin = B => [138, B - 10, 8, 7];

  // one 3-row wall course from xa to xb, painted columns as Falu-red boards, the rest as logs
  function course(xa, xb, top, pf) {
    for (let x = xa; x <= xb;) {
      const p = pf(x); let e = x;
      while (e < xb && pf(e + 1) === p) e++;
      const w = e - x + 1;
      if (p) { R(x, top, w, 1, Q.redL); R(x, top + 1, w, 1, Q.red); R(x, top + 2, w, 1, Q.redD); }
      else {
        R(x, top, w, 1, C.logL); R(x, top + 1, w, 1, C.log); R(x, top + 2, w, 1, C.logD);
        for (let i = x; i <= e; i++) if (hash(i, top, 7) < 0.06) P(i, top + 1, C.logD);
      }
      x = e + 1;
    }
  }
  const SEG = [0, 10, 21, 31, 42, 52];
  // 6 courses x 5 segments, bottom course top row = bottomTop; built = number of segments
  function wallSegs(built, bottomTop, pf) {
    for (let i = 0; i < built; i++) {
      const c = Math.floor(i / 5), s = i % 5, top = bottomTop - 3 * c;
      course(X0 + SEG[s], X0 + SEG[s + 1] - 1, top, pf);
      if (s === 0) { if (pf(X0)) { R(X0, top, 1, 3, Q.trim); R(X0 + 1, top, 1, 3, Q.trimD); } else { R(X0 - 1, top, 1, 3, C.ring); P(X0 - 1, top + 1, C.ringD); } }
      if (s === 4) { if (pf(X1)) { R(X1 - 1, top, 1, 3, Q.trim); R(X1, top, 1, 3, Q.trimD); } else { R(X1 + 1, top, 1, 3, C.ring); P(X1 + 1, top + 1, C.ringD); } }
    }
  }
  // window: part 1 = frame, 2 = + glass, 3 = + mullions and curtains
  function windowAt([x, y, w, h], part, pf, curtains = true) {
    const p = pf(x), fr = p ? Q.trim : Q.frame, frD = p ? Q.trimD : Q.frameD;
    if (part >= 1) { R(x, y, w, h, fr); R(x + 1, y + h - 1, w - 1, 1, frD); R(x + w - 1, y + 1, 1, h - 1, frD); }
    if (part >= 2) {
      R(x + 1, y + 1, w - 2, h - 2, Q.glass);
      P(x + 2, y + 2, Q.glassL); P(x + 3, y + 2, Q.glassL); P(x + 2, y + 3, Q.glassL);
    }
    if (part >= 3) {
      const mx = x + Math.floor(w / 2), my = y + Math.floor(h / 2);
      R(mx, y + 1, 1, h - 2, fr); R(x + 1, my, w - 2, 1, fr);
      if (curtains) {
        R(x + 1, y + 1, 1, h - 3, Q.curtain); R(x + w - 2, y + 1, 1, h - 3, Q.curtain);
        P(x + 2, y + 1, Q.curtain); P(x + w - 3, y + 1, Q.curtain);
        P(x + 1, y + h - 3, Q.curtainD); P(x + w - 2, y + h - 3, Q.curtainD);
      }
    }
  }
  // the glass panes of a window (lit at night), skipping mullions and curtains
  function litPanes([x, y, w, h], col, curtains = true) {
    const mx = x + Math.floor(w / 2), my = y + Math.floor(h / 2);
    const xa = x + (curtains ? 2 : 1), xb = x + w - (curtains ? 3 : 2), ya = y + (curtains ? 2 : 1), yb = y + h - 2;
    for (const [a, b] of [[xa, mx - 1], [mx + 1, xb]]) for (const [c, d] of [[ya, my - 1], [my + 1, yb]]) {
      if (b >= a && d >= c) R(a, c, b - a + 1, d - c + 1, col);
    }
  }

  // ---------------------------------------------------------------- milestones, one drawer each
  function emptySite() {
    for (const x of [X0, X1]) { R(x, GY - 7, 1, 7, C.log); P(x, GY - 8, '#ff6f61'); P(x + 1, GY - 7, '#ff6f61'); }
    for (let x = X0 + 1; x < X1; x += 2) P(x, GY - 5, '#f2efe6');
    R(X0 + 20, GY - 9, 1, 9, C.logD); R(X0 + 15, GY - 13, 19, 7, Q.plank); R(X0 + 15, GY - 7, 19, 1, Q.plankD);
    PX.text('PLOT', X0 + 17, GY - 12, C.outline);
  }

  function foundation(f) {
    const k = cnt(f, 10);
    for (let i = 0; i < k; i++) {
      const xa = 115 + Math.round(i * 5.4), xb = 115 + Math.round((i + 1) * 5.4) - 1, w = xb - xa + 1;
      R(xa, GY - 3, w, 3, C.stone); R(xa, GY - 3, w, 1, C.stoneL); R(xb, GY - 3, 1, 3, C.stoneD); R(xa, GY - 1, w, 1, C.stoneD);
      if (hash(i, 1, 13) < 0.5) P(xa + 2, GY - 2, C.stoneL);
    }
  }

  function groundWalls(f, pf) { wallSegs(cnt(f, 30), GY - 6, pf); }

  function floor2(f, pf) {
    const k = cnt(f, 38);
    if (k >= 1) {                                    // corner posts carry the lifted roof
      R(X0, WT2, 2, 18, C.trunk); R(X0 + 1, WT2, 1, 18, C.trunkD);
      R(X1 - 1, WT2, 2, 18, C.trunk); R(X1, WT2, 1, 18, C.trunkD);
    }
    wallSegs(clamp(k - 1, 0, 30), WT2 + 15, pf);
    if (k >= 32) windowAt(WIN.W1, 1, pf);
    if (k >= 33) windowAt(WIN.W1, 3, pf);
    if (k >= 34) windowAt(WIN.W2, 1, pf);
    if (k >= 35) windowAt(WIN.W2, 3, pf);
    if (k >= 36) {                                   // balcony door frame
      const fr = pf(152) ? Q.trim : Q.frame;
      R(152, 67, 11, 16, fr); R(162, 68, 1, 15, pf(152) ? Q.trimD : Q.frameD);
    }
    if (k >= 37) {                                   // french door: glass top, panel bottom
      const pc = pf(152) ? Q.doorP : Q.door, pd = pf(152) ? Q.doorPD : Q.doorD;
      R(153, 68, 9, 7, Q.glass); P(154, 69, Q.glassL); P(155, 69, Q.glassL);
      R(153, 75, 9, 8, pc); R(153, 75, 9, 1, pd); R(157, 68, 1, 15, pd);
      P(156, 78, C.gold); P(158, 78, C.gold);
    }
    if (k >= 38) R(X0, WT1 - 1, X1 - X0 + 1, 1, pf(X0) ? Q.trim : C.logD);   // band between the floors
  }

  function gable(chunks, B, pf) {
    for (let c = 0; c < chunks; c++) for (let y = B - 1 - 3 * c; y > B - 4 - 3 * c; y--) {
      const r = (B - 1 - y) % 3;
      for (let x = X0; x <= X1; x++) {
        if (roofTop(x, B) + 2 > y) continue;
        let col;
        if (pf(x)) col = (x - X0) % 3 === 2 ? Q.redD : (x - X0) % 3 === 0 ? Q.redL : Q.red;
        else col = r === 0 ? C.logD : r === 1 ? C.log : C.logL;
        P(x, y, col);
      }
    }
  }
  function roofCol(x, B, pf) {
    const top = roofTop(x, B);
    for (let k = 0; k < 4; k++) {
      const y = top + k;
      P(x, y, k === 0 ? Q.roofL : k === 3 ? Q.roofD : ((x + ((y >> 1) & 1) * 2) % 4 === 0 ? Q.roofD : Q.roof));
    }
    if (pf(x)) P(x, top + 4, Q.trim);
  }
  function roof(f, B, pf) {
    const k = cnt(f, 19);
    gable(Math.min(5, k), B, pf);
    for (let j = 0; j < Math.min(12, k - 5); j++) {
      const idx = j >> 1, xa = j % 2 === 0 ? X0 - 4 + idx * 5 : X1 + 4 - idx * 5 - 4;
      for (let x = xa; x < xa + 5; x++) roofCol(x, B, pf);
    }
    if (k >= 18) R(CX - 1, B - 17, 4, 1, Q.roofD);
    if (k >= 19) windowAt(atticWin(B), 3, pf, false);
  }

  function chimney(f, B) {
    const k = cnt(f, 8), ct = B - 22;
    if (!k) return;
    const fullH = roofTop(160, B) + 1 - (ct + 2), shown = Math.ceil(Math.min(k, 6) / 6 * fullH);
    for (let x = 156; x <= 160; x++) {
      const bot = roofTop(x, B) + 1;
      for (let y = Math.max(ct + 2, bot - shown + 1); y <= bot; y++) {
        let col = y % 3 === 0 ? C.stoneD : ((x + (Math.floor(y / 3) % 2) * 2) % 4 === 0 ? C.stoneD : C.stone);
        if (x === 156) col = y % 3 === 0 ? C.stone : C.stoneL;
        if (x === 160) col = C.stoneD;
        P(x, y, col);
      }
    }
    if (k >= 7) { R(155, ct, 7, 2, C.stone); R(155, ct, 7, 1, C.stoneL); R(161, ct, 1, 2, C.stoneD); }
    if (k >= 8) { R(156, ct - 1, 5, 1, C.stoneD); P(158, ct - 1, '#3d3d46'); }
  }

  function doorWindows(f, pf) {
    const k = cnt(f, 12), p = pf(DX);
    const fr = p ? Q.trim : Q.frame, frD = p ? Q.trimD : Q.frameD, dc = p ? Q.doorP : Q.door, dd = p ? Q.doorPD : Q.doorD;
    if (k >= 1) { R(DX - 1, 85, 11, 16, fr); R(DX + 9, 86, 1, 15, frD); }
    if (k >= 2) { R(DX, 93, 9, 8, dc); for (let x = DX + 2; x < DX + 9; x += 3) R(x, 93, 1, 8, dd); }
    if (k >= 3) { R(DX, 86, 9, 7, dc); for (let x = DX + 2; x < DX + 9; x += 3) R(x, 86, 1, 7, dd); R(DX, 86, 9, 1, dd); }
    if (k >= 4) { R(DX + 3, 88, 3, 2, Q.glass); P(DX + 3, 88, Q.glassL); P(DX + 7, 94, C.gold); P(DX + 7, 95, '#c9a227'); }
    if (k >= 5) windowAt(WIN.A, 1, pf);
    if (k >= 6) windowAt(WIN.A, 2, pf);
    if (k >= 7) windowAt(WIN.A, 3, pf);
    if (k >= 8) windowAt(WIN.B, 1, pf);
    if (k >= 9) windowAt(WIN.B, 2, pf);
    if (k >= 10) windowAt(WIN.B, 3, pf);
    if (k >= 11) { R(139, 96, 14, 1, fr); P(139, 96, frD); }
    if (k >= 12) { R(153, 96, 14, 1, fr); P(153, 96, frD); }
  }

  function flowerAt(x, base, i) {               // a flower growing from row base upwards
    const h = 3 + Math.floor(hash(x, 1, 61) * 3), col = FLOWER[(i + Math.floor(hash(x, 2, 61) * 5)) % 5];
    R(x, base - h + 1, 1, h, Q.stem);
    P(x + (i % 2 ? 1 : -1), base - 1, Q.leafL);
    const cy = base - h;
    P(x - 1, cy, col); P(x + 1, cy, col); P(x, cy - 1, col); P(x, cy, col === '#ffe066' ? '#ff9f43' : '#ffe066');
  }
  function flowers(f) {
    const k = cnt(f, 27);
    let i = 0;
    const next = () => i++ < k;
    if (next()) { R(113, GY, 9, 2, Q.soil); for (let x = 113; x < 122; x += 2) P(x, GY, Q.soilL); }
    if (next()) { R(136, GY, 33, 2, Q.soil); for (let x = 136; x < 169; x += 2) P(x, GY, Q.soilL); }
    if (next()) { R(140, 97, 12, 2, C.log); R(140, 98, 12, 1, C.logD); }
    if (next()) { R(154, 97, 12, 2, C.log); R(154, 98, 12, 1, C.logD); }
    const box = (x, j) => { const col = FLOWER[(j * 2 + 1) % 5]; P(x, 96, Q.stem); P(x, 95, col); P(x - 1, 95, Q.leafL); P(x, 94, col); P(x + 1, 95, col); };
    const plan = [];
    [114, 117, 120].forEach((x, j) => plan.push(() => flowerAt(x, GY - 1, j)));
    [141, 144, 147, 150].forEach((x, j) => plan.push(() => box(x, j)));
    [137, 140, 143, 146, 149, 152, 155, 158, 161, 164, 167].forEach((x, j) => plan.push(() => flowerAt(x, GY - 1, j + 3)));
    [155, 158, 161, 164].forEach((x, j) => plan.push(() => box(x, j + 2)));
    plan.push(() => {                            // sunflower next to the house
      const x = 172; R(x, 93, 1, 11, Q.stem); P(x - 1, 99, Q.leafL); P(x - 2, 98, Q.leaf); P(x + 1, 96, Q.leafL); P(x + 2, 95, Q.leaf);
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -1], [2, -1], [-2, 1], [2, 1]]) P(x + dx, 91 + dy, '#ffd23f');
      R(x - 1, 90, 3, 3, '#7a4e2c'); P(x - 1, 90, '#9b6a3e');
    });
    for (const fn of plan) if (next()) fn();
  }

  function porch(f, pf) {
    const k = cnt(f, 15);
    const wood = x => pf(x) ? Q.trim : Q.plank, woodD = x => pf(x) ? Q.trimD : Q.plankD;
    for (let c = 0; c < Math.min(4, k); c++) {
      const xa = 116 + Math.round(c * 25 / 4), xb = 116 + Math.round((c + 1) * 25 / 4) - 1;
      R(xa, GY - 3, xb - xa + 1, 3, Q.plank); R(xa, GY - 3, xb - xa + 1, 1, Q.plankL); R(xa, GY - 1, xb - xa + 1, 1, Q.plankD);
      for (let x = xa; x <= xb; x++) if ((x - 116) % 4 === 3) R(x, GY - 3, 1, 3, Q.plankD);
    }
    if (k >= 5) { R(124, GY, 9, 1, Q.plankL); R(124, GY + 1, 9, 1, Q.plankD); }
    if (k >= 6) { R(123, GY + 1, 11, 1, Q.plank); R(123, GY + 2, 11, 1, Q.plankD); }
    if (k >= 7) { R(116, 86, 2, 15, wood(116)); R(117, 86, 1, 15, woodD(116)); }
    if (k >= 8) { R(138, 86, 2, 15, wood(138)); R(139, 86, 1, 15, woodD(138)); }
    for (let c = 0; c < clamp(k - 8, 0, 3); c++) {        // little porch roof
      const xa = 115 + c * 9;
      R(xa, 83, 9, 1, Q.roofL); R(xa, 84, 9, 1, Q.roof); R(xa, 85, 9, 1, Q.roofD);
      for (let x = xa; x < xa + 9; x += 4) P(x + (c % 2) * 2, 84, Q.roofD);
    }
    if (k >= 12) { R(118, 97, 5, 1, wood(118)); for (let x = 118; x < 123; x += 2) R(x, 98, 1, 3, wood(118)); }
    if (k >= 13) { R(134, 97, 4, 1, wood(134)); for (let x = 135; x < 138; x += 2) R(x, 98, 1, 3, wood(134)); }
    if (k >= 14) { P(136, 87, Q.metalD); R(135, 88, 3, 4, '#3d3d46'); R(136, 89, 1, 2, '#e8d9a0'); P(136, 92, '#3d3d46'); }
    if (k >= 15) { R(125, GY - 3, 7, 1, '#b84a3a'); R(125, GY - 2, 7, 1, '#8e3529'); }
  }

  function balcony(f, pf) {
    const k = cnt(f, 18), w = pf(150) ? Q.trim : Q.plank, wd = pf(150) ? Q.trimD : Q.plankD;
    for (let c = 0; c < Math.min(3, k); c++) { const xa = 150 + c * 7, ww = c === 2 ? 8 : 7; R(xa, 83, ww, 1, w); R(xa, 84, ww, 1, wd); }
    if (k >= 4) R(151, 85, 20, 1, '#4a2f22');
    if (k >= 5) PX.line(P, 151, 86, 153, 88, w);
    if (k >= 6) PX.line(P, 170, 86, 168, 88, w);
    const posts = [150, 160, 170];
    for (let i = 0; i < clamp(k - 6, 0, 3); i++) R(posts[i], 75, 1, 8, w);
    if (k >= 10) R(150, 75, 11, 1, w);
    if (k >= 11) R(160, 75, 11, 1, w);
    for (let c = 0; c < clamp(k - 11, 0, 4); c++) for (let x = 152 + c * 5; x < 152 + c * 5 + 5 && x < 170; x += 2) if (x !== 160) R(x, 76, 1, 7, w);
    if (k >= 16) { R(152, 72, 3, 3, '#b5653e'); P(152, 71, '#ff6f91'); P(154, 71, '#ff6f91'); P(153, 70, '#ffe066'); P(153, 71, Q.leafL); }
    if (k >= 17) { R(166, 72, 3, 3, '#b5653e'); P(166, 71, '#b28dff'); P(168, 71, '#b28dff'); P(167, 70, '#ffffff'); P(167, 71, Q.leafL); }
    if (k >= 18) for (let x = 151; x < 170; x += 3) { P(x, 76, Q.leaf); if (x % 2) P(x + 1, 77, '#ff8fb1'); }
  }

  const VINES = [[117, 100, 66], [152, 100, 86], [166, 100, 66], [148, 82, 67]];
  function ivy(f) {
    const q = cnt(f, 24) / 24;
    VINES.forEach(([vx, y0, y1], i) => {
      const len = Math.round((y0 - y1) * q);
      for (let y = y0; y > y0 - len; y--) {
        const s = Math.sin(y * 0.55 + i * 2), x = vx + (s > 0.45 ? 1 : s < -0.45 ? -1 : 0);
        P(x, y, Q.stem);
        if ((y + i) % 2 === 0) {
          const side = ((y >> 1) + i) % 2 ? 1 : -1;
          P(x + side, y, hash(y, i, 5) < 0.5 ? Q.leaf : Q.leafL);
          if (hash(y, i, 6) < 0.35) P(x + 2 * side, y, Q.leafD);
          if (q > 0.55 && hash(y, i, 9) < (q - 0.55) * 0.9) P(x - side, y, i % 2 ? '#c792ff' : '#ffffff');
        }
      }
    });
  }

  function veggies(f) {
    const G = L.GARDEN, k = cnt(f, 25);
    const beds = [G.y, G.y + 3, G.y + 6];
    let i = 0;
    const next = () => i++ < k;
    for (const by of beds) if (next()) { R(G.x + 4, by, 44, 2, Q.soil); for (let x = G.x + 5; x < G.x + 48; x += 3) P(x, by, Q.soilL); }
    const picket = x => { R(x, G.y + 8, 1, 3, Q.fence); P(x, G.y + 7, Q.fence); };
    if (next()) { R(G.x, G.y - 1, 1, 12, Q.fenceD); P(G.x, G.y - 2, Q.fence); }
    if (next()) { R(G.x + G.w - 1, G.y - 1, 1, 12, Q.fenceD); P(G.x + G.w - 1, G.y - 2, Q.fence); }
    if (next()) { R(G.x, G.y + 9, 26, 1, Q.fenceD); for (let x = G.x + 1; x < G.x + 26; x += 3) picket(x); }
    if (next()) { R(G.x + 26, G.y + 9, G.w - 26, 1, Q.fenceD); for (let x = G.x + 27; x < G.x + G.w - 1; x += 3) picket(x); }
    const xs = [57, 64, 71, 78, 85, 92];
    for (const x of xs) if (next()) {                    // tomatoes on stakes
      const y = beds[0];
      R(x, y - 4, 1, 5, '#b58a5a');
      P(x - 1, y - 2, Q.leaf); P(x + 1, y - 3, Q.leafL); P(x - 1, y - 1, Q.leafL); P(x + 1, y - 1, Q.leaf); P(x, y - 4, Q.leafL);
      P(x - 1, y - 3, '#e0413a'); P(x + 1, y - 2, '#e0413a');
    }
    for (const x of xs) if (next()) {                    // cabbages
      const y = beds[1];
      R(x - 1, y - 1, 3, 2, Q.leafL); P(x, y - 1, '#a6e08a'); P(x - 2, y, Q.leafD); P(x + 2, y, Q.leafD); P(x, y, Q.leaf);
    }
    for (const x of xs) if (next()) {                    // carrots
      const y = beds[2];
      P(x - 1, y - 2, Q.leafL); P(x, y - 3, Q.leaf); P(x + 1, y - 2, Q.leafL); P(x, y - 1, Q.leaf); P(x, y, '#f08a2a');
    }
  }

  // dog house between the house and the sauna: body x 176..189, roof eaves 174..191, apex row GY-16
  const DH = { x0: 176, x1: 189, ax: 182, top: GY - 16 };
  const dhRoofTop = x => DH.top + Math.round((x <= DH.ax ? DH.ax - x : x - DH.ax - 1) * 7 / 8);   // x 174..191
  function doghouse(f, painted) {
    const k = cnt(f, 8), { x0, x1 } = DH;
    const wood = painted ? Q.red : Q.plank, woodD = painted ? Q.redD : Q.plankD, woodL = painted ? Q.redL : Q.plankL;
    const trim = painted ? Q.trim : Q.frame, trimD = painted ? Q.trimD : Q.frameD;
    const inArch = (x, y) => x >= 180 && x <= 185 && y >= GY - 8 && y <= GY - 3 && !(y === GY - 8 && (x === 180 || x === 185));
    if (k >= 1) {                                            // floor platform
      R(x0 - 1, GY - 2, x1 - x0 + 3, 1, Q.plankL); R(x0 - 1, GY - 1, x1 - x0 + 3, 1, Q.plankD);
      for (let x = x0 + 2; x < x1; x += 4) P(x, GY - 2, Q.plank);
    }
    if (k >= 2) {                                            // back wall: the dark inside, seen through the door
      R(x0 + 1, GY - 10, x1 - x0 - 1, 8, '#3a2518');
      for (let x = x0 + 2; x < x1; x += 3) R(x, GY - 10, 1, 8, '#2a1a10');
      R(x0 + 1, GY - 3, x1 - x0 - 1, 1, '#4a3122');          // a little straw on the floor
      for (let x = x0 + 2; x < x1; x += 2) if (hash(x, 3, 88) < 0.5) P(x, GY - 3, '#c9a24a');
    }
    const panel = (xa, xb) => {
      for (let x = xa; x <= xb; x++) for (let y = GY - 10; y <= GY - 3; y++) {
        if (inArch(x, y)) continue;
        P(x, y, (x - x0) % 3 === 2 ? woodD : y === GY - 10 ? woodL : wood);
      }
    };
    if (k >= 3) { panel(x0, 182); R(x0, GY - 10, 1, 8, trim); }
    if (k >= 4) {
      panel(183, x1); R(x1, GY - 10, 1, 8, trimD);
      for (let y = GY - 7; y <= GY - 3; y++) { P(179, y, trim); P(186, y, trimD); }      // arch trim
      P(180, GY - 8, trim); P(185, GY - 8, trimD); R(181, GY - 9, 4, 1, trim);
    }
    if (k >= 5) for (let x = x0; x <= x1; x++) {             // gable under the roof
      for (let y = dhRoofTop(x) + 3; y <= GY - 11; y++) P(x, y, (x - x0) % 3 === 2 ? woodD : wood);
    }
    const roofCols = (xa, xb) => {
      for (let x = xa; x <= xb; x++) {
        const t = dhRoofTop(x);
        P(x, t, Q.roofL); P(x, t + 1, (x + (t & 1)) % 3 ? Q.roof : Q.roofD); P(x, t + 2, Q.roofD);
      }
    };
    if (k >= 6) roofCols(174, DH.ax);
    if (k >= 7) { roofCols(DH.ax + 1, 191); R(DH.ax, DH.top - 1, 2, 1, Q.roofD); }
    if (k >= 8) {
      // bone sign over the door
      R(181, GY - 12, 4, 1, '#f4efe2'); P(180, GY - 13, '#f4efe2'); P(180, GY - 11, '#f4efe2'); P(185, GY - 13, '#e2dccb'); P(185, GY - 11, '#e2dccb');
      // food and water bowls on the grass in front
      R(186, GY + 1, 4, 2, '#c8553d'); R(186, GY + 2, 4, 1, '#97382a'); R(187, GY + 1, 2, 1, '#7a4e2c');
      R(191, GY + 1, 4, 2, '#3b7dd8'); R(191, GY + 2, 4, 1, '#285aa3'); R(192, GY + 1, 2, 1, '#9fdcff');
    }
  }

  function sauna(f) {
    const k = cnt(f, 31);
    let i = 0;
    const next = () => i++ < k;
    const stones = (xa, w) => {
      R(xa, GY - 3, w, 3, C.stone); R(xa, GY - 3, w, 1, C.stoneL); R(xa, GY - 1, w, 1, C.stoneD);
      for (let x = xa + 4; x < xa + w; x += 5) R(x, GY - 3, 1, 3, C.stoneD);
    };
    if (next()) stones(SX0, 18);
    if (next()) stones(SX0 + 18, 17);
    const SS = [195, 206, 217, 228];
    for (let c = 0; c < 5; c++) for (let s = 0; s < 3; s++) if (next()) {
      const top = GY - 6 - 3 * c, w = SS[s + 1] - SS[s];
      R(SS[s], top, w, 1, Q.sauL); R(SS[s], top + 1, w, 1, Q.sau); R(SS[s], top + 2, w, 1, Q.sauD);
    }
    for (let c = 0; c < 2; c++) if (next()) {
      for (let y = c === 0 ? 85 : 80; y >= (c === 0 ? 81 : 76); y--) for (let x = 195; x <= 227; x++) {
        if (sRoof(x) + 2 > y) continue;
        P(x, y, x % 3 === 0 ? Q.sauD : Q.sau);
      }
    }
    const roofCols = (xa, xb) => {
      for (let x = xa; x <= xb; x++) {
        const t = sRoof(x);
        P(x, t, Q.turfL); P(x, t + 1, Q.turf); P(x, t + 2, Q.turfD); P(x, t + 3, Q.sauD);
      }
    };
    if (next()) roofCols(191, 200);
    if (next()) roofCols(222, 231);
    if (next()) roofCols(201, 211);
    if (next()) roofCols(212, 221);
    if (next()) for (let x = 191; x <= 231; x++) {
      const h = hash(x, 1, 77);
      if (h < 0.4) P(x, sRoof(x) - 1, Q.turfL);
      if (h < 0.06) P(x, sRoof(x) - 1, '#ffe066');
      else if (h > 0.94) P(x, sRoof(x) - 1, '#ffffff');
    }
    if (next()) { R(198, 88, 9, 13, Q.plank); R(206, 89, 1, 12, Q.plankD); }
    if (next()) { R(199, 89, 7, 12, Q.door); R(201, 89, 1, 12, Q.doorD); R(203, 89, 1, 12, Q.doorD); P(204, 95, C.gold); }
    if (next()) { R(213, 88, 10, 7, Q.plank); R(222, 89, 1, 6, Q.plankD); }
    if (next()) { R(214, 89, 8, 5, Q.glass); R(218, 89, 1, 5, Q.plank); P(215, 90, Q.glassL); }
    if (next()) { R(221, 75, 2, 8, Q.metal); R(221, 75, 1, 8, Q.metalL); }
    if (next()) { R(221, 69, 2, 6, Q.metal); R(221, 69, 1, 6, Q.metalL); R(220, 68, 4, 1, Q.metalD); }
    if (next()) {                                            // bucket and ladle
      R(208, GY - 4, 4, 4, Q.plank); R(208, GY - 3, 4, 1, Q.metalD); R(211, GY - 4, 1, 4, Q.plankD);
      PX.line(P, 210, GY - 5, 213, GY - 8, Q.plankD); P(213, GY - 9, Q.plankD);
    }
  }

  function trampoline(f) {
    const T = L.TRAMPOLINE, k = cnt(f, 11), cx = T.x + 16, cy = T.y - 9, rx = 16, ry = 4;
    const e = (x, r, rr) => rr * Math.sqrt(Math.max(0, 1 - ((x - cx) / r) ** 2));
    const has = j => j < k;
    [cx - 13, cx, cx + 13].forEach((x, j) => {
      if (!has(j)) return;
      R(x, cy + ry + 1, 1, T.y - cy - ry - 1, Q.metal); P(x - 1, T.y - 1, Q.metalD); P(x + 1, T.y - 1, Q.metalD);
    });
    if (has(3)) for (let x = cx - rx; x <= cx + rx; x++) P(x, Math.round(cy - e(x, rx, ry)), Q.metalD);
    if (has(7)) for (let x = cx - 12; x <= cx + 12; x++) {
      const d = e(x, 12, ry - 1.5), ya = Math.round(cy - d), yb = Math.round(cy + d);
      R(x, ya, 1, yb - ya + 1, Q.mat); if (x < cx - 3 && x > cx - 10) P(x, ya, Q.matL);
    }
    if (has(5)) for (let x = cx - 12; x <= cx + 12; x += 3) P(x, Math.round(cy - e(x, rx, ry)) + 2, Q.metalL);
    if (has(6)) for (let x = cx - 12; x <= cx + 12; x += 3) P(x, Math.round(cy + e(x, rx, ry)) - 2, Q.metalL);
    if (has(4)) for (let x = cx - rx; x <= cx + rx; x++) P(x, Math.round(cy + e(x, rx, ry)), Q.metal);
    if (has(8)) for (let x = cx - rx; x <= cx + rx; x++) { const y = Math.round(cy - e(x, rx, ry)); P(x, y, Q.padL); P(x, y + 1, Q.pad); }
    if (has(9)) for (let x = cx - rx; x <= cx + rx; x++) { const y = Math.round(cy + e(x, rx, ry)); P(x, y - 1, Q.pad); P(x, y, Q.padD); }
    if (has(10)) { R(T.x + 34, cy, 1, T.y - cy, Q.metalD); R(T.x + 36, cy, 1, T.y - cy, Q.metalD); for (let y = cy + 1; y < T.y; y += 2) P(T.x + 35, y, Q.metal); }
  }

  function pool(f) {
    const Pq = L.POOL, k = cnt(f, 26);
    const dig = Math.min(k, 8), tiles = clamp(k - 8, 0, 10), water = clamp(k - 18, 0, 6);
    const ix0 = Pq.x + 2, iy0 = Pq.y + 2, iw = Pq.w - 4, ih = Pq.h - 4, ix1 = ix0 + iw - 1, iy1 = iy0 + ih - 1;
    if (dig > 0) {
      const w = Math.round(dig / 8 * iw);
      R(ix0 - 1, iy0 - 1, w + 2, 1, C.dirtL); R(ix0 - 1, iy1 + 1, w + 2, 1, C.dirtL);
      for (let x = ix0; x < ix0 + w; x++) for (let y = iy0; y <= iy1; y++)
        P(x, y, y < iy0 + 3 ? Q.holeD : hash(x, y, 41) < 0.08 ? C.dirtD : Q.hole);
      if (w < iw) R(ix0 + w, iy0, 1, ih, Q.holeD);
    }
    if (dig > 0 && tiles < 10) {                             // dirt mound
      const h = Math.round(dig / 8 * 6), mx = Pq.x + Pq.w + 6;
      for (let r = 0; r < h; r++) { const half = Math.round((h - r) * 0.9); R(mx - half, iy1 - r, half * 2 + 1, 1, r === h - 1 ? C.dirtL : r % 2 ? C.dirt : C.dirtL); }
    }
    const tw = Math.round(Math.min(tiles, 6) / 6 * iw);
    for (let x = ix0; x < ix0 + tw; x++) for (let y = iy0; y <= iy1; y++) {
      const grid = (x - ix0) % 4 === 0 || (y - iy0) % 3 === 2;
      P(x, y, grid ? Q.tileD : y < iy0 + 3 ? Q.tileL : Q.tile);
    }
    if (water > 0) {
      const n = Math.round(water / 6 * ih);
      for (let y = iy1 - n + 1; y <= iy1; y++) for (let x = ix0; x <= ix1; x++) {
        const grid = (x - ix0) % 4 === 0 || (y - iy0) % 3 === 2;
        P(x, y, y === iy1 - n + 1 ? Q.waterL : grid ? Q.waterD : Q.water);
      }
    }
    const cope = (x, y, w, h) => { R(x, y, w, h, Q.cope); for (let i = x + 4; i < x + w; i += 5) if (h <= 2) P(i, y + h - 1, Q.copeD); };
    if (tiles >= 7) { cope(Pq.x, Pq.y, Pq.w, 2); R(ix0, Pq.y + 1, iw, 1, Q.copeD); }
    if (tiles >= 8) { R(Pq.x, Pq.y, 2, Pq.h, Q.cope); R(Pq.x + 1, Pq.y + 2, 1, Pq.h - 4, Q.copeD); }
    if (tiles >= 9) { R(Pq.x + Pq.w - 2, Pq.y, 2, Pq.h, Q.cope); R(Pq.x + Pq.w - 1, Pq.y, 1, Pq.h, Q.copeD); }
    if (tiles >= 10) { cope(Pq.x, Pq.y + Pq.h - 2, Pq.w, 2); R(Pq.x, Pq.y + Pq.h - 1, Pq.w, 1, Q.copeD); }
    if (k >= 25) {                                           // ladder
      const lx = ix1 - 5;
      R(lx, Pq.y - 2, 1, 8, Q.metalL); R(lx + 3, Pq.y - 2, 1, 8, Q.metalL);
      for (let y = Pq.y; y < Pq.y + 6; y += 2) R(lx + 1, y, 2, 1, Q.metal);
    }
  }

  const wire1 = x => { const u = (x - 172) / 21; return Math.round(68 + 20 * u + 4 * Math.sin(Math.PI * u)); };
  const wire2 = x => { const u = (x - 115) / 26; return Math.round(86 + 2 * Math.sin(Math.PI * u)); };
  const bulbs1 = () => { const a = []; for (let x = 174; x <= 191; x += 3) a.push([x, wire1(x) + 1]); return a; };
  const bulbs2 = () => { const a = []; for (let x = 117; x <= 139; x += 4) a.push([x, wire2(x) + 1]); return a; };
  function lights(f, B) {
    const k = cnt(f, 9);
    if (k >= 1) for (let x = 172; x < 193; x++) PX.line(P, x, wire1(x), x + 1, wire1(x + 1), Q.wire);
    const b1 = bulbs1();
    b1.forEach(([x, y], i) => { if (k >= 2 + Math.floor(i * 3 / b1.length)) P(x, y, BULBS[i % 5]); });
    if (k >= 5) for (let x = 115; x < 141; x++) P(x, wire2(x), Q.wire);
    if (k >= 6) bulbs2().forEach(([x, y], i) => P(x, y, BULBS[(i + 2) % 5]));
    const ridge = B - 16;
    if (k >= 7) R(CX, ridge - 12, 1, 11, Q.metalD);
    if (k >= 8) {                                    // pennant flies to the left, clear of the chimney
      R(CX - 15, ridge - 12, 15, 7, Q.navy); R(CX - 15, ridge - 6, 15, 1, Q.navyD); R(CX - 15, ridge - 12, 15, 1, '#3f55a0');
      P(CX - 16, ridge - 12, Q.navy); P(CX - 16, ridge - 11, Q.navy); P(CX - 16, ridge - 7, Q.navy); P(CX - 16, ridge - 6, Q.navyD);
      P(CX, ridge - 13, C.gold);
    }
    if (k >= 9) PX.text('MSC', CX - 13, ridge - 11, C.gold);
  }

  // ---------------------------------------------------------------- ladders and props for the active milestone
  function ladder(x, top) {
    const yTop = top - 6;
    R(x - 2, yTop, 1, GY - yTop, C.logD); R(x + 2, yTop, 1, GY - yTop, C.logD);
    for (let y = top; y < GY; y += 3) R(x - 1, y, 3, 1, C.log);
  }
  function props(i, paintX) {
    const m = MILESTONES[i];
    (m.ladders || []).forEach(x => {
      const spot = [m.work.guy, m.work.girl].find(s => Math.abs(s.x - x) < 3);
      ladder(x, spot ? spot.y : GY - 16);
    });
    if (m.id === 'paint') {
      const bx = clamp(paintX - 2, 113, 166);
      R(bx, GY - 4, 4, 4, '#d0d4d8'); R(bx, GY - 4, 4, 1, Q.red); R(bx + 3, GY - 3, 1, 3, '#9aa0a6'); P(bx + 1, GY - 5, Q.metalD);
    } else if (m.tool === 'hammer' && ['sauna', 'trampoline', 'lights'].indexOf(m.id) < 0) {
      const ty = GY + 7;                                       // on the grass in front, clear of the dog house
      R(176, ty - 4, 7, 4, '#c8553d'); R(176, ty - 4, 7, 1, '#e57c5d'); R(182, ty - 3, 1, 3, '#97382a'); R(178, ty - 5, 3, 1, Q.metalD);
      R(184, ty - 2, 8, 2, C.log); R(184, ty - 2, 8, 1, C.logL);   // a couple of boards
    }
  }

  // ---------------------------------------------------------------- composition
  const ALL = () => true;
  function drawStatic(fs, active) {
    const F = id => fs[IX[id]];
    const paintX = F('paint') >= 1 ? 999 : 112 + cnt(F('paint'), 30) * 2;
    const pf = x => x < paintX;
    const B = roofBase(fs);
    const run = (id, fn) => {
      const i = IX[id];
      if (active === i) PX.alpha(0.2, () => fn(1));
      if (fs[i] > 0) fn(fs[i]);
    };
    run('sauna', sauna);
    if (F('foundation') <= 0) emptySite();
    run('foundation', foundation);
    run('walls', f => groundWalls(f, pf));
    run('floor2', f => floor2(f, pf));
    run('roof', f => roof(f, B, pf));
    if (active === IX.paint) PX.alpha(0.2, () => {
      groundWalls(F('walls'), ALL); if (F('floor2') > 0) floor2(F('floor2'), ALL); gable(5, B, ALL);
    });
    run('door', f => doorWindows(f, pf));
    run('chimney', f => chimney(f, B));
    run('balcony', f => balcony(f, pf));
    run('porch', f => porch(f, pf));
    run('ivy', ivy);
    run('flowers', flowers);
    run('doghouse', f => doghouse(f, F('paint') >= 1));
    run('lights', f => lights(f, B));
    run('veggies', veggies);
    run('pool', pool);
    run('trampoline', trampoline);
    if (active != null && active >= 0 && active < N) props(active, paintX);
  }

  // things that move: chimney smoke, sauna steam, pool shimmer and a floating ring
  function drawDynamic(fs, t) {
    const B = roofBase(fs);
    const puff = (x0, y0, i, n, speed, rise, col) => {
      const age = (t * speed + i / n) % 1;
      const x = x0 + Math.round(Math.sin((t + i) * 1.3) * 1.5 + age * 7), y = y0 - Math.round(age * rise);
      const s = age < 0.35 ? 2 : 3;
      PX.alpha(0.75 * (1 - age), () => R(x, y, s, s, col));
    };
    if (fs[IX.chimney] >= 1) for (let i = 0; i < 4; i++) puff(157, B - 25, i, 4, 0.4, 24, '#e9eef2');
    if (fs[IX.sauna] >= 1) for (let i = 0; i < 3; i++) puff(220, 64, i, 3, 0.55, 16, '#ffffff');
    const k = cnt(fs[IX.pool], 26), water = clamp(k - 18, 0, 6);
    if (water > 0) {
      const Pq = L.POOL, ix0 = Pq.x + 2, iw = Pq.w - 4, iy1 = Pq.y + Pq.h - 3, n = Math.round(water / 6 * (Pq.h - 4)), top = iy1 - n + 1;
      for (let i = 0; i < 7; i++) {
        const x = ix0 + Math.floor((i * 9 + t * 5) % (iw - 2)), y = top + 1 + (i * 2) % Math.max(1, n - 1);
        if (y <= iy1) R(x, y, 2, 1, Q.waterL);
      }
      if (k >= 26) {                                       // floating ring
        const rx = ix0 + 30 + Math.round(Math.sin(t * 0.4) * 3), ry = top + 3 + (Math.sin(t * 2) > 0 ? 0 : 1);
        R(rx + 1, ry, 3, 1, '#ff5d5d'); R(rx, ry + 1, 1, 1, '#ffffff'); R(rx + 4, ry + 1, 1, 1, '#ff5d5d');
        R(rx + 1, ry + 2, 3, 1, '#ffffff'); P(rx + 1, ry, '#ffffff');
      }
    }
  }

  let cache = null, cacheKey = '';
  function draw(fs, t, night, opts) {
    fs = norm(fs);
    const active = opts && opts.active != null ? opts.active : null;
    const key = fs.map(f => Math.round(f * 1000)).join(',') + '|' + active;
    if (key !== cacheKey || !cache) {
      if (!cache) cache = PX.mk(PX.W, PX.H);
      const g = cache.getContext('2d');
      g.clearRect(0, 0, PX.W, PX.H);
      PX.with(g, () => drawStatic(fs, active));
      cacheKey = key;
    }
    PX.get().drawImage(cache, 0, 0);
    drawDynamic(fs, t || 0);
  }

  function drawLit(fs, t, night) {
    if (night < 0.3) return;
    fs = norm(fs);
    const B = roofBase(fs), F = id => fs[IX[id]];
    if (F('door') >= 1) { litPanes(WIN.A, Q.lamp); litPanes(WIN.B, Q.lamp); R(DX + 3, 88, 3, 2, Q.lamp); }
    if (F('roof') >= 1) litPanes(atticWin(B), Q.lamp, false);
    if (F('floor2') >= 1) { litPanes(WIN.W1, Q.lamp); litPanes(WIN.W2, Q.lamp); R(153, 68, 4, 7, Q.lamp); R(158, 68, 4, 7, Q.lamp); P(154, 69, Q.lampL); }
    if (F('porch') >= 1) { P(136, 89, Q.lampL); P(136, 90, '#ffcc4d'); }
    if (F('sauna') >= 1) { R(214, 89, 4, 5, '#ffb35c'); R(219, 89, 3, 5, '#ffb35c'); P(215, 90, '#ffe0a8'); }
    const k = cnt(F('lights'), 9), b1 = bulbs1();
    b1.forEach(([x, y], i) => {
      if (k >= 2 + Math.floor(i * 3 / b1.length)) P(x, y, (Math.floor(t * 2) + i) % 4 === 0 ? '#ffffff' : BULBS[i % 5]);
    });
    if (k >= 6) bulbs2().forEach(([x, y], i) => P(x, y, (Math.floor(t * 2) + i) % 4 === 1 ? '#ffffff' : BULBS[(i + 2) % 5]));
  }

  function glowSources(fs) {
    fs = norm(fs);
    const B = roofBase(fs), F = id => fs[IX[id]], out = [];
    const mid = ([x, y, w, h], r) => out.push({ x: x + w / 2, y: y + h / 2, r });
    if (F('door') >= 1) { mid(WIN.A, 10); mid(WIN.B, 10); }
    if (F('roof') >= 1) mid(atticWin(B), 6);
    if (F('floor2') >= 1) { mid(WIN.W1, 9); mid(WIN.W2, 9); out.push({ x: 157, y: 72, r: 9 }); }
    if (F('porch') >= 1) out.push({ x: 136, y: 90, r: 9 });
    if (F('sauna') >= 1) mid(WIN.S, 9);
    if (F('lights') >= 1) {
      bulbs1().forEach(([x, y], i) => { if (i % 2 === 0) out.push({ x, y, r: 5 }); });
      bulbs2().forEach(([x, y], i) => { if (i % 2 === 0) out.push({ x, y, r: 4 }); });
    }
    return out;
  }

  function spots(fs) {
    fs = norm(fs);
    const T = L.TRAMPOLINE;
    return {
      trampoline: fs[IX.trampoline] >= 1 ? { x: T.x + 16, y: T.y - 8 } : null,
      pool: fs[IX.pool] >= 1 ? { x: L.POOL.x + 26, y: L.POOL.y + 7 } : null,
      sauna: fs[IX.sauna] >= 1 ? { x: 202, y: GY } : null,
      doghouse: fs[IX.doghouse] >= 1 ? { x: DH.ax + 1, y: GY } : null,   // the dog lies in front of the entrance
    };
  }

  return { MILESTONES, draw, drawLit, lights: glowSources, spots };
})();

// ---------------------------------------------------------------- previews (dev only)
PREVIEWS.house = () => {
  const { W, H, GY, L, R } = PX;
  const M = House.MILESTONES, n = M.length;
  const bg = night => {
    R(0, 0, W, GY, night ? '#1c2652' : '#9fd6f5'); R(0, GY, W, H - GY, '#5aa64a'); R(0, GY, W, 1, '#86d066');
    R(0, L.PATH_Y - 1, L.DOOR_X + 2, 3, '#c49a64'); R(L.DOOR_X - 1, GY + 1, 11, L.PATH_Y - GY, '#c49a64');
    R(L.BENCH_X, GY - 6, 22, 6, '#888'); R(L.FIRE_X - 3, GY - 3, 7, 3, '#777'); R(L.PILE_X, GY - 10, 14, 10, '#999');
  };
  const people = i => {
    const w = M[i].work;
    R(w.guy.x - 4, w.guy.y - 24, 8, 24, 'rgba(214,196,150,0.85)');
    R(w.girl.x - 4, w.girl.y - 24, 8, 24, 'rgba(110,120,60,0.85)');
  };
  const fsFor = (upto, f) => M.map((_, j) => j < upto ? 1 : j === upto ? f : 0);
  const ix = id => M.findIndex(m => m.id === id), FL2 = ix('floor2'), DOG = ix('doghouse'), PAINT = ix('paint');
  const sheets = [];
  const frame = (name, fs, opts, extra) => sheets.push({ name, w: W, h: H, scale: 3, draw() { bg(false); House.draw(fs, 3, 0, opts || {}); if (extra) extra(); } });
  frame('00-empty', fsFor(0, 0), { active: null });
  for (let i = 0; i < n; i++) {
    const p = String(i + 1).padStart(2, '0');
    frame(`${p}-${M[i].id}-half`, fsFor(i, 0.5), { active: i }, () => people(i));
    frame(`${p}-${M[i].id}-done`, fsFor(i, 1), { active: null });
  }
  const all = M.map(() => 1);
  frame('all-day', all, { active: null });
  sheets.push({ name: 'all-night', w: W, h: H, scale: 3, draw(g) {
    bg(true); House.draw(all, 3, 1, {});
    g.fillStyle = 'rgba(20,26,64,0.5)'; g.fillRect(0, 0, W, H);
    for (const l of House.lights(all)) {
      const gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      gr.addColorStop(0, 'rgba(255,200,110,0.35)'); gr.addColorStop(1, 'rgba(255,200,110,0)');
      g.fillStyle = gr; g.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    House.drawLit(all, 3, 1);
  } });
  sheets.push({ name: 'closeup-floor2', w: 84, h: 72, scale: 6, draw(g) {
    g.translate(-100, -40); bg(false); House.draw(fsFor(FL2, 0.5), 3, 0, { active: FL2 }); people(FL2); g.setTransform(1, 0, 0, 1, 0, 0);
  } });
  sheets.push({ name: 'closeup-final', w: 84, h: 72, scale: 6, draw(g) {
    g.translate(-100, -36); bg(false); House.draw(all, 3, 0, {}); g.setTransform(1, 0, 0, 1, 0, 0);
  } });
  // nine consecutive-ish steps of the second floor, to check every step changes something
  sheets.push({ name: 'floor2-steps', w: 240, h: 180, scale: 2, draw(g) {
    R(0, 0, 240, 180, '#9fd6f5');
    for (let s = 0; s < 9; s++) {
      g.save(); g.beginPath(); g.rect((s % 3) * 80, Math.floor(s / 3) * 60, 80, 60); g.clip();
      g.translate((s % 3) * 80 - 100, Math.floor(s / 3) * 60 - 46);
      House.draw(fsFor(FL2, (s * 4 + 1) / 35), 3, 0, {});
      g.restore();
    }
  } });
  // dog house close-ups: steps 0.25 / 0.5 / 0.75 / 1, raw wood (top row) and after the paint milestone (bottom row)
  sheets.push({ name: 'closeup-doghouse', w: 160, h: 64, scale: 6, draw(g) {
    [0.25, 0.5, 0.75, 1].forEach((f, c) => [false, true].forEach((painted, r) => {
      const fs = fsFor(DOG, f); if (painted) fs[PAINT] = 1;
      g.save(); g.beginPath(); g.rect(c * 40, r * 32, 40, 32); g.clip();
      g.translate(c * 40 - 162, r * 32 - 80);
      bg(false); House.draw(fs, 3, 0, { active: f < 1 ? DOG : null });
      g.restore();
    }));
  } });
  // fully built dog house with the spot marked where the dog lies
  sheets.push({ name: 'closeup-doghouse-spot', w: 48, h: 34, scale: 6, draw(g) {
    g.translate(-160, -78); bg(false); House.draw(M.map(() => 1), 3, 0, {});
    const sp = House.spots(M.map(() => 1)).doghouse;
    R(sp.x - 8, sp.y - 6, 17, 6, 'rgba(20,20,20,0.55)'); R(sp.x, sp.y - 8, 1, 2, '#ff0000');
    g.setTransform(1, 0, 0, 1, 0, 0);
  } });
  return sheets;
};
