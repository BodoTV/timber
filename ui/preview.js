'use strict';
// Dev tool: TIMBER_PREVIEW=<module> TIMBER_SNAPSHOT=<dir> ./timber
// renders every sheet that module registered in PREVIEWS[<module>] to <dir>/<module>-<name>.png, then quits.
(async () => {
  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
  const which = location.hash.slice(1);
  const log = [];
  try {
    const make = PREVIEWS[which];
    if (!make) throw new Error('no previews registered for "' + which + '" (script error in that module?)');
    for (const sheet of make()) {
      const off = PX.mk(sheet.w, sheet.h), g = off.getContext('2d');
      g.imageSmoothingEnabled = false;
      PX.use(g);
      sheet.draw(g);
      const k = sheet.scale || 4, big = PX.mk(sheet.w * k, sheet.h * k), bg = big.getContext('2d');
      bg.imageSmoothingEnabled = false;
      bg.drawImage(off, 0, 0, big.width, big.height);
      const blob = await new Promise(r => big.toBlob(r, 'image/png'));
      await invoke('save_snapshot', { name: which + '-' + sheet.name, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) });
      log.push('ok ' + sheet.name);
    }
  } catch (e) {
    log.push('ERROR ' + e + '\n' + (e.stack || ''));
  }
  const enc = new TextEncoder().encode(log.join('\n') + '\n');
  await invoke('save_snapshot', { name: which + '-log', bytes: Array.from(enc) }).catch(() => {});
  invoke('quit');
})();
window.addEventListener('error', e => {
  const enc = new TextEncoder().encode('SCRIPT ERROR ' + e.message + ' at ' + e.filename + ':' + e.lineno + '\n');
  window.__TAURI__.core.invoke('save_snapshot', { name: 'error-' + Date.now(), bytes: Array.from(enc) });
});
