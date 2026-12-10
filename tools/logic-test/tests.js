var out = [];
function ok(c, msg) { out.push((c ? 'ok   ' : 'FAIL ') + msg); }
function run() { Timer._setClock(() => fakeNow);
  const MIN = 60000, s = () => Timer.state;
  ok(s().timerState === "idle" && s().sessions === 0, 'starts idle');
  Timer.start('work', 25);
  fakeNow += 12.5 * MIN;
  ok(Math.abs(Timer.model(fakeNow).treeP - 0.5) < 1e-9, 'tree half grown at half time');
  Timer.togglePause(); fakeNow += 10 * MIN;
  ok(Math.abs(Timer.model(fakeNow).treeP - 0.5) < 1e-9, 'pause freezes the tree');
  Timer.togglePause();
  fakeNow += 12.5 * MIN;
  ok(Timer.tick(fakeNow) === 'work', 'tick reports work done');
  ok(s().sessions === 1 && s().treeGrown && Timer.pile() === 0, 'session counted, tree standing, pile empty');
  ok(Timer.workedToday(fakeNow) === 25 * MIN, 'focused today = 25m (pause not counted): ' + Timer.hm(Timer.workedToday(fakeNow)));
  ok(Timer.tick(fakeNow + 1000) === null, 'no second done event');
  Timer.addMinutes(5);  // keep working
  fakeNow += 5 * MIN; Timer.tick(fakeNow);
  ok(s().sessions === 1, 'overtime extension does not count a second tree');
  ok(Timer.model(fakeNow).treeP === 1, 'tree stays grown in the extension');
  // break
  Timer.start('break', 5);
  ok(JSON.stringify(s().plan) === JSON.stringify({ chop: true, from: 0, to: 1, pileBefore: 0 }), 'break plan: chop + build stage 1');
  ok(s().built === 1 && !s().treeGrown, 'stage recorded as built');
  const tl = Scene.timeline(s().plan, 300, 220);
  out.push('     timeline: ' + tl.map(x => x.k + '@' + x.t0.toFixed(1) + '+' + (x.d === Infinity ? 'inf' : x.d.toFixed(1))).join(' '));
  ok(tl[tl.length - 1].k === 'rest' && tl[tl.length - 1].t0 <= 300 * 0.85 + 1e-9, 'rest starts before the break ends');
  fakeNow += 2 * MIN;
  const m = Timer.model(fakeNow);
  ok(Math.abs(m.elapsedSec - 120) < 1e-9, 'break elapsed 120s');
  out.push('     at 2:00 the scene says: ' + Scene.describe(m));
  Timer.addMinutes(3);
  ok(Math.abs(Timer.model(fakeNow).elapsedSec - 120) < 1e-9, 'adding minutes keeps the animation position');
  fakeNow += 6 * MIN;
  ok(Timer.tick(fakeNow) === 'break', 'break done');
  Timer.addMinutes(5);
  ok(Timer.model(fakeNow).elapsedSec >= 8 * 60 - 1, 'extending a finished break continues the animation (' + Timer.model(fakeNow).elapsedSec + 's)');
  // skip a break twice -> pile
  for (let i = 0; i < 2; i++) { Timer.start('work', 25); fakeNow += 25 * MIN; Timer.tick(fakeNow); }
  ok(s().sessions === 3 && s().treeGrown && Timer.pile() === 1, 'skipped break: 1 log on the pile + 1 standing tree');
  Timer.start('break', 10);
  ok(JSON.stringify(s().plan) === JSON.stringify({ chop: true, from: 1, to: 3, pileBefore: 1 }), 'next break builds 2 stages (tree + pile)');
  out.push('     at 1:30 the scene says: ' + Scene.describe(Timer.model(fakeNow + 90000)));
  ok(Timer.pile() === 0, 'pile used up');
  // short work + very short break
  Timer.start('work', 1); fakeNow += MIN; Timer.tick(fakeNow);
  Timer.start('break', 1);
  const tl2 = Scene.timeline(s().plan, 60, 220);
  ok(tl2[tl2.length - 1].t0 <= 51 + 1e-9, 'a 1-minute break still fits the whole animation (rest at ' + tl2[tl2.length - 1].t0.toFixed(1) + 's)');
  // milestones and the thesis goal
  const W = House.MILESTONES.map(m => m.weight);
  ok(House.MILESTONES.length === 17 && House.MILESTONES[6].id === 'doghouse', '17 milestones, dog house 7th');
  for (const g of [17, 100, 220, 333]) {
    const cs = Progress.costs(W, g);
    ok(cs.reduce((a, b) => a + b, 0) === g && cs.every(c => c >= 1), 'costs sum to the goal ' + g + ': ' + cs.join(','));
  }
  const cs = Progress.costs(W, 220);
  const p0 = Progress.at(0, cs), pAll = Progress.at(220, cs), p5 = Progress.at(cs[0] + 2, cs);
  ok(p0.index === 0 && p0.fs.every(f => f === 0), 'nothing built at 0');
  ok(pAll.complete && pAll.fs.every(f => f === 1), 'everything built at the goal');
  ok(p5.index === 1 && p5.fs[0] === 1 && Math.abs(p5.fs[1] - 2 / cs[1]) < 1e-9, 'partial second milestone');
  ok(Progress.step(cs[0] + 1, cs).m === 1 && Progress.step(cs[0], cs).k === cs[0], 'step -> milestone mapping');
  // reaching the goal: more trees become firewood
  const st0 = s();
  st0.sessions = 219; st0.built = 219; st0.goal = 220; st0.treeGrown = false; st0.timerState = 'idle';
  Timer.start('work', 1); fakeNow += MIN; Timer.tick(fakeNow);
  Timer.start('break', 5);
  ok(s().plan.to === 220 && s().built === 220, 'last tree completes the house');
  const tlF = Scene.timeline(s().plan, 300, 220);
  ok(tlF.some(x => x.k === 'cheer' && x.finale), 'finale celebration on the last step');
  Timer.start('work', 1); fakeNow += MIN; Timer.tick(fakeNow);
  Timer.start('break', 5);
  ok(s().built === 220 && s().plan.to === 220 && s().plan.chop, 'after the goal: tree still chopped, nothing built');
  ok(Scene.timeline(s().plan, 300, 220).some(x => x.k === 'carry' && x.stack), '...and stacked as firewood');
  ok(Timer.pile() === 1, 'firewood on the pile');
  // pace
  st0.goalStart = '2026-12-09'; st0.targetDate = '2027-02-26'; st0.goal = 220; st0.sessions = 0;
  const pc = Timer.pace(new Date(2026, 11, 9, 12).getTime());
  ok(pc.workdays > 50 && pc.workdays < 60 && pc.perDay > 3.5 && pc.perDay < 4.5, 'pace: ' + pc.workdays + ' workdays, ' + pc.perDay.toFixed(2) + '/day');
  st0.sessions = 0; st0.built = 0;

  // stop early: no tree
  const before = s().sessions;
  Timer.start('work', 25); fakeNow += 10 * MIN; Timer.stop();
  ok(s().sessions === before && !s().treeGrown, 'stopping early grows no tree');

  // save hook, reset, replace
  let saves = 0; Timer.onSave(() => saves++);
  Timer.setGoal(300, '2027-02-20'); Timer.start('work', 25); fakeNow += 26 * MIN; Timer.tick(fakeNow);
  ok(saves >= 3, 'every change reaches the save hook (' + saves + ')');
  Timer.reset();
  ok(s().sessions === 0 && s().built === 0 && s().timerState === 'idle' && !s().treeGrown && s().plan === null, 'reset clears the progress');
  ok(s().goal === 300 && s().targetDate === '2027-02-20' && s().goalStart === Timer.todayKey(), 'reset keeps the goal');
  const n = saves; Timer.replace({ sessions: 7, built: 6, timerState: 'paused', pausedRemaining: 60000 });
  ok(s().sessions === 7 && s().goal === 220 && Timer.remaining(fakeNow) === 60000 && saves === n, 'replace takes a remote state without saving back');
  // Aachen: scene hour from the sun, weather mapping
  const U = (y, mo, d, h, mi) => Date.UTC(y, mo - 1, d, h, mi);
  const hr = ms => Aachen.hour(ms), f2 = v => v.toFixed(2);
  ok(Math.abs(Aachen.elevation(U(2026, 6, 21, 11, 37)) - 62.6) < 0.5, 'Aachen midsummer noon sun at ~62.6 deg: ' + f2(Aachen.elevation(U(2026, 6, 21, 11, 37))));
  ok(Math.abs(Aachen.elevation(U(2026, 12, 21, 11, 30)) - 15.8) < 0.5, 'Aachen midwinter noon sun at ~15.8 deg');
  ok(Math.abs(hr(U(2026, 12, 10, 7, 28)) - 6) < 0.15, 'Dec 10, 08:28 CET (sunrise) is scene 6: ' + f2(hr(U(2026, 12, 10, 7, 28))));
  ok(hr(U(2026, 12, 10, 11, 30)) > 11 && hr(U(2026, 12, 10, 11, 30)) < 15, 'Dec 10, 12:30 CET is midday: ' + f2(hr(U(2026, 12, 10, 11, 30))));
  ok(hr(U(2026, 12, 10, 15, 45)) > 20 && hr(U(2026, 12, 10, 15, 45)) < 21.5, 'Dec 10, 16:45 CET is dusk: ' + f2(hr(U(2026, 12, 10, 15, 45))));
  ok(hr(U(2026, 12, 10, 17, 30)) >= 21, 'Dec 10, 18:30 CET is night: ' + f2(hr(U(2026, 12, 10, 17, 30))));
  ok(hr(U(2026, 6, 21, 19, 30)) > 17 && hr(U(2026, 6, 21, 19, 30)) < 20, 'Jun 21, 21:30 CEST is sunset time: ' + f2(hr(U(2026, 6, 21, 19, 30))));
  ok(hr(U(2026, 6, 21, 3, 0)) > 4.5 && hr(U(2026, 6, 21, 3, 0)) < 6, 'Jun 21, 05:00 CEST is dawn: ' + f2(hr(U(2026, 6, 21, 3, 0))));
  let worst = 0;
  for (const start of [U(2026, 12, 8, 0, 0), U(2026, 3, 27, 0, 0), U(2026, 6, 19, 0, 0)]) {
    let prev = hr(start);
    for (let k = 1; k < 3 * 1440; k++) { const h = hr(start + k * 60000), dh = ((h - prev) % 24 + 24) % 24; worst = Math.max(worst, dh); prev = h; }
  }
  ok(worst < 0.1, 'scene hour moves forward smoothly, never jumps (max step ' + worst.toFixed(3) + ' h/min)');
  const dz = Aachen.fromApi({ weather_code: 53, cloud_cover: 100, wind_speed_10m: 25, temperature_2m: 10.5, precipitation: 0.23, snow_depth: 0 });
  ok(dz.rain === 0.2 && dz.cloud === 1 && dz.wind === 0.5 && !dz.storm && dz.snow === 0 && dz.label === 'drizzle', 'drizzle maps onto rain');
  const sn = Aachen.fromApi({ weather_code: 85, cloud_cover: 40, snow_depth: 0.05 });
  ok(sn.snow > 0 && sn.rain === 0 && sn.cloud >= 0.85 && Math.abs(sn.snowCover - 0.5) < 1e-9, 'snow showers: snow, clouds, half snow cover');
  ok(Aachen.fromApi({ weather_code: 95 }).storm && Aachen.fromApi({ weather_code: 45 }).fog > 0, 'storm and fog codes');
  ok(Aachen.fromApi({ weather_code: 1, cloud_cover: 20 }).cloud === 0.2, 'clear-ish sky keeps its cloud cover');
  return out.join('\n');
}
