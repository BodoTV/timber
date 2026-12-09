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
  return out.join('\n');
}
