/* GARUD "How it works": the eight-step pipeline from a camera frame to a walking instruction.
 * Every step lists its input, output, algorithm, source module, limitations and validation status
 * (status words from js/data.js). The pictures are drawn from ONE synthetic example scene with the
 * site's own drawing code and planner, so the steps line up: the mines found in step 2 are the ones
 * mapped in step 5, avoided in steps 6-7 and walked around in step 8.
 * Play = a 30-second walk-through (8 steps x 3.75 s). Drawing stops while the section is off screen.
 */
(function () {
  const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const D = window.GarudDraw, P = window.GarudPlan, DATA = window.GARUD_DATA;
  const cv = $('#howc'); if (!cv || !D || !P) return;
  const c = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { PAL, MCOL, L, W, MARGIN } = D;
  const tag = cat => `<span class="tag ${cat}">${esc(DATA.categories[cat].label)}</span>`;

  // one synthetic example scene (metres, arena frame)
  const DRONE = { x: 10.8, y: 5, z: 2.5, yaw: 0 };
  const PERSON = { x: 9.8, y: 4.4 };
  const MINES = [[11.6, 6.6, 'red'], [12.0, 3.2, 'yellow'], [10.7, 7.9, 'blue'], [4, 2.4, 'purple'], [6.4, 7.2, 'red'], [15.6, 5.6, 'yellow'], [17.2, 2.1, 'blue'],
    [19.1, 8.1, 'purple'], [22.2, 4.3, 'red'], [24.6, 7.4, 'yellow'], [27.1, 2.7, 'blue'], [29.6, 6.1, 'purple'], [32.2, 3.1, 'red'], [34.6, 8.0, 'yellow'], [36.1, 4.6, 'blue']];
  const FA = 2 * DRONE.z * Math.tan(67 / 2 * Math.PI / 180), FS = 2 * DRONE.z * Math.tan(102 / 2 * Math.PI / 180);
  const grid = new P.Grid(); grid.setMines(MINES.map(m => [m[0], m[1]]));
  const plan = P.plan(grid, [PERSON.x, PERSON.y], { order: true });
  const inView = m => Math.abs(m[0] - DRONE.x) < FA / 2 && Math.abs(m[1] - DRONE.y) < FS / 2;

  const STAGES = [
    { g: 'Detect', t: 'Camera input', cat: 'hw',
      in: 'Light from the floor, through the Pi Camera Module 3 Wide (or a webcam or recorded clip)', out: 'Colour frames, 640 × 360 on the Pi',
      algo: 'Frame capture: Picamera2 on the Pi, OpenCV for a webcam or video file. record_clip.py saves raw clips with their measured frame rate.',
      mod: 'garud_pi/camera.py · garud_pi/record_clip.py', lim: 'The wide lens has not been calibrated on the real camera yet, so straight lines bend near the edges.',
      val: 'Ran for 10 minutes on the Raspberry Pi 5 (8 Dec 2026).', cap: 'Step 1 · what the downward camera sees (drawn example)' },
    { g: 'Detect', t: 'Object detection', cat: 'syn',
      in: 'A colour frame', out: 'Mock mine detections: colour, box in pixels, the point where it touches the floor',
      algo: 'Colour ranges in HSV for each named prop colour (only red is switched on; the others are untuned). The front-camera mapper can also use a YOLO object model or a “differs from the floor” detector.',
      mod: 'garud_map/mine_detect.py · garud_auto/front_map.py', lim: 'Colour ranges have not been tuned on the real props under real light. White objects on a pale floor were missed in the drawn front-camera test.',
      val: 'Computer-drawn video only.', cap: 'Step 2 · each coloured prop gets a box and a colour label' },
    { g: 'Detect', t: 'Person tracking', cat: 'hw',
      in: 'A colour frame', out: 'Each person: a track ID that stays the same between frames, a box, 17 body keypoints',
      algo: 'YOLO26n pose model (exported to NCNN on the Pi) finds people and keypoints; ByteTrack keeps each person’s ID from frame to frame.',
      mod: 'garud_pi/tracker.py', lim: 'Accuracy has not been scored against hand-labelled video.',
      val: '11.7 FPS for 10 minutes on the Pi 5 at 71 °C, no throttling (speed, not accuracy).', cap: 'Step 3 · the person keeps track ID 1; dots are pose keypoints' },
    { g: 'Map', t: 'Ground projection', cat: 'syn',
      in: 'Pixel points of the detections; the camera’s position, height and heading; the lens angles', out: 'The same points on the floor, in arena metres',
      algo: 'Camera model: each pixel is a ray from the lens; where the ray meets the flat floor is the object’s position. The camera’s own position comes from tracking the floor texture between frames (or from ArUco floor markers).',
      mod: 'garud_auto/live_map.py · garud_auto/marker_pose.py · garud_auto/front_map.py', lim: 'Flat floor only. Floor tracking drifts with distance; one degree of heading error moves a far mine about 0.7 m (synthetic study).',
      val: '20 of 20 mock mines placed within 0.117 m on computer-drawn video (21 Dec 2026).', cap: 'Step 4 · pixels on the left become metres on the right' },
    { g: 'Map', t: 'Hazard mapping', cat: 'syn',
      in: 'Floor points from every frame', out: 'Confirmed mock mines in metres, and map events (confirmed, moved, removed)',
      algo: 'Sightings from frame to frame are matched by distance; a mine is confirmed only after repeated sightings. Mines that leave the camera’s view are kept, not forgotten.',
      mod: 'garud_map/mine_map.py · garud_auto/map_bus.py', lim: 'A mock mine the camera never sees is not on the map, and so not avoided. No real-camera map has been measured yet.',
      val: 'Tests and computer-drawn video.', cap: 'Step 5 · the confirmed map; the dark floor has not been seen yet' },
    { g: 'Plan', t: 'Safety grid', cat: 'sim',
      in: 'Mapped mock mines; clearance 1 m; 0.2 m cells', out: 'Blocked cells, and a cost for every free cell',
      algo: 'A cell is blocked if its centre is within the clearance (plus half a cell diagonal) of a mine. Free cells near mines cost more, so routes keep a margin where they can.',
      mod: 'garud_map/grid.py', lim: 'Mines are treated as points; the prop’s size must fit inside the clearance.',
      val: 'Unit tests; the website’s copy gives identical results to the Python code.', cap: 'Step 6 · red cells are blocked: no route may enter them' },
    { g: 'Plan', t: 'A* route planning', cat: 'sim',
      in: 'The grid, the person’s position, the finish strip', out: 'Waypoints, route length, closest distance to any mock mine',
      algo: 'A* search over 8 directions without cutting corners, guided by the distance to the finish; then the route is straightened wherever a straight line keeps the clearance.',
      mod: 'garud_map/planner.py (website port: js/planner.js)', lim: 'The route is only as safe as the map it was planned on.',
      val: `Unit tests; ${esc(DATA.parity)}.`, cap: 'Step 7 · searched cells, the grid route, then the straightened route' },
    { g: 'Guide', t: 'Gesture-guided instructions', cat: 'plan',
      in: 'The locked person’s position and keypoints; the route', out: 'One word (GO, BACK, WAIT, STOP), an arrow, and a new route when needed',
      algo: 'Crossing the arms on the chest for 1 s locks the drone onto one person. The person is projected onto the route and shown a safe point 1.2 m ahead. More than 0.5 m off the route for half a second plans a new route; inside a safety circle the arrow points straight out (BACK).',
      mod: 'garud_map/guide.py · garud_pi/gesture.py · garud_auto/mission.py', lim: 'Gesture commands (pause, forward, scan) are tested only on recorded keypoints. The guide has not run on a real camera.',
      val: 'Lock and unlock seen once each on the Pi camera (6 Dec); guidance in simulation.', cap: 'Step 8 · the person follows one word and an arrow' },
  ];

  $('#pipe').innerHTML = STAGES.map((s, i) => `<li role="presentation"><button role="tab" id="pipe-${i}" aria-controls="howinfo" aria-selected="false" data-i="${i}"><span class="pg">${s.g}</span><span class="pn">${i + 1}</span><span class="pt">${esc(s.t)}</span></button></li>`).join('');

  let cur = 0, playing = false, tt = 0, last = performance.now(), anim = 0;
  function select(i, fromUser) {
    cur = (i + STAGES.length) % STAGES.length; anim = 0;
    const s = STAGES[cur];
    document.querySelectorAll('#pipe button').forEach((b, k) => { b.setAttribute('aria-selected', String(k === cur)); b.tabIndex = k === cur ? 0 : -1; b.classList.toggle('done', k < cur); });
    $('#howinfo').innerHTML = `<p class="pg2">${s.g} · step ${cur + 1} of 8</p><h3>${esc(s.t)}</h3>${tag(s.cat)}
      <dl><dt>Input</dt><dd>${esc(s.in)}</dd><dt>Output</dt><dd>${esc(s.out)}</dd><dt>How</dt><dd>${esc(s.algo)}</dd>
      <dt>Source</dt><dd><code>${esc(s.mod)}</code></dd><dt>Limitations</dt><dd>${esc(s.lim)}</dd><dt>Validated</dt><dd>${esc(s.val)}</dd></dl>`;
    $('#how-cap').textContent = s.cap + ' · synthetic example scene';
    if (fromUser) { playing = false; playBtn(); }
    drawNow();
  }
  document.querySelectorAll('#pipe button').forEach(b => {
    b.addEventListener('click', () => select(+b.dataset.i, true));
    b.addEventListener('keydown', e => {
      const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (k) { e.preventDefault(); select(cur + k, true); $(`#pipe-${cur}`).focus(); }
      else if (e.key === 'Home') { e.preventDefault(); select(0, true); $('#pipe-0').focus(); }
      else if (e.key === 'End') { e.preventDefault(); select(7, true); $('#pipe-7').focus(); }
    });
  });
  const playBtn = () => { $('#how-play').textContent = playing ? 'Pause walk-through' : tt > 0 && tt < 30 ? 'Resume walk-through' : 'Play the 30-second walk-through'; $('#how-play').setAttribute('aria-pressed', String(playing)); };
  $('#how-play').addEventListener('click', () => { if (!playing && (tt >= 30 || tt === 0)) { tt = 0; select(0); } playing = !playing; playBtn(); });
  document.querySelectorAll('#story a[data-stage]').forEach(a => a.addEventListener('click', () => select(+a.dataset.stage, true)));

  // ---------- drawing helpers
  let VW = 0, VH = 0, dpr = 1;
  function size() {
    const w = cv.parentElement.clientWidth - 2; if (w <= 0 || w === VW) return;   // width only: the canvas sets the height, so reacting to it would loop
    dpr = Math.min(2, window.devicePixelRatio || 1); VW = w; VH = Math.round(Math.min(420, Math.max(250, w * 0.5)));
    cv.width = Math.round(w * dpr); cv.height = Math.round(VH * dpr); cv.style.height = VH + 'px'; drawNow();
  }
  const font = (px, wt = 600) => `${wt} ${px}px ${D.FONT}`;
  function label(x, y, t, col, ink = '#04140f') {
    c.font = font(12); const tw = c.measureText(t).width + 8;
    c.fillStyle = col; c.fillRect(x, y - 16, tw, 16); c.fillStyle = ink; c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillText(t, x + 4, y - 2);
  }
  function personTop(x, y, r) {   // a person seen from above
    D.disc(c, x + r * 0.2, y + r * 0.2, r * 1.1, '#00000055');
    c.fillStyle = '#e9b872'; c.beginPath(); c.ellipse(x, y, r * 0.65, r * 1.05, 0, 0, 2 * Math.PI); c.fill();
    D.disc(c, x, y, r * 0.5, '#8d5b3e');
  }
  // the camera frame: arena region under the drone, nose up, scaled to (fw x fh) at (ox, oy); returns a pixel mapper
  function frame(ox, oy, fw, fh) {
    const pxm = fw / FS, view = { pxm, camX: 0, w: fw, h: fh, dpr };
    c.save(); c.beginPath(); c.rect(ox, oy, fw, fh); c.clip();
    c.translate(ox + fw / 2, oy + fh / 2); c.rotate(DRONE.yaw - Math.PI / 2);
    let map;
    D.withView(view, () => {
      c.translate(-D.sx(DRONE.x), -D.sy(DRONE.y));
      D.drawFloor(c, pxm);
      for (const m of MINES) D.drawMine(c, { x: m[0], y: m[1], c: m[2] }, pxm, 1);
      personTop(D.sx(PERSON.x), D.sy(PERSON.y), 0.26 * pxm);
      const M = c.getTransform();
      map = (x, y) => D.withView(view, () => { const q = M.transformPoint({ x: D.sx(x), y: D.sy(y) }); return [q.x / dpr, q.y / dpr]; });
    });
    c.restore();
    c.strokeStyle = '#c8f2dc'; c.lineWidth = 1.5; c.strokeRect(ox + 0.5, oy + 0.5, fw - 1, fh - 1);
    c.fillStyle = '#0a1311c8'; c.fillRect(ox, oy + fh - 20, fw, 20);
    c.font = font(12); c.fillStyle = PAL.ok; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText('640 × 360 · downward camera · drawn, not recorded', ox + 8, oy + fh - 10);
    return { map, pxm };
  }
  // a map window of the arena: x0..x1 metres into (ox, oy, w, h)
  function mapWin(ox, oy, w, h, x0, x1, fn) {
    const pxm = Math.min(w / (x1 - x0), h / (W + 2 * MARGIN));
    const view = { pxm, camX: x0, w, h, dpr };
    c.save(); c.beginPath(); c.rect(ox, oy, w, h); c.clip(); c.translate(ox, oy + (h - (W + 2 * MARGIN) * pxm) / 2);
    D.withView(view, () => fn(pxm));
    const M = c.getTransform(); c.restore();
    return (x, y) => D.withView(view, () => { const q = M.transformPoint({ x: D.sx(x), y: D.sy(y) }); return [q.x / dpr, q.y / dpr]; });
  }
  const allMines = (pxm, alpha = 1) => { for (const m of MINES) D.drawMine(c, { x: m[0], y: m[1], c: m[2] }, pxm, alpha); };

  function drawNow() {
    if (!VW) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#06100d'; c.fillRect(0, 0, VW, VH);
    const s = cur, fh = Math.min(VH - 16, (VW - 16) * 9 / 16), fw = fh * 16 / 9, fx = (VW - fw) / 2, fy = (VH - fh) / 2;
    if (s <= 2) {
      const f = frame(fx, fy, fw, fh);
      if (s === 1) for (const m of MINES) {
        const [x, y] = f.map(m[0], m[1]); if (x < fx || x > fx + fw || y < fy || y > fy + fh) continue;
        const r = 0.36 * f.pxm; c.strokeStyle = MCOL[m[2]]; c.lineWidth = 2.5; c.strokeRect(x - r, y - r, 2 * r, 2 * r); label(x - r, y - r, `${m[2]} mock mine`, MCOL[m[2]], m[2] === 'yellow' ? '#04140f' : '#ffffff');
      }
      if (s === 2) {
        const [x, y] = f.map(PERSON.x, PERSON.y), r = 0.55 * f.pxm;
        c.strokeStyle = '#e9b872'; c.lineWidth = 2.5; c.strokeRect(x - r, y - r * 1.2, 2 * r, 2.4 * r); label(x - r, y - r * 1.2, 'person · track ID 1', '#e9b872');
        const kp = [[0, -0.5], [-0.12, -0.55], [0.12, -0.55], [-0.35, -0.2], [0.35, -0.2], [-0.45, 0.15], [0.45, 0.15], [-0.4, 0.45], [0.4, 0.45], [-0.15, 0.3], [0.15, 0.3], [-0.15, 0.7], [0.15, 0.7], [-0.15, 1.0], [0.15, 1.0], [-0.05, -0.62], [0.05, -0.62]];
        for (const [a, b] of kp) D.disc(c, x + a * r, y + b * r * 0.8, 2.6, '#3ccf9a');
      }
      return;
    }
    if (s === 3) {
      const fw2 = VW * 0.42, fh2 = fw2 * 9 / 16, oy = (VH - fh2) / 2;
      const f = frame(10, oy, fw2 - 10, fh2);
      const mw = VW - fw2 - 30;
      const mp = mapWin(fw2 + 20, 10, mw, VH - 20, 6, 16, pxm => {
        D.drawFloor(c, pxm);
        c.save(); c.strokeStyle = '#c8f2dc'; c.setLineDash([5, 4]); c.lineWidth = 1.5;
        c.strokeRect(D.sx(DRONE.x - FA / 2), D.sy(DRONE.y + FS / 2), FA * pxm, FS * pxm); c.restore();
        for (const m of MINES) if (inView(m)) D.drawMine(c, { x: m[0], y: m[1], c: m[2] }, pxm, 1);
      });
      c.lineWidth = 1.2;
      for (const m of MINES) if (inView(m)) {
        const [ax, ay] = f.map(m[0], m[1]), [bx, by] = mp(m[0], m[1]);
        c.strokeStyle = MCOL[m[2]]; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(ax, ay); c.bezierCurveTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by); c.stroke(); c.setLineDash([]);
        D.disc(c, ax, ay, 4, '#ffffff'); D.disc(c, bx, by, 4, '#ffffff');
        c.font = font(11.5, 500); c.fillStyle = '#e4eee9'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(`(${m[0].toFixed(1)}, ${m[1].toFixed(1)}) m`, bx + 8, by - 10);
      }
      c.font = font(12.5); c.fillStyle = PAL.label; c.textAlign = 'center'; c.textBaseline = 'top';
      c.fillText('pixels (u, v)', 10 + (fw2 - 10) / 2, oy + fh2 + 6); c.fillText('floor (x, y) in metres', fw2 + 20 + mw / 2, VH - 26);
      return;
    }
    // map steps: whole arena
    mapWin(8, 8, VW - 16, VH - 16, -MARGIN, L + MARGIN, pxm => {
      D.drawFloor(c, pxm, {});
      if (s === 4) {   // seen floor = the first half; mines there confirmed
        c.fillStyle = PAL.fog; c.fillRect(D.sx(20), D.sy(W), 20 * pxm, W * pxm);
        for (const m of MINES) D.drawMine(c, { x: m[0], y: m[1], c: m[2] }, pxm, m[0] < 20 ? 1 : 0.15);
        for (const m of MINES) if (m[0] < 20) { c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.beginPath(); c.arc(D.sx(m[0]), D.sy(m[1]), 0.42 * pxm, 0, 2 * Math.PI); c.stroke(); }
        c.fillStyle = '#e4eee9'; c.font = font(13); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('not seen yet', D.sx(30), D.sy(5));
      }
      if (s === 5) {
        c.fillStyle = 'rgba(239,91,91,0.35)';
        for (let i = 0; i < grid.nx; i++) for (let j = 0; j < grid.ny; j++) if (grid.blocked[i * grid.ny + j]) c.fillRect(D.sx(i * grid.cell), D.sy((j + 1) * grid.cell), grid.cell * pxm + 0.5, grid.cell * pxm + 0.5);
        D.drawCircles(c, MINES.map(m => [m[0], m[1]]), 1, pxm); allMines(pxm);
      }
      if (s === 6 && plan.ok) {
        const pp = reduce ? 1 : Math.min(1, anim / 3.2), ord = plan.order, k = Math.floor(ord.length * Math.min(1, pp / 0.55));
        c.fillStyle = PAL.search;
        for (let q = 0; q < k; q++) { const id = ord[q], i = Math.floor(id / grid.ny), j = id % grid.ny; c.fillRect(D.sx(i * grid.cell), D.sy((j + 1) * grid.cell), grid.cell * pxm + 0.5, grid.cell * pxm + 0.5); }
        D.drawCircles(c, MINES.map(m => [m[0], m[1]]), 1, pxm); allMines(pxm);
        if (pp >= 0.55) { c.strokeStyle = '#e4eee9'; c.lineWidth = 1.5; c.setLineDash([3, 3]); D.polyline(c, plan.raw); c.setLineDash([]); }
        if (pp >= 0.78) D.drawPath(c, plan.points, pxm, P.pathLength(plan.points) * Math.min(1, (pp - 0.78) / 0.2));
        personTop(D.sx(PERSON.x), D.sy(PERSON.y), 0.28 * pxm);
        c.font = font(12.5); c.fillStyle = PAL.route; c.textAlign = 'left'; c.textBaseline = 'top';
        c.fillText(pp < 0.55 ? `A* searching: ${k} cells` : pp < 0.78 ? `grid route: ${plan.raw.length} cells` : `straightened: ${plan.points.length} waypoints, ${plan.length.toFixed(1)} m`, D.sx(1.3), D.sy(W) + 4);
      }
      if (s === 7 && plan.ok) {
        D.drawCircles(c, MINES.map(m => [m[0], m[1]]), 1, pxm); allMines(pxm);
        D.drawPath(c, plan.points, pxm);
        const ahead = P.safeTarget(grid, [PERSON.x, PERSON.y], plan.points, 0, 1.2), x1 = D.sx(PERSON.x), y1 = D.sy(PERSON.y), x2 = D.sx(ahead[0]), y2 = D.sy(ahead[1]);
        c.strokeStyle = '#ffffff'; c.fillStyle = '#ffffff'; c.lineWidth = 3; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
        const a = Math.atan2(y2 - y1, x2 - x1); c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 12 * Math.cos(a - 0.45), y2 - 12 * Math.sin(a - 0.45)); c.lineTo(x2 - 12 * Math.cos(a + 0.45), y2 - 12 * Math.sin(a + 0.45)); c.fill();
        personTop(x1, y1, 0.28 * pxm);
        c.font = font(16, 700); const tw = c.measureText('GO').width + 16; c.fillStyle = PAL.ok; c.fillRect(x1 - tw / 2, y1 - 0.9 * pxm - 22, tw, 24);
        c.fillStyle = '#04140f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GO', x1, y1 - 0.9 * pxm - 10);
      }
    });
  }

  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const r = cv.getBoundingClientRect(), on = r.bottom > 0 && r.top < innerHeight && !document.hidden;
    if (on) {
      if (playing) { tt += dt; const k = Math.min(7, Math.floor(tt / 3.75)); if (k !== cur) select(k); $('#how-prog').style.width = Math.min(100, tt / 30 * 100) + '%'; if (tt >= 30) { playing = false; playBtn(); } }
      if (cur === 6 && anim < 4) { anim += dt; drawNow(); }
    }
    requestAnimationFrame(loop);
  }
  new ResizeObserver(size).observe(cv.parentElement);
  size(); select(0); playBtn();
  requestAnimationFrame(t => { last = t; loop(t); });
  window.GarudHow = { STAGES, select, get cur() { return cur; }, get plan() { return plan; }, play() { tt = 0; select(0); playing = true; playBtn(); }, step(dt) { anim += dt; drawNow(); } };
})();
