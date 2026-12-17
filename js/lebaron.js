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
    grad.addColorStop(0, '#7a4a24'); grad.addColorStop(0.5, '#8d5a2e'); grad.addColorStop(1, '#6e4120');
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

  const paint = new THREE.MeshPhysicalMaterial({ color: 0x050608, metalness: 0.1, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.12 });
  paint.envMapIntensity = 0.35;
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
  ws.add(box(wsW + 0.06, 0.05, 0.05, chrome, 0, wsH, 0));
  for (const s of [1, -1]) ws.add(box(0.05, wsH, 0.05, chrome, s * (wsW / 2 + 0.01), wsH / 2, 0));
  ws.add(box(0.15, 0.04, 0.015, rubber, 0, wsH - 0.07, -0.03)); // mirror
  root.add(ws);
  for (const s of [1, -1]) { // door mirrors
    const mirror = box(0.1, 0.08, 0.14, paint, s * (L.halfWidth + 0.08), L.beltY + 0.07, L.cowlZ - 0.12);
    root.add(mirror);
  }

  // interior: carpet, dash, seats, wheel
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.halfWidth * 2 - 0.14, L.cowlZ - L.deckZ), carpet);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, L.floorY + 0.005, (L.cowlZ + L.deckZ) / 2);
  root.add(floor);
  const dash = box(L.halfWidth * 2 - 0.14, 0.2, 0.3, leather, 0, 0.78, L.cowlZ - 0.12);
  root.add(dash);
  root.add(box(L.halfWidth * 2 - 0.16, 0.03, 0.3, new THREE.MeshStandardMaterial({ color: 0x2a2621, roughness: 0.8 }), 0, 0.885, L.cowlZ - 0.12)); // dash top
  root.add(box(0.36, 0.07, 0.02, new THREE.MeshStandardMaterial({ color: 0x0c0f0d, emissive: 0x2bff8a, emissiveIntensity: 0.04 }), 0.37, 0.84, L.cowlZ - 0.275)); // the digital cluster
  for (const s of [1, -1]) { // front buckets
    const x = s * 0.37;
    root.add(box(0.5, 0.12, 0.5, leather, x, 0.7, -0.12));
    const back = box(0.5, 0.46, 0.13, leather, x, 0.93, -0.42);
    back.rotation.x = -0.2; root.add(back);
    root.add(box(0.26, 0.13, 0.09, leather, x, 1.22, -0.47)); // headrest
    for (let k = 0; k < 4; k++) root.add(box(0.48, 0.008, 0.012, tanTrim, x, 0.765, -0.32 + k * 0.12)); // pleats
  }
  root.add(box(0.2, 0.18, 0.6, leather, 0, 0.72, -0.05)); // console
  root.add(box(1.4, 0.12, 0.45, leather, 0, 0.7, -1.0)); // rear bench
  const rb = box(1.4, 0.34, 0.12, leather, 0, 0.88, -1.27); rb.rotation.x = -0.2; root.add(rb);
  for (const s of [1, -1]) root.add(box(0.06, 0.24, 1.9, tanTrim, s * (L.halfWidth - 0.08), 0.75, -0.33)); // door cards

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0.37, 0.92, 0.36);
  wheelGroup.rotation.x = 0.55; // top of the rim leaning back toward the driver
  const rimT = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 10, 40), leather);
  wheelGroup.add(rimT);
  wheelGroup.add(box(0.34, 0.025, 0.02, leather, 0, 0, 0));
  const hubW = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), leather);
  hubW.rotation.x = Math.PI / 2; wheelGroup.add(hubW);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), leather);
  column.rotation.x = Math.PI / 2; column.position.z = 0.18; wheelGroup.add(column);
  root.add(wheelGroup);

  root.traverse((o) => { if (o.isMesh && o.material !== glass) o.castShadow = true; });
  return { root, carState, steeringWheel: wheelGroup };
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
