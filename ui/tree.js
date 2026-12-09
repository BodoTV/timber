'use strict';
// Timber's tree: seed -> sprout -> sapling -> young tree -> big apple tree.
// Rendered procedurally into an RGBA buffer (cached per growth step and sway frame), then
// blitted (or rotated, nearest-neighbour, when it is being chopped down) into the PX context.
//
//   Tree.draw(x, baseY, p, t, { grown, angle, shake })   trunk centred on column x, roots on row baseY-1
//   Tree.stump(x, baseY)                                  what is left after chopping
//   Tree.topY(p, baseY)                                   highest canopy row at growth p
//   Tree.CHOP_Y                                           axe height above the ground

const Tree = (() => {
  const { clamp, lerp, hash, hex } = PX;
  const BW = 104, BH = 100, OX = 52, OY = 99;   // buffer; local (0,0) = trunk centre on the root row
  const CHOP_Y = 7;

  const COL = {
    g0: '#143820', g1: '#20522c', g2: '#2c7337', g3: '#429a42', g4: '#6bbd52', g5: '#a3db74',
    b0: '#2a180d', b1: '#462a17', b2: '#664024', b3: '#865631', b4: '#a6713e',
    stem: '#62b04b', stemD: '#3f8a3a',
    dirt: '#8a5f3c', dirtD: '#6b4a2e', dirtL: '#a8784d', seed: '#dcb56c', seedD: '#a97f45',
    apple: '#d8352f', appleD: '#9c1f22', appleL: '#ff8f7d', stalk: '#5a3a22',
    blossom: '#fff3f7', blossomP: '#ffb0c8',
    robin: '#7b5a3c', robinD: '#5a3e28', breast: '#e8823a', beak: '#f2b236',
  };
  const RGB = {};
  for (const k in COL) RGB[k] = hex(COL[k]);
  const GREENS = [RGB.g0, RGB.g1, RGB.g2, RGB.g3, RGB.g4, RGB.g5];
  const BAYER = [[0, 0.5], [0.75, 0.25]];

  // ------------------------------------------------------------------ geometry
  // full-size skeleton (scaled by s while growing). Branches: x0,y0,x1,y1,w0,w1,appear-at-q
  const BR = [
    [0, -30, -2, -66, 3, 1.5, 0],
    [0, -27, -17, -47, 2.6, 1, 0],
    [0, -30, 16, -49, 2.6, 1, 0],
    [-9, -37, -25, -42, 1.6, 1, 0.3],
    [8, -39, 24, -43, 1.6, 1, 0.3],
    [-1, -50, -12, -63, 1.4, 1, 0.15],
    [-1, -53, 11, -65, 1.4, 1, 0.15],
    [-2, -62, -6, -78, 1.2, 1, 0.5],
    [-2, -62, 5, -77, 1.2, 1, 0.55],
  ];
  // leaf clumps: cx, cy, r, back(1 = behind, darker), appear-at-q, sway amplitude
  const CL = [
    [-23, -43, 9, 1, 0.35, 0], [23, -44, 9, 1, 0.35, 0], [-12, -66, 11, 1, 0.2, 0.6], [12, -67, 11, 1, 0.2, 0.6],
    [0, -52, 14, 0, 0, 0], [-18, -52, 12, 0, 0.05, 0], [17, -54, 12, 0, 0.05, 0], [-3, -73, 13, 0, 0, 0.8],
    [-7, -80, 8, 0, 0.55, 0.9], [6, -79, 8, 0, 0.55, 0.9], [-9, -42, 9, 0, 0.25, 0], [9, -43, 9, 0, 0.25, 0],
  ];

  function layout(p) {
    if (p < 0.03) return { stage: 'seed', u: p / 0.03, q: 0 };
    if (p < 0.10) return { stage: 'sprout', u: (p - 0.03) / 0.07, q: 0 };
    if (p < 0.25) {
      const u = (p - 0.10) / 0.15, H = 7 + Math.round(u * 17);
      const spots = [[0.5, -1, 0], [0.58, 1, 0.08], [0.74, -1, 0.35], [0.86, 1, 0.55]];
      const clumps = [], branches = [];
      spots.forEach(([f, side, th], k) => {
        if (u < th) return;
        const g = clamp((u - th) / 0.35), r = 1.4 + 1.6 * g, cy = -Math.round(H * f) - 1, cx = side * (r + 1.2);
        clumps.push({ cx, cy, r, back: 0, k, sway: 0 });
        branches.push({ x0: 0, y0: cy + 1, x1: cx * 0.8, y1: cy, w0: 1, w1: 1 });
      });
      clumps.push({ cx: 0, cy: -H - 1, r: 2 + 2.2 * u, back: 0, k: 9, sway: 0.7 });
      return { stage: 'sapling', u, q: 0, trunk: { h: H, wb: 1, wt: 1, wood: u }, branches, clumps };
    }
    const q = (p - 0.25) / 0.75, s = 0.36 + 0.64 * q, sr = 0.45 + 0.55 * q;
    const branches = BR.filter(b => q >= b[6]).map(b => {
      const g = b[6] === 0 ? 1 : clamp((q - b[6]) / 0.25);
      return { x0: b[0] * s, y0: b[1] * s, x1: lerp(b[0], b[2], g) * s, y1: lerp(b[1], b[3], g) * s,
               w0: Math.max(1, b[4] * (0.45 + 0.55 * q)), w1: Math.max(1, b[5] * (0.5 + 0.5 * q)) };
    });
    const clumps = [];
    CL.forEach((c, k) => {
      if (q < c[4]) return;
      clumps.push({ cx: c[0] * s, cy: c[1] * s, r: Math.max(1.6, c[2] * sr * (0.6 + 0.4 * clamp((q - c[4]) / 0.3))),
                    back: c[3], k, sway: q > 0.2 ? c[5] : 0 });
    });
    clumps.sort((a, b) => (b.back - a.back) || (a.k - b.k));   // back clumps first
    return { stage: 'tree', q, trunk: { h: Math.round(34 * s), wb: 2 + Math.round(5 * q), wt: 1 + Math.round(3 * q) }, branches, clumps };
  }

  function swayOffsets(lay, t) {
    if (!lay.clumps || t === null) return [];
    return lay.clumps.map(c => c.sway ? Math.round(Math.sin(t * 1.3 + c.k * 1.9) * c.sway) : 0);
  }

  // ------------------------------------------------------------------ pixel buffer
  let data = null, owner = null;
  function put(x, y, rgb) {
    const X = OX + Math.round(x), Y = OY + Math.round(y);
    if (X < 0 || Y < 0 || X >= BW || Y >= BH) return;
    const o = (Y * BW + X) * 4;
    data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 255;
  }
  const own = (x, y) => {
    const X = OX + x, Y = OY + y;
    return X < 0 || Y < 0 || X >= BW || Y >= BH ? -1 : owner[Y * BW + X];
  };

  function angN(k, a) {
    const pos = (a + Math.PI) / (2 * Math.PI) * 9, i = Math.floor(pos), f = pos - i, sm = f * f * (3 - 2 * f);
    return lerp(hash(k, i % 9, 77) * 2 - 1, hash(k, (i + 1) % 9, 77) * 2 - 1, sm);
  }
  function inClump(c, x, y) {
    const dx = x - c.cx, dy = y - c.cy, d = Math.sqrt(dx * dx + dy * dy);
    const re = c.r * (1 + 0.14 * angN(c.k, Math.atan2(dy, dx)));
    if (d <= re - 0.6) return true;
    if (d <= re + 0.9) return hash(x, y, 50 + c.k) < 0.42;
    return false;
  }

  function mound() {
    for (let x = -4; x <= 4; x++) put(x, 0, RGB.dirtD);
    for (let x = -3; x <= 3; x++) put(x, -1, RGB.dirt);
    for (let x = -2; x <= 2; x++) put(x, -2, RGB.dirtL);
    put(-2, -1, RGB.dirtL); put(2, 0, RGB.dirt);
  }

  function drawSeedling(lay) {
    mound();
    if (lay.stage === 'seed') {
      put(0, -3, RGB.seed); put(1, -3, RGB.seedD);
      if (lay.u > 0.6) put(0, -4, RGB.stem);
      return;
    }
    const u = lay.u, h = 1 + Math.round(u * 6), top = -2 - h;
    if (u < 0.35) put(1, -3, RGB.seedD);                                   // seed husk
    for (let y = -3; y >= top; y--) put(0, y, (y & 1) ? RGB.stem : RGB.stemD);
    const leaf = (y, big) => {
      put(-1, y, RGB.g4); put(1, y, RGB.g4);
      if (big) { put(-2, y, RGB.g3); put(2, y, RGB.g3); put(-3, y - 1, RGB.g4); put(3, y - 1, RGB.g4); put(-2, y - 1, RGB.g5); put(2, y - 1, RGB.g5); }
    };
    if (u < 0.55) leaf(top, u > 0.25);
    else { leaf(top + 2, true); put(-1, top, RGB.g5); put(1, top, RGB.g4); put(0, top - 1, RGB.g4); }
  }

  function drawTrunk(lay) {
    const { h, wb, wt } = lay.trunk, q = lay.q;
    if (lay.stage === 'sapling') {
      for (let x = -3; x <= 3; x++) put(x, 0, RGB.dirtD);
      put(-2, -1, RGB.dirt); put(2, -1, RGB.dirt);
      for (let j = 0; j < h; j++) {
        const woody = j < h * 0.5 * lay.trunk.wood + 1;
        put(0, -j, woody ? ((j % 3) ? RGB.b3 : RGB.b2) : ((j & 1) ? RGB.stem : RGB.stemD));
      }
      return;
    }
    for (let j = 0; j < h + 2; j++) {
      const w = Math.max(1, Math.round(lerp(wb, wt, j / Math.max(1, h))));
      const flare = wb >= 4 && j < 3 ? 3 - j : wb >= 3 && j < 1 ? 1 : 0;
      const x0 = -Math.floor(w / 2) - flare, W = w + 2 * flare;
      for (let c = 0; c < W; c++) {
        let col;
        if (W === 1) col = RGB.b3;
        else if (c === 0) col = RGB.b4;
        else if (c === W - 1) col = RGB.b1;
        else if (c === W - 2 && W > 3) col = RGB.b2;
        else {
          const hsh = hash(c - flare, Math.floor((j + c * 2) / 3), 11);
          col = hsh < 0.22 ? RGB.b2 : hsh > 0.93 ? RGB.b4 : RGB.b3;
        }
        put(x0 + c, -j, col);
      }
    }
    if (wb >= 4) {                                                        // roots
      const L = -Math.floor(wb / 2) - 3, Rr = L + wb + 5;
      put(L - 1, 0, RGB.b2); put(L - 2, 0, RGB.b1); put(Rr + 1, 0, RGB.b1); put(Rr + 2, 0, RGB.b0);
      put(L - 1, -1, RGB.b3); put(Rr + 1, -1, RGB.b1);
    }
    if (q > 0.45 && wb >= 5) {                                            // knot hole + a small knot
      const ky = -Math.round(h * 0.42);
      put(-1, ky, RGB.b0); put(-1, ky - 1, RGB.b0); put(0, ky, RGB.b1); put(-2, ky - 1, RGB.b1); put(-1, ky + 1, RGB.b4);
      const k2 = -Math.round(h * 0.75);
      put(1, k2, RGB.b1); put(0, k2, RGB.b4);
    }
  }

  function drawBranches(lay) {
    for (const b of lay.branches) {
      const dx = b.x1 - b.x0, dy = b.y1 - b.y0, n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
      const horiz = Math.abs(dx) > Math.abs(dy);
      for (let i = 0; i <= n; i++) {
        const tt = i / n, x = Math.round(b.x0 + dx * tt), y = Math.round(b.y0 + dy * tt);
        const w = Math.max(1, Math.round(lerp(b.w0, b.w1, tt)));
        for (let a = 0; a < w; a++) {
          const col = w === 1 ? RGB.b2 : a === 0 ? RGB.b4 : a === w - 1 ? RGB.b1 : RGB.b3;
          if (horiz) put(x, y - Math.floor(w / 2) + a, col); else put(x - Math.floor(w / 2) + a, y, col);
        }
      }
    }
  }

  function drawCanopy(lay, offs, grown, meta) {
    const cl = lay.clumps.map((c, i) => Object.assign({}, c, { cx: c.cx + (offs[i] || 0) }));
    if (!cl.length) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const c of cl) {
      x0 = Math.min(x0, Math.floor(c.cx - c.r * 1.2 - 2)); x1 = Math.max(x1, Math.ceil(c.cx + c.r * 1.2 + 2));
      y0 = Math.min(y0, Math.floor(c.cy - c.r * 1.2 - 2)); y1 = Math.max(y1, Math.ceil(c.cy + c.r * 1.2 + 2));
    }
    x0 = Math.max(x0, -OX); x1 = Math.min(x1, BW - OX - 1); y0 = Math.max(y0, -OY); y1 = Math.min(y1, 0);
    // owner pass: last (front-most) clump that covers the pixel
    let top = 1e9, bot = -1e9;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let o = -1;
      for (let i = 0; i < cl.length; i++) if (inClump(cl[i], x, y)) o = i;
      owner[(OY + y) * BW + OX + x] = o;
      if (o >= 0) { top = Math.min(top, y); bot = Math.max(bot, y); }
    }
    const span = Math.max(1, bot - top + 1), big = lay.q > 0.15;
    const tones = new Map();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const o = own(x, y); if (o < 0) continue;
      const c = cl[o];
      const up = own(x, y - 1), dn = own(x, y + 1), lf = own(x - 1, y), rt = own(x + 1, y);
      let tone;
      if (dn < 0 || rt < 0) tone = 0;
      else if (up < 0 || lf < 0) tone = 1;
      else {
        const n = ((x - c.cx) * 0.55 + (y - c.cy) * 0.8) / c.r + 0.35 * ((y - top) / span - 0.5) + (BAYER[y & 1][x & 1] - 0.4) * 0.2;
        tone = n < -0.62 ? 5 : n < -0.25 ? 4 : n < 0.15 ? 3 : n < 0.5 ? 2 : 1;
        if (c.back) tone -= 1;
        if (own(x - 1, y - 1) > o || up > o || lf > o) tone -= 2;            // shadow under a clump in front
        else if (own(x - 2, y - 2) > o || own(x - 1, y - 2) > o) tone -= 1;
        if ((dn >= 0 && dn < o) || (rt >= 0 && rt < o)) tone = Math.min(tone, 2);   // rim of this clump over one behind
        const hs = hash(x >> 1, y, 90 + (x & 1));
        if (tone >= 2 && tone <= 4) { if (hs < 0.08) tone++; else if (hs > 0.93) tone--; }
        tone = clamp(tone, 1, 5);
        // little sky gaps that show the branches behind
        if (big && c.r >= 6 && tone <= 3) {
          const cx = Math.floor((x + 3) / 6), cy = Math.floor(y / 5);
          if (hash(cx, cy, 33) < 0.16) {
            const hx = cx * 6 - 3 + 1 + Math.floor(hash(cx, cy, 34) * 3), hy = cy * 5 + 1 + Math.floor(hash(cx, cy, 35) * 2);
            const d = Math.hypot(x - c.cx, y - c.cy);
            if (d < c.r - 2.5 && ((x === hx && y === hy) || (x === hx + 1 && y === hy) || (x === hx && y === hy + 1))) continue;
          }
        }
      }
      put(x, y, GREENS[tone]);
      tones.set(x + ',' + y, tone);
      if (tone === 1 && up < 0) meta.rustle.push([x, y]);
    }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (own(x, y) >= 0) { meta.top[x] = y; break; }

    const interior = (x, y) => {
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) if (own(x + i, y + j) < 0) return false;
      return true;
    };
    if (grown) {                                                          // ripe apples
      const placed = [];
      for (let i = 0; i < 400 && placed.length < 11; i++) {
        const x = Math.round(x0 + hash(i, 1, 61) * (x1 - x0)), y = Math.round(top + 4 + hash(i, 2, 61) * (span - 6));
        if (!interior(x, y) || placed.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 8)) continue;
        placed.push([x, y]);
        put(x, y, RGB.appleL); put(x + 1, y, RGB.apple); put(x, y + 1, RGB.apple); put(x + 1, y + 1, RGB.appleD);
        put(x + 1, y - 1, RGB.stalk);
        if (hash(i, 3, 61) < 0.5) put(x + 2, y - 1, RGB.g4);
      }
    } else if (lay.q > 0.6) {                                             // blossoms before the fruit
      let n = 0;
      const want = 3 + Math.round(lay.q * 10);
      for (let i = 0; i < 300 && n < want; i++) {
        const x = Math.round(x0 + hash(i, 1, 62) * (x1 - x0)), y = Math.round(top + 2 + hash(i, 2, 62) * (span - 4));
        if (!interior(x, y) || (tones.get(x + ',' + y) || 0) < 3) continue;
        put(x, y, RGB.blossom); if (hash(i, 3, 62) < 0.5) put(x + 1, y, RGB.blossomP); else put(x, y + 1, RGB.blossomP);
        n++;
      }
    }
  }

  function render(lay, offs, grown) {
    const canvas = PX.mk(BW, BH), g = canvas.getContext('2d');
    const img = g.createImageData(BW, BH);
    data = img.data;
    owner = new Int16Array(BW * BH).fill(-1);
    const meta = { rustle: [], top: {} };
    if (lay.stage === 'seed' || lay.stage === 'sprout') drawSeedling(lay);
    else {
      drawBranches(lay);
      drawTrunk(lay);
      drawCanopy(lay, offs, grown, meta);
    }
    g.putImageData(img, 0, 0);
    data = null; owner = null;
    return { canvas, meta };
  }

  const cache = new Map();
  function get(p, lay, offs, grown) {
    const key = Math.round(p * 300) + '|' + (grown ? 1 : 0) + '|' + offs.join(',');
    let e = cache.get(key);
    if (e) { cache.delete(key); cache.set(key, e); return e; }
    e = render(lay, offs, grown);
    cache.set(key, e);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    return e;
  }

  // ------------------------------------------------------------------ per-frame life (not cached)
  function life(e, x, baseY, t, lay, grown) {
    const W2 = (lx, ly, c) => PX.R(x + lx, baseY - 1 + ly, 1, 1, c);
    const rs = e.meta.rustle;
    if (rs.length > 8) {                                                  // leaves rustling on the top edge
      const fr = Math.floor(t * 2.5);
      for (let i = 0; i < 5; i++) {
        const [lx, ly] = rs[Math.floor(hash(i, fr, 70) * rs.length)];
        W2(lx, ly - 1, hash(i, fr, 71) < 0.5 ? COL.g1 : COL.g2);
      }
    }
    if (lay.q > 0.4 && rs.length) {                                       // a falling leaf now and then
      const per = 8, idx = Math.floor(t / per), u = t / per - idx;
      if (hash(idx, 0, 72) < 0.7 && u < 0.92) {
        const [sx, sy] = rs[Math.floor(hash(idx, 1, 72) * rs.length)];
        const dir = hash(idx, 2, 72) < 0.5 ? -1 : 1;
        const lx = Math.round(sx + Math.sin(u * 7 + idx) * 3 + u * 10 * dir), ly = Math.round(sy + u * (-1 - sy));
        const flip = Math.floor(u * 14) & 1;
        W2(lx, ly, COL.g4); W2(lx + (flip ? 1 : 0), ly + (flip ? 0 : 1), COL.g3);
      }
    }
    if ((grown || lay.q > 0.75) && lay.stage === 'tree') {               // a robin visits
      const cyc = t % 46, visit = Math.floor(t / 46);
      if (cyc < 18 && hash(visit, 0, 73) < 0.8) {
        const hopN = Math.floor(cyc / 4), spot = (hopN + visit) % 3;
        const col = [-8, -2, 5][spot];
        const top = e.meta.top[col];
        if (top !== undefined) {
          const hop = cyc % 4 < 0.25 ? 1 : 0, d = spot === 2 ? -1 : 1;
          const B = (bx, by, c) => W2(col + bx * d, top - 1 + by - hop, c);
          B(-1, 0, COL.robin); B(0, 0, COL.breast); B(1, 0, COL.breast);
          B(0, -1, COL.robin); B(1, -1, COL.robin); B(2, -1, COL.beak); B(-2, -1, COL.robinD);
          if (Math.floor(t * 3) % 7 !== 0) B(1, -1, COL.robinD);           // eye (blinks)
        }
      }
    }
  }

  // ------------------------------------------------------------------ API
  function draw(x, baseY, p, t, opts) {
    opts = opts || {};
    p = clamp(p);
    const grown = !!opts.grown, angle = opts.angle || 0, shake = opts.shake || 0;
    const lay = layout(p);
    const offs = swayOffsets(lay, angle ? null : t);
    const e = get(p, lay, offs, grown);
    const g = PX.get();
    g.imageSmoothingEnabled = false;
    if (!angle) {
      g.drawImage(e.canvas, x - OX + shake, baseY - 1 - OY);
      life(e, x + shake, baseY, t, lay, grown);
      return;
    }
    g.save();
    g.translate(x + 0.5 + shake, baseY);
    g.rotate(angle);
    g.drawImage(e.canvas, -OX - 0.5, -OY - 1);
    g.restore();
  }

  function stump(x, baseY) {
    const R = PX.R, y = baseY;
    for (let j = 1; j <= 4; j++) {
      R(x - 3, y - j, 7, 1, COL.b3);
      R(x - 3, y - j, 1, 1, COL.b4); R(x + 3, y - j, 1, 1, COL.b1); R(x + 2, y - j, 1, 1, COL.b2);
      if (hash(j, 0, 80) < 0.5) R(x - 1, y - j, 1, 1, COL.b2);
    }
    R(x - 3, y - 5, 7, 1, '#e8bf86'); R(x - 2, y - 6, 5, 1, '#f0cf98');
    R(x - 1, y - 5, 1, 1, '#b5824e'); R(x + 1, y - 5, 1, 1, '#b5824e'); R(x, y - 6, 1, 1, '#b5824e'); R(x, y - 5, 1, 1, '#d6a66a');
    R(x - 3, y - 5, 1, 1, COL.b2); R(x + 3, y - 5, 1, 1, COL.b1);
    R(x - 5, y - 1, 2, 1, COL.b2); R(x - 4, y - 2, 1, 1, COL.b3);           // roots
    R(x + 4, y - 1, 2, 1, COL.b1); R(x + 4, y - 2, 1, 1, COL.b2);
    R(x - 6, y - 1, 1, 1, '#c98b52'); R(x + 7, y - 1, 1, 1, '#e8bf86');      // a couple of chips
  }

  function topY(p, baseY) {
    const lay = layout(clamp(p));
    if (lay.stage === 'seed') return baseY - 4;
    if (lay.stage === 'sprout') return baseY - 4 - (1 + Math.round(lay.u * 6)) - 1;
    let m = 0;
    for (const c of lay.clumps) m = Math.min(m, c.cy - c.r * 1.14 - 1);
    return Math.floor(baseY - 1 + m);
  }

  return { draw, stump, topY, CHOP_Y };
})();

// ------------------------------------------------------------------ previews (dev only)
PREVIEWS.tree = () => {
  const { R, GY } = PX;
  const ground = (w, y) => { R(0, y, w, 6, '#5aa64a'); R(0, y, w, 1, '#86d066'); };
  const sky = (w, h, gy) => { R(0, 0, w, h, '#a7dbf7'); ground(w, gy); R(0, gy + 6, w, h, '#5aa64a'); };
  const growth = [0, 0.02, 0.05, 0.08, 0.12, 0.18, 0.25, 0.35, 0.5, 0.65, 0.8, 0.9, 1];
  return [
    { name: 'growth', w: 504, h: 216, scale: 3, draw() {
      R(0, 0, 504, 216, '#a7dbf7'); ground(504, 100); ground(504, 206);
      growth.forEach((p, i) => {
        const row = i < 7 ? 0 : 1, col = i < 7 ? i : i - 7, base = row ? 206 : 100;
        Tree.draw(36 + col * 72, base, p, 3, { grown: p === 1 });
        PX.text(String(p), 30 + col * 72, base + 1, '#ffffff');
      });
    } },
    { name: 'grown', w: 84, h: 100, scale: 6, draw() { sky(84, 100, 96); Tree.draw(42, 96, 1, 5, { grown: true }); } },
    { name: 'grown-t20', w: 84, h: 100, scale: 6, draw() { sky(84, 100, 96); Tree.draw(42, 96, 1, 20, { grown: true }); } },
    { name: 'falling', w: 330, h: 200, scale: 3, draw() {
      R(0, 0, 330, 200, '#a7dbf7');
      [0, -0.4, -0.9, -1.4, -Math.PI / 2, 'stump'].forEach((a, i) => {
        const row = i < 3 ? 0 : 1, col = i % 3, base = row ? 196 : 96, x = 95 + col * 110;
        R(col * 110, base, 110, 4, '#5aa64a');
        if (a === 'stump') { Tree.stump(x, base); return; }
        if (a) Tree.stump(x, base);
        Tree.draw(x, base, 1, 0, { grown: true, angle: a });
      });
    } },
    { name: 'frame-grown', w: 240, h: 135, scale: 4, draw() {
      sky(240, 135, GY);
      R(116, GY - 50, 52, 50, '#a86b3c'); R(112, GY - 62, 60, 12, '#c8553d');
      R(56, GY - 6, 22, 6, '#865631');
      R(60, GY - 24, 7, 24, '#6b7a3a');
      Tree.draw(PX.L.TREE_X, GY, 1, 7, { grown: true });
    } },
    { name: 'frame-young', w: 240, h: 135, scale: 4, draw() {
      sky(240, 135, GY);
      R(116, GY - 50, 52, 50, '#a86b3c'); R(112, GY - 62, 60, 12, '#c8553d');
      R(60, GY - 24, 7, 24, '#6b7a3a');
      Tree.draw(PX.L.TREE_X, GY, 0.45, 7, {});
      Tree.draw(90, GY, 0.2, 7, {});
      R(PX.L.TREE_X - 3, Tree.topY(0.45, GY), 7, 1, '#ff00ff');
      R(87, Tree.topY(0.2, GY), 7, 1, '#ff00ff');
    } },
  ];
};
