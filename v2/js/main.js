import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CEIL, WALLS, ROOMS, OUTLINE, POLE_HOLDERS, START, FLOOR_OPTIONS, FLOOR_SLOTS, CABINET_OPTIONS, PAINT_OPTIONS, MATERIAL_SLOTS, HATCH_SLOTS } from './plan.js';

const $ = (s) => document.querySelector(s);
const MM = 0.001;
const RADIUS = 0.22;
const RISE = 0.025;   // the kitchen floor sits 25 mm above the dining room
const SKIRT_ROOMS = new Set(['dining', 'living', 'master', 'bed2', 'bed3']);
const CORNICE_ROOMS = new Set(['dining', 'living']);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------- renderer + scene
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.75 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;   // the flat is static: re-render shadows only when something moves
let needRender = 3;                      // render-on-demand: frames still to draw
function invalidate(shadows = false) { needRender = Math.max(needRender, 3); if (shadows) renderer.shadowMap.needsUpdate = true; }
renderer.toneMapping = THREE.AgXToneMapping;
let exposure = 0.8;
try { exposure = Number(localStorage.getItem('home3d.exposure')) || exposure; } catch { /* ignore */ }
renderer.toneMappingExposure = exposure;

const scene = new THREE.Scene();
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#7fb0de'); grd.addColorStop(0.42, '#cfe1ef'); grd.addColorStop(0.5, '#eef2f2');
  grd.addColorStop(0.53, '#b9c4b0'); grd.addColorStop(1, '#8e9c86');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const sky = new THREE.CanvasTexture(c); sky.colorSpace = THREE.SRGBColorSpace; sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
}
scene.fog = new THREE.Fog('#c9dbe6', 30, 90);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
const CENTER = new THREE.Vector3(5.8, 0, 6.8);

scene.add(new THREE.HemisphereLight('#ffffff', '#cfc6b8', 0.8));
const sun = new THREE.DirectionalLight('#fff3df', 2.2);
sun.position.copy(CENTER).add(new THREE.Vector3(-5, 9, -8));
sun.target.position.copy(CENTER);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 4;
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

// a normal map that sinks the grout lines, so tiles catch the light like real tiles
function groutNormal(px = 256, line = 6) {
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, px, px);
  g.filter = 'blur(1.5px)'; g.strokeStyle = '#000'; g.lineWidth = line; g.strokeRect(0, 0, px, px);
  const h = g.getImageData(0, 0, px, px).data;
  const out = g.createImageData(px, px);
  const H = (x, y) => h[((((y + px) % px) * px) + ((x + px) % px)) * 4] / 255;
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 2.5, dy = (H(x, y + 1) - H(x, y - 1)) * 2.5;
    const l = Math.hypot(dx, dy, 1), i = (y * px + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  g.filter = 'none'; g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const floorMats = {};
function floorMaterial(key) {
  if (floorMats[key]) return floorMats[key];
  const o = FLOOR_OPTIONS[key];
  const map = floorTexture(o);
  map.repeat.set(1 / o.size[0], 1 / o.size[1]);
  const normalMap = groutNormal(); normalMap.repeat.copy(map.repeat);
  return (floorMats[key] = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: o.rough, metalness: 0 }));
}
const fixedFloors = {
  bedroom: (() => { const t = woodTexture(); t.repeat.set(1 / 1.6, 1 / 0.8); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }); })(),
  bath: (() => { const t = floorTexture({ base: '#6f6b65', grout: '#57534e', speck: 0.08, cloud: 0.08 }); t.repeat.set(1 / 0.3, 1 / 0.3); const n = groutNormal(); n.repeat.copy(t.repeat); return new THREE.MeshStandardMaterial({ map: t, normalMap: n, roughness: 0.8 }); })(),
  outdoor: (() => { const t = floorTexture({ base: '#a4a19b', grout: '#7d7a74', speck: 0.1, cloud: 0.05 }); t.repeat.set(1 / 0.3, 1 / 0.3); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); })(),
};

// ---------------------------------------------------------------- house shell
const M = {
  wall: new THREE.MeshStandardMaterial({ color: '#e9e6e0', roughness: 0.93 }),
  ceiling: new THREE.MeshStandardMaterial({ color: '#eeece8', roughness: 0.95, side: THREE.DoubleSide }),
  alu: new THREE.MeshStandardMaterial({ color: '#2d3034', roughness: 0.45, metalness: 0.6 }),
  silver: new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.35, metalness: 0.8 }),
  trim: new THREE.MeshStandardMaterial({ color: '#f6f5f2', roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: '#7b5a3e', roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: '#d6e6ef', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }),
  glassTeal: new THREE.MeshStandardMaterial({ color: '#4f9a99', roughness: 0.3, transparent: true, opacity: 0.55, depthWrite: false }),
  fixture: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff2dc', emissiveIntensity: 1.6 }),
  trimGrey: new THREE.MeshStandardMaterial({ color: '#b4b4b3', roughness: 0.45 }),
  skirt: new THREE.MeshStandardMaterial({ color: '#f2f1ee', roughness: 0.3 }),
  cornice: new THREE.MeshStandardMaterial({ color: '#f3f1ed', roughness: 0.85 }),
  frost: new THREE.MeshStandardMaterial({ color: '#e9eef0', roughness: 0.6, transparent: true, opacity: 0.7 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#efeeea', roughness: 0.5 }),
  chrome: new THREE.MeshStandardMaterial({ color: '#d9dadc', roughness: 0.15, metalness: 1 }),
};
const geo = { wall: [], alu: [], silver: [], trim: [], wood: [], glass: [], glassTeal: [], trimGrey: [], skirt: [], cornice: [], frost: [] };
const leafSpecs = [];
const sliderSpecs = [];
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
function addCollider(w, s0, s1, d0 = -w.t / 2, d1 = w.t / 2) {
  const sm = (s0 + s1) / 2, dm = (d0 + d1) / 2;
  colliders.push({
    x: (w.a[0] + w.ux * sm + w.nx * dm) * MM, z: (w.a[1] + w.uy * sm + w.ny * dm) * MM,
    ux: w.ux, uz: w.uy, hl: (s1 - s0) / 2 * MM, ht: (d1 - d0) / 2 * MM,
  });
}
// a recess under a window that pushes out of the wall (the bucket alcove under the kitchen window)
const alcoveSpecs = [];
function buildAlcove(w, o) {
  const A = o.alcove, t = w.t, sd = A.side;
  const horiz = Math.abs(w.ux) > Math.abs(w.uy);
  const sAt = (v) => (horiz ? (v - w.a[0]) / w.ux : (v - w.a[1]) / w.uy);
  const a0 = Math.min(sAt(A.from), sAt(A.to)), a1 = Math.max(sAt(A.from), sAt(A.to));
  const f = t / 2, back = f + A.depth, B = 100;
  const D = (x, y) => (sd > 0 ? [x, y] : [-y, -x]);   // offsets measured outward from the wall line
  // wall below the window, with the alcove cut out of it
  boxAlong(geo.wall, w, o.s0, a0, 0, o.sill, -f, f); addCollider(w, o.s0, a0);
  boxAlong(geo.wall, w, a1, o.s1, 0, o.sill, -f, f); addCollider(w, a1, o.s1);
  boxAlong(geo.wall, w, a0, a1, A.top, o.sill, -f, f);
  // the alcove: back, sides and roof, poking out of the house
  boxAlong(geo.wall, w, a0 - B, a1 + B, 0, A.top + B, ...D(back, back + B)); addCollider(w, a0 - B, a1 + B, ...D(back, back + B));
  boxAlong(geo.wall, w, a0 - B, a0, 0, A.top, ...D(f, back)); addCollider(w, a0 - B, a0, ...D(f, back));
  boxAlong(geo.wall, w, a1, a1 + B, 0, A.top, ...D(f, back)); addCollider(w, a1, a1 + B, ...D(f, back));
  boxAlong(geo.wall, w, a0 - B, a1 + B, A.top, A.top + B, ...D(f, back + 100));
  alcoveSpecs.push({ w, a0, a1, d: D(-f, back), sd, back });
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
  const solid = (s0, s1) => { boxAlong(geo.wall, w, s0, s1, 0, H, -t / 2, t / 2); addCollider(w, s0, s1); dress(w, s0, s1, true, true); };
  for (const o of ops) {
    if (o.s0 > s) solid(s, o.s0);
    if (o.sill > 0 && o.alcove) buildAlcove(w, o);
    else if (o.sill > 0) { boxAlong(geo.wall, w, o.s0, o.s1, 0, o.sill, -t / 2, t / 2); addCollider(w, o.s0, o.s1); dress(w, o.s0, o.s1, true, false); }
    if (o.head < H) { boxAlong(geo.wall, w, o.s0, o.s1, o.head, H, -t / 2, t / 2); dress(w, o.s0, o.s1, false, true); }
    openingDetail(w, o);
    s = o.s1;
  }
  if (s < L) solid(s, L);
});

// which room a wall face looks into (side +1 / -1 along the wall normal)
function faceRoom(w, s, side) {
  const d = w.t / 2 + 150;
  const x = w.a[0] + w.ux * s + w.nx * side * d, y = w.a[1] + w.uy * s + w.ny * side * d;
  return ROOMS.find((r) => inPoly(x, y, r.poly));
}
// white tile skirting in living spaces + a plaster cornice in the dining & living rooms (as in the photo)
function dress(w, s0, s1, low, high) {
  if ((w.h || CEIL) < CEIL || s1 - s0 < 20) return;
  for (const side of [1, -1]) {
    const r = faceRoom(w, (s0 + s1) / 2, side);
    if (!r) continue;
    const f = w.t / 2;
    const span = side > 0 ? [f, f + 12] : [-f - 12, -f];
    const span2 = side > 0 ? [f, f + 45] : [-f - 45, -f];
    if (low && SKIRT_ROOMS.has(r.id)) boxAlong(geo.skirt, w, s0, s1, 0, 100, span[0], span[1]);
    if (high && CORNICE_ROOMS.has(r.id)) {
      boxAlong(geo.cornice, w, s0, s1, CEIL - 70, CEIL, span2[0], span2[1]);
      boxAlong(geo.cornice, w, s0, s1, CEIL - 110, CEIL - 70, span[0], span[1] + (side > 0 ? 8 : -8) * 0);
    }
  }
}

function openingDetail(w, o) {
  const { s0, s1, sill, head } = o, t = w.t, F = 45;
  if (o.slider) {
    // telescopic glass slider: panels run on parallel tracks along the living-room face of the wall
    // and stack behind the wall at the s0 end; silver floor + head tracks span the full travel
    const n = o.slider === true ? 2 : o.slider, P = (s1 - s0) / n + 30;
    const f = t / 2, d0 = f + 10, d1 = f + 30 + n * 32;            // dining-room face (+normal side)
    boxAlong(geo.silver, w, s0 - P - 20, s1, 0, 8, d0, d1);
    boxAlong(geo.silver, w, s0 - P - 20, s1, head - 45, head, d0, d1);
    sliderSpecs.push({ w, o });
  }
  if (o.kind === 'window' || o.kind === 'hatch') {
    const fl = o.kind === 'hatch' ? geo.silver : geo.alu;
    boxAlong(fl, w, s0, s0 + F, sill, head, -30, 30);
    boxAlong(fl, w, s1 - F, s1, sill, head, -30, 30);
    boxAlong(fl, w, s0, s1, head - F, head, -30, 30);
    boxAlong(fl, w, s0, s1, sill, sill + F, -30, 30);
    const n = o.panels || 2, pw = (s1 - s0) / n;
    const gl = o.kind === 'hatch' ? geo.glassTeal : geo.glass;
    for (let k = 0; k < n; k++) {
      const a0 = s0 + k * pw, a1 = a0 + pw;
      if (k > 0) boxAlong(fl, w, a0 - 20, a0 + 20, sill, head, -30, 30);   // meeting stiles
      const d = k % 2 ? 10 : -16;                                           // sliding panes on two tracks
      boxAlong(gl, w, Math.max(a0, s0 + F), Math.min(a1, s1 - F), sill + F, head - F, d, d + 6);
    }
    boxAlong(geo.trim, w, s0 - 40, s1 + 40, sill - 20, sill, -t / 2 - 40, t / 2 + 40);
    if (o.trim) {
      const tl = o.trim === 'wood' ? geo.wood : geo.trimGrey;
      boxAlong(tl, w, s0, s0 + 22, sill, head, -t / 2 - 5, t / 2 + 5);
      boxAlong(tl, w, s1 - 22, s1, sill, head, -t / 2 - 5, t / 2 + 5);
      boxAlong(tl, w, s0, s1, head - 22, head, -t / 2 - 5, t / 2 + 5);
    }
  } else if (o.kind === 'pass') {
    // an open hole in the wall: plaster reveals and a ledge, no frame or glass
    boxAlong(geo.trim, w, s0 - 20, s1 + 20, sill - 20, sill, -t / 2 - 30, t / 2 + 30);
  } else if (o.kind === 'louvre') {
    boxAlong(geo.alu, w, s0, s0 + F, sill, head, -30, 30);
    boxAlong(geo.alu, w, s1 - F, s1, sill, head, -30, 30);
    boxAlong(geo.alu, w, s0, s1, head - F, head, -30, 30);
    boxAlong(geo.alu, w, s0, s1, sill, sill + F, -30, 30);
    const n = 6, pitch = (head - sill - 2 * F) / n;
    for (let k = 0; k < n; k++) {
      const z = sill + F + k * pitch;
      boxAlong(geo.frost, w, s0 + F, s1 - F, z + 6, z + pitch - 4, k % 2 ? -14 : -8, k % 2 ? -8 : -2);
      boxAlong(geo.alu, w, s0 + F, s0 + F + 12, z, z + pitch, -20, 20);
    }
    boxAlong(geo.trim, w, s0 - 40, s1 + 40, sill - 20, sill, -t / 2 - 40, t / 2 + 40);
  } else if (o.kind === 'door') {
    if (o.leaf !== false) leafSpecs.push({ w, o });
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
// V2: kitchen wall paint. Walls are one merged mesh shared by every room, so the shader repaints only the
// faces standing inside the kitchen's footprint (x 0.2..3.58, z 3.0..6.85, plus the window recess x 0.2..2.0, z 1.85..3.0).
const paintU = { uPaint: { value: new THREE.Color('#e9e6e0') } };
M.wall.onBeforeCompile = (sh) => {
  sh.uniforms.uPaint = paintU.uPaint;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
varying vec3 vPaintPos;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vPaintPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPaintPos;
uniform vec3 uPaint;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      { float e = 0.004; vec2 p = vPaintPos.xz;
        bool k = (p.x > 0.2 - e && p.x < 3.58 + e && p.y > 3.0 - e && p.y < 6.85 + e) || (p.x > 0.2 - e && p.x < 2.0 + e && p.y > 1.85 - e && p.y < 3.0 + e);
        if (k && vPaintPos.y > -0.01 && vPaintPos.y < 2.61) diffuseColor.rgb = uPaint; }`);
};
const wallMesh = new THREE.Mesh(mergeGeometries(geo.wall), M.wall);
wallMesh.castShadow = wallMesh.receiveShadow = true;
house.add(wallMesh);
for (const k of ['alu', 'silver', 'trim', 'wood', 'glass', 'glassTeal', 'trimGrey', 'skirt', 'cornice', 'frost']) {
  if (!geo[k].length) continue;
  const m = new THREE.Mesh(mergeGeometries(geo[k]), M[k]);
  m.castShadow = !k.startsWith('glass') && k !== 'frost'; m.receiveShadow = true;
  house.add(m);
}

// floors
const floorMeshes = [];
const outlineGeo = () => {
  const g = new THREE.ShapeGeometry(new THREE.Shape(OUTLINE.map(([x, y]) => new THREE.Vector2(x * MM, -y * MM))));
  g.rotateX(-Math.PI / 2); return g;
};
const base = new THREE.Mesh(outlineGeo(), new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.8 }));
base.position.y = -0.002; base.receiveShadow = true; house.add(base);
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
// kitchen floor is RISE higher; a threshold and a short ramp slope down into the dining room
const KITCHEN = ROOMS.find((r) => r.id === 'kitchen');
KITCHEN.mesh.position.y = RISE + 0.001;
const RAMP = { x0: 2.68, x1: 3.48, z0: 6.85, z1: 6.95, z2: 7.02 };   // short robot-vacuum wedge
const rampMesh = (() => {
  const { x0, x1, z0, z1, z2 } = RAMP, lo = 0.002;
  const P = [x0, RISE, z0, x1, RISE, z0, x1, RISE, z1, x0, RISE, z1, x0, RISE, z1, x1, RISE, z1, x1, lo, z2, x0, lo, z2];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const uv = []; for (let i = 0; i < P.length; i += 3) uv.push(P[i], -P[i + 2]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, KITCHEN.mesh.material); m.receiveShadow = true; house.add(m);
  return m;
})();
const alcoveFloors = [];
const PLINTH = 0;   // the recess floor is flush with the kitchen floor
for (const A of alcoveSpecs) {
  const { w, a0, a1, sd, back } = A;
  const pt = (s, d) => [(w.a[0] + w.ux * s + w.nx * d * sd) * MM, (w.a[1] + w.uy * s + w.ny * d * sd) * MM];
  const c = [pt(a0, -w.t / 2), pt(a1, -w.t / 2), pt(a1, back), pt(a0, back)];
  // recess floor, flush with the kitchen floor and in the same tiles
  const shape = new THREE.Shape(c.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, KITCHEN.mesh.material); m.position.y = RISE + 0.001; m.receiveShadow = true;
  house.add(m); alcoveFloors.push(m);
  // white slatted laundry baskets standing in the recess
  const plastic = new THREE.MeshStandardMaterial({ color: '#f3f2ef', roughness: 0.5 });
  const basket = (s, clothes) => {
    const [x, z] = pt(s, (back - w.t / 2) / 2 + w.t / 2 - 45);
    const g = new THREE.Group(); g.position.set(x, RISE, z); g.rotation.y = -w.ang; house.add(g);
    const L = 0.46, D = 0.34, H = 0.3, T = 0.012;
    const part = (bw, bh, bd, px, py, pz, mat = plastic) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m;
    };
    part(L, T, D, 0, T / 2, 0);                                           // base
    for (let k = 0; k < 4; k++) {                                         // slatted sides (gaps between slats)
      const y = 0.03 + k * 0.065, h = 0.04;
      part(L, h, T, 0, y + h / 2, D / 2 - T / 2); part(L, h, T, 0, y + h / 2, -D / 2 + T / 2);
      part(T, h, D, L / 2 - T / 2, y + h / 2, 0); part(T, h, D, -L / 2 + T / 2, y + h / 2, 0);
    }
    for (const px of [-L / 2 + 0.02, L / 2 - 0.02]) for (const pz of [-D / 2 + 0.02, D / 2 - 0.02]) part(0.03, H, 0.03, px, H / 2, pz);   // corner posts
    part(L + 0.02, 0.025, 0.03, 0, H - 0.012, D / 2 - 0.01); part(L + 0.02, 0.025, 0.03, 0, H - 0.012, -D / 2 + 0.01);   // rim
    part(0.03, 0.025, D, L / 2 - 0.01, H - 0.012, 0); part(0.03, 0.025, D, -L / 2 + 0.01, H - 0.012, 0);
    if (clothes) {                                                        // a pile of folded clothes
      const cols = ['#8fa8c7', '#e8e1d5', '#6d7a8c'];
      cols.forEach((c, i) => part(L - 0.08, 0.05, D - 0.08, (i - 1) * 0.015, 0.05 + i * 0.05, (i % 2) * 0.01,
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })));
    }
  };
  basket(a0 + 1000, true); basket(a0 + 1520, false);
}
function floorY(x, z) {
  if (x > RAMP.x0 - 0.05 && x < RAMP.x1 + 0.05 && z > RAMP.z0 - 0.02 && z < RAMP.z2) {
    return z <= RAMP.z1 ? RISE : RISE * (RAMP.z2 - z) / (RAMP.z2 - RAMP.z1);
  }
  if (inPoly(x / MM, z / MM, KITCHEN.poly)) return RISE;
  return 0;
}

const ceiling = new THREE.Mesh(outlineGeo(), M.ceiling);
ceiling.position.y = CEIL * MM + 0.01; house.add(ceiling);

// clothes-pole holders: short steel tubes angled up out of the wall below the kitchen window
// dark grey diatomite (absorbent stone) mat on the floor just outside the toilet door
{
  const t = floorTexture({ base: '#4a4b4d', grout: '#4a4b4d', speck: 0.07, cloud: 0.06 }); t.repeat.set(2, 2);
  const mat = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.009, 0.6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
  mat.position.set(1.78, RISE + 0.0045, 2.5); mat.receiveShadow = true; house.add(mat);
}
const poleMat = new THREE.MeshStandardMaterial({ color: '#d8d6cf', roughness: 0.4, metalness: 0.7 });
for (const [x, y, z] of POLE_HOLDERS) {
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.3, metalness: 0.9, side: THREE.DoubleSide }));
  tube.geometry.translate(0, 0.1, 0);
  tube.rotation.x = -(Math.PI / 2 - 0.35);   // points north (outwards), tilted 20 degrees up
  tube.position.set(x * MM, z * MM + RISE, y * MM);
  tube.castShadow = true; house.add(tube);
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 24), tube.material);
  flange.rotation.x = Math.PI / 2; flange.position.set(x * MM, z * MM + RISE, y * MM - 0.006); house.add(flange);
  // a long clothes pole resting in each holder, sticking out over the drop
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 2.6, 12), poleMat);
  pole.geometry.translate(0, 1.25, 0);
  pole.rotation.x = tube.rotation.x; pole.position.copy(tube.position); pole.castShadow = true; house.add(pole);
}
ceiling.castShadow = true;   // sunlight only gets in through the windows
const ceilingThings = [ceiling];

// lights for rooms without modelled fixtures
// Lights are pooled: a few real lights follow you to the nearest fixtures, instead of every fixture
// in the flat lighting every pixel. The light count never changes, so shaders never recompile.
const fixtures = [];             // ceiling-light positions (world)
const POINT_POOL = 3;
const pointPool = Array.from({ length: POINT_POOL }, () => {
  const l = new THREE.PointLight('#fff1dc', 0, 7, 1.6); scene.add(l); return l;
});
function roomLight(x, z) {
  const fx = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 32), M.fixture);
  fx.position.set(x, CEIL * MM - 0.03, z); house.add(fx); ceilingThings.push(fx);
  fixtures.push(new THREE.Vector3(x, CEIL * MM - 0.2, z));
}
for (const room of ROOMS) for (const [x, y] of room.lights || []) roomLight(x * MM, y * MM);

// ---------------------------------------------------------------- daylight through the windows
RectAreaLightUniformsLib.init();
const daylightSpots = [];        // candidate windows; a small pool of area lights is placed in the nearest ones
const DAY_POOL = isTouch ? 0 : 2;
const dayPool = Array.from({ length: DAY_POOL }, () => {
  const l = new THREE.RectAreaLight('#e4eef8', 0, 1, 1); scene.add(l); return l;
});
{
  const lit = new Set(['kitchen', 'living', 'master', 'bed2', 'bed3']);
  for (const w of WALLS) for (const o of w.openings || []) {
    if (o.kind !== 'window') continue;
    const horiz = Math.abs(w.ux) > Math.abs(w.uy);
    const sAt = (v) => (horiz ? (v - w.a[0]) / w.ux : (v - w.a[1]) / w.uy);
    const sm = (sAt(o.from) + sAt(o.to)) / 2;
    for (const side of [1, -1]) {
      const r = faceRoom(w, sm, side);
      if (!r || !lit.has(r.id)) continue;
      const d = w.t / 2 + 20;
      const x = (w.a[0] + w.ux * sm + w.nx * side * d) * MM, z = (w.a[1] + w.uy * sm + w.ny * side * d) * MM;
      const y = (o.sill + o.head) / 2 * MM + (r.id === 'kitchen' ? RISE : 0);
      daylightSpots.push({ room: r, p: new THREE.Vector3(x, y, z), look: new THREE.Vector3(x + w.nx * side, y, z + w.ny * side),
        w: Math.abs(o.to - o.from) * MM, h: (o.head - o.sill) * MM });
      break;
    }
  }
}

// ---------------------------------------------------------------- under-cabinet LED strips (real light on the worktops)
const ledLights = [], ledMats = [];
function ledStrip(x, y, z, w, d, power = 110) {
  const l = new THREE.RectAreaLight('#ffd6a0', power, w, d);
  l.position.set(x, y, z); l.rotation.x = -Math.PI / 2; scene.add(l);
  ledLights.push(l);
}
// tri-colour LED strips: Warm (yellow) / Natural / Cool (white)
const LED_TEMPS = [
  { name: 'Warm', color: '#ffb35c' },
  { name: 'Natural', color: '#ffe0b5' },
  { name: 'Cool', color: '#e6efff' },
];
let ledIdx = 1;
const LED_KEY = 'home3d.v2.led';   // V2 has its own strip-light setting, default Natural (4000K)
try { const s = localStorage.getItem(LED_KEY); const v = Number(s); if (s !== null && v >= 0 && v < 3) ledIdx = v; } catch { /* ignore */ }
function applyLed() {
  const t = LED_TEMPS[ledIdx];
  for (const l of ledLights) l.color.set(t.color);
  for (const m of ledMats) { m.emissive.set(t.color); m.color.set(t.color); }
  const b = document.querySelector('#btnLed');
  if (b) b.textContent = `Strip light: ${t.name}`;
  try { localStorage.setItem(LED_KEY, String(ledIdx)); } catch { /* ignore */ }
  invalidate();
}
document.querySelector('#btnLed')?.addEventListener('click', () => { ledIdx = (ledIdx + 1) % LED_TEMPS.length; applyLed(); });
ledStrip(0.52, 1.583 + RISE, (3.431 + 6.85) / 2, 0.04, 6.85 - 3.431);   // west run, over hob and prep space
ledStrip(0.52, 1.583 + RISE, (2.413 + 3.431) / 2, 0.04, 1.0);           // over the sink
ledStrip(2.79, 1.923 + RISE, 3.53, 1.5, 0.04, 40);                      // niche top (softer, so the laminate reads true)
ledStrip(2.79, 1.381 + RISE, 3.27, 1.5, 0.04, 22);                      // under the floating shelf

// ---------------------------------------------------------------- furniture from Blender
const furniture = new THREE.Group(); scene.add(furniture);
const cabinetMats = [];
const baseMats = [];   // V2 two-tone: fronts below the worktop
const raycastTargets = [wallMesh];
const manager = new THREE.LoadingManager();
manager.onProgress = (_u, done, total) => { $('#loadbar').style.width = `${(done / total) * 100}%`; };
manager.onLoad = () => { $('#loading').classList.add('done'); setTimeout(() => $('#loading').remove(), 600); buildTags(); setupGlass(); applyMaterialSlots(); mergeStatic(); placeLights(); invalidate(true); loadedAt = performance.now(); };
const loader = new GLTFLoader(manager);
loader.setRequestHeader({ 'Cache-Control': 'no-cache' });   // always revalidate models, so edits show up straight away
for (const file of ['models/kitchen.glb', 'models/dining.glb', 'models/bath.glb']) {
  loader.load(file, (gltf) => {
    if (file.includes('kitchen')) gltf.scene.position.y = RISE;
    furniture.add(gltf.scene);
    gltf.scene.updateMatrixWorld(true);
    for (const node of [...gltf.scene.children]) {
      node.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        raycastTargets.push(o);
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if (m.name === 'Cabinet white' && !cabinetMats.includes(m)) cabinetMats.push(m);
        for (const m of mats) if (m.name === 'Cabinet base' && !baseMats.includes(m)) baseMats.push(m);
        for (const m of mats) if (m.name === 'LED strip' && !ledMats.includes(m)) ledMats.push(m);
      });
      if (node.userData.kind) registerOpenable(node);
      if (node.name.startsWith('obs_')) {
        const b = new THREE.Box3().setFromObject(node);
        obstacles.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z });
      }
      if (node.name.startsWith('ceil_light')) {
        ceilingThings.push(node);
        const p = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
        fixtures.push(new THREE.Vector3(p.x, CEIL * MM - 0.2, p.z));
      }
    }
    applyFinishes();
    applyLed();
  }, undefined, (e) => console.error('load failed', file, e));
}

// ---------------------------------------------------------------- static batching
// Everything that never moves (carcasses, worktops, appliances, tiles...) is merged into one mesh per
// material: a few dozen draw calls instead of hundreds. Doors, drawers and ceiling lights stay separate.
function mergeStatic() {
  furniture.updateMatrixWorld(true);
  const groups = new Map(), originals = [];
  furniture.traverse((o) => {
    if (!o.isMesh) return;
    let p = o, skip = false;
    while (p && p !== furniture) { if (p.userData.kind || /^ceil_light/.test(p.name)) { skip = true; break; } p = p.parent; }
    if (skip || Array.isArray(o.material)) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const key = o.material.uuid;
    if (!groups.has(key)) groups.set(key, { mat: o.material, geos: [] });
    groups.get(key).geos.push(g); originals.push(o);
  });
  const batch = new THREE.Group(); batch.name = 'static-batch'; scene.add(batch);
  let ok = 0;
  for (const { mat, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.castShadow = m.receiveShadow = true;
    batch.add(m); raycastTargets.push(m); ok++;
  }
  if (!ok) { scene.remove(batch); return; }
  for (const o of originals) {
    o.parent.remove(o);
    const i = raycastTargets.indexOf(o); if (i >= 0) raycastTargets.splice(i, 1);
  }
}

// ---------------------------------------------------------------- crystal tempered-glass backsplash (1G)
// A one-off reflection snapshot of the kitchen, so the glass mirrors the room like the real thing.
const glassMeshes = [];
function setupGlass() {
  furniture.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => m.name === 'Grey glass')) glassMeshes.push(o);
  });
  if (!glassMeshes.length) return;
  const rt = new THREE.WebGLCubeRenderTarget(isTouch ? 128 : 256, { type: THREE.HalfFloatType });
  const cube = new THREE.CubeCamera(0.05, 30, rt);
  cube.position.set(1.4, 1.3 + RISE, 4.6);
  scene.add(cube);
  const crystal = new THREE.MeshPhysicalMaterial({
    name: 'Crystal glass', color: '#cdd2d6', roughness: 0.02, metalness: 0.25, reflectivity: 1,
    clearcoat: 1, clearcoatRoughness: 0.01, envMap: rt.texture, envMapIntensity: 1.9,
  });
  for (const o of glassMeshes) {
    o.material = Array.isArray(o.material) ? o.material.map((m) => (m.name === 'Grey glass' ? crystal : m)) : crystal;
  }
  person.visible = false;
  cube.update(renderer, scene);
  person.visible = mode === 'plan';
}

// ---------------------------------------------------------------- finishes
const FINISH_KEY = 'home3d.v2.finishes';   // V2 keeps its own finish choices
let finishes = { kitchen: FLOOR_SLOTS.kitchen.default, living: FLOOR_SLOTS.living.default, cabinets: 'twoTone', paint: 'coolGrey' };
for (const [k, slot] of Object.entries(MATERIAL_SLOTS)) finishes[k] = slot.default;
for (const [k, slot] of Object.entries(HATCH_SLOTS)) finishes['hatch_' + k] = slot.default;
try { Object.assign(finishes, JSON.parse(localStorage.getItem(FINISH_KEY) || '{}')); } catch { /* private mode */ }
const texLoader = new THREE.TextureLoader();
let oakMap = null;
function applyFinishes() {
  for (const room of ROOMS) {
    const slot = FLOOR_SLOTS[room.floor];
    if (slot && FLOOR_OPTIONS[finishes[room.floor]]) room.mesh.material = floorMaterial(finishes[room.floor]);
  }
  invalidate(true);
  rampMesh.material = KITCHEN.mesh.material;
  for (const m of alcoveFloors) m.material = KITCHEN.mesh.material;
  const c = CABINET_OPTIONS[finishes.cabinets] || CABINET_OPTIONS.twoTone;
  paintU.uPaint.value.set((PAINT_OPTIONS[finishes.paint] || PAINT_OPTIONS.coolGrey).color);
  if (c.map && !oakMap) {
    oakMap = texLoader.load(c.map); oakMap.colorSpace = THREE.SRGBColorSpace;
    oakMap.wrapS = oakMap.wrapT = THREE.RepeatWrapping; oakMap.flipY = false;
  }
  for (const m of cabinetMats) {
    m.color.set(c.color); m.map = c.map ? oakMap : null; m.needsUpdate = true;
  }
  for (const m of baseMats) {
    m.color.set(c.base || c.color); m.map = c.map ? oakMap : null; m.needsUpdate = true;
  }
  applyMaterialSlots();
  buildHatch();
  try { localStorage.setItem(FINISH_KEY, JSON.stringify(finishes)); } catch { /* ignore */ }
}

// V2 material slots: recolour every material with the slot's name (merged meshes share the same material objects)
const matOrig = new WeakMap();
function applyMaterialSlots() {
  const want = new Map();
  for (const [k, slot] of Object.entries(MATERIAL_SLOTS)) want.set(slot.mat, slot.options[finishes[k]] || slot.options[slot.default]);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const opt = want.get(m.name);
      if (!opt) continue;
      if (!matOrig.has(m)) matOrig.set(m, { color: m.color.clone(), map: m.map, roughness: m.roughness, metalness: m.metalness });
      const b = matOrig.get(m);
      if (opt.keep) { m.color.copy(b.color); m.map = b.map; m.roughness = b.roughness; m.metalness = b.metalness; }
      else { m.color.set(opt.color); m.map = null; m.roughness = opt.rough ?? b.roughness; m.metalness = opt.metal ?? b.metalness; }
      m.needsUpdate = true;
    }
  });
  invalidate(true);
}

// V2 hatch between kitchen and dining: glass, frame lining and a stone ledge, built from the 'pass' opening.
// Lives in its own group outside the furniture, so part codes stay the same as V1.
const hatchGroup = new THREE.Group(); scene.add(hatchGroup);
// the sliding pane is one openable that survives rebuilds (click the glass to slide it)
const hatchSlide = { kind: 'hatch', amt: 0, target: 0, panes: [], travel: 0,
  apply() { for (const g of this.panes) g.position.x = this.travel * this.amt; } };
const hatchMats = {
  white: new THREE.MeshStandardMaterial({ color: '#eeeeeb', roughness: 0.5 }),
  grey: new THREE.MeshStandardMaterial({ color: '#b4b7b9', roughness: 0.5 }),
  alu: new THREE.MeshStandardMaterial({ color: '#8d9195', roughness: 0.35, metalness: 0.8 }),
  clear: new THREE.MeshPhysicalMaterial({ color: '#dfe9ec', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false }),
  frosted: new THREE.MeshStandardMaterial({ color: '#eef2f3', roughness: 0.9, transparent: true, opacity: 0.84, depthWrite: false }),
  flutedBack: new THREE.MeshStandardMaterial({ color: '#e3ebee', roughness: 0.3, transparent: true, opacity: 0.32, depthWrite: false }),
  ribs: new THREE.MeshStandardMaterial({ color: '#f1f5f6', roughness: 0.25, transparent: true, opacity: 0.55, depthWrite: false }),
  stoneFallback: new THREE.MeshStandardMaterial({ color: '#e6e3de', roughness: 0.32 }),
};
function buildHatch() {
  for (const c of [...hatchGroup.children]) { hatchGroup.remove(c); c.traverse((m) => m.geometry?.dispose()); }
  for (let i = raycastTargets.length - 1; i >= 0; i--) if (raycastTargets[i].userData.hatchPart) raycastTargets.splice(i, 1);
  const w = WALLS.find((q) => (q.openings || []).some((o) => o.kind === 'pass'));
  const o = w?.openings.find((q) => q.kind === 'pass');
  if (!o || w.a[1] !== w.b[1]) return;                       // horizontal wall only (kitchen | dining)
  const glass = finishes.hatch_glass, frame = finishes.hatch_frame, ledge = finishes.hatch_ledge === 'stone';
  const X0 = Math.min(o.from, o.to), X1 = Math.max(o.from, o.to), Z0 = o.sill, Z1 = o.head;
  const YK = w.a[1] - w.t / 2, YD = w.a[1] + w.t / 2;      // kitchen face (north), dining face (south)
  const box = (x0, x1, y0, y1, z0, z1, mat, shadow = true, parent = hatchGroup) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * MM, (z1 - z0) * MM, (y1 - y0) * MM), mat);
    m.position.set((x0 + x1) / 2 * MM, (z0 + z1) / 2 * MM, (y0 + y1) / 2 * MM);
    m.castShadow = m.receiveShadow = shadow; parent.add(m); return m;
  };
  // ledge: a worktop-stone slab through the opening, 180 mm proud on the dining side (covers the V1 plaster sill)
  let bottom = Z0;
  if (ledge) {
    let stone = null;
    furniture.traverse((n) => { if (!stone && n.isMesh) for (const m of [].concat(n.material)) if (m.name === 'Sintered stone') stone = m; });
    box(X0 - 60, X1 + 60, YK - 35, YD + 180, Z0 - 22, Z0 + 8, stone || hatchMats.stoneFallback);
    bottom = Z0 + 8;
  }
  // frame: lining on the reveals (laminate 15 mm, or aluminium 3 mm with 12 mm lips on both faces)
  let f = 0;
  if (frame === 'white' || frame === 'grey') {
    f = 15; const m = hatchMats[frame];
    box(X0, X0 + f, YK - 2, YD + 2, bottom, Z1, m); box(X1 - f, X1, YK - 2, YD + 2, bottom, Z1, m);
    box(X0, X1, YK - 2, YD + 2, Z1 - f, Z1, m);
    if (!ledge) { box(X0, X1, YK - 2, YD + 2, Z0, Z0 + f, m); bottom = Z0 + f; }
  } else if (frame === 'alu') {
    f = 3; const m = hatchMats.alu;
    box(X0, X0 + f, YK, YD, bottom, Z1, m); box(X1 - f, X1, YK, YD, bottom, Z1, m); box(X0, X1, YK, YD, Z1 - f, Z1, m);
    const low = ledge ? bottom : Z0 - 12;
    for (const [y0, y1] of [[YK - 3, YK], [YD, YD + 3]]) {                       // angle lips on both wall faces
      box(X0 - 12, X0 + f, y0, y1, low, Z1 + 12, m); box(X1 - f, X1 + 12, y0, y1, low, Z1 + 12, m);
      box(X0 - 12, X1 + 12, y0, y1, Z1 - f, Z1 + 12, m);
      if (!ledge) box(X0 - 12, X1 + 12, y0, y1, Z0 - 12, Z0 + f, m);
    }
    if (!ledge) { box(X0, X1, YK, YD, Z0, Z0 + f, m); bottom = Z0 + f; }
  }
  // a glass sheet of the chosen type between x0..x1, z0..z1, centred on yc (added to parent)
  const glassSheet = (x0, x1, z0, z1, yc, parent) => {
    const pane = (mat) => box(x0, x1, yc - 3, yc + 3, z0, z1, mat, false, parent);
    if (glass === 'clear') return [pane(hatchMats.clear)];
    if (glass === 'frosted') return [pane(hatchMats.frosted)];
    const ribs = [], r = 9, h = (z1 - z0) * MM;
    for (let x = x0 + r; x <= x1 - r + 0.1; x += 2 * r) {
      for (const side of [-1, 1]) {   // half-round reeds on both faces
        const g = new THREE.CylinderGeometry(r * MM, r * MM, h, 10, 1, false, side > 0 ? 0 : Math.PI, Math.PI);
        g.translate(x * MM, (z0 + z1) / 2 * MM, (yc + side * 3) * MM);
        ribs.push(g);
      }
    }
    const rm = new THREE.Mesh(mergeGeometries(ribs), hatchMats.ribs); parent.add(rm);
    return [pane(hatchMats.flutedBack), rm];
  };
  hatchSlide.panes = [];
  if (glass !== 'open') {
    const gx0 = X0 + f, gx1 = X1 - f, gz0 = bottom, gz1 = Z1 - f, yc = w.a[1];
    if (finishes.hatch_opens === 'fixed') {
      // one fixed sheet in a slim aluminium channel at the middle of the wall
      const c = 12;
      box(gx0, gx1, yc - 10, yc + 10, gz0, gz0 + c, hatchMats.alu); box(gx0, gx1, yc - 10, yc + 10, gz1 - c, gz1, hatchMats.alu);
      box(gx0, gx0 + c, yc - 10, yc + 10, gz0, gz1, hatchMats.alu); box(gx1 - c, gx1, yc - 10, yc + 10, gz0, gz1, hatchMats.alu);
      glassSheet(gx0 + c, gx1 - c, gz0 + c, gz1 - c, yc, hatchGroup);
    } else {
      // sliding pair in a double aluminium track: the west pane (kitchen-side track) slides east behind the east pane
      const c = 15, j = 10;
      box(gx0, gx1, yc - 22, yc + 22, gz0, gz0 + c, hatchMats.alu); box(gx0, gx1, yc - 22, yc + 22, gz1 - c, gz1, hatchMats.alu);
      box(gx0, gx0 + j, yc - 22, yc + 22, gz0, gz1, hatchMats.alu); box(gx1 - j, gx1, yc - 22, yc + 22, gz0, gz1, hatchMats.alu);
      const ix0 = gx0 + j, ix1 = gx1 - j, PW = (ix1 - ix0) / 2 + 15, pz0 = gz0 + 6, pz1 = gz1 - 6, s = 18;
      const pane = (px0, track, moving) => {
        const g = new THREE.Group(); hatchGroup.add(g);
        const y = yc + track * 11, px1 = px0 + PW;
        const parts = [
          box(px0, px0 + s, y - 8, y + 8, pz0, pz1, hatchMats.alu, true, g), box(px1 - s, px1, y - 8, y + 8, pz0, pz1, hatchMats.alu, true, g),
          box(px0, px1, y - 8, y + 8, pz0, pz0 + s, hatchMats.alu, true, g), box(px0, px1, y - 8, y + 8, pz1 - s, pz1, hatchMats.alu, true, g),
          ...glassSheet(px0 + s, px1 - s, pz0 + s, pz1 - s, y, g),
        ];
        if (moving) {   // finger pulls on both faces of the lead stile
          const zm = (pz0 + pz1) / 2;
          parts.push(box(px0 + 4, px0 + 14, y - 16, y - 8, zm - 60, zm + 60, hatchMats.alu, false, g));
          parts.push(box(px0 + 4, px0 + 14, y + 8, y + 16, zm - 60, zm + 60, hatchMats.alu, false, g));
        }
        for (const m of parts) { m.userData.openable = hatchSlide; m.userData.hatchPart = true; raycastTargets.push(m); }
        return g;
      };
      pane(ix1 - PW, 1, false);                              // east pane, dining-side track, stays put
      hatchSlide.panes = [pane(ix0, -1, true)];              // west pane, kitchen-side track, slides
      hatchSlide.travel = (ix1 - ix0 - PW) * MM;
      hatchSlide.apply();
    }
  }
  invalidate(true);
}

// ---------------------------------------------------------------- person + movement
// you are a 'ghost': no body in first person, just an orange marker in plan view
const person = new THREE.Group();
{
  const gm = new THREE.MeshStandardMaterial({ color: '#d65c28', transparent: true, opacity: 0.75, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.1, 6, 16), gm); body.position.y = 0.75; person.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 16), gm); nose.rotation.x = -Math.PI / 2; nose.position.set(0, 1.2, -0.3); person.add(nose);
}
scene.add(person);
const pos = new THREE.Vector2(START.x * MM, START.y * MM);  // x, z
let heading = THREE.MathUtils.degToRad(-START.facing);       // rotation.y; 0 faces north (-z)
let yaw = heading, pitch = -0.12, dist = isTouch ? 2.8 : 2.3;
let mode = 'first';   // third | first | plan
const keys = new Set();
const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
// tap-to-walk (phones): tap the floor, a wall or a cabinet and you glide there; an orange ring marks the spot
const walkGoal = { on: false, x: 0, z: 0, stuck: 0, t: 0 };
const walkRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.21, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: '#d65c28', transparent: true, opacity: 0.9, depthWrite: false }));
walkRing.visible = false; walkRing.renderOrder = 5; scene.add(walkRing);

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
  if (e.code === 'KeyF') toggleFull();
  if (e.code === 'KeyE') interactAt(innerWidth / 2, innerHeight / 2);
  if (e.code === 'KeyV') setMode(mode === 'plan' ? 'first' : 'plan');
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
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already locked */ }
  // the move pad only reacts to touches on (or just around) the pad itself; everywhere else is look / tap
  const pad = $('#joy').getBoundingClientRect(), pcx = pad.left + pad.width / 2, pcy = pad.top + pad.height / 2;
  const onPad = e.pointerType !== 'mouse' && pad.width > 0 && Math.hypot(e.clientX - pcx, e.clientY - pcy) < pad.width / 2 + 22;
  if (onPad && joy.id === null) {
    joy.id = e.pointerId; joy.ox = pcx; joy.oy = pcy; joy.x = joy.y = 0;
    endWalk(); $('#joy').classList.add('on'); moveKnob(e.clientX, e.clientY);
  } else {
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (looks.size === 2) { const [a, b] = [...looks.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom }; }
  }
});
function moveKnob(x, y) {
  const R = 40; let dx = x - joy.ox, dy = y - joy.oy;
  const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
  joy.x = dx / R; joy.y = dy / R;
  $('#knob').style.transform = `translate(${dx}px, ${dy}px)`;
}
canvas.addEventListener('pointermove', (e) => {
  if (mode === 'plan') return;
  if (e.pointerId === joy.id) { moveKnob(e.clientX, e.clientY); return; }
  const l = looks.get(e.pointerId); if (!l) return;
  if (looks.size === 2 && pinch) {
    l.x = e.clientX; l.y = e.clientY;
    const [a, b] = [...looks.values()];
    zoom = THREE.MathUtils.clamp(pinch.zoom * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.35, 1.35);
    applyFov();
    return;
  }
  if (e.pointerType === 'mouse') {
    yaw -= (e.clientX - l.x) * 0.0042;
    pitch = THREE.MathUtils.clamp(pitch - (e.clientY - l.y) * 0.0042, -1.45, 1.35);
  } else {
    // touch: drag the picture itself, like a street-view photo; the spot under the finger stays under it
    const s = THREE.MathUtils.degToRad(camera.fov) / innerHeight;
    yaw += (e.clientX - l.x) * s;
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - l.y) * s, -1.45, 1.35);
  }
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
  else if (isTap && !wasJoy && e.pointerType !== 'mouse' && !interactAt(e.clientX, e.clientY)) walkTo(e.clientX, e.clientY);
});
canvas.addEventListener('pointercancel', endPointer);
let zoom = 1;   // 1 = normal lens; <1 zooms in, >1 widens
canvas.addEventListener('wheel', (e) => {
  if (mode === 'plan') return;
  zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.0012), 0.35, 1.35);
  applyFov(); e.preventDefault();
}, { passive: false });

const ray = new THREE.Raycaster();

// ---------------------------------------------------------------- doors & drawers
const openables = [];
function registerOpenable(node) {
  const u = node.userData;
  const o = { node, kind: u.kind, nx: u.nx, nz: u.nz, amt: 0, target: 0,
              base: node.position.clone(), rot: node.rotation.y,
              sign: u.kind === 'door' ? -Math.sign(u.tx * u.nz - u.tz * u.nx) || 1 : 0,
              reach: /fridge/.test(node.name) ? 0.5 : /sauce/.test(node.name) ? 0.46 : 0.42,
              swing: u.swing || 1.5 };   // ~86 degrees: clears neighbouring doors, drawers and walls
  node.traverse((m) => { if (m.isMesh) m.userData.openable = o; });
  openables.push(o);
  if (u.start_open) { o.target = 1; o.amt = 0.999; }
}
// interior door leaves, standing open into the bedroom / bathroom side; click to close
// tri-fold door: three panels that fold and stack at one jamb ('right' as seen from the kitchen side)
function buildTrifold(w, o) {
  const kitchenSide = faceRoom(w, (o.s0 + o.s1) / 2, 1)?.id === 'kitchen' ? 1 : -1;
  const nK = { x: w.nx * kitchenSide, y: w.ny * kitchenSide };        // points into the kitchen
  const view = { x: -nK.x, y: -nK.y };                                // looking from the kitchen into the toilet
  const rightDir = { x: -view.y, y: view.x };                         // right hand of that viewer (x east, y south)
  const atS1 = rightDir.x * w.ux + rightDir.y * w.uy > 0;
  const anchorS = (o.foldTo === 'left') === atS1 ? o.s0 + 8 : o.s1 - 8;
  const towards = anchorS < (o.s0 + o.s1) / 2 ? 1 : -1;               // along u from the anchor jamb
  const P = (o.s1 - o.s0 - 16) / 3 * MM, Hh = (o.head - 10) * MM;
  const ax = (w.a[0] + w.ux * anchorS) * MM, az = (w.a[1] + w.uy * anchorS) * MM;
  const tdir = { x: w.ux * towards, z: w.uy * towards };
  const sgn = Math.sign(tdir.x * nK.y - tdir.z * nK.x) || 1;          // fold into the toilet (away from the kitchen)
  const base = -Math.atan2(tdir.z, tdir.x);
  const g = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  g[0].position.set(ax, 0.008, az); g[0].rotation.y = base; house.add(g[0]);
  g[0].add(g[1]); g[1].position.x = P; g[1].add(g[2]); g[2].position.x = P;
  const o2 = { kind: 'fold', amt: 1, target: 1, groups: g, sgn, base };
  g.forEach((grp, i) => {
    const part = (w2, h2, d2, x, y, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), mat);
      m.position.set(x, y, 0); m.castShadow = m.receiveShadow = mat !== M.frost;
      m.userData.openable = o2; grp.add(m); raycastTargets.push(m); return m;
    };
    const F = 0.035, low = 0.9;
    part(F, Hh, 0.032, F / 2 + 0.002, Hh / 2, M.leaf);                     // stiles
    part(F, Hh, 0.032, P - F / 2 - 0.002, Hh / 2, M.leaf);
    part(P - 0.004, F, 0.032, P / 2, Hh - F / 2, M.leaf);                 // top rail
    part(P - 0.004, 0.05, 0.032, P / 2, low, M.leaf);                     // mid rail
    part(P - 2 * F, low - 0.02, 0.022, P / 2, (low - 0.02) / 2, M.leaf);  // solid lower panel
    part(P - 2 * F, Hh - low - F - 0.03, 0.022, P / 2, (Hh + low) / 2 - 0.01, M.leaf);  // solid upper panel (opaque)
    if (i === 2) {
      const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.05), M.chrome);
      hnd.position.set(P - 0.05, 1.0, 0); hnd.userData.openable = o2; grp.add(hnd);
    }
  });
  openables.push(o2);
  applyFold(o2);
}
function applyFold(o) {
  const th = o.amt * 1.48;
  o.groups[0].rotation.y = o.base + o.sgn * th;
  o.groups[1].rotation.y = -o.sgn * 2 * th;
  o.groups[2].rotation.y = o.sgn * 2 * th;
}
// telescopic glass slider: closes from right to left (seen from the dining room), and when open all
// panels stack against the dining-room face of the wall at the s0 end. Starts open; click a panel to slide it.
(function buildSliders() {
  for (const { w, o } of sliderSpecs) {
    const n = o.slider === true ? 2 : o.slider, len = o.s1 - o.s0, P = len / n + 30, Hh = o.head - 55;
    const so = { kind: 'slide', amt: 1, target: 1, panels: [], w };
    for (let k = 0; k < n; k++) {
      const g = new THREE.Group();
      g.rotation.y = -w.ang; house.add(g);
      const Pm = P * MM, Hm = Hh * MM, F = 0.04;
      const part = (bw, bh, bd, x, y, mat) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
        m.position.set(x, y, 0); m.castShadow = mat !== M.glass; m.userData.openable = so;
        g.add(m); raycastTargets.push(m);
      };
      part(F, Hm, 0.03, F / 2, Hm / 2, M.silver); part(F, Hm, 0.03, Pm - F / 2, Hm / 2, M.silver);
      part(Pm, F, 0.03, Pm / 2, Hm - F / 2, M.silver); part(Pm, 0.07, 0.03, Pm / 2, 0.035, M.silver);
      if (k === n - 1) part(0.02, 0.3, 0.05, Pm - 0.07, 1.0, M.silver);           // pull handle on the lead panel
      part(Pm - 2 * F, Hm - F - 0.07, 0.008, Pm / 2, (Hm - F + 0.07) / 2, M.glass);
      so.panels.push({
        g,
        closedS: o.s0 + (n > 1 ? k * (len - P) / (n - 1) : 0),
        openS: o.s0 - P + (k === n - 1 ? 110 : 15 + k * 6),  // lead panel's edge stays in the opening to grab
        d: w.t / 2 + 25 + k * 32,          // panels run on the dining-room side
      });
    }
    // an invisible grab strip at the stacking jamb, so the open door is easy to click shut
    const grab = new THREE.Mesh(new THREE.BoxGeometry(0.35, Hh * MM, w.t * MM + 0.16), new THREE.MeshBasicMaterial({ visible: false }));
    const gs = o.s0 + 175;
    grab.position.set((w.a[0] + w.ux * gs) * MM, Hh * MM / 2, (w.a[1] + w.uy * gs) * MM);
    grab.rotation.y = -w.ang; grab.userData.openable = so;
    house.add(grab); raycastTargets.push(grab);
    openables.push(so); applySlide(so);
  }
})();
function applySlide(o) {
  const w = o.w;
  for (const p of o.panels) {
    const sv = p.openS * o.amt + p.closedS * (1 - o.amt);
    p.g.position.set((w.a[0] + w.ux * sv + w.nx * p.d) * MM, 0.012, (w.a[1] + w.uy * sv + w.ny * p.d) * MM);
  }
}
(function buildLeaves() {
  for (const { w, o } of leafSpecs) {
    if (o.leaf === 'trifold') { buildTrifold(w, o); continue; }
    let side = 1;
    const r1 = faceRoom(w, (o.s0 + o.s1) / 2, 1), r2 = faceRoom(w, (o.s0 + o.s1) / 2, -1);
    if (r1?.id === 'living' && r2) side = -1;
    const L = (o.s1 - o.s0 - 50) * MM, Hh = (o.head - 10) * MM;   // hinge sits 35 mm off the jamb so the open leaf clears the wall
    const pivot = new THREE.Group();
    const hx = w.a[0] + w.ux * (o.s0 + 35) + w.nx * side * (w.t / 2 - 25);
    const hy = w.a[1] + w.uy * (o.s0 + 35) + w.ny * side * (w.t / 2 - 25);
    pivot.position.set(hx * MM, 0.008, hy * MM);
    pivot.rotation.y = -w.ang;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(L, Hh, 0.04), M.leaf);
    leaf.position.set(L / 2, Hh / 2, 0); leaf.castShadow = leaf.receiveShadow = true; pivot.add(leaf);
    for (const zz of [0.03, -0.03]) {
      const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), M.chrome);
      hnd.position.set(L - 0.08, 1.02, zz); pivot.add(hnd);
    }
    pivot.userData = { kind: 'door', nx: w.nx * side, nz: w.ny * side, tx: w.ux, tz: w.uy, start_open: 1, swing: 1.45 };
    house.add(pivot); raycastTargets.push(leaf);
    registerOpenable(pivot);
  }
})();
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
openables.push(hatchSlide);
function interactAt(x, y) {
  const o = openableAt(x, y);
  if (o) o.target = o.target ? 0 : 1;
  return !!o;
}
function walkTo(sx, sy) {
  if (mode === 'plan') return;
  centerV.set((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1);
  ray.setFromCamera(centerV, camera);
  const hit = ray.intersectObjects([...floorMeshes, ...raycastTargets], false)[0];
  if (!hit) return;
  const p = new THREE.Vector2(hit.point.x, hit.point.z);
  if (!floorMeshes.includes(hit.object)) {   // a wall or a cabinet: stop just in front of it
    const d = ray.ray.direction, h = Math.hypot(d.x, d.z) || 1;
    p.x -= (d.x / h) * (RADIUS + 0.15); p.y -= (d.z / h) * (RADIUS + 0.15);
  }
  const r = roomAt(p.x, p.y);
  if (!r || r.noVisit) return;
  collide(p);
  Object.assign(walkGoal, { on: true, x: p.x, z: p.y, stuck: 0, t: 0 });
  walkRing.position.set(p.x, floorY(p.x, p.y) + 0.012, p.y);
  walkRing.material.opacity = 0.9; walkRing.visible = true;
  hideHint(); invalidate();
}
function stepWalk(dt) {
  const dx = walkGoal.x - pos.x, dz = walkGoal.z - pos.y, d = Math.hypot(dx, dz);
  walkGoal.t += dt;
  if (d < 0.04 || walkGoal.t > 10) { endWalk(); return 0; }
  const step = Math.min(d, Math.min(1.5, 0.35 + d * 1.4) * dt);   // eases in to a stop
  const before = pos.clone();
  pos.x += (dx / d) * step; pos.y += (dz / d) * step;
  collide(pos);
  const moved = before.distanceTo(pos);
  walkGoal.stuck = moved < step * 0.25 ? walkGoal.stuck + 1 : 0;
  if (walkGoal.stuck > 8) endWalk();
  walkRing.material.opacity = Math.min(0.9, d * 1.6);
  invalidate();
  return moved / dt;
}
function endWalk() {
  if (!walkGoal.on && !walkRing.visible) return;
  walkGoal.on = false; walkRing.visible = false; invalidate();
}
function animateOpenables(dt) {
  for (const o of openables) {
    if (Math.abs(o.target - o.amt) < 1e-4) continue;
    invalidate(true);
    o.amt += (o.target - o.amt) * Math.min(1, dt * 7);
    const e = o.amt;
    if (o.apply) o.apply();
    else if (o.kind === 'fold') applyFold(o);
    else if (o.kind === 'slide') applySlide(o);
    else if (o.kind === 'drawer') o.node.position.set(o.base.x + o.nx * o.reach * e, o.base.y, o.base.z + o.nz * o.reach * e);
    else o.node.rotation.y = o.rot + o.sign * o.swing * e;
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
let lastWalkMode = 'first';
function setMode(m) {
  mode = m;
  if (m === 'plan') endWalk();
  if (m === 'plan' && locked()) document.exitPointerLock();
  if (m !== 'plan') lastWalkMode = m;
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  orbit.enabled = m === 'plan';
  invalidate(true);
  for (const o of ceilingThings) o.visible = m !== 'plan';
  person.visible = m === 'plan';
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
  const f = portrait ? base + 22 : base;
  camera.fov = mode === 'plan' ? f : THREE.MathUtils.clamp(f * zoom, 22, 100);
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
        if (o.grout) chip.style.background = `linear-gradient(135deg, ${o.base} 0 70%, ${o.grout} 70% 74%, ${o.base} 74%)`;
        else if (o.map) chip.style.background = 'url(textures/oak.jpg) center/cover';
        else if (o.base) chip.style.background = `linear-gradient(${o.color} 0 50%, ${o.base} 50%)`;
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
    for (const [k, slot] of Object.entries(MATERIAL_SLOTS)) {
      group(slot.label, Object.entries(slot.options), finishes[k], (v) => { finishes[k] = v; applyFinishes(); });
    }
    group('Kitchen wall paint', Object.entries(PAINT_OPTIONS), finishes.paint, (k) => { finishes.paint = k; applyFinishes(); });
    for (const [k, slot] of Object.entries(HATCH_SLOTS)) {
      group(slot.label, Object.entries(slot.options), finishes['hatch_' + k], (v) => { finishes['hatch_' + k] = v; applyFinishes(); });
    }
    const hb = document.createElement('h3'); hb.textContent = 'Brightness'; body.append(hb);
    const rng = document.createElement('input'); rng.type = 'range'; rng.id = 'bright'; rng.min = '0.4'; rng.max = '1.4'; rng.step = '0.05';
    rng.value = String(exposure); rng.className = 'bright';
    rng.oninput = () => { exposure = Number(rng.value); renderer.toneMappingExposure = exposure; invalidate(); try { localStorage.setItem('home3d.exposure', String(exposure)); } catch { /* ignore */ } };
    body.append(rng);
    const lab = document.createElement('label'); lab.className = 'check';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'aoToggle'; cb.checked = aoOn;
    cb.onchange = () => { aoOn = cb.checked; aoChosen = true; invalidate(); try { localStorage.setItem('home3d.ao', aoOn ? '1' : '0'); } catch { /* ignore */ } };
    lab.append(cb, document.createTextNode(' Soft shadows in corners (turn off if it feels slow)'));
    body.append(lab);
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
let miniKey = '';
function drawMini() {
  const key = `${pos.x.toFixed(3)},${pos.y.toFixed(3)},${(mode === 'first' ? yaw : heading).toFixed(3)},${currentRoom?.id},${mini.width}`;
  if (key === miniKey) return;
  miniKey = key;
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
hint.textContent = isTouch ? 'Tap the floor to walk there, or use the round pad · drag to look around · tap a door or drawer to open it' : 'Click to look with the mouse · WASD to walk · click a drawer or door (or E) to open it · hold Shift for part codes · hold C to crouch · Esc frees the cursor';
let hintTimer = setTimeout(hideHint, isTouch ? 30000 : 9000);
function hideHint() { hint.classList.add('gone'); clearTimeout(hintTimer); }

// ---------------------------------------------------------------- part codes (hold Shift / Tags button)
// Every part gets a code: room number + letter(s), e.g. 1F = kitchen part F. Codes are rebuilt the
// same way every load (floor, walls, openings, then furniture by name), so they stay stable.
const FRIENDLY = [
  [/^k_base_door/, 'Base cabinet door'], [/^k_base_drawer/, 'Base drawer'], [/^k_wall_door/, 'Wall cabinet door'],
  [/^k_fridge_door_01/, 'Freezer door (top)'], [/^k_fridge_door_02/, 'Chiller door (bottom)'], [/^k_fridge_door/, 'Fridge door'], [/^k_fridge_drawer/, 'Freezer drawer'], [/^k_niche_drawer/, 'Niche unit drawer'],
  [/^k_niche_door/, 'Niche unit upper door'], [/^k_niche_low_door/, 'Niche unit cupboard door'], [/^k_pantry_door/, 'Pantry door'], [/^obs_kitchen_run/, 'Counter, sink & hob run'],
  [/^deco_kitchen_uppers/, 'Wall cabinets, hood & backsplash'], [/^obs_bath_joinery/, 'Niche unit'],
  [/^deco_niche_props/, 'Plant & standing poster'], [/^obs_washer/, 'Washing machine'], [/^obs_fridge/, 'Fridge'],
  [/^ceil_light/, 'Ceiling light'], [/^k_sauce/, 'Sauce pull-out'], [/^deco_washer_shelves/, 'Shelves over washer'],
  [/^deco_light_switches/, 'Light switches'], [/^b_vanity_door/, 'Vanity door'], [/^b_mirror/, 'Mirror cabinet door'],
  [/^b_toilet_door/, 'Toilet door'], [/^obs_vanity/, 'Vanity & basin'], [/^deco_mirror_cabinet/, 'Mirror cabinet'],
  [/^obs_toilet/, 'Toilet bowl'], [/^deco_bidet_spray/, 'Bidet spray'], [/^deco_shower/, 'Shower set'],
  [/^deco_bath_tiles/, 'Wall tiles, ledge & rack'],
  [/^obs_robot_dock/, 'Robot vacuum dock (Roborock Qrevo S)'], [/^deco_detergent/, 'Detergent'], [/^deco_monstera/, 'Monstera adansonii'], [/^deco_broom/, 'Broom'], [/^deco_washer_socket/, 'Washer twin socket (washer plugged in)'], [/^deco_fridge_socket/, 'Socket behind the fridge (fridge + robot dock)'], [/^deco_hob_sockets/, 'Power points by the hob'], [/^deco_sink_rack/, 'Roll-up sink drying rack'], [/^deco_dustpan/, 'Dustpan'], [/^deco_appliances/, 'Air fryer, flask, kettle, jug & sockets'], [/^deco_steamer/, 'Steamer'], [/^deco_fridge_towel_rack/, 'Magnetic towel rack'], [/^deco_soil_stack/, 'Soil stack & pipes'],
  [/^deco_water_heater/, 'Water heater'], [/^deco_towel_rack/, 'Towel rack'], [/^deco_roll_holder/, 'Toilet roll holder'], [/^obs_table/, 'Dining table'], [/^obs_chair/, 'Chair'], [/^obs_shelf/, 'Cube shelf'],
  [/^x_water_dispenser/, 'Hot & cold water dispenser'], [/^x_water_pipe/, 'Water line to the dispenser (hidden in the cabinets)'],
  [/^deco_painting/, 'Painting'], [/^deco_clock/, 'Wall clock'], [/^deco_fan/, 'Wall fan'], [/^deco_vase/, 'Vase & flowers'],
];
const OPENING_NAME = { window: 'Window', hatch: 'Hatch', pass: 'Open hatch', louvre: 'Louvre window', door: 'Doorway', opening: 'Opening', glassfixed: 'Glass panel' };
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
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
if (!document.documentElement.requestFullscreen) $('#btnFull').hidden = true;
$('#btnFull').onclick = toggleFull;
document.addEventListener('fullscreenchange', () => { $('#btnFull').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
$('#btnTags').onclick = () => { tagsPinned = !tagsPinned; setTags(tagsPinned); };
$('#btnMore').onclick = () => {
  const open = $('#bottom').classList.toggle('open');
  $('#btnMore').textContent = open ? 'Less' : 'More';
  $('#btnMore').setAttribute('aria-expanded', String(open));
};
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
      t.vis = !hit || own || hit.distance > d - 0.35;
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

// put the pooled lights in the fixtures / windows nearest to where you are
function placeLights() {
  const here = new THREE.Vector3(pos.x, 1.4, pos.y);
  const near = fixtures.map((f) => [f, f.distanceToSquared(here)]).sort((a, b) => a[1] - b[1]);
  pointPool.forEach((l, i) => {
    if (near[i]) { l.position.copy(near[i][0]); l.intensity = 3.2; } else l.intensity = 0;
  });
  const wins = daylightSpots
    .map((d) => [d, (d.room === currentRoom ? 0 : 100) + d.p.distanceToSquared(here)])
    .sort((a, b) => a[1] - b[1]);
  dayPool.forEach((l, i) => {
    const d = wins[i]?.[0];
    if (!d) { l.intensity = 0; return; }
    l.position.copy(d.p); l.lookAt(d.look); l.width = d.w; l.height = d.h; l.intensity = 2.2;
  });
  invalidate();
}

let currentRoom = null;
let pillTimer = null;
function updateRoom() {
  const r = roomAt(pos.x, pos.y);
  if (r && r !== currentRoom) {
    currentRoom = r;
    placeLights();
    const pill = $('#roomPill'); pill.textContent = `${ROOMS.indexOf(r) + 1}  ${r.name}`; pill.classList.add('show');
    clearTimeout(pillTimer); pillTimer = setTimeout(() => pill.classList.remove('show'), 1800);
  }
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Timer();
let eyeY = 1.58;
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3(), tmp = new THREE.Vector3();
let aoOn = !isTouch, aoChosen = false;   // aoChosen: the viewer set it themselves, so don't auto-switch
try { const v = localStorage.getItem('home3d.ao'); if (v !== null) { aoOn = v === '1'; aoChosen = true; } } catch { /* ignore */ }
let composer = null, aoPass = null;
function makeComposer() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  aoPass = new GTAOPass(scene, camera, innerWidth, innerHeight);
  aoPass.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.6, thickness: 1.2, scale: 1.25, samples: 12 });
  aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
  aoPass.blendIntensity = 1;
  composer.addPass(aoPass);
  composer.addPass(new OutputPass());
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; applyFov(); sizeMini();
  composer?.setSize(w, h);
  invalidate();
}
addEventListener('resize', resize); resize();
setMode('first');

// Version switch (V1 = site root, V2 = /v2/): carry where you stand and look across, so the two are easy to compare.
try {
  const v = JSON.parse(sessionStorage.getItem('home3d.carry') || 'null');
  sessionStorage.removeItem('home3d.carry');
  if (v && Date.now() - v.t < 60000) {
    teleport(v.x, v.z, v.heading); yaw = v.yaw; pitch = v.pitch;
    if (v.mode !== 'first') setMode(v.mode);
  }
} catch { /* private mode */ }
document.querySelectorAll('a[data-version]').forEach((a) => a.addEventListener('click', () => {
  try { sessionStorage.setItem('home3d.carry', JSON.stringify({ t: Date.now(), x: pos.x, z: pos.y, heading, yaw, pitch, mode })); } catch { /* ignore */ }
}));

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
    my -= joy.y;
    if (Math.abs(joy.x) > 0.2) yaw -= ((joy.x - Math.sign(joy.x) * 0.2) / 0.8) * dt * 1.6;
    const mag = Math.min(1, Math.hypot(mx, my));
    if (mag > 0.08) {
      endWalk();
      const run = keys.has('Space');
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
    } else if (walkGoal.on) speed = stepWalk(dt);
    if (mode === 'first') heading = yaw;
  }
  person.position.set(pos.x, floorY(pos.x, pos.y), pos.y);
  person.rotation.y = heading;
  updateRoom();

  if (mode === 'plan') {
    orbit.update();
  } else if (mode === 'first') {
    const eye = keys.has('KeyC') ? 0.9 : 1.58;   // hold C to crouch and look under the counters
    eyeY += (floorY(pos.x, pos.y) + eye - eyeY) * Math.min(1, dt * 12);
    camera.position.set(pos.x, eyeY, pos.y);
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

  // only draw when the view or the scene actually changed
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements, pe = camera.projectionMatrix.elements;
  let moved = false;
  for (let i = 0; i < 16; i++) if (Math.abs(e[i] - lastCam[i]) > 1e-6 || Math.abs(pe[i] - lastProj[i]) > 1e-6) { moved = true; break; }
  if (moved) { lastCam.set(e); lastProj.set(pe); needRender = Math.max(needRender, 2); }
  if (tagsOn) needRender = Math.max(needRender, 1);
  if (needRender <= 0) return;
  needRender--;
  const t0 = performance.now();
  if (aoOn) { if (!composer) makeComposer(); composer.render(dt); } else renderer.render(scene, camera);
  adaptQuality(performance.now() - t0, dt);
});
const lastCam = new Float32Array(16), lastProj = new Float32Array(16);

// step quality down on slow devices: first ambient occlusion (unless chosen), then resolution
let slowFrames = 0, frameCount = 0, lastStep = 0, loadedAt = 0, lastRenderAt = 0;
function adaptQuality(ms, dt) {
  const now = performance.now(), gap = now - lastRenderAt; lastRenderAt = now;
  // judge only steady, back-to-back frames after everything has loaded and settled
  if (!loadedAt || now - loadedAt < 3000 || gap > 100) return;
  frameCount++;
  if (dt > 1 / 40) slowFrames++;
  if (frameCount < 90) return;
  const slow = slowFrames / frameCount > 0.5;
  frameCount = slowFrames = 0;
  if (!slow || performance.now() - lastStep < 4000) return;
  lastStep = performance.now();
  if (aoOn && !aoChosen) { aoOn = false; invalidate(); return; }
  const pr = renderer.getPixelRatio();
  if (pr > 1) { renderer.setPixelRatio(Math.max(1, pr - 0.25)); resize(); }
}

// handy from the browser console: home.go('kitchen'), home.view('plan')
window.home = {
  go: (id) => { const r = ROOMS.find((q) => q.id === id); if (r?.spawn) teleport(r.spawn[0] * MM, r.spawn[1] * MM, THREE.MathUtils.degToRad(-r.spawn[2])); },
  at: (x, y, facing = 0, p = -0.1) => { teleport(x * MM, y * MM, THREE.MathUtils.degToRad(-facing)); pitch = p; },
  view: (m) => setMode(m),
  stats: () => {
    let meshes = 0, lights = 0;
    scene.traverseVisible((o) => { if (o.isMesh) meshes++; if (o.isLight && o.intensity > 0) lights++; });
    return { meshes, lights, programs: renderer.info.programs?.length, pixelRatio: renderer.getPixelRatio(), ao: aoOn };
  },
  interact: (x, y) => interactAt(x ?? innerWidth / 2, y ?? innerHeight / 2),
};
