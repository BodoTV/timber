# Timber 🌳🪓🏠

A pixel-art pomodoro timer that runs in the browser, so friends can watch along. While you **work**, a tree grows from a seed. When the
session is done the tree is fully grown (with apples). In your **break**, two friends
show up (her: black beanie, olive jacket, jeans; him: blue cap, glasses, beige
jacket) with their Doberman. They chop the tree down (*TIMBER!*), haul the logs over and build the next
piece of their homestead. Then they relax until the break is over.

**One house, built over the whole thesis.** Every finished work session grows one tree,
and every tree builds one step. The homestead has 17 milestones, spread over the goal
(default: **220 trees by 26 Feb 2027**, the end of the master thesis):

| # | milestone | # | milestone |
|---|-----------|---|-----------|
| 1 | foundation | 10 | second floor |
| 2 | log walls | 11 | balcony |
| 3 | door and windows | 12 | climbing plants |
| 4 | roof | 13 | vegetable garden |
| 5 | chimney | 14 | sauna |
| 6 | flower beds | 15 | trampoline |
| 7 | dog house 🐕 | 16 | pool |
| 8 | new paint | 17 | string lights + graduation flag 🎓 |
| 9 | porch | | |

Big milestones (second floor, sauna, pool) take many trees and visibly grow a little in
every break. Once something is built, the friends use it in their free time: jumping on
the trampoline, swimming, sauna, playing fetch with the dog. While you work, the dog
naps (in its own dog house once that's built). Below the clock you see the current milestone, overall
progress, and whether you're ahead of or behind a steady pace to the target date (with
the trees per workday still needed). Change the date or number of trees under
**Settings**.

The scene lives in **Aachen**, wherever you watch it from. The sky follows the real sun
over Aachen (dawn, day, sunset, stars at night, with lit windows and a glowing campfire), so
on a December afternoon it gets dark around half past four, in June not before ten. The weather is
Aachen's current weather from [Open-Meteo](https://open-meteo.com) (free, no key,
refreshed every 15 minutes): clouds and grey skies, drizzle, rain, snow (lying snow too),
fog and thunderstorms. Aachen's time and weather are shown at the bottom.

Rules of the forest:
- A work session only counts if the timer runs out (any length works).
- Skip a break and the grown tree goes onto the **log pile**. The next break builds all of it.
- Stopping a work session early means no tree, but nothing is lost either.
- After the goal is reached, new trees become firewood.

## Using it

Open the GitHub Pages site (`https://<user>.github.io/timber/`). Everyone who opens it sees
the same timer and the same house, live. Whoever has connected a GitHub token controls it;
everyone else watches (no buttons, just the scene, the clock and the progress).

- **Start work / Start break** presets, or a custom number of minutes
- **Pause / Resume**, **Stop**, **+5 / +10 / +15 min**
- **Scroll** on the clock or the scene: ±1 minute. **Middle-click**: pause
- **Space**: pause/resume. **H**: hide the controls (just the scene and the clock)
- "Focused today", trees grown, the current milestone and the pace are shown at the bottom
- **Settings**: thesis goal, browser notifications when a timer runs out, **Reset progress**
  (back to an empty plot; the goal stays), and the token

Timers keep running while every tab is closed: the state stores end times, not a countdown.

## How the sharing works

The page is static (GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to
`main`). The shared state is a small `state.json` on the `state` branch of this repo
(`ui/sync.js`):

- Watchers read it through the GitHub API about every 75 s (GitHub allows 60 anonymous
  requests per hour and IP address), and right away when the tab comes back to the front.
  So a watcher sees a new timer within about a minute; the countdown and the animation then
  run in their browser.
- The controller's browser writes every change (start, pause, reset, a finished timer) as a
  commit to the `state` branch, and checks for changes every 15 s.
- The repo and everything on the page are public; that's intended. Only writing needs the token.

### Becoming the controller (once per browser)

1. GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained tokens →
   Generate new token*.
2. *Repository access*: only this repository. *Permissions → Contents*: **Read and write**.
   Pick an expiry after the thesis deadline.
3. On the site: **Settings → Control this timer**, paste the token, **Connect**.

The token is stored only in that browser (localStorage). **Forget** removes it.

### Setting up the repo (once)

1. Push `main` and the `state` branch (an orphan branch holding just `state.json`).
2. GitHub → repo *Settings → Pages → Build and deployment → Source*: **GitHub Actions**.
3. The *Pages* workflow deploys `ui/`; the site URL shows up in the workflow run.

## Project layout

```
ui/                 the whole app: plain HTML/CSS/JS, no build step
  core.js           shared pixel-art toolkit + scene layout (240×135 px)
  people.js         the two friends (all poses, tools)
  tree.js           the growing / falling tree
  dog.js            the Doberman
  house.js          the homestead and its 17 milestones
  progress.js       maps trees onto milestones for a given goal
  scene.js          sky, weather, land, choreography of breaks and free time
  aachen.js         the sun over Aachen -> scene time of day; Aachen's weather (Open-Meteo)
  timer.js          timer state machine, goal and pace
  sync.js           shared state via state.json on the `state` branch (web version only)
  app.js            clock, controls, settings, snapshot mode
  preview.html/.js  dev: render one module's preview sheets (TIMBER_PREVIEW=people|tree|house)
src-tauri/          optional desktop shell (Tauri 2); also renders the art snapshots below
tools/logic-test/   timer + choreography tests (run.sh)
tools/web-test/     sync test: mock GitHub API + controller and watcher pages in headless Chromium
tools/make_icons.py regenerates the icons from a 16×16 pixel tree
.github/workflows/  Pages deployment
```

## Development

Try the web version locally against a fake GitHub API:

```sh
python3 tools/web-test/mock_github.py
# controller: http://127.0.0.1:8765/index.html?repo=me/timber&api=http://127.0.0.1:8765&poll=2
#             (Settings → token: anything)
# watcher:    the same URL with localhost instead of 127.0.0.1 (separate storage)
```

Without `?repo=` (e.g. opening `ui/index.html` as a file) the page runs on its own with
local state only.

To try other weather or times of day, add `?wx=clear|cloudy|overcast|drizzle|rain|snow|fog|storm`
and/or `?hour=21.5` (scene hour: sunrise is 6, sunset 20) to the URL.

### Tests

```sh
tools/logic-test/run.sh     # timer state machine + break choreography, fake clock (qml6)
tools/web-test/run.sh DIR   # controller/watcher sync end to end, screenshots into DIR
```

### Checking the art without clicking through a whole session

The desktop shell can render test scenes. Needs Rust plus WebKitGTK 4.1.

```sh
cd src-tauri
TIMBER_SNAPSHOT=/some/dir cargo run
```

This renders about 45 test scenes (tree growth, the full break choreography, building every
milestone, free-time activities, day/sunset/night, weather, close-ups) as PNGs into `/some/dir` and
quits. `TIMBER_PREVIEW=people` (or `tree`, `house`, `dog`) together with `TIMBER_SNAPSHOT`
renders that module's own preview sheets instead. Plain `cargo run` opens Timber as a desktop
app with its own local state (no sharing).

The `ui/` files are embedded at compile time, and only files that existed at the last build
are watched. After adding a new file, `touch src-tauri/build.rs`.
