/* GARUD website: overview strip, gesture lab, interactive architecture, evidence centre, journey, team,
 * section navigation and the full-screen presentation mode. All numbers come from js/data.js.
 */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const DATA = window.GARUD_DATA, M = window.GarudMission;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tag = (cat, text) => `<span class="tag ${cat}">${esc(text || DATA.categories[cat].short)}</span>`;

/* ------------------------------------------------------------ overview */
const run10 = DATA.pi.runs[0];
$('#strip').innerHTML = [
  [`${run10.fps} FPS`, `person tracking for ${run10.minutes} min on a Raspberry Pi 5`, 'hw', 'Live bench measurement'],
  [`${run10.tempC.toFixed(1)} °C`, 'peak temperature in that run, no throttling', 'hw', 'Live bench measurement'],
  [`${DATA.tests.modules.reduce((s, m) => s + m.n, 0)}`, `automated tests passing (${DATA.tests.date})`, 'sim', 'Simulation · tests'],
  [`${DATA.synthetic.found} / ${DATA.synthetic.truth}`, `virtual mock mines mapped from drawn video, largest error ${DATA.synthetic.maxErrM} m`, 'syn', 'Synthetic input'],
].map(([b, s, c, t]) => `<li>${tag(c, t)}<b>${esc(b)}</b><span>${esc(s)}</span></li>`).join('');

// show a real prototype photo when assets/prototype.jpg exists, otherwise keep the labelled concept illustration
const pimg = $('#proto-img');
pimg.onload = () => { pimg.hidden = false; $('#concept').style.display = 'none'; $('#herocap').textContent = 'The GARUD prototype.'; };
pimg.src = 'assets/prototype.jpg';

/* ------------------------------------------------------------ gesture lab */
// 17-keypoint skeletons (COCO order idea: nose, eyes, ears, shoulders, elbows, wrists, hips, knees, ankles), drawn from the camera's side
const BASE = { nose: [50, 20], le: [53, 17], re: [47, 17], lea: [57, 19], rea: [43, 19], ls: [63, 40], rs: [37, 40], lh: [58, 86], rh: [42, 86], lk: [59, 114], rk: [41, 114], la: [60, 142], ra: [40, 142] };
const GESTS = [
  { n: 'LOCK', t: 'Lock', how: 'Cross both arms on your chest.', cmd: 'Lock the drone onto this person', hold: '1.0 s', cat: 'hw', st: 'Real Pi camera: 1 lock (6 Dec 2026)', arms: { le: [68, 62], lw: [40, 52], re: [32, 62], rw: [60, 52] } },
  { n: 'UNLOCK', t: 'Unlock', how: 'Cross both arms above your head.', cmd: 'Release the lock', hold: '1.0 s', cat: 'hw', st: 'Real Pi camera: 1 unlock (6 Dec 2026)', arms: { le: [72, 22], lw: [45, 4], re: [28, 22], rw: [55, 4] } },
  { n: 'FORWARD', t: 'Forward', how: 'Both arms up and apart, like a Y.', cmd: 'Carry on after a pause', hold: '0.7 s', cat: 'plan', st: 'Unit tests on recorded keypoints only', arms: { le: [73, 23], lw: [83, 5], re: [27, 23], rw: [17, 5] } },
  { n: 'PAUSE', t: 'Pause', how: 'Both arms straight out, like a T.', cmd: 'Freeze the guidance', hold: '0.5 s', cat: 'plan', st: 'Unit tests on recorded keypoints only', arms: { le: [80, 40], lw: [97, 40], re: [20, 40], rw: [3, 40] } },
  { n: 'SCAN_LEFT', t: 'Scan left', how: 'Your left arm out, right arm down.', cmd: 'Turn the drone to look left', hold: '0.7 s', cat: 'plan', st: 'Unit tests on recorded keypoints only', arms: { le: [80, 40], lw: [97, 40], re: [35, 63], rw: [34, 84] } },
  { n: 'SCAN_RIGHT', t: 'Scan right', how: 'Your right arm out, left arm down.', cmd: 'Turn the drone to look right', hold: '0.7 s', cat: 'plan', st: 'Unit tests on recorded keypoints only', arms: { le: [65, 63], lw: [66, 84], re: [20, 40], rw: [3, 40] } },
];
// A person drawn over the 17 keypoints: the arms that make the gesture glow; the dots are what the pose model reports.
function skeleton(g) {
  const k = { ...BASE, ...g.arms }, P = n => `${k[n][0]} ${k[n][1]}`;
  const SKIN = '#e2ac7f', SKIN2 = '#c98f62', HAIR = '#2b1d16', SHIRT = '#2c7a64', SHIRT2 = '#22604f', PANTS = '#1d2f3f', SHOE = '#0e1714';
  const limb = (a, b, c, w, col) => `<path d="M${P(a)} L${P(b)} L${P(c)}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const seg = (a, b, w, col) => `<line x1="${k[a][0]}" y1="${k[a][1]}" x2="${k[b][0]}" y2="${k[b][1]}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  const arm = side => { const s = side + 's', e = side + 'e', w = side + 'w';
    return seg(s, e, 8.5, SHIRT2) + seg(e, w, 6.4, SKIN) + `<circle cx="${k[w][0]}" cy="${k[w][1]}" r="4" fill="${SKIN}"/>`; };
  const glow = side => limb(side + 's', side + 'e', side + 'w', 15, 'rgba(230,245,200,.28)');
  // arms crossed in front of the chest are drawn over the body; raised or side arms behind it
  const front = k.lw[1] > 44 && k.rw[1] > 44 && Math.abs(k.lw[0] - 50) < 16;
  const legs = seg('lh', 'lk', 9, PANTS) + seg('lk', 'la', 8, PANTS) + seg('rh', 'rk', 9, PANTS) + seg('rk', 'ra', 8, PANTS)
    + `<ellipse cx="${k.la[0] + 3}" cy="${k.la[1] + 2}" rx="6" ry="3.2" fill="${SHOE}"/><ellipse cx="${k.ra[0] - 3}" cy="${k.ra[1] + 2}" rx="6" ry="3.2" fill="${SHOE}"/>`;
  const torso = `<path d="M36 46 Q36 37 44 37 L56 37 Q64 37 64 46 L61 90 Q50 93 39 90 Z" fill="${SHIRT}"/><path d="M45 37 L50 45 L55 37" fill="none" stroke="${SHIRT2}" stroke-width="2"/>`
    + `<rect x="38.5" y="84" width="23" height="6" rx="2" fill="${PANTS}"/>`;
  const head = `<rect x="46.5" y="28" width="7" height="10" rx="3" fill="${SKIN2}"/><circle cx="50" cy="21" r="9.5" fill="${SKIN}"/>`
    + `<path d="M40.6 20 Q41 10.5 50 10.5 Q59 10.5 59.4 20 Q56 15 50 15.5 Q44 15 40.6 20 Z" fill="${HAIR}"/>`;
  const arms = glow('l') + glow('r') + arm('l') + arm('r');
  const dots = Object.keys(k).map(n => `<circle cx="${k[n][0]}" cy="${k[n][1]}" r="${['lw', 'rw', 'le', 're'].includes(n) ? 2.2 : 1.7}" fill="${['lw', 'rw', 'le', 're'].includes(n) ? '#e6f5c8' : '#3ccf9a'}" stroke="#06100d" stroke-width=".8"/>`).join('');
  return `<svg viewBox="-6 -8 112 160" role="img" aria-label="${esc(g.t)}: ${esc(g.how)}"><ellipse cx="50" cy="146" rx="24" ry="4" fill="#00000066"/>`
    + legs + (front ? torso + head + arms : arms + torso + head) + `<g class="kp">${dots}</g></svg>`;
}
$('#gcards').innerHTML = GESTS.map(g => `<article class="gcard">${skeleton(g)}<h3>${esc(g.t)}</h3><p>${esc(g.how)}</p>
  <dl><dt>Hold</dt><dd>${g.hold}</dd><dt>Command</dt><dd>${esc(g.cmd)}</dd><dt>Status</dt><dd>${tag(g.cat)} ${esc(g.st)}</dd></dl>
  <button class="btn sm" data-demo="${g.n}">Demonstrate in simulation</button></article>`).join('');
$$('[data-demo]').forEach(b => b.addEventListener('click', () => {
  M.gesture(b.dataset.demo);
  $('#dash').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}));

/* ------------------------------------------------------------ architecture */
const T = Object.fromEntries(DATA.tests.modules.map(m => [m.name, m.n]));
const NODES = [
  { id: 'cam', x: 20, y: 178, t: 'Camera input', f: 'garud_pi/camera.py', purpose: 'Reads frames from the Pi camera, a webcam or a recorded video file.', in: 'Camera or video file', out: 'Colour frames, 640 × 360', tests: `garud_pi suite: ${T.garud_pi} tests`, cat: 'hw', st: 'Ran for 10 minutes on the Pi 5 with the Camera Module 3 Wide.' },
  { id: 'det', x: 190, y: 58, t: 'Mock mine detection', f: 'garud_map/mine_detect.py', purpose: 'Finds coloured mock props by colour ranges (an optional YOLO detector exists) and gives each one a floor point.', in: 'Frame', out: 'Detections: colour, pixel box, floor point', tests: `garud_map suite: ${T.garud_map} tests`, cat: 'syn', st: 'Tested on computer-drawn video. Colour ranges not yet tuned on real props.' },
  { id: 'trk', x: 190, y: 178, t: 'Person tracking', f: 'garud_pi/tracker.py', purpose: 'Detects people with YOLO26, keeps their identity with ByteTrack and finds 17 pose keypoints.', in: 'Frame', out: 'People: track ID, box, keypoints', tests: `garud_pi suite: ${T.garud_pi} tests`, cat: 'hw', st: '11.7 FPS for 10 minutes on the Pi 5. Accuracy not scored against labels.' },
  { id: 'loc', x: 190, y: 298, t: 'Localisation', f: 'garud_auto/live_map.py', purpose: 'Works out where the camera is: floor texture tracked between frames, scaled by height, heading fixed from the start strip’s edge. ArUco floor markers are an alternative.', in: 'Frames, height', out: 'Camera pose x, y, heading in arena metres', tests: `garud_auto suite: ${T.garud_auto} tests`, cat: 'syn', st: 'Synthetic video only; drift grows with distance.' },
  { id: 'ges', x: 360, y: 178, t: 'Gesture lock', f: 'garud_pi/gesture.py', purpose: 'Turns held poses into a lock on one person and into commands only that person can give.', in: 'Keypoints of each person', out: 'Lock state, commands', tests: `garud_pi suite: ${T.garud_pi} tests`, cat: 'hw', st: 'Lock and unlock seen once each on the Pi camera; commands on recorded keypoints only.' },
  { id: 'map', x: 360, y: 58, t: 'Mine map', f: 'garud_map/mine_map.py', purpose: 'Projects detections onto the floor and confirms a mock mine only after repeated sightings; publishes map changes.', in: 'Detections, camera pose', out: 'Confirmed mock mines in metres, map events', tests: `garud_map suite: ${T.garud_map} tests`, cat: 'syn', st: `20 of 20 on drawn video, largest error ${DATA.synthetic.maxErrM} m.` },
  { id: 'mis', x: 520, y: 178, t: 'Mission manager', f: 'garud_auto/mission.py', purpose: 'One state machine: preflight, take-off, survey, plan, find the person, guide, land; recovers from faults and lost people.', in: 'Observations: pose, map, person, gestures', out: 'Stage, route requests, instructions, movement requests', tests: `garud_auto suite: ${T.garud_auto} tests; 71 of 71 scenario checks`, cat: 'sim', st: 'Simulation only; 38-check software-in-the-loop run on the arena.' },
  { id: 'avd', x: 520, y: 298, t: 'Obstacle avoidance', f: 'garud_avoid/avoid.py', purpose: 'A separate study: turns a desired velocity into a safe one from range scans, never moving into unseen space.', in: 'Desired velocity, range scan', out: 'Safe velocity and yaw rate', tests: `garud_avoid suite: ${T.garud_avoid} tests`, cat: 'sim', st: 'Simulation study; no range sensor chosen.' },
  { id: 'pln', x: 690, y: 58, t: 'Route planner', f: 'garud_map/planner.py · grid.py', purpose: 'Builds the safety grid and finds the cheapest route to the finish strip with A*, then straightens it.', in: 'Mock mines, start point, clearance', out: 'Waypoints, length, closest mine', tests: `garud_map suite: ${T.garud_map} tests; website parity 10 of 10`, cat: 'sim', st: 'Same code runs in this site’s mission control and path lab.' },
  { id: 'gui', x: 690, y: 178, t: 'Guidance', f: 'garud_map/guide.py', purpose: 'Compares the person’s position with the route and decides what to tell them; asks for a new route when they stray.', in: 'Person position, route', out: 'GO / WAIT / STOP / BACK, arrow target, replan reason', tests: `garud_map suite: ${T.garud_map} tests`, cat: 'sim', st: 'Simulated person. The front-camera guide has not run on a real camera.' },
  { id: 'grd', x: 690, y: 298, t: 'Safety guard', f: 'garud_fc/guard.py', purpose: 'Off by default. Pre-arm checks, geofence, speed limits, failsafes and a latched kill switch for every movement request.', in: 'Movement requests, vehicle state', out: 'Checked commands, failsafe, kill', tests: `garud_fc suite: ${T.garud_fc} tests; 35 of 35 guard checks`, cat: 'sim', st: 'Against a simulated flight controller. No real flight link exists, by design.' },
  { id: 'out', x: 850, y: 178, t: 'Person instructions', f: 'shown on screen', purpose: 'What the person is told: a word and an arrow toward a safe point on the route.', in: 'Guidance output', out: 'Spoken or shown instruction', tests: 'Covered by the guide and mission tests', cat: 'sim', st: 'Simulated person on this site.' },
  { id: 'veh', x: 850, y: 298, t: 'Simulated vehicle', f: 'garud_fc/sim_link.py', purpose: 'A pretend flight controller in velocity mode with its own link-loss failsafe, used for every simulated flight.', in: 'Checked commands', out: 'Vehicle state', tests: `garud_fc suite: ${T.garud_fc} tests`, cat: 'sim', st: 'Simulation by design.' },
];
const EDGES = [['cam', 'det'], ['cam', 'trk'], ['cam', 'loc'], ['det', 'map'], ['loc', 'map'], ['trk', 'ges'], ['ges', 'mis'], ['map', 'mis'], ['map', 'pln'], ['mis', 'pln'], ['pln', 'gui'], ['mis', 'gui'], ['gui', 'out'], ['mis', 'grd'], ['avd', 'grd'], ['grd', 'veh'], ['veh', 'cam', 'fb']];
const COLX = { 20: 10, 190: 182, 360: 354, 520: 526, 690: 698, 850: 870 };
// who built each module: Yash (garud_map, garud_auto, garud_fc, garud_avoid), Kaival (garud_pi)
const BY = { det: 'Yash', map: 'Yash', loc: 'Yash', mis: 'Yash', pln: 'Yash', gui: 'Yash', grd: 'Yash', avd: 'Yash', veh: 'Yash', cam: 'Kaival', trk: 'Kaival', ges: 'Kaival' };
NODES.forEach(n => { n.x = COLX[n.x]; });
const BW = 150, BH = 76, byId = Object.fromEntries(NODES.map(n => [n.id, n]));
function edgePath(a, b, fb) {
  if (fb) return `M${a.x + BW / 2} ${a.y + BH} V 400 H ${b.x + BW / 2} V ${b.y + BH + 6}`;
  const x1 = a.x + BW, y1 = a.y + BH / 2, x2 = b.x - 6, y2 = b.y + BH / 2;
  if (b.x <= a.x) return `M${a.x + BW / 2} ${a.y + (b.y > a.y ? BH : 0)} V ${b.y + (b.y > a.y ? -6 : BH + 6)}`;
  const mx = (x1 + x2) / 2;
  return `M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}
$('#arch').innerHTML = `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#5b8576"/></marker></defs>`
  + EDGES.map(([a, b, fb]) => `<path class="e${fb ? ' fb' : ''}" data-a="${a}" data-b="${b}" d="${edgePath(byId[a], byId[b], fb)}"/>`).join('')
  + `<text x="440" y="416" fill="#7d948b" font-size="12" font-family="'IBM Plex Sans', 'Segoe UI', system-ui, -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif">the vehicle’s movement changes the next camera view</text>`
  + NODES.map(n => `<g class="n" data-id="${n.id}" tabindex="0" role="button" aria-label="${esc(n.t)}"><rect x="${n.x}" y="${n.y}" width="${BW}" height="${BH}" rx="9"/>
    <circle class="dot" cx="${n.x + BW - 13}" cy="${n.y + BH - 14}" r="5" fill="${n.cat === 'hw' ? '#3ccf9a' : '#87a197'}"/>
    <text x="${n.x + 12}" y="${n.y + 27}">${esc(n.t)}</text><text class="f" x="${n.x + 12}" y="${n.y + 48}">${esc(n.f.split(' ')[0].split('/').pop())}</text>${BY[n.id] ? `<text class="by${BY[n.id] === 'Kaival' ? ' k' : ''}" x="${n.x + BW - 24}" y="${n.y + BH - 10}" text-anchor="end">by ${BY[n.id]}</text>` : ''}</g>`).join('');
$('#archlist').innerHTML = NODES.map(n => `<li><button class="btn sm" data-id="${n.id}" aria-pressed="false">${esc(n.t)} · ${tag(n.cat)}</button></li>`).join('');
function pick(id) {
  const n = byId[id];
  $$('#arch .n').forEach(g => g.classList.toggle('on', g.dataset.id === id));
  $$('#arch .e').forEach(e => e.classList.toggle('on', e.dataset.a === id || e.dataset.b === id));
  $$('#archlist button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  $('#archinfo').innerHTML = `<h3>${esc(n.t)}</h3>${tag(n.cat, DATA.categories[n.cat].label)}<p style="margin-top:10px">${esc(n.purpose)}</p>
    <dl><dt>Built by</dt><dd>${BY[n.id] ? (BY[n.id] === 'Yash' ? '<a class="yash" href="https://github.com/yashpatel2709">Yash</a>' : 'Kaival') : 'Screen output of the guidance module'}</dd><dt>Source</dt><dd><code>${esc(n.f)}</code></dd><dt>Input</dt><dd>${esc(n.in)}</dd><dt>Output</dt><dd>${esc(n.out)}</dd><dt>Tests</dt><dd>${esc(n.tests)}</dd><dt>Validated</dt><dd>${esc(n.st)}</dd></dl>
    <p class="fine">Test counts are per Python package, from the full review gate on ${DATA.tests.date}. Teal dot = measured on hardware.</p>`;
}
$$('#arch .n, #archlist button').forEach(el => {
  el.addEventListener('click', () => pick(el.dataset.id));
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(el.dataset.id); } });
});
pick('mis');

/* ------------------------------------------------------------ evidence */
const EVSEC = { rec: '#ev-rec', hw: '#ev-hw', sim: '#ev-sim', syn: '#ev-syn', plan: '#ev-plan' };
$('#cats').innerHTML = Object.entries(DATA.categories).map(([k, c], i) => `<li><a href="${EVSEC[k]}"><span class="n">${i + 1}</span>${tag(k, c.label)}<span>${esc(c.desc)}</span></a></li>`).join('');

// horizontal bar chart with an axis, units and an optional limit line, drawn at the container's width
function hbar(el, o) {
  const draw = () => {
    const w = el.clientWidth || 480, stacked = w < 520, lw = stacked ? 0 : Math.min(210, w * 0.4), rh = stacked ? 48 : 34, top = 22;
    const n = o.rows.length, h = top + n * rh + 44, x0 = lw + 4, x1 = w - 18, X = v => x0 + (x1 - x0) * v / o.max;
    let s = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.title)}">`;
    for (const t of o.ticks) s += `<line x1="${X(t)}" y1="${top - 4}" x2="${X(t)}" y2="${top + n * rh}" stroke="#25362f"/><text x="${X(t)}" y="${top + n * rh + 16}" fill="#9fb3ab" font-size="12" text-anchor="middle" font-family="'IBM Plex Mono', 'Cascadia Mono', Consolas, ui-monospace, 'SF Mono', Menlo, monospace">${t}</text>`;
    s += `<text x="${(x0 + x1) / 2}" y="${h - 6}" fill="#9fb3ab" font-size="12.5" text-anchor="middle">${esc(o.axis)}</text>`;
    if (o.gate) s += `<line x1="${X(o.gate.v)}" y1="${top - 10}" x2="${X(o.gate.v)}" y2="${top + n * rh}" stroke="#f5b544" stroke-width="2" stroke-dasharray="5 4"/><text x="${X(o.gate.v) + 5}" y="${top - 10}" fill="#f5b544" font-size="12" dominant-baseline="hanging">${esc(o.gate.label)}</text>`;
    o.rows.forEach((r, i) => {
      const y = top + i * rh, by = stacked ? y + 20 : y + 7, bw = Math.max(2, X(r.v) - x0), txt = esc(r.text), inside = X(r.v) > x1 - 70;
      s += stacked ? `<text x="0" y="${y + 13}" fill="#e4eee9" font-size="13">${esc(r.label)}</text>` : `<text x="${lw - 8}" y="${y + 21}" fill="#e4eee9" font-size="13" text-anchor="end">${esc(r.label)}</text>`;
      s += `<rect x="${x0}" y="${by}" width="${bw}" height="20" rx="4" fill="${r.color || '#3ccf9a'}"/>`;
      s += `<text x="${inside ? x0 + bw - 6 : x0 + bw + 6}" y="${by + 14.5}" fill="${inside ? '#00352d' : '#e4eee9'}" font-size="12.5" font-weight="600" text-anchor="${inside ? 'end' : 'start'}" font-family="'IBM Plex Mono', 'Cascadia Mono', Consolas, ui-monospace, 'SF Mono', Menlo, monospace">${txt}</text>`;
    });
    el.innerHTML = `<div class="ct">${esc(o.title)}</div><div class="cs">${esc(o.sub)}</div>` + s + '</svg>';
  };
  new ResizeObserver(draw).observe(el); draw();
}
const pi = DATA.pi;
$('#pi-setup').textContent = `${pi.setup}. ${pi.checks}. ${pi.gate.text}.`;
hbar($('#ch-fps'), { title: 'Person tracking speed on the Pi 5', sub: 'Live runs, YOLO26n pose model exported to NCNN', axis: 'Frames per second (FPS), higher is better', max: 30, ticks: [0, 5, 10, 15, 20, 25, 30],
  rows: pi.runs.map(r => ({ label: `${r.label.replace('Pose model, ', '')}, ${r.minutes} min`, v: r.fps, text: `${r.fps} FPS` })), gate: { v: pi.gate.fps, label: `gate ${pi.gate.fps} FPS` } });
hbar($('#ch-temp'), { title: 'Peak CPU temperature', sub: 'Same runs; the 6 Dec run did not record temperature in our notes', axis: 'Degrees Celsius (°C), lower is better', max: 90, ticks: [0, 20, 40, 60, 80],
  rows: pi.runs.filter(r => r.tempC).map(r => ({ label: `${r.label.replace('Pose model, ', '')}, ${r.minutes} min`, v: r.tempC, text: `${r.tempC.toFixed(1)} °C`, color: '#7aa7ff' })), gate: { v: pi.gate.tempC, label: `stop at ${pi.gate.tempC} °C` } });
$('#pi-table').innerHTML = `<thead><tr><th>Run</th><th>Date</th><th>Setup</th><th>Length</th><th>Average FPS</th><th>Peak temp</th><th>Throttling</th><th>Note</th></tr></thead><tbody>`
  + pi.runs.map(r => `<tr><td><code>${esc(r.id)}</code></td><td>${esc(r.date)}</td><td>${esc(r.label)}</td><td class="num">${r.minutes} min</td><td class="num">${r.fps}${r.fpsLow ? ` (low ${r.fpsLow})` : ''}</td><td class="num">${r.tempC ? r.tempC.toFixed(1) + ' °C' : 'not recorded'}</td><td>${esc(r.throttle || 'not recorded')}</td><td>${esc(r.note || '')}</td></tr>`).join('') + '</tbody>';
$('#pi-caveat').textContent = pi.caveat;
$('#pi-explain').innerHTML = pi.explain.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');

const syn = DATA.synthetic;
$('#syn-intro').innerHTML = `The real mapping code (<code>garud_auto/live_map.py</code>) run on a computer-drawn video, ${esc(syn.date)}: ${esc(syn.clip)}. Scored against the true positions with <code>tools/eval_run.py</code>. The label burnt into each frame says it is not a camera recording.`;
$('#syn-gallery').innerHTML = syn.images.map(i => `<figure><img src="${esc(i.src)}" alt="${esc(i.cap)}" loading="lazy" width="960" height="874"><figcaption>${esc(i.cap)}</figcaption></figure>`).join('');
$('#syn-mets').innerHTML = [['Mock mines found', `${syn.found} of ${syn.truth}`], ['False mock mines', syn.falseMines], ['Mean position error', `${syn.meanErrM} m`], ['Largest error', `${syn.maxErrM} m`],
  ['Frames processed', syn.frames], ['Floor tracking', syn.tracked], ['False detections', syn.falseDet], ['Report', `<a href="${esc(syn.report)}">eval.txt</a>`]]
  .map(([k, v]) => `<div><dt>${k}</dt><dd>${typeof v === 'string' && v.startsWith('<a') ? v : esc(v)}</dd></div>`).join('');
$('#syn-earlier').innerHTML = syn.earlier.map(t => `<li>${esc(t)}</li>`).join('');

hbar($('#ch-tests'), { title: `Automated tests passing, by package`, sub: `${DATA.tests.source}, ${DATA.tests.date}`, axis: 'Number of tests passing', max: 120, ticks: [0, 20, 40, 60, 80, 100, 120],
  rows: DATA.tests.modules.map(m => ({ label: m.name, v: m.n, text: String(m.n) })) });
hbar($('#ch-sims'), { title: 'Simulation checks passing', sub: `Scenario simulators, all in simulation, ${DATA.tests.date}`, axis: 'Checks passed', max: 75, ticks: [0, 25, 50, 75],
  rows: DATA.tests.sims.map(s => ({ label: s.name, v: s.pass, text: `${s.pass} of ${s.of}`, color: '#8fb3a4' })) });

$('#matrix').innerHTML = `<thead><tr><th>Capability</th><th>Status</th><th>Evidence</th></tr></thead><tbody>`
  + DATA.matrix.map(r => `<tr><td data-l="Capability"><b>${esc(r.part)}</b></td><td data-l="Status">${tag(r.cat, DATA.categories[r.cat].label)}</td><td data-l="Evidence">${esc(r.note)}</td></tr>`).join('') + '</tbody>';
$('#sim-items').innerHTML = DATA.simItems.map(i => `<div class="item"><h4>${esc(i.t)}</h4><p class="res">${esc(i.r)}</p><p>${esc(i.n)}</p><p class="fine">${esc(i.d)}</p></div>`).join('');
$('#plan-items').innerHTML = DATA.matrix.filter(r => r.cat === 'plan').map(r => `<div class="item"><h4>${esc(r.part)}</h4><p>${esc(r.note)}</p></div>`).join('');
$('#lims').innerHTML = DATA.limitations.map(t => `<li>${esc(t)}</li>`).join('');

// evidence slots: empty and labelled until the file exists, then shown
$$('.slot[data-slot]').forEach(el => {
  const s = DATA.slots.find(x => x.id === el.dataset.slot);
  if (!s) { el.remove(); return; }
  el.innerHTML = `<h4>${esc(s.title)} ${tag(s.cat)} <span class="tag future">Not collected yet</span></h4><p>${esc(s.note)}</p><p class="fine">Expected file: <code>${esc(s.file)}</code></p>`;
  const video = /\.(mp4|webm)$/i.test(s.file), m = document.createElement(video ? 'video' : 'img');
  const show = () => { el.classList.add('has'); el.innerHTML = `<h4>${esc(s.title)} ${tag(s.cat)}</h4>`; el.appendChild(m); };
  if (video) { m.controls = true; m.preload = 'metadata'; m.muted = true; m.addEventListener('loadedmetadata', show, { once: true }); }
  else { m.alt = s.title; m.addEventListener('load', show, { once: true }); }
  m.src = s.file;
});

/* ------------------------------------------------------------ journey and team */
$('#timeline').innerHTML = DATA.journey.map(j => `<li${j.id ? ` id="${j.id}"` : ''}><span class="d">${esc(j.date)}</span><span class="m"></span><div><h3>${esc(j.title)}</h3><p>${esc(j.text)}</p></div></li>`).join('');
$('#teamgrid').innerHTML = DATA.team.map(t => `<div class="panel${t.main ? ' main' : ''}"><h3>${esc(t.name)}</h3>${t.full ? `<p class="small">${esc(t.full)}</p>` : ''}<p>${esc(t.role)}</p>
  <ul class="built">${t.built.map(b => `<li>${esc(b)}</li>`).join('')}</ul><code>${esc(t.owns)}</code>
  ${t.github ? `<a class="yash gh" href="${esc(t.github)}" rel="author">GitHub: ${esc(t.github.replace('https://', ''))}</a>` : ''}</div>`).join('');

/* ------------------------------------------------------------ phone menu */
const nav = $('#nav'), menu = $('#menu');
const setMenu = open => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); menu.textContent = open ? 'Close' : 'Menu'; };
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
$$('.links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); } });

/* ------------------------------------------------------------ nav active state */
const links = $$('.links a'), secs = links.map(a => $(a.getAttribute('href')));
const nio = new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) links.forEach(a => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + e.target.id)));
}, { rootMargin: '-40% 0px -55% 0px' });
secs.forEach(s => s && nio.observe(s));

/* ------------------------------------------------------------ presentation mode */
const SLIDES = [
  { sel: '#overview', t: 'Problem and motivation' },
  { sel: '#journey', t: 'Original prototype and journey' },
  { sel: '#how', t: 'How GARUD works' },
  { sel: '#mission', t: 'Synthetic mission simulation', enter: () => { if (!M.tour) M.tourStart(); }, leave: () => M.tourEnd() },
  { sel: '#lab', t: 'Interactive algorithm demonstration' },
  { sel: '#gestures', t: 'Gesture interface' },
  { sel: '#hardware', t: 'Hardware: confirmed and proposed' },
  { sel: '#architecture', t: 'System architecture' },
  { sel: '#ev-hw', t: 'Live bench measurements on the Pi 5' },
  { sel: '#ev-status', t: 'Software validation and limitations' },
];
let cur = -1, autoT = null, presenting = false;
function show(i) {
  if (cur >= 0) SLIDES[cur].leave?.();
  cur = (i + SLIDES.length) % SLIDES.length;
  $$('.pv').forEach(e => e.classList.remove('pv')); $$('.part').forEach(e => e.classList.remove('part'));
  const el = $(SLIDES[cur].sel);
  if (el.tagName === 'SECTION') el.classList.add('pv');
  else { const s = el.closest('section'); s.classList.add('pv', 'part'); el.classList.add('pv'); }
  $('#p-n').textContent = `${cur + 1} / ${SLIDES.length}`; $('#p-t').textContent = SLIDES[cur].t;
  $('#p-credit').hidden = !(cur === 0 || cur === SLIDES.length - 1);
  window.scrollTo(0, 0);
  SLIDES[cur].enter?.();
  dispatchEvent(new Event('resize'));
}
function auto(on) {
  clearInterval(autoT); autoT = null;
  $('#p-auto').setAttribute('aria-pressed', String(on)); $('#p-auto').textContent = on ? 'Pause auto-advance' : 'Auto-advance';
  if (on) autoT = setInterval(() => { if (SLIDES[cur].sel === '#mission' && M.tour) return; show(cur + 1); }, 30000);
}
function startPresent() {
  presenting = true; document.body.classList.add('present'); $('#pbar').hidden = false;
  document.documentElement.requestFullscreen?.().catch(() => {});
  show(0);
}
function stopPresent() {
  if (!presenting) return;
  presenting = false; auto(false);
  if (cur >= 0) SLIDES[cur].leave?.(); cur = -1;
  document.body.classList.remove('present'); $('#pbar').hidden = true;
  $$('.pv').forEach(e => e.classList.remove('pv')); $$('.part').forEach(e => e.classList.remove('part'));
  if (document.fullscreenElement === document.documentElement) document.exitFullscreen?.().catch(() => {});
  dispatchEvent(new Event('resize'));
}
$('#present').addEventListener('click', startPresent);
$('#p-next').addEventListener('click', () => show(cur + 1));
$('#p-prev').addEventListener('click', () => show(cur - 1));
$('#p-replay').addEventListener('click', () => { M.tourEnd(); show(0); });
$('#p-exit').addEventListener('click', stopPresent);
$('#p-auto').addEventListener('click', () => auto(!autoT));
document.addEventListener('fullscreenchange', () => { if (presenting && !document.fullscreenElement) stopPresent(); });
document.addEventListener('keydown', e => {
  if (!presenting || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); show(cur + 1); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(cur - 1); }
  else if (e.key === 'Escape') stopPresent();
});
window.GarudPresent = { start: startPresent, stop: stopPresent, show, get cur() { return cur; }, SLIDES };
}
