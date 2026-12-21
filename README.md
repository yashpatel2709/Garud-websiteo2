# GARUD: AI-assisted aerial perception and mission simulation

The project website of **GARUD**, by team **YASH and KAIVAL**: an experimental robotics software platform for computer vision, mapping virtual mock mines from the air, safe route planning, human gesture interaction and simulated mission guidance.

Live site (after GitHub Pages is switched on): https://yashpatel2709.github.io/Garud-websiteo2/

It is a static site: plain HTML, CSS and JavaScript, no build step, no server. It loads nothing from the internet: fonts are system fonts (IBM Plex is used only if it is installed), and it works offline, also opened straight from disk (`index.html`).

## What is on it

| Section | What it does |
|---|---|
| Overview | Team GARUD logo; a 3D concept scene (drone, camera footprint, virtual mock mines with 1 m rings, a planned route that keeps 1.27 m clearance, a person following); a still drawing when WebGL is off; the Detect → Map → Plan → Guide → Verify story; four verified numbers |
| How it works | The 8-step pipeline (camera input → object detection → person tracking → ground projection → hazard mapping → safety grid → A* → gesture-guided instructions). Each step: input, output, method, source module, limitations, validation category. 30-second walk-through |
| Mission control | The whole mission in the browser: pre-arm checks, survey, mapping, animated A* search and straightening, gesture lock, guidance, replanning, landing. 2D, 3D or 2D + 3D; follow, overhead, chase, first-person and overview cameras; current objective and next action; progress; the person's closest approach; replay and timeline scrubbing (click a time in the event log to go back); event explanations; 9 scenarios (below); full screen; 12-step guided tour |
| Path lab | The planner on its own: example and seeded random fields, clearance slider, raw grid route against the simplified route, A* against Dijkstra, no-route display |
| Gesture lab | The six gestures drawn as people with the pose keypoints, hold times and what each has been validated on |
| Hardware | Exploded concept drawing with only documented components, each marked confirmed, proposed, pending integration or simulation only; no invented weights, sizes or flight times |
| Architecture | Clickable diagram of the real modules: source file, input, output, tests, validation status and who built it |
| Evidence centre | Five categories, each with its own block: recorded camera evidence (empty labelled slots), live bench measurements (Pi 5, with how to read them), simulation, synthetic input, planned or unverified; then a status matrix and limitations |
| Journey, Team | How the project went; who built what |
| Judges' demo | A 90-second hands-free run of one simulated mission in 7 chapters (challenge, solution, survey and mapping, planning, gesture guidance, failure and replan, results and future work). Pause, previous, next, replay, exit; Space and arrow keys; Escape closes |
| Present | Full-screen 10-step presentation (arrow keys, auto-advance, replay, exit) |

Every result is labelled with one of five categories: *Recorded camera evidence*, *Live bench measurement*, *Simulation*, *Synthetic input*, *Planned or unverified*. Everything that moves on the site is simulated, with virtual mock objects.

### Mission scenarios

| Scenario | Where the behaviour comes from |
|---|---|
| Full demonstration (default) | A hidden mock mine found while guiding and one stray: replanning on a map change and on deviation (`garud_auto/mission.py`, `garud_map/guide.py`) |
| Normal mission | The mission stages, nothing going wrong |
| Newly discovered mock mine | Replanning when the map changes |
| Blocked route | Project rule: no route → NO_PATH, person told STOP. *Illustrative:* the wall of mock mines, and three of them later removed as false detections |
| Person deviating | > 0.5 m off the route for 0.5 s → BACK, then a new route (guide.py) |
| Lost person | Project rule (mission.py): unseen 2 s → PERSON_LOST, STOP, fly back over the last known position; 10 s → land. *Illustrative:* when the person disappears and reappears |
| Loss of position confidence | Project rule (mission.py POSE_BLIND): no fix for 1.5 s → hold, climb toward 3 m, person WAITs. *Illustrative:* the 3.5 s outage |
| Emergency stop | Project rule (guard.py): kill switch → motors off, latched. *Illustrative:* when it is pressed |
| Low simulated battery | Project rule (fc.yaml): arm at 30 %, land below 20 % (guard FAILSAFE). The 31 % start and the 0.15 %/s drain are assumptions for the demonstration |

The simulation is deterministic (fixed seed, fixed 1/30 s step), so going back in time re-runs the field from the start with the visitor's recorded actions and lands on exactly the same state.

## Files

```
index.html              the page
css/garud.css           the design system and layout
js/data.js              EVERY number and status on the site, with its source
js/planner.js           port of garud_map/grid.py + planner.py (verified identical, see tests)
js/mission.js           mission simulation, 2D map, drone camera, panels, guided tour, scenarios, replay
js/drone-model.js       the concept drone and the person, shared by the 3D views
js/hero3d.js            the 3D scene at the top of the page (still drawing without WebGL)
js/view3d.js            3D view of mission control (three.js)
js/how.js               the 8-step pipeline
js/hardware.js          the hardware explorer
js/demo.js              the 90-second judges' demo
js/lab.js               path lab
js/pages.js             overview strip, gestures, architecture, evidence, journey, presentation mode
assets/                 Team GARUD logo (team-garud-logo.png, garud-mark.png, icon.png, favicon.png), share image, evidence images (synthetic, labelled in the image)
vendor/                 three.js r128 and OrbitControls (MIT licence, vendor/three-LICENSE.txt)
tests/selftest.py       browser self-test (headless Edge or Chrome)
tests/check_planner_port.py   JS planner against the Python planner in the GARUD repository
```

## Tests

```
python tests/selftest.py                                   # needs Edge or Chrome; no packages
python tests/check_planner_port.py <GARUD repository>      # needs node and the GARUD venv (numpy)
```

`selftest.py` checks (each line PASS or FAIL):

- desktop: no JavaScript errors and no outside URLs; the mission waits until mission control is on screen and pauses when scrolled away; it reaches DONE on 12 seeds with the person never closer than 1.0 m to a mock mine (unrounded); BACK inside a safety circle and STOP with no route, as `garud_auto/mission.py` instructs; keyboard map editing in mission control and the path lab; the guided tour; presentation mode;
- features: every scenario shows the behaviour it names; replay lands on exactly the same state; the judges' demo shows the right stage in each chapter and closes cleanly; the pipeline has 8 complete steps; only the Pi 5 and the camera are marked confirmed hardware; exactly five evidence categories; the hero route keeps 1 m clearance;
- without WebGL (`--disable-3d-apis`): the hero falls back to its still drawing and the 3D button to 2D, with no errors;
- reduced motion (`--force-prefers-reduced-motion`): the mission does not start by itself;
- phone width: the Menu button and the presentation controls;
- widths 360, 390, 768, 1024, 1366, 1440 and 1920 px (the page in iframes): no horizontal overflow and no element past the right edge.

`check_planner_port.py` compares every waypoint coordinate, the route length, the minimum clearance and the cells expanded (tolerance 1e-9 m) on 10 random fields.

Keyboard: Tab to the mission map or the path-lab field, arrow keys move a cursor (Shift: 2 m steps), Enter or Space drops or removes a mock mine. Pipeline steps: arrow keys, Home, End. Judges' demo: Space, arrow keys, Escape.

## Adding Raspberry Pi evidence

Every number comes from `js/data.js`. Change it there; nothing else needs editing.

1. **A new Pi run.** Add an entry to `pi.runs` with the run folder name, date, input size, minutes, average FPS (and low), peak temperature and throttling, copied from the run's `run_info.json` / summary. The charts, table and overview strip update by themselves. Leave a value out if it was not recorded; do not estimate it.
2. **Videos and photos.** Drop the file at the path named in `slots` and it appears in place of the empty slot, no code change:
   - `assets/evidence/pi_tracking.mp4`: Pi camera video of person tracking (`garud_pi/main.py` on the Pi, saved annotated video). H.264 MP4, a few MB; a 20 to 40 s clip is enough.
   - `assets/evidence/gesture_trials.mp4`: `tools/gesture_trials.py --rounds 10 --save-video` on the Pi camera.
   - `assets/evidence/real_map.jpg`: a frame of `front_map.py` over real coloured props.
   - `assets/prototype.jpg`: a photo of the built prototype (also replaces the concept illustration at the top).
3. **Promote a capability.** When something is measured on hardware, change its `cat` in `matrix` (and in the gesture or architecture entries in `js/pages.js`) from `plan`, `sim` or `syn` to `hw` or `rec`, and write what was measured in `note`.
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

The three.js library is © its authors, MIT licence. Designed and built by Yash Patel (https://github.com/yashpatel2709). Person detection, tracking, gestures and the Raspberry Pi runs (garud_pi): Kaival. Everything else © 2026 YASH and KAIVAL.
