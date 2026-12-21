/* GARUD hero: an interactive 3D concept scene of the proposed drone surveying a patch of the arena.
 * SIMULATION: concept model, virtual mock mines, a planned route. Nothing here is a recording.
 * - The drone hovers and moves along the planned route; its downward camera's field of view is
 *   projected onto the floor (Pi Camera Module 3 Wide angles, as in the mission simulation).
 * - Mock mines inside the footprint get tracking brackets; the route flows from start to finish.
 * - Drag to turn (mouse); on touch screens it turns slowly by itself so the page still scrolls.
 * Performance: renders only while the hero is on screen and the tab is visible; reduced motion =
 * one still frame; no WebGL = the drawn illustration stays (the canvas is never shown).
 */
(function () {
  const host = document.getElementById('hero3d');
  if (!host) return;
  const T = window.THREE;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const weak = (navigator.hardwareConcurrency || 8) <= 4;
  const fail = why => { host.dataset.state = 'fallback'; host.dataset.why = why; document.body.classList.add('no3d'); };
  if (!T || !window.GarudDroneModel) return fail('three.js not loaded');
  let renderer;
  try {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return fail('WebGL unavailable');
    renderer = new T.WebGLRenderer({ antialias: !weak, alpha: true, powerPreference: 'low-power' });
  } catch (e) { return fail('WebGL unavailable'); }
  renderer.setPixelRatio(Math.min(weak ? 1 : 1.5, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = !weak;
  renderer.domElement.className = 'hero-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(renderer.domElement);
  host.dataset.state = 'webgl';

  const scene = new T.Scene();
  scene.fog = new T.Fog('#0a1311', 16, 34);
  const cam = new T.PerspectiveCamera(36, 2, 0.1, 100);
  const ctl = T.OrbitControls && !coarse ? new T.OrbitControls(cam, renderer.domElement) : null;
  if (ctl) { ctl.enableZoom = false; ctl.enablePan = false; ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.minPolarAngle = 0.6; ctl.maxPolarAngle = 1.25; ctl.rotateSpeed = 0.5; }

  scene.add(new T.HemisphereLight('#dbe7ff', '#0a1311', 0.7));
  const sun = new T.DirectionalLight('#fff4e0', 0.55);
  sun.position.set(-6, 12, 7); sun.castShadow = !weak; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6, near: 1, far: 40 });
  scene.add(sun);

  // a 14 x 7 m patch of floor with a metre grid, start and finish strips at the ends
  const FW = 14, FH = 7, PX = 64;
  const fc = document.createElement('canvas'); fc.width = FW * PX; fc.height = FH * PX;
  const g = fc.getContext('2d');
  g.fillStyle = '#132a23'; g.fillRect(0, 0, fc.width, fc.height);
  g.fillStyle = '#1c3a30'; g.fillRect(0, 0, PX * 0.9, fc.height); g.fillRect(fc.width - PX * 0.9, 0, PX * 0.9, fc.height);
  for (let i = 1; i < FW; i++) { g.strokeStyle = '#264a3e'; g.lineWidth = 2; g.beginPath(); g.moveTo(i * PX, 0); g.lineTo(i * PX, fc.height); g.stroke(); }
  for (let j = 1; j < FH; j++) { g.beginPath(); g.moveTo(0, j * PX); g.lineTo(fc.width, j * PX); g.stroke(); }
  const ftex = new T.CanvasTexture(fc); ftex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const floor = new T.Mesh(new T.PlaneGeometry(FW, FH), new T.MeshLambertMaterial({ map: ftex }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const P = (x, y, h = 0) => new T.Vector3(x - FW / 2, h, -(y - FH / 2));   // patch metres -> scene

  // virtual mock mines with 1 m safety rings
  const MCOL = ['#e0393b', '#f0bd2a', '#2e68dc', '#8b46b6'];
  // placed so the route below keeps the project's 1 m clearance (closest 1.27 m; checked by tests/selftest.py)
  const MINES = [[4.25, 2.2], [5.4, 5.2], [8.1, 1.6], [8.4, 4.6], [10.6, 2.6], [11.6, 5.9], [4.6, 3.9]];
  const ringMat = new T.LineDashedMaterial({ color: '#f5b544', dashSize: 0.16, gapSize: 0.1, transparent: true, opacity: 0.85 });
  const mines = MINES.map(([x, y], k) => {
    const m = new T.Mesh(new T.CylinderGeometry(0.18, 0.21, 0.12, 24), new T.MeshStandardMaterial({ color: MCOL[k % 4], roughness: 0.45 }));
    m.position.copy(P(x, y, 0.06)); m.castShadow = true; scene.add(m);
    const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * Math.PI; pts.push(P(x + Math.cos(a), y + Math.sin(a), 0.02)); }
    const ring = new T.Line(new T.BufferGeometry().setFromPoints(pts), ringMat); ring.computeLineDistances(); scene.add(ring);
    // tracking brackets, shown while the mine is inside the camera footprint
    const b = [], s = 0.36, c = 0.14;
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.push(P(x + sx * s, y + sy * s, 0.03), P(x + sx * (s - c), y + sy * s, 0.03), P(x + sx * s, y + sy * s, 0.03), P(x + sx * s, y + sy * (s - c), 0.03));
    const br = new T.LineSegments(new T.BufferGeometry().setFromPoints(b), new T.LineBasicMaterial({ color: '#3ccf9a' }));
    br.visible = false; scene.add(br);
    return { x, y, br };
  });

  // planned route: a line of flat markers, brightened by a pulse that runs from start to finish
  const ROUTE = [[0.45, 3.5], [2.2, 3.4], [3.3, 0.6], [6.4, 0.5], [7.0, 3.3], [9.2, 3.3], [9.7, 4.4], [13.55, 4.2]];
  const segLen = [], stepM = 0.22, dots = [];
  let total = 0; for (let i = 1; i < ROUTE.length; i++) { const l = Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]); segLen.push(l); total += l; }
  const at = d => { let k = 0; while (k < segLen.length - 1 && d > segLen[k]) { d -= segLen[k]; k++; } const f = Math.min(1, d / segLen[k]); const a = ROUTE[k], b = ROUTE[k + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  const dotGeo = new T.CircleGeometry(0.06, 12);
  for (let d = 0; d <= total; d += stepM) {
    const [x, y] = at(d), m = new T.Mesh(dotGeo, new T.MeshBasicMaterial({ color: '#3ccf9a', transparent: true, opacity: 0.35 }));
    m.rotation.x = -Math.PI / 2; m.position.copy(P(x, y, 0.025)); scene.add(m); dots.push({ m, d });
  }

  // drone and its camera footprint (vertical FOV along the nose, horizontal FOV sideways)
  const DM = window.GarudDroneModel(T); DM.group.scale.setScalar(1.25); scene.add(DM.group);
  const ALT = 2.2, HF = 102, VF = 67, tan = d => Math.tan(d * Math.PI / 360);
  const FA = 2 * ALT * tan(VF), FS = 2 * ALT * tan(HF);
  const coneGeo = new T.BufferGeometry(); coneGeo.setAttribute('position', new T.Float32BufferAttribute(new Array(16 * 3).fill(0), 3));
  const cone = new T.LineSegments(coneGeo, new T.LineBasicMaterial({ color: '#c8f2dc', transparent: true, opacity: 0.75 })); scene.add(cone);
  const faceGeo = new T.BufferGeometry(); faceGeo.setAttribute('position', new T.Float32BufferAttribute(new Array(12 * 3).fill(0), 3));
  const faces = new T.Mesh(faceGeo, new T.MeshBasicMaterial({ color: '#3ccf9a', transparent: true, opacity: 0.08, side: T.DoubleSide, depthWrite: false }));
  scene.add(faces);
  const foot = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: '#3ccf9a', transparent: true, opacity: 0.12, depthWrite: false }));
  foot.rotation.x = -Math.PI / 2; const footG = new T.Group(); footG.add(foot); scene.add(footG);

  // person walking behind the drone
  const PM = window.GarudPersonModel(T), person = PM.group; person.scale.setScalar(0.95); scene.add(person);

  // camera framing: whole patch in view, slightly from the start side
  function frame() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    // wide screens: move the picture right so the drone is not behind the headline
    if (w > 900) cam.setViewOffset(w, h, -w * 0.24, 0, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    const dist = cam.aspect < 1 ? 19 : cam.aspect < 1.5 ? 16 : 13.5;
    cam.position.set(-dist * 0.45, dist * 0.62, dist * 0.78);
    if (ctl) { ctl.target.set(0.6, 0, -0.2); ctl.update(); } else cam.lookAt(0.6, 0, -0.2);
  }
  new ResizeObserver(frame).observe(host); frame();

  let t = 9, last = performance.now(), visible = true;
  const tmp = new T.Vector3();
  function draw(dt) {
    t += dt;
    const span = total - 0.6, dd = 0.3 + ((t * 0.55) % span);    // the drone flies the route, then starts again (t starts at 9 s: the first frame shows it mid-field)
    const [x, y, hd] = at(dd), bob = reduce ? 0 : Math.sin(t * 1.7) * 0.05;
    DM.group.position.copy(P(x, y, ALT + bob)); DM.group.rotation.set(Math.sin(t * 1.3) * 0.03, hd, Math.sin(t * 1.1) * 0.03);
    DM.spin(t * 45);
    const [px, py, ph] = at(Math.max(0, dd - 1.6));
    person.position.copy(P(px, py, 0)); person.rotation.y = ph; PM.walk(reduce ? 0 : t * 5.5);
    // footprint corners on the floor
    const c = Math.cos(hd), s = Math.sin(hd), corner = (a, b) => P(x + a * c - b * s, y + a * s + b * c, 0.03);
    const k = [corner(FA / 2, FS / 2), corner(FA / 2, -FS / 2), corner(-FA / 2, -FS / 2), corner(-FA / 2, FS / 2)];
    const top = DM.lens.getWorldPosition(tmp).clone(), arr = coneGeo.attributes.position.array, pts = [];
    for (let i = 0; i < 4; i++) pts.push(top, k[i]);
    for (let i = 0; i < 4; i++) pts.push(k[i], k[(i + 1) % 4]);
    pts.forEach((p, i) => { arr[3 * i] = p.x; arr[3 * i + 1] = p.y; arr[3 * i + 2] = p.z; });
    coneGeo.attributes.position.needsUpdate = true;
    const fa = faceGeo.attributes.position.array;
    for (let i = 0; i < 4; i++) [top, k[i], k[(i + 1) % 4]].forEach((p, j) => { fa[9 * i + 3 * j] = p.x; fa[9 * i + 3 * j + 1] = p.y; fa[9 * i + 3 * j + 2] = p.z; });
    faceGeo.attributes.position.needsUpdate = true; faceGeo.computeBoundingSphere();
    footG.position.copy(P(x, y, 0.02)); footG.rotation.y = hd; foot.scale.set(FA, FS, 1);
    for (const m of mines) {   // tracking brackets on the mines the camera sees
      const dx = m.x - x, dy = m.y - y, a = dx * c + dy * s, b = -dx * s + dy * c;
      m.br.visible = Math.abs(a) < FA / 2 && Math.abs(b) < FS / 2;
    }
    const head = (t * 2.4) % (total + 3);
    for (const o of dots) { const q = head - o.d; o.m.material.opacity = q >= 0 && q < 2.5 ? 0.95 - q * 0.25 : 0.32; }
    if (ctl) ctl.update(); else if (!reduce) { const a = 0.35 + Math.sin(t * 0.1) * 0.25; cam.position.set(Math.sin(a) * -10 * 0.6 - 2, 8.5, Math.cos(a) * 10); cam.lookAt(0.6, 0, -0.2); }
    renderer.render(scene, cam);
  }
  const onScreen = () => { const r = host.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && !document.hidden; };
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    visible = onScreen();
    if (visible && !reduce) draw(dt);
    requestAnimationFrame(loop);
  }
  draw(reduce ? 4 : 0);    // reduced motion: one still frame, mid-route
  host.dataset.frames = '1';
  if (!reduce) requestAnimationFrame(t0 => { last = t0; loop(t0); });
  window.GarudHero = { get state() { return host.dataset.state; }, get reduce() { return reduce; }, draw, MINES, ROUTE };
})();
