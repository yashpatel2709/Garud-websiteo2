# GARUD: AI-assisted aerial perception and mission simulation

The project website of **GARUD**, by team **YASH and KAIVAL**: an experimental robotics software platform for computer vision, mapping virtual mock mines from the air, safe route planning, human gesture interaction and simulated mission guidance.

Live site (after GitHub Pages is switched on): https://yashpatel2709.github.io/Garud-websiteo2/

It is a static site: plain HTML, CSS and JavaScript, no build step, no server. The only outside request is the Google Fonts stylesheet; without internet the page falls back to system fonts and everything else works offline, also opened straight from disk (`index.html`).

## What is on it

| Section | What it does |
|---|---|
| Overview | What the project is, with four verified numbers, each labelled with where it comes from |
| Mission control | The whole mission in the browser: pre-arm checks, survey, mapping, A* route, gesture lock, guidance, replanning, landing. 2D map or 3D view (overview / follow / chase cameras, lite mode), drone camera, telemetry, event timeline, gesture buttons, kill switch, full screen, 12-step guided tour |
| Path lab | The planner on its own: example and seeded random fields, clearance slider, raw grid route against the simplified route, A* against Dijkstra, no-route display |
| Gesture lab | The six gestures with skeleton drawings, hold times and what each has been validated on |
| Architecture | Clickable diagram of the real modules: source file, input, output, tests and validation status |
| Evidence centre | Raspberry Pi 5 measurements, synthetic mapping results, test and simulation counts, a status matrix and limitations; empty labelled slots for evidence not collected yet |
| Journey, Team | How the project went; who built what |
| Present | Full-screen 8-step presentation (arrow keys, auto-advance, replay, exit) |

Every result is labelled with one of five categories: *Verified on hardware*, *Tested using recorded input*, *Tested in simulation*, *Implemented, not hardware-validated*, *Future work*. Everything that moves on the site is simulated, with virtual mock objects.

## Files

```
index.html              the page
css/garud.css           the design system and layout
js/data.js              EVERY number and status on the site, with its source
js/planner.js           port of garud_map/grid.py + planner.py (verified identical, see tests)
js/mission.js           mission simulation, 2D map, drone camera, panels, guided tour
js/view3d.js            3D view (three.js)
js/lab.js               path lab
js/pages.js             overview strip, gestures, architecture, evidence, journey, presentation mode
assets/                 logo, share image, evidence images (synthetic, labelled in the image)
vendor/                 three.js r128 and OrbitControls (MIT licence, vendor/three-LICENSE.txt)
tests/selftest.py       browser self-test (headless Edge or Chrome)
tests/check_planner_port.py   JS planner against the Python planner in the GARUD repository
```

## Tests

```
python tests/selftest.py                                   # needs Edge or Chrome; no packages
python tests/check_planner_port.py <GARUD repository>      # needs node and the GARUD venv (numpy)
```

`selftest.py` checks that the page loads without JavaScript errors, that the mission reaches DONE on 12 seeds without the person ever coming within 1 m of a mock mine, that the guided tour and the presentation run through, and that the path lab finds a route.

## Adding Raspberry Pi evidence

Every number comes from `js/data.js`. Change it there; nothing else needs editing.

1. **A new Pi run.** Add an entry to `pi.runs` with the run folder name, date, input size, minutes, average FPS (and low), peak temperature and throttling, copied from the run's `run_info.json` / summary. The charts, table and overview strip update by themselves. Leave a value out if it was not recorded; do not estimate it.
2. **Videos and photos.** Drop the file at the path named in `slots` and it appears in place of the empty slot, no code change:
   - `assets/evidence/pi_tracking.mp4`: Pi camera video of person tracking (`garud_pi/main.py` on the Pi, saved annotated video). H.264 MP4, a few MB; a 20 to 40 s clip is enough.
   - `assets/evidence/gesture_trials.mp4`: `tools/gesture_trials.py --rounds 10 --save-video` on the Pi camera.
   - `assets/evidence/real_map.jpg`: a frame of `front_map.py` over real coloured props.
   - `assets/prototype.jpg`: a photo of the built prototype (also replaces the concept illustration at the top).
3. **Promote a capability.** When something is measured on hardware, change its `cat` in `matrix` (and in the gesture or architecture entries in `js/pages.js`) from `impl` or `sim` to `hw` or `rec`, and write what was measured in `note`.
4. Run `python tests/selftest.py`, then commit and push.

## Deploying on GitHub Pages

1. Push this folder to the `main` branch of the repository.
2. On GitHub: **Settings > Pages > Build and deployment > Source: Deploy from a branch**, branch **main**, folder **/ (root)**, Save.
3. After a minute the site is at `https://<user>.github.io/<repository>/`. The `.nojekyll` file makes Pages serve the files as they are.

Any other static host works too (copy the folder). For a laptop demo without internet, open `index.html` directly.

## Honesty rules this site follows

- No number appears that was not measured; the source of each is in `js/data.js`.
- Synthetic, simulated and hardware results are never mixed; each carries its label.
- Mock mines are virtual, inert competition props. The site is a software demonstration, not a validated mine-detection or field-guidance system.
- The drawing at the top is a concept illustration and says so.

The three.js library is © its authors, MIT licence. Everything else © 2026 YASH and KAIVAL.
