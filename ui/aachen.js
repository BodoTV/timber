'use strict';
// The scene lives in Aachen: its time of day follows the real sun over Aachen and its weather
// follows the real weather there (Open-Meteo, free, no key), wherever the viewer happens to be.
//
// Aachen.hour(ms)   scene hour 0..24 for a moment, from the sun's actual elevation over Aachen.
//                   The scene's sky is keyed to "sunrise at 6, sunset at 20"; this maps the real
//                   twilight, sunrise, noon and sunset onto those keyframes, so a December
//                   afternoon at 16:45 is dusk and 18:00 is night, like outside.
// Aachen.weather()  the current weather as the scene draws it (null until the first fetch).
// Aachen.start()    begins fetching (every 15 min). Dev: ?wx=rain|snow|storm|fog|overcast|clear
//                   forces a weather, ?hour=21.5 forces the scene hour.

const Aachen = (() => {
  const LAT = 50.776, LON = 6.084, TZ = 'Europe/Berlin';
  const RAD = Math.PI / 180, DAY = 86400000, HOUR = 3600000;
  const URL_API = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
    '&current=temperature_2m,weather_code,cloud_cover,precipitation,snow_depth,wind_speed_10m&timezone=' + encodeURIComponent(TZ);

  // ------------------------------------------------------------------ the sun
  // The sun's declination and local hour angle (radians; hour angle 0 at solar noon) at a moment,
  // from low-precision almanac formulas (good to a fraction of a degree).
  function sun(ms) {
    const d = ms / DAY - 10957.5;                                   // days since J2000.0
    const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    const H = ((18.697374558 + 24.06570982441908 * d) * 15 + LON) * RAD - ra;
    return { dec, H: Math.atan2(Math.sin(H), Math.cos(H)) };
  }
  // solar elevation over Aachen in degrees
  function elevation(ms) {
    const { dec, H } = sun(ms);
    return Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(H)) / RAD;
  }
  const hourAngle = ms => sun(ms).H / RAD;
  // moment the elevation crosses `deg` between a and b (elevation monotonic there), or null
  function crossing(a, b, deg) {
    let fa = elevation(a) - deg;
    if (fa * (elevation(b) - deg) > 0) return null;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2, fm = elevation(m) - deg;
      if (fa * fm <= 0) b = m; else { a = m; fa = fm; }
    }
    return (a + b) / 2;
  }
  // [real moment, scene hour] pairs for the solar day around a UTC date; scene hours run on past 24
  const MORNING = [[-12, 4.5], [-0.833, 6], [5, 7.5]], EVENING = [[5, 17], [-0.833, 20], [-6, 21], [-12, 22]];
  function anchors(dayMs, k) {
    let noon = dayMs + (12 - LON / 15) * HOUR;
    for (let i = 0; i < 2; i++) noon -= hourAngle(noon) / 15 * HOUR;
    const off = 24 * k, mid0 = noon - 12 * HOUR, mid1 = noon + 12 * HOUR, out = [[mid0, off]];
    for (const [deg, h] of MORNING) { const t = crossing(mid0, noon, deg); if (t !== null) out.push([t, h + off]); }
    out.push([noon, 13 + off]);
    for (const [deg, h] of EVENING) { const t = crossing(noon, mid1, deg); if (t !== null) out.push([t, h + off]); }
    return out;
  }
  let anchorDay = NaN, anchorList = null, forcedHour = null;
  function hour(ms) {
    if (forcedHour !== null) return forcedHour;
    const day = Math.floor(ms / DAY) * DAY;
    if (day !== anchorDay) {
      anchorList = [].concat(...[-1, 0, 1].map(k => anchors(day + k * DAY, k)));
      anchorDay = day;
    }
    const A = anchorList;
    for (let i = 0; i < A.length - 1; i++) {
      const [t0, h0] = A[i], [t1, h1] = A[i + 1];
      if (ms >= t0 && ms < t1) return (((h0 + (h1 - h0) * (ms - t0) / (t1 - t0)) % 24) + 24) % 24;
    }
    return 12;                                                       // not reached: the list spans 3 days
  }

  // ------------------------------------------------------------------ the weather
  // WMO weather codes -> [label, rain, snow, fog, storm]
  const WMO = {
    0: ['clear', 0, 0, 0], 1: ['mostly clear', 0, 0, 0], 2: ['partly cloudy', 0, 0, 0], 3: ['overcast', 0, 0, 0],
    45: ['fog', 0, 0, 0.7], 48: ['freezing fog', 0, 0, 0.85],
    51: ['light drizzle', 0.12, 0, 0], 53: ['drizzle', 0.2, 0, 0], 55: ['heavy drizzle', 0.3, 0, 0],
    56: ['freezing drizzle', 0.15, 0, 0], 57: ['freezing drizzle', 0.3, 0, 0],
    61: ['light rain', 0.35, 0, 0], 63: ['rain', 0.55, 0, 0], 65: ['heavy rain', 0.85, 0, 0],
    66: ['freezing rain', 0.4, 0, 0], 67: ['freezing rain', 0.8, 0, 0],
    71: ['light snow', 0, 0.3, 0], 73: ['snow', 0, 0.55, 0], 75: ['heavy snow', 0, 0.85, 0], 77: ['snow grains', 0, 0.25, 0],
    80: ['rain showers', 0.4, 0, 0], 81: ['rain showers', 0.6, 0, 0], 82: ['heavy showers', 0.9, 0, 0],
    85: ['snow showers', 0, 0.45, 0], 86: ['heavy snow showers', 0, 0.8, 0],
    95: ['thunderstorm', 0.7, 0, 0, true], 96: ['thunderstorm, hail', 0.85, 0, 0, true], 99: ['thunderstorm, hail', 0.85, 0, 0, true],
  };
  const clamp = v => Math.max(0, Math.min(1, v));
  // Open-Meteo "current" block -> what the scene draws (Scene.render's wx), plus label and temperature
  function fromApi(c) {
    const code = c.weather_code ?? 0, [label, rain0, snow, fog, storm] = WMO[code] || WMO[3];
    let cloud = c.cloud_cover != null ? c.cloud_cover / 100 : [0.05, 0.25, 0.5, 1][code] ?? 0.9;
    const rain = rain0 || (snow === 0 && c.precipitation > 0.1 ? 0.12 : 0);
    if (rain || snow || storm) cloud = Math.max(cloud, 0.85);
    if (fog) cloud = Math.max(cloud, 0.6);
    return { cloud: clamp(cloud), rain, snow, fog, storm: !!storm, wind: clamp((c.wind_speed_10m || 0) / 50),
             snowCover: clamp((c.snow_depth || 0) / 0.1), label, temp: c.temperature_2m, code };
  }
  const PRESETS = {
    clear: { weather_code: 0, cloud_cover: 5 }, cloudy: { weather_code: 2, cloud_cover: 50 }, overcast: { weather_code: 3, cloud_cover: 100 },
    drizzle: { weather_code: 53, cloud_cover: 100, wind_speed_10m: 20 }, rain: { weather_code: 63, cloud_cover: 100, wind_speed_10m: 25 },
    snow: { weather_code: 73, cloud_cover: 100, snow_depth: 0.06, wind_speed_10m: 8 }, fog: { weather_code: 45, cloud_cover: 80 },
    storm: { weather_code: 95, cloud_cover: 100, wind_speed_10m: 45 },
  };

  const KEY = 'timber.aachenWeather', EVERY = 15 * 60000, MAX_AGE = 3 * HOUR;
  let current = null, fetchedAt = 0, timer = null;
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && Date.now() - s.at < MAX_AGE) { current = fromApi(s.c); fetchedAt = s.at; }
    } catch (e) { /* ignore a broken cache */ }
  }
  let busy = false;
  function refresh() {
    if (busy) return;
    busy = true;
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
    fetch(URL_API, { signal: ctl.signal, cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => {
        const c = j.current;
        if (!c) throw new Error('no current weather');
        current = fromApi(c); fetchedAt = Date.now();
        try { localStorage.setItem(KEY, JSON.stringify({ at: fetchedAt, c })); } catch (e) { /* storage full or blocked */ }
      })
      .catch(e => {
        console.warn('weather:', e);
        if (Date.now() - fetchedAt > MAX_AGE) current = null;        // too old to pretend: fall back to fair weather
      })
      .then(() => { clearTimeout(to); busy = false; });
  }
  function start() {
    const q = new URLSearchParams(location.search);
    if (q.get('hour') !== null && isFinite(+q.get('hour'))) forcedHour = ((+q.get('hour') % 24) + 24) % 24;
    const p = PRESETS[q.get('wx')];
    if (p) { current = fromApi(p); return; }
    load();
    if (Date.now() - fetchedAt > EVERY - 60000) refresh();
    if (!timer) timer = setInterval(() => { if (Date.now() - fetchedAt >= EVERY) refresh(); }, 60000);
    // after sleeping or a hidden tab, catch up right away
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - fetchedAt >= EVERY) refresh(); });
  }

  // Aachen's wall-clock time, e.g. "16:45"
  function clock(ms) {
    try { return new Date(ms).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
    catch (e) { return ''; }
  }

  return { hour, elevation, anchors, fromApi, weather: () => current, start, clock, PRESETS };
})();
