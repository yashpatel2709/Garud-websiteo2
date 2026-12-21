/* GARUD hardware explorer: an exploded concept drawing of the proposed vehicle.
 * ONLY components the project documents. Each one is one of:
 *   confirmed  = used in the bench runs (Raspberry Pi 5, Pi Camera Module 3 Wide)
 *   proposed   = in the team's build plan, not confirmed as built here
 *   pending    = decided but not integrated (and, for the flight link, deliberately absent)
 *   sim        = exists only as a pretend sensor in the simulators
 * No weight, dimension, flight time or performance figure is given unless it was measured.
 * The drawing is a concept, not to scale.
 */
(function () {
  const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = $('#hw-svg'); if (!svg) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ST = {
    confirmed: { label: 'Confirmed hardware', col: '#3ccf9a', dash: '' },
    proposed: { label: 'Proposed component', col: '#f5b544', dash: '6 4' },
    pending: { label: 'Pending integration', col: '#b69cf2', dash: '2 4' },
    sim: { label: 'Simulation only', col: '#9fbcb0', dash: '4 4' },
  };
  const PARTS = [
    { id: 'props', name: 'Propellers', st: 'proposed', doc: 'The team’s build plan names a 7-inch class build: 7-inch propellers, 2807-size motors and a 5200 mAh battery.', src: 'Project notes (build plan); competition rules for the weight limit', not: 'The rules limit the proof-of-concept drone to 500 g excluding compute; the project notes record that this planned build is likely over that limit. No weight is claimed here.' },
    { id: 'motors', name: 'Motors ×4 (2807 size)', st: 'proposed', doc: 'Four motors of the 2807 size class, from the same build plan.', src: 'Project notes (build plan)', not: 'No thrust, current or flight-time figures exist for this build; none are claimed.' },
    { id: 'frame', name: 'Frame (7-inch class)', st: 'proposed', doc: 'A quadcopter frame for 7-inch propellers. A prototype airframe was built for flight testing.', src: 'Project notes; project journey', not: 'Its exact parts and mass were not recorded in the material this site is built from.' },
    { id: 'kill', name: 'Kill switch', st: 'proposed', doc: 'Required by the competition rules. In software, the arming guard’s kill path cuts the motors at once and stays latched until a reset on the ground; tested against a simulated flight controller.', src: 'Competition rules; garud_fc/guard.py, sim_fc.py (35 of 35 checks)', not: 'The physical switch and its wiring are not documented here.' },
    { id: 'fc', name: 'Flight controller (ArduPilot firmware)', st: 'pending', doc: 'ArduPilot was chosen as the firmware (team decision, 16 Dec 2026). Every movement request in the software goes through the arming guard, which is off by default.', src: 'Team decision log; garud_fc/', not: 'The board model is not recorded here. GARUD has never commanded a real flight controller.' },
    { id: 'link', name: 'Pi ↔ flight controller link', st: 'pending', doc: 'Deliberately absent: the project code has no MAVLink, serial or network link to a flight controller, and a test fails if one is added. A link to a simulator on the same computer only was written on a separate review branch.', src: 'garud_fc/tests (forbidden-import test); team decision log', not: 'No hardware movement is possible from this code.' },
    { id: 'pi', name: 'Raspberry Pi 5', st: 'confirmed', doc: 'The on-board computer for person tracking. Bench runs: 11.7 FPS for 10 minutes at 71.0 °C with no throttling (640 px input, 8 Dec 2026); 27.3 FPS at 320 px for 2 minutes. Python 3.13.5, Ultralytics 8.4.228, NCNN.', src: 'Pi run logs 2026-12-08_113928_picam and _121555_picam (Kaival)', not: 'These are bench runs, not in flight, and not scored for accuracy.' },
    { id: 'cam', name: 'Pi Camera Module 3 Wide', st: 'confirmed', doc: 'Used for every Pi run, at 640 × 360. The software uses a 102° horizontal field of view for this lens (front_map.py --hfov 102); the simulations use 102° × 67°.', src: 'Pi run logs; garud_auto/front_map.py', not: 'The lens has not been calibrated on the real camera yet (calibration code exists).' },
    { id: 'batt', name: 'Battery (5200 mAh, planned)', st: 'proposed', doc: 'A 5200 mAh pack in the build plan. The guard’s rules: arming needs 30 %, below 20 % in flight it lands (garud_fc/fc.yaml).', src: 'Project notes (build plan); garud_fc/fc.yaml', not: 'The simulations drain a pretend battery at an assumed 0.15 % per second; that is not a measured figure.' },
    { id: 'range', name: 'Height rangefinder', st: 'sim', doc: 'A pretend height sensor in the software-in-the-loop run: the map’s scale comes from height ÷ image zoom.', src: 'garud_auto/sil_auto.py', not: 'No sensor has been chosen.' },
    { id: 'obst', name: 'Obstacle range sensor', st: 'sim', doc: 'A pretend range scan feeds the obstacle-avoidance study, which never moves into unseen space and stops on a stale or blocked scan.', src: 'garud_avoid/ (45 tests), garud_fc/sim_mission.py', not: 'No sensor has been chosen.' },
    { id: 'compass', name: 'Compass / heading', st: 'sim', doc: 'A pretend compass in the software-in-the-loop run; the heading is corrected from the straight edge of the start strip, because one degree of error moves a far mine about 0.7 m.', src: 'garud_auto/sil_auto.py, live_map.py', not: 'No real compass reading has been used.' },
  ];

  // ---------- drawing: an isometric quadcopter (viewBox 0 0 720 780), built from boxes, cylinders and
  // blades in drone coordinates (x = nose, y = left, z = up; arbitrary units, not to scale).
  // Each part is drawn where it sits on the assembled drone; exploding moves it up or down by DY.
  const OX = 360, OY = 420, C30 = 0.866;
  const iso = (x, y, z) => [OX + (x - y) * C30, OY + (x + y) * 0.5 - z];
  const pts = a => a.map(p => iso(...p).map(v => v.toFixed(1)).join(',')).join(' ');
  const shade = (hex, f) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('');
  const EDGE = 'stroke="#050b09" stroke-width=".7" stroke-linejoin="round"';
  const poly = (a, fill, extra = '') => `<polygon points="${pts(a)}" fill="${fill}" ${EDGE} ${extra}/>`;
  // box from (x0, y0, z0) to (x1, y1, z1): the top, the nose-side (+x) and left-side (+y) faces show
  function box(x0, y0, z0, x1, y1, z1, col) {
    return { d: x1 + y1 + z0 * 0.01, s: poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], shade(col, 0.78))
      + poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], shade(col, 0.6))
      + poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col) };
  }
  const band = (x0, y0, z0, x1, y1, z1, col) => ({ d: x1 + y1 + z0 * 0.01 + 0.5, s: poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], shade(col, 0.78))
    + poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], shade(col, 0.6)) });   // a wrap: side faces only
  const ring = (c, axis, r, n = 28) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, u = r * Math.cos(a), v = r * Math.sin(a);
    return axis === 'z' ? [c[0] + u, c[1] + v, c[2]] : axis === 'x' ? [c[0], c[1] + u, c[2] + v] : [c[0] + u, c[1], c[2] + v]; });
  function hull(P) {   // convex hull of screen points (monotone chain)
    P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of P) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of P.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  const spoly = (a, fill, extra = '') => `<polygon points="${a.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="${fill}" ${EDGE} ${extra}/>`;
  // cylinder: base centre c, axis 'x' | 'y' | 'z', radius r, length h; the end cap facing the viewer is drawn
  function cyl(c, axis, r, h, col, cap) {
    const e = axis === 'z' ? [c[0], c[1], c[2] + h] : axis === 'x' ? [c[0] + h, c[1], c[2]] : [c[0], c[1] + h, c[2]];
    const A = ring(c, axis, r), B = ring(e, axis, r);
    return { d: e[0] + e[1] + r, s: spoly(hull(A.concat(B).map(p => iso(...p))), shade(col, 0.7)) + poly(B, cap || col) };
  }
  const disc = (c, r, fill, extra = '') => `<polygon points="${pts(ring(c, 'z', r, 36))}" fill="${fill}" ${extra}/>`;
  // a two-blade propeller lying flat at height z, turned by angle a
  function prop(c, R, a, col) {
    const half = s => { const out = [];
      for (let k = 0; k <= 12; k++) { const t = 0.1 + 0.9 * k / 12, w = 2 + 9 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7); out.push([t * R, w / 2]); }
      for (let k = 12; k >= 0; k--) { const t = 0.1 + 0.9 * k / 12, w = 2 + 9 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7); out.push([t * R, -w / 2 - 1.5]); }
      return out.map(([u, v]) => { const b = a + s; return [c[0] + u * Math.cos(b) - v * Math.sin(b), c[1] + u * Math.sin(b) + v * Math.cos(b), c[2]]; }); };
    return { d: c[0] + c[1] + 400, s: disc(c, R, 'rgba(230,245,200,.06)', 'stroke="rgba(230,245,200,.18)" stroke-width=".8" stroke-dasharray="3 4" pointer-events="none"')
      + poly(half(0), col) + poly(half(Math.PI), col) + cyl([c[0], c[1], c[2] - 2], 'z', 5, 5, '#9aa3ab').s };
  }
  const A = 150, TIPS = [[-A, 0], [0, -A], [0, A], [A, 0]];   // back, right, left, nose (drawn back to front)
  const CARBON = '#262d31', PCB = '#2e7d4f', METAL = '#c9d1d6', DARK = '#1b2024';
  const BUILD = {
    frame: () => [box(-150, -8, 0, -20, 8, 6, CARBON), box(-8, -150, 0, 8, -20, 6, CARBON), box(-46, -46, -3, 46, 46, 0, shade(CARBON, 0.9)),
      ...[[-40, -40], [40, -40], [-40, 40], [40, 40]].map(([x, y]) => cyl([x, y, 0], 'z', 2.5, 7, METAL)),
      box(20, -8, 0, 150, 8, 6, CARBON), box(-8, 20, 0, 8, 150, 6, CARBON), box(-46, -46, 7, 46, 46, 10, CARBON),
      ...TIPS.map(([x, y]) => cyl([x, y, 6], 'z', 17, 3, shade(CARBON, 1.15)))],
    motors: () => TIPS.flatMap(([x, y]) => { const m = cyl([x, y, 9], 'z', 15, 18, '#3b4248', '#59626a'); m.s += cyl([x, y, 27], 'z', 3, 4, METAL).s;
      m.s += `<polygon points="${pts(ring([x, y, 27], 'z', 9, 20))}" fill="none" stroke="#8b949b" stroke-width="1"/>`; return [m]; }),
    props: () => TIPS.map(([x, y], i) => prop([x, y, 33], 72, [0.5, 2.1, 1.2, 2.7][i], '#1e2428')),
    fc: () => [...[[-15, -15], [15, -15], [-15, 15], [15, 15]].map(([x, y]) => cyl([x, y, 10], 'z', 2.2, 6, METAL)),
      box(-19, -19, 16, 19, 19, 18, '#17171d'), box(-7, -7, 18, 7, 7, 20, '#0c0c10'),
      ...[[-15, -15], [15, -15], [-15, 15], [15, 15]].map(([x, y]) => cyl([x, y, 18], 'z', 1.6, 0.8, '#c9a227')), box(12, -4, 18, 17, 4, 21, '#c9d1d6')],
    pi: () => [...[[-40, -24], [32, -24], [-40, 24], [32, 24]].map(([x, y]) => cyl([x, y, 21], 'z', 2.2, 9, METAL)),
      box(-46, -29, 30, 38, 29, 33, PCB), box(-14, -12, 33, 4, 6, 35, '#b9c2c8'), box(-42, -27, 33, -6, -22, 38, '#111'),
      box(18, -26, 33, 38, -4, 44, '#d5dbe0'), box(18, 2, 33, 38, 14, 43, '#d5dbe0'), box(18, 16, 33, 38, 27, 43, '#d5dbe0'),
      cyl([-22, 14, 33], 'z', 9, 4, '#2a2f33', '#3a4147')],
    cam: () => [box(48, -12, -22, 51, 12, 2, PCB), cyl([51, 0, -10], 'x', 6, 6, '#121214', '#0b0b0d'), cyl([57, 0, -10], 'x', 3.4, 1.5, '#1f3f66', '#3a6ea5'),
      { d: 999, s: `<path d="M${iso(49, -10, 2).join(' ')} Q ${iso(44, -6, 6).join(' ')} ${iso(40, -4, 9).join(' ')}" fill="none" stroke="#d9a400" stroke-width="3" stroke-linecap="round"/>` }],
    batt: () => [box(-58, -26, -40, 58, 26, -5, '#2c343a'), band(-58, -26, -32, 58.3, 26.3, -24, '#2c7a64'), box(-6, -27, -40.5, 6, 27, -4.5, '#e6f5c8'),
      { d: 999, s: `<path d="M${iso(58, -6, -12).join(' ')} C ${iso(80, -8, -12).join(' ')} ${iso(86, -2, 2).join(' ')} ${iso(70, 4, 6).join(' ')}" fill="none" stroke="#c62828" stroke-width="3"/>`
        + `<path d="M${iso(58, 6, -12).join(' ')} C ${iso(78, 8, -14).join(' ')} ${iso(84, 10, 0).join(' ')} ${iso(70, 12, 6).join(' ')}" fill="none" stroke="#111" stroke-width="3"/>` }],
    range: () => [box(26, 28, -16, 46, 44, -5, DARK), cyl([46, 36, -11], 'x', 3.5, 1.5, '#1f3f66', '#3a6ea5')],
    obst: () => [box(36, -16, 10, 46, 16, 22, DARK), cyl([46, -8, 16], 'x', 4.5, 2, '#8b949b', '#0c0c10'), cyl([46, 8, 16], 'x', 4.5, 2, '#8b949b', '#0c0c10')],
    kill: () => [box(-44, 18, 10, -28, 34, 18, '#f2c12e'), cyl([-36, 26, 18], 'z', 6, 6, '#b71c1c', '#e53935')],
    compass: () => [cyl([-32, -32, 10], 'z', 2, 46, '#2b3236'), cyl([-32, -32, 56], 'z', 17, 6, '#2d3338', '#3a4248'),
      { d: 999, s: `<polygon points="${pts([[-20, -32, 62], [-36, -38, 62], [-33, -32, 62], [-36, -26, 62]])}" fill="#e6f5c8"/>` }],
    link: () => [{ d: 0, s: `<path d="M${iso(19, 10, 17).join(' ')} C ${iso(60, 40, 18).join(' ')} ${iso(60, 40, 34).join(' ')} ${iso(30, 20, 32).join(' ')}" fill="none" stroke="#b69cf2" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/>`
      + `<g stroke="#ff6f59" stroke-width="2.5" stroke-linecap="round"><line x1="${iso(58, 38, 26)[0] - 6}" y1="${iso(58, 38, 26)[1] - 6}" x2="${iso(58, 38, 26)[0] + 6}" y2="${iso(58, 38, 26)[1] + 6}"/><line x1="${iso(58, 38, 26)[0] + 6}" y1="${iso(58, 38, 26)[1] - 6}" x2="${iso(58, 38, 26)[0] - 6}" y2="${iso(58, 38, 26)[1] + 6}"/></g>` }],
  };
  // exploded offset (px, up is negative), the point the label points at, and the label side
  const LAY = { props: [-255, [A, 0, 33], 'r'], compass: [-255, [-32, -32, 62], 'l'], motors: [-170, [0, A, 27], 'l'], kill: [-150, [-36, 26, 24], 'l'],
    pi: [-95, [38, -10, 44], 'r'], link: [-50, [58, 38, 26], 'r'], fc: [-40, [-19, 0, 18], 'l'], frame: [0, [-150, 0, 6], 'l'], obst: [20, [46, 0, 22], 'r'],
    cam: [95, [57, 0, -10], 'r'], batt: [160, [-58, 0, -5], 'l'], range: [235, [46, 36, -11], 'r'] };
  const ORDER = ['batt', 'range', 'cam', 'frame', 'obst', 'fc', 'link', 'pi', 'kill', 'compass', 'motors', 'props'];
  // labels: placed beside the exploded drawing, nudged apart so none overlap
  const lab = {};
  for (const side of ['l', 'r']) {
    let last = -1e9;
    Object.keys(LAY).filter(k => LAY[k][2] === side).map(k => ({ k, y: iso(...LAY[k][1])[1] + LAY[k][0] })).sort((a, b) => a.y - b.y)
      .forEach(o => { o.y = Math.max(o.y, last + 30); last = o.y; lab[o.k] = o.y; });
  }
  svg.setAttribute('viewBox', '0 0 720 780');
  svg.innerHTML = `<title>Exploded concept drawing of the proposed GARUD drone. Not to scale.</title>`
    + `<ellipse cx="${OX}" cy="${OY + 150}" rx="230" ry="60" fill="url(#hwshadow)"/><defs><radialGradient id="hwshadow"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>`
    + '<g id="hw-all">' + ORDER.map(id => {
      const p = PARTS.find(x => x.id === id), s = ST[p.st], [dy, anchor, side] = LAY[id], [ax, ay] = iso(...anchor);
      const body = BUILD[id]().sort((a, b) => a.d - b.d).map(o => o.s).join('');
      const tx = side === 'l' ? 24 : 696, ly = lab[id] - dy, lx2 = side === 'l' ? 190 : 530;
      return `<g class="hwp" data-id="${id}" tabindex="0" role="button" aria-label="${esc(p.name)}: ${esc(s.label)}" style="--y0:0px;--y1:${dy}px;--c:${s.col}">
        <g class="shape">${body}</g>
        <g class="lbl"><polyline points="${tx},${ly + 6} ${lx2},${ly + 6} ${ax.toFixed(1)},${ay.toFixed(1)}" fill="none" stroke="${s.col}" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="${s.dash}"/>
        <circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="3" fill="${s.col}"/>
        <text x="${tx}" y="${ly}" text-anchor="${side === 'l' ? 'start' : 'end'}">${esc(p.name)}</text></g></g>`;
    }).join('') + '</g>';
  $('#hw-legend').innerHTML = Object.entries(ST).map(([k, s]) => `<li><button type="button" data-st="${k}" aria-pressed="false"><i style="border-color:${s.col};border-style:${s.dash ? 'dashed' : 'solid'}"></i>${esc(s.label)} <b>${PARTS.filter(p => p.st === k).length}</b></button></li>`).join('');
  $('#hw-list').innerHTML = PARTS.map(p => `<li><button type="button" data-id="${p.id}" aria-pressed="false"><i style="background:${ST[p.st].col}"></i>${esc(p.name)}</button></li>`).join('');

  let exploded = true, filter = null;
  function setExploded(v) { exploded = v; svg.classList.toggle('assembled', !v); $('#hw-explode').textContent = v ? 'Assemble' : 'Explode'; $('#hw-explode').setAttribute('aria-pressed', String(v)); }
  function pick(id) {
    const p = PARTS.find(x => x.id === id), s = ST[p.st];
    document.querySelectorAll('.hwp').forEach(g => g.classList.toggle('on', g.dataset.id === id));
    document.querySelectorAll('#hw-list button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    $('#hw-info').innerHTML = `<h3>${esc(p.name)}</h3><span class="tag" style="background:${s.col}26;color:${s.col}">${esc(s.label)}</span>
      <dl><dt>What is documented</dt><dd>${esc(p.doc)}</dd><dt>Source</dt><dd>${esc(p.src)}</dd><dt>Not claimed</dt><dd>${esc(p.not)}</dd></dl>`;
  }
  function setFilter(k) {
    filter = filter === k ? null : k;
    document.querySelectorAll('#hw-legend button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.st === filter)));
    document.querySelectorAll('.hwp').forEach(g => g.classList.toggle('dim', !!filter && PARTS.find(p => p.id === g.dataset.id).st !== filter));
  }
  document.querySelectorAll('.hwp, #hw-list button').forEach(el => {
    el.addEventListener('click', () => pick(el.dataset.id));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(el.dataset.id); } });
  });
  document.querySelectorAll('#hw-legend button').forEach(b => b.addEventListener('click', () => setFilter(b.dataset.st)));
  $('#hw-explode').addEventListener('click', () => setExploded(!exploded));
  if (reduce) svg.classList.add('still');
  setExploded(true); pick('pi');
  window.GarudHardware = { PARTS, ST, pick, setExploded, setFilter };
})();
