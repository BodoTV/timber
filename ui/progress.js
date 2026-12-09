'use strict';
// Maps "build steps done" (one per grown tree) onto the house milestones.
// Each milestone's weight is scaled so that all of them together take `goal` steps:
// the thesis goal (e.g. 220 trees by late February).

const Progress = (() => {
  const cache = new Map();

  // integer cost per milestone, each ≥ 1, summing exactly to goal (goal ≥ number of milestones)
  function costs(weights, goal) {
    const key = weights.join(',') + '|' + goal;
    if (cache.has(key)) return cache.get(key);
    const n = weights.length, total = weights.reduce((a, b) => a + b, 0);
    goal = Math.max(n, Math.round(goal));
    const exact = weights.map(w => w * goal / total);
    const c = exact.map(v => Math.max(1, Math.floor(v)));
    let diff = goal - c.reduce((a, b) => a + b, 0);
    // hand out the remainder by largest fractional part (or take back from the biggest)
    const order = exact.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).map(p => p[1]);
    for (let k = 0; diff > 0; k = (k + 1) % n) { c[order[k]]++; diff--; }
    while (diff < 0) { const i = c.indexOf(Math.max(...c)); c[i]--; diff++; }
    cache.set(key, c);
    return c;
  }

  // progress after `steps` build steps: fs[i] in [0,1] per milestone, plus where we are
  function at(steps, cs) {
    const fs = [];
    let left = Math.max(0, steps), index = -1, done = 0, cost = 0;
    cs.forEach((c, i) => {
      const d = Math.min(c, left);
      fs.push(d / c); left -= d;
      if (index < 0 && d < c) { index = i; done = d; cost = c; }
    });
    return { fs, index, done, cost, complete: index < 0 };
  }

  // step number g (1-based) builds piece k (1..cost) of milestone m
  function step(g, cs) {
    let s = g;
    for (let m = 0; m < cs.length; m++) { if (s <= cs[m]) return { m, k: s, cost: cs[m] }; s -= cs[m]; }
    return null;
  }

  return { costs, at, step };
})();
