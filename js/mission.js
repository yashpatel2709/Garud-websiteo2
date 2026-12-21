/* GARUD mission control: the mission simulation, its 2D map, drone camera, telemetry, timeline and guided tour.
 * The simulation core (state machine, camera confirmation, guide rules) is the one tested on the first GARUD site:
 * it follows garud_auto/mission.py (PREFLIGHT > TAKEOFF > SURVEY > PLAN > FIND_PERSON > GUIDE > ARRIVED > LAND > DONE)
 * and garud_map/guide.py. Planning is js/planner.js, a verified port of garud_map/planner.py.
 * Everything here is SIMULATION: synthetic arena, virtual mock mines, pretend person and sensors.
 */
{
const FONT = '"IBM Plex Sans", "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';   // system fonts when IBM Plex is not installed: no web fonts, works offline
const P = window.GarudPlan;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rad = d => d * Math.PI / 180;
const wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
const rng = seed => { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const L = 40, W = 10, EXIT_X = 39, MARGIN = 0.4;
const MCOL = { red: '#e0393b', yellow: '#f0bd2a', blue: '#2e68dc', purple: '#8b46b6' };
const COLN = Object.keys(MCOL);
// mission.py / sil_auto.py values; vfov/hfov = Pi Camera Module 3 Wide
const CFG = { surveyAlt: 2.8, guideAlt: 2.5, lead: 0.8, look: 1.2, dev: 0.5, devFrames: 5, walk: 0.75,
              cruise: 4, guideSpeed: 2, hfov: 102, vfov: 67, confirm: 0.4, batt: 0.15 };
const STEPS = ['PREFLIGHT', 'TAKEOFF', 'SURVEY', 'PLAN', 'FIND_PERSON', 'GUIDE', 'ARRIVED', 'LAND', 'DONE'];
const CHECKS = ['kill switch', 'heartbeat', 'position', 'on ground', 'geofence', 'battery', 'fresh scan'];
// what the person is told, as garud_auto/mission.py says it: IN_DANGER -> BACK (step slowly out of the
// circle; a plain STOP left the person standing in the margin), NO_PATH -> STOP, PAUSED -> WAIT.
// PERSON_LOST -> STOP and POSE_BLIND -> WAIT, also as mission.py says them.
const INSTR = { GUIDING: 'GO', OFF_PATH: 'BACK', PAUSED: 'WAIT', IN_DANGER: 'BACK', NO_PATH: 'STOP', ARRIVED: 'SAFE', STOPPED: 'STOP', PERSON_LOST: 'STOP', POSE_BLIND: 'WAIT' };
const footprint = z => [2 * z * Math.tan(rad(CFG.vfov / 2)), 2 * z * Math.tan(rad(CFG.hfov / 2))];   // [along nose, sideways]
const EX = 0.5, ENX = L / EX, ENY = W / EX;   // explored-floor cells

const G = new P.Grid();      // grid of the mines the drone has mapped
let S = null, running = false, started = false, speed = 2;

/* ------------------------------------------------------------ mission state */
function makeMines(r) {
  for (let k = 0; k < 60; k++) {
    const ms = [];
    for (let n = 0; ms.length < 20 && n < 3000; n++) {
      const x = 3 + r() * 34, y = 0.7 + r() * 8.6;
      if (ms.every(m => Math.hypot(m.x - x, m.y - y) > 1.9)) ms.push({ x, y, c: COLN[ms.length % 4], seen: 0, known: false });
    }
    const g = new P.Grid(); g.setMines(ms.map(m => [m.x, m.y]));
    if (P.plan(g, [0.5, 5]).ok) return ms;
  }
  return [];
}

function newRun(seed) {
  const r = rng(seed * 7919 + 13);
  S = { seed, r, t: 0, sub: 0, state: 'PREFLIGHT', mines: makeMines(r),
        wps: [[1, 2.5], [39, 2.5], [39, 7.5], [1, 7.5]], wp: 0,
        drone: { x: 0.5, y: 5, z: 0, yaw: 0, spin: 0, fall: 0 }, person: null, locked: false,
        plan: null, path: null, pathV: 0, old: [], along: 0, paused: false, scan: null,
        battery: 100, seen: new Uint8Array(ENX * ENY), log: [], gd: { state: '', target: null, msg: '', off: 0, frozen: null },
        dirty: false, strayed: false, drift: null, acc: 0, resume: null, gesture: null, relock: false, drawn: 0 };
  G.setMines([]);
  log('start', `new field ${seed}: 20 virtual mock mines placed at random`);
  logDirty = true;
  onNewRun();   // website: scenario, recorder and run counters (below)
}

let logDirty = true;
function log(kind, detail) { S.log.unshift({ t: S.t, kind, detail }); if (S.log.length > 80) S.log.pop(); logDirty = true; }
function go(state, detail) { S.state = state; S.sub = 0; log('phase', state + (detail ? ' · ' + detail : '')); }
function syncKnown() { G.setMines(S.mines.filter(m => m.known).map(m => [m.x, m.y])); S.dirty = true; }

function replan(from, why) {
  const res = P.plan(G, from, { order: true });   // order: for the search animation only; the route is unchanged
  if (S.path) { S.old.push(S.path); if (S.old.length > 3) S.old.shift(); }
  S.plan = res; S.dirty = false;
  if (!res.ok) { S.path = null; log('path', `failed (${why}): ${res.reason}`); return false; }
  S.path = res.points; S.pathV++; S.along = 0; S.drawn = 0;
  log('path', `v${S.pathV} (${why}): ${res.length.toFixed(1)} m, ${res.points.length} waypoints, closest mine ${res.minClear.toFixed(2)} m, ${res.ms.toFixed(1)} ms`);
  return true;
}

function noPath() { S.resume = S.state; S.gd.state = 'NO_PATH'; S.gd.target = null; S.gd.msg = 'NO SAFE PATH - stay where you are'; go('NO_PATH', 'mines close off every route'); }

// a mine the survey missed: it shows up on the route once guiding starts (late_mine scenario)
function placeHidden() {
  for (const f of [0.55, 0.45, 0.65, 0.35]) {
    const len = P.pathLength(S.path), a = P.pointAt(S.path, f * len), b = P.pointAt(S.path, f * len + 0.3);
    const n = [-(b[1] - a[1]), b[0] - a[0]], nl = Math.hypot(...n) || 1;
    const x = a[0] + n[0] / nl * 0.25, y = a[1] + n[1] / nl * 0.25;
    if (x < 6 || x > 36 || y < 0.6 || y > 9.4) continue;
    if (!S.mines.every(m => Math.hypot(m.x - x, m.y - y) > 1.9)) continue;
    const g = new P.Grid(); g.setMines([...S.mines.map(m => [m.x, m.y]), [x, y]]);
    if (!P.plan(g, [0.5, 5]).ok) continue;
    S.mines.push({ x, y, c: COLN[(S.r() * 4) | 0], seen: 0, known: false, hidden: true });
    return;
  }
}

function flyTo(x, y, z, v, dt, face) {
  const d = S.drone, dx = x - d.x, dy = y - d.y, dist = Math.hypot(dx, dy), st = Math.min(dist, v * dt);
  if (dist > 1e-6) { d.x += dx / dist * st; d.y += dy / dist * st; }
  d.z += clamp(z - d.z, -1.2 * dt, 1.2 * dt);
  const want = face ?? (dist > 0.05 ? Math.atan2(dy, dx) : d.yaw);
  d.yaw = wrap(d.yaw + wrap(want - d.yaw) * Math.min(1, 3 * dt));
  return dist < 0.1 && Math.abs(z - d.z) < 0.05;
}

function inFoot(x, y, k) {
  const d = S.drone, [fa, fs] = footprint(d.z), c = Math.cos(d.yaw), s = Math.sin(d.yaw), rx = x - d.x, ry = y - d.y;
  return Math.abs(rx * c + ry * s) <= fa / 2 * k && Math.abs(-rx * s + ry * c) <= fs / 2 * k;
}

// the camera: mark floor as seen and confirm mines that stay in view for 0.4 s
function see(dt) {
  const d = S.drone;
  if (d.z < 1 || S.state === 'KILLED') return;
  const R = Math.hypot(...footprint(d.z)) / 2;
  for (let i = Math.max(0, Math.floor((d.x - R) / EX)); i < Math.min(ENX, Math.ceil((d.x + R) / EX)); i++)
    for (let j = Math.max(0, Math.floor((d.y - R) / EX)); j < Math.min(ENY, Math.ceil((d.y + R) / EX)); j++)
      if (inFoot((i + 0.5) * EX, (j + 0.5) * EX, 1)) S.seen[i * ENY + j] = 1;
  let changed = false;
  for (const m of S.mines) {
    if (m.known || (m.hidden && S.state !== 'GUIDE') || !inFoot(m.x, m.y, 0.9)) continue;
    m.seen += dt;
    if (m.seen >= CFG.confirm) {
      m.known = true; changed = true;
      log('mine', `${m.c} mock mine confirmed at (${m.x.toFixed(1)}, ${m.y.toFixed(1)}) m${m.hidden ? ', missed by the survey, seen while guiding' : ''}`);
    }
  }
  if (changed) syncKnown();
}

function stepOut(q) {
  let best = null, bd = Infinity;
  for (const m of G.mines) { const dd = Math.hypot(q[0] - m[0], q[1] - m[1]); if (dd < bd) { bd = dd; best = m; } }
  const ux = (q[0] - best[0]) / (bd || 1), uy = (q[1] - best[1]) / (bd || 1);
  return [best[0] + ux * (G.clearance + 0.15), best[1] + uy * (G.clearance + 0.15)];
}

// guide.py, 10 times a second
function guideUpdate() {
  const p = S.person, q = [p.x, p.y], gd = S.gd, prev = gd.state;
  if (p.x >= EXIT_X) {
    gd.state = 'ARRIVED'; gd.target = null; gd.msg = 'Exit reached - you are safe';
    log('guide', 'ARRIVED: the person reached the finish strip'); go('ARRIVED'); return;
  }
  if (G.clearanceAt(p.x, p.y) < G.clearance) {
    gd.state = 'IN_DANGER'; gd.off = 0; gd.target = stepOut(q); gd.msg = 'Inside a safety circle - step back slowly along the arrow';
  } else {
    const pr = P.project(S.path, q); S.along = pr.along;
    const t = P.safeTarget(G, q, S.path, pr.along, CFG.look);
    const left = Math.max(0, P.pathLength(S.path) - pr.along);
    if (S.paused) {
      gd.off = 0; if (!gd.frozen) gd.frozen = t;
      gd.state = 'PAUSED'; gd.target = G.segClear(q, gd.frozen) ? gd.frozen : null;
      gd.msg = 'PAUSED - stay where you are (FORWARD to continue)';
    } else {
      gd.frozen = null; gd.target = t;
      if (pr.d > CFG.dev) {
        gd.state = 'OFF_PATH'; gd.msg = 'Off the path - come back to the arrow';
        if (++gd.off >= CFG.devFrames) { gd.off = 0; if (!replan(q, 'deviation')) return noPath(); }
      } else { gd.off = 0; gd.state = 'GUIDING'; gd.msg = `Follow the arrow (${left.toFixed(1)} m to go)`; }
    }
  }
  if (gd.state !== prev && gd.state !== 'GUIDING') log('guide', gd.state + ': ' + gd.msg);
  // scenario: the person drifts sideways once, about a quarter of the way
  if (!S.strayed && gd.state === 'GUIDING' && p.x > 11) {
    const a = P.pointAt(S.path, S.along), b = P.pointAt(S.path, S.along + 0.3), nl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (const sg of [1, -1]) {
      const nx = -(b[1] - a[1]) / nl * sg, ny = (b[0] - a[0]) / nl * sg, ex = p.x + nx * 1.1, ey = p.y + ny * 1.1;
      if (ey > 0.6 && ey < 9.4 && G.segClear(q, [ex, ey], 1.5) && S.mines.every(m => Math.hypot(m.x - ex, m.y - ey) > 1.6)) {
        S.strayed = true; S.drift = { vx: nx * 0.7, vy: ny * 0.7, t: 1.4 };
        log('person', 'ID 1 drifts off the route (scenario)'); break;
      }
    }
  }
}

function guide(dt) {
  const p = S.person, d = S.drone, gd = S.gd;
  if (S.dirty && !replan([p.x, p.y], 'map changed')) return noPath();
  S.acc += dt;
  while (S.acc >= 0.1 && S.state === 'GUIDE') { S.acc -= 0.1; guideUpdate(); }
  if (S.state !== 'GUIDE') return;
  if (S.drift) { S.drift.t -= dt; p.x += S.drift.vx * dt; p.y += S.drift.vy * dt; p.phase += dt * 6; if (S.drift.t <= 0) S.drift = null; }
  else if (gd.target && gd.state !== 'PAUSED') {
    const dx = gd.target[0] - p.x, dy = gd.target[1] - p.y, dist = Math.hypot(dx, dy);
    if (dist > 0.03) {
      const v = Math.min(dist, CFG.walk * dt * (gd.state === 'IN_DANGER' ? 0.5 : 1));
      p.x += dx / dist * v; p.y += dy / dist * v; p.h = Math.atan2(dy, dx); p.phase += dt * 6;
    }
  }
  if (!S.path) return;
  const a = P.pointAt(S.path, S.along + CFG.lead), b = P.pointAt(S.path, S.along + CFG.lead + 0.4);
  let face = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (S.scan) { S.scan.t -= dt; face += S.scan.dir * rad(60); if (S.scan.t <= 0) { S.scan = null; log('drone', 'scan done, facing the route again'); } }
  flyTo(a[0], a[1], CFG.guideAlt, CFG.guideSpeed, dt, face);
}

function step(dt) {
  const d = S.drone;
  S.t += dt; S.sub += dt;
  if (d.z > 0.02 && S.state !== 'KILLED') { d.spin += dt * 50; S.battery = Math.max(0, S.battery - CFG.batt * dt); }
  if (S.dirty && (S.state === 'PLAN' || S.state === 'FIND_PERSON'))
    if (!replan(S.person ? [S.person.x, S.person.y] : [0.5, 5], 'map changed')) return noPath();
  switch (S.state) {
    case 'PREFLIGHT':
      if (S.sub >= CHECKS.length * 0.35 + 0.4) { log('guard', 'armed: all 7 pre-arm checks passed'); go('TAKEOFF'); }
      break;
    case 'TAKEOFF':
      d.spin += dt * 50;
      if (flyTo(d.x, d.y, CFG.surveyAlt, 0, dt)) go('SURVEY', `2 lanes at ${CFG.surveyAlt} m`);
      break;
    case 'SURVEY': {
      const w = S.wps[S.wp];
      if (flyTo(w[0], w[1], CFG.surveyAlt, CFG.cruise, dt) && ++S.wp >= S.wps.length) {
        go('PLAN', 'survey done');
        if (replan([0.5, 5], 'survey done')) { if (S.scn.hidden) placeHidden(); } else return noPath();
      }
      see(dt); break;
    }
    case 'PLAN':
      flyTo(2, 5, CFG.guideAlt, CFG.guideSpeed, dt, Math.PI); see(dt);
      if (S.sub > 2.2 && S.path) go('FIND_PERSON', 'looking for the person at the start');
      break;
    case 'FIND_PERSON': {
      if (!S.person) { S.person = { x: 0.45, y: 5, h: 0, phase: 0 }; log('person', 'person found on the start pad, track ID 1'); }
      const p = S.person;
      const there = flyTo(Math.min(p.x + 1.5, 38.5), p.y, CFG.guideAlt, CFG.guideSpeed, dt, Math.PI);
      if (there && !S.locked && !S.gesture && S.sub > (S.relock ? 2.5 : 1.2)) S.gesture = { name: 'LOCK', t: 0 };
      if (S.gesture) {
        S.gesture.t += dt;
        if (S.gesture.t >= 1) {
          S.gesture = null; S.locked = true; S.relock = false;
          log('gesture', 'LOCK by ID 1: chest cross held 1.0 s');
          if (replan([p.x, p.y], 'person locked')) go('GUIDE', 'guiding ID 1'); else return noPath();
        }
      }
      break;
    }
    case 'GUIDE': guide(dt); see(dt); break;
    case 'ARRIVED': {
      const p = S.person; if (p.x < 39.5) { p.x = Math.min(39.5, p.x + CFG.walk * dt); p.phase += dt * 6; }
      if (flyTo(39.5, 5, CFG.guideAlt, CFG.guideSpeed, dt) && S.sub > 1.5) go('LAND');
      break;
    }
    case 'LAND':
      d.z = Math.max(0, d.z - 0.8 * dt);
      if (d.z <= 0) { go('DONE', `mission complete in ${Math.round(S.t)} s`); log('guard', 'landed, motors off'); }
      break;
    case 'DONE':
      if (S.sub > 6) newRun(S.seed + 1);
      break;
    case 'NO_PATH':
      if (S.dirty) {
        const from = S.person && S.locked ? [S.person.x, S.person.y] : [0.5, 5];
        if (replan(from, 'map changed')) go(S.resume === 'NO_PATH' || !S.resume ? 'PLAN' : S.resume, 'route open again');
      }
      break;
    case 'KILLED':
      d.fall += 9.8 * dt; d.z = Math.max(0, d.z - d.fall * dt);
      break;
  }
}

/* ------------------------------------------------------------ user actions */
function gesture(n) {
  if (n === 'LOCK') {
    if (S.state === 'FIND_PERSON' && !S.locked) { if (!S.gesture) S.gesture = { name: 'LOCK', t: 0 }; }
    else log('gesture', 'LOCK ignored: ' + (S.locked ? 'already locked' : 'no person to lock yet'));
    return;
  }
  if (!S.locked || S.state !== 'GUIDE') { log('gesture', `${n} ignored: only a locked person can give commands, while guiding`); return; }
  if (n === 'PAUSE') { S.paused = true; S.pausedAt = S.t; log('gesture', 'PAUSE: arms out in a T, held 0.5 s'); }
  if (n === 'FORWARD') { if (S.paused) { S.paused = false; log('gesture', 'FORWARD: arms up in a Y, held 0.7 s'); } else log('gesture', 'FORWARD: already moving'); }
  if (n === 'SCAN_LEFT' || n === 'SCAN_RIGHT') { S.scan = { dir: n === 'SCAN_LEFT' ? 1 : -1, t: 2.5 }; log('gesture', `${n}: the drone turns to look`); }
  if (n === 'UNLOCK') {
    S.locked = false; S.paused = false; S.relock = true; S.gd.state = ''; S.gd.target = null;
    log('gesture', 'UNLOCK: arms crossed above the head'); go('FIND_PERSON', 'waiting for a chest cross');
  }
}

function kill() {
  if (['PREFLIGHT', 'KILLED', 'DONE'].includes(S.state)) return;
  const z = S.drone.z;
  log('guard', `KILL SWITCH: motors off, latched${z > 0.1 ? `; fall from ${z.toFixed(1)} m recorded` : ''}`);
  S.gd.state = 'STOPPED'; S.gd.target = null; S.gd.msg = 'Drone down - stay where you are';
  go('KILLED');
}

/* ------------------------------------------------------------ drawing */
// one palette for the 2D map, the camera view, the 3D floor texture and the path lab
const PAL = {
  out: '#06100d', floor: '#132a23', strip: '#1c3a30', grid: '#234238', grid5: '#2f5546', fog: 'rgba(4,12,9,0.74)',
  label: '#9fbcb0', pad: '#eef5f0', padInk: '#0a1311', circleFill: 'rgba(245,181,68,0.10)', circle: '#f5b544',
  route: '#3ccf9a', routeEdge: '#00352d', old: '#7ee3bb', person: '#e9b872', head: '#8d5b3e', legs: '#0c1a15',
  drone: '#dbe8e1', droneDark: '#0c1a15', nose: '#3ccf9a', foot: 'rgba(200,242,220,0.08)', footLine: 'rgba(200,242,220,0.75)',
  search: 'rgba(60,207,154,0.18)', arrow: '#ffffff', danger: '#ff6f59', warn: '#f5b544', ok: '#3ccf9a',
};
const WORD_COL = { GO: PAL.ok, SAFE: PAL.ok, BACK: PAL.warn, WAIT: PAL.warn, STOP: PAL.danger };

const cv = $('#arena'), cx = cv.getContext('2d');
let V = { pxm: 30, camX: -MARGIN, w: 0, h: 0, dpr: 1 };
const sx = x => (x - V.camX) * V.pxm, sy = y => (W + MARGIN - y) * V.pxm;

function disc(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fillStyle = fill; c.fill(); }

function drawFloor(c, pxm, opt = {}) {
  c.fillStyle = PAL.out; c.fillRect(-4000, -4000, 12000, 12000);
  c.fillStyle = PAL.floor; c.fillRect(sx(0), sy(W), L * pxm, W * pxm);
  c.fillStyle = PAL.strip; c.fillRect(sx(0), sy(W), pxm, W * pxm); c.fillRect(sx(39), sy(W), pxm, W * pxm);
  c.lineWidth = 1;
  for (let x = 1; x < L; x++) { c.strokeStyle = x % 5 ? PAL.grid : PAL.grid5; c.beginPath(); c.moveTo(sx(x), sy(W)); c.lineTo(sx(x), sy(0)); c.stroke(); }
  for (let y = 1; y < W; y++) { c.strokeStyle = y % 5 ? PAL.grid : PAL.grid5; c.beginPath(); c.moveTo(sx(0), sy(y)); c.lineTo(sx(L), sy(y)); c.stroke(); }
  c.strokeStyle = PAL.grid5; c.lineWidth = 1.5; c.strokeRect(sx(0), sy(W), L * pxm, W * pxm);
  for (const hx of [0.5, 39.5]) {   // H landing pads
    c.lineWidth = Math.max(1.5, 0.06 * pxm); c.strokeStyle = PAL.pad;
    c.beginPath(); c.arc(sx(hx), sy(5), 0.42 * pxm, 0, 2 * Math.PI); c.stroke();
    c.font = `700 ${Math.round(0.5 * pxm)}px ${FONT}`; c.fillStyle = PAL.pad; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('H', sx(hx), sy(5) + 1);
  }
  c.save(); c.font = `600 ${Math.max(10, Math.round(0.34 * pxm))}px ${FONT}`; c.fillStyle = PAL.label; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [hx, t] of [[0.5, 'START'], [39.5, 'FINISH']]) { c.save(); c.translate(sx(hx), sy(8.2)); c.rotate(-Math.PI / 2); c.fillText(t, 0, 0); c.restore(); }
  c.restore();
  if (opt.scale) {
    c.fillStyle = PAL.label; c.font = `500 ${Math.max(10, Math.round(0.28 * pxm))}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'top';
    for (let x = 0; x <= L; x += 5) if (sx(x) > 12 && sx(x) < V.w - 12) c.fillText(x + ' m', sx(x), sy(0) + 0.06 * pxm);
  }
}

function drawMine(c, m, pxm, alpha) {
  const x = sx(m.x), y = sy(m.y), r = 0.22 * pxm;
  c.globalAlpha = alpha;
  disc(c, x + 0.05 * pxm, y + 0.06 * pxm, r, '#00000066');
  disc(c, x, y, r, MCOL[m.c]);
  disc(c, x - r * 0.3, y - r * 0.3, r * 0.38, '#ffffff4d');
  c.globalAlpha = 1;
}

function drawCircles(c, ms, clear, pxm) {
  c.setLineDash([0.2 * pxm, 0.14 * pxm]); c.lineWidth = Math.max(1.2, 0.045 * pxm);
  for (const [mx, my] of ms) {
    c.beginPath(); c.arc(sx(mx), sy(my), clear * pxm, 0, 2 * Math.PI);
    c.fillStyle = PAL.circleFill; c.fill(); c.strokeStyle = PAL.circle; c.stroke();
  }
  c.setLineDash([]);
}

function polyline(c, pts, upto) {
  c.beginPath(); let left = upto ?? Infinity;
  c.moveTo(sx(pts[0][0]), sy(pts[0][1]));
  for (let k = 1; k < pts.length && left > 0; k++) {
    const a = pts[k - 1], b = pts[k], Ls = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.min(1, left / (Ls || 1));
    c.lineTo(sx(a[0] + (b[0] - a[0]) * t), sy(a[1] + (b[1] - a[1]) * t)); left -= Ls;
  }
  c.stroke();
}

function drawPath(c, pts, pxm, upto, dash) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = PAL.routeEdge; c.lineWidth = 0.24 * pxm; polyline(c, pts, upto);
  c.strokeStyle = PAL.route; c.lineWidth = 0.12 * pxm;
  if (dash != null) { c.setLineDash([0.4 * pxm, 0.25 * pxm]); c.lineDashOffset = dash; }
  polyline(c, pts, upto); c.setLineDash([]);
  for (const p of pts.slice(1, -1)) { disc(c, sx(p[0]), sy(p[1]), 0.13 * pxm, PAL.routeEdge); disc(c, sx(p[0]), sy(p[1]), 0.07 * pxm, PAL.route); }
}

function arrow(c, a, b, pxm, col) {
  const x1 = sx(a[0]), y1 = sy(a[1]), x2 = sx(b[0]), y2 = sy(b[1]), ang = Math.atan2(y2 - y1, x2 - x1), hl = 0.3 * pxm;
  if (Math.hypot(x2 - x1, y2 - y1) < 4) return;
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 0.09 * pxm; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - hl * Math.cos(ang - 0.45), y2 - hl * Math.sin(ang - 0.45));
  c.lineTo(x2 - hl * Math.cos(ang + 0.45), y2 - hl * Math.sin(ang + 0.45)); c.closePath(); c.fill();
}

function drawPerson(c, p, pxm) {
  if (S.unseen) { c.save(); c.globalAlpha = 0.4; drawPersonBody(c, p, pxm); c.restore(); return; }
  drawPersonBody(c, p, pxm);
}
function drawPersonBody(c, p, pxm) {
  const x = sx(p.x), y = sy(p.y), r = 0.26 * pxm, sw = Math.sin(p.phase) * 0.12 * pxm;
  disc(c, x + 0.1 * pxm, y + 0.1 * pxm, r * 1.1, '#00000059');
  c.save(); c.translate(x, y); c.rotate(-(p.h || 0));
  c.fillStyle = PAL.legs; c.beginPath(); c.ellipse(sw, -r * 0.55, r * 0.35, r * 0.22, 0, 0, 2 * Math.PI); c.fill();
  c.beginPath(); c.ellipse(-sw, r * 0.55, r * 0.35, r * 0.22, 0, 0, 2 * Math.PI); c.fill();
  c.fillStyle = PAL.person; c.beginPath(); c.ellipse(0, 0, r * 0.62, r * 1.05, 0, 0, 2 * Math.PI); c.fill();
  c.fillStyle = PAL.head; c.beginPath(); c.arc(0.05 * pxm, 0, r * 0.5, 0, 2 * Math.PI); c.fill();
  c.restore();
  if (S.locked) { c.strokeStyle = PAL.ok; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 0.48 * pxm, 0, 2 * Math.PI); c.stroke(); }
}

function drawDrone(c, d, pxm) {
  const z = d.z, k = 1 + z * 0.06, x = sx(d.x), y = sy(d.y), arm = 0.42 * pxm * k, rr = 0.21 * pxm * k;
  if (z > 0.05) {   // shadow on the floor, light from the top left
    c.save(); c.translate(x + z * 0.3 * pxm, y + z * 0.3 * pxm); c.fillStyle = '#0000004d';
    c.beginPath(); c.arc(0, 0, arm * 0.95, 0, 2 * Math.PI); c.fill(); c.restore();
  }
  c.save(); c.translate(x, y); c.rotate(-d.yaw);
  c.strokeStyle = PAL.drone; c.lineWidth = 0.1 * pxm * k; c.lineCap = 'round';
  const tips = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a * arm * 0.707, b * arm * 0.707]);
  for (const [a, b] of tips) { c.beginPath(); c.moveTo(0, 0); c.lineTo(a, b); c.stroke(); }
  for (const [a, b] of tips) {
    disc(c, a, b, rr, z > 0.02 ? '#ffffff2e' : '#ffffff18');
    c.strokeStyle = '#ffffffa0'; c.lineWidth = 1; c.beginPath(); c.arc(a, b, rr, 0, 2 * Math.PI); c.stroke();
    c.save(); c.translate(a, b); c.rotate(d.spin * (a * b > 0 ? 1 : -1)); c.strokeStyle = PAL.drone; c.lineWidth = 0.05 * pxm * k;
    c.beginPath(); c.moveTo(-rr * 0.9, 0); c.lineTo(rr * 0.9, 0); c.stroke(); c.restore();
    disc(c, a, b, 0.05 * pxm * k, PAL.droneDark);
  }
  c.fillStyle = PAL.drone; c.beginPath(); c.roundRect(-0.2 * pxm * k, -0.14 * pxm * k, 0.4 * pxm * k, 0.28 * pxm * k, 0.06 * pxm); c.fill();
  disc(c, 0.2 * pxm * k, 0, 0.07 * pxm * k, PAL.nose);   // nose: the camera
  c.restore();
}

function bubble(c, x, y, text, col, pxm) {
  c.font = `700 ${Math.max(12, Math.round(0.36 * pxm))}px ${FONT}`;
  const w = c.measureText(text).width + 14, h = Math.max(20, 0.56 * pxm);
  let bx = clamp(x - w / 2, 4, V.w - w - 4), by = y - h - 0.55 * pxm;
  if (by < 4) by = y + 0.55 * pxm;
  c.fillStyle = col; c.beginPath(); c.roundRect(bx, by, w, h, 6); c.fill();
  c.fillStyle = '#04140f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, bx + w / 2, by + h / 2 + 1);
}

// the map layer: floor, fog, safety circles, mock mines, routes, guide arrow (also the 3D view's floor texture)
function drawWorld(c, pxm, o = {}) {
  drawFloor(c, pxm, { scale: o.scale });
  const pp = planPhase();
  if (pp !== null && S.plan && S.plan.order) {   // A* search, animated in the order the cells were expanded
    c.fillStyle = PAL.search;
    const g = G, ord = S.plan.order, k = Math.floor(ord.length * clamp(pp / 0.5, 0, 1));
    for (let q = 0; q < k; q++) { const id = ord[q], i = Math.floor(id / g.ny), j = id % g.ny; c.fillRect(sx(i * g.cell), sy((j + 1) * g.cell), g.cell * pxm + 0.5, g.cell * pxm + 0.5); }
    if (pp < 0.5 && k > 0) { const id = ord[k - 1]; c.fillStyle = PAL.route; c.fillRect(sx(Math.floor(id / g.ny) * g.cell) - 1, sy((id % g.ny + 1) * g.cell) - 1, g.cell * pxm + 2, g.cell * pxm + 2); }
  }
  c.fillStyle = PAL.fog;   // unexplored floor stays dark
  for (let i = 0; i < ENX; i++) for (let j = 0; j < ENY; j++) if (!S.seen[i * ENY + j]) c.fillRect(sx(i * EX), sy((j + 1) * EX), EX * pxm + 0.6, EX * pxm + 0.6);
  drawCircles(c, G.mines, G.clearance, pxm);
  for (const m of S.mines) {
    if (m.known) { if (!o.noMines) drawMine(c, m, pxm, 1); }
    else if (!m.hidden) {
      const i = Math.floor(m.x / EX), j = Math.floor(m.y / EX), vis = S.seen[i * ENY + j];
      if (!o.noMines) drawMine(c, m, pxm, vis ? 0.45 : 0.16);
      if (m.seen > 0) { c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.arc(sx(m.x), sy(m.y), (0.3 + m.seen) * pxm, 0, 2 * Math.PI); c.stroke(); }
    }
  }
  for (const r of S.old) { c.globalAlpha = 0.35; c.strokeStyle = PAL.old; c.lineWidth = 0.06 * pxm; c.setLineDash([4, 5]); polyline(c, r); c.setLineDash([]); c.globalAlpha = 1; }
  if (pp !== null && pp >= 0.5 && S.plan && S.plan.raw) {   // the raw grid route, before it is straightened
    c.strokeStyle = '#e4eee9'; c.lineWidth = Math.max(1.5, 0.05 * pxm); c.setLineDash([3, 3]);
    polyline(c, S.plan.raw, pp < 0.72 ? P.pathLength(S.plan.raw) * (pp - 0.5) / 0.22 : undefined); c.setLineDash([]);
  }
  if (S.path) {
    const upto = pp === null ? S.drawn : pp < 0.72 ? 0 : P.pathLength(S.path) * clamp((pp - 0.72) / 0.24, 0, 1);
    if (upto > 0) drawPath(c, S.path, pxm, upto, reduce ? null : -S.t * pxm * 0.8);
  }
  if (S.person && S.gd.target && S.state === 'GUIDE') arrow(c, [S.person.x, S.person.y], S.gd.target, pxm, S.gd.state === 'IN_DANGER' ? PAL.danger : PAL.arrow);
  if (kc.on) drawCursor(c, kc, pxm);
}
// keyboard cursor: a crosshair with a 0.6 m ring (the distance within which Enter removes a mine)
function drawCursor(c, k, pxm) {
  const x = sx(k.x), y = sy(k.y), r = 0.6 * pxm;
  c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.setLineDash([4, 3]);
  c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.stroke(); c.setLineDash([]);
  c.beginPath(); c.moveTo(x - r * 1.5, y); c.lineTo(x - r * 0.4, y); c.moveTo(x + r * 0.4, y); c.lineTo(x + r * 1.5, y);
  c.moveTo(x, y - r * 1.5); c.lineTo(x, y - r * 0.4); c.moveTo(x, y + r * 0.4); c.lineTo(x, y + r * 1.5); c.stroke();
}

// what the person is told, and how their arms are held
function word() {
  const gd = S.gd;
  const w = S.state === 'FIND_PERSON' ? (S.gesture ? `LOCK ${Math.round(S.gesture.t * 100)}%` : 'WAIT') : (INSTR[gd.state] || (['DONE', 'LAND', 'ARRIVED'].includes(S.state) ? 'SAFE' : 'WAIT'));
  return [w, WORD_COL[w.split(' ')[0]] || PAL.ok];
}
const pose = () => (S.state === 'FIND_PERSON' && S.gesture ? 'LOCK' : S.paused && S.state === 'GUIDE' ? 'T' : '');
const overlayText = () => S.state === 'KILLED' ? 'KILL SWITCH: motors off. Press Reset or New field.' : S.state === 'NO_PATH' ? 'NO SAFE ROUTE: remove a mock mine to open one'
  : S.state === 'ABORTED' ? 'GUARD FAILSAFE: battery below 20 %, landing now' : '';

function draw(c = cx) {
  const pxm = V.pxm, d = S.drone, viewW = V.w / pxm;
  V.camX = viewW >= L + 2 * MARGIN ? -MARGIN - (viewW - L - 2 * MARGIN) / 2 : clamp((S.person && S.state !== 'SURVEY' ? (d.x + S.person.x) / 2 : d.x) - viewW / 2, -MARGIN, L + MARGIN - viewW);
  c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  drawWorld(c, pxm, { scale: true });
  if (S.person) { const [w, col] = word(); drawPerson(c, S.person, pxm); bubble(c, sx(S.person.x), sy(S.person.y), w, col, pxm); }
  if (d.z > 0.6 && S.state !== 'KILLED' && S.state !== 'DONE') {   // camera footprint
    const [fa, fs] = footprint(d.z);
    c.save(); c.translate(sx(d.x), sy(d.y)); c.rotate(-d.yaw);
    c.fillStyle = PAL.foot; c.strokeStyle = PAL.footLine; c.lineWidth = 1.5; c.setLineDash([6, 4]);
    c.beginPath(); c.rect(-fa / 2 * pxm, -fs / 2 * pxm, fa * pxm, fs * pxm); c.fill(); c.stroke(); c.setLineDash([]);
    c.restore();
  }
  drawDrone(c, d, pxm);
  c.font = `600 ${Math.max(11, Math.round(0.32 * pxm))}px ${FONT}`; c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.textBaseline = 'middle';
  if (d.z > 0.05) c.fillText(`${d.z.toFixed(1)} m`, sx(d.x) + 0.6 * pxm, sy(d.y) - 0.5 * pxm);
  if (S.state === 'PREFLIGHT') {
    const n = Math.min(CHECKS.length, Math.floor(S.sub / 0.35)), bx = Math.max(8, sx(1.4)), by = 8;
    c.fillStyle = '#0a1311ee'; c.strokeStyle = PAL.grid5; c.beginPath(); c.roundRect(bx, by, 6.4 * pxm, 3.9 * pxm, 8); c.fill(); c.stroke();
    c.font = `600 ${Math.max(12, Math.round(0.34 * pxm))}px ${FONT}`; c.textBaseline = 'top';
    c.fillStyle = '#ffffff'; c.fillText('Arming guard: pre-arm checks', bx + 0.3 * pxm, by + 0.25 * pxm);
    CHECKS.forEach((ck, k) => { c.fillStyle = k < n ? PAL.ok : '#ffffff55'; c.fillText(`${k < n ? '✓' : '·'} ${ck}`, bx + 0.3 * pxm + (k > 3 ? 3.1 * pxm : 0), by + 0.95 * pxm + (k % 4) * 0.62 * pxm); });
  }
  const pp = planPhase();
  if (pp !== null && S.plan && S.plan.ok) {   // what the planner is doing right now
    const txt = pp < 0.5 ? `A* search: ${Math.floor(S.plan.order.length * clamp(pp / 0.5, 0, 1))} cells checked`
      : pp < 0.72 ? `Grid route found: ${S.plan.raw.length} cells` : `Straightened: ${S.plan.points.length} waypoints, ${S.plan.length.toFixed(1)} m, ≥ ${S.plan.minClear.toFixed(2)} m from every mock mine`;
    c.font = `600 ${Math.max(12, Math.round(0.36 * pxm))}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
    const tw = c.measureText(txt).width + 20, bx = clamp(V.w / 2 - tw / 2, 6, V.w - tw - 6);
    c.fillStyle = '#0a1311ee'; c.beginPath(); c.roundRect(bx, 8, tw, 0.7 * pxm + 6, 7); c.fill();
    c.fillStyle = PAL.route; c.fillText(txt, bx + 10, 8 + (0.7 * pxm + 6) / 2);
  }
  const ov = overlayText();
  if (ov) {
    c.font = `700 ${Math.max(15, Math.round(0.62 * pxm))}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#0a1311e6'; const tw = c.measureText(ov).width + 30; c.fillRect(V.w / 2 - tw / 2, V.h / 2 - 0.6 * pxm, tw, 1.2 * pxm);
    c.fillStyle = PAL.danger; c.fillText(ov, V.w / 2, V.h / 2);
  }
}

/* ------------------------------------------------------------ viewport sizing and 2D / 3D */
const stage = $('#stage'), dash = $('#dash'), v3note = $('#v3note');
let V3 = null, mode3d = false;
const isFs = () => document.fullscreenElement === dash;
function sizeArena() {
  const w = stage.clientWidth;
  if (!w) return;
  let pxm = Math.max(w / (L + 2 * MARGIN), 22);
  if (isFs()) pxm = Math.max(22, Math.min(w / (L + 2 * MARGIN), (innerHeight - 300) / (W + 2 * MARGIN)));
  V.pxm = pxm; V.w = w; V.h = Math.round((W + 2 * MARGIN) * pxm); V.dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * V.dpr); cv.height = Math.round(V.h * V.dpr); cv.style.height = V.h + 'px';
}
function size3d() {
  if (!V3) return;
  const w = stage.clientWidth;
  let h = isFs() ? Math.max(300, innerHeight - 300) : w < 600 ? Math.round(clamp(w * 0.8, 260, 380)) : Math.round(clamp(w * 0.42, 300, 430));
  if (view === 'both') h = isFs() ? Math.max(260, innerHeight - 320 - V.h) : Math.round(clamp(w * 0.3, 220, 340));
  V3.resize(w, h);
}
const api3 = {
  MARGIN, MCOL, FONT, footprint, pose, word,
  clickAt: (x, y) => uClick(x, y),
  onCam: m => camButtons(m),
  paintGround(c, pxm) {   // the map layer into the 3D floor texture
    const save = V; V = { pxm, camX: -MARGIN, w: c.canvas.width, h: c.canvas.height, dpr: 1 };
    try { c.setTransform(1, 0, 0, 1, 0, 0); drawWorld(c, pxm, { noMines: true, scale: false }); } finally { V = save; }
  },
};
// view: '2d', '3d' or 'both' (3D on top, the 2D map under it, drawn from the same state every frame)
let view = '2d';
function setMode(m) {
  m = m === true ? '3d' : m === false ? '2d' : m;
  if (m !== '2d' && !V3) {
    V3 = window.GarudView3D ? window.GarudView3D(stage, api3) : null;
    if (!V3) { v3note.hidden = false; v3note.className = 'v3note bad'; v3note.textContent = '3D needs WebGL, which this browser has turned off. The 2D map shows the same mission.'; m = '2d'; setTimeout(() => { if (view === '2d') v3note.hidden = true; }, 6000); }
    else V3.setLite($('#lite').checked);
  }
  view = m; mode3d = m !== '2d';
  cv.style.display = m === '3d' ? 'none' : 'block';
  if (V3) V3.el.style.display = m === '2d' ? 'none' : 'block';
  stage.classList.toggle('both', m === 'both');
  $('#v2').setAttribute('aria-pressed', String(m === '2d')); $('#v3').setAttribute('aria-pressed', String(m === '3d')); $('#vb').setAttribute('aria-pressed', String(m === 'both'));
  $('#camctl').hidden = m === '2d';
  sizeArena(); size3d();
  if (m !== '2d') v3note.hidden = true;
  renderLegend();
}
$('#v2').addEventListener('click', () => setMode('2d'));
$('#v3').addEventListener('click', () => setMode('3d'));
$('#vb').addEventListener('click', () => setMode('both'));
document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => {
  if (!V3) return; V3.setCam(b.dataset.cam); camButtons(b.dataset.cam);
}));
function camButtons(m) { document.querySelectorAll('[data-cam]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cam === m))); }
$('#lite').addEventListener('change', e => { if (V3) V3.setLite(e.target.checked); });
$('#fs').addEventListener('click', () => {
  if (isFs()) document.exitFullscreen?.().catch(() => {});
  else dash.requestFullscreen?.().catch(() => {});
});
document.addEventListener('fullscreenchange', () => { $('#fs').textContent = isFs() ? 'Exit full screen' : 'Full screen'; sizeArena(); size3d(); });

const LEGEND = [
  ['#0a1222', 'Floor not seen yet'], [PAL.floor, 'Floor the camera has seen'], ['mines', 'Virtual mock mine (4 colours)'],
  ['circle', '1 m safety circle'], [PAL.route, 'Planned route'], ['old', 'Earlier route'], ['foot', 'Camera view'],
  [PAL.drone, 'Drone (simulated)'], [PAL.person, 'Person (simulated)'],
];
function legendHTML(items) {
  return items.map(([c, t]) => {
    const sw = c === 'mines' ? `<i style="background:linear-gradient(90deg,${MCOL.red} 25%,${MCOL.yellow} 25% 50%,${MCOL.blue} 50% 75%,${MCOL.purple} 75%)"></i>`
      : c === 'circle' ? `<i style="border:1.5px dashed ${PAL.circle};background:${PAL.circleFill};border-radius:50%;width:12px;height:12px"></i>`
      : c === 'old' ? `<i style="border-top:2px dashed ${PAL.old};height:0;border-radius:0;opacity:.6"></i>`
      : c === 'foot' ? `<i style="border:1.5px dashed ${PAL.footLine};background:${PAL.foot}"></i>`
      : `<i style="background:${c}"></i>`;
    return `<li>${sw}${t}</li>`;
  }).join('');
}
function renderLegend() { $('#legend').innerHTML = legendHTML(LEGEND) + (mode3d ? '<li>3D: drag to turn, scroll or pinch to zoom</li>' : '<li>Click the map, or focus it and use arrow keys + Enter: drop or remove a mock mine</li>'); }

/* ------------------------------------------------------------ keyboard map editing */
// Focus the map (Tab), move the cursor with the arrow keys (Shift = 2 m steps), Enter or Space drops a
// mock mine or removes the one under the cursor: the same action as a click, so it works in 2D and 3D.
const kc = { x: 20, y: 5, on: false };
const live = $('#map-live');
let liveT = 0;
const say = t => { live.textContent = t; };
stage.addEventListener('focus', e => { if (e.target !== stage || !stage.matches(':focus-visible')) return; kc.on = true; say(`Cursor at ${kc.x.toFixed(1)}, ${kc.y.toFixed(1)} metres. Arrow keys move it; Enter drops or removes a mock mine.`); });
stage.addEventListener('blur', e => { if (e.target === stage) kc.on = false; });
stage.addEventListener('keydown', e => {
  if (e.target !== stage) return;
  const st = e.shiftKey ? 2 : 0.5, k = e.key;
  kc.on = true;
  if (k === 'ArrowLeft') kc.x -= st; else if (k === 'ArrowRight') kc.x += st;
  else if (k === 'ArrowUp') kc.y += st; else if (k === 'ArrowDown') kc.y -= st;
  else if (k === 'Enter' || k === ' ') {
    e.preventDefault();
    const n = S.log.length; uClick(kc.x, kc.y);
    say(S.log.length > n ? S.log[0].detail : 'Nothing to change here');
    return;
  } else return;
  e.preventDefault();
  kc.x = Math.round(clamp(kc.x, 0, L) * 10) / 10; kc.y = Math.round(clamp(kc.y, 0, W) * 10) / 10;
  clearTimeout(liveT); liveT = setTimeout(() => say(`Cursor at ${kc.x.toFixed(1)}, ${kc.y.toFixed(1)} metres`), 250);
  if (!running || !onScreen()) draw();
});

/* ------------------------------------------------------------ side panel and timeline */
const TELE = [
  ['f-alt', 'Altitude', 'sim', 'Height of the simulated drone above the floor. It surveys at 2.8 m and guides at 2.5 m.'],
  ['f-bat', 'Battery', 'sim', 'Pretend battery, drained at an assumed 0.15 % per second while flying.'],
  ['f-mines', 'Mock mines mapped', 'sim', 'Virtual mock mines the drone has confirmed, out of those in the arena. A mine is confirmed after 0.4 s in the camera view.'],
  ['f-seen', 'Floor seen', 'sim', 'Share of the arena floor that has been inside the camera view.'],
  ['f-path', 'Route', 'calc', 'The current route’s version and length. A new version is planned whenever the map changes or the person strays.'],
  ['f-clear', 'Route clearance', 'calc', 'The closest any point of the current route comes to a mapped mock mine centre. It never goes below the 1 m clearance.'],
  ['f-minp', 'Person’s closest approach', 'sim', 'The closest the simulated person has come to any mock mine centre so far in this run, mapped or not. The self-test checks it never drops below 1.0 m in the normal and full runs.'],
  ['f-ms', 'Plan time', 'live', 'How long the A* planner took for the latest route, measured in your browser right now.'],
  ['f-ver', 'Replans', 'calc', 'How many times the route has been planned again in this run (after the first).'],
];
const TAGS = { sim: 'simulated', calc: 'computed', live: 'measured here' };
$('#tele').innerHTML = TELE.map(([id, k, t, ex]) => `<details><summary><span>${k} <i>${TAGS[t]}</i></span><b id="${id}">—</b></summary><p>${ex}</p></details>`).join('');

const KIND = { pose: 'Position', phase: 'Stage', mine: 'Map', path: 'Route', guide: 'Guide', gesture: 'Gesture', guard: 'Safety', person: 'Person', drone: 'Drone', start: 'Start', demo: 'Demo' };
const sev = e => /KILL|failed|NO_PATH|NO SAFE|IN_DANGER|safety circle/.test(e.detail) ? 'bad' : /OFF_PATH|ignored|drifts|missed by|PAUSED/.test(e.detail) ? 'warn' : '';
let lastPanel = 0;
function panels() {
  const st = S.state, idx = STEPS.indexOf(st), d = S.drone, gd = S.gd;
  const subst = st === 'GUIDE' && gd.state && gd.state !== 'GUIDING' ? gd.state : '';
  $('#steps').innerHTML = STEPS.map((s, k) => `<li class="${k < idx ? 'done' : k === idx ? (subst ? 'warn' : 'on') : ''}">${s}</li>`).join('')
    + (SIDE.includes(st) ? `<li class="${st === 'POSE_BLIND' ? 'warn' : 'bad'}">${st}</li>` : '');
  $('#d-stage').textContent = st + (subst ? ' · ' + subst : '');
  $('#d-time').textContent = `${S.t.toFixed(0)} s`;
  $('#d-run').textContent = tour && tour.cur ? 'Tour: paused' : running ? `Running ${speed}×` : 'Paused';
  $('#play').textContent = running ? 'Pause' : 'Start';
  let w = 'WAIT', msg = 'Stay on the start pad', cls = 'warn';
  if (st === 'SURVEY') msg = 'Stay on the start pad: the drone is mapping the field';
  else if (st === 'PLAN') msg = 'Route found; the drone is coming back for you';
  else if (st === 'FIND_PERSON') { w = S.gesture ? 'LOCK' : 'WAIT'; msg = S.gesture ? 'Hold your arms crossed on your chest' : 'Cross your arms on your chest to lock the drone'; }
  else if (['GUIDE', ...SIDE].includes(st)) { w = INSTR[gd.state] || 'WAIT'; msg = gd.msg || ''; cls = w === 'GO' ? '' : w === 'STOP' ? 'stop' : 'warn'; }
  else if (['ARRIVED', 'LAND', 'DONE'].includes(st)) { w = 'SAFE'; msg = 'You made it across'; cls = ''; }
  $('#instr').textContent = w; $('#instr-msg').textContent = msg; $('#instr-box').className = 'instr ' + cls;
  let seen = 0; for (const v of S.seen) seen += v;
  const ok = S.plan && S.plan.ok;
  $('#f-alt').textContent = `${d.z.toFixed(1)} m`;
  $('#f-bat').textContent = `${S.battery.toFixed(0)} %`;
  $('#f-mines').textContent = `${S.mines.filter(m => m.known).length} / ${S.mines.length}`;
  $('#f-seen').textContent = `${Math.round(100 * seen / S.seen.length)} %`;
  $('#f-path').textContent = ok ? `v${S.pathV} · ${S.plan.length.toFixed(1)} m` : S.plan ? 'none' : '—';
  $('#f-clear').textContent = ok && isFinite(S.plan.minClear) ? `${S.plan.minClear.toFixed(2)} m` : '—';
  $('#f-ms').textContent = ok ? (S.plan.ms < 0.1 ? '< 0.1 ms' : `${S.plan.ms.toFixed(1)} ms`) : '—';
  $('#f-ver').textContent = String(Math.max(0, S.pathV - 1));
  $('#f-minp').textContent = isFinite(S.minP) ? `${S.minP.toFixed(2)} m` : '—';
  const [o1, o2] = objective(); $('#obj').textContent = o1; $('#next').textContent = o2;
  const pc = Math.round(progress() * 100); $('#d-prog').style.width = pc + '%'; $('#d-pct').textContent = pc + ' %'; $('#d-progbar').setAttribute('aria-valuenow', pc);
  scrubUI();
  if (mode3d && V3) {
    const n = Math.min(CHECKS.length, Math.floor(S.sub / 0.35)), ov = overlayText();
    const t = ov || (st === 'PREFLIGHT' ? `Arming guard: pre-arm checks ${n} of ${CHECKS.length}` : st === 'PLAN' ? 'A* route planned: 1 m from every mock mine' : '');
    v3note.hidden = !t; v3note.textContent = t; v3note.className = 'v3note' + (ov ? ' bad' : '');
  }
  if (logDirty) {
    const el = $('#log');
    el.innerHTML = S.log.slice(0, 60).reverse().map(e => `<li class="${sev(e)}"><time><button type="button" class="tl" data-n="${Math.round(e.t * 30)}" title="Go back to this moment">${e.t.toFixed(1)} s</button></time><b>${esc(KIND[e.kind] || e.kind)}</b><span>${esc(e.detail)}${explain(e) ? `<small>${esc(explain(e))}</small>` : ''}</span></li>`).join('');
    if ($('#autoscroll').checked) el.scrollTop = el.scrollHeight;
    logDirty = false;
  }
}

/* ------------------------------------------------------------ drone camera */
// The downward camera's picture: the nose is the top of the image, the frame is the footprint
// (vertical FOV along the nose, horizontal FOV sideways), so it is 16:9 like the real 640 x 360.
const cc = $('#cam'), ccx = cc.getContext('2d');
function drawCam() {
  const w = cc.clientWidth, h = Math.round(w * 9 / 16), dpr = V.dpr, d = S.drone, c = ccx, note = $('#cam-note');
  if (!w) return;
  if (cc.width !== Math.round(w * dpr)) { cc.width = Math.round(w * dpr); cc.height = Math.round(h * dpr); }
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = PAL.out; c.fillRect(0, 0, w, h);
  if (d.z < 0.3 || S.state === 'KILLED') {
    c.fillStyle = PAL.label; c.font = `600 14px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(S.state === 'KILLED' ? 'No signal' : 'On the ground', w / 2, h / 2);
    note.textContent = S.state === 'KILLED' ? 'Camera lost with the drone' : 'Camera idle'; return;
  }
  const fs = footprint(d.z)[1], save = V;
  V = { pxm: w / fs, camX: 0, w, h, dpr };
  const boxes = [];
  try {
    c.translate(w / 2, h / 2); c.rotate(d.yaw - Math.PI / 2); c.translate(-sx(d.x), -sy(d.y));
    drawFloor(c, V.pxm);
    for (const m of S.mines) drawMine(c, m, V.pxm, 1);
    if (S.person) drawPerson(c, S.person, V.pxm);
    const M = c.getTransform(), at = (x, y) => { const q = M.transformPoint({ x: sx(x), y: sy(y) }); return [q.x / dpr, q.y / dpr]; };
    for (const m of S.mines) {
      const [px, py] = at(m.x, m.y);
      if (px < 0 || py < 0 || px > w || py > h) continue;
      const tracking = !(m.hidden && S.state !== 'GUIDE');
      boxes.push({ px, py, r: 0.38 * V.pxm, col: m.known ? PAL.ok : '#ffffff', t: m.known ? `${m.c} mock mine` : `${m.c} checking ${Math.round(100 * Math.min(1, m.seen / CFG.confirm))}%`, show: tracking, known: m.known });
    }
    if (S.person && !S.unseen) { const [px, py] = at(S.person.x, S.person.y); if (px > 0 && py > 0 && px < w && py < h) boxes.push({ px, py, r: 0.5 * V.pxm, col: PAL.person, t: S.locked ? 'person ID 1 LOCKED' : 'person ID 1', show: true, person: true }); }
  } finally { V = save; }
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.font = `600 12px ${FONT}`; c.textBaseline = 'bottom'; c.textAlign = 'left'; c.lineWidth = 2;
  for (const b of boxes) {
    if (!b.show) continue;
    c.strokeStyle = b.col; c.strokeRect(b.px - b.r, b.py - b.r, 2 * b.r, 2 * b.r);
    const tw = c.measureText(b.t).width + 8, lx = clamp(b.px - b.r, 0, w - tw), ly = Math.max(16, b.py - b.r);
    c.fillStyle = b.col; c.fillRect(lx, ly - 16, tw, 16); c.fillStyle = '#04140f'; c.fillText(b.t, lx + 4, ly - 2);
  }
  c.fillStyle = '#0a1311c0'; c.fillRect(0, h - 20, w, 20); c.fillStyle = PAL.ok; c.textBaseline = 'middle';
  c.fillText(`${d.z.toFixed(1)} m · ${fs.toFixed(1)} m wide view · simulated`, 8, h - 10);
  const inView = boxes.filter(b => b.show && !b.person).length, conf = boxes.filter(b => b.known).length;
  note.textContent = inView ? `${inView} mock mine${inView > 1 ? 's' : ''} in view, ${conf} confirmed` : 'No mock mines in view';
}

/* ------------------------------------------------------------ guided tour */
// Each card waits for its moment in the simulation, pauses it, explains, and Continue resumes.
const TOUR = [
  { at: () => true, h: 'The arena',
    p: "A synthetic copy of the 40 × 10 m arena from the organisers' drawing. Twenty virtual mock mines lie somewhere on it; the dark floor is what the drone has not seen yet. A person waits on the start pad on the left and has to reach the finish pad on the right without coming within 1 m of any of them.", f: '#stage' },
  { at: () => S.state === 'PREFLIGHT' && S.sub > 2.6, h: 'Safety checks before the motors start',
    p: 'The arming guard checks seven things: the kill switch, the flight-controller heartbeat, a position fix, that the drone is on the ground, inside the geofence, the battery, and a fresh obstacle scan. Every movement command later in the mission passes through this guard as well.', f: '#stage' },
  { at: () => S.state === 'SURVEY' && S.sub > 4, h: 'Surveying the field',
    p: 'The drone flies two lanes at 2.8 m. The dashed box is what its downward camera sees; the camera panel shows the picture. A mock mine is only confirmed after it stays in view for 0.4 s, so a single bad frame cannot add one.', f: '#cam-panel' },
  { at: () => S.state === 'PLAN' && S.sub > 0.1, h: 'Planning a safe route',
    p: () => `Each mapped mock mine now has a 1 m safety circle. A* searched the highlighted cells of a 0.2 m grid for the cheapest way to the finish, preferring cells far from mines, then straightened the route: ${S.plan.length.toFixed(1)} m long, never closer than ${S.plan.minClear.toFixed(2)} m to a mine, found in ${S.plan.ms.toFixed(1)} ms in your browser.`, f: '#stage' },
  { at: () => S.state === 'FIND_PERSON' && S.gesture && S.gesture.t > 0.3, h: 'Locking on with a gesture',
    p: 'The drone comes back and finds the person. They cross their arms on their chest and hold it for a second, and the drone locks onto that one person. From now on it ignores everybody else.', f: '#instr-box' },
  { at: () => S.state === 'GUIDE' && S.sub > 1.5, h: 'Guiding',
    p: 'The drone flies 0.8 m ahead of the person along the route. The person hears simple words (GO, WAIT, STOP, BACK) and follows the white arrow, which is never allowed to point through a safety circle.', f: '#instr-box' },
  { at: () => S.state === 'GUIDE' && S.gd.state === 'OFF_PATH', h: 'Off the route',
    p: 'The person has drifted more than 0.5 m from the route. They hear BACK, and if they stay off it for half a second the route is planned again from where they actually stand.', f: '#log-panel' },
  { at: () => S.state === 'GUIDE' && S.mines.some(m => m.hidden && m.known), h: 'A mock mine the survey missed',
    p: 'The camera has just confirmed a mock mine that the survey did not see. The map changed, so a new route was planned at once from where the person stands. The earlier route is shown faded.', f: '#log-panel' },
  { at: () => S.state === 'GUIDE' && S.person.x > 27 && !S.paused, h: 'Pausing with a gesture',
    p: 'Holding both arms out in a T pauses the guidance. Press Send PAUSE and the simulated person makes the gesture.', act: () => uGesture('PAUSE'), go: 'Send PAUSE', f: '#gest-panel' },
  { at: () => S.paused && S.t - (S.pausedAt || 0) > 2, h: 'Paused',
    p: 'The person hears WAIT and stays where they are; standing still does not count as straying. Arms up in a Y (FORWARD) carries on.', act: () => uGesture('FORWARD'), go: 'Send FORWARD', f: '#instr-box' },
  { at: () => S.state === 'ARRIVED', h: 'Across the arena',
    p: 'The person reached the finish strip without ever coming within 1 m of a mock mine. The drone now lands on the finish pad.', f: '#stage' },
  { at: () => S.state === 'DONE', h: 'Your turn', last: true, go: 'Finish',
    p: 'That is the whole simulated mission. Try it yourself: click the map to drop mock mines on the route, use the command buttons, press the kill switch, or switch to 3D and drag to look around.', f: '#stage' },
];
let tour = null;
function glow(sel) { document.querySelectorAll('.glow').forEach(e => e.classList.remove('glow')); if (sel) $(sel)?.classList.add('glow'); }
function tourStart() {
  started = true;
  setScenario('full'); newRun(2); speed = 2; $('#speed').value = '2'; S.drawn = 0;
  tour = { done: new Set(), cur: null }; $('#tourcard').hidden = false; running = false;
  tourCheck();
}
function tourShow(k) {
  tour.cur = k; tour.done.add(k); running = false;
  $('#tour-n').textContent = `Guided tour · ${tour.done.size} of ${TOUR.length}`;
  $('#tour-h').textContent = k.h;
  $('#tour-p').textContent = typeof k.p === 'function' ? k.p() : k.p;
  $('#tour-go').textContent = k.go || 'Continue';
  glow(k.f); panels();
}
function tourCheck() {
  if (!tour || tour.cur) return;
  const k = TOUR.find(k => !tour.done.has(k) && k.at());
  if (k) tourShow(k);
}
function tourEnd() { if (!tour) return; tour = null; $('#tourcard').hidden = true; glow(null); running = true; }
$('#tour-go').addEventListener('click', () => {
  if (!tour || !tour.cur) return;
  const k = tour.cur; tour.cur = null;
  if (k.act) k.act();
  if (k.last) tourEnd(); else { glow(null); running = true; }
});
$('#tour-x').addEventListener('click', tourEnd);
$('#tour').addEventListener('click', () => { tourStart(); $('#dash').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); });

/* ------------------------------------------------------------ input */
function worldAt(e, canvas, view) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / view.pxm + view.camX, W + MARGIN - (e.clientY - r.top) / view.pxm];
}
cv.addEventListener('click', e => uClick(...worldAt(e, cv, V)));
function clickAt(x, y) {
  if (x < 0 || x > L || y < 0 || y > W || S.state === 'KILLED' || S.state === 'DONE') return;
  let bi = -1, bd = 0.7;
  S.mines.forEach((m, k) => { const dd = Math.hypot(m.x - x, m.y - y); if (m.known && dd < bd) { bd = dd; bi = k; } });
  if (bi >= 0) { const m = S.mines.splice(bi, 1)[0]; log('mine', `${m.c} mock mine removed at (${m.x.toFixed(1)}, ${m.y.toFixed(1)}) m by you`); syncKnown(); return; }
  if (x < 1 || x > 39) { log('mine', 'mock mines go on the course, not on the start or finish strip'); return; }
  const c = COLN[(S.r() * 4) | 0];
  S.mines.push({ x, y, c, seen: 1, known: true, user: true });
  log('mine', `${c} mock mine confirmed at (${x.toFixed(1)}, ${y.toFixed(1)}) m, dropped by you`); syncKnown();
}
$('#play').addEventListener('click', () => { started = true; running = !running; panels(); });
$('#speed').addEventListener('change', e => { speed = +e.target.value; });
$('#reset').addEventListener('click', () => { tourEnd(); newRun(S.seed); running = true; });
$('#new').addEventListener('click', () => { tourEnd(); newRun(S.seed + 1); running = true; });
$('#skip').addEventListener('click', () => {
  const s0 = S.state; if (s0 === 'KILLED') return;
  for (let n = 0; S.state === s0 && n < 30 * 300; n++) tickSim(1 / 30);
  log('demo', `skipped ahead to ${S.state}`); running = true;
});
$('#kill').addEventListener('click', () => uKill());
$('#cta-mission').addEventListener('click', () => { tourEnd(); started = true; running = true; });   // hero button: scroll down and start
document.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => uGesture(b.dataset.g)));

/* ------------------------------------------------------------ loop */
let last = performance.now(), acc = 0, frameNo = 0;
// The mission only advances while the dashboard is on screen (or full screen) and the tab is visible.
// It starts by itself the first time a visitor scrolls to it (not with reduced motion: then Start starts it).
function onScreen() {
  if (isFs()) return true;
  if (document.hidden || dash.offsetParent === null) return false;   // tab hidden, or section hidden (presentation)
  const r = dash.getBoundingClientRect();
  return r.bottom > innerHeight * 0.2 && r.top < innerHeight * 0.8;
}
function tick(dt) {   // one animation frame of simulation time
  if (!started && !reduce && onScreen()) { started = true; running = true; }
  // planning runs in slow motion (at most 0.6x) so the search can be watched
  const sp = S.state === 'PLAN' && !reduce ? Math.min(speed, 0.6) : speed;
  if (running && !demoOpen && onScreen()) { acc += dt * sp; let n = 0; while (acc >= 1 / 30 && n++ < 40) { tickSim(1 / 30); acc -= 1 / 30; } }
  else acc = 0;
  if (S.path) S.drawn = Math.min(P.pathLength(S.path), S.drawn + 0.6 * Math.max(1, speed / 2));
  tourCheck();
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  tick(dt);
  if (onScreen() && !demoOpen) {   // draw only while the dashboard is on screen
    if (mode3d && V3) V3.render(S, ++frameNo);
    if (view !== '3d' || !V3) draw();
    drawCam();
    if (now - lastPanel > 120) { panels(); lastPanel = now; }
  }
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------ shared with the other scripts */
window.GarudDraw = {
  PAL, MCOL, COLN, MARGIN, L, W, rng, FONT, drawFloor, drawMine, drawCircles, drawPath, polyline, disc, legendHTML,
  withView(view, fn) { const save = V; V = view; try { return fn(); } finally { V = save; } },
  sx: x => sx(x), sy: y => sy(y),
};
window.GarudMission = {
  get S() { return S; }, get tour() { return tour; }, get running() { return running; }, set running(v) { running = v; },
  step: tickSim, tick, newRun: (seed, scn) => { if (scn) setScenario(scn); newRun(seed); }, gesture: g => uGesture(g), kill: () => uKill(), clickAt: (x, y) => uClick(x, y),
  tourStart, tourEnd, tourCheck, setMode, draw, panels, TOUR, word, get SCN() { return SCN; }, setScenario, seekTo, demoTimeline, objective, progress, explain,
  get rec() { return rec; }, get view() { return view; }, get V3() { return V3; },
  set planOverride(v) { planOverride = v; }, set demoOpen(v) { demoOpen = v; if (!v) { sizeArena(); size3d(); } },
  drawTo(ctx, vw) { const save = V; V = vw; try { draw(ctx); } finally { V = save; } },
  get started() { return started; }, get visible() { return onScreen(); }, get cursor() { return kc; },
  tourNext: () => $('#tour-go').click(),
};


/* ------------------------------------------------------------ scenarios */
// Each scenario says where its behaviour comes from. 'project' = the rule the project's code applies
// (file named); 'illustrative' = an event made up to show that rule (labelled on screen).
const SIDE = ['NO_PATH', 'KILLED', 'PERSON_LOST', 'POSE_BLIND', 'ABORTED'];
const SCN = {
  full: { label: 'Full demonstration', hidden: true, stray: true,
    note: 'A mock mine the survey missed appears on the route, and the person strays once. Project behaviour: replanning on a map change and on deviation (garud_auto/mission.py, garud_map/guide.py; sim_auto late_mine scenario).' },
  normal: { label: 'Normal mission', hidden: false, stray: false,
    note: 'Survey, plan, lock, guide, land, with nothing going wrong. Project behaviour: garud_auto/mission.py stages.' },
  late: { label: 'Newly discovered mock mine', hidden: true, stray: false,
    note: 'A mock mine the survey missed is confirmed while guiding; the route is planned again at once from where the person stands. Project behaviour: mission.py replans when the map changes (sim_auto late_mine).' },
  blocked: { label: 'Blocked route', hidden: false, stray: false,
    note: 'Illustrative: a line of mock mines is confirmed across the arena ahead of the person. Project behaviour: no route → NO_PATH, the person is told STOP. Illustrative again: 6 s later three of them are re-checked as false detections and removed, and the route reopens.' },
  deviate: { label: 'Person deviating', hidden: false, stray: true, twice: true,
    note: 'The person drifts off the route twice. Project behaviour: more than 0.5 m off for 0.5 s → BACK, then a new route from where they stand (garud_map/guide.py).' },
  lost: { label: 'Lost person', hidden: false, stray: false,
    note: 'Illustrative: the camera stops seeing the person. Project behaviour (mission.py): after 2 s PERSON_LOST, the person is told STOP and the drone flies back over where they were last seen; seen again → guide on with a new route; 10 s → land.' },
  blind: { label: 'Loss of position confidence', hidden: false, stray: false,
    note: 'Illustrative: the drone loses its position fix for 3.5 s. Project behaviour (mission.py POSE_BLIND): after 1.5 s without a fix it holds, climbs toward 3 m to see the floor again, and the person is told WAIT; with the fix back, guiding goes on.' },
  estop: { label: 'Emergency stop', hidden: false, stray: false,
    note: 'Illustrative: the kill switch is pressed while guiding. Project behaviour (garud_fc/guard.py): motors off at once, latched until reset on the ground; the person is told STOP. A fall is recorded, not prevented.' },
  battery: { label: 'Low simulated battery', hidden: false, stray: false, battery: 31,
    note: 'The pretend battery starts at 31 % (chosen for the demonstration) and drains at an assumed 0.15 %/s. Project behaviour (garud_fc/fc.yaml): arming needs 30 %; below 20 % in flight the guard lands (FAILSAFE) and the mission is aborted; the person is told STOP.' },
};
let curScn = 'full';
const scnSel = $('#scn');
scnSel.innerHTML = Object.entries(SCN).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('');
function setScenario(k) { curScn = SCN[k] ? k : 'full'; scnSel.value = curScn; $('#scn-note').innerHTML = `<b>${esc(SCN[curScn].label)}.</b> ${esc(SCN[curScn].note)}`; }
scnSel.addEventListener('change', () => { tourEnd(); setScenario(scnSel.value); newRun(S.seed); if (started) running = true; });
setScenario('full');

// a sideways drift, away from mock mines (same safety test as the built-in stray)
function strayNow(dist) {
  const p = S.person, q = [p.x, p.y];
  const a = P.pointAt(S.path, S.along), b = P.pointAt(S.path, S.along + 0.3), nl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  for (const sg of [1, -1]) {
    const nx = -(b[1] - a[1]) / nl * sg, ny = (b[0] - a[0]) / nl * sg, ex = p.x + nx * dist, ey = p.y + ny * dist;
    if (ey > 0.6 && ey < 9.4 && G.segClear(q, [ex, ey], 1.5) && S.mines.every(m => Math.hypot(m.x - ex, m.y - ey) > 1.6)) {
      S.drift = { vx: nx * 0.7, vy: ny * 0.7, t: dist / 0.7 }; log('person', 'ID 1 drifts off the route again (scenario)'); return true;
    }
  }
  return false;
}

// runs after every simulation step
function scenario(dt) {
  const c = S.scn, k = S.sc, d = S.drone, p = S.person, gd = S.gd, guiding = S.state === 'GUIDE' && p;
  if (c.twice && guiding && S.strayed && !S.drift && !k.second && p.x > 24 && gd.state === 'GUIDING') k.second = strayNow(1.2) || p.x > 30;
  if (curOf(c) === 'blocked') {
    if (guiding && !k.wall && p.x > 13) {
      const wx = Math.min(36, p.x + 6); let n = 0;
      for (let y = 0.3; y <= 9.95; y += 0.9) { S.mines.push({ x: wx, y, c: COLN[n++ % 4], seen: 1, known: true, wall: true }); }
      k.wall = { x: wx, t: S.t };
      log('mine', `${n} mock mines confirmed in a line across the arena at x = ${wx.toFixed(1)} m (scenario)`); syncKnown();
    }
    if (k.wall && !k.cleared && S.state === 'NO_PATH' && S.t - k.wall.t > 6) {
      const wall = S.mines.filter(m => m.wall).sort((a, b) => Math.abs(a.y - 5) - Math.abs(b.y - 5)).slice(0, 3);
      S.mines = S.mines.filter(m => !wall.includes(m)); k.cleared = true;
      log('mine', '3 mock mines in the middle of the line re-checked as false detections and removed (illustrative)'); syncKnown();
    }
  }
  if (curOf(c) === 'lost') {
    if (guiding && !k.lost && p.x > 17 && gd.state === 'GUIDING') { k.lost = { t0: S.t, last: [p.x, p.y] }; S.unseen = true; log('person', 'ID 1 is no longer seen by the camera (scenario)'); }
    if (k.lost && !k.found) {
      if (S.state === 'GUIDE' && S.t - k.lost.t0 > 2) {
        go('PERSON_LOST', 'person not seen for 2 s');
        gd.state = 'PERSON_LOST'; gd.target = null; gd.msg = 'STOP - stay where you are until the drone finds you';
        log('guide', 'PERSON_LOST: ' + gd.msg);
      }
      if (S.state === 'PERSON_LOST') {
        flyTo(k.lost.last[0], k.lost.last[1], CFG.guideAlt, 0.5, dt, d.yaw);   // fly back over the last known position
        const [fa, fs] = footprint(d.z), dx = p.x - d.x, dy = p.y - d.y, cy = Math.cos(d.yaw), sy2 = Math.sin(d.yaw);
        const inView = Math.abs(dx * cy + dy * sy2) < fa / 2 && Math.abs(-dx * sy2 + dy * cy) < fs / 2;
        if (inView && S.sub > 2.5) {
          k.found = true; S.unseen = false; log('person', 'ID 1 seen again (scenario)'); go('GUIDE', 'person found again');
          if (!replan([p.x, p.y], 'person found again')) noPath();
        } else if (S.sub > 10) { k.found = true; go('LAND', 'person lost for 10 s'); }
      }
    }
  }
  if (curOf(c) === 'blind') {
    if (guiding && !k.blind && p.x > 15 && gd.state === 'GUIDING') { k.blind = { t0: S.t }; log('pose', 'position fix lost: the floor can no longer be tracked (scenario)'); }
    if (k.blind && !k.fixed) {
      const age = S.t - k.blind.t0;
      if (S.state === 'GUIDE' && age > 1.5) {
        go('POSE_BLIND', 'no position fix for 1.5 s: hold, climb to 3 m, person waits');
        gd.state = 'POSE_BLIND'; gd.target = null; gd.msg = 'WAIT - the drone is finding its position again';
      }
      if (S.state === 'POSE_BLIND') {
        flyTo(d.x, d.y, 3.0, 0, dt, d.yaw);
        if (age > 5) { k.fixed = true; log('pose', 'position fix again (POSE_OK)'); go('GUIDE', 'position fix again'); gd.state = 'GUIDING'; }
      }
    }
  }
  if (curOf(c) === 'estop' && guiding && !k.kill && p.x > 20) { k.kill = true; log('demo', 'emergency stop pressed (scenario)'); kill(); }
  if (c.battery) {
    if (!k.batt && d.z > 0.05 && S.battery < 20 && !['KILLED', 'ABORTED', 'LAND', 'DONE'].includes(S.state)) {
      k.batt = true;
      log('guard', `FAILSAFE: battery ${S.battery.toFixed(1)} % is below the 20 % landing level: land now`);
      gd.state = 'STOPPED'; gd.target = null; gd.msg = 'STOP - the drone is landing'; S.paused = false;
      go('ABORTED', 'guard FAILSAFE: battery low');
    }
    if (S.state === 'ABORTED') {
      d.z = Math.max(0, d.z - 0.6 * dt);
      if (d.z === 0 && !k.landed) { k.landed = true; log('guard', 'landed where it was, disarmed'); }
    }
  }
}
const curOf = c => Object.keys(SCN).find(key => SCN[key] === c);

/* ------------------------------------------------------------ recorder, replay and the timeline */
// The simulation is deterministic: the same seed, scenario and user actions at the same steps give the
// same run. The recorder keeps the user's actions; going back in time re-runs the field from the start.
let rec = { seed: 1, scn: 'full', events: [], maxN: 0 }, seeking = false, demoOpen = false, planOverride = null;
function onNewRun() {
  const scn = seeking ? rec.scn : curScn;
  S.scn = SCN[scn]; S.sc = {}; S.n = 0; S.minP = Infinity; S.unseen = false;
  if (!S.scn.stray) S.strayed = true;
  if (S.scn.battery) S.battery = S.scn.battery;
  if (!seeking) rec = { seed: S.seed, scn, events: [], maxN: 0 };
}
function applyAt(n) { for (const e of rec.events) if (e.n === n) doAct(e); }
function doAct(e) { if (e.type === 'click') clickAt(e.a[0], e.a[1]); else if (e.type === 'gesture') gesture(e.a[0]); else if (e.type === 'kill') kill(); }
function act(type, ...a) {
  if (S.n < rec.maxN) { rec.events = rec.events.filter(e => e.n < S.n); rec.maxN = S.n; }   // acting in the past: a new branch
  const e = { n: S.n, type, a }; rec.events.push(e); doAct(e); logDirty = true;
}
const uClick = (x, y) => act('click', x, y), uGesture = g => act('gesture', g), uKill = () => act('kill');

function tickSim(dt) {
  if (S.n < rec.maxN) applyAt(S.n);
  step(dt);
  if (S.scn) scenario(dt);
  if (S.person && ['GUIDE', 'PERSON_LOST', 'POSE_BLIND', 'NO_PATH', 'ARRIVED', 'KILLED', 'ABORTED'].includes(S.state))
    for (const m of S.mines) { const dd = Math.hypot(m.x - S.person.x, m.y - S.person.y); if (dd < S.minP) S.minP = dd; }
  S.n++;
  if (S.n > rec.maxN) rec.maxN = S.n;
}
function seekTo(n) {
  n = clamp(Math.round(n), 0, rec.maxN);
  if (n < S.n || S.seed !== rec.seed) { const keep = rec; seeking = true; try { newRun(keep.seed); } finally { seeking = false; } rec = keep; }
  while (S.n < n && S.seed === rec.seed) tickSim(1 / 30);
  S.drawn = 1e9; logDirty = true;
  if (!demoOpen) { draw(); drawCam(); panels(); }
}
const scrub = $('#scrub');
let dragging = false, seekRaf = 0;
function scrubUI() {
  scrub.max = String(rec.maxN);
  if (!dragging) scrub.value = String(S.n);
  $('#scrub-t').textContent = `${(S.n / 30).toFixed(1)} s / ${(rec.maxN / 30).toFixed(1)} s`;
  const past = S.n < rec.maxN;
  $('#scrub-mode').textContent = past ? 'Replay' : 'Live'; $('#scrub-mode').className = 'tag ' + (past ? 'rec' : 'sim');
}
scrub.addEventListener('input', () => {
  dragging = true; running = false;
  cancelAnimationFrame(seekRaf); seekRaf = requestAnimationFrame(() => seekTo(+scrub.value));
});
scrub.addEventListener('change', () => { dragging = false; seekTo(+scrub.value); });
$('#replay').addEventListener('click', () => { tourEnd(); started = true; seekTo(0); running = true; });
$('#log').addEventListener('click', e => { const b = e.target.closest('.tl'); if (!b) return; running = false; seekTo(+b.dataset.n); });

/* ------------------------------------------------------------ objective, next action, progress, explanations */
function objective() {
  const st = S.state, gd = S.gd, left = S.path ? Math.max(0, P.pathLength(S.path) - S.along) : 0;
  switch (st) {
    case 'PREFLIGHT': return ['Pass the arming guard’s 7 pre-arm checks', 'Take off to the 2.8 m survey height'];
    case 'TAKEOFF': return ['Climb to 2.8 m', 'Fly the first survey lane'];
    case 'SURVEY': return [`Map the arena: survey waypoint ${Math.min(S.wp + 1, 4)} of 4`, 'Plan a route 1 m clear of every mapped mock mine'];
    case 'PLAN': return ['Plan the safest short route with A*', 'Fly back and find the person on the start pad'];
    case 'FIND_PERSON': return [S.locked ? 'Hold the lock' : 'Find the person and wait for a chest-cross LOCK', 'Guide the person along the route'];
    case 'GUIDE': return [`Guide ID 1 along route v${S.pathV}: ${left.toFixed(1)} m to go`,
      { OFF_PATH: 'Bring the person back to the route, or plan from where they stand', IN_DANGER: 'Step the person back out of the safety circle', PAUSED: 'Wait for the FORWARD gesture' }[gd.state] || 'Reach the finish strip'];
    case 'ARRIVED': return ['Fly to the finish pad', 'Land'];
    case 'LAND': return ['Land on the finish pad', 'Motors off'];
    case 'DONE': return ['Mission complete', 'A new field starts in a few seconds'];
    case 'NO_PATH': return ['Hold: no route keeps 1 m from every mapped mock mine', 'Plan again as soon as the map changes'];
    case 'PERSON_LOST': return ['Find the person: fly back over where they were last seen', 'Guide on when they are seen again; land after 10 s'];
    case 'POSE_BLIND': return ['Hold and climb toward 3 m to recover the position fix', 'Guide on when the fix is back'];
    case 'KILLED': return ['Motors off: kill switch latched', 'Reset on the ground'];
    case 'ABORTED': return ['Land now: guard failsafe', 'Disarm on the ground'];
  }
  return ['', ''];
}
function progress() {
  const st = S.state, p = S.person;
  const guideP = p ? clamp(p.x / EXIT_X, 0, 1) : 0;
  switch (st) {
    case 'PREFLIGHT': return 0.03 * clamp(S.sub / 2.85, 0, 1);
    case 'TAKEOFF': return 0.03 + 0.03 * clamp(S.drone.z / CFG.surveyAlt, 0, 1);
    case 'SURVEY': return 0.06 + 0.34 * clamp(S.wp / 4, 0, 1);
    case 'PLAN': return 0.4 + 0.05 * clamp(S.sub / 2.2, 0, 1);
    case 'FIND_PERSON': return 0.45 + 0.05 * (S.gesture ? S.gesture.t : 0);
    case 'ARRIVED': return 0.93;
    case 'LAND': return 0.97;
    case 'DONE': return 1;
  }
  return 0.5 + 0.42 * guideP;   // GUIDE and its side states
}
function explain(e) {
  const d = e.detail;
  if (e.kind === 'phase') {
    const st = d.split(' ')[0];
    return { PREFLIGHT: '', TAKEOFF: 'All pre-arm checks passed, so the guard allows take-off.', SURVEY: 'The drone flies two lanes so its camera covers the whole arena.',
      PLAN: 'The survey is done: the mapped mock mines go into the safety grid and A* plans a route.', FIND_PERSON: 'The drone looks for one person on the start pad and waits for the chest-cross gesture.',
      GUIDE: 'The drone flies just ahead of the locked person and tells them where to walk.', ARRIVED: 'The person is on the finish strip.', LAND: 'The drone descends on the finish pad.',
      DONE: 'Motors off on the ground.', NO_PATH: 'Every way to the finish passes within 1 m of a mapped mock mine, so the person must stop.',
      KILLED: 'The kill switch cuts the motors at once. It stays latched until a reset on the ground.',
      PERSON_LOST: 'The tracker has not seen the person for 2 s, so guiding stops until they are found.',
      POSE_BLIND: 'Without a fresh position fix, new mock mines could be put in the wrong place, so the drone holds and climbs.',
      ABORTED: 'The guard outranks the mission: a failsafe means landing now.' }[st] || '';
  }
  if (e.kind === 'path') {
    if (d.startsWith('failed')) return 'No route keeps 1 m from every mapped mock mine.';
    if (d.includes('(survey done)')) return 'First route, planned from the start pad over everything the survey mapped.';
    if (d.includes('(deviation)')) return 'The person stayed more than 0.5 m off the route for half a second, so the route starts again from where they stand.';
    if (d.includes('(map changed)')) return 'A mock mine was added to or removed from the map, so the route is checked and planned again.';
    if (d.includes('(person locked)') || d.includes('(person found again)')) return 'The route now starts exactly where the person is.';
  }
  if (e.kind === 'mine' && d.includes('confirmed')) return d.includes('dropped by you') ? 'You placed it; it counts as mapped at once.' : 'It stayed in the camera view for 0.4 s, so it is now on the map.';
  if (e.kind === 'guide' && d.startsWith('OFF_PATH')) return 'More than 0.5 m from the route: the person is told BACK.';
  if (e.kind === 'guide' && d.startsWith('IN_DANGER')) return 'Inside a 1 m safety circle: the arrow points straight out of it.';
  if (e.kind === 'guide' && d.startsWith('PAUSED')) return 'Standing still while paused does not count as straying.';
  return '';
}
function planPhase() {
  if (planOverride !== null) return planOverride;
  return S.state === 'PLAN' ? clamp(S.sub / 2.0, 0, 1) : null;
}

/* ------------------------------------------------------------ judges' demo support */
// Runs a field once, start to finish, and returns the step at which each stage began (for js/demo.js).
function demoTimeline(seed) {
  const saveScn = curScn; setScenario('full'); newRun(seed);
  const at = {}; let n = 0;
  while (S.state !== 'DONE' && n < 30 * 200) {
    const st = S.state; tickSim(1 / 30); n++;
    if (S.state !== st && at[S.state] === undefined) at[S.state] = S.n;
    if (at.late === undefined && S.mines.some(m => m.hidden && m.known)) at.late = S.n;
    if (at.stray === undefined && S.drift) at.stray = S.n;
  }
  at.end = S.n;
  newRun(seed); setScenario(saveScn); rec.scn = 'full';
  S.scn = SCN.full;
  return at;
}

/* ------------------------------------------------------------ boot */
const ro = new ResizeObserver(() => { sizeArena(); size3d(); if (S) { draw(); drawCam(); } });
ro.observe(stage);
sizeArena(); renderLegend();
if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) $('#lite').checked = true;
window.claude?.hot?.snapshot?.(() => ({ seed: S.seed, speed }));
const boot = d => {
  speed = +(d?.speed) || 2; $('#speed').value = String(speed);
  newRun(+(d?.seed) || 1);
  S.drawn = 1e9; draw(); drawCam(); panels();
  requestAnimationFrame(t => { last = t; frame(t); });
};
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}
