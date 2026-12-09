'use strict';
// Dev hook: with TIMBER_PREVIEW set, switch to the module preview page before the app starts.
window.__TAURI__?.core?.invoke('preview_target').then(t => { if (t) location.replace('preview.html#' + t); }).catch(() => {});
