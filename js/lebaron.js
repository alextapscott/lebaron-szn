(function () {
// js/lebaron.js — LeBaron SZN: the player's car, a 1986 Chrysler LeBaron Town & Country convertible.
// Black clearcoat, woodgrain side panels in tan frames, tan leather interior, wire wheel covers, twin hood
// louvres, quad rectangular headlamps, waterfall grille and the Pentastar on the hood. Built from simple
// primitives and canvas textures so it needs no model file. Local frame: +z forward, +x the car's left
// (driver's side), y up from the ground. Proportions from the real car: 4.66 m long, 1.72 m wide, 2.54 m wheelbase.
const { THREE } = window.CITY;
const TSL = window.CITY.TSL || {};

const L = {
  zFront: 2.24, zRear: -2.24, halfWidth: 0.86,
  wheelRadius: 0.31, wheelZ: 1.27, wheelX: 0.735, tyreWidth: 0.19,
  cowlZ: 0.78, deckZ: -1.45, floorY: 0.62, beltY: 0.86,
  // the engine's helpers (vehicle-lights.js placeVehicleHeadlight) read these
  headlight: [0.56, 0.58]
};

// ---------- canvas textures ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Seeded random so every load draws the same grain
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

const WOOD = { z0: -2.08, z1: 2.02, y0: 0.33, y1: 0.79 };
const TAN = '#d9c08c';

function woodPanelTexture(flip) {
  const W = 2048, H = 232;
  const mx = W / (WOOD.z1 - WOOD.z0), my = H / (WOOD.y1 - WOOD.y0);
  const ux = (z) => (WOOD.z1 - z) * mx; // u = 0 at the front
  const vy = (y) => (WOOD.y1 - y) * my;
  const tex = canvasTex(W, H, (g) => {
    // tan frame, rounded at the ends
    g.fillStyle = TAN;
    g.beginPath(); g.roundRect(0, 0, W, H, 26); g.fill();
    // the walnut inside it
    const f = 0.034 * mx;
    const r = rng(1986);
    g.save();
    g.beginPath(); g.roundRect(f, f, W - 2 * f, H - 2 * f, 16); g.clip();
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#5e3519'); grad.addColorStop(0.5, '#6f4322'); grad.addColorStop(1, '#532e15');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const y = r() * H, amp = 2 + r() * 7, per = 120 + r() * 500, ph = r() * 6.28;
      g.strokeStyle = `rgba(${40 + r() * 40 | 0},${20 + r() * 20 | 0},${8 + r() * 10 | 0},${0.12 + r() * 0.3})`;
      g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath();
      for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x / per + ph) * amp + Math.sin(x / (per * 0.27) + ph * 2) * amp * 0.3);
      g.stroke();
    }
    for (let i = 0; i < 90; i++) { // lighter figure
      g.strokeStyle = `rgba(190,130,70,${0.05 + r() * 0.1})`;
      g.lineWidth = 1 + r() * 3;
      const y = r() * H, per = 200 + r() * 400;
      g.beginPath();
      for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x / per) * 5);
      g.stroke();
    }
    g.restore();
    // tan pinstripe along the middle and the frame at the door's shut lines
    g.fillStyle = TAN;
    g.fillRect(f, vy(0.575) - 4, W - 2 * f, 8);
    for (const z of [0.78, -0.46]) g.fillRect(ux(z) - f / 2, 0, f, H);
    // the frame's round fasteners, as on the real car's trim
    const dot = (x, y) => { g.fillStyle = '#c4aa74'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = 'rgba(255,245,220,.6)'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 2.2, 0, 7); g.fill(); };
    for (let x = f * 2.5; x < W - f * 2; x += 0.3 * mx) { dot(x, f / 2); dot(x, H - f / 2); dot(x, vy(0.575)); }
    // wheel arches: a tan ring, then cut away so the tyres show
    for (const z of [L.wheelZ, -L.wheelZ]) {
      g.beginPath(); g.ellipse(ux(z), vy(L.wheelRadius), 0.445 * mx, 0.445 * my, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    for (const z of [L.wheelZ, -L.wheelZ]) {
      g.beginPath(); g.ellipse(ux(z), vy(L.wheelRadius), 0.405 * mx, 0.405 * my, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  });
  if (flip) { tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; tex.offset.x = 1; }
  return tex;
}

function wireWheelTexture() {
  return canvasTex(512, 512, (g, W) => {
    const c = W / 2;
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, W, W);
    const rim = g.createRadialGradient(c, c, 150, c, c, 256);
    rim.addColorStop(0, '#c9ccd0'); rim.addColorStop(0.5, '#f4f6f8'); rim.addColorStop(1, '#8d9196');
    g.fillStyle = rim; g.beginPath(); g.arc(c, c, 254, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2b2d30'; g.beginPath(); g.arc(c, c, 228, 0, Math.PI * 2); g.fill();
    // laced wire spokes, two crossing sets
    g.strokeStyle = '#e8ebee'; g.lineWidth = 2.2;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2, s = i % 2 ? 0.5 : -0.5;
      g.beginPath();
      g.moveTo(c + Math.cos(a + s) * 52, c + Math.sin(a + s) * 52);
      g.lineTo(c + Math.cos(a) * 226, c + Math.sin(a) * 226);
      g.stroke();
    }
    const hub = g.createRadialGradient(c - 15, c - 15, 5, c, c, 70);
    hub.addColorStop(0, '#ffffff'); hub.addColorStop(1, '#9ea3a8');
    g.fillStyle = hub; g.beginPath(); g.arc(c, c, 62, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5b5f64'; g.beginPath(); g.arc(c, c, 26, 0, Math.PI * 2); g.fill();
  });
}

function stripeTexture(bg, fg, n, vertical = true) {
  return canvasTex(256, 256, (g, W) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, W);
    g.fillStyle = fg;
    const step = W / n;
    for (let i = 0; i < n; i++) vertical ? g.fillRect(i * step + step * 0.2, 0, step * 0.45, W) : g.fillRect(0, i * step + step * 0.2, W, step * 0.45);
  });
}

// ---------- the dashboard's faces (from photos of the car's own dash) ----------
function burlTexture() {
  return canvasTex(1024, 128, (g, W, H) => {
    const r = rng(77);
    g.fillStyle = '#2a1408'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { // burl: knots and swirling figure
      const x = r() * W, y = r() * H, rad = 2 + r() * 14;
      g.strokeStyle = `rgba(${80 + r() * 50 | 0},${38 + r() * 26 | 0},${12 + r() * 12 | 0},${0.18 + r() * 0.3})`;
      g.lineWidth = 0.8 + r() * 1.6;
      g.beginPath(); g.ellipse(x, y, rad * (1 + r()), rad, r() * 3, 0, Math.PI * (1 + r())); g.stroke();
    }
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(30,12,4,${0.3 + r() * 0.4})`; g.beginPath(); g.arc(r() * W, r() * H, 1 + r() * 2.5, 0, 7); g.fill(); }
    const gl = g.createLinearGradient(0, 0, 0, H); gl.addColorStop(0, 'rgba(255,220,170,.18)'); gl.addColorStop(0.5, 'rgba(0,0,0,0)'); gl.addColorStop(1, 'rgba(0,0,0,.25)');
    g.fillStyle = gl; g.fillRect(0, 0, W, H);
  });
}
function clusterTexture() {
  return canvasTex(1024, 300, (g, W, H) => {
    g.fillStyle = '#121212'; g.fillRect(0, 0, W, H);
    const dial = (cx, cy, R, max, step, label, needle) => {
      g.fillStyle = '#050505'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
      g.strokeStyle = '#b9b9b9'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
      for (let v = 0; v <= max; v += step / 2) {
        const a = a0 + (a1 - a0) * v / max, major = v % step === 0;
        g.strokeStyle = '#f2f2f2'; g.lineWidth = major ? 4 : 2;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * R * (major ? 0.78 : 0.85), cy + Math.sin(a) * R * (major ? 0.78 : 0.85));
        g.lineTo(cx + Math.cos(a) * R * 0.93, cy + Math.sin(a) * R * 0.93); g.stroke();
        if (major) { g.fillStyle = '#f2f2f2'; g.font = `bold ${R * 0.16 | 0}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(v), cx + Math.cos(a) * R * 0.6, cy + Math.sin(a) * R * 0.6); }
      }
      g.fillStyle = '#d0d0d0'; g.font = `${R * 0.12 | 0}px Arial`; g.fillText(label, cx, cy + R * 0.42);
      const na = a0 + (a1 - a0) * needle;
      g.strokeStyle = '#ff5a1f'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(na) * R * 0.86, cy + Math.sin(na) * R * 0.86); g.stroke();
      g.fillStyle = '#222'; g.beginPath(); g.arc(cx, cy, R * 0.09, 0, 7); g.fill();
    };
    dial(300, 150, 128, 120, 20, 'MPH  km/h', 0.05);
    dial(640, 150, 128, 7, 1, 'RPM x1000', 0.12);
    // the small gauges between and beside: fuel, temp, volts, oil
    for (const [x, y] of [[470, 85], [470, 215], [860, 85], [860, 215], [110, 150]]) {
      g.fillStyle = '#050505'; g.beginPath(); g.arc(x, y, 46, 0, 7); g.fill(); g.strokeStyle = '#9a9a9a'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = '#ff5a1f'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y + 10); g.lineTo(x - 22, y - 18); g.stroke();
    }
  });
}
// The digital cluster (the LeBaron's electronic dash): green vacuum-fluorescent figures for the speed, a bar graph for
// the revs, fuel and temperature bars. A live canvas, redrawn when the numbers change (cluster.update)
function createLcdCluster() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 300;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const GREEN = '#5dff9b', DIM = 'rgba(93,255,155,0.09)';
  let last = '';
  function draw(kmh, rpm, gear) {
    const key = `${kmh}|${Math.round(rpm / 250)}|${gear}`;
    if (key === last) return;
    last = key;
    g.fillStyle = '#020a05'; g.fillRect(0, 0, 1024, 300);
    g.strokeStyle = '#1d3a26'; g.lineWidth = 6; g.strokeRect(6, 6, 1012, 288);
    g.shadowColor = GREEN; g.shadowBlur = 18;
    // the speed, big, with ghost segments behind it like a real VFD
    g.font = 'bold 170px "Courier New", monospace'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = DIM; g.fillText('888', 520, 225);
    g.fillStyle = GREEN; g.fillText(String(kmh).padStart(3, ' '), 520, 225);
    g.font = 'bold 34px Arial'; g.textAlign = 'left'; g.fillText('KM/H', 535, 225);
    // revs: 30 segments across the top, the last few red
    const n = 30, lit = Math.round(n * Math.min(1, rpm / 6000));
    for (let i = 0; i < n; i++) {
      const x = 60 + i * 30, h = 14 + i * 1.3;
      g.fillStyle = i < lit ? (i > 24 ? '#ff5a3a' : GREEN) : DIM;
      g.fillRect(x, 58 - h, 22, h);
    }
    g.font = 'bold 22px Arial'; g.fillStyle = GREEN; g.fillText('RPM x1000', 60, 86);
    // gear, fuel, temp
    g.font = 'bold 46px Arial'; g.textAlign = 'center';
    for (const [i, l] of ['P', 'R', 'N', 'D', '2', '1'].entries()) { g.fillStyle = l === gear ? GREEN : DIM; g.fillText(l, 700 + i * 50, 140); }
    for (const [row, label, v] of [[0, 'FUEL', 0.72], [1, 'TEMP', 0.5]]) {
      g.font = 'bold 22px Arial'; g.textAlign = 'left'; g.fillStyle = GREEN; g.fillText(label, 690, 190 + row * 50);
      for (let i = 0; i < 12; i++) { g.fillStyle = i < Math.round(12 * v) ? GREEN : DIM; g.fillRect(770 + i * 18, 172 + row * 50, 12, 22); }
    }
    g.shadowBlur = 0;
    tex.needsUpdate = true;
  }
  draw(0, 850, 'P');
  return { texture: tex, update: (kmh, rpm, gear) => draw(Math.max(0, Math.min(199, Math.round(kmh))), rpm, gear) };
}
function radioTexture() {
  return canvasTex(512, 200, (g, W, H) => {
    const sv = g.createLinearGradient(0, 0, 0, H); sv.addColorStop(0, '#e9eaec'); sv.addColorStop(1, '#a9acb0');
    g.fillStyle = sv; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#7b7e82'; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
    g.fillStyle = '#0b1a0f'; g.fillRect(205, 40, 150, 52); // the display
    g.fillStyle = '#58ff9a'; g.font = 'bold 40px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('9:45', 280, 68);
    g.fillStyle = '#3a3d40'; g.fillRect(205, 108, 150, 20); // cassette slot
    g.fillStyle = '#111'; g.fillRect(212, 116, 136, 4);
    for (const x of [60, 450]) { // the knobs
      const k = g.createRadialGradient(x - 8, 70, 4, x, 78, 34); k.addColorStop(0, '#ffffff'); k.addColorStop(1, '#8a8d91');
      g.fillStyle = k; g.beginPath(); g.arc(x, 78, 30, 0, 7); g.fill();
    }
    for (let i = 0; i < 5; i++) { // the equalizer's sliders
      const x = 118 + i * 17; g.fillStyle = '#55585c'; g.fillRect(x, 50, 4, 80); g.fillStyle = '#f4f4f4'; g.fillRect(x - 5, 70 + (i % 3) * 14, 14, 9);
    }
    for (let i = 0; i < 6; i++) { g.fillStyle = '#d4d6d8'; g.fillRect(150 + i * 38, 150, 30, 24); g.strokeStyle = '#6b6e72'; g.lineWidth = 2; g.strokeRect(150 + i * 38, 150, 30, 24); }
    g.fillStyle = '#333'; g.font = 'bold 15px Arial'; g.textAlign = 'left'; g.fillText('INFINITY', 380, 26);
  });
}
function climateTexture() {
  return canvasTex(512, 150, (g, W, H) => {
    const sv = g.createLinearGradient(0, 0, 0, H); sv.addColorStop(0, '#dcdee0'); sv.addColorStop(1, '#9fa2a6');
    g.fillStyle = sv; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#74777b'; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
    for (let i = 0; i < 7; i++) { g.fillStyle = '#eef0f2'; g.fillRect(40 + i * 42, 52, 34, 26); g.strokeStyle = '#5d6064'; g.lineWidth = 2; g.strokeRect(40 + i * 42, 52, 34, 26); }
    g.fillStyle = '#2a2d30'; g.fillRect(40, 96, 290, 8);
    const k = g.createRadialGradient(415, 68, 4, 420, 75, 38); k.addColorStop(0, '#fff'); k.addColorStop(1, '#7d8084');
    g.fillStyle = k; g.beginPath(); g.arc(420, 75, 34, 0, 7); g.fill();
  });
}
function ventTexture() {
  return canvasTex(128, 128, (g, W) => {
    g.fillStyle = '#9b9ea2'; g.fillRect(0, 0, W, W);
    g.fillStyle = '#121212'; g.fillRect(10, 10, W - 20, W - 20);
    for (let y = 18; y < W - 14; y += 12) { g.fillStyle = '#2e2e2e'; g.fillRect(14, y, W - 28, 5); }
  });
}

// ---------- geometry helpers ----------
const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
};

// The body's side profile (z, y), extruded across the car: wheel arches cut into the bottom, the cabin tub cut
// into the top between the cowl and the rear deck
function bodyProfile() {
  const s = new THREE.Shape();
  const R = 0.385, yb = 0.27, wy = L.wheelRadius;
  const arch = (zc) => {
    const a0 = Math.asin((yb - wy) / R);
    for (let i = 0; i <= 18; i++) { // from the rear side of the arch over the top to its front
      const a = Math.PI - a0 - (i / 18) * (Math.PI - 2 * a0);
      s.lineTo(zc + Math.cos(a) * R, wy + Math.sin(a) * R);
    }
  };
  s.moveTo(L.zRear + 0.04, yb);
  arch(-L.wheelZ);
  arch(L.wheelZ);
  s.lineTo(L.zFront - 0.04, yb);
  s.lineTo(L.zFront, 0.36);
  s.lineTo(L.zFront, 0.68);
  s.lineTo(L.zFront - 0.07, 0.765);
  s.lineTo(1.6, 0.8);
  s.lineTo(L.cowlZ, 0.845);
  s.lineTo(L.cowlZ, L.floorY);
  s.lineTo(L.deckZ, L.floorY);
  s.lineTo(L.deckZ, L.beltY);
  s.lineTo(-2.08, 0.865);
  s.lineTo(L.zRear + 0.02, 0.83);
  s.lineTo(L.zRear, 0.36);
  s.closePath();
  const bevel = 0.025;
  const depth = (L.halfWidth - bevel) * 2;
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.018, bevelSegments: 3, curveSegments: 4 });
  geo.rotateY(-Math.PI / 2); // shape x -> world z, extrusion -> world -x
  geo.translate(depth / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function pentastar(mat) {
  const s = new THREE.Shape();
  const r = 0.042;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + i * (Math.PI * 2 / 5);
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const hole = new THREE.Path();
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + i * (Math.PI * 2 / 5), q = r * 0.42;
    i ? hole.lineTo(Math.cos(a) * q, Math.sin(a) * q) : hole.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 });
  g.translate(0, 0, -0.006);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

// ---------- the car ----------
function buildLeBaron({ plateTexture = null } = {}) {
  const root = new THREE.Group();
  root.name = 'LeBaronTownAndCountry';

  const paint = new THREE.MeshPhysicalMaterial({ color: 0x030405, metalness: 0, roughness: 0.55, clearcoat: 0.12, clearcoatRoughness: 0.35, specularIntensity: 0.18 });
  paint.envMapIntensity = 0.06;
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e9ec, metalness: 1, roughness: 0.1 });
  const bumperGrey = new THREE.MeshStandardMaterial({ color: 0x3d4043, metalness: 0.15, roughness: 0.55 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.85 });
  const leather = new THREE.MeshStandardMaterial({ color: 0xd8c39b, roughness: 0.62 });
  const carpet = new THREE.MeshStandardMaterial({ color: 0xb9a27a, roughness: 0.95 });
  const tanTrim = new THREE.MeshStandardMaterial({ color: 0xd9c08c, roughness: 0.45 });
  const lens = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 0.6, roughness: 0.12, emissive: 0xfff3d6, emissiveIntensity: 0.25 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xff9a1f, roughness: 0.3, emissive: 0xff7a00, emissiveIntensity: 0.15 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xbfd2dc, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });

  // Brake (x) & reverse (w) lamps read the controller's carState uniform, as the stock car's material does
  let carState;
  const taillight = new THREE.MeshStandardNodeMaterial ? new THREE.MeshStandardNodeMaterial({ color: 0x7a0a08, roughness: 0.25 }) : new THREE.MeshStandardMaterial({ color: 0x7a0a08 });
  const reverseLamp = new THREE.MeshStandardNodeMaterial ? new THREE.MeshStandardNodeMaterial({ color: 0xdddddd, roughness: 0.2 }) : new THREE.MeshStandardMaterial({ color: 0xdddddd });
  if (TSL.uniform && TSL.color && TSL.float) {
    carState = TSL.uniform(new THREE.Vector4(0, 0, 0, 0));
    taillight.emissiveNode = TSL.color(0xff1608).mul(TSL.float(0.35).add(carState.x.mul(4.0)));
    reverseLamp.emissiveNode = TSL.color(0xffffff).mul(carState.w.mul(3.0));
  } else {
    carState = { value: new THREE.Vector4() };
  }

  // body
  const body = new THREE.Mesh(bodyProfile(), paint);
  body.castShadow = true; body.receiveShadow = true;
  root.add(body);

  // cabin side walls (the doors' upper halves) & the folded top's boot behind the rear seat
  for (const s of [1, -1]) root.add(box(0.07, L.beltY - L.floorY, L.cowlZ - L.deckZ, paint, s * (L.halfWidth - 0.035), (L.beltY + L.floorY) / 2, (L.cowlZ + L.deckZ) / 2));
  const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 1.35, 4, 12), new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.7 }));
  boot.rotation.z = Math.PI / 2; boot.position.set(0, L.beltY + 0.035, L.deckZ - 0.04); boot.scale.set(1, 1, 0.75);
  root.add(boot);
  // chrome belt moulding along the top of the doors & deck
  for (const s of [1, -1]) root.add(box(0.03, 0.018, 3.9, chrome, s * (L.halfWidth + 0.01), L.beltY + 0.004, -0.1));

  // woodgrain side panels (alpha-cut round the wheel arches)
  const woodLen = WOOD.z1 - WOOD.z0, woodH = WOOD.y1 - WOOD.y0;
  for (const s of [1, -1]) {
    const mat = new THREE.MeshStandardMaterial({ map: woodPanelTexture(s < 0), roughness: 0.32, metalness: 0.05, alphaTest: 0.5, transparent: false });
    const g = new THREE.PlaneGeometry(woodLen, woodH);
    g.rotateY(s * Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(s * (L.halfWidth + 0.006), (WOOD.y0 + WOOD.y1) / 2, (WOOD.z0 + WOOD.z1) / 2);
    m.receiveShadow = true;
    root.add(m);
  }

  // hood: centre spine, twin louvres, chrome leading edge, the Pentastar
  const spine = box(0.1, 0.025, 1.4, paint, 0, 0.82, 1.48);
  spine.rotation.x = Math.atan2(0.845 - 0.765, L.zFront - 0.07 - L.cowlZ) * 0.9;
  root.add(spine);
  const louvreMat = new THREE.MeshStandardMaterial({ map: stripeTexture('#050505', '#2c2e31', 14, false), roughness: 0.5, metalness: 0.4 });
  for (const s of [1, -1]) {
    const lv = box(0.26, 0.018, 0.3, louvreMat, s * 0.2, 0.828, 1.5);
    lv.rotation.x = -0.035;
    root.add(lv);
  }
  root.add(box(1.32, 0.02, 0.03, chrome, 0, 0.768, L.zFront - 0.06));
  const crystal = new THREE.MeshPhysicalMaterial({ color: 0xeef4ff, metalness: 0.2, roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.55, flatShading: true });
  const orn = new THREE.Group();
  orn.position.set(0, 0.79, L.zFront - 0.14);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 0.05, 8), chrome); stem.position.y = 0.025; orn.add(stem);
  const frame = pentastar(chrome); frame.scale.setScalar(1.35); frame.position.y = 0.095; orn.add(frame);
  // the faceted crystal: a shallow five-sided pyramid each side of the frame
  for (const s of [1, -1]) {
    const gem = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.016, 5), crystal);
    gem.rotation.x = s * Math.PI / 2; gem.rotation.y = Math.PI / 2; gem.position.set(0, 0.095, s * 0.012);
    orn.add(gem);
  }
  root.add(orn);

  // fascia: waterfall grille, quad headlamps, wraparound amber corners
  const grilleBars = new THREE.MeshStandardMaterial({ map: stripeTexture('#0b0b0b', '#c9ced3', 22), metalness: 0.8, roughness: 0.25 });
  root.add(box(0.54, 0.26, 0.04, chrome, 0, 0.555, L.zFront + 0.005));
  root.add(box(0.48, 0.22, 0.02, grilleBars, 0, 0.555, L.zFront + 0.03));
  for (const s of [1, -1]) {
    root.add(box(0.5, 0.15, 0.035, chrome, s * 0.56, 0.585, L.zFront + 0.004));
    for (const k of [0, 1]) root.add(box(0.2, 0.11, 0.02, lens, s * (0.44 + k * 0.22), 0.585, L.zFront + 0.024));
    const corner = box(0.07, 0.11, 0.14, amber, s * (L.halfWidth - 0.03), 0.585, L.zFront - 0.05);
    root.add(corner);
    root.add(box(0.14, 0.05, 0.02, amber, s * 0.5, 0.41, L.zFront + 0.15)); // parking lamps in the bumper
  }

  // bumpers: grey 5-mph bumpers with black guards
  const bumperShape = (z, dir) => {
    const b = box(L.halfWidth * 2 + 0.04, 0.17, 0.14, bumperGrey, 0, 0.36, z + dir * 0.07);
    root.add(b);
    root.add(box(L.halfWidth * 2 + 0.05, 0.03, 0.02, rubber, 0, 0.4, z + dir * 0.145));
    for (const s of [1, -1]) root.add(box(0.12, 0.13, 0.12, rubber, s * 0.33, 0.27, z + dir * 0.2));
  };
  bumperShape(L.zFront, 1);
  bumperShape(L.zRear, -1);

  // rear: full-width taillamp band, reverse lamps, chrome surround
  root.add(box(1.66, 0.2, 0.03, chrome, 0, 0.66, L.zRear - 0.01));
  for (const s of [1, -1]) {
    root.add(box(0.62, 0.15, 0.02, taillight, s * 0.5, 0.66, L.zRear - 0.028));
    root.add(box(0.12, 0.15, 0.021, reverseLamp, s * 0.13, 0.66, L.zRear - 0.028));
  }

  // the LeBaron script on the deck lid, right-hand side, and the taillamps' chrome ribs
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.08), new THREE.MeshStandardMaterial({ map: canvasTex(512, 128, (g) => {
    g.font = 'italic bold 92px Georgia, serif'; g.fillStyle = '#e8ebee'; g.strokeStyle = '#7d8187'; g.lineWidth = 3;
    g.fillText('LeBARON', 20, 96); g.strokeText('LeBARON', 20, 96);
    g.beginPath(); g.moveTo(60, 110); g.quadraticCurveTo(250, 128, 470, 80); g.lineWidth = 6; g.strokeStyle = '#e8ebee'; g.stroke();
  }), transparent: true, alphaTest: 0.3, metalness: 0.8, roughness: 0.2 }));
  badge.position.set(-0.45, 0.79, L.zRear - 0.012); badge.rotation.y = Math.PI;
  root.add(badge);
  for (let k = 0; k < 5; k++) root.add(box(1.62, 0.006, 0.006, chrome, 0, 0.6 + k * 0.03, L.zRear - 0.042));

  // number plates
  if (plateTexture) {
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture, roughness: 0.3 });
    for (const [z, y, rot] of [[L.zFront + 0.15, 0.335, 0], [L.zRear - 0.15, 0.36, Math.PI]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.15), plateMat);
      p.position.set(0, y, z); p.rotation.y = rot;
      root.add(p);
    }
  }

  // windscreen: chrome frame & glass, raked back from the cowl
  const rake = 0.88; // radians from vertical
  const wsH = 0.74, wsW = 1.5;
  const ws = new THREE.Group();
  ws.position.set(0, L.beltY - 0.01, L.cowlZ - 0.04);
  ws.rotation.x = -rake;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(wsW, wsH), glass);
  pane.position.y = wsH / 2;
  ws.add(pane);
  ws.add(box(wsW + 0.04, 0.03, 0.03, chrome, 0, wsH, 0));
  for (const s of [1, -1]) ws.add(box(0.03, wsH, 0.03, chrome, s * (wsW / 2 + 0.01), wsH / 2, 0));
  ws.add(box(0.12, 0.03, 0.012, rubber, 0, wsH - 0.06, -0.03)); // mirror
  root.add(ws);
  for (const s of [1, -1]) { // door mirrors
    const mirror = box(0.1, 0.08, 0.14, paint, s * (L.halfWidth + 0.08), L.beltY + 0.07, L.cowlZ - 0.12);
    root.add(mirror);
  }

  // interior: carpet, dash, seats, wheel
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.halfWidth * 2 - 0.14, L.cowlZ - L.deckZ), carpet);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, L.floorY + 0.005, (L.cowlZ + L.deckZ) / 2);
  root.add(floor);
  // the dashboard, after photos of the car's own: a tan pad with a rolled lip, a band of burl walnut across its face, analog
  // speedometer and tachometer in a dark cluster, the silver cassette stereo with its green clock and the climate panel
  // under it, louvered vents and the glovebox. Its faces look back at the driver (-z)
  const faceZ = L.cowlZ - 0.27;
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xcdb28a, roughness: 0.7 });
  root.add(box(L.halfWidth * 2 - 0.14, 0.22, 0.3, dashMat, 0, 0.77, L.cowlZ - 0.12));
  root.add(box(L.halfWidth * 2 - 0.14, 0.05, 0.36, dashMat, 0, 0.895, L.cowlZ - 0.14)); // the pad
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, L.halfWidth * 2 - 0.14, 16), dashMat);
  lip.rotation.z = Math.PI / 2; lip.position.set(0, 0.885, faceZ - 0.04); root.add(lip);
  const facePlane = (w, h, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.y = Math.PI; m.position.set(x, y, z); root.add(m); return m;
  };
  const burl = new THREE.MeshStandardMaterial({ map: burlTexture(), roughness: 0.25, metalness: 0.05 });
  facePlane(L.halfWidth * 2 - 0.2, 0.13, burl, 0, 0.8, faceZ - 0.002);
  // the instrument cluster in its hood, behind the wheel
  root.add(box(0.5, 0.03, 0.08, dashMat, 0.37, 0.88, faceZ - 0.02)); // hood over the cluster
  const cluster = createLcdCluster();
  facePlane(0.46, 0.13, new THREE.MeshStandardMaterial({ map: cluster.texture, roughness: 0.3, emissive: 0xffffff, emissiveMap: cluster.texture, emissiveIntensity: 0.9 }), 0.37, 0.8, faceZ - 0.008);
  // the centre stack: stereo over climate, in a silver bezel
  root.add(box(0.27, 0.19, 0.02, chrome, -0.03, 0.775, faceZ - 0.006));
  facePlane(0.25, 0.098, new THREE.MeshStandardMaterial({ map: radioTexture(), roughness: 0.35, metalness: 0.4 }), -0.03, 0.82, faceZ - 0.018);
  facePlane(0.25, 0.073, new THREE.MeshStandardMaterial({ map: climateTexture(), roughness: 0.35, metalness: 0.4 }), -0.03, 0.73, faceZ - 0.018);
  // vents: beside the cluster, by the stereo, and at the passenger's side
  const vent = new THREE.MeshStandardMaterial({ map: ventTexture(), roughness: 0.6 });
  for (const x of [0.66, 0.11, -0.66]) facePlane(0.09, 0.09, vent, x, 0.81, faceZ - 0.006);
  // the glovebox, standing a little proud, with its vent above
  root.add(box(0.42, 0.13, 0.03, dashMat, -0.42, 0.74, faceZ - 0.012));
  root.add(box(0.06, 0.012, 0.012, chrome, -0.42, 0.79, faceZ - 0.03));
  facePlane(0.1, 0.06, vent, -0.36, 0.84, faceZ - 0.006);
  // the shifter on the console
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 }));
  knob.position.set(0, 0.8, 0.06); root.add(knob);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.06, 8), chrome); stalk.position.set(0, 0.77, 0.06); root.add(stalk);
  root.add(box(0.12, 0.012, 0.2, new THREE.MeshStandardMaterial({ color: 0x2a2621, roughness: 0.5 }), 0, 0.745, 0.05)); // the PRND21 plate
  // plush seats: pillowed leather in fat horizontal rolls, like the car's own
  const roll = (len, r, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), leather);
    m.rotation.z = Math.PI / 2; m.rotation.x = rx; m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; root.add(m); return m;
  };
  for (const s of [1, -1]) { // front buckets
    const x = s * 0.37;
    root.add(box(0.5, 0.08, 0.5, leather, x, 0.58, -0.12)); // the base
    for (let k = 0; k < 4; k++) roll(0.4, 0.055, x, 0.625, -0.31 + k * 0.125); // the cushion's rolls (low, the driver sits down in it)
    for (const sx of [1, -1]) roll(0.42, 0.045, x + sx * 0.23, 0.655, -0.12).rotation.set(Math.PI / 2, 0, 0); // bolsters
    const back = new THREE.Group(); back.position.set(x, 0.63, -0.42); back.rotation.x = -0.28; root.add(back);
    for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.4, 6, 14), leather);
      m.rotation.z = Math.PI / 2; m.position.set(0, 0.07 + k * 0.1, 0); m.castShadow = true; back.add(m);
    }
    const hr = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 6, 14), leather);
    hr.rotation.z = Math.PI / 2; hr.position.set(0, 0.6, -0.015); back.add(hr); // headrest
  }
  root.add(box(0.2, 0.18, 0.6, leather, 0, 0.72, -0.05)); // console
  root.add(box(0.14, 0.04, 0.32, leather, 0, 0.72, 0.1)); // its raised front, round the shifter
  root.add(box(1.4, 0.08, 0.45, leather, 0, 0.62, -1.0)); // rear bench
  for (let k = 0; k < 3; k++) roll(1.28, 0.055, 0, 0.69, -1.15 + k * 0.13);
  for (let k = 0; k < 3; k++) roll(1.28, 0.055, 0, 0.78 + k * 0.1, -1.27 - k * 0.02);
  for (const s of [1, -1]) root.add(box(0.06, 0.24, 1.9, tanTrim, s * (L.halfWidth - 0.08), 0.75, -0.33)); // door cards

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0.37, 0.86, 0.31);
  wheelGroup.rotation.x = 0.48; // top of the rim leaning back toward the driver
  // the tan two-spoke wheel: a big padded hub with the Pentastar, its spokes running down to the rim like a V
  const wheelTan = new THREE.MeshStandardMaterial({ color: 0xc9ac7c, roughness: 0.55 });
  const rimT = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.017, 12, 48), wheelTan);
  wheelGroup.add(rimT);
  const pad = new THREE.Shape();
  pad.moveTo(-0.075, 0.045); pad.lineTo(0.075, 0.045); pad.lineTo(0.055, -0.05); pad.lineTo(-0.055, -0.05); pad.closePath();
  const padGeo = new THREE.ExtrudeGeometry(pad, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 3 });
  padGeo.translate(0, 0, -0.035);
  wheelGroup.add(new THREE.Mesh(padGeo, wheelTan));
  for (const sx of [1, -1]) {
    const spoke = box(0.032, 0.14, 0.02, wheelTan, sx * 0.075, -0.1, -0.012);
    spoke.rotation.z = sx * 0.55; wheelGroup.add(spoke);
    const line = box(0.006, 0.12, 0.003, new THREE.MeshStandardMaterial({ color: 0x8f7650 }), sx * 0.075, -0.1, -0.024);
    line.rotation.z = sx * 0.55; wheelGroup.add(line);
  }
  const hubStar = pentastar(chrome); hubStar.scale.setScalar(0.42); hubStar.position.set(0, 0.0, -0.05); hubStar.rotation.y = Math.PI;
  wheelGroup.add(hubStar);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), leather);
  column.rotation.x = Math.PI / 2; column.position.z = 0.18; wheelGroup.add(column);
  root.add(wheelGroup);

  root.traverse((o) => { if (o.isMesh && o.material !== glass) o.castShadow = true; });
  return { root, carState, steeringWheel: wheelGroup, cluster };
}

// A tyre with a wire wheel cover on its outer face. The tyre spins about x (the controller sets rotation.x).
function buildLeBaronWheel(side) {
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
  const coverMat = new THREE.MeshStandardMaterial({ map: wireWheelTexture(), metalness: 0.45, roughness: 0.3 });
  const g = new THREE.CylinderGeometry(L.wheelRadius, L.wheelRadius, L.tyreWidth, 36, 1, false);
  g.rotateZ(Math.PI / 2);
  const tyre = new THREE.Mesh(g, tyreMat);
  tyre.castShadow = true;
  const cover = new THREE.Mesh(new THREE.CircleGeometry(L.wheelRadius * 0.74, 40), coverMat);
  cover.rotation.y = side * Math.PI / 2;
  cover.position.x = side * (L.tyreWidth / 2 + 0.002);
  tyre.add(cover);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(L.wheelRadius * 0.74, 24), tyreMat);
  inner.rotation.y = -side * Math.PI / 2;
  inner.position.x = -side * (L.tyreWidth / 2 + 0.002);
  tyre.add(inner);
  return tyre;
}

// 1986 2.2 L Turbo I with the A413 three-speed automatic, front-wheel drive, ~1,250 kg
const LEBARON_POWERTRAIN = {
  mass: 1250, wheelRadius: L.wheelRadius, finalDrive: 3.02, efficiency: 0.82,
  gears: [2.69, 1.55, 1.0], reverse: 2.1,
  idle: 850, stall: 2000, redline: 5800, reverseLimit: 3000, peakTorque: 230, peakPower: 109000,
  shiftTime: 0.45, // a slushbox: lazy shifts
  traction: 4.2, // front-drive, 205/70R14s
  drag: 3.65e-4, // ½ ρ Cd A / m, Cd ≈ 0.40, A ≈ 1.9 m²
  rolling: 0.14,
  brake: 8.2, handbrake: 6
};

Object.assign(window.CITY, { LEBARON: L, buildLeBaron, buildLeBaronWheel, LEBARON_POWERTRAIN });
})();
