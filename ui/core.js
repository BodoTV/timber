'use strict';
// Shared pixel-art toolkit for all scene modules (people.js, tree.js, house.js, scene.js).
// Everything draws into the "current" 2D context, chosen with PX.use(ctx) / PX.with(ctx, fn),
// in logical pixels (the 240x135 scene is scaled up with nearest-neighbour later).

const PX = (() => {
  const W = 240, H = 135, GY = 104;   // GY: ground line. Things standing on the ground occupy rows < GY (feet on row GY-1).

  // Scene layout, shared by every module (x = left edge unless noted).
  const L = {
    TREE_X: 34,          // trunk centre; the tree falls to the LEFT when chopped
    LOGS_X: 16,          // centre of the logs lying where the fallen tree was (x 2..32)
    BENCH_X: 56,         // log bench, 22 px wide
    FIRE_X: 86,          // campfire centre
    PILE_X: 96,          // log pile (spare trees), ~14 px wide
    HOUSE_X: 116,        // house: ground floor x 116..167 (52 px), base on GY
    HOUSE_W: 52,
    DOOR_X: 124,         // front door left edge; door is 9 px wide (124..132)
    SAUNA_X: 194,        // sauna hut x 194..228, base on GY
    GARDEN: { x: 50, y: GY + 9, w: 52, h: 11 },     // vegetable garden (foreground, below the path)
    POOL: { x: 146, y: GY + 10, w: 60, h: 14 },     // pool (foreground)
    TRAMPOLINE: { x: 6, y: GY + 26, w: 34 },        // trampoline, legs standing on row y-1 (foreground, below the tree)
    PATH_Y: GY + 4,      // dirt path from the left edge to the door
  };

  let ctx = null;
  const use = g => { ctx = g; };
  const get = () => ctx;
  function withCtx(g, fn) { const prev = ctx; ctx = g; try { return fn(); } finally { ctx = prev; } }

  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.floor(x), Math.floor(y), w, h); };
  const P = (x, y, c) => R(x, y, 1, 1, c);
  const alpha = (a, fn) => { const prev = ctx.globalAlpha; ctx.globalAlpha = prev * a; try { fn(); } finally { ctx.globalAlpha = prev; } };

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const easeIn = u => u * u;
  const easeOut = u => 1 - (1 - u) * (1 - u);
  const easeIO = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const frac = v => v - Math.floor(v);
  // deterministic pseudo-random in [0,1) from integer coordinates + seed
  function hash(x, y, s = 0) {
    let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(s | 0, 83492791);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const mixRGB = (a, b, u) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * u));
  const css = ([r, g, b]) => `rgb(${r},${g},${b})`;
  const mix = (a, b, u) => css(mixRGB(hex(a), hex(b), u));
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // Bresenham; colFn(i, n) picks the colour of the i-th of n points; plot(x, y, col) draws one
  function line(plot, x0, y0, x1, y1, colFn) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const pts = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      pts.push([x0, y0]); if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
    }
    pts.forEach(([x, y], i) => plot(x, y, typeof colFn === 'function' ? colFn(i, pts.length) : colFn));
  }
  function disc(cx, cy, r, col, rim) {
    cx = Math.round(cx); cy = Math.round(cy);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = x * x + y * y; if (d > r * r + r * 0.6) continue;
      R(cx + x, cy + y, 1, 1, rim && d > (r - 1) * (r - 1) + 0.5 ? rim : col);
    }
  }

  // ---- palette (shared basics; modules may add their own)
  const C = {
    outline: '#2b1d1a', eye: '#2b1d1a',
    trunk: '#7a4e2c', trunkD: '#56341e', trunkL: '#9b6a3e',
    logL: '#c98b52', log: '#a86b3c', logD: '#734626', ring: '#e8bf86', ringD: '#b5824e',
    stone: '#9aa0a6', stoneD: '#6c7278', stoneL: '#c4c9cd',
    dirt: '#8a5f3c', dirtL: '#a8784d', dirtD: '#6b4a2e',
    grass: '#5aa64a', grassL: '#86d066', grassD: '#4b9140',
    white: '#ffffff', bubble: '#fffdf4', gold: '#ffd84a', lamp: '#ffd36b', lampL: '#fff0b0',
  };

  // horizontal log, 3 px tall, ring at the right end
  function log(x, y, len) {
    R(x, y, len, 1, C.logL); R(x, y + 1, len, 1, C.log); R(x, y + 2, len, 1, C.logD);
    R(x + len, y, 1, 3, C.ring); R(x + len, y + 1, 1, 1, C.ringD); R(x - 1, y + 1, 1, 1, C.logD);
  }
  // log seen end-on (4x4), for the pile
  function logEnd(x, y) {
    R(x + 1, y, 2, 1, C.trunkD); R(x, y + 1, 4, 2, C.trunkD); R(x + 1, y + 3, 2, 1, C.trunkD);
    R(x + 1, y + 1, 2, 2, C.ring); R(x + 1, y + 1, 1, 1, C.ringD);
  }

  // ---- tiny 3x5 font; '*' draws a heart
  const F3 = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
    K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
    P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
    Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
    4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111',
    9: '111101111001110', '!': '010010010000010', '?': '110001010000010', '.': '000000000000010',
    ':': '000010000010000', '-': '000000111000000', '+': '000010111010000', '/': '001001010100100',
    ' ': '000000000000000', "'": '010010000000000', ',': '000000000010100',
  };
  const HEART = ['01010', '11111', '11111', '01110', '00100'];
  function textWidth(s) { let w = 0; for (const ch of s) w += ch === '*' ? 6 : 4; return Math.max(0, w - 1); }
  function text(s, x, y, col) {
    for (const ch of s) {
      if (ch === '*') {
        HEART.forEach((row, j) => { for (let i = 0; i < 5; i++) if (row[i] === '1') R(x + i, y + j, 1, 1, '#e8405e'); });
        x += 6; continue;
      }
      const g = F3[ch.toUpperCase()] || F3['?'];
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === '1') R(x + i, y + j, 1, 1, col);
      x += 4;
    }
  }
  // speech bubble whose tail points down at (x, y)
  function bubble(x, y, s) {
    const w = textWidth(s) + 4, h = 9;
    let bx = Math.round(x - w / 2); bx = Math.max(1, Math.min(W - w - 1, bx));
    const by = y - h - 2;
    R(bx + 1, by, w - 2, h, C.outline); R(bx, by + 1, w, h - 2, C.outline);
    R(bx + 1, by + 1, w - 2, h - 2, C.bubble);
    R(x - 1, by + h - 1, 3, 1, C.bubble); R(x, by + h, 1, 1, C.bubble); R(x, by + h + 1, 1, 1, C.outline);
    R(x - 2, by + h - 1, 1, 1, C.outline); R(x + 2, by + h - 1, 1, 1, C.outline); R(x - 1, by + h, 1, 1, C.outline); R(x + 1, by + h, 1, 1, C.outline);
    text(s, bx + 2, by + 2, C.outline);
  }

  return {
    W, H, GY, L, C, use, get, with: withCtx, R, P, alpha, clamp, lerp, easeIn, easeOut, easeIO, frac, hash,
    hex, mixRGB, css, mix, mk, line, disc, log, logEnd, text, textWidth, bubble,
  };
})();

// Modules register preview sheets here: PREVIEWS[name] = () => [{ name, w, h, scale, draw(ctx) }, ...]
// Rendered by preview.html when the app runs with TIMBER_PREVIEW=<name> TIMBER_SNAPSHOT=<dir>.
var PREVIEWS = window.PREVIEWS || (window.PREVIEWS = {});
