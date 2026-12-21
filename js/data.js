/* GARUD website: every number and status on the site comes from this file.
 * Only real, recorded project data goes here. Sources are named next to each value.
 * To add Raspberry Pi evidence later, see README.md ("Adding Raspberry Pi evidence").
 */
window.GARUD_DATA = {
  categories: {
    hw:     { label: 'Verified on hardware', short: 'Hardware', desc: 'Measured live on the Raspberry Pi 5 with the Pi camera.' },
    rec:    { label: 'Tested using recorded input', short: 'Recorded input', desc: 'Run on footage recorded by a real camera.' },
    sim:    { label: 'Tested in simulation', short: 'Simulation', desc: 'Simulation or computer-drawn (synthetic) input. No real camera, no real props.' },
    impl:   { label: 'Implemented, not hardware-validated', short: 'Not on hardware', desc: 'The code and its tests exist; it has not been measured on real hardware.' },
    future: { label: 'Future work', short: 'Future', desc: 'Not built or not measured yet.' },
  },

  // Raspberry Pi 5 runs (LIVE, Pi logs from 6 and 8 Dec 2026, Kaival's 8 Dec code).
  // Board and software: Raspberry Pi 5, Python 3.13.5, Ultralytics 8.4.228, NCNN, Camera Module 3 Wide at 640 x 360.
  pi: {
    setup: 'Raspberry Pi 5 · Camera Module 3 Wide at 640 × 360 · Python 3.13.5 · Ultralytics 8.4.228 · NCNN',
    checks: 'setup_pi.sh and camera_check.sh passed on 6 Dec 2026',
    gate: { fps: 8, tempC: 80, text: 'Project gate (POC-07): at least 8 FPS for 10 minutes, under 80 °C, no throttling' },
    runs: [
      { id: '2026-12-08_113928_picam', date: '8 Dec 2026', label: 'Pose model, 640 px input', minutes: 10, fps: 11.7, fpsLow: 11.0, tempC: 71.0, throttle: 'none', note: 'Meets the gate' },
      { id: '2026-12-08_121555_picam', date: '8 Dec 2026', label: 'Pose model, 320 px input', minutes: 2, fps: 27.3, tempC: 63.4, note: 'Annotated video saved on the Pi' },
      { id: '2026-12-06_213403_picam', date: '6 Dec 2026', label: 'Pose model, gesture run', minutes: 1, fps: 10.7, note: '1 real gesture LOCK and 1 UNLOCK' },
    ],
    caveat: 'Live runs, not scored against hand labels: they show speed and temperature, not detection accuracy.',
  },

  // tools/review_gate.sh, full run on 19 Dec 2026: 407 passed, 0 failed.
  tests: {
    date: '19 Dec 2026',
    source: 'tools/review_gate.sh (full run): 407 passed, 0 failed',
    modules: [
      { name: 'garud_map', n: 110, what: 'Mock mine detection, mine map, safety grid, planner, guide' },
      { name: 'garud_auto', n: 97, what: 'Mission manager, live map, front camera, map feed' },
      { name: 'tools', n: 86, what: 'Pre-flight, scoring, Pi bench, gesture trials, review gate' },
      { name: 'garud_avoid', n: 45, what: 'Obstacle-avoidance study' },
      { name: 'garud_pi', n: 38, what: 'Camera, person tracking, gestures, logging' },
      { name: 'garud_fc', n: 31, what: 'Arming guard and simulated flight controller' },
    ],
    sims: [
      { name: 'Mission scenarios', file: 'garud_auto/sim_auto.py', pass: 71, of: 71 },
      { name: 'Full chain: avoider, guard, vehicle', file: 'garud_fc/sim_mission.py', pass: 40, of: 40 },
      { name: 'Software in the loop, 40 × 10 m arena', file: 'garud_auto/sil_auto.py (seed 0)', pass: 38, of: 38 },
      { name: 'Arming guard and failsafes', file: 'garud_fc/sim_fc.py', pass: 35, of: 35 },
    ],
  },

  // garud_auto/live_map.py on the computer-drawn arena clip, scored with tools/eval_run.py (21 Dec 2026).
  synthetic: {
    date: '21 Dec 2026',
    clip: 'arena_synthetic.mp4: computer-drawn fly-over of the 40 × 10 m arena, 2 lanes',
    frames: 570, tracked: '100 %', found: 20, truth: 20, falseMines: 0,
    meanErrM: 0.081, maxErrM: 0.117, falseDet: '2 of 386 detections (0.4 % of frames)',
    report: 'assets/evidence/livemap_eval.txt',
    images: [
      { src: 'assets/evidence/livemap_early.jpg', cap: 'Early in the fly-over: the first mock mines are mapped' },
      { src: 'assets/evidence/livemap_mid.jpg', cap: 'Half way: 11 mock mines mapped, a detection box on the camera frame' },
      { src: 'assets/evidence/livemap_end.jpg', cap: 'End: all 20 mapped, safe route to the exit' },
    ],
    earlier: [
      '16 Dec 2026, six drawn arena clips (seeds 0 to 5): 20 of 20 mock mines on each, largest error 0.135 m.',
      '19 Dec 2026, drawn front-camera clip: 14 of 20 objects within 15 cm; white objects on a pale floor were missed.',
    ],
  },

  parity: '10 of 10 random 20-mine fields give identical routes in planner.js and garud_map/planner.py (21 Dec 2026)',

  // Where each capability stands. cat = a key of categories.
  matrix: [
    { part: 'Person detection and tracking', cat: 'hw', note: '10 min at 11.7 FPS, 71 °C, no throttling on the Pi 5. Accuracy not yet scored.' },
    { part: 'Gesture lock and unlock', cat: 'hw', note: 'One real lock and one unlock on the Pi camera (6 Dec). The 10-trial gate is not run yet.' },
    { part: 'Gesture commands (forward, pause, scan)', cat: 'impl', note: 'Unit-tested on recorded keypoints; never tried in front of a real camera.' },
    { part: 'Mock mine mapping from a moving camera', cat: 'sim', note: '20 of 20 on drawn video, largest error 0.117 m. No real footage of real props yet.' },
    { part: 'Front-camera mapping', cat: 'impl', note: 'Tested on a drawn clip. A Pi run was reported verbally on 19 Dec, with no log kept, so it is not counted.' },
    { part: 'Safe route and guidance', cat: 'sim', note: 'All tests pass; this website runs the same planner. The person is simulated.' },
    { part: 'Mission manager', cat: 'sim', note: '71 scenario checks; 38-check software-in-the-loop run on the full arena.' },
    { part: 'Arming guard and kill switch', cat: 'sim', note: '35 checks against a simulated flight controller. No real flight link exists in the code, by design.' },
    { part: 'Lens calibration of the wide camera', cat: 'future', note: 'Code ready (calibrate_camera.py); no calibration file made on the real camera.' },
    { part: 'Autonomous flight', cat: 'future', note: 'Not flown on hardware.' },
  ],

  limitations: [
    'Mock mines are found by colour. The colour ranges are untuned guesses until they are checked on the real props under real light.',
    'Position from floor tracking drifts with distance; each degree of heading error moves a far mine about 0.7 m (synthetic study, 16 Dec).',
    'The wide camera has not been calibrated; without it, positions near the picture edge can be off by tens of centimetres (made-up lens test).',
    'Accuracy of person detection and gestures has not been scored against hand labels.',
    'The route is only as good as the map: a missed mock mine is not avoided.',
    'Everything that flies on this website is simulated. It is a software demonstration with virtual mock objects, not a validated mine-detection or field-guidance system.',
  ],

  // Labelled empty slots. When a file is added at `file`, the site shows it automatically.
  slots: [
    { id: 'proto', title: 'Prototype photographs', file: 'assets/prototype.jpg', cat: 'future', note: 'Add a photo of the built airframe as assets/prototype.jpg.' },
    { id: 'pi-video', title: 'Pi camera video of person tracking', file: 'assets/evidence/pi_tracking.mp4', cat: 'hw', note: 'Record with garud_pi/record_clip.py and main.py on the Pi; save an H.264 MP4 here.' },
    { id: 'gesture-trials', title: 'Recorded gesture trials (10 locks)', file: 'assets/evidence/gesture_trials.mp4', cat: 'future', note: 'tools/gesture_trials.py --rounds 10 --save-video on the Pi camera. Gate: LOCK at least 9 of 10.' },
    { id: 'real-map', title: 'Real camera mapping of mock props', file: 'assets/evidence/real_map.jpg', cat: 'future', note: 'front_map.py on the Pi over real coloured props, positions checked with a tape measure.' },
  ],

  journey: [
    { date: 'The problem', title: 'Aerial minefield navigation', text: 'The Robofest Gujarat 6.0 aerial track sets mock mines in a 40 × 10 m arena. A drone must map them from the air and guide a person from the start pad to the finish pad while keeping 1 m from every mock mine.' },
    { date: 'The build', title: 'Physical prototype', text: 'The team built a quadcopter prototype for flight testing. The software was designed to run on board, on a Raspberry Pi 5 with the Pi Camera Module 3 Wide.', id: 'journey-proto' },
    { date: '6 Dec 2026', title: 'First light on the Pi', text: 'Pi 5 set up, camera checks passed, and the first real gesture lock and unlock on the Pi camera.' },
    { date: '8 Dec 2026', title: 'Ten-minute benchmark', text: 'Person tracking ran for 10 minutes at 11.7 FPS, peaking at 71 °C with no throttling: the performance gate was met.' },
    { date: '14–15 Dec 2026', title: 'One codebase, honest evidence', text: 'All modules in one repository; an arming guard that is off by default; tools that label every run as evidence, simulation or synthetic so results are never mixed up.' },
    { date: '16 Dec 2026', title: 'The real arena in software', text: 'The organisers’ 40 × 10 m drawing became the simulation arena. Mapping without markers and a software-in-the-loop mission were built and tested.' },
    { date: '18–19 Dec 2026', title: 'Front camera and live map feed', text: 'Mapping from a tilted front camera, lens-calibration support and a live map feed were added for the presentation.' },
    { date: 'After 19 Dec 2026', title: 'Software-first', text: 'Hardware testing ended before an autonomous mission was flown. The work continues as a software platform: the same code, tested in simulation, presented on this site.' },
  ],

  team: [
    { name: 'YASH', role: 'Mapping, safe path and mission software', owns: 'garud_map, garud_auto, garud_fc, garud_avoid, tools' },
    { name: 'KAIVAL', role: 'Person detection, tracking and gestures', owns: 'garud_pi, Raspberry Pi set-up and runs' },
  ],
};
