/* GARUD judges' demo: a 90-second, hands-free walk through one simulated mission.
 * It replays the mission simulator (js/mission.js) on a fixed field (seed 2, "full" scenario) and
 * maps demo time onto simulation steps, chapter by chapter. Nothing is pre-recorded: every frame is
 * the real simulator state at that step, so going back re-runs the field deterministically.
 * Works offline; the dashboard's own loop is paused while the demo is open.
 */
(function () {
  const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const M = window.GarudMission, DATA = window.GARUD_DATA, root = $('#demo');
  if (!M || !root) return;
  const SEED = 2, TOTAL = 90;
  const cv = $('#demo-c'), c = cv.getContext('2d');
  const tag = cat => `<span class="tag ${cat}">${esc(DATA.categories[cat].label)}</span>`;
  const testsTotal = DATA.tests.modules.reduce((a, m) => a + m.n, 0), simChecks = DATA.tests.sims.reduce((a, s) => a + s.pass, 0), syn = DATA.synthetic, pi = DATA.pi.runs[0];

  // chapters (seconds), as in the review brief
  const SEG = [
    { a: 0, b: 10, k: 'Challenge', h: 'Crossing a field you cannot see into', p: 'A 40 × 10 m arena hides 20 mock mines. One person must reach the far side without stepping within 1 m of any of them. Everything shown here is a simulation with virtual mock objects.' },
    { a: 10, b: 20, k: 'Solution', h: 'A drone that sees, maps, plans and guides', p: 'GARUD flies above the field: it detects the mock mines with its camera, maps them in metres, plans a safe route and guides the person with gestures and simple words.' },
    { a: 20, b: 40, k: 'Survey and mapping', h: 'Survey: map every mock mine', p: 'The drone flies two lanes at 2.8 m. The dashed box is what the camera sees; a mock mine goes on the map once it stays in view for 0.4 s.' },
    { a: 40, b: 55, k: 'Planning', h: 'Plan: A* search, then straighten', p: 'Every cell within 1 m of a mapped mock mine is blocked. A* searches outward from the start pad (the shaded cells), finds a grid route, then straightens it wherever a straight line stays clear.' },
    { a: 55, b: 70, k: 'Gesture guidance', h: 'Guide: lock on, then lead the way', p: 'The person crosses their arms on their chest to lock the drone onto them. The drone flies just ahead, shows the route and says one word: GO, BACK, WAIT or STOP.' },
    { a: 70, b: 80, k: 'Failure and replan', h: 'Something goes wrong: replan at once', p: 'A mock mine the survey missed is confirmed on the route, and the person drifts off it. Each time, a new route is planned from where they stand.' },
    { a: 80, b: 90, k: 'Results', h: 'What is measured, and what comes next', p: '' },
  ];
  $('#demo-segs').innerHTML = SEG.map((s, i) => `<li><button type="button" data-i="${i}" aria-label="Chapter ${i + 1}: ${esc(s.k)}"><span>${esc(s.k)}</span><i><b></b></i></button></li>`).join('');

  let at = null, tau = 0, playing = false, open = false, last = 0, lastSeg = -1, prevSeed = 1;
  function build() {
    at = M.demoTimeline(SEED);
    const late = at.late !== undefined ? at.late : at.GUIDE + 600;
    SEG[0].n = [0, 0]; SEG[1].n = [0, at.SURVEY];
    SEG[2].n = [at.SURVEY, at.PLAN]; SEG[3].n = [at.PLAN, at.GUIDE];
    SEG[4].n = [at.GUIDE, Math.max(at.GUIDE, late - 20)]; SEG[5].n = [Math.max(at.GUIDE, late - 20), at.ARRIVED || at.end];
    SEG[6].n = [at.ARRIVED || at.end, at.DONE || at.end];
  }
  const segAt = t => Math.min(SEG.length - 1, SEG.findIndex(s => t < s.b) < 0 ? SEG.length - 1 : SEG.findIndex(s => t < s.b));
  function targetStep(t) {
    const s = SEG[segAt(t)], [n0, n1] = s.n;
    if (s === SEG[3]) { const u = (t - s.a - 9) / (s.b - s.a - 9); return u <= 0 ? n0 + 1 : n0 + 1 + (n1 - n0 - 1) * u; }
    return n0 + (n1 - n0) * Math.min(1, (t - s.a) / (s.b - s.a));
  }
  function goTo(n) {
    n = Math.round(n);
    if (n < M.S.n) M.seekTo(n);
    let k = 0; while (M.S.n < n && k++ < 4000) M.step(1 / 30);
  }
  function size() {
    const w = $('#demo-stage').clientWidth, hMax = $('#demo-stage').clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1), pxm = Math.min(w / 40.8, hMax / 10.8), h = Math.round(10.8 * pxm);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px';
    return { pxm, camX: -0.4, w, h, dpr };
  }
  let VW = null;
  function render() {
    const i = segAt(tau), s = SEG[i];
    // planning: the first 9 s of the chapter replay the search frame by frame; after that the route stays drawn
    M.planOverride = i === 3 && tau - s.a < 9 ? Math.min(1, (tau - s.a) / 9) : M.S.state === 'PLAN' ? 1 : null;
    goTo(targetStep(tau));
    if (!VW) VW = size();
    M.drawTo(c, VW);
    const sp = s.n[1] > s.n[0] ? (s.n[1] - s.n[0]) / 30 / (s.b - s.a) : 0;
    c.setTransform(VW.dpr, 0, 0, VW.dpr, 0, 0); c.font = `600 12px ${window.GarudDraw.FONT}`; c.textAlign = 'right'; c.textBaseline = 'top';
    const lab = `SIMULATION · seed ${SEED}${sp > 1.05 ? ` · ×${sp.toFixed(1)} speed` : i === 3 && tau - s.a < 9 ? ' · planning slowed down' : ''}`;
    const tw = c.measureText(lab).width + 14; c.fillStyle = '#0a1311d9'; c.fillRect(VW.w - tw - 6, VW.h - 26, tw, 20); c.fillStyle = '#f5b544'; c.fillText(lab, VW.w - 13, VW.h - 22);
    if (i !== lastSeg) chapter(i);
    $('#demo-clock').textContent = `${fmt(tau)} / ${fmt(TOTAL)}`;
    document.querySelectorAll('#demo-segs button').forEach((b, k) => { const p = k < i ? 1 : k > i ? 0 : (tau - SEG[k].a) / (SEG[k].b - SEG[k].a); b.querySelector('b').style.width = (p * 100).toFixed(1) + '%'; b.setAttribute('aria-current', String(k === i)); });
  }
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function chapter(i) {
    lastSeg = i; const s = SEG[i];
    $('#demo-seg').textContent = `${i + 1} / ${SEG.length} · ${s.k}`; $('#demo-h').textContent = s.h; $('#demo-p').textContent = s.p;
    const card = $('#demo-card');
    if (i === 0) { card.hidden = false; card.className = 'dcard'; card.innerHTML = `<p class="big">40 × 10 m</p><p>arena · 20 virtual mock mines · 1 m clearance · one person to guide across</p><p class="fine">Robofest Gujarat 6.0 aerial minefield task, run here as a simulation.</p>`; }
    else if (i === 1) { card.hidden = false; card.className = 'dcard flow'; card.innerHTML = ['Detect', 'Map', 'Plan', 'Guide', 'Verify'].map((w, k) => `<span style="--d:${k * 0.35}s">${w}</span>`).join('<i>→</i>'); }
    else if (i === 6) {
      card.hidden = false; card.className = 'dcard res';
      const mp = M.S.minP;
      card.innerHTML = `<div class="rg">
        <div><b>${pi.fps} FPS</b><span>person tracking on the Raspberry Pi 5 for ${pi.minutes} min at ${pi.tempC.toFixed(0)} °C, no throttling</span>${tag('hw')}</div>
        <div><b>${syn.found} / ${syn.truth}</b><span>mock mines mapped from computer-drawn video, largest error ${syn.maxErrM} m</span>${tag('syn')}</div>
        <div><b>${testsTotal}</b><span>automated tests and ${simChecks} simulator checks passing</span>${tag('sim')}</div>
        <div><b>${isFinite(mp) ? mp.toFixed(2) + ' m' : '—'}</b><span>closest the simulated person came to a mock mine in this run (1 m required)</span>${tag('sim')}</div></div>
        <p class="next"><b>Next:</b> record the Pi camera over real props and score it; calibrate the wide lens; run the 10-lock gesture trial; connect a flight controller only after a separate team decision.</p>
        <p class="fine">Not flown on hardware. No autonomous flight or field validation is claimed.</p>`;
    } else card.hidden = true;
  }
  function loop(now) {
    if (!open) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { tau = Math.min(TOTAL, tau + dt); if (tau >= TOTAL) { playing = false; playUI(); } }
    render();
    requestAnimationFrame(loop);
  }
  const playUI = () => { $('#demo-play').textContent = playing ? 'Pause' : tau >= TOTAL ? 'Replay' : 'Play'; $('#demo-play').setAttribute('aria-pressed', String(playing)); };
  function jump(i) { i = Math.max(0, Math.min(SEG.length - 1, i)); tau = SEG[i].a; lastSeg = -1; render(); }
  let opener = null;
  function openDemo() {
    if (open) return;
    opener = document.activeElement; prevSeed = M.S.seed;
    M.running = false; M.demoOpen = true; open = true; root.hidden = false; document.body.classList.add('demo-on');
    VW = null; build(); tau = 0; lastSeg = -1; playing = true; playUI();
    $('#demo-play').focus();
    last = performance.now(); requestAnimationFrame(loop);
  }
  function closeDemo() {
    if (!open) return;
    open = false; playing = false; root.hidden = true; document.body.classList.remove('demo-on');
    M.planOverride = null; M.demoOpen = false; M.newRun(prevSeed, $('#scn').value);
    if (opener && opener.focus) opener.focus();
  }
  $('#demo-play').addEventListener('click', () => { if (tau >= TOTAL) { tau = 0; lastSeg = -1; } playing = !playing; playUI(); });
  $('#demo-prev').addEventListener('click', () => jump(segAt(tau) - (tau - SEG[segAt(tau)].a < 1.5 ? 1 : 0)));
  $('#demo-next').addEventListener('click', () => jump(segAt(tau) + 1));
  $('#demo-replay').addEventListener('click', () => { jump(0); playing = true; playUI(); });
  $('#demo-exit').addEventListener('click', closeDemo);
  $('#demo-segs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) jump(+b.dataset.i); });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeDemo(); }
    else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); $('#demo-play').click(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); $('#demo-next').click(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); $('#demo-prev').click(); }
    else if (e.key === 'Tab') {   // keep focus inside the dialog
      const f = [...root.querySelectorAll('button')].filter(b => b.offsetParent !== null), a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
  addEventListener('resize', () => { if (open) { VW = null; render(); } });
  ['#cta-demo', '#demo-open'].forEach(s => { const b = $(s); if (b) b.addEventListener('click', openDemo); });
  window.GarudDemo = { open: openDemo, close: closeDemo, SEG, get at() { return at; }, get tau() { return tau; }, seek(t) { tau = Math.max(0, Math.min(TOTAL, t)); render(); }, pause() { playing = false; playUI(); }, get playing() { return playing; } };
})();
