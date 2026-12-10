'use strict';
// Timber scene: sky, land, props and the choreography of the two friends.
// The characters (people.js), the tree (tree.js) and the homestead (house.js) are separate
// modules; this file decides who stands where and what gets drawn when.
// render() is a pure function of (timer model, wall-clock time).

const Scene = (() => {
  const { W, H, GY, L, C, R, clamp, lerp, easeIn, easeIO, hash, hex, mixRGB, mk } = PX;
  const TREE_X = L.TREE_X, LOGS_X = L.LOGS_X, BENCH_X = L.BENCH_X, FIRE_X = L.FIRE_X, PILE_X = L.PILE_X;
  const MS = () => House.MILESTONES;
  const costsFor = goal => Progress.costs(MS().map(m => m.weight), goal || 220);
  const SIT = { guy: { x: BENCH_X + 4, y: GY, dir: 1 }, girl: { x: BENCH_X + 18, y: GY, dir: -1 } };

  // ------------------------------------------------------------------ sky
  const SKY = [
    [0, '#0b1030', '#1c2652'], [4.5, '#121a44', '#2c3366'], [6, '#3a4f9a', '#f2a06a'], [7.5, '#5aaee8', '#bde5ff'],
    [17, '#5aaee8', '#bde5ff'], [19, '#4b5aa6', '#f38b5a'], [20.5, '#1b2458', '#4a376e'], [22, '#0b1030', '#1c2652'],
    [24, '#0b1030', '#1c2652'],
  ].map(([h, a, b]) => [h, hex(a), hex(b)]);
  function skyColors(h) {
    for (let i = 0; i < SKY.length - 1; i++) {
      const [h0, a0, b0] = SKY[i], [h1, a1, b1] = SKY[i + 1];
      if (h >= h0 && h <= h1) { const u = (h - h0) / (h1 - h0); return [mixRGB(a0, a1, u), mixRGB(b0, b1, u)]; }
    }
    return [SKY[0][1], SKY[0][2]];
  }
  function nightness(h) {
    if (h < 5) return 1; if (h < 7.5) return 1 - (h - 5) / 2.5;
    if (h < 18) return 0; if (h < 21) return (h - 18) / 3; return 1;
  }
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  let skyCache = null, skyKey = '';
  function skyCanvas(hour, ov = 0, dk = 0) {          // ov: overcast (0..16), dk: rain darkness (0..8), both quantized
    const key = Math.round(hour * 12) + '|' + ov + '|' + dk;
    if (skyCache && skyKey === key) return skyCache;
    let [top, bot] = skyColors(hour);
    if (ov) {                                          // blend toward a grey deck: light/mid grey by day, dark slate at night
      const n = nightness(hour), u = ov / 16, r = dk / 8;
      const gt = mixRGB(mixRGB(hex('#aab2bc'), hex('#6c747f'), r), hex('#1b2029'), n);
      const gb = mixRGB(mixRGB(hex('#cbd0d6'), hex('#8e959e'), r), hex('#2c323e'), n);
      top = mixRGB(top, gt, u); bot = mixRGB(bot, gb, u * 0.92);
    }
    const c = skyCache || mk(W, GY), g = c.getContext('2d'), img = g.createImageData(W, GY), LV = 6;
    for (let y = 0; y < GY; y++) for (let x = 0; x < W; x++) {
      const lv = clamp(y / (GY * 0.95)) * LV, i = Math.floor(lv), f = lv - i;
      const lvl = f * 16 > BAYER[y & 3][x & 3] ? i + 1 : i;
      const col = mixRGB(top, bot, Math.min(LV, lvl) / LV), o = (y * W + x) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    skyCache = c; skyKey = key;
    return c;
  }
  let cloudShapes = null;
  function clouds() {
    if (cloudShapes) return cloudShapes;
    cloudShapes = [[26, 9, [[6, 5, 4], [12, 4, 5], [19, 5, 4]]], [34, 10, [[6, 6, 4], [13, 4, 5], [21, 4, 6], [28, 6, 4]]],
                   [18, 7, [[5, 4, 3], [11, 3, 4]]]].map(([w, h, blobs]) => {
      const c = mk(w, h), g = c.getContext('2d');
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!blobs.some(([bx, by, r]) => (x - bx) ** 2 + (y - by) ** 2 <= r * r) || y > h - 2) continue;
        g.fillStyle = y >= h - 3 ? '#d7e6f5' : y < 3 ? '#ffffff' : '#f3f8ff'; g.fillRect(x, y, 1, 1);
      }
      return c;
    });
    return cloudShapes;
  }
  function drawSky(g, hour, t, night, w) {
    g.drawImage(w ? skyCanvas(hour, w.ov, w.dk) : skyCanvas(hour), 0, 0);
    const cover = w ? Math.max(w.cloud, w.fog) : 0;
    if (night > 0.25 && cover < 0.87) {
      for (let i = 0; i < 55; i++) {
        if (w && hash(i, 5, 11) < cover * 1.15) continue;    // stars fade out with the cloud cover
        const x = Math.floor(hash(i, 1, 11) * W), y = Math.floor(hash(i, 2, 11) * 66);
        if (Math.sin(t * (1 + hash(i, 3, 11) * 2) + i) > -0.6) R(x, y, 1, 1, hash(i, 4, 11) < 0.2 ? '#ffe9a8' : '#dfe6ff');
      }
    }
    const sun = (hour - 6) / 14;
    if (sun > 0 && sun < 1) {
      const warm = Math.min(sun, 1 - sun) < 0.12, a = w ? 1 - clamp((cover - 0.45) / 0.4) : 1;
      if (a > 0) PX.alpha(a, () => PX.disc(12 + sun * 216, 72 - Math.sin(Math.PI * sun) * 58, 5, warm ? '#ffb35c' : '#ffe27a', warm ? '#ff9447' : '#ffd04d'));
    } else {
      const mh = ((hour + 24 - 20) % 24) / 10;
      if (mh > 0 && mh < 1) {
        const x = Math.round(12 + mh * 216), y = Math.round(66 - Math.sin(Math.PI * mh) * 52);
        PX.alpha(w ? 1 - 0.8 * clamp((cover - 0.35) / 0.6) : 1, () => {
          PX.disc(x, y, 4, '#f2f0dc', '#d9d6be'); R(x - 1, y - 1, 1, 1, '#d9d6be'); R(x + 1, y + 1, 2, 1, '#d9d6be');
        });
      }
    }
    if (w) return weatherClouds(g, Math.floor(t * 12) / 12, night, w);
    const cs = clouds();
    [[0, 0.9, 10], [1, 0.6, 24], [2, 1.2, 6], [0, 0.45, 36]].forEach(([s, sp, y], i) => {
      const c = cs[s], span = W + c.width + 10;
      const x = ((hash(i, 0, 21) * span + t * sp) % span) - c.width;
      g.globalAlpha = 1 - 0.65 * night; g.drawImage(c, Math.floor(x), y); g.globalAlpha = 1;
    });
  }

  // ------------------------------------------------------------------ weather
  // wx (optional): { cloud, rain, snow, fog, wind, snowCover: 0..1, storm: bool }. Without it the sky is the old fair-weather one.
  function weatherOf(wx) {
    if (!wx) return null;
    const n = k => clamp(+wx[k] || 0), w = { cloud: n('cloud'), rain: n('rain'), snow: n('snow'), fog: n('fog'), wind: n('wind'),
                                            snowCover: n('snowCover'), storm: !!wx.storm };
    const wet = clamp(w.rain * 1.4 + (w.storm ? 0.5 : 0));
    w.ov = Math.round(clamp(w.cloud * 0.85 + w.rain * 0.3 + w.fog * 0.4 + (w.storm ? 0.2 : 0)) * 16);
    w.dk = Math.round(wet * 8);
    w.tint = Math.round(clamp((w.cloud - 0.45) * 0.75 + wet * 0.8 + w.snow * 0.25) * 4);   // 0 white .. 4 storm grey
    w.gloom = clamp(Math.max(0, w.cloud - 0.4) * 0.3 + w.rain * 0.35 + (w.storm ? 0.15 : 0) + w.fog * 0.1, 0, 0.42);
    return w;
  }
  const CLOUD_SHAPES = [   // [w, h, blobs [x, y, r]]: the three fair-weather ones, then bigger ones for heavier cover
    [26, 9, [[6, 5, 4], [12, 4, 5], [19, 5, 4]]], [34, 10, [[6, 6, 4], [13, 4, 5], [21, 4, 6], [28, 6, 4]]], [18, 7, [[5, 4, 3], [11, 3, 4]]],
    [44, 12, [[6, 8, 4], [14, 6, 6], [24, 7, 7], [33, 7, 5], [39, 8, 4]]],
    [58, 14, [[7, 9, 5], [16, 8, 7], [28, 9, 9], [40, 8, 7], [50, 9, 5]]],
    [76, 17, [[8, 11, 6], [19, 9, 8], [32, 10, 10], [46, 9, 9], [58, 10, 8], [68, 11, 6]]],
  ];
  const CLOUD_TINTS = [['#ffffff', '#f3f8ff', '#d7e6f5'], ['#eef1f4', '#d9dee4', '#b9c1ca'], ['#c9ced5', '#b0b7bf', '#939ba5'],
                       ['#a3aab3', '#8b929b', '#737a84'], ['#868c96', '#6f757f', '#5a5f69']];
  const cloudSprites = new Map();
  function cloudSprite(s, tint) {
    const key = s * 8 + tint;
    if (cloudSprites.has(key)) return cloudSprites.get(key);
    const [w, h, blobs] = CLOUD_SHAPES[s], [hi, mid, lo] = CLOUD_TINTS[tint], c = mk(w, h), g = c.getContext('2d');
    const inside = (x, y) => y >= 0 && y <= h - 2 && blobs.some(([bx, by, r]) => (x - bx) ** 2 + (y - by) ** 2 <= r * r);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      g.fillStyle = y >= h - 3 ? lo : !inside(x, y - 2) ? hi : mid; g.fillRect(x, y, 1, 1);
    }
    cloudSprites.set(key, c);
    return c;
  }
  function weatherClouds(g, t, night, w) {
    const n = Math.round(w.cloud * 13 + w.cloud * w.cloud * 12), wind = 1 + w.wind * 5;
    g.globalAlpha = 1 - 0.55 * night;
    for (let i = 0; i < n; i++) {
      const s = Math.min(5, Math.floor(hash(i, 1, 23) * 3 + w.cloud * 3.2)), c = cloudSprite(s, w.tint), span = W + c.width + 10;
      const sp = (0.4 + hash(i, 3, 23) * 0.8) * wind, y = Math.floor(hash(i, 2, 23) * (28 + w.cloud * 30)) - 3;
      g.drawImage(c, Math.floor(((hash(i, 0, 23) * span + t * sp) % span) - c.width), y);
    }
    g.globalAlpha = 1;
    if (w.storm) { const b = bolt(t); if (b) lightningBolt(b); }
  }
  // thunderstorm: one flash every 8-15 s, two frames long, sometimes a second flicker and a bolt
  function bolt(t) {
    const k = Math.floor(t / 11.5);
    for (const kk of [k, k - 1]) {
      const tf = kk * 11.5 + hash(kk, 1, 41) * 3.5, a = t - tf;
      if ((a >= 0 && a < 0.17) || (hash(kk, 4, 41) < 0.5 && a >= 0.33 && a < 0.42)) return { k: kk, strong: a < 0.17 };
    }
    return null;
  }
  function lightningBolt({ k }) {
    if (hash(k, 2, 41) > 0.65) return;                 // just sheet lightning this time
    let x = 30 + hash(k, 3, 41) * 180, y = 2;
    const plot = (px, py) => { R(px, py, 1, 1, '#ffffff'); R(px + 1, py, 1, 1, '#b9c8ff'); };
    for (let j = 0; y < 84; j++) {
      const nx = x + (hash(k, j, 42) - 0.5) * 9, ny = y + 3 + hash(k, j, 43) * 5;
      PX.line(plot, x, y, nx, ny, '#ffffff');
      if (j === 3 && hash(k, 5, 41) < 0.6) PX.line(plot, nx, ny, nx + (hash(k, 6, 41) < 0.5 ? -9 : 9), ny + 10, '#ffffff');
      x = nx; y = ny;
    }
  }
  // snow lying on the meadow and the hills: a cached copy of the land
  let snowLand = null, snowKey = -1;
  function snowyLand(cover) {
    const q = Math.round(cover * 8);
    if (!q) return landCanvas();
    if (snowLand && snowKey === q) return snowLand;
    const s = q / 8, c = snowLand || mk(W, H), g = c.getContext('2d');
    g.clearRect(0, 0, W, H); g.drawImage(landCanvas(), 0, 0);
    const img = g.getImageData(0, 0, W, H), d = img.data, deep = 1 + Math.round(s * 2), p = Math.pow(s, 1.2);
    const patch = (x, y) => clamp(0.5 + 0.35 * Math.sin(x * 0.19 + Math.sin(y * 0.45) * 2.2) + 0.3 * Math.sin(x * 0.07 - y * 0.6 + 1.7));
    const cols = ['#f4f8fc', '#ffffff', '#d5dfea'].map(hex);
    for (let x = 0; x < W; x++) {
      let edge = -99;
      for (let y = 0; y < H; y++) {
        const o = (y * W + x) * 4;
        if (!d[o + 3]) { edge = -99; continue; }
        if (edge < 0 || y === GY) edge = y;                // top of a hill, a pine tier, or the meadow
        const depth = y - edge, r = hash(x, y, 7);
        const on = depth < (y >= GY ? deep : Math.max(1, deep - 1)) ? r < 0.97 : r < clamp(p * (0.1 + 1.9 * patch(x, y) ** 2) * (y < GY ? 1.25 : 1));
        if (!on) continue;
        const col = cols[hash(x, y, 8) < 0.22 ? 2 : hash(x, y, 9) < 0.1 ? 1 : 0];
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2];
      }
    }
    g.putImageData(img, 0, 0);
    snowKey = q;
    return (snowLand = c);
  }
  // fog: a wide dithered veil, densest over the hills, scrolled sideways
  const FOG_W = 480;
  let fogCache = null, fogKey = '';
  function fogCanvas(fog, night) {
    const fq = Math.round(fog * 10), nq = Math.round(night * 4), key = fq + '|' + nq;
    if (fogCache && fogKey === key) return fogCache;
    const c = fogCache || mk(FOG_W, H), g = c.getContext('2d'), img = g.createImageData(FOG_W, H), LV = 5, TAU = Math.PI * 2;
    const col = mixRGB(hex('#dde2e7'), hex('#323b4f'), nq / 4), amax = 0.3 + 0.6 * fq / 10;
    for (let y = 0; y < H; y++) for (let x = 0; x < FOG_W; x++) {
      const base = y < 76 ? 0.3 + 0.6 * (y / 76) ** 2 : y < GY ? 0.95 : 0.95 - 0.6 * (y - GY) / (H - GY);
      const band = 0.22 * Math.sin(TAU * 2 * x / FOG_W + Math.sin(y * 0.21) * 1.7) * Math.sin(y * 0.13 + 1)
                 + 0.1 * Math.sin(TAU * 5 * x / FOG_W - y * 0.09);
      const lv = clamp(base + band) * amax * LV, i = Math.floor(lv), lvl = (lv - i) * 16 > BAYER[y & 3][x & 3] ? i + 1 : i;
      const o = (y * FOG_W + x) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = Math.round(255 * lvl / LV);
    }
    g.putImageData(img, 0, 0);
    fogCache = c; fogKey = key;
    return c;
  }
  function drawFog(g, t, night, w) {
    if (w.fog < 0.03) return;
    const c = fogCanvas(w.fog, night), ox = Math.floor(t * (1.5 + w.wind * 8)) % FOG_W;
    g.drawImage(c, -ox, 0); g.drawImage(c, FOG_W - ox, 0);
  }
  // rain streaks + splashes, snowflakes; t is already 12 fps choppy
  function drawPrecip(t, night, w) {
    if (w.rain > 0.01) {
      const n = Math.round(25 + w.rain * 200), slant = 0.1 + w.wind * 0.8, lmax = w.rain < 0.3 ? 2 : 3;
      const tail = night > 0.5 ? '#8494b0' : '#c3d1e2', head = night > 0.5 ? '#b4c2da' : '#f0f5fb', sp = night > 0.5 ? '#7d8eab' : '#a9bdd4';
      for (let i = 0; i < n; i++) {
        const yl = GY + 1 + Math.floor(hash(i, 3, 31) * (H - GY - 1)), vy = 170 + hash(i, 4, 31) * 60, len = 2 + Math.floor(hash(i, 5, 31) * lmax);
        const D = yl + 34, pos = ((hash(i, 2, 31) * D + t * vy) % D) - 10;
        const x0 = hash(i, 1, 31) * (W + 60) - 30;
        if (pos < yl) {
          for (let k = 0; k < len; k++) {
            const y = Math.floor(pos) - k, x = (((Math.floor(x0 + y * slant)) % W) + W) % W;
            if (y < yl) R(x, y, 1, 1, k ? tail : head);
          }
        } else if (pos < yl + 20) {                     // splash: two droplets, then one
          const x = (((Math.floor(x0 + yl * slant)) % W) + W) % W;
          if (pos < yl + 10) { R(x - 1, yl - 1, 1, 1, sp); R(x + 1, yl - 1, 1, 1, sp); } else R(x, yl, 1, 1, sp);
        }
      }
    }
    if (w.snow > 0.01) {
      const n = Math.round(w.snow * 170), vx = w.wind * 22;
      const c1 = night > 0.5 ? '#d3dbea' : '#ffffff', c2 = night > 0.5 ? '#aab5ca' : '#e2eaf4';
      for (let i = 0; i < n; i++) {
        const big = hash(i, 4, 33) < 0.18, vy = (big ? 14 : 8) + hash(i, 5, 33) * 6, D = H + 8;
        const yl = GY + 1 + hash(i, 3, 33) * (H - GY - 1), y = ((hash(i, 2, 33) * D + t * vy) % D) - 4;
        if (y > yl) continue;
        const x = hash(i, 1, 33) * W + t * vx + Math.sin(t * (0.8 + hash(i, 6, 33)) + i) * (2 + hash(i, 7, 33) * 2);
        const px = ((Math.floor(x) % W) + W) % W;
        if (big) R(px, y, 2, 2, c2), R(px, y, 1, 1, c1); else R(px, y, 1, 1, hash(i, 8, 33) < 0.3 ? c2 : c1);
      }
    }
  }

  // ------------------------------------------------------------------ land (hills, meadow, path)
  const hillY = x => Math.round(80 + 3 * Math.sin(x * 0.045 + 1.3) + 2 * Math.sin(x * 0.12 + 0.4));
  let landCache = null;
  function landCanvas() {
    if (landCache) return landCache;
    const c = mk(W, H), g = c.getContext('2d'), img = g.createImageData(W, H);
    const set = (x, y, col) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255; };
    const hill = hex('#86bf7c'), hillL = hex('#a6d695'), hillD = hex('#6fa86a'), pine = hex('#4c8a5a'), pineD = hex('#3c7049');
    const grass = hex(C.grass), grassL = hex(C.grassL), grassD = hex(C.grassD), path = hex('#c49a64'), pathD = hex('#a8804f');
    const flowers = ['#ffffff', '#ffe066', '#ff8fb1', '#b28dff'].map(hex);
    for (let x = 0; x < W; x++) {
      const hy = hillY(x);
      for (let y = hy; y < GY; y++) set(x, y, y === hy ? hillL : hash(x, y, 3) < 0.06 ? hillD : hill);
    }
    for (let x = 2; x < W; x += 3) {
      if (hash(x, 1, 9) > 0.3) continue;
      const h = 4 + Math.floor(hash(x, 2, 9) * 5), base = hillY(x) + 1;
      for (let j = 0; j < h; j++) {
        const half = Math.floor((h - j) / 2.2);
        for (let i = -half; i <= half; i++) set(x + i, base - j, i > 0 ? pineD : pine);
      }
    }
    const doorL = L.DOOR_X + 1, doorR = L.DOOR_X + 7;
    for (let y = GY; y < H; y++) for (let x = 0; x < W; x++) {
      let col = y === GY ? grassL : hash(x, y, 1) < 0.1 ? grassD : grass;
      const py = L.PATH_Y + Math.sin(x * 0.07) * 1.1;
      const onPath = (x <= doorR && Math.abs(y - py) < 1.7) || (x >= doorL && x <= doorR && y > GY && y < L.PATH_Y + 1);
      if (onPath) col = hash(x, y, 2) < 0.18 ? pathD : path;
      else if (y > GY + 7 && hash(x, y, 5) < 0.01) { col = flowers[Math.floor(hash(x, y, 6) * 4)]; set(x, y + 1, grassD); }
      else if (y > GY + 2 && hash(x, y, 4) < 0.03) { set(x, y - 1, grassL); col = grassD; }
      set(x, y, col);
    }
    g.putImageData(img, 0, 0);
    return (landCache = c);
  }

  // ------------------------------------------------------------------ props
  function bench() {
    R(BENCH_X + 1, GY - 5, 3, 5, C.trunk); R(BENCH_X + 18, GY - 5, 3, 5, C.trunk);
    R(BENCH_X + 3, GY - 5, 1, 5, C.trunkD); R(BENCH_X + 20, GY - 5, 1, 5, C.trunkD);
    PX.log(BENCH_X, GY - 6, 21);
  }
  function campfire(lit, t) {
    const x = FIRE_X;
    R(x - 5, GY - 2, 2, 2, C.stoneD); R(x + 4, GY - 2, 2, 2, C.stoneD); R(x - 3, GY - 1, 7, 1, C.stone); R(x - 4, GY - 1, 1, 1, C.stoneL);
    R(x - 4, GY - 3, 9, 1, C.logD); R(x - 3, GY - 2, 7, 1, C.log);
    if (!lit) return;
    const f = Math.floor(t * 8);
    const flame = [[0, -4, '#ff8a2a'], [-1, -5, '#ff8a2a'], [1, -5, '#ff6a1a'], [0, -6, '#ffb83a'], [0, -5, '#ffe27a'], [-2, -4, '#ff6a1a'],
                   [2, -4, '#ff8a2a'], [-1, -4, '#ffb83a'], [1, -4, '#ffb83a'], [0, -7, '#ff8a2a'], [0, -8, '#ffb83a']];
    flame.forEach(([dx, dy, c], i) => { if (i < 9 || (f + i) % 2) R(x + dx + (i > 8 && f % 3 === 0 ? 1 : 0), GY + dy, 1, 1, c); });
    if (f % 4 === 0) R(x + (f % 3) - 1, GY - 11, 1, 1, '#ffcf6a');
  }
  function pile(n) {
    if (n <= 0) return;
    const spots = [[0, 0], [4, 0], [8, 0], [2, -3], [6, -3], [4, -6], [12, 0], [10, -3]];
    for (let i = 0; i < Math.min(n, spots.length); i++) PX.logEnd(PILE_X + 1 + spots[i][0], GY - 4 + spots[i][1]);
    if (n > spots.length) PX.text('X' + n, PILE_X + 1, GY - 18, '#fff7d6');
  }
  function lyingLogs() { PX.log(2, GY - 3, 13); PX.log(18, GY - 3, 13); PX.log(10, GY - 6, 13); }

  // ------------------------------------------------------------------ break choreography
  const WALK = 16, RUN = 34;
  const pt = (x, y = GY) => ({ x, y });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const walkDur = (a, b, sp = WALK) => Math.max(0.8, Math.max(dist(a.guy, b.guy), dist(a.girl, b.girl)) / sp);
  const TOOL_POSE = { hammer: 'hammer', shovel: 'shovel', paint: 'paint', water: 'water' };
  const tlCache = new Map();

  function timeline(plan, durSec, goal) {
    const key = JSON.stringify(plan) + '|' + Math.round(durSec) + '|' + goal;
    if (tlCache.has(key)) return tlCache.get(key);
    const cs = costsFor(goal), n = Math.max(0, plan.to - plan.from), S = [];
    let pos = { guy: pt(-24), girl: pt(-12) };
    if (plan.chop) {
      const at = { guy: pt(TREE_X - 11), girl: pt(TREE_X + 11) };
      S.push({ k: 'walkIn', d: walkDur(pos, at), from: pos, to: at });
      S.push({ k: 'chop', d: 8 }, { k: 'warn', d: 1.8 }, { k: 'fall', d: 1.4 }, { k: 'poof', d: 1.8 });
      pos = { guy: pt(TREE_X + 20), girl: pt(TREE_X + 11) };
    }
    const builds = [];
    for (let i = 0; i < n; i++) {
      const g = plan.from + i + 1, st = Progress.step(g, cs);
      if (!st) break;
      const ms = MS()[st.m], src = plan.chop && i === 0 ? 'logs' : 'pile';
      const at = src === 'logs' ? { guy: pt(LOGS_X - 11), girl: pt(LOGS_X + 11) } : { guy: pt(PILE_X - 6), girl: pt(PILE_X + 18) };
      const mid = clamp((ms.work.guy.x + ms.work.girl.x) / 2, 24, W - 24);
      const dest = { guy: pt(mid - 11), girl: pt(mid + 11) };
      S.push({ k: 'goto', d: walkDur(pos, at), from: pos, to: at });
      S.push({ k: 'carry', d: walkDur(at, dest, 13), from: at, to: dest, src });
      const b = { k: 'build', d: 12, g, st, from: dest }; S.push(b); builds.push(b);
      pos = { guy: pt(ms.work.guy.x, Math.max(GY, ms.work.guy.y)), girl: pt(ms.work.girl.x, Math.max(GY, ms.work.girl.y)) };
    }
    if (plan.chop && n === 0) {                     // nothing left to build: the tree becomes firewood
      const at = { guy: pt(LOGS_X - 11), girl: pt(LOGS_X + 11) }, dest = { guy: pt(PILE_X - 8), girl: pt(PILE_X + 20) };
      S.push({ k: 'goto', d: walkDur(pos, at), from: pos, to: at });
      S.push({ k: 'carry', d: walkDur(at, dest, 13), from: at, to: dest, src: 'logs', stack: true });
      pos = dest;
    }
    if (n > 0) {
      const last = Progress.step(plan.to, cs);
      const finale = plan.to >= cs.reduce((a, b) => a + b, 0);
      const milestone = last && last.k === last.cost;
      S.push({ k: 'cheer', d: finale ? 10 : milestone ? 6 : 3, finale, milestone: milestone ? last.m : -1, at: pos });
    }
    const bench = { guy: SIT.guy, girl: SIT.girl };
    S.push({ k: 'toBench', d: walkDur(pos, bench), from: pos, to: bench });
    // the building is the fun part: it takes about half the break, then they rest
    const fixed = S.reduce((a, s) => a + s.d, 0);
    if (builds.length) {
      const per = Math.max(12, (durSec * 0.55 - (fixed - 12 * builds.length)) / builds.length);
      builds.forEach(b => (b.d = per));
    }
    const total = S.reduce((a, s) => a + s.d, 0), avail = Math.max(12, durSec * 0.85);
    const sc = Math.min(1, avail / total);
    let t0 = 0;
    for (const s of S) { s.d *= sc; s.t0 = t0; t0 += s.d; }
    S.push({ k: 'rest', d: Infinity, t0 });
    tlCache.set(key, S);
    if (tlCache.size > 20) tlCache.delete(tlCache.keys().next().value);
    return S;
  }
  function walker(from, to, u, sp) {
    const x = lerp(from.x, to.x, u), y = lerp(from.y, to.y, u);
    const dx = to.x - from.x;
    return { x, y, dir: Math.abs(dx) < 0.5 ? (to.dir || 1) : dx > 0 ? 1 : -1, pose: sp === RUN ? 'run' : 'walk',
             walkF: Math.floor(Math.hypot(x - from.x, y - from.y) / 3) };
  }
  const still = (p, extra) => Object.assign({ x: p.x, y: p.y, dir: p.dir || 1, pose: 'stand' }, extra);

  // the friends' free time: bench and tea, plus whatever has been built already
  function leisure(F, local, t, house) {
    const spots = House.spots(house.fs) || {};
    const acts = ['bench'];
    if (spots.trampoline) acts.push('tramp');
    if (spots.pool) acts.push('pool');
    if (spots.sauna) acts.push('sauna');
    const SLOT = 48, slot = Math.floor(local / SLOT), tt = local % SLOT, act = acts[slot % acts.length];
    F.leisure = { act, tt, local, spots };
    F.guy = still(SIT.guy, { pose: 'sit', ph: local / 3 });
    F.girl = still(SIT.girl, { pose: 'sit', ph: local / 3 + 0.4 });
    const away = (who, spot, during) => {          // walk from the bench to a spot, do something, walk back
      const home = SIT[who], there = { x: spot.x, y: spot.y, dir: spot.dir || 1 };
      const go = Math.max(2, dist(home, there) / WALK);
      if (tt < go) F[who] = walker({ x: home.x, y: GY }, there, tt / go);
      else if (tt < SLOT - go - 1) F[who] = during(tt - go);
      else if (tt < SLOT - 1) F[who] = walker(there, { x: home.x, y: GY, dir: home.dir }, (tt - (SLOT - go - 1)) / go);
    };
    if (act === 'bench') {
      const cyc = local % 40;
      if (cyc > 6 && cyc < 9) F.girl.bubble = '*';
      else if (cyc > 24 && cyc < 27) F.guy.bubble = '*';
    } else if (act === 'tramp') {
      away('girl', spots.trampoline, tj => {
        const b = (tj * 1.1) % 1;
        return { x: spots.trampoline.x, y: spots.trampoline.y - Math.round(Math.sin(Math.PI * b) * 14), dir: 1, pose: 'jump', ph: b,
                 bubble: tj % 12 < 2 ? 'WHEE!' : null };
      });
    } else if (act === 'pool') {
      away('guy', { x: spots.pool.x, y: GY + 2 }, ts => {
        const x = spots.pool.x + Math.sin(ts * 0.35) * 16;
        return { x, y: spots.pool.y, dir: Math.cos(ts * 0.35) >= 0 ? 1 : -1, pose: 'swim', ph: ts * 0.8, bubble: ts % 15 < 2 ? 'SPLASH!' : null };
      });
    } else if (act === 'sauna') {
      for (const who of ['guy', 'girl']) {
        away(who, { x: spots.sauna.x + (who === 'girl' ? 6 : -6), y: spots.sauna.y }, ts => ts < 2.5
          ? still({ x: spots.sauna.x + (who === 'girl' ? 6 : -6), y: spots.sauna.y }, { bubble: who === 'girl' ? 'SAUNA!' : null })
          : null);                                   // inside: not drawn
      }
      F.saunaSteam = true;
    }
    F.fireLit = true;
  }

  function breakFrame(F, m, t) {
    const goal = m.goal || 220, cs = costsFor(goal);
    const plan = m.plan || { chop: false, from: m.built, to: m.built, pileBefore: m.pile };
    const S = timeline(plan, m.durSec, goal);
    const e = m.elapsedSec;
    let i = S.findIndex(s => e < s.t0 + s.d); if (i < 0) i = S.length - 1;
    const seg = S[i], local = e - seg.t0, u = clamp(local / seg.d);
    let bc = plan.from, pileN = plan.pileBefore, lying = false;
    let tree = plan.chop ? 'grown' : (plan.from > 0 || m.sessions > 0 ? 'stump' : 'none');
    for (let j = 0; j <= i; j++) {
      const s = S[j], done = j < i;
      if (s.k === 'poof' && (done || u > 0.4)) { tree = 'stump'; lying = true; }
      if (s.k === 'carry') { if (s.src === 'logs') lying = false; else pileN--; if (s.stack && done) pileN++; }
      if (s.k === 'build' && done) bc = s.g;
    }
    F.tree = tree === 'grown' ? { kind: 'grow', p: 1, grown: true } : { kind: tree };
    F.lying = lying; F.pile = Math.max(0, pileN); F.fireLit = seg.k === 'rest' || seg.k === 'toBench';
    F.house = houseAt(bc, cs);
    const guy = { x: -40, y: GY, dir: 1, pose: 'stand' }, girl = { x: -40, y: GY, dir: 1, pose: 'stand' };
    F.guy = guy; F.girl = girl;
    switch (seg.k) {
      case 'walkIn': case 'goto': case 'toBench':
        Object.assign(guy, walker(seg.from.guy, seg.to.guy, u)); Object.assign(girl, walker(seg.from.girl, seg.to.girl, u));
        if (seg.k === 'toBench' && u >= 1) { Object.assign(guy, still(SIT.guy)); Object.assign(girl, still(SIT.girl)); }
        if (seg.k === 'walkIn' && u > 0.85 && plan.chop) { guy.dir = 1; girl.dir = -1; }
        break;
      case 'chop': {
        Object.assign(guy, { x: TREE_X - 11, dir: 1, pose: 'chop', ph: (local / 0.9) % 1 });
        Object.assign(girl, { x: TREE_X + 11, dir: -1, pose: 'chop', ph: (local / 0.9 + 0.5) % 1 });
        for (const [who, off, side] of [['guy', 0, -1], ['girl', 0.5, 1]]) {
          const ph = (local / 0.9 + off) % 1, since = (ph - 0.68) * 0.9;
          if (since >= 0 && since < 0.5) {
            if (since < 0.12) F.shake = who === 'guy' ? 1 : -1;
            for (let k = 0; k < 5; k++) {
              const vx = side * (8 + hash(k, Math.floor(local / 0.9), 60) * 14), vy = -14 - hash(k, 3, 61) * 10;
              F.parts.push([TREE_X + side * 3 + vx * since, GY - Tree.CHOP_Y + vy * since + 60 * since * since, k % 2 ? C.ring : C.logL]);
            }
          }
        }
        if (local > 6.5) girl.bubble = 'ALMOST!';
        break;
      }
      case 'warn':
        Object.assign(girl, { x: TREE_X + 11, dir: -1, pose: 'stand', bubble: 'TIMBER!' });
        Object.assign(guy, walker(pt(TREE_X - 11), pt(TREE_X + 20), easeIO(clamp(u * 1.6)), RUN));
        if (u * 1.6 >= 1) { guy.pose = 'stand'; guy.dir = -1; }
        F.shake = Math.floor(local * 14) % 2;
        break;
      case 'fall':
        Object.assign(girl, { x: TREE_X + 11, dir: -1 }); Object.assign(guy, { x: TREE_X + 20, dir: -1 });
        F.tree.angle = -Math.PI / 2 * easeIn(u);
        break;
      case 'poof':
        Object.assign(girl, { x: TREE_X + 11, dir: -1, pose: 'cheer', ph: local / 1.2 });
        Object.assign(guy, { x: TREE_X + 20, dir: -1, pose: 'cheer', ph: local / 1.2 + 0.3 });
        if (u <= 0.4) { F.tree = { kind: 'grow', p: 1, grown: true, angle: -Math.PI / 2 + Math.sin(u * 25) * 0.05 * (1 - u / 0.4) }; }
        for (let k = 0; k < 22; k++) {
          const x0 = 2 + hash(k, 1, 70) * 32, r = 1 + u * 7 * hash(k, 2, 70), a = hash(k, 3, 70) * Math.PI * 2;
          if (u < 0.9) F.parts.push([x0 + Math.cos(a) * r * 1.6, GY - 4 + Math.sin(a) * r - u * 4, u < 0.5 ? '#f2efe6' : '#d9d2c3', 2]);
        }
        if (u > 0.5) girl.bubble = 'YAY!';
        break;
      case 'carry':
        Object.assign(guy, walker(seg.from.guy, seg.to.guy, u, 13)); Object.assign(girl, walker(seg.from.girl, seg.to.girl, u, 13));
        guy.pose = girl.pose = 'carry';
        F.carryLog = [Math.round(guy.x) - 5, Math.round(girl.x) + 5, Math.round(guy.y)];
        F.carryBob = (guy.walkF & 1) ? -1 : 0;
        break;
      case 'build': buildFrame(F, seg, local, u, bc, cs, t); break;
      case 'cheer': {
        Object.assign(guy, still(seg.at.guy, { pose: 'cheer', ph: local / 1.1 }));
        Object.assign(girl, still(seg.at.girl, { pose: 'cheer', ph: local / 1.1 + 0.25 }));
        girl.bubble = seg.finale ? 'THESIS DONE!' : seg.milestone >= 0 ? MS()[seg.milestone].name.split(' ').pop().toUpperCase() + '!' : 'YAY!';
        if (seg.milestone >= 0 || seg.finale) { guy.bubble = '*'; confetti(F, local, seg.finale); }
        if (seg.finale) fireworks(F, local);
        break;
      }
      case 'rest':
        if (m.st === 'done') {
          Object.assign(guy, still(SIT.guy, { pose: 'wave', ph: local / 3 }));
          Object.assign(girl, still(SIT.girl, { pose: 'wave', ph: local / 3 + 0.4, dir: 1, bubble: 'BACK TO WORK?' }));
        } else leisure(F, local, t, F.house);
        F.fireLit = true;
        break;
    }
    if (F.shake && F.tree) F.tree.shake = F.shake;
    F.seg = { seg, local, u, plan };
  }

  function buildFrame(F, seg, local, u, bc, cs, t) {
    const st = seg.st, ms = MS()[st.m], w = ms.work, pose = TOOL_POSE[ms.tool] || 'hammer';
    const f = clamp((u - 0.1) / 0.85);
    F.house = houseAt(bc, cs);
    F.house.fs[st.m] = (st.k - 1 + f) / st.cost;
    F.house.active = st.m;
    F.building = { name: ms.name, k: st.k, cost: st.cost };
    const walkT = Math.min(3, seg.d * 0.12), climbT = 0.7;
    for (const who of ['guy', 'girl']) {
      const c = F[who], spot = w[who], ground = { x: spot.x, y: Math.max(GY, spot.y), dir: spot.dir };
      if (local < walkT) { Object.assign(c, walker(seg.from[who], ground, local / walkT)); continue; }
      const up = spot.y < GY;
      let y = spot.y;
      if (up) {
        const into = local - walkT, outOf = seg.d - local;
        y = lerp(GY, spot.y, clamp(Math.min(into, outOf) / climbT));
      }
      const offs = who === 'girl' ? 0.43 : 0;
      Object.assign(c, { x: spot.x, y, dir: spot.dir || 1, pose, ph: (local / 0.6 + offs) % 1 });
      // little breathers so a long build doesn't look like a loop
      if (who === 'guy' && Math.floor(local / 7) % 4 === 3 && local % 7 < 1.6) c.pose = 'stand';
      if (who === 'girl' && Math.floor(local / 9) % 3 === 2 && local % 9 < 1.4) c.pose = 'stand';
      if (c.pose === pose) toolFx(F, c, pose);
    }
    if (u > 0.97) F.girl.bubble = 'DONE!';
  }
  function toolFx(F, c, pose) {
    const ph = c.ph, d = c.dir;
    if (pose === 'hammer' && ph >= 0.82 && ph < 0.95) {
      const hx = c.x + d * 9, hy = c.y - 12;
      F.parts.push([hx, hy - 1, '#ffffff'], [hx - 1, hy, '#fff6c2'], [hx + 1, hy, '#fff6c2'], [hx, hy + 1, '#ffffff']);
    } else if (pose === 'shovel' && ph >= 0.5 && ph < 0.8) {
      const s = (ph - 0.5) * 3;
      for (let k = 0; k < 3; k++) F.parts.push([c.x + d * (7 + s * 6 + k), c.y - 3 - s * 6 + s * s * 8 + k, k % 2 ? C.dirt : C.dirtL]);
    } else if (pose === 'paint' && ph < 0.3) {
      F.parts.push([c.x + d * 8, c.y - 6 + Math.floor(ph * 10), '#ffffff']);
    }
  }
  function confetti(F, local, big) {
    const n = big ? 70 : 40;
    for (let k = 0; k < n; k++) {
      const x = L.HOUSE_X - 30 + hash(k, 1, 80) * 110 + Math.sin(local * 3 + k) * 2;
      const y = ((hash(k, 2, 80) * 70 + local * (18 + hash(k, 3, 80) * 14)) % 95) + 6;
      F.parts.push([x, y, ['#ff5d73', '#ffd84a', '#6fd3ff', '#8be07a', '#c792ff'][k % 5]]);
    }
  }
  function fireworks(F, local) {
    for (let r = 0; r < 4; r++) {
      const t0 = r * 2.2, age = local - t0;
      if (age < 0 || age > 2.2) continue;
      const cx = 60 + hash(r, 1, 90) * 140, cy = 18 + hash(r, 2, 90) * 25, col = ['#ffd84a', '#ff5d73', '#6fd3ff', '#c792ff'][r];
      if (age < 0.6) { F.glow.push([cx, GY - (GY - cy) * age / 0.6, '#ffffff']); continue; }
      const rad = (age - 0.6) * 14;
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2;
        F.glow.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad + (age - 0.6) * 3, age > 1.8 && k % 2 ? '#ffffff' : col]);
      }
    }
  }
  function houseAt(steps, cs) { const p = Progress.at(steps, cs); return { fs: p.fs, active: null }; }


  // ------------------------------------------------------------------ the dog
  const DOG_RUG = { x: BENCH_X - 9, y: GY, dir: 1 };
  function dogHome(F) {
    const sp = House.spots(F.house.fs) || {};
    return sp.doghouse ? { x: sp.doghouse.x, y: sp.doghouse.y, dir: -1 } : DOG_RUG;
  }
  function trot(x0, x1, u, pose = 'run') {
    const x = lerp(x0, x1, clamp(u));
    return { x, y: GY, dir: x1 >= x0 ? 1 : -1, pose: Math.abs(x1 - x0) < 0.5 || u >= 1 ? 'stand' : pose, walkF: Math.floor(Math.abs(x - x0) / 3) };
  }
  function follow(c, behind, fallback) {             // trail a walking person (fallback: function, called only if needed)
    if (!c) return fallback();
    const moving = c.pose === 'walk' || c.pose === 'run' || c.pose === 'carry';
    return { x: c.x - behind * (c.dir || 1), y: Math.max(GY, Math.round(c.y)), dir: c.dir || 1,
             pose: moving ? (c.pose === 'run' ? 'run' : 'walk') : 'sit', walkF: c.walkF || 0 };
  }
  function zzz(F, x, y, t) {
    for (let k = 0; k < 2; k++) {
      const a = (t * 0.5 + k * 0.5) % 1, zx = Math.round(x + a * 5), zy = Math.round(y - a * 10);
      if (a > 0.85) continue;
      for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [3, 0], [2, 1], [1, 2], [0, 3], [1, 3], [2, 3], [3, 3]]) F.parts.push([zx + dx, zy + dy, '#e8f1ff']);
    }
  }
  function napping(F, home, t, seed = 0) {
    if ((t + seed) % 50 > 47) return Object.assign({}, home, { pose: 'stand', ph: t });   // a stretch now and then
    zzz(F, home.x + (home.dir > 0 ? 6 : -10), GY - 12, t);
    return Object.assign({}, home, { pose: 'sleep', ph: t });
  }
  function dogFrame(F, m, t) {
    const home = dogHome(F);
    let d;
    if (F.seg) d = dogBreak(F, m, t, home);
    else if (m.mode === 'work' && m.st !== 'idle') {
      d = m.st === 'done' && m.treeP >= 1
        ? { x: 22, y: GY - (t % 1.2 < 0.6 ? Math.round(Math.sin(t % 1.2 / 0.6 * Math.PI) * 5) : 0), dir: 1,
            pose: t % 1.2 < 0.6 ? 'jump' : 'bark', ph: (t % 0.6) / 0.6, bubble: t % 5 < 1.5 ? 'WOOF!' : null }
        : napping(F, home, t);
    } else d = dogLeisure(F, t, home);
    F.dog = d;
    return F;
  }
  function dogLeisure(F, t, home) {
    const L2 = F.leisure;
    if (!L2) return napping(F, home, t);
    const { act, tt, local, spots } = L2;
    if (act === 'bench') {                             // fetch with the guy
      const c = local % 18, sx = BENCH_X - 9, far = 14;
      if (c < 6) return c < 3 ? Object.assign({}, DOG_RUG, { x: sx, pose: 'lie', ph: t }) : Object.assign({}, DOG_RUG, { x: sx, pose: 'beg', ph: t });
      if (c < 6.4) { if (F.guy) F.guy.bubble = 'FETCH!'; return { x: sx, y: GY, dir: -1, pose: 'stand', ph: t }; }
      if (c < 8) return trot(sx, far, (c - 6.4) / 1.6);
      if (c < 8.5) return { x: far, y: GY, dir: 1, pose: 'stand', ph: t, stick: true };
      if (c < 10) return Object.assign({}, trot(far, sx, (c - 8.5) / 1.5), { stick: true });
      if (c < 12) return { x: sx, y: GY, dir: 1, pose: 'sit', ph: t, stick: true, bubble: c < 10.8 ? 'WOOF!' : null };
      return home === DOG_RUG ? Object.assign({}, DOG_RUG, { pose: 'lie', ph: t }) : napping(F, home, t, 7);
    }
    if (act === 'tramp' && spots.trampoline) {
      return { x: spots.trampoline.x + 28, y: L.TRAMPOLINE.y, dir: -1, pose: tt % 3 < 0.6 ? 'bark' : 'sit', ph: (tt % 0.6) / 0.6,
               bubble: tt % 9 < 1.2 ? 'WOOF!' : null };
    }
    if (act === 'pool' && spots.pool) {
      const px = L.POOL.x + L.POOL.w / 2, a = Math.sin(tt * 0.5);
      return { x: px + a * 24, y: L.POOL.y - 1, dir: Math.cos(tt * 0.5) >= 0 ? 1 : -1, pose: 'run', walkF: Math.floor(tt * 6) };
    }
    return napping(F, home, t, 3);                     // sauna time: the dog naps
  }
  function dogBreak(F, m, t, home) {
    const { seg, local, u, plan } = F.seg, g = F.guy, gi = F.girl;
    const T = TREE_X;
    switch (seg.k) {
      case 'walkIn': return plan.chop ? (u < 0.7 ? trot(-30, T + 46, u / 0.7) : { x: T + 46, y: GY, dir: -1, pose: 'sit', ph: t })
                                      : follow(g, 12, () => napping(F, home, t));
      case 'chop': return { x: T + 46, y: GY, dir: -1, pose: local % 3.5 < 0.6 ? 'bark' : 'sit', ph: (local % 0.6) / 0.6,
                            bubble: local % 7 < 1 ? 'WOOF!' : null };
      case 'warn': return trot(T + 46, T + 62, u * 1.8);
      case 'fall': return { x: T + 62, y: GY, dir: -1, pose: 'sit', ph: t };
      case 'poof': return { x: T + 62, y: GY - Math.round(Math.abs(Math.sin(local * 5)) * 4), dir: -1, pose: 'jump', ph: (local * 5 / Math.PI) % 1 };
      case 'goto': case 'toBench': return follow(gi, -12, () => napping(F, home, t));
      case 'carry': return follow(gi, -14, () => napping(F, home, t));
      case 'build': {
        const w = MS()[seg.st.m].work, x = clamp(Math.max(w.guy.x, w.girl.x) + 14, 8, W - 10);
        const spot = { x: x > W - 12 ? Math.min(w.guy.x, w.girl.x) - 14 : x, y: GY, dir: -1 };
        if (local < 3) return follow(gi, -12, () => spot);
        const c = local % 20;
        return c < 14 ? Object.assign({}, spot, { pose: 'lie', ph: t }) : c < 16 ? Object.assign({}, spot, { pose: 'stand', ph: t }) : Object.assign({}, spot, { pose: 'sit', ph: t });
      }
      case 'cheer': return { x: (g ? g.x : 100) - 14, y: GY - Math.round(Math.abs(Math.sin(local * 5)) * 4), dir: 1, pose: 'jump',
                             ph: (local * 5 / Math.PI) % 1, bubble: local % 3 < 1 ? 'WOOF!' : null };
      case 'rest':
        if (m.st === 'done') return Object.assign({}, DOG_RUG, { x: BENCH_X - 9, pose: 'bark', ph: (local % 0.6) / 0.6, bubble: local % 4 < 1 ? 'WOOF!' : null });
        return dogLeisure(F, t, home);
    }
    return napping(F, home, t);
  }

  // ------------------------------------------------------------------ the frame description
  function frame(m, t) {
    const cs = costsFor(m.goal);
    const F = { parts: [], glow: [], pile: m.pile, tree: null, fireLit: false, house: houseAt(m.built, cs) };
    if (m.mode === 'break' && m.st !== 'idle') { breakFrame(F, m, t); return dogFrame(F, m, t); }
    if (m.mode === 'work' && m.st !== 'idle') {
      const grown = m.treeP >= 1;
      F.tree = { kind: 'grow', p: m.treeP, grown };
      if (grown) {
        const top = Tree.topY(1, GY);
        for (let k = 0; k < 5; k++) {
          const cyc = Math.floor(t * 0.8 + k / 5), ph = (t * 0.8 + k / 5) % 1;
          const x = TREE_X - 26 + hash(k, cyc, 90) * 52, y = top + 6 + hash(k, cyc, 91) * 40;
          if (ph < 0.5) F.parts.push([x, y, '#fff6c2'], [x - 1, y, '#ffffff'], [x + 1, y, '#ffffff'], [x, y - 1, '#ffffff'], [x, y + 1, '#ffffff']);
        }
        if (m.st === 'done') F.girl = { x: 5 + Math.round(Math.sin(t * 2)), y: GY, dir: 1, pose: 'peek', ph: t / 2, bubble: 'BREAK?' };
      }
      const bx = 70 + Math.sin(t * 0.37) * 40 + Math.sin(t * 1.3) * 6, by = 86 + Math.sin(t * 0.9) * 8, flap = Math.floor(t * 6) % 2;
      F.parts.push([bx, by, '#ffd84a'], [bx + (flap ? 1 : 0), by - 1, '#ffffff'], [bx - (flap ? 1 : 0), by - 1, '#ffffff']);
      return dogFrame(F, m, t);
    }
    // idle: a grown tree may be waiting; the friends enjoy their homestead
    F.tree = m.treeGrown ? { kind: 'grow', p: 1, grown: true } : { kind: m.sessions > 0 ? 'stump' : 'none' };
    leisure(F, t, t, F.house);
    return dogFrame(F, m, t);
  }

  // ------------------------------------------------------------------ main entry
  const fg = mk(W, H), fgx = fg.getContext('2d');
  function render(g, m, nowMs, hourOverride, wx) {
    g.imageSmoothingEnabled = false; fgx.imageSmoothingEnabled = false;
    const t = (nowMs / 1000) % 100000, tq = Math.floor(t * 12) / 12;
    const d = new Date(nowMs);
    const hour = hourOverride ?? (d.getHours() + d.getMinutes() / 60);
    const night = nightness(hour);
    const F = frame(m, t), w = weatherOf(wx);

    PX.use(g);
    drawSky(g, hour, t, night, w);
    PX.use(fgx); fgx.clearRect(0, 0, W, H);
    fgx.drawImage(w ? snowyLand(w.snowCover) : landCanvas(), 0, 0);
    House.draw(F.house.fs, t, night, { active: F.house.active });
    pile(F.pile);
    if (F.lying) lyingLogs();
    bench();
    campfire(F.fireLit, t);
    const tr = F.tree;
    if (tr && tr.kind === 'stump') Tree.stump(TREE_X, GY);
    if (tr && tr.kind === 'grow') {
      if (tr.angle) Tree.stump(TREE_X, GY);
      Tree.draw(TREE_X, GY, tr.p, t, { grown: tr.grown, angle: tr.angle || 0, shake: tr.shake || 0 });
    }
    const who = ['guy', 'girl'].filter(w => F[w]).sort((a, b) => F[a].y - F[b].y);   // nearer (lower) ones in front
    const dogFront = F.dog && who.length && F.dog.y > Math.max(...who.map(w => F[w].y));
    if (F.dog && !dogFront) Dog.draw(F.dog, t);
    who.forEach(w => People.draw('back', w, F[w], t));
    if (F.carryLog) { const [a, b, y] = F.carryLog; PX.log(Math.min(a, b), y + People.CARRY_Y + (F.carryBob || 0), Math.abs(b - a)); }
    who.forEach(w => People.draw('front', w, F[w], t));
    if (F.dog && dogFront) Dog.draw(F.dog, t);
    for (const [x, y, c, s] of F.parts) R(x, y, s || 1, s || 1, c);

    if (night > 0) {                                      // darken the world (not the sky), then add the lights back
      fgx.globalCompositeOperation = 'source-atop';
      fgx.globalAlpha = night * 0.5; R(0, 0, W, H, '#141a40'); fgx.globalAlpha = 1;
      fgx.globalCompositeOperation = 'source-over';
    }
    if (w && w.gloom > 0) {                               // grey, rainy daylight: duller and a bit darker
      fgx.globalCompositeOperation = 'source-atop';
      fgx.globalAlpha = w.gloom * (1 - 0.5 * night); R(0, 0, W, H, '#4c5462'); fgx.globalAlpha = 1;
      fgx.globalCompositeOperation = 'source-over';
    }
    PX.use(g);
    g.drawImage(fg, 0, 0);
    if (w) drawFog(g, tq, night, w);                      // before the lights, so windows and the fire shine through
    if (night > 0) {
      const glow = (x, y, r, a) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(255,200,110,${a})`); gr.addColorStop(1, 'rgba(255,200,110,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      };
      if (F.fireLit) glow(FIRE_X, GY - 5, 20, 0.35 * night);
      for (const l of House.lights(F.house.fs) || []) glow(l.x, l.y, l.r, 0.3 * night);
      House.drawLit(F.house.fs, t, night);
    }
    for (const [x, y, c] of F.glow) R(x, y, 1, 1, c);
    if (w) {
      drawPrecip(tq, night, w);
      const b = w.storm && bolt(tq);
      if (b) { g.globalAlpha = b.strong ? 0.5 : 0.28; R(0, 0, W, H, '#eef2ff'); g.globalAlpha = 1; }
    }
    for (const k of ['guy', 'girl']) {
      const c = F[k]; if (!c || !c.bubble) continue;
      PX.bubble(Math.round(c.x), Math.round(c.y) - People.HEIGHT - 2, c.bubble);
    }
    if (F.dog && F.dog.bubble) PX.bubble(Math.round(F.dog.x), Math.round(F.dog.y) - Dog.HEIGHT - 2, F.dog.bubble);
  }

  // ------------------------------------------------------------------ words for the UI
  function describe(m) {
    if (m.mode === 'break' && m.st !== 'idle' && m.plan) {
      const S = timeline(m.plan, m.durSec, m.goal || 220), e = m.elapsedSec;
      const seg = S.find(s => e < s.t0 + s.d) || S[S.length - 1];
      if (seg.k === 'build') return `building the ${MS()[seg.st.m].name} (${seg.st.k}/${seg.st.cost})`;
      const map = { walkIn: 'off to the tree', chop: 'chopping the tree', warn: 'TIMBER!', fall: 'TIMBER!', poof: 'cutting logs',
                    goto: 'fetching logs', carry: seg.stack ? 'stacking firewood' : 'hauling logs', cheer: 'celebrating',
                    toBench: 'off to the campfire', rest: 'taking it easy' };
      return map[seg.k] || '';
    }
    if (m.mode === 'work' && m.st !== 'idle') return m.treeP >= 1 ? 'the tree is fully grown' : 'growing a tree';
    return '';
  }
  // where the house stands overall (for the stats line)
  function houseInfo(built, goal) {
    const cs = costsFor(goal), p = Progress.at(built, cs), total = cs.reduce((a, b) => a + b, 0);
    return { complete: p.complete, name: p.complete ? '' : MS()[p.index].name, done: p.done, cost: p.cost,
             index: p.index, count: cs.length, percent: Math.min(100, Math.round(100 * built / total)),
             next: p.complete ? '' : (MS()[p.index + 1] || {}).name || '' };
  }

  return { render, describe, timeline, houseInfo, W, H };
})();
