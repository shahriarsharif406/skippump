// SkipPump 3D diorama: a cut-away of the field showing soil water, crop, pump, rain and the AWD water tube.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';

const W = 7, D = 4.6, LAYER = 0.75, LAYERS = 4;
const MM = 0.006; // world units per mm of water

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function gradientTexture(stops, h = 256) {
  const c = document.createElement('canvas'); c.width = 4; c.height = h;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, h);
  stops.forEach(([p, col]) => gr.addColorStop(p, col));
  g.fillStyle = gr; g.fillRect(0, 0, 4, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function soilTexture(seed = 7) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  const r = rng(seed);
  for (let i = 0; i < 1400; i++) {
    const v = 150 + Math.floor(r() * 105);
    g.fillStyle = `rgba(${v},${v},${v},${0.35 + r() * 0.5})`;
    g.beginPath(); g.arc(r() * 256, r() * 256, 0.6 + r() * 2.2, 0, 7); g.fill();
  }
  for (let i = 0; i < 40; i++) { // thin roots / cracks
    g.strokeStyle = 'rgba(70,50,30,0.25)'; g.lineWidth = 1;
    g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y);
    g.quadraticCurveTo(x + (r() - 0.5) * 40, y + r() * 30, x + (r() - 0.5) * 30, y + 20 + r() * 30); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createScene(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = gradientTexture([[0, '#1b9bff'], [0.45, '#69cdff'], [0.78, '#bdeeff'], [1, '#ffe7b0']]);
  scene.fog = new THREE.Fog(0xd6f1ff, 26, 70);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const target = new THREE.Vector3(0.4, -0.2, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.07; controls.enablePan = false;
  controls.minDistance = 8; controls.maxDistance = 30; controls.maxPolarAngle = Math.PI * 0.49; controls.minPolarAngle = 0.35;
  controls.target.copy(target);
  let userAt = -1e9; controls.addEventListener('start', () => { userAt = performance.now(); });
  controls.addEventListener('change', () => { if (controls.__moving) userAt = performance.now(); });

  // ---- lights
  scene.add(new THREE.HemisphereLight(0xcdeeff, 0x7acb5f, 1.05));
  const sun = new THREE.DirectionalLight(0xfff0c8, 2.6);
  sun.position.set(-8, 11, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: 0xfff1b8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sunGlow.position.set(-17, 16, -14); sunGlow.scale.set(16, 16, 1); scene.add(sunGlow);

  // ---- meadow + far hills + trees
  const meadow = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x74cf55, roughness: 1 }));
  meadow.rotation.x = -Math.PI / 2; meadow.position.y = -3.06; meadow.receiveShadow = true; scene.add(meadow);
  const hillMat = [0x5cbf4a, 0x49b04a, 0x6cc656].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, fog: true }));
  [[-26, -38, 12, 0], [-4, -46, 17, 1], [20, -40, 13, 2], [40, -26, 10, 0], [-44, -22, 9, 1]].forEach(([x, z, r, m]) => {
    const h = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14), hillMat[m]);
    h.scale.set(1.7, 0.30, 1); h.position.set(x, -3.0 - r * 0.12, z); scene.add(h);
  });
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1 });
  const leafMs = [0x2fa84a, 0x3dbb4f, 0x57cc55].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const rt = rng(11);
  function tree(x, z, s) {
    const g = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 6), trunkM); tr.position.y = 0.7; g.add(tr);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75 - i * 0.12, 1), leafMs[(i + Math.floor(rt() * 3)) % 3]);
      b.position.set((rt() - 0.5) * 0.4, 1.6 + i * 0.42, (rt() - 0.5) * 0.4); g.add(b);
    }
    g.position.set(x, -3.06, z); g.scale.setScalar(s); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g);
  }
  for (let i = 0; i < 30; i++) { const x = (rt() - 0.5) * 70, z = -16 - rt() * 18; tree(x, z, 0.8 + rt() * 0.9); }
  for (let i = 0; i < 6; i++) { const side = i % 2 ? 1 : -1; tree(side * (13 + rt() * 9), -2 - rt() * 8, 0.7 + rt() * 0.5); }

  // ---- field body: soil layers (moisture tinted)
  const soilMap = soilTexture();
  const layerMats = []; const layers = [];
  for (let i = 0; i < LAYERS; i++) {
    const m = new THREE.MeshStandardMaterial({ map: soilMap, color: 0xcfa36a, roughness: 0.96 });
    layerMats.push(m);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(W, LAYER, D), m);
    mesh.position.y = -LAYER / 2 - i * LAYER; mesh.receiveShadow = true; mesh.castShadow = true;
    scene.add(mesh); layers.push(mesh);
  }
  // static earth banks (left, right, back) with grass cap
  const bankColors = [0x9a6b3e, 0x8a5c33, 0x7d5230, 0x704a2b];
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x66d04a, roughness: 1 });
  function bank(w, d, x, z) {
    const g = new THREE.Group();
    for (let i = 0; i < LAYERS; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, LAYER, d), new THREE.MeshStandardMaterial({ map: soilMap, color: bankColors[i], roughness: 1 }));
      m.position.y = -LAYER / 2 - i * LAYER; m.receiveShadow = true; m.castShadow = true; g.add(m);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), grassMat); cap.position.y = 0.0; cap.receiveShadow = true; cap.castShadow = true; g.add(cap);
    g.position.set(x, 0, z); scene.add(g); return g;
  }
  bank(2.6, D, -(W / 2 + 1.3), 0);
  bank(2.6, D, (W / 2 + 1.3), 0);
  bank(W + 5.2, 3.2, 0, -(D / 2 + 1.6));
  // grass tufts on banks
  const tuftGeo = new THREE.ConeGeometry(0.018, 0.16, 3); tuftGeo.translate(0, 0.08, 0);
  const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ color: 0x4fbf3f, roughness: 1 }), 900);
  { const r = rng(5), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let n = 0;
    const put = (x0, x1, z0, z1, cnt) => { for (let i = 0; i < cnt && n < 900; i++, n++) {
      e.set((r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(lerp(x0, x1, r()), 0.07, lerp(z0, z1, r())), q, new THREE.Vector3(1, 0.7 + r() * 0.9, 1)); tufts.setMatrixAt(n, m4); } };
    put(-W / 2 - 2.55, -W / 2 - 0.05, -D / 2, D / 2, 200); put(W / 2 + 0.05, W / 2 + 2.55, -D / 2, D / 2, 120);
    put(-W / 2 - 2.6, W / 2 + 2.6, -D / 2 - 3.1, -D / 2, 500); tufts.count = n; tufts.instanceMatrix.needsUpdate = true; }
  scene.add(tufts);

  // bunds (paddy)
  const bundMat = new THREE.MeshStandardMaterial({ color: 0x8c6a3d, roughness: 1 });
  const bunds = new THREE.Group();
  [[W + 0.3, 0.16, 0.14, 0, D / 2], [W + 0.3, 0.16, 0.14, 0, -D / 2], [0.14, 0.16, D, W / 2, 0], [0.14, 0.16, D, -W / 2, 0]].forEach(([w, h, d, x, z]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bundMat); b.position.set(x, h / 2, z); b.castShadow = true; bunds.add(b);
  });
  scene.add(bunds);

  // ---- standing water (paddy)
  const pondGeo = new THREE.PlaneGeometry(W - 0.1, D - 0.1, 28, 18); pondGeo.rotateX(-Math.PI / 2);
  const pond = new THREE.Mesh(pondGeo, new THREE.MeshStandardMaterial({ color: 0x3cc8ff, transparent: true, opacity: 0.55, roughness: 0.08, metalness: 0.15 }));
  pond.position.y = 0.03; scene.add(pond);
  const pondBase = pondGeo.attributes.position.array.slice();

  // ---- crop
  let cropGroup = new THREE.Group(); scene.add(cropGroup);
  let cropKey = '', cropProgress = -1, cropTime = 0;
  function disposeGroup(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); } }); }

  function buildCrop(key, progress) {
    scene.remove(cropGroup); disposeGroup(cropGroup); cropGroup = new THREE.Group();
    const r = rng(42), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    const p = clamp(progress, 0.08, 1);
    const ripe = clamp((p - 0.82) / 0.18, 0, 1);
    if (key === 'rice' || key === 'wheat') {
      const gap = key === 'rice' ? 0.36 : 0.2, per = key === 'rice' ? 5 : 3;
      const nx = Math.floor((W - 0.5) / gap), nz = Math.floor((D - 0.5) / gap);
      const geo = new THREE.ConeGeometry(0.022, 1, 3); geo.translate(0, 0.5, 0);
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), nx * nz * per);
      let n = 0;
      const h0 = (key === 'rice' ? 0.2 : 0.18) + p * (key === 'rice' ? 0.85 : 0.8);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = 0; k < per; k++) {
        const x = -W / 2 + 0.3 + i * gap + (r() - 0.5) * 0.12 + (k - per / 2) * 0.012, z = -D / 2 + 0.3 + j * gap + (r() - 0.5) * 0.12;
        const h = h0 * (0.82 + r() * 0.36);
        e.set((r() - 0.5) * 0.35, r() * 6, (r() - 0.5) * 0.35); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(x, 0.02, z), q, new THREE.Vector3(1, h, 1)); im.setMatrixAt(n, m4);
        const green = col.setRGB(0.24 + r() * 0.1, 0.66 + r() * 0.15, 0.18 + r() * 0.08);
        const gold = new THREE.Color(0.93, 0.76, 0.22);
        im.setColorAt(n, green.lerp(gold, ripe * (0.75 + r() * 0.25))); n++;
      }
      im.count = n; im.instanceMatrix.needsUpdate = true; im.castShadow = false; cropGroup.add(im);
    } else if (key === 'maize') {
      const gx = 0.78, gz = 0.62, nx = Math.floor((W - 0.6) / gx), nz = Math.floor((D - 0.5) / gz);
      const stalkGeo = new THREE.CylinderGeometry(0.03, 0.045, 1, 6); stalkGeo.translate(0, 0.5, 0);
      const leafGeo = new THREE.BoxGeometry(0.62, 0.012, 0.09); leafGeo.translate(0.31, 0, 0);
      const stalks = new THREE.InstancedMesh(stalkGeo, new THREE.MeshStandardMaterial({ color: 0x57b83c, roughness: 0.8 }), nx * nz);
      const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x3fae3a, roughness: 0.8, side: THREE.DoubleSide }), nx * nz * 6);
      let a = 0, b = 0; const H = 0.3 + p * 1.5;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = -W / 2 + 0.45 + i * gx + (r() - 0.5) * 0.08, z = -D / 2 + 0.4 + j * gz + (r() - 0.5) * 0.08, h = H * (0.9 + r() * 0.2);
        m4.compose(new THREE.Vector3(x, 0.02, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)); stalks.setMatrixAt(a++, m4);
        for (let k = 0; k < 6; k++) {
          e.set(0, (k / 6) * 6.28 + r(), -0.5 - r() * 0.35); q.setFromEuler(e);
          m4.compose(new THREE.Vector3(x, 0.02 + h * (0.45 + 0.1 * k), z), q, new THREE.Vector3(0.45 + p * 0.7, 1, 1)); leaves.setMatrixAt(b++, m4);
        }
      }
      stalks.count = a; leaves.count = b; cropGroup.add(stalks, leaves);
    } else if (key === 'tomato') {
      const gx = 0.86, gz = 0.7, nx = Math.floor((W - 0.6) / gx), nz = Math.floor((D - 0.5) / gz);
      const bushGeo = new THREE.IcosahedronGeometry(0.17, 1);
      const bushes = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: 0x4cc24f, roughness: 0.9, flatShading: true }), nx * nz * 5);
      const fruitGeo = new THREE.SphereGeometry(0.055, 10, 8);
      const fruits = new THREE.InstancedMesh(fruitGeo, new THREE.MeshStandardMaterial({ color: 0xff3b2f, roughness: 0.35 }), nx * nz * 7);
      const stakes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5), new THREE.MeshStandardMaterial({ color: 0xc9a46a }), nx * nz);
      let a = 0, b = 0, sIdx = 0; const s = 0.35 + p * 0.95;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = -W / 2 + 0.5 + i * gx + (r() - 0.5) * 0.08, z = -D / 2 + 0.45 + j * gz;
        for (let k = 0; k < 5; k++) {
          const ox = (r() - 0.5) * 0.26 * s, oz = (r() - 0.5) * 0.26 * s, oy = (0.08 + r() * 0.42) * s, sc = s * (0.8 + r() * 0.5);
          m4.compose(new THREE.Vector3(x + ox, 0.02 + oy, z + oz), new THREE.Quaternion(), new THREE.Vector3(sc, sc * 0.9, sc)); bushes.setMatrixAt(a++, m4);
        }
        m4.compose(new THREE.Vector3(x, 0.02 + 0.55 * s, z), new THREE.Quaternion(), new THREE.Vector3(1, 1.1 * s, 1)); stakes.setMatrixAt(sIdx++, m4);
        const nf = p > 0.45 ? 7 : 0;
        for (let k = 0; k < nf; k++) {
          const ang = r() * 6.28, rad = 0.2 * s * (0.7 + r() * 0.6);
          m4.compose(new THREE.Vector3(x + Math.cos(ang) * rad, 0.02 + (0.1 + r() * 0.4) * s, z + Math.sin(ang) * rad), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
          fruits.setMatrixAt(b, m4); fruits.setColorAt(b, col.setRGB(1, 0.2 + r() * 0.5 * (1 - ripe), 0.15)); b++;
        }
      }
      bushes.count = a; stakes.count = sIdx; fruits.count = b; cropGroup.add(bushes, stakes, fruits);
    } else { // potato
      const gx = 0.6, gz = 0.5, nx = Math.floor((W - 0.5) / gx), nz = Math.floor((D - 0.4) / gz);
      const geo = new THREE.IcosahedronGeometry(0.22, 1);
      const bushes = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x3aa245, roughness: 0.9, flatShading: true }), nx * nz);
      const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf6f0ff, roughness: 0.5 }), nx * nz * 3);
      let a = 0, b = 0; const s = 0.4 + p * 0.9;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = -W / 2 + 0.4 + i * gx + (r() - 0.5) * 0.06, z = -D / 2 + 0.35 + j * gz;
        m4.compose(new THREE.Vector3(x, 0.02 + 0.13 * s, z), new THREE.Quaternion(), new THREE.Vector3(s * 1.25, s * 0.85, s * 1.25)); bushes.setMatrixAt(a++, m4);
        if (p > 0.4) for (let k = 0; k < 3; k++) { m4.compose(new THREE.Vector3(x + (r() - 0.5) * 0.3 * s, 0.02 + 0.3 * s, z + (r() - 0.5) * 0.3 * s), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)); flowers.setMatrixAt(b++, m4); }
      }
      bushes.count = a; flowers.count = b; cropGroup.add(bushes, flowers);
    }
    cropGroup.traverse(o => { if (o.isInstancedMesh) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; o.frustumCulled = false; } });
    scene.add(cropGroup); cropKey = key; cropProgress = progress;
  }

  // ---- AWD water tube / moisture probe
  const tube = new THREE.Group(); tube.position.set(-W / 2 + 0.7, 0, D / 2 - 0.55);
  const TUBE_BOTTOM = -0.5, TUBE_TOP = 0.75;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, TUBE_TOP - TUBE_BOTTOM, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.DoubleSide }));
  glass.position.y = (TUBE_TOP + TUBE_BOTTOM) / 2; tube.add(glass);
  const colMat = new THREE.MeshStandardMaterial({ color: 0x1fb0ff, emissive: 0x0a5f9a, emissiveIntensity: 0.5, roughness: 0.2 });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1, 16), colMat); tube.add(col);
  const mark = (y, color) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.012, 6, 24), new THREE.MeshBasicMaterial({ color })); m.rotation.x = Math.PI / 2; m.position.y = y; tube.add(m); return m; };
  const markSurface = mark(0, 0x59e04a); const markAllow = mark(-0.2, 0xff4a3a);
  scene.add(tube);

  // ---- pump unit (right bank)
  const pump = new THREE.Group(); pump.position.set(W / 2 + 1.3, 0.07, 0.4); scene.add(pump);
  const red = new THREE.MeshStandardMaterial({ color: 0xf0462f, roughness: 0.45, metalness: 0.2 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.4, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xaeb9c4, roughness: 0.3, metalness: 0.75 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.8), new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.7 })); base.position.y = 0.05; pump.add(base);
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.6), red); engine.position.set(-0.2, 0.4, 0); pump.add(engine);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 18), yellow); tank.rotation.z = Math.PI / 2; tank.position.set(-0.2, 0.82, 0); pump.add(tank);
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 22), steel); housing.rotation.x = Math.PI / 2; housing.position.set(0.45, 0.35, 0); pump.add(housing);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), steel); exhaust.position.set(-0.5, 0.85, -0.2); pump.add(exhaust);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x59e04a, emissive: 0x59e04a, emissiveIntensity: 1.2 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), lampMat); lamp.position.set(0.1, 0.72, 0.31); pump.add(lamp);
  const lampLight = new THREE.PointLight(0x59e04a, 1.2, 3); lampLight.position.copy(lamp.position); pump.add(lampLight);
  // pipe: pump -> over the field
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x2b95e8, roughness: 0.4, metalness: 0.3 });
  const pipeCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.45, 0.35, 0.15), new THREE.Vector3(0.45, 0.35, 0.6), new THREE.Vector3(-0.1, 0.18, 0.95), new THREE.Vector3(-1.6, 0.18, 1.0)]);
  const pipe1 = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 24, 0.055, 10), pipeMat); pump.add(pipe1);
  const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.9, 10), pipeMat);
  pipe2.rotation.z = Math.PI / 2; pipe2.position.set(-2.55, 0.18, 1.0); pump.add(pipe2);
  const outletWorld = new THREE.Vector3(); const outlet = new THREE.Object3D(); outlet.position.set(-3.55, 0.18, 1.0); pump.add(outlet);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.14, 10), pipeMat); spout.rotation.z = Math.PI / 2; spout.position.copy(outlet.position); pump.add(spout);
  pump.traverse(o => { if (o.isMesh) o.castShadow = true; });

  // water jet + smoke particles
  const JET = 140; const jetGeo = new THREE.BufferGeometry(); const jetPos = new Float32Array(JET * 3); const jetAge = new Float32Array(JET).map(() => Math.random());
  jetGeo.setAttribute('position', new THREE.BufferAttribute(jetPos, 3));
  const jet = new THREE.Points(jetGeo, new THREE.PointsMaterial({ color: 0x6fd6ff, size: 0.075, transparent: true, opacity: 0.95, depthWrite: false }));
  jet.frustumCulled = false; scene.add(jet);
  const SMK = 22; const smokeTex = puffTexture();
  const smokes = Array.from({ length: SMK }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0x8b95a1, transparent: true, depthWrite: false, opacity: 0 })); s.userData.t = i / SMK; scene.add(s); return s; });

  // ---- clouds + rain
  const puff = puffTexture();
  const clouds = [];
  const rc = rng(9);
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.95, fog: false }));
      s.position.set((k - 2.5) * 1.1 + (rc() - 0.5), (rc() - 0.4) * 0.5, (rc() - 0.5) * 1.2); const sc = 3.2 + rc() * 2.4; s.scale.set(sc, sc * 0.72, 1); g.add(s);
    }
    g.position.set(-14 + i * 4.6, 7.2 + rc() * 2.2, -6 + rc() * 8); g.userData = { speed: 0.12 + rc() * 0.12, i }; scene.add(g); clouds.push(g);
  }
  const RAIN = 900; const rainGeo = new THREE.BufferGeometry(); const rainPos = new Float32Array(RAIN * 6); const rainV = new Float32Array(RAIN);
  const rr = rng(3);
  for (let i = 0; i < RAIN; i++) { const x = (rr() - 0.5) * 17, z = (rr() - 0.5) * 11, y = rr() * 9; rainPos.set([x, y, z, x - 0.02, y - 0.38, z], i * 6); rainV[i] = 7 + rr() * 5; }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xa9e3ff, transparent: true, opacity: 0.7 });
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; scene.add(rain);

  // ---- state (animated towards targets)
  const S = { moisture: [0.7, 0.7, 0.7, 0.7], pondMm: 50, allowMm: 25, gauge: 0.7, rain: 0, cloud: 0.3, irrigating: false, status: 'skip', pump: 'diesel', paddy: true, progress: 0.4, crop: 'rice' };
  const T = JSON.parse(JSON.stringify(S));
  const cur = JSON.parse(JSON.stringify(S));
  const dryC = new THREE.Color(0xf0cf98), wetC = new THREE.Color(0x7a4c2a), shade = [1, 0.94, 0.88, 0.82], tmp = new THREE.Color();

  function update(next) {
    Object.assign(T, next);
    if (T.crop !== cropKey || Math.abs(T.progress - cropProgress) > 0.04) buildCrop(T.crop, T.progress);
  }

  // ---- loop
  let raf = 0; let lastT = performance.now(), elapsed = 0, frames = 0, fpsT = 0, lowQ = false, running = true;
  function resize() {
    const w = canvas.clientWidth || canvas.parentElement.clientWidth, h = canvas.clientHeight || canvas.parentElement.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const portrait = h > w;
    const baseDist = portrait ? 28 : 19.5;
    if (!resize.once || resize.portrait !== portrait) {
      const az = 0.62, el = 0.30;
      camera.position.set(target.x + baseDist * Math.sin(az) * Math.cos(el), target.y + baseDist * Math.sin(el), target.z + baseDist * Math.cos(az) * Math.cos(el));
      controls.target.copy(target); resize.once = true; resize.portrait = portrait;
    }
    camera.updateProjectionMatrix();
  }
  resize(); window.addEventListener('resize', resize);
  const baseAz = Math.atan2(camera.position.x - target.x, camera.position.z - target.z);

  function frame() {
    raf = requestAnimationFrame(frame); if (!running) return;
    const nowT = performance.now(); const dt = Math.min((nowT - lastT) / 1000, 0.05); lastT = nowT; elapsed += dt; const t = elapsed;
    const k = 1 - Math.pow(0.02, dt); // smoothing
    cur.gauge = lerp(cur.gauge, T.gauge, k); cur.pondMm = lerp(cur.pondMm, T.pondMm, k); cur.allowMm = lerp(cur.allowMm, T.allowMm, k);
    cur.rain = lerp(cur.rain, T.rain, k); cur.cloud = lerp(cur.cloud, T.cloud, k);
    for (let i = 0; i < 4; i++) cur.moisture[i] = lerp(cur.moisture[i], T.moisture[i], k);
    for (let i = 0; i < LAYERS; i++) layerMats[i].color.copy(tmp.copy(dryC).lerp(wetC, clamp(cur.moisture[i], 0, 1))).multiplyScalar(shade[i]);

    // paddy visuals
    const paddy = T.crop === 'rice'; bunds.visible = paddy;
    const ponded = paddy && cur.pondMm > 0.5;
    pond.visible = ponded; pond.position.y = 0.03 + clamp(cur.pondMm, 0, 100) * MM;
    if (ponded) { const a = pondGeo.attributes.position.array; for (let i = 0; i < a.length; i += 3) a[i + 1] = pondBase[i + 1] + Math.sin(pondBase[i] * 1.7 + t * 1.6) * 0.012 + Math.cos(pondBase[i + 2] * 2.1 + t * 1.3) * 0.01; pondGeo.attributes.position.needsUpdate = true; }

    // tube: AWD level (rice) or moisture probe (upland)
    const level = paddy ? clamp(cur.pondMm * MM, TUBE_BOTTOM + 0.02 - 0.0, TUBE_TOP - 0.05) : TUBE_BOTTOM + (TUBE_TOP - 0.2 - TUBE_BOTTOM) * clamp(cur.gauge, 0.02, 1);
    const hgt = Math.max(0.02, level - TUBE_BOTTOM); col.scale.y = hgt; col.position.y = TUBE_BOTTOM + hgt / 2;
    colMat.color.set(paddy ? 0x1fb0ff : tmp.setHSL(0.02 + 0.33 * clamp(cur.gauge, 0, 1), 0.85, 0.52).getHex());
    colMat.emissive.copy(colMat.color).multiplyScalar(0.35);
    markSurface.visible = paddy; markAllow.visible = paddy; markAllow.position.y = clamp(-cur.allowMm * MM, TUBE_BOTTOM + 0.03, 0);

    // status lamp + pump animation
    const irrigating = T.status === 'irrigate';
    const lampCol = T.status === 'irrigate' ? 0xff7a2f : T.status === 'wait' ? 0x2fd2ff : 0x59e04a;
    lampMat.color.setHex(lampCol); lampMat.emissive.setHex(lampCol); lampLight.color.setHex(lampCol);
    lampMat.emissiveIntensity = 1.0 + 0.6 * Math.sin(t * (irrigating ? 8 : 2));
    pump.position.y = 0.07 + (irrigating ? Math.sin(t * 60) * 0.004 : 0);
    const gravity = T.pump === 'gravity'; [engine, tank, housing, base, lamp].forEach(m => { m.visible = !gravity; }); lampLight.visible = !gravity; exhaust.visible = T.pump === 'diesel';

    // water jet
    outlet.getWorldPosition(outletWorld);
    const ja = jetGeo.attributes.position.array;
    for (let i = 0; i < JET; i++) {
      jetAge[i] += dt * (irrigating ? 0.9 : 0); if (jetAge[i] > 1) jetAge[i] -= 1;
      const a = jetAge[i], vx = -1.4, vy = 1.6, g = 5.4;
      ja[i * 3] = outletWorld.x - 0.1 + vx * a * 1.0 * (0.9 + (i % 5) * 0.04); ja[i * 3 + 1] = outletWorld.y + 0.05 + vy * a - 0.5 * g * a * a * 0.62; ja[i * 3 + 2] = outletWorld.z + (i % 7 - 3) * 0.012 * a * 6;
    }
    jetGeo.attributes.position.needsUpdate = true; jet.visible = irrigating;

    // diesel smoke
    smokes.forEach((s, i) => {
      const on = irrigating && T.pump === 'diesel'; s.userData.t = (s.userData.t + dt * 0.35) % 1; const a = s.userData.t;
      s.position.set(pump.position.x - 0.5 + Math.sin(t + i) * 0.1 * a, 1.25 + a * 1.8, pump.position.z - 0.2 + Math.cos(t * 0.7 + i) * 0.1 * a);
      const sc = 0.22 + a * 0.9; s.scale.set(sc, sc, 1); s.material.opacity = on ? 0.5 * (1 - a) : lerp(s.material.opacity, 0, 0.1);
    });

    // clouds
    const show = clamp(cur.cloud, 0, 1);
    clouds.forEach((g, i) => {
      g.position.x += g.userData.speed * dt; if (g.position.x > 18) g.position.x = -18;
      const vis = i < 2 + Math.round(show * 5);
      g.visible = vis;
      const shade = clamp(cur.rain / 12, 0, 1);
      g.children.forEach(s => s.material.color.setRGB(1 - 0.28 * shade, 1 - 0.22 * shade, 1 - 0.1 * shade));
    });
    // rain
    const intensity = clamp(cur.rain / 14, 0, 1);
    rain.visible = intensity > 0.03; rainMat.opacity = 0.25 + 0.5 * intensity;
    if (rain.visible) {
      const p = rainGeo.attributes.position.array; const active = Math.floor(RAIN * (0.15 + 0.85 * intensity));
      for (let i = 0; i < RAIN; i++) {
        if (i >= active) { p[i * 6 + 1] = -99; p[i * 6 + 4] = -99; continue; }
        let y = p[i * 6 + 1] - rainV[i] * dt; if (y < -0.1) y += 9.5;
        p[i * 6 + 1] = y; p[i * 6 + 4] = y - 0.38;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    tufts.rotation.z = 0;

    // camera sway (until the user grabs the scene)
    const idle = performance.now() - userAt > 6000;
    if (idle) {
      const az = baseAz + Math.sin(t * 0.18) * 0.32, r = Math.hypot(camera.position.x - target.x, camera.position.z - target.z);
      const cx = target.x + Math.sin(az) * r, cz = target.z + Math.cos(az) * r;
      camera.position.x = lerp(camera.position.x, cx, 0.02); camera.position.z = lerp(camera.position.z, cz, 0.02);
    }
    controls.update();
    renderer.render(scene, camera);

    // auto-quality
    frames++; fpsT += dt;
    if (fpsT > 2.5) {
      const fps = frames / fpsT; frames = 0; fpsT = 0;
      if (fps < 22 && !lowQ) { lowQ = true; renderer.setPixelRatio(1); renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); resize(); }
    }
  }
  buildCrop('rice', 0.4);
  frame();

  return {
    update,
    setRunning(v) { running = v; },
    renderOnce() { renderer.render(scene, camera); },
    dispose() { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); renderer.dispose(); },
    get lowQuality() { return lowQ; },
  };
}
