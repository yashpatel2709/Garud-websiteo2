/* GARUD concept drone model for three.js, shared by the hero and the mission 3D view.
 * An original, generic quadcopter shape: body shell, X arms, motors, two-blade props in guards,
 * landing skids, a downward camera on a small gimbal, and status lights (green = front, red = back).
 * It is a concept model of the proposed vehicle, not a scale model: no dimension here is a measured one.
 * Front of the drone = +X.
 */
window.GarudDroneModel = function (T) {
  const light = new T.MeshStandardMaterial({ color: '#dbe8e1', roughness: 0.45, metalness: 0.2 });
  const dark = new T.MeshStandardMaterial({ color: '#16261f', roughness: 0.6 });
  const group = new T.Group();
  const shell = new T.Mesh(new T.BoxGeometry(0.44, 0.1, 0.3), light); shell.castShadow = true; group.add(shell);
  const dome = new T.Mesh(new T.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), light); dome.scale.set(1.3, 0.55, 0.95); dome.position.y = 0.05; group.add(dome);
  for (const a of [Math.PI / 4, -Math.PI / 4]) { const arm = new T.Mesh(new T.BoxGeometry(0.96, 0.035, 0.05), dark); arm.rotation.y = a; arm.castShadow = true; group.add(arm); }
  const props = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const px = sx * 0.34, pz = sz * 0.34;
    const motor = new T.Mesh(new T.CylinderGeometry(0.045, 0.05, 0.07, 14), dark); motor.position.set(px, 0.03, pz); group.add(motor);
    const guard = new T.Mesh(new T.TorusGeometry(0.21, 0.012, 6, 36), dark); guard.rotation.x = Math.PI / 2; guard.position.set(px, 0.07, pz); group.add(guard);
    const blur = new T.Mesh(new T.CircleGeometry(0.2, 32), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.14, side: T.DoubleSide, depthWrite: false }));
    blur.rotation.x = -Math.PI / 2; blur.position.set(px, 0.075, pz); group.add(blur);
    const prop = new T.Mesh(new T.BoxGeometry(0.38, 0.006, 0.03), light); prop.position.set(px, 0.075, pz); prop.userData.dir = sx * sz; group.add(prop); props.push(prop);
  }
  for (const s of [1, -1]) {   // landing skids
    const skid = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.42, 8), dark); skid.rotation.z = Math.PI / 2; skid.position.set(0, -0.14, s * 0.12); group.add(skid);
    for (const lx of [0.12, -0.12]) { const leg = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 0.12, 6), dark); leg.position.set(lx, -0.09, s * 0.12); group.add(leg); }
  }
  const gimbal = new T.Mesh(new T.BoxGeometry(0.08, 0.06, 0.08), dark); gimbal.position.set(0.17, -0.07, 0); group.add(gimbal);
  const lens = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.02, 14), new T.MeshBasicMaterial({ color: '#3ccf9a' })); lens.position.set(0.17, -0.105, 0); group.add(lens);
  const ledF = new T.Mesh(new T.SphereGeometry(0.025, 10, 8), new T.MeshBasicMaterial({ color: '#3ccf9a' })); ledF.position.set(0.23, 0.02, 0); group.add(ledF);
  const ledB = new T.Mesh(new T.SphereGeometry(0.025, 10, 8), new T.MeshBasicMaterial({ color: '#ff6f59' })); ledB.position.set(-0.23, 0.02, 0); group.add(ledB);
  return { group, props, lens, spin(a) { for (const b of props) b.rotation.y = a * b.userData.dir; } };
};

/* A walking person for the 3D views (the hero and the mission map). Faces +x; legs and arms hang from
 * hip and shoulder joints so callers can swing them (rotation.z) or raise the arms for a gesture.
 * Returns { group, legs: [hipL, hipR], arms: [shoulderL, shoulderR], walk(phase) }. */
window.GarudPersonModel = function (T) {
  const M = (color, r = 0.75) => new T.MeshStandardMaterial({ color, roughness: r });
  const skin = M('#e2ac7f', 0.8), hair = M('#2b1d16', 0.9), shirt = M('#2c7a64'), shirt2 = M('#22604f'), pants = M('#1d2f3f', 0.85), shoe = M('#0e1714', 0.6);
  const g = new T.Group(), add = (parent, geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  // torso: tapered, with rounded shoulders and a collar
  add(g, new T.CylinderGeometry(0.19, 0.16, 0.56, 20), shirt, 0, 1.1, 0).scale.set(0.72, 1, 1);
  add(g, new T.SphereGeometry(0.19, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), shirt, 0, 1.36, 0).scale.set(0.72, 0.45, 1);
  add(g, new T.CylinderGeometry(0.16, 0.17, 0.1, 18), pants, 0, 0.83, 0).scale.set(0.72, 1, 1);   // belt line
  add(g, new T.CylinderGeometry(0.05, 0.055, 0.1, 12), skin, 0, 1.44, 0);                          // neck
  const head = add(g, new T.SphereGeometry(0.125, 24, 18), skin, 0.005, 1.58, 0); head.scale.set(0.95, 1.08, 0.9);
  add(g, new T.SphereGeometry(0.132, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, -0.012, 1.6, 0).scale.set(0.98, 1.02, 0.94);
  add(g, new T.SphereGeometry(0.018, 8, 6), hair, 0.115, 1.6, 0.045); add(g, new T.SphereGeometry(0.018, 8, 6), hair, 0.115, 1.6, -0.045);   // eyes
  const legs = [], arms = [];
  for (const s of [1, -1]) {
    const hip = new T.Group(); hip.position.set(0, 0.8, s * 0.085); g.add(hip);
    add(hip, new T.CylinderGeometry(0.07, 0.06, 0.42, 12), pants, 0, -0.2, 0);
    add(hip, new T.CylinderGeometry(0.058, 0.05, 0.36, 12), pants, 0, -0.58, 0);
    add(hip, new T.BoxGeometry(0.2, 0.07, 0.09), shoe, 0.04, -0.77, 0);
    legs.push(hip);
    const sh = new T.Group(); sh.position.set(0, 1.33, s * 0.17); g.add(sh);
    add(sh, new T.SphereGeometry(0.058, 12, 10), shirt2, 0, 0, 0);
    add(sh, new T.CylinderGeometry(0.052, 0.046, 0.3, 12), shirt2, 0, -0.15, 0);
    add(sh, new T.CylinderGeometry(0.04, 0.035, 0.27, 12), skin, 0, -0.42, 0);
    add(sh, new T.SphereGeometry(0.042, 12, 10), skin, 0, -0.58, 0);
    sh.userData.side = s; arms.push(sh);
  }
  return { group: g, legs, arms, walk(phase) { const w = Math.sin(phase) * 0.5; legs[0].rotation.z = w; legs[1].rotation.z = -w; arms[0].rotation.set(0, 0, -w * 0.8); arms[1].rotation.set(0, 0, w * 0.8); } };
};
