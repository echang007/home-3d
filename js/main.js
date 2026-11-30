import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CEIL, WALLS, ROOMS, START, FLOOR_OPTIONS, FLOOR_SLOTS, CABINET_OPTIONS } from './plan.js';
import { makePerson } from './person.js';

const $ = (s) => document.querySelector(s);
const MM = 0.001;
const RADIUS = 0.22;
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------- renderer + scene
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.75 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#c9dbe6');
scene.fog = new THREE.Fog('#c9dbe6', 30, 90);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
const CENTER = new THREE.Vector3(5.8, 0, 6.8);

scene.add(new THREE.HemisphereLight('#ffffff', '#d9d1c4', 1.35));
const sun = new THREE.DirectionalLight('#fff3df', 2.6);
sun.position.copy(CENTER).add(new THREE.Vector3(-5, 9, -8));
sun.target.position.copy(CENTER);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// ground far below + a few neighbouring blocks so windows look out onto something
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#8fa784', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -30; scene.add(ground);
  const blockMat = new THREE.MeshStandardMaterial({ color: '#e9e3d8', roughness: 0.95 });
  const blocks = [[-30, -18, 14, 60], [40, -10, 16, 70], [10, -45, 30, 55], [-25, 38, 18, 50], [42, 36, 14, 62], [12, 52, 26, 48]];
  for (const [x, z, w, h] of blocks) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 12), blockMat);
    b.position.set(x, -30 + h / 2, z); scene.add(b);
  }
}

// ---------------------------------------------------------------- textures (generated, no image files)
function canvasTex(draw, px = 512) {
  const c = document.createElement('canvas'); c.width = c.height = px;
  draw(c.getContext('2d'), px);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function floorTexture(o) {
  return canvasTex((g, n) => {
    const r = rng(7);
    g.fillStyle = o.base; g.fillRect(0, 0, n, n);
    if (o.cloud) {
      for (let i = 0; i < 60; i++) {
        const x = r() * n, y = r() * n, rad = 40 + r() * 160;
        const grd = g.createRadialGradient(x, y, 0, x, y, rad);
        const a = o.cloud * r();
        grd.addColorStop(0, r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd; g.fillRect(0, 0, n, n);
      }
    }
    if (o.speck) {
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${o.speck})` : `rgba(0,0,0,${o.speck})`;
        g.fillRect(r() * n, r() * n, 1.5, 1.5);
      }
    }
    if (o.chips) {
      const cols = ['#e9e4da', '#6b645c', '#c7b59c', '#8a8379', '#f4f1ea', '#5a5149'];
      for (let i = 0; i < 900; i++) {
        g.fillStyle = cols[(r() * cols.length) | 0];
        g.beginPath();
        const x = r() * n, y = r() * n, s = 2 + r() * 7;
        g.moveTo(x, y); g.lineTo(x + s, y + r() * 3); g.lineTo(x + s * 0.6, y + s); g.closePath(); g.fill();
      }
    }
    if (o.veins) {
      g.strokeStyle = 'rgba(120,120,125,0.25)'; g.lineWidth = 1.5;
      for (let v = 0; v < 5; v++) {
        g.beginPath(); let x = r() * n, y = 0; g.moveTo(x, y);
        while (y < n) { x += (r() - 0.45) * 40; y += 12 + r() * 20; g.lineTo(x, y); }
        g.stroke();
      }
    }
    g.strokeStyle = o.grout; g.lineWidth = 4;
    g.strokeRect(0, 0, n, n);
  });
}

function woodTexture() {
  return canvasTex((g, n) => {
    const r = rng(3);
    const rows = 4;
    g.fillStyle = '#b48a62'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < rows; i++) {
      const y = (i * n) / rows, h = n / rows;
      const offs = r() * n * 0.75;
      for (let k = -2; k < 2; k++) {
        const x = offs + k * n * 0.75;
        const l = 150 + r() * 30;
        g.fillStyle = `hsl(30, ${32 + r() * 8}%, ${l / 3.2}%)`;
        g.fillRect(x, y, n * 0.75, h);
        for (let s = 0; s < 18; s++) {
          g.strokeStyle = `rgba(70,40,20,${0.05 + r() * 0.08})`;
          g.beginPath(); const yy = y + r() * h; g.moveTo(x, yy);
          g.bezierCurveTo(x + n * 0.25, yy + (r() - 0.5) * 8, x + n * 0.5, yy + (r() - 0.5) * 8, x + n * 0.75, yy);
          g.stroke();
        }
        g.fillStyle = 'rgba(40,25,15,0.5)'; g.fillRect(x, y, 2, h);
      }
      g.fillStyle = 'rgba(40,25,15,0.45)'; g.fillRect(0, y, n, 2);
    }
  });
}

const floorMats = {};
function floorMaterial(key) {
  if (floorMats[key]) return floorMats[key];
  const o = FLOOR_OPTIONS[key];
  const map = floorTexture(o);
  map.repeat.set(1 / o.size[0], 1 / o.size[1]);
  return (floorMats[key] = new THREE.MeshStandardMaterial({ map, roughness: o.rough, metalness: 0 }));
}
const fixedFloors = {
  bedroom: (() => { const t = woodTexture(); t.repeat.set(1 / 1.6, 1 / 0.8); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }); })(),
  bath: (() => { const t = floorTexture({ base: '#b9b6b0', grout: '#8e8a84', speck: 0.06 }); t.repeat.set(1 / 0.3, 1 / 0.3); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); })(),
  outdoor: (() => { const t = floorTexture({ base: '#a4a19b', grout: '#7d7a74', speck: 0.1, cloud: 0.05 }); t.repeat.set(1 / 0.3, 1 / 0.3); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); })(),
};

// ---------------------------------------------------------------- house shell
const M = {
  wall: new THREE.MeshStandardMaterial({ color: '#f1efea', roughness: 0.93 }),
  ceiling: new THREE.MeshStandardMaterial({ color: '#f7f6f3', roughness: 0.95, side: THREE.DoubleSide }),
  alu: new THREE.MeshStandardMaterial({ color: '#2d3034', roughness: 0.45, metalness: 0.6 }),
  silver: new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.35, metalness: 0.8 }),
  trim: new THREE.MeshStandardMaterial({ color: '#f6f5f2', roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: '#7b5a3e', roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: '#d6e6ef', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }),
  glassTeal: new THREE.MeshStandardMaterial({ color: '#4f9a99', roughness: 0.3, transparent: true, opacity: 0.55, depthWrite: false }),
  fixture: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff2dc', emissiveIntensity: 2.2 }),
};
const geo = { wall: [], alu: [], silver: [], trim: [], wood: [], glass: [], glassTeal: [] };
const colliders = [];   // oriented wall rectangles in metres
const obstacles = [];   // axis-aligned furniture footprints in metres

function boxAlong(list, w, s0, s1, z0, z1, d0, d1) {
  // a box on wall w from distance s0..s1 (mm), height z0..z1, offset d0..d1 across the wall
  const len = (s1 - s0) * MM, h = (z1 - z0) * MM, dep = (d1 - d0) * MM;
  if (len <= 0 || h <= 0 || dep <= 0) return;
  const g = new THREE.BoxGeometry(len, h, dep);
  const sm = (s0 + s1) / 2, dm = (d0 + d1) / 2;
  const x = (w.a[0] + w.ux * sm + w.nx * dm) * MM, y = (w.a[1] + w.uy * sm + w.ny * dm) * MM;
  g.rotateY(-w.ang);
  g.translate(x, (z0 + z1) / 2 * MM, y);
  list.push(g);
}
function addCollider(w, s0, s1) {
  const sm = (s0 + s1) / 2;
  colliders.push({
    x: (w.a[0] + w.ux * sm) * MM, z: (w.a[1] + w.uy * sm) * MM,
    ux: w.ux, uz: w.uy, hl: (s1 - s0) / 2 * MM, ht: w.t / 2 * MM,
  });
}

WALLS.forEach((w, i) => {
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  w.ux = (w.b[0] - w.a[0]) / L; w.uy = (w.b[1] - w.a[1]) / L;
  w.nx = -w.uy; w.ny = w.ux; w.ang = Math.atan2(w.uy, w.ux);
  const H = (w.h || CEIL) + i * 0.15;   // tiny offsets stop overlapping wall tops flickering
  const t = w.t;
  const horiz = Math.abs(w.ux) > Math.abs(w.uy);
  const ops = (w.openings || []).map((o) => {
    const a = horiz ? (o.from - w.a[0]) / w.ux : (o.from - w.a[1]) / w.uy;
    const b = horiz ? (o.to - w.a[0]) / w.ux : (o.to - w.a[1]) / w.uy;
    return { ...o, s0: Math.min(a, b), s1: Math.max(a, b) };
  }).sort((p, q) => p.s0 - q.s0);
  let s = 0;
  const solid = (s0, s1) => { boxAlong(geo.wall, w, s0, s1, 0, H, -t / 2, t / 2); addCollider(w, s0, s1); };
  for (const o of ops) {
    if (o.s0 > s) solid(s, o.s0);
    if (o.sill > 0) { boxAlong(geo.wall, w, o.s0, o.s1, 0, o.sill, -t / 2, t / 2); addCollider(w, o.s0, o.s1); }
    if (o.head < H) boxAlong(geo.wall, w, o.s0, o.s1, o.head, H, -t / 2, t / 2);
    openingDetail(w, o);
    s = o.s1;
  }
  if (s < L) solid(s, L);
});

function openingDetail(w, o) {
  const { s0, s1, sill, head } = o, t = w.t, F = 45;
  if (o.kind === 'window' || o.kind === 'hatch') {
    const fl = o.kind === 'hatch' ? geo.silver : geo.alu;
    const mid = (s0 + s1) / 2;
    boxAlong(fl, w, s0, s0 + F, sill, head, -30, 30);
    boxAlong(fl, w, s1 - F, s1, sill, head, -30, 30);
    boxAlong(fl, w, s0, s1, head - F, head, -30, 30);
    boxAlong(fl, w, s0, s1, sill, sill + F, -30, 30);
    boxAlong(fl, w, mid - 20, mid + 20, sill, head, -30, 30);
    const gl = o.kind === 'hatch' ? geo.glassTeal : geo.glass;
    boxAlong(gl, w, s0 + F, mid, sill + F, head - F, -16, -10);
    boxAlong(gl, w, mid, s1 - F, sill + F, head - F, 10, 16);
    boxAlong(geo.trim, w, s0 - 40, s1 + 40, sill - 20, sill, -t / 2 - 40, t / 2 + 40);
    if (o.trim === 'wood') {
      boxAlong(geo.wood, w, s0, s0 + 22, sill, head, -t / 2 - 5, t / 2 + 5);
      boxAlong(geo.wood, w, s1 - 22, s1, sill, head, -t / 2 - 5, t / 2 + 5);
      boxAlong(geo.wood, w, s0, s1, head - 22, head, -t / 2 - 5, t / 2 + 5);
    }
  } else if (o.kind === 'door') {
    boxAlong(geo.trim, w, s0 - 60, s0, 0, head + 60, -t / 2 - 12, t / 2 + 12);
    boxAlong(geo.trim, w, s1, s1 + 60, 0, head + 60, -t / 2 - 12, t / 2 + 12);
    boxAlong(geo.trim, w, s0, s1, head, head + 60, -t / 2 - 12, t / 2 + 12);
  } else if (o.kind === 'glassfixed') {
    boxAlong(geo.alu, w, s0, s0 + F, 0, head, -30, 30);
    boxAlong(geo.alu, w, s1 - F, s1, 0, head, -30, 30);
    boxAlong(geo.alu, w, s0, s1, head - F, head, -30, 30);
    boxAlong(geo.alu, w, s0, s1, 0, F, -30, 30);
    boxAlong(geo.glass, w, s0 + F, s1 - F, F, head - F, -4, 4);
    addCollider(w, s0, s1);
  }
}

const house = new THREE.Group(); scene.add(house);
const wallMesh = new THREE.Mesh(mergeGeometries(geo.wall), M.wall);
wallMesh.castShadow = wallMesh.receiveShadow = true;
house.add(wallMesh);
for (const k of ['alu', 'silver', 'trim', 'wood', 'glass', 'glassTeal']) {
  if (!geo[k].length) continue;
  const m = new THREE.Mesh(mergeGeometries(geo[k]), M[k]);
  m.castShadow = !k.startsWith('glass'); m.receiveShadow = true;
  house.add(m);
}

// floors
const floorMeshes = [];
const base = new THREE.Mesh(new THREE.PlaneGeometry(11.8, 13.8), new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.8 }));
base.rotation.x = -Math.PI / 2; base.position.set(5.8, -0.002, 6.8); base.receiveShadow = true; house.add(base);
for (const room of ROOMS) {
  const shape = new THREE.Shape(room.poly.map(([x, y]) => new THREE.Vector2(x * MM, -y * MM)));
  const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2);
  const slot = FLOOR_SLOTS[room.floor];
  const mesh = new THREE.Mesh(g, slot ? floorMaterial(slot.default) : fixedFloors[room.floor]);
  mesh.receiveShadow = true; mesh.userData.room = room; mesh.position.y = 0.001;
  house.add(mesh); floorMeshes.push(mesh);
  room.mesh = mesh;
  const xs = room.poly.map((p) => p[0]), ys = room.poly.map((p) => p[1]);
  room.cx = (Math.min(...xs) + Math.max(...xs)) / 2 * MM; room.cz = (Math.min(...ys) + Math.max(...ys)) / 2 * MM;
}
const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 13.4), M.ceiling);
ceiling.rotation.x = Math.PI / 2; ceiling.position.set(5.8, CEIL * MM + 0.01, 6.8); house.add(ceiling);
ceiling.castShadow = true;   // sunlight only gets in through the windows
const ceilingThings = [ceiling];

// lights for rooms without modelled fixtures
function roomLight(x, z) {
  const fx = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 32), M.fixture);
  fx.position.set(x, CEIL * MM - 0.03, z); house.add(fx); ceilingThings.push(fx);
  const l = new THREE.PointLight('#fff1dc', 5, 7, 1.6); l.position.set(x, CEIL * MM - 0.2, z); house.add(l);
}
for (const room of ROOMS) for (const [x, y] of room.lights || []) roomLight(x * MM, y * MM);

// ---------------------------------------------------------------- furniture from Blender
const furniture = new THREE.Group(); scene.add(furniture);
const cabinetMats = [];
const raycastTargets = [wallMesh];
const manager = new THREE.LoadingManager();
manager.onProgress = (_u, done, total) => { $('#loadbar').style.width = `${(done / total) * 100}%`; };
manager.onLoad = () => { $('#loading').classList.add('done'); setTimeout(() => $('#loading').remove(), 600); buildTags(); };
const loader = new GLTFLoader(manager);
for (const file of ['models/kitchen.glb', 'models/dining.glb']) {
  loader.load(file, (gltf) => {
    furniture.add(gltf.scene);
    gltf.scene.updateMatrixWorld(true);
    for (const node of [...gltf.scene.children]) {
      node.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        raycastTargets.push(o);
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if (m.name === 'Cabinet white' && !cabinetMats.includes(m)) cabinetMats.push(m);
      });
      if (node.userData.kind) registerOpenable(node);
      if (node.name.startsWith('obs_')) {
        const b = new THREE.Box3().setFromObject(node);
        obstacles.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z });
      }
      if (node.name.startsWith('ceil_light')) {
        ceilingThings.push(node);
        const p = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
        const l = new THREE.PointLight('#fff1dc', 5, 7, 1.6); l.position.set(p.x, CEIL * MM - 0.2, p.z); scene.add(l);
      }
    }
    applyFinishes();
  }, undefined, (e) => console.error('load failed', file, e));
}

// ---------------------------------------------------------------- finishes
const FINISH_KEY = 'home3d.finishes';
let finishes = { kitchen: FLOOR_SLOTS.kitchen.default, living: FLOOR_SLOTS.living.default, cabinets: 'white' };
try { Object.assign(finishes, JSON.parse(localStorage.getItem(FINISH_KEY) || '{}')); } catch { /* private mode */ }
const texLoader = new THREE.TextureLoader();
let oakMap = null;
function applyFinishes() {
  for (const room of ROOMS) {
    const slot = FLOOR_SLOTS[room.floor];
    if (slot && FLOOR_OPTIONS[finishes[room.floor]]) room.mesh.material = floorMaterial(finishes[room.floor]);
  }
  const c = CABINET_OPTIONS[finishes.cabinets] || CABINET_OPTIONS.white;
  if (c.map && !oakMap) {
    oakMap = texLoader.load(c.map); oakMap.colorSpace = THREE.SRGBColorSpace;
    oakMap.wrapS = oakMap.wrapT = THREE.RepeatWrapping; oakMap.flipY = false;
  }
  for (const m of cabinetMats) {
    m.color.set(c.color); m.map = c.map ? oakMap : null; m.needsUpdate = true;
  }
  try { localStorage.setItem(FINISH_KEY, JSON.stringify(finishes)); } catch { /* ignore */ }
}

// ---------------------------------------------------------------- person + movement
const person = makePerson();
scene.add(person);
const pos = new THREE.Vector2(START.x * MM, START.y * MM);  // x, z
let heading = THREE.MathUtils.degToRad(-START.facing);       // rotation.y; 0 faces north (-z)
let yaw = heading, pitch = -0.12, dist = isTouch ? 2.8 : 2.3;
let mode = 'third';   // third | first | plan
const keys = new Set();
const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 };

function collide(p) {
  for (let it = 0; it < 3; it++) {
    for (const c of colliders) {
      const dx = p.x - c.x, dz = p.y - c.z;
      const lu = dx * c.ux + dz * c.uz, lv = -dx * c.uz + dz * c.ux;
      const cu = Math.max(-c.hl, Math.min(c.hl, lu)), cv = Math.max(-c.ht, Math.min(c.ht, lv));
      let du = lu - cu, dv = lv - cv, d = Math.hypot(du, dv);
      if (d >= RADIUS) continue;
      if (d < 1e-6) { // centre inside the wall: push out the short way
        const pu = c.hl - Math.abs(lu), pv = c.ht - Math.abs(lv);
        if (pv < pu) { dv = Math.sign(lv) || 1; du = 0; d = 0; lvPush(p, c, dv * (c.ht + RADIUS) - lv); }
        else { du = Math.sign(lu) || 1; dv = 0; luPush(p, c, du * (c.hl + RADIUS) - lu); }
        continue;
      }
      const k = (RADIUS - d) / d;
      p.x += (du * c.ux - dv * c.uz) * k; p.y += (du * c.uz + dv * c.ux) * k;
    }
    for (const b of obstacles) {
      const cx = Math.max(b.x0, Math.min(b.x1, p.x)), cz = Math.max(b.z0, Math.min(b.z1, p.y));
      const dx = p.x - cx, dz = p.y - cz, d = Math.hypot(dx, dz);
      if (d >= RADIUS) continue;
      if (d < 1e-6) {
        const opts = [[b.x0 - RADIUS - p.x, 0], [b.x1 + RADIUS - p.x, 0], [0, b.z0 - RADIUS - p.y], [0, b.z1 + RADIUS - p.y]];
        opts.sort((a, c) => Math.hypot(...a) - Math.hypot(...c));
        p.x += opts[0][0]; p.y += opts[0][1];
      } else { const k = (RADIUS - d) / d; p.x += dx * k; p.y += dz * k; }
    }
  }
}
function lvPush(p, c, amt) { p.x += -c.uz * amt; p.y += c.ux * amt; }
function luPush(p, c, amt) { p.x += c.ux * amt; p.y += c.uz * amt; }

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const roomAt = (x, z) => ROOMS.find((r) => inPoly(x / MM, z / MM, r.poly));

function teleport(x, z, facingRad) {
  const p = new THREE.Vector2(x, z); collide(p);
  pos.copy(p);
  if (facingRad !== undefined) { heading = facingRad; yaw = facingRad; }
}

// ---------------------------------------------------------------- input
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,select,textarea')) return;
  keys.add(e.code);
  if (e.key === 'Shift' && !e.repeat) setTags(true);
  if (e.code === 'KeyE') interactAt(innerWidth / 2, innerHeight / 2);
  if (e.code === 'KeyV') setMode(mode === 'third' ? 'first' : mode === 'first' ? 'plan' : 'third');
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.key === 'Shift') setTags(tagsPinned); });
addEventListener('blur', () => keys.clear());

const looks = new Map();   // pointerId -> last x,y
let pinch = null;
let tap = null;
const locked = () => document.pointerLockElement === canvas;
document.addEventListener('mousemove', (e) => {
  if (!locked() || mode === 'plan') return;
  yaw -= e.movementX * 0.0028;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0028, -1.45, 1.35);
});
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('locked', locked()));
canvas.addEventListener('pointerdown', (e) => {
  tap = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (mode === 'plan') return;
  if (e.pointerType === 'mouse') {
    hideHint();
    if (locked()) { interactAt(innerWidth / 2, innerHeight / 2); return; }
    interactAt(e.clientX, e.clientY);
    const r = canvas.requestPointerLock?.(); r?.catch?.(() => {});
  }
  canvas.setPointerCapture(e.pointerId);
  const inJoyZone = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.4;
  if (inJoyZone && joy.id === null) {
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    document.body.classList.add('walking');
    const el = $('#joy'); el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`; el.classList.add('on');
  } else {
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (looks.size === 2) { const [a, b] = [...looks.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist }; }
  }
  hideHint();
});
canvas.addEventListener('pointermove', (e) => {
  if (mode === 'plan') return;
  if (e.pointerId === joy.id) {
    const R = 55; let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    joy.x = dx / R; joy.y = dy / R;
    $('#knob').style.transform = `translate(${dx}px, ${dy}px)`;
    return;
  }
  const l = looks.get(e.pointerId); if (!l) return;
  if (looks.size === 2 && pinch && mode === 'third') {
    l.x = e.clientX; l.y = e.clientY;
    const [a, b] = [...looks.values()];
    dist = THREE.MathUtils.clamp(pinch.dist * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.9, 4.5);
    return;
  }
  const s = e.pointerType === 'mouse' ? 0.0042 : 0.0058;
  yaw -= (e.clientX - l.x) * s;
  pitch = THREE.MathUtils.clamp(pitch - (e.clientY - l.y) * s, -1.45, 1.35);
  l.x = e.clientX; l.y = e.clientY;
});
const endPointer = (e) => {
  if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; $('#joy').classList.remove('on'); $('#knob').style.transform = ''; }
  looks.delete(e.pointerId); if (looks.size < 2) pinch = null;
};
canvas.addEventListener('pointerup', (e) => {
  const wasJoy = e.pointerId === joy.id;
  endPointer(e);
  const isTap = tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 350;
  if (mode === 'plan' && isTap) planTap(e);
  else if (isTap && !wasJoy && e.pointerType !== 'mouse') interactAt(e.clientX, e.clientY);
});
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { if (mode === 'third') { dist = THREE.MathUtils.clamp(dist + e.deltaY * 0.002, 0.9, 4.5); e.preventDefault(); } }, { passive: false });

const ray = new THREE.Raycaster();

// ---------------------------------------------------------------- doors & drawers
const openables = [];
function registerOpenable(node) {
  const u = node.userData;
  const o = { node, kind: u.kind, nx: u.nx, nz: u.nz, amt: 0, target: 0,
              base: node.position.clone(), rot: node.rotation.y,
              sign: u.kind === 'door' ? -Math.sign(u.tx * u.nz - u.tz * u.nx) || 1 : 0,
              reach: /fridge/.test(node.name) ? 0.5 : 0.42 };
  node.traverse((m) => { if (m.isMesh) m.userData.openable = o; });
  openables.push(o);
}
const centerV = new THREE.Vector2();
function openableAt(x, y) {
  if (mode === 'plan') return null;
  centerV.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(centerV, camera); ray.far = 6;
  const hit = ray.intersectObjects(raycastTargets, false)[0];
  ray.far = Infinity;
  const o = hit?.object.userData.openable;
  if (!o) return null;
  const reach = Math.hypot(hit.point.x - pos.x, hit.point.z - pos.y);
  return reach < 2.6 ? o : null;
}
function interactAt(x, y) {
  const o = openableAt(x, y);
  if (o) o.target = o.target ? 0 : 1;
  return !!o;
}
function animateOpenables(dt) {
  for (const o of openables) {
    if (Math.abs(o.target - o.amt) < 1e-4) continue;
    o.amt += (o.target - o.amt) * Math.min(1, dt * 7);
    const e = o.amt;
    if (o.kind === 'drawer') o.node.position.set(o.base.x + o.nx * o.reach * e, o.base.y, o.base.z + o.nz * o.reach * e);
    else o.node.rotation.y = o.rot + o.sign * 1.75 * e;
  }
}
let aimTick = 0;
function updateAim() {
  if (!locked() || (aimTick++ % 4)) return;
  document.body.classList.toggle('aim', !!openableAt(innerWidth / 2, innerHeight / 2));
}
function planTap(e) {
  const v = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(v, camera);
  const hit = ray.intersectObjects(floorMeshes, false)[0];
  if (!hit || hit.object.userData.room.noVisit) return;
  teleport(hit.point.x, hit.point.z);
  setMode(lastWalkMode);
}

// ---------------------------------------------------------------- view modes
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.maxPolarAngle = 1.25; orbit.minDistance = 4; orbit.maxDistance = 30;
orbit.enabled = false;
let lastWalkMode = 'third';
function setMode(m) {
  mode = m;
  if (m === 'plan' && locked()) document.exitPointerLock();
  if (m !== 'plan') lastWalkMode = m;
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  orbit.enabled = m === 'plan';
  for (const o of ceilingThings) o.visible = m !== 'plan';
  person.visible = m !== 'first';
  document.body.dataset.mode = m;
  if (m === 'plan') {
    orbit.target.copy(CENTER);
    const fit = camera.aspect < 1 ? 1.5 / camera.aspect ** 0.5 : 1;
    camera.position.set(CENTER.x, 16 * fit, CENTER.z + 9 * fit);
    orbit.update();
  }
  applyFov();
}
function applyFov() {
  const base = mode === 'first' ? 75 : mode === 'plan' ? 45 : 68;
  const portrait = camera.aspect < 1 && mode !== 'plan';
  camera.fov = portrait ? base + 22 : base;
  camera.updateProjectionMatrix();
}
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

// ---------------------------------------------------------------- UI: sheet, rooms, finishes, minimap, labels
const sheet = $('#sheet');
function openSheet(kind) {
  const body = $('#sheetBody'); body.textContent = '';
  if (kind === 'rooms') {
    $('#sheetTitle').textContent = 'Go to';
    for (const r of ROOMS.filter((x) => x.spawn)) {
      const b = document.createElement('button'); b.className = 'row'; b.textContent = r.name;
      b.onclick = () => { teleport(r.spawn[0] * MM, r.spawn[1] * MM, THREE.MathUtils.degToRad(-r.spawn[2])); pitch = -0.1; if (mode === 'plan') setMode(lastWalkMode); closeSheet(); };
      body.append(b);
    }
  } else {
    $('#sheetTitle').textContent = 'Finishes';
    const group = (label, opts, current, onPick) => {
      const h = document.createElement('h3'); h.textContent = label; body.append(h);
      const grid = document.createElement('div'); grid.className = 'swatches'; body.append(grid);
      for (const [key, o] of opts) {
        const b = document.createElement('button'); b.className = 'swatch'; b.setAttribute('aria-pressed', String(key === current));
        const chip = document.createElement('span'); chip.className = 'chip';
        if (o.base) chip.style.background = `linear-gradient(135deg, ${o.base} 0 70%, ${o.grout} 70% 74%, ${o.base} 74%)`;
        else if (o.map) chip.style.background = 'url(textures/oak.jpg) center/cover';
        else chip.style.background = o.color;
        const t = document.createElement('span'); t.className = 'sw-text';
        const n = document.createElement('b'); n.textContent = o.name; t.append(n);
        if (o.note) { const s = document.createElement('small'); s.textContent = o.note; t.append(s); }
        b.append(chip, t);
        b.onclick = () => { onPick(key); grid.querySelectorAll('.swatch').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); };
        grid.append(b);
      }
    };
    for (const [slotKey, slot] of Object.entries(FLOOR_SLOTS)) {
      group(slot.label, slot.options.map((k) => [k, FLOOR_OPTIONS[k]]), finishes[slotKey], (k) => { finishes[slotKey] = k; applyFinishes(); });
    }
    group('Kitchen cabinet fronts', Object.entries(CABINET_OPTIONS), finishes.cabinets, (k) => { finishes.cabinets = k; applyFinishes(); });
    const p = document.createElement('p'); p.className = 'fine';
    p.textContent = 'R10–R11 is the slip rating to ask for in a kitchen (DIN 51130); matt or textured porcelain grips better when wet than polished.';
    body.append(p);
  }
  sheet.hidden = false;
}
function closeSheet() { sheet.hidden = true; }
$('#btnRooms').onclick = () => (sheet.hidden || $('#sheetTitle').textContent !== 'Go to' ? openSheet('rooms') : closeSheet());
$('#btnFinish').onclick = () => (sheet.hidden || $('#sheetTitle').textContent !== 'Finishes' ? openSheet('finishes') : closeSheet());
$('#sheetClose').onclick = closeSheet;

// minimap
const mini = $('#mini'), mctx = mini.getContext('2d');
const MB = { x0: -100, y0: -100, x1: 11800, y1: 13500 };
function sizeMini() {
  const w = mini.clientWidth, h = mini.clientHeight, dpr = devicePixelRatio || 1;
  mini.width = w * dpr; mini.height = h * dpr; mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
const floorTint = { kitchen: '#d9cbb5', living: '#ece7dd', bedroom: '#d8c3a5', bath: '#c5ccd1', outdoor: '#cfd6c8' };
function drawMini() {
  const w = mini.clientWidth, h = mini.clientHeight;
  const k = Math.min(w / (MB.x1 - MB.x0), h / (MB.y1 - MB.y0));
  const X = (x) => (x - MB.x0) * k, Y = (y) => (y - MB.y0) * k;
  mctx.clearRect(0, 0, w, h);
  for (const r of ROOMS) {
    mctx.beginPath(); r.poly.forEach(([x, y], i) => (i ? mctx.lineTo(X(x), Y(y)) : mctx.moveTo(X(x), Y(y)))); mctx.closePath();
    mctx.fillStyle = r === currentRoom ? '#f6d9a8' : floorTint[r.floor]; mctx.fill();
  }
  mctx.strokeStyle = '#2b2b2b'; mctx.lineCap = 'square';
  for (const wl of WALLS) {
    mctx.lineWidth = Math.max(1.2, wl.t * k * (wl.t > 300 ? 1 : 0.9));
    if (wl.t > 300) { mctx.lineWidth = wl.t * k; mctx.strokeStyle = '#8b8b8b'; } else mctx.strokeStyle = '#2b2b2b';
    mctx.beginPath(); mctx.moveTo(X(wl.a[0]), Y(wl.a[1])); mctx.lineTo(X(wl.b[0]), Y(wl.b[1])); mctx.stroke();
  }
  const px = X(pos.x / MM), py = Y(pos.y / MM);
  const look = mode === 'first' ? yaw : heading;
  mctx.save(); mctx.translate(px, py); mctx.rotate(-look);
  mctx.fillStyle = 'rgba(214,92,40,0.25)';
  mctx.beginPath(); mctx.moveTo(0, 0); mctx.arc(0, 0, 22, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); mctx.closePath(); mctx.fill();
  mctx.fillStyle = '#d65c28'; mctx.beginPath(); mctx.arc(0, 0, 4.5, 0, Math.PI * 2); mctx.fill();
  mctx.restore();
}
mini.addEventListener('click', (e) => {
  const rect = mini.getBoundingClientRect();
  const k = Math.min(rect.width / (MB.x1 - MB.x0), rect.height / (MB.y1 - MB.y0));
  const x = (e.clientX - rect.left) / k + MB.x0, y = (e.clientY - rect.top) / k + MB.y0;
  const r = ROOMS.find((q) => inPoly(x, y, q.poly));
  if (r && !r.noVisit) teleport(x * MM, y * MM);
});

// room labels in plan mode
const labels = ROOMS.map((r) => {
  const el = document.createElement('div'); el.className = 'label'; el.textContent = `${ROOMS.indexOf(r) + 1}  ${r.name}`; $('#labels').append(el);
  return { r, el, v: new THREE.Vector3(r.cx, 0.3, r.cz) };
});

// hint
const hint = $('#hint');
hint.textContent = isTouch ? 'Left thumb to walk · drag to look · tap a drawer or door to open it · Tags shows part codes' : 'Click to look with the mouse · WASD to walk · click a drawer or door (or E) to open it · hold Shift for part codes · Esc frees the cursor';
let hintTimer = setTimeout(hideHint, 9000);
function hideHint() { hint.classList.add('gone'); clearTimeout(hintTimer); }

// ---------------------------------------------------------------- part codes (hold Shift / Tags button)
// Every part gets a code: room number + letter(s), e.g. 1F = kitchen part F. Codes are rebuilt the
// same way every load (floor, walls, openings, then furniture by name), so they stay stable.
const FRIENDLY = [
  [/^k_base_door/, 'Base cabinet door'], [/^k_base_drawer/, 'Base drawer'], [/^k_wall_door/, 'Wall cabinet door'],
  [/^k_fridge_door/, 'Fridge door'], [/^k_fridge_drawer/, 'Freezer drawer'], [/^k_niche_drawer/, 'Niche unit drawer'],
  [/^k_niche_door/, 'Niche unit upper door'], [/^k_pantry_door/, 'Pantry door'], [/^obs_kitchen_run/, 'Counter, sink & hob run'],
  [/^deco_kitchen_uppers/, 'Wall cabinets, hood & backsplash'], [/^obs_bath_joinery/, 'Oak niche unit & pantry'],
  [/^deco_niche_props/, 'Plant & jars'], [/^obs_washer/, 'Washing machine'], [/^obs_fridge/, 'Fridge'],
  [/^ceil_light/, 'Ceiling light'], [/^obs_table/, 'Dining table'], [/^obs_chair/, 'Chair'], [/^obs_shelf/, 'Cube shelf'],
  [/^deco_painting/, 'Painting'], [/^deco_clock/, 'Wall clock'], [/^deco_fan/, 'Wall fan'], [/^deco_vase/, 'Vase & flowers'],
];
const OPENING_NAME = { window: 'Window', hatch: 'Hatch', door: 'Doorway', opening: 'Opening', glassfixed: 'Glass panel' };
const letters = (i) => (i < 26 ? String.fromCharCode(65 + i) : letters(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
const tags = [];
let tagsOn = false, tagsPinned = false, tagTick = 0;
function buildTags() {
  const per = new Map(ROOMS.map((r) => [r, []]));
  const add = (room, name, world, node = null, order = 0) => {
    if (!room || room.noVisit) return;
    per.get(room).push({ name, world, node, order });
  };
  for (const r of ROOMS) {
    const inside = (x, y) => inPoly(x, y, r.poly);
    const cx = r.cx / MM, cy = r.cz / MM;
    const fp = inside(cx, cy) ? [cx, cy] : (r.spawn || r.poly[0]);
    add(r, 'Floor', new THREE.Vector3(fp[0] * MM, 0.05, fp[1] * MM), null, 0);
    r.poly.forEach(([x0, y0], i) => {
      const [x1, y1] = r.poly[(i + 1) % r.poly.length];
      let mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const L = Math.hypot(x1 - x0, y1 - y0); let nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
      if (!inside(mx + nx * 100, my + ny * 100)) { nx = -nx; ny = -ny; }
      add(r, 'Wall', new THREE.Vector3((mx + nx * 60) * MM, 1.35, (my + ny * 60) * MM), null, 1 + i * 0.001);
    });
  }
  WALLS.forEach((w, wi) => (w.openings || []).forEach((o, oi) => {
    const horiz = Math.abs(w.ux) > Math.abs(w.uy);
    const sAt = (v) => (horiz ? (v - w.a[0]) / w.ux : (v - w.a[1]) / w.uy);
    const sm = (sAt(o.from) + sAt(o.to)) / 2;
    const x = w.a[0] + w.ux * sm, y = w.a[1] + w.uy * sm;
    const z = (o.sill + Math.min(o.head, 2300)) / 2 * MM;
    for (const side of [1, -1]) {
      const px = x + w.nx * side * (w.t / 2 + 60), py = y + w.ny * side * (w.t / 2 + 60);
      const r = ROOMS.find((q) => inPoly(px, py, q.poly));
      if (r && !r.noVisit) { add(r, OPENING_NAME[o.kind] || 'Opening', new THREE.Vector3(px * MM, z, py * MM), null, 2 + wi * 0.01 + oi * 0.0001); break; }
    }
  }));
  furniture.updateMatrixWorld(true);
  const nodes = [];
  furniture.children.forEach((g) => g.children.forEach((n) => nodes.push(n)));
  nodes.sort((a, b) => a.name.localeCompare(b.name));
  for (const n of nodes) {
    const box = new THREE.Box3().setFromObject(n), c = box.getCenter(new THREE.Vector3());
    if (n.userData.kind) c.add(new THREE.Vector3(n.userData.nx, 0, n.userData.nz).multiplyScalar(0.04));
    if (/^ceil_light/.test(n.name)) c.y -= 0.12;
    const fr = FRIENDLY.find(([re]) => re.test(n.name));
    add(roomAt(c.x, c.z), fr ? fr[1] : n.name, c, n, 3);
  }
  for (const [r, list] of per) {
    list.sort((a, b) => a.order - b.order);
    const no = ROOMS.indexOf(r) + 1;
    list.forEach((t, i) => {
      t.code = `${no}${letters(i)}`;
      const el = document.createElement('div'); el.className = 'tag';
      const b = document.createElement('b'); b.textContent = t.code;
      const sp = document.createElement('span'); sp.textContent = t.name;
      el.append(b, sp); $('#tags').append(el);
      t.el = el; t.vis = false;
      t.local = t.node ? t.node.worldToLocal(t.world.clone()) : null;
      tags.push(t);
    });
  }
}
function setTags(on) {
  tagsOn = on;
  document.body.classList.toggle('tags', on);
  $('#btnTags').setAttribute('aria-pressed', String(tagsPinned));
  if (!on) for (const t of tags) t.el.style.display = 'none';
}
$('#btnTags').onclick = () => { tagsPinned = !tagsPinned; setTags(tagsPinned); };
const tagP = new THREE.Vector3(), tagDir = new THREE.Vector3();
function updateTags() {
  if (!tagsOn || mode === 'plan') { if (tagsOn) for (const t of tags) t.el.style.display = 'none'; return; }
  const occl = (tagTick++ % 6) === 0;
  let best = null, bestD = 140;
  for (const t of tags) {
    const w = t.node ? t.node.localToWorld(tagP.copy(t.local)) : tagP.copy(t.world);
    const d = camera.position.distanceTo(w);
    tmp.copy(w).project(camera);
    let vis = d < 7.5 && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
    if (vis && occl) {
      tagDir.copy(w).sub(camera.position).normalize();
      ray.set(camera.position, tagDir); ray.far = d;
      const hit = ray.intersectObjects(raycastTargets, false)[0];
      ray.far = Infinity;
      let own = false;
      if (hit && t.node) { let o = hit.object; while (o) { if (o === t.node) { own = true; break; } o = o.parent; } }
      t.vis = !hit || own || hit.distance > d - 0.2;
    } else if (!vis) t.vis = false;
    vis = vis && t.vis;
    t.el.style.display = vis ? '' : 'none';
    if (vis) {
      t.el.style.transform = `translate(-50%,-50%) translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px, ${(-tmp.y * 0.5 + 0.5) * innerHeight}px)`;
      t.el.style.zIndex = String(1000 - Math.round(d * 100));
      const cd = Math.hypot(tmp.x * innerWidth / 2, tmp.y * innerHeight / 2);
      if (cd < bestD) { bestD = cd; best = t; }
    }
  }
  for (const t of tags) t.el.classList.toggle('full', t === best);
  if (best) best.el.style.zIndex = '2000';
}
window.homeTags = () => tags.map((t) => `${t.code}\t${t.name}`).join('\n');

let currentRoom = null;
let pillTimer = null;
function updateRoom() {
  const r = roomAt(pos.x, pos.y);
  if (r && r !== currentRoom) {
    currentRoom = r;
    const pill = $('#roomPill'); pill.textContent = `${ROOMS.indexOf(r) + 1}  ${r.name}`; pill.classList.add('show');
    clearTimeout(pillTimer); pillTimer = setTimeout(() => pill.classList.remove('show'), 1800);
  }
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Timer();
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3(), tmp = new THREE.Vector3();
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; applyFov(); sizeMini();
}
addEventListener('resize', resize); resize();
setMode('third');

renderer.setAnimationLoop(() => {
  clock.update(); const dt = Math.min(clock.getDelta(), 0.05);
  let speed = 0;
  if (mode !== 'plan') {
    let mx = 0, my = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my -= 1;
    if (keys.has('KeyA')) mx -= 1;
    if (keys.has('KeyD')) mx += 1;
    if (keys.has('ArrowLeft')) yaw += dt * 2.2;
    if (keys.has('ArrowRight')) yaw -= dt * 2.2;
    mx += joy.x; my -= joy.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    if (mag > 0.08) {
      const run = keys.has('Space') || Math.hypot(joy.x, joy.y) > 0.92;
      speed = (run ? 2.6 : 1.4) * mag;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const dx = (fx * my + rx * mx) / (Math.hypot(mx, my) || 1), dz = (fz * my + rz * mx) / (Math.hypot(mx, my) || 1);
      const before = pos.clone();
      pos.x += dx * speed * dt; pos.y += dz * speed * dt;
      collide(pos);
      speed = before.distanceTo(pos) / dt;
      if (mode === 'third') {
        const want = Math.atan2(-dx, -dz);
        let d = want - heading; d = Math.atan2(Math.sin(d), Math.cos(d));
        heading += d * Math.min(1, dt * 10);
      }
      hideHint();
    }
    if (mode === 'first') heading = yaw;
  }
  person.position.set(pos.x, 0, pos.y);
  person.rotation.y = heading;
  person.userData.update(speed, dt);
  updateRoom();

  if (mode === 'plan') {
    orbit.update();
  } else if (mode === 'first') {
    camera.position.set(pos.x, 1.58, pos.y);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  } else {
    camTarget.set(pos.x, 1.45, pos.y);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    camWant.set(Math.sin(yaw) * cp, -sp, Math.cos(yaw) * cp).normalize();
    ray.set(camTarget, camWant); ray.far = dist + 0.2;
    const hit = ray.intersectObjects(raycastTargets, false)[0];
    const d = hit ? Math.max(0.35, hit.distance - 0.18) : dist;
    tmp.copy(camTarget).addScaledVector(camWant, d);
    tmp.y = THREE.MathUtils.clamp(tmp.y, 0.25, CEIL * MM - 0.12);
    camera.position.copy(tmp);
    camera.lookAt(camTarget);
    person.visible = d > 0.6;
  }

  if (mode === 'plan') {
    for (const L of labels) {
      tmp.copy(L.v).project(camera);
      const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
      L.el.style.display = vis ? '' : 'none';
      if (vis) L.el.style.transform = `translate(-50%,-50%) translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px, ${(-tmp.y * 0.5 + 0.5) * innerHeight}px)`;
    }
  }
  animateOpenables(dt);
  updateAim();
  updateTags();
  drawMini();
  renderer.render(scene, camera);
});

// handy from the browser console: home.go('kitchen'), home.view('plan')
window.home = {
  go: (id) => { const r = ROOMS.find((q) => q.id === id); if (r?.spawn) teleport(r.spawn[0] * MM, r.spawn[1] * MM, THREE.MathUtils.degToRad(-r.spawn[2])); },
  at: (x, y, facing = 0, p = -0.1) => { teleport(x * MM, y * MM, THREE.MathUtils.degToRad(-facing)); pitch = p; },
  view: (m) => setMode(m),
};
