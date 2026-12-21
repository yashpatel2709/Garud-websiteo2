/* GARUD path lab: the verified planner (js/planner.js) on its own, with reproducible example fields,
 * the raw grid route next to the simplified one, and A* compared with an unguided search (Dijkstra).
 * Synthetic environment: virtual mock mines only.
 */
{
const P = window.GarudPlan, D = window.GarudDraw, $ = s => document.querySelector(s);
const { L, W, MARGIN, PAL, COLN } = D;
const lc = $('#labc'), lx = lc.getContext('2d');
const view = { pxm: 25, camX: -MARGIN, w: 0, h: 0, dpr: 1 };
const lab = { mines: [], start: [0.5, 5], dirty: true, last: null };

// fixed example fields (metres), so every visitor sees the same result
const EXAMPLES = {
  open: [[8, 3], [12, 7.5], [17, 2.5], [22, 6], [27, 8.2], [31, 3.5], [35, 6.5], [25, 1.2]],
  gap: [[20, 0.4], [20, 2.2], [20, 4.0], [20, 8.0], [20, 9.7], [12, 6], [28, 4.5], [30, 7.8], [9, 2.4]],
  wall: [[20, 0.4], [20, 2.0], [20, 3.6], [20, 5.2], [20, 6.8], [20, 8.4], [20, 10]],
  empty: [],
};

function randomField() {
  const r = D.rng((+$('#lab-seed').value || 1) * 104729 + 7), n = +$('#lab-n').value, ms = [];
  for (let k = 0; ms.length < n && k < 6000; k++) {
    const x = 2 + r() * 36, y = 0.3 + r() * 9.4;
    if (ms.every(m => Math.hypot(m[0] - x, m[1] - y) > 1.3)) ms.push([x, y]);
  }
  return ms;
}
function load() {
  const ex = $('#lab-ex').value;
  $('#lab-rand').hidden = ex !== 'random';
  lab.mines = ex === 'random' ? randomField() : EXAMPLES[ex].map(m => m.slice());
  lab.start = [0.5, 5]; lab.dirty = true;
}

function size() {
  const w = lc.parentElement.clientWidth;
  if (!w) return;
  view.pxm = w / (L + 2 * MARGIN); view.w = w; view.h = Math.round((W + 2 * MARGIN) * view.pxm); view.dpr = Math.min(2, window.devicePixelRatio || 1);
  lc.width = Math.round(w * view.dpr); lc.height = Math.round(view.h * view.dpr); lc.style.height = view.h + 'px'; lab.dirty = true;
}

const fmt = (v, d = 2, u = ' m') => (isFinite(v) ? v.toFixed(d) + u : '—');
function mets(el, rows) { el.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); }

function run() {
  if (!lab.dirty || !view.w) return; lab.dirty = false;
  const clear = +$('#lab-c').value, alg = document.querySelector('input[name=lab-alg]:checked').value;
  $('#lab-n-o').textContent = $('#lab-n').value; $('#lab-c-o').textContent = clear.toFixed(1) + ' m';
  const g = new P.Grid({ clearance: clear }); g.setMines(lab.mines);
  const a = P.plan(g, lab.start), dj = P.plan(g, lab.start, { heuristic: false }), res = alg === 'astar' ? a : dj;
  const c = lx, pxm = view.pxm;
  D.withView(view, () => {
    c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    D.drawFloor(c, pxm, { scale: true });
    const cs = g.cell * pxm + 0.5;
    if ($('#lab-s').checked && res.closed) { c.fillStyle = PAL.search; for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.ny; j++) if (res.closed[i * g.ny + j]) c.fillRect(D.sx(i * g.cell), D.sy((j + 1) * g.cell), cs, cs); }
    if ($('#lab-b').checked) { c.fillStyle = 'rgba(239,91,91,0.32)'; for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.ny; j++) if (g.blocked[i * g.ny + j]) c.fillRect(D.sx(i * g.cell), D.sy((j + 1) * g.cell), cs, cs); }
    D.drawCircles(c, lab.mines, clear, pxm);
    lab.mines.forEach((m, k) => D.drawMine(c, { x: m[0], y: m[1], c: COLN[k % 4] }, pxm, 1));
    if (res.ok) {
      if ($('#lab-r').checked) { c.strokeStyle = '#c7d6ec'; c.lineWidth = 1.6; c.setLineDash([3, 3]); D.polyline(c, res.raw); c.setLineDash([]); }
      if ($('#lab-p').checked) D.drawPath(c, res.points, pxm);
    }
    D.disc(c, D.sx(lab.start[0]), D.sy(lab.start[1]), 0.3 * pxm, '#e9b872');
    c.strokeStyle = '#04121a'; c.lineWidth = 2; c.beginPath(); c.arc(D.sx(lab.start[0]), D.sy(lab.start[1]), 0.3 * pxm, 0, 2 * Math.PI); c.stroke();
  });
  const msg = $('#lab-msg');
  msg.hidden = res.ok;
  if (!res.ok) msg.textContent = `No safe route: at ${clear.toFixed(1)} m clearance the mock mines close off every way to the finish strip.`;
  if (res.ok) {
    mets($('#m-raw'), [['Grid points', res.raw.length], ['Length', fmt(P.pathLength(res.raw), 1)], ['Closest mock mine', fmt(g.pathMinClear(res.raw))], ['Clearance rule', fmt(clear, 1)]]);
    mets($('#m-smooth'), [['Waypoints', res.points.length], ['Length', fmt(res.length, 1)], ['Closest mock mine', fmt(res.minClear)], ['Plan time', fmt(res.ms, 1, ' ms')]]);
  } else {
    mets($('#m-raw'), [['Grid points', '—'], ['Length', '—'], ['Closest mock mine', '—'], ['Clearance rule', fmt(clear, 1)]]);
    mets($('#m-smooth'), [['Waypoints', '—'], ['Length', '—'], ['Closest mock mine', '—'], ['Result', 'No route']]);
  }
  const N = g.nx * g.ny, mx = Math.max(a.expanded, dj.expanded, 1);
  $('#m-why').innerHTML = `<div class="why">
    <div class="r"><span>A*</span><div class="tr"><div class="fl" style="width:${Math.max(12, 100 * a.expanded / mx)}%">${a.expanded} cells</div></div></div>
    <div class="r"><span>Dijkstra</span><div class="tr"><div class="fl alt" style="width:${Math.max(12, 100 * dj.expanded / mx)}%">${dj.expanded} cells</div></div></div>
  </div><dl class="mets"><div><dt>Grid size</dt><dd>${N} cells</dd></div><div><dt>Saved by A*</dt><dd>${dj.expanded ? Math.round(100 * (1 - a.expanded / dj.expanded)) : 0} %</dd></div>
  <div><dt>A* route</dt><dd>${a.ok ? fmt(a.length, 1) : 'none'}</dd></div><div><dt>Dijkstra route</dt><dd>${dj.ok ? fmt(dj.length, 1) : 'none'}</dd></div></dl>`;
  lab.last = { a, dj, g };
}

$('#lab-legend').innerHTML = D.legendHTML([
  ['rgba(239,91,91,0.55)', 'Blocked cell'], [PAL.search, 'Cell searched'], ['circle', 'Clearance circle'],
  ['#c7d6ec', 'Raw grid route'], [PAL.route, 'Simplified route'], ['#e9b872', 'Start (click the left strip to move it)'],
]);
$('#parity').textContent = 'Planner parity: ' + window.GARUD_DATA.parity + '.';

lc.addEventListener('click', e => {
  const r = lc.getBoundingClientRect(), x = (e.clientX - r.left) / view.pxm + view.camX, y = W + MARGIN - (e.clientY - r.top) / view.pxm;
  if (x < 0 || x > L || y < 0 || y > W) return;
  if (x <= 1) { lab.start = [x, y]; lab.dirty = true; return; }
  const k = lab.mines.findIndex(m => Math.hypot(m[0] - x, m[1] - y) < 0.6);
  if (k >= 0) lab.mines.splice(k, 1); else if (x < 39) lab.mines.push([x, y]);
  lab.dirty = true;
});
$('#lab-ex').addEventListener('change', load);
$('#lab-seed').addEventListener('change', load);
$('#lab-n').addEventListener('input', load);
$('#lab-c').addEventListener('input', () => { lab.dirty = true; });
for (const el of document.querySelectorAll('#lab-b,#lab-s,#lab-r,#lab-p,input[name=lab-alg]')) el.addEventListener('change', () => { lab.dirty = true; });
$('#lab-new').addEventListener('click', () => { $('#lab-ex').value = 'random'; $('#lab-seed').value = String((+$('#lab-seed').value || 0) % 9999 + 1); load(); });
$('#lab-reset').addEventListener('click', () => { $('#lab-c').value = '1'; load(); });

const ro = new ResizeObserver(() => { size(); run(); });
ro.observe(lc.parentElement);
load(); size(); run();
(function tick() { run(); requestAnimationFrame(tick); })();
window.GarudLab = { get last() { return lab.last; }, load, run: () => { lab.dirty = true; run(); } };
}
