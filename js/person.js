import * as THREE from 'three';

// A simple stylised person (1.70 m) that faces -z, with a procedural walk cycle.
export function makePerson({ shirt = '#3f7f8c', pants = '#2c3038', skin = '#c99b7a', hair = '#1d1611', shoes = '#f1f0ec' } = {}) {
  const mat = (c, r = 0.7) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const M = { shirt: mat(shirt), pants: mat(pants), skin: mat(skin, 0.6), hair: mat(hair, 0.9), shoes: mat(shoes, 0.5) };
  const cap = (r, len, m) => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), m);
    mesh.castShadow = true;
    return mesh;
  };
  const root = new THREE.Group();
  const body = new THREE.Group();          // bobs up and down
  root.add(body);

  const torso = cap(0.16, 0.34, M.shirt); torso.position.y = 1.22; torso.scale.set(1.12, 1, 0.72); body.add(torso);
  const hips = cap(0.14, 0.08, M.pants); hips.position.y = 0.98; hips.scale.set(1.15, 1, 0.8); body.add(hips);
  const neck = cap(0.05, 0.06, M.skin); neck.position.y = 1.5; body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), M.skin);
  head.position.y = 1.6; head.scale.set(0.92, 1.08, 1); head.castShadow = true; body.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.hair);
  hairCap.position.set(0, 1.625, 0.012); hairCap.rotation.x = -0.25; body.add(hairCap);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), M.skin);
  nose.position.set(0, 1.59, -0.1); body.add(nose);

  const limb = (x, y, upper, lower, r, mUp, mLo, endMesh) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); body.add(pivot);
    const a = cap(r, upper - 2 * r, mUp); a.position.y = -upper / 2; pivot.add(a);
    const joint = new THREE.Group(); joint.position.y = -upper; pivot.add(joint);
    const b = cap(r * 0.85, lower - 2 * r, mLo); b.position.y = -lower / 2; joint.add(b);
    if (endMesh) { endMesh.position.y = -lower; joint.add(endMesh); }
    return { pivot, joint };
  };
  const shoe = () => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), M.shoes);
    s.geometry.translate(0, 0.0, -0.05); s.castShadow = true; return s;
  };
  const hand = () => new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), M.skin);
  const legL = limb(-0.09, 0.95, 0.44, 0.44, 0.072, M.pants, M.pants, shoe());
  const legR = limb(0.09, 0.95, 0.44, 0.44, 0.072, M.pants, M.pants, shoe());
  const armL = limb(-0.235, 1.42, 0.28, 0.25, 0.05, M.shirt, M.skin, hand());
  const armR = limb(0.235, 1.42, 0.28, 0.25, 0.05, M.shirt, M.skin, hand());
  armL.pivot.rotation.z = -0.08; armR.pivot.rotation.z = 0.08;

  let phase = 0, amt = 0, t = 0;
  root.userData.update = (speed, dt) => {
    t += dt;
    const target = Math.min(1, speed / 1.4);
    amt += (target - amt) * Math.min(1, dt * 8);
    phase += dt * (3.2 + speed * 2.6);
    const s = Math.sin(phase), k = 0.55 * amt;
    legL.pivot.rotation.x = s * k; legR.pivot.rotation.x = -s * k;
    legL.joint.rotation.x = -Math.max(0, -Math.cos(phase)) * 0.9 * amt;
    legR.joint.rotation.x = -Math.max(0, Math.cos(phase)) * 0.9 * amt;
    armL.pivot.rotation.x = -s * k * 0.8; armR.pivot.rotation.x = s * k * 0.8;
    armL.joint.rotation.x = 0.25 + 0.2 * amt; armR.joint.rotation.x = 0.25 + 0.2 * amt;
    body.position.y = Math.abs(Math.cos(phase)) * 0.035 * amt + Math.sin(t * 2) * 0.004 * (1 - amt);
    torso.rotation.y = s * 0.08 * amt;
  };
  return root;
}
