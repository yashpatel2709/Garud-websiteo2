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

  // ---------- drawing (viewBox 0 0 720 600); each part has an assembled and an exploded offset
  const cx = 360, iso = (w, h, x = cx, y = 0) => `${x - w / 2},${y} ${x},${y - h / 2} ${x + w / 2},${y} ${x},${y + h / 2}`;
  const tips = [[-150, -8], [150, 8], [-60, 48], [60, -48]];   // arm tips (iso)
  const shape = {
    props: () => tips.map(([dx, dy]) => `<ellipse cx="${cx + dx}" cy="${dy}" rx="64" ry="18"/><line x1="${cx + dx - 52}" y1="${dy - 4}" x2="${cx + dx + 52}" y2="${dy + 4}"/>`).join(''),
    motors: () => tips.map(([dx, dy]) => `<path d="M${cx + dx - 13} ${dy} v-16 a13 5 0 0 1 26 0 v16 a13 5 0 0 1 -26 0 z"/><ellipse cx="${cx + dx}" cy="${dy - 16}" rx="13" ry="5"/>`).join(''),
    frame: () => `<polygon points="${cx - 160},-8 ${cx - 150},-16 ${cx + 160},8 ${cx + 150},16"/><polygon points="${cx - 66},52 ${cx - 56},44 ${cx + 66},-52 ${cx + 56},-44"/><polygon points="${iso(110, 60)}"/>`,
    kill: () => `<rect x="${cx + 70}" y="-20" width="26" height="18" rx="4"/><circle cx="${cx + 83}" cy="-25" r="7"/>`,
    fc: () => `<polygon points="${iso(70, 40)}"/><polygon points="${iso(26, 14, cx, -2)}"/>`,
    link: () => `<path d="M${cx + 40} 0 C ${cx + 120} 0, ${cx + 120} 60, ${cx + 50} 60" fill="none"/>`,
    pi: () => `<polygon points="${iso(130, 70)}"/><polygon points="${iso(34, 18, cx - 10, -2)}"/><polygon points="${iso(22, 12, cx + 30, 8)}"/>`,
    cam: () => `<polygon points="${iso(44, 26, cx + 90)}"/><ellipse cx="${cx + 90}" cy="10" rx="9" ry="6"/>`,
    batt: () => `<polygon points="${iso(170, 70)}"/><path d="M${cx - 85} 0 v22 L${cx} 57 L${cx + 85} 22 v-22"/>`,
    range: () => `<rect x="${cx - 120}" y="-10" width="34" height="20" rx="4"/><circle cx="${cx - 103}" cy="0" r="5"/>`,
    obst: () => `<rect x="${cx + 120}" y="-12" width="40" height="22" rx="5"/><circle cx="${cx + 132}" cy="-1" r="5"/><circle cx="${cx + 148}" cy="-1" r="5"/>`,
    compass: () => `<line x1="${cx - 40}" y1="0" x2="${cx - 40}" y2="-34"/><circle cx="${cx - 40}" cy="-40" r="9"/>`,
  };
  // [assembled y, exploded y]
  const POS = { props: [205, 70], motors: [214, 135], frame: [230, 200], kill: [226, 168], fc: [222, 262], link: [240, 262], pi: [244, 330], cam: [262, 400], batt: [270, 470], range: [296, 560], obst: [256, 520], compass: [212, 30] };
  const LABEL_SIDE = { props: 'l', motors: 'r', frame: 'l', kill: 'r', fc: 'l', link: 'r', pi: 'r', cam: 'r', batt: 'l', range: 'l', obst: 'r', compass: 'r' };
  svg.innerHTML = `<title>Exploded concept drawing of the proposed GARUD drone. Not to scale.</title>` + PARTS.map(p => {
    const s = ST[p.st];
    return `<g class="hwp" data-id="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}: ${esc(s.label)}" style="--y0:${POS[p.id][0]}px;--y1:${POS[p.id][1]}px">
      <g class="shape" stroke="${s.col}" stroke-dasharray="${s.dash}" fill="${s.col}1f" stroke-width="2" stroke-linejoin="round">${shape[p.id]()}</g>
      <g class="lbl ${LABEL_SIDE[p.id]}"><line x1="${LABEL_SIDE[p.id] === 'l' ? 40 : 680}" y1="0" x2="${LABEL_SIDE[p.id] === 'l' ? 150 : 570}" y2="0" stroke="${s.col}" stroke-opacity=".5"/>
      <text x="${LABEL_SIDE[p.id] === 'l' ? 40 : 680}" y="-6" text-anchor="${LABEL_SIDE[p.id] === 'l' ? 'start' : 'end'}">${esc(p.name)}</text></g></g>`;
  }).join('');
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
