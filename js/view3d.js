/* GARUD 3D view of the mission simulation (three.js r128, vendored in vendor/).
 * The floor is the same 2D map layer (fog, safety circles, routes, guide arrow) painted onto a texture;
 * the drone, its camera cone, the virtual mock mines, the pads, labels and the person are 3D objects.
 * Arena (x along, y across, z up) -> three.js (X = x - 20, Y = z, Z = -(y - 5)).
 */
window.GarudView3D = function (host, api) {
  if (!window.THREE) return null;
  const T = THREE, L = 40, W = 10, M = api.MARGIN, PX = 40;
  const P3 = (x, y, h = 0) => new T.Vector3(x - 20, h, -(y - 5));

  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true }); } catch (e) { return null; }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.className = 'v3';
  host.insertBefore(renderer.domElement, host.querySelector('.camctl'));

  const scene = new T.Scene();
  scene.background = new T.Color('#0b1220');
  scene.fog = new T.Fog('#0b1220', 40, 90);
  const cam = new T.PerspectiveCamera(42, 2, 0.1, 220);
  cam.position.set(-26, 8, 9);
  const ctl = T.OrbitControls ? new T.OrbitControls(cam, renderer.domElement) : null;
  if (ctl) { ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.maxPolarAngle = Math.PI * 0.48; ctl.minDistance = 3; ctl.maxDistance = 60; ctl.target.set(-17, 0, 0); }

  scene.add(new T.HemisphereLight('#dbe7ff', '#0b1220', 0.62));
  const sun = new T.DirectionalLight('#fff4e0', 0.6);
  sun.position.set(-10, 24, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 12, bottom: -12, near: 1, far: 70 });
  scene.add(sun, sun.target);

  // floor = the 2D map layer
  const tc = document.createElement('canvas');
  tc.width = Math.round((L + 2 * M) * PX); tc.height = Math.round((W + 2 * M) * PX);
  const tctx = tc.getContext('2d');
  const tex = new T.CanvasTexture(tc);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new T.Mesh(new T.PlaneGeometry(L + 2 * M, W + 2 * M), new T.MeshLambertMaterial({ map: tex }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const base = new T.Mesh(new T.BoxGeometry(L + 2 * M, 0.5, W + 2 * M), new T.MeshLambertMaterial({ color: '#0e1729' }));
  base.position.y = -0.26; scene.add(base);

  // text sprites (labels, signs)
  function textSprite(text, o = {}) {
    const c = document.createElement('canvas'), fs = o.size || 44, pad = 16;
    const g = c.getContext('2d'); g.font = `700 ${fs}px "IBM Plex Sans", sans-serif`;
    c.width = Math.ceil(g.measureText(text).width + pad * 2); c.height = fs + pad * 1.4;
    g.font = `700 ${fs}px "IBM Plex Sans", sans-serif`;
    if (o.bg) { g.fillStyle = o.bg; g.beginPath(); g.roundRect ? g.roundRect(0, 0, c.width, c.height, 14) : g.rect(0, 0, c.width, c.height); g.fill(); }
    g.fillStyle = o.color || '#e6edf7'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2 + 2);
    const t = new T.CanvasTexture(c), s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: o.depthTest ?? true, transparent: true }));
    const hgt = o.h || 0.6; s.scale.set(hgt * c.width / c.height, hgt, 1); return s;
  }
  // start and finish: raised pads, posts and signs
  const padM = new T.MeshStandardMaterial({ color: '#1d3150', roughness: 0.8 });
  for (const [x, label] of [[0.5, 'START'], [39.5, 'FINISH']]) {
    const pad = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.04, 40), padM); pad.position.copy(P3(x, 5, 0.02)); pad.receiveShadow = true; scene.add(pad);
    const post = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.6, 8), new T.MeshStandardMaterial({ color: '#8fa6c4' })); post.position.copy(P3(x, 9.6, 0.8)); scene.add(post);
    const sign = textSprite(label, { bg: '#2dd4bf', color: '#04201d', h: 0.55 }); sign.position.copy(P3(x, 9.6, 1.85)); scene.add(sign);
  }
  for (let x = 0; x <= L; x += 5) { const s = textSprite(`${x} m`, { color: '#8fa6c4', h: 0.42, size: 36 }); s.position.copy(P3(x, -0.75, 0.05)); scene.add(s); }

  // virtual mock mines
  const mineGeo = new T.CylinderGeometry(0.2, 0.24, 0.14, 28);
  const mineMeshes = new Map();
  function mineMesh(m) {
    let o = mineMeshes.get(m);
    if (!o) {
      o = new T.Mesh(mineGeo, new T.MeshStandardMaterial({ color: api.MCOL[m.c], roughness: 0.45, metalness: 0.1, transparent: true }));
      o.castShadow = true; o.position.copy(P3(m.x, m.y, 0.07));
      scene.add(o); mineMeshes.set(m, o);
    }
    return o;
  }

  // drone: body shell, arms, motors, two-blade props in guards, skids, camera gimbal, lights
  const light = new T.MeshStandardMaterial({ color: '#d7e0ec', roughness: 0.45, metalness: 0.2 });
  const dark = new T.MeshStandardMaterial({ color: '#1b2536', roughness: 0.6 });
  const drone = new T.Group();
  const shell = new T.Mesh(new T.BoxGeometry(0.44, 0.1, 0.3), light); shell.castShadow = true; drone.add(shell);
  const dome = new T.Mesh(new T.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), light); dome.scale.set(1.3, 0.55, 0.95); dome.position.y = 0.05; drone.add(dome);
  for (const a of [Math.PI / 4, -Math.PI / 4]) { const arm = new T.Mesh(new T.BoxGeometry(0.96, 0.035, 0.05), dark); arm.rotation.y = a; arm.castShadow = true; drone.add(arm); }
  const props = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const px = sx * 0.34, pz = sz * 0.34;
    const motor = new T.Mesh(new T.CylinderGeometry(0.045, 0.05, 0.07, 14), dark); motor.position.set(px, 0.03, pz); drone.add(motor);
    const guard = new T.Mesh(new T.TorusGeometry(0.21, 0.012, 6, 36), dark); guard.rotation.x = Math.PI / 2; guard.position.set(px, 0.07, pz); drone.add(guard);
    const blur = new T.Mesh(new T.CircleGeometry(0.2, 32), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.14, side: T.DoubleSide, depthWrite: false }));
    blur.rotation.x = -Math.PI / 2; blur.position.set(px, 0.075, pz); drone.add(blur);
    const prop = new T.Mesh(new T.BoxGeometry(0.38, 0.006, 0.03), light); prop.position.set(px, 0.075, pz); prop.userData.dir = sx * sz; drone.add(prop); props.push(prop);
  }
  for (const s of [1, -1]) {   // landing skids
    const skid = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.42, 8), dark); skid.rotation.z = Math.PI / 2; skid.position.set(0, -0.14, s * 0.12); drone.add(skid);
    for (const lx of [0.12, -0.12]) { const leg = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 0.12, 6), dark); leg.position.set(lx, -0.09, s * 0.12); drone.add(leg); }
  }
  const gimbal = new T.Mesh(new T.BoxGeometry(0.08, 0.06, 0.08), dark); gimbal.position.set(0.17, -0.07, 0); drone.add(gimbal);
  const lens = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.02, 14), new T.MeshBasicMaterial({ color: '#2dd4bf' })); lens.position.set(0.17, -0.105, 0); drone.add(lens);
  const ledF = new T.Mesh(new T.SphereGeometry(0.025, 10, 8), new T.MeshBasicMaterial({ color: '#2dd4bf' })); ledF.position.set(0.23, 0.02, 0); drone.add(ledF);
  const ledB = new T.Mesh(new T.SphereGeometry(0.025, 10, 8), new T.MeshBasicMaterial({ color: '#ef5b5b' })); ledB.position.set(-0.23, 0.02, 0); drone.add(ledB);
  scene.add(drone);

  // camera field of view: edges from the lens to the footprint corners, outline and a pale fill
  const coneGeo = new T.BufferGeometry(); coneGeo.setAttribute('position', new T.Float32BufferAttribute(new Array(16 * 3).fill(0), 3));
  const cone = new T.LineSegments(coneGeo, new T.LineBasicMaterial({ color: '#99f6e4', transparent: true, opacity: 0.7 }));
  scene.add(cone);
  const fill = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: '#2dd4bf', transparent: true, opacity: 0.09, depthWrite: false }));
  fill.rotation.x = -Math.PI / 2; const fillG = new T.Group(); fillG.add(fill); scene.add(fillG);

  // person
  const person = new T.Group();
  const coat = new T.MeshStandardMaterial({ color: '#e9b872', roughness: 0.7 });
  const skin = new T.MeshStandardMaterial({ color: '#8d5b3e', roughness: 0.8 });
  const legM = new T.MeshStandardMaterial({ color: '#2a3550', roughness: 0.8 });
  const torso = new T.Mesh(new T.CylinderGeometry(0.17, 0.2, 0.62, 16), coat); torso.position.y = 1.08; torso.castShadow = true; person.add(torso);
  const head = new T.Mesh(new T.SphereGeometry(0.14, 20, 16), skin); head.position.y = 1.56; head.castShadow = true; person.add(head);
  const legs = [], arms = [];
  for (const s of [1, -1]) {
    const hip = new T.Group(); hip.position.set(0, 0.78, s * 0.09); person.add(hip);
    const leg = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.76, 10), legM); leg.position.y = -0.38; leg.castShadow = true; hip.add(leg); legs.push(hip);
    const sh = new T.Group(); sh.position.set(0, 1.34, s * 0.23); person.add(sh);
    const arm = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.58, 10), coat); arm.position.y = -0.29; arm.castShadow = true; sh.add(arm);
    sh.userData.side = s; arms.push(sh);
  }
  const ring = new T.Mesh(new T.TorusGeometry(0.5, 0.03, 8, 40), new T.MeshBasicMaterial({ color: '#2dd4bf' }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; person.add(ring);
  scene.add(person);

  // the word the person is told, as a floating label
  const lc = document.createElement('canvas'); lc.width = 256; lc.height = 96;
  const ltex = new T.CanvasTexture(lc);
  const label = new T.Sprite(new T.SpriteMaterial({ map: ltex, depthTest: false }));
  label.scale.set(1.3, 0.49, 1); scene.add(label);
  let lastWord = '';
  function setWord(word, col) {
    if (word === lastWord) return; lastWord = word;
    const c = lc.getContext('2d'); c.clearRect(0, 0, 256, 96);
    c.fillStyle = col; c.beginPath(); c.roundRect ? c.roundRect(8, 8, 240, 80, 18) : c.rect(8, 8, 240, 80); c.fill();
    c.fillStyle = '#04121a'; c.font = '700 46px "IBM Plex Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(word, 128, 50); ltex.needsUpdate = true;
  }

  // click the floor to drop / remove a mock mine (a drag turns the view instead)
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObject(ground)[0];
    if (hit) api.clickAt(hit.point.x + 20, -hit.point.z + 5);
  });

  // camera presets with smooth transitions; any drag switches to free orbit
  let camMode = 'follow', lite = false;
  const goalPos = new T.Vector3(), goalTgt = new T.Vector3(), tmp = new T.Vector3();
  if (ctl) ctl.addEventListener('start', () => { if (camMode !== 'free' && camMode !== 'follow') { camMode = 'free'; api.onCam?.('free'); } });
  function camGoal(S) {
    const d = S.drone, busy = S.person && !['SURVEY', 'TAKEOFF', 'PREFLIGHT'].includes(S.state);
    const fx = busy ? (d.x + S.person.x) / 2 : d.x, fy = busy ? (d.y + S.person.y) / 2 : d.y;
    if (camMode === 'overview') { goalTgt.set(0, 0, 0.5); goalPos.set(0, 21, 19); return true; }
    if (camMode === 'chase') {
      const hx = Math.cos(d.yaw), hy = Math.sin(d.yaw);
      goalTgt.copy(P3(d.x + hx * 4, d.y + hy * 4, 0.6)); goalPos.copy(P3(d.x - hx * 5.5, d.y - hy * 5.5, d.z + 3.2)); return true;
    }
    if (camMode === 'follow') { goalTgt.copy(P3(fx, fy, 0)); return 'target'; }
    return false;
  }

  function render(S, frame) {
    if (!lite || frame % 3 === 0) { api.paintGround(tctx, PX); tex.needsUpdate = true; }
    const d = S.drone, alive = new Set();
    for (const m of S.mines) {
      const o = mineMesh(m); alive.add(m);
      o.visible = !(m.hidden && !m.known);
      o.material.opacity = m.known ? 1 : 0.35;
    }
    for (const [m, o] of mineMeshes) if (!alive.has(m)) { scene.remove(o); o.material.dispose(); mineMeshes.delete(m); }

    drone.position.copy(P3(d.x, d.y, Math.max(0.16, d.z + 0.16)));
    drone.rotation.set(0, d.yaw, 0);
    for (const b of props) b.rotation.y = d.spin * b.userData.dir;

    const showCone = d.z > 0.6 && S.state !== 'KILLED' && S.state !== 'DONE';
    cone.visible = fillG.visible = showCone;
    if (showCone) {
      const [fa, fs] = api.footprint(d.z), c = Math.cos(d.yaw), s = Math.sin(d.yaw);
      const corner = (a, b) => P3(d.x + a * c - b * s, d.y + a * s + b * c, 0.03);
      const k = [corner(fa / 2, fs / 2), corner(fa / 2, -fs / 2), corner(-fa / 2, -fs / 2), corner(-fa / 2, fs / 2)];
      const top = lens.getWorldPosition(tmp).clone(), pts = [];
      for (let i = 0; i < 4; i++) pts.push(top, k[i]);
      for (let i = 0; i < 4; i++) pts.push(k[i], k[(i + 1) % 4]);
      const arr = coneGeo.attributes.position.array;
      pts.forEach((p, i) => { arr[3 * i] = p.x; arr[3 * i + 1] = p.y; arr[3 * i + 2] = p.z; });
      coneGeo.attributes.position.needsUpdate = true;
      fillG.position.copy(P3(d.x, d.y, 0.02)); fillG.rotation.y = d.yaw; fill.scale.set(fa, fs, 1);
    }

    person.visible = label.visible = !!S.person;
    if (S.person) {
      const p = S.person, swing = Math.sin(p.phase) * 0.5;
      person.position.copy(P3(p.x, p.y, 0)); person.rotation.y = p.h || 0;
      legs[0].rotation.z = swing; legs[1].rotation.z = -swing;
      const g = api.pose(S);
      for (const a of arms) {
        const s = a.userData.side;
        if (g === 'T') a.rotation.set(-s * Math.PI / 2, 0, 0);
        else if (g === 'LOCK') a.rotation.set(0, s * 0.6, Math.PI * 0.42);
        else a.rotation.set(0, 0, -swing * 0.8);
      }
      ring.visible = S.locked;
      const [word, col] = api.word(S); setWord(word, col);
      label.position.copy(P3(p.x, p.y, 2.15));
    }

    const goal = camGoal(S);
    if (goal === true) {
      cam.position.lerp(goalPos, 0.06); if (ctl) ctl.target.lerp(goalTgt, 0.08);
    } else if (goal === 'target' && ctl) {
      tmp.copy(goalTgt).sub(ctl.target).multiplyScalar(0.06);
      cam.position.add(tmp); ctl.target.add(tmp);
    }
    if (ctl) ctl.update(); else cam.lookAt(goalTgt);
    renderer.render(scene, cam);
  }

  function resize(w, h) { renderer.setSize(w, h, true); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  function setLite(v) {
    lite = v; renderer.setPixelRatio(v ? 1 : Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = !v; sun.castShadow = !v;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    const r = renderer.getSize(new T.Vector2()); if (r.x) resize(r.x, r.y);
  }
  function setCam(m) { camMode = m; }
  return { render, resize, setLite, setCam, el: renderer.domElement };
};
