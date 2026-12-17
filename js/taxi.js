(function () {
// js/taxi.js — LeBaron SZN's game: drive the LeBaron as a cab round Toronto.
// Fares wait at the kerb under a yellow beacon. Pull up beside one and stop: they climb into the back seat, name a
// real destination, and the GPS draws the route. On the way they talk: each passenger is a character Claude writes
// (when the page can ask Claude: the artifact's `sample` capability), who knows what's on the radio, the live Pearson
// weather, the time, the street you're on, today's news and how you're driving, and answers what you say (T to type,
// Y to speak). Their lines are voiced (`tts`). Drop them off: meter, tip (their mood and your driving), career cash.
// Without Claude (a local run) a scripted cast keeps the game playable.

const { THREE, GEO } = window.CITY;
const NAV = () => window.CITY.Navigation;

// ---------------------------------------------------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------------------------------------------------
const CSS = `
#szn-hud{position:fixed;left:50%;top:84px;transform:translateX(-50%);z-index:60;display:flex;gap:10px;align-items:center;
  font:600 13px "Helvetica Neue",Arial,sans-serif;color:#1a1208;pointer-events:none}
#szn-hud .pill{background:#f2c94c;border:2px solid #1a1208;border-radius:20px;padding:4px 12px;box-shadow:0 3px 10px rgba(0,0,0,.35)}
#szn-hud .cash{background:#143d22;color:#8dffb0;border-color:#8dffb0}
#szn-hud .logo{background:#0b0b0b;color:#f2c94c;letter-spacing:.12em;border-color:#d9c08c}
#szn-talk{position:fixed;left:50%;transform:translateX(-50%);bottom:140px;z-index:90;width:min(560px,calc(100vw - 660px));min-width:320px;font:14px/1.4 "Helvetica Neue",Arial,sans-serif;
  color:#fff;display:none;flex-direction:column;gap:6px}
#szn-talk.show{display:flex}
#szn-talk .who{display:flex;align-items:baseline;gap:8px;font-weight:700;color:#f2c94c;text-shadow:0 1px 3px #000}
#szn-talk .who small{color:#e8dcc4;font-weight:400}
#szn-talk .log{max-height:34vh;overflow:auto;display:flex;flex-direction:column;gap:5px;padding-right:4px}
#szn-talk .ln{background:rgba(8,6,4,.72);border-radius:8px;padding:6px 9px;border-left:3px solid #f2c94c}
#szn-talk .ln.me{border-left-color:#6fc3ff;align-self:flex-end;background:rgba(6,18,28,.72)}
#szn-talk .ln.ev{border-left-color:#888;color:#cfc6b6;font-style:italic;font-size:12px}
#szn-talk .chips{display:flex;flex-wrap:wrap;gap:5px}
#szn-talk .chips button{background:rgba(242,201,76,.15);color:#ffe9a6;border:1px solid #f2c94c;border-radius:14px;padding:3px 9px;cursor:pointer;font:12px inherit}
#szn-talk .chips button:hover{background:rgba(242,201,76,.35)}
#szn-talk form{display:none;gap:5px}
#szn-talk form.show{display:flex}
#szn-talk input{flex:1;background:rgba(0,0,0,.8);color:#fff;border:1px solid #6fc3ff;border-radius:6px;padding:6px 8px;font:inherit}
#szn-talk .bar{display:flex;gap:6px;align-items:center;font-size:11px;color:#d8cfbf;text-shadow:0 1px 2px #000}
#szn-talk .bar button{background:rgba(0,0,0,.6);color:#fff;border:1px solid #777;border-radius:5px;padding:2px 8px;cursor:pointer;font:inherit}
#szn-talk .bar button.live{border-color:#ff5a5a;color:#ff9a9a}
#szn-talk .typing{color:#f2c94c;font-size:12px;height:14px}
#szn-card{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:70;background:#0e0b08;color:#f4e3c1;border:2px solid #d9c08c;
  border-radius:12px;padding:18px 22px;font:14px/1.5 "Helvetica Neue",Arial,sans-serif;min-width:300px;display:none;box-shadow:0 10px 40px rgba(0,0,0,.6)}
#szn-card h3{margin:0 0 6px;color:#f2c94c;font-size:18px;letter-spacing:.04em}
#szn-card .tot{font-size:24px;color:#8dffb0;font-weight:700}
#szn-card button{margin-top:10px;background:#f2c94c;color:#111;border:0;border-radius:6px;padding:6px 14px;font-weight:700;cursor:pointer}
#szn-help{position:fixed;left:14px;top:150px;z-index:60;font:12px/1.45 "Helvetica Neue",Arial,sans-serif;color:#f4e3c1;background:rgba(14,10,6,.78);
  border:1px solid #6b4a2b;border-radius:8px;padding:8px 10px;max-width:250px}
#szn-help b{color:#f2c94c}
#szn-help .x{float:right;cursor:pointer;color:#a08a6a}
`;

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const money = (v) => `$${v.toFixed(2)}`;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------------------------------------------------------------------------------------------------------------------
// Passengers' looks: a simple figure, standing at the kerb waving, or seated in the back
// ---------------------------------------------------------------------------------------------------------------------
const SKIN = [0xf1c8a8, 0xe0ac86, 0xc68a5f, 0x9a6440, 0x6e4528, 0x4a2c1a];
const CLOTH = [0x2d4a7a, 0x7a2d2d, 0x2d7a4e, 0x444444, 0xd9c08c, 0x8a5a9e, 0xe07a2d, 0x1d1d1d, 0xe8e8e8, 0x2a6f7a];
const HAIR = [0x1a1410, 0x3b2616, 0x6b4a2b, 0xb9925a, 0x9a9a9a, 0xe0d6c4, 0x7a1f12];
function makeFigure(seed = Math.random()) {
  const r = (n) => Math.floor((seed * 9301 + n * 49297) % 233280 / 233280 * 1000);
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: SKIN[r(1) % SKIN.length], roughness: 0.7 });
  const shirt = new THREE.MeshStandardMaterial({ color: CLOTH[r(2) % CLOTH.length], roughness: 0.8 });
  const pants = new THREE.MeshStandardMaterial({ color: CLOTH[r(3) % CLOTH.length], roughness: 0.85 });
  const hair = new THREE.MeshStandardMaterial({ color: HAIR[r(4) % HAIR.length], roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.42, 4, 10), shirt); torso.position.y = 1.18; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin); head.position.y = 1.62; g.add(head);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 8, 0, Math.PI * 2, 0, Math.PI * (0.35 + (r(5) % 30) / 100)), hair);
  hr.position.y = 1.635; g.add(hr);
  const legs = [];
  for (const s of [1, -1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.62, 4, 8), pants); leg.position.set(s * 0.09, 0.48, 0); g.add(leg); legs.push(leg);
  }
  const arms = [];
  for (const s of [1, -1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.25, 1.38, 0);
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.5, 4, 8), shirt); a.position.y = -0.28; arm.add(a);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin); hand.position.y = -0.58; arm.add(hand);
    g.add(arm); arms.push(arm);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, arms, legs, head, mats: { skin, shirt, pants, hair } };
}
function sitFigure(f) {
  for (const l of f.legs) { l.rotation.x = -Math.PI / 2; l.position.set(l.position.x, 0.08, 0.28); }
  f.arms[0].rotation.x = -0.5; f.arms[1].rotation.x = -0.5;
  f.group.position.y = -0.9;
}

// A tall, soft yellow beam, the waiting fare's beacon (visible over the roofs)
function makeBeacon() {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 60, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 30; g.add(beam);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 40),
    new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  g.userData.ring = ring;
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Where: kerbside pickup spots on the road graph, and named destinations (the City's POIs & landmarks)
// ---------------------------------------------------------------------------------------------------------------------
let ROADS = null;
function roadSegments() {
  if (ROADS) return ROADS;
  const RG = GEO.roadGraph, raised = new Set();
  for (let i = 0; i < (RG.raised || []).length; i += 2) raised.add(RG.raised[i]);
  ROADS = [];
  for (const l of RG.links) {
    const [a, b, nameIdx, w, , , inner, rank, innerH] = l;
    if (raised.has(a) || raised.has(b) || (innerH && innerH.length) || !(rank >= 1 && rank <= 4) || w > 22) continue;
    const pts = [RG.nodes[2 * a], RG.nodes[2 * a + 1], ...inner, RG.nodes[2 * b], RG.nodes[2 * b + 1]];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const x0 = pts[i], z0 = pts[i + 1], x1 = pts[i + 2], z1 = pts[i + 3];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 25) continue;
      ROADS.push({ x0, z0, x1, z1, len, w, name: RG.names[nameIdx] || '' });
    }
  }
  return ROADS;
}
function kerbSpotNear(px, pz, minD, maxD, avoid = []) {
  const segs = roadSegments();
  for (let tries = 0; tries < 400; tries++) {
    const s = segs[(Math.random() * segs.length) | 0];
    const t = rand(0.25, 0.75);
    const cx = s.x0 + (s.x1 - s.x0) * t, cz = s.z0 + (s.z1 - s.z0) * t;
    const d = Math.hypot(cx - px, cz - pz);
    if (d < minD || d > maxD) continue;
    if (avoid.some((a) => Math.hypot(a.x - cx, a.z - cz) < 120)) continue;
    // the right-hand kerb (Toronto drives on the right) of one direction, chosen at random
    const dx = (s.x1 - s.x0) / s.len, dz = (s.z1 - s.z0) / s.len, side = Math.random() < 0.5 ? 1 : -1;
    const off = s.w / 2 + 1.1;
    return { x: cx - dz * off * side, z: cz + dx * off * side, roadX: cx, roadZ: cz, street: s.name, faceX: dz * side, faceZ: -dx * side };
  }
  return null;
}
let PLACES = null;
const DEST_CATS = new Set(['food', 'hotel', 'leisure', 'shop', 'office', 'health', 'education', 'market', 'transport', 'government']);
function places() {
  if (PLACES) return PLACES;
  PLACES = [];
  for (const [x, z, name, cat] of GEO.pois || []) if (name && DEST_CATS.has(cat) && name.length < 48 && !/^(this|the end|untitled)\b/i.test(name)) PLACES.push({ x, z, name, cat });
  const LMS = GEO.landmarks ? (Array.isArray(GEO.landmarks) ? GEO.landmarks : Object.values(GEO.landmarks)) : [];
  for (const lm of LMS) {
    const name = lm.name || lm[2], x = lm.x ?? lm[0], z = lm.z ?? lm[1];
    if (name && Number.isFinite(x) && Number.isFinite(z)) for (let k = 0; k < 12; k++) PLACES.push({ x, z, name, cat: 'landmark' });
  }
  return PLACES;
}
function destinationFrom(x, z) {
  const P = places();
  for (let tries = 0; tries < 300; tries++) {
    const p = P[(Math.random() * P.length) | 0];
    const d = Math.hypot(p.x - x, p.z - z);
    if (d > 700 && d < 4200) return { kind: 'place', ...p, straight: d };
  }
  const p = P[(Math.random() * P.length) | 0];
  return { kind: 'place', ...p, straight: Math.hypot(p.x - x, p.z - z) };
}
const where = (x, z) => {
  try { return window.CITY.getLocationLabel?.(x, z) || window.CITY.districtAt?.(x, z) || 'downtown Toronto'; } catch { return 'downtown Toronto'; }
};

// ---------------------------------------------------------------------------------------------------------------------
// The voice of the city: Claude when the page can ask it, else a scripted cast
// ---------------------------------------------------------------------------------------------------------------------
const VOICES = ['buttery', 'airy', 'glassy', 'rounded'];
const ARCHETYPES = [
  'a Bay Street analyst heading somewhere they would rather not say', 'a retired TTC streetcar operator from Leslieville',
  'a nurse coming off a twelve-hour shift at a downtown hospital', 'a Raptors-obsessed university student from Scarborough',
  'a Portuguese-Canadian contractor from Little Portugal', 'a Korean-Canadian chef from Koreatown on her night off',
  'a Bay Area tech founder in town for a conference who keeps comparing Toronto to San Francisco',
  'a jazz bassist who plays the Rex on Queen West', 'a Somali-Canadian city planner from Rexdale with strong opinions about transit',
  'a Rosedale grandmother who has lived in the city since 1961', 'a Filipino-Canadian personal support worker doing two jobs',
  'a Leafs season-ticket holder in a terrible mood', 'a film location scout working on an American production pretending Toronto is Chicago',
  'a Tamil-Canadian dentist from Markham who drives a nicer car than this and wants you to know it',
  'a busker who plays Gordon Lightfoot covers at Union Station', 'a first-year Queen\'s Park staffer who cannot stop talking shop',
  'a Jamaican-Canadian barber from Eglinton West with a view on everything', 'an Iranian-Canadian real estate agent who sees every street as a listing',
  'a Quebecois hockey scout who thinks Toronto is overrated', 'a vintage car nerd who cannot believe they got a ride in a Town & Country',
  'a crypto trader who lost a lot in the last downturn and is weirdly calm about it', 'a stand-up comic heading to a set at Comedy Bar',
  'a Ukrainian-Canadian piano teacher from Bloor West Village', 'an Indigenous artist from Wiikwemkoong in the city for a gallery opening'
];

function searchedWeather() { try { return sessionStorage.getItem(NEWS_KEY + ':weather') || ''; } catch { return ''; } }
function context(game) {
  const car = game.car(), C = window.CITY;
  const sky = window.__CITY_APP?.liveSky?.state?.() || {};
  const reading = game.weatherReading?.() || null;
  const np = C.Radio?.nowPlaying?.();
  return {
    time: sky.clock || new Date().toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' }),
    weather: reading ? `${reading.condition || sky.condition || ''}, ${Math.round(reading.temp)}°C at Pearson` : (searchedWeather() || sky.condition || 'not sure'),
    location: car ? where(car.position.x, car.position.z) : '',
    speedKmh: car ? Math.round(Math.abs(car.speed) * 3.6) : 0,
    radio: np ? `${np.station}: "${np.title}"${np.artist ? ' by ' + np.artist : ''}` : 'the radio is off',
    date: new Date().toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Toronto' })
  };
}

const RULES = `You are writing one passenger in "LeBaron SZN", a GTA-style taxi game set in real present-day Toronto. The driver (the player) drives a black 1986 Chrysler LeBaron Town & Country convertible with woodgrain sides, top down, working as an unofficial cab. Write like the best open-world game dialogue: specific, funny, human, a real point of view, Toronto details that ring true (streets, neighbourhoods, the TTC, the Leafs and Raptors, condos, the weather, Tim Hortons), reacting to what is actually happening on the drive. Short spoken lines (1 to 3 sentences, under 45 words), the way people talk in a car: no stage directions, no emoji, no asterisks. Stay in character. The character has their own opinions (on music, the city, politics, whatever) and may disagree with the driver, tease them, or change the subject; keep politics like real cab banter: opinions, not lectures, no slurs or hate. Never claim to be an AI. If you mention a news item, only use ones from the news list given, as things the character heard; never invent news.`;

// ---- The three services, from the Claude artifact host when the game runs there, else from this browser:
// Claude through the Anthropic API with the player's own key (kept in this browser only), the browser's own speech
// synthesis for voices, and Chrome's speech recognition for talking back.
const KEY_STORE = 'lebaron-szn:anthropic-key';
const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } };
const MODELS = { quick: 'claude-haiku-5-5', default: 'claude-sonnet-5-5', complex: 'claude-opus-5-5' };
function parseJSON(text) {
  const t = String(text || '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw { code: 'bad_json', message: 'no JSON in answer' };
  return JSON.parse(t.slice(a, b + 1));
}
function apiSample(key) {
  async function call(prompt, { modelTier = 'default', webSearch = false } = {}) {
    const body = {
      model: MODELS[modelTier] || MODELS.default, max_tokens: 1200,
      messages: [{ role: 'user', content: typeof prompt === 'string' ? prompt : JSON.stringify(prompt) }]
    };
    if (webSearch) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }];
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify(body)
    });
    if (r.status === 429) throw { code: 'rate_limited' };
    if (!r.ok) throw { code: 'api_' + r.status, message: (await r.text()).slice(0, 200) };
    const d = await r.json();
    return (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  }
  const f = async (prompt, opts) => ({ text: await call(prompt, opts), truncated: false });
  f.json = async (prompt, opts) => parseJSON(await call(prompt + '\n\nAnswer with the JSON object only.', opts));
  f.limits = async () => ({ webSearch: true });
  return f;
}
async function claudeAPI() {
  try { const s = window.claude?.use ? await window.claude.use('sample') : null; if (s) return s; } catch { /* */ }
  const key = getKey();
  return key ? apiSample(key) : null;
}
function browserTTS() {
  const S = window.speechSynthesis;
  if (!S || !window.SpeechSynthesisUtterance) return null;
  const pickVoice = (name) => {
    const en = S.getVoices().filter((v) => /^en/i.test(v.lang));
    if (!en.length) return null;
    const i = Math.max(0, ['buttery', 'airy', 'glassy', 'rounded'].indexOf(name));
    const ca = en.filter((v) => /CA|US|GB/.test(v.lang));
    const pool = ca.length >= 4 ? ca : en;
    return pool[(i * 3) % pool.length];
  };
  return {
    speak(text, { voice } = {}) {
      return new Promise((res, rej) => {
        S.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(voice); if (v) u.voice = v;
        u.rate = 1.03; u.pitch = { buttery: 0.9, airy: 1.15, glassy: 1.05, rounded: 0.95 }[voice] || 1;
        u.onend = () => res(); u.onerror = (e) => rej({ code: e.error });
        S.speak(u);
      });
    },
    stop() { S.cancel(); }
  };
}
async function ttsAPI() {
  try { const t = window.claude?.use ? await window.claude.use('tts') : null; if (t) return t; } catch { /* */ }
  return browserTTS();
}
function browserDictation() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  let rec = null;
  const L = { final: [], state: [] };
  const emit = (k, v) => L[k].forEach((f) => f(v));
  return {
    onFinal(f) { L.final.push(f); }, onPartial() {}, onState(f) { L.state.push(f); },
    start() {
      rec = new SR(); rec.lang = 'en-CA'; rec.interimResults = false; rec.continuous = true;
      rec.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) emit('final', { text: e.results[i][0].transcript }); };
      rec.onstart = () => emit('state', { state: 'listening' });
      rec.onend = () => emit('state', { state: 'idle', reason: 'stopped' });
      rec.onerror = () => emit('state', { state: 'idle', reason: 'error' });
      rec.start();
      return Promise.resolve();
    },
    stop() { try { rec?.stop(); } catch { /* */ } return Promise.resolve(); }
  };
}
async function dictationAPI() {
  try { const d = window.claude?.use ? await window.claude.use('dictation') : null; if (d) return d; } catch { /* */ }
  return browserDictation();
}

// Today's news, once per session (cached 45 min): what passengers might have heard about
const NEWS_KEY = 'lebaron-szn:news';
async function newsBrief(sample) {
  try {
    const c = JSON.parse(sessionStorage.getItem(NEWS_KEY) || 'null');
    if (c && Date.now() - c.at < 45 * 60e3) return c.items;
  } catch { /* */ }
  let items = [];
  try {
    const limits = await sample.limits?.();
    if (!limits?.webSearch) return [];
    const today = new Date().toLocaleDateString('en-CA', { dateStyle: 'long', timeZone: 'America/Toronto' });
    const v = await sample.json(`Today is ${today}. Search the web for what people in Toronto are talking about today: 6 current news items (Toronto city news, Ontario and Canadian politics, sports like the Leafs/Raptors/Jays, culture, weather). Also find Toronto's weather right now. Return JSON {"weather":"e.g. -4°C, light snow","items":["one-line neutral summary of each, with the date it happened"]}. Only real, current items you found; no commentary.`, { webSearch: true, modelTier: 'quick' });
    items = Array.isArray(v?.items) ? v.items.filter((s) => typeof s === 'string').slice(0, 6) : [];
    if (typeof v?.weather === 'string') try { sessionStorage.setItem(NEWS_KEY + ':weather', v.weather.slice(0, 80)); } catch { /* */ }
    sessionStorage.setItem(NEWS_KEY, JSON.stringify({ at: Date.now(), items }));
  } catch { /* the drive goes on without the news */ }
  return items;
}

// The scripted cast, for runs where Claude isn't reachable
const SCRIPTED = [
  { name: 'Dot', bio: 'retired TTC operator, 71, Leslieville', voice: 'rounded',
    open: ['Oh, a LeBaron! My husband had one of these. Different colour. Same smell.', 'Woodgrain! Now that is a car. Take me to {dest}, dear.'],
    idle: ['Forty years I drove the 501. You learn this city by its potholes.', 'They keep promising the Ontario Line. I\'ll believe it when I ride it.', 'Is it me or are the condos multiplying when nobody looks?'],
    music: ['What is this, {song}? In my day the radio had a person on it.', 'Turn that up a touch. No, down. No, that\'s fine.'],
    crash: ['Jesus, Mary and Joseph!', 'I drove a streetcar for forty years and never once hit anything that wasn\'t asking for it.'],
    fast: ['Slow down, this isn\'t the Gardiner at three in the morning!'],
    reply: ['You sound like my grandson.', 'Well, that\'s one way to look at it.', 'Ha! You\'re all right.'],
    bye: ['Here\'s fine, dear. Mind the bike lane.'] },
  { name: 'Marcus', bio: 'Raptors-obsessed student, 20, Scarborough', voice: 'airy',
    open: ['Yo, is this a cab? Doesn\'t matter. {dest}, please. This car is hilarious.', 'Bro. Woodgrain. I\'m posting this. {dest}?'],
    idle: ['Scarborough subway extension, man, I\'ll be thirty.', 'You think the Raps make the playoffs? Be honest.', 'Rent in this city is a horror movie.'],
    music: ['Okay {song} is lowkey kind of hard.', 'You got aux? No? Respect, I guess.'],
    crash: ['YO. We good? We good.', 'That\'s coming out of your rating, not mine.'],
    fast: ['Okay Fast and Furious, chill, I got a midterm.'],
    reply: ['Facts.', 'Nah, see, that\'s where you\'re wrong.', 'Ha, okay, okay.'],
    bye: ['Appreciate you, boss. Five stars. Well, four. You hit a thing.'] },
  { name: 'Priya', bio: 'nurse coming off a 12-hour shift, 34, Etobicoke', voice: 'glassy',
    open: ['Thank God. {dest}. Please drive like a normal person.', 'Long shift. {dest}, and nothing that beeps.'],
    idle: ['Twelve hours. My feet are just a rumour now.', 'Everybody has opinions about health care until they\'re in a hallway bed.', 'Is it always this beautiful when you\'re this tired?'],
    music: ['{song}. Fine. As long as it\'s not an alarm.'],
    crash: ['I just spent twelve hours fixing people. Please.'],
    fast: ['I see what speeding does for a living. Ease off.'],
    reply: ['Mm.', 'That\'s fair.', 'You\'re funny. Keep driving.'],
    bye: ['Thank you. Genuinely. Go home safe.'] }
];

// ---------------------------------------------------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------------------------------------------------
function createTaxiGame({ scene, controllerManager, cameraSystem, tourGuide, toast, weatherReading }) {
  const style = el('style'); style.textContent = CSS; document.head.appendChild(style);
  const hud = el('div'); hud.id = 'szn-hud';
  const hLogo = el('div', 'pill logo', 'LEBARON SZN');
  const hStatus = el('div', 'pill', 'Find a fare');
  const hCash = el('div', 'pill cash', '$0.00');
  hud.append(hLogo, hStatus, hCash);
  document.body.appendChild(hud);

  const help = el('div'); help.id = 'szn-help';
  help.innerHTML = `<span class="x">✕</span><b>LeBaron SZN</b><br>Drive to a <b>yellow beacon</b> and stop beside the fare.<br>
    <b>F</b> GPS to the nearest fare · <b>T</b> talk (type) · <b>Y</b> talk (voice)<br><b>V</b> / <b>5</b> chase · <b>7</b> behind the wheel · <b>8</b> dash cam<br>
    <b>L</b> radio · <b>,</b> <b>.</b> tracks · <b>G</b> real-looking city · <b>R</b> back on the road · <b>K</b> this card
    <div class="ai" style="margin-top:6px;border-top:1px solid #6b4a2b;padding-top:6px"></div>`;
  help.querySelector('.x').onclick = () => { help.remove(); try { localStorage.setItem('lebaron-szn:help', '0'); } catch { /* */ } };
  try { if (localStorage.getItem('lebaron-szn:help') !== '0') document.body.appendChild(help); } catch { document.body.appendChild(help); }
  // Passengers: who writes them. On a plain local run the player can give their own Anthropic API key (kept in this
  // browser's storage only, sent only to api.anthropic.com) to get Claude-written passengers instead of the scripted cast
  const aiBox = help.querySelector('.ai');
  function renderAI() {
    aiBox.replaceChildren();
    if (window.claude?.use) { aiBox.textContent = 'Passengers: written by Claude'; return; }
    const k = getKey();
    const label = el('div', '', k ? 'Passengers: Claude (your API key)' : 'Passengers: scripted cast. For Claude-written passengers, paste your Anthropic API key:');
    aiBox.appendChild(label);
    const f = el('form'); f.style.cssText = 'display:flex;gap:4px;margin-top:4px';
    const inp = el('input'); inp.type = 'password'; inp.placeholder = k ? '••••••• saved' : 'sk-ant-…'; inp.autocomplete = 'off';
    inp.style.cssText = 'flex:1;min-width:0;background:#000;color:#fff;border:1px solid #6b4a2b;border-radius:4px;padding:3px 5px';
    inp.addEventListener('keydown', (e) => e.stopPropagation()); inp.addEventListener('keyup', (e) => e.stopPropagation());
    const b = el('button', '', k ? 'Forget' : 'Save'); b.type = 'submit';
    b.style.cssText = 'background:#f2c94c;border:0;border-radius:4px;padding:3px 8px;cursor:pointer;font-weight:700';
    f.append(inp, b);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        if (k && !inp.value.trim()) localStorage.removeItem(KEY_STORE);
        else if (inp.value.trim()) localStorage.setItem(KEY_STORE, inp.value.trim());
      } catch { /* */ }
      inp.value = '';
      claudeAPI().then((s2) => { sample = s2; if (s2) newsBrief(s2).then((n) => { news = n; }); });
      renderAI();
    });
    aiBox.appendChild(f);
  }
  renderAI();
  // Photorealistic Toronto: Google's 3D Tiles, with the player's own Google Maps Platform key (js/photoreal.js)
  const geoBox = el('div'); geoBox.style.cssText = 'margin-top:6px;border-top:1px solid #6b4a2b;padding-top:6px';
  help.appendChild(geoBox);
  function renderGeo() {
    geoBox.replaceChildren();
    const GK = 'lebaron-szn:google-key';
    let k = ''; try { k = localStorage.getItem(GK) || ''; } catch { /* */ }
    geoBox.appendChild(el('div', '', k ? 'Real-looking city: on (G switches it on and off)' : 'Real-looking city (Google 3D Tiles, free through Cesium ion): paste your Cesium ion token:'));
    const f = el('form'); f.style.cssText = 'display:flex;gap:4px;margin-top:4px';
    const inp = el('input'); inp.type = 'password'; inp.placeholder = k ? '••••••• saved' : 'eyJ…'; inp.autocomplete = 'off';
    inp.style.cssText = 'flex:1;min-width:0;background:#000;color:#fff;border:1px solid #6b4a2b;border-radius:4px;padding:3px 5px';
    inp.addEventListener('keydown', (e) => e.stopPropagation()); inp.addEventListener('keyup', (e) => e.stopPropagation());
    const b = el('button', '', k ? 'Forget' : 'Save'); b.type = 'submit';
    b.style.cssText = 'background:#f2c94c;border:0;border-radius:4px;padding:3px 8px;cursor:pointer;font-weight:700';
    f.append(inp, b);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = inp.value.trim();
      try {
        if (k && !v) { localStorage.removeItem(GK); window.CITY.photoreal?.disable(); }
        else if (v) { localStorage.setItem(GK, v); setTimeout(() => window.CITY.photoreal?.enable(), 0); }
      } catch { /* */ }
      inp.value = '';
      renderGeo();
    });
    geoBox.appendChild(f);
  }
  renderGeo();

  const talk = el('div'); talk.id = 'szn-talk';
  const who = el('div', 'who'); const whoName = el('span'); const whoBio = el('small'); who.append(whoName, whoBio);
  const log = el('div', 'log');
  const typing = el('div', 'typing');
  const chips = el('div', 'chips');
  const form = el('form'); const input = el('input'); input.placeholder = 'Say something to your passenger… (Enter)'; input.maxLength = 280;
  form.append(input);
  const bar = el('div', 'bar');
  const bType = el('button', '', 'T  Type'); bType.type = 'button';
  const bMic = el('button', '', 'Y  Speak'); bMic.type = 'button';
  const bVoice = el('button', '', 'Voices: on'); bVoice.type = 'button';
  bar.append(bType, bMic, bVoice);
  talk.append(who, log, typing, chips, form, bar);
  document.body.appendChild(talk);

  const card = el('div'); card.id = 'szn-card'; document.body.appendChild(card);

  // career
  const CAREER = 'lebaron-szn:career';
  let career = { cash: 0, fares: 0, best: 0 };
  try { career = { ...career, ...JSON.parse(localStorage.getItem(CAREER) || '{}') }; } catch { /* */ }
  const saveCareer = () => { try { localStorage.setItem(CAREER, JSON.stringify(career)); } catch { /* */ } };
  hCash.textContent = money(career.cash);

  // services
  let sample = null, tts = null, dict = null, news = [];
  let voicesOn = true;
  claudeAPI().then((s) => { sample = s; if (s) newsBrief(s).then((n) => { news = n; }); });
  ttsAPI().then((t) => { tts = t; if (!t) bVoice.style.display = 'none'; });
  dictationAPI().then((d) => {
    dict = d;
    if (!d) { bMic.style.display = 'none'; return; }
    d.onFinal(({ text }) => { if (text && ride) heard += (heard ? ' ' : '') + text; });
    d.onState(({ state }) => {
      bMic.classList.toggle('live', state === 'listening');
      bMic.textContent = state === 'listening' ? 'Y  Listening… (Y to send)' : 'Y  Speak';
      if (state !== 'listening' && heard.trim()) { const h = heard.trim(); heard = ''; say(h); }
    });
  });
  let heard = '';
  bVoice.onclick = () => { voicesOn = !voicesOn; bVoice.textContent = `Voices: ${voicesOn ? 'on' : 'off'}`; if (!voicesOn) tts?.stop?.(); };

  const car = () => controllerManager.entities?.car || null;
  const inCar = () => controllerManager.activeMode === 'car';

  // The driver: a Microsoft Rocketbox avatar (the engine's own pedestrians, MIT) in a navy jacket and white shirt, given
  // a dark beard and sunglasses and posed at the wheel. A simple stand-in sits there until his file loads.
  // Hidden in the behind-the-wheel view, where you are him.
  let driver = null;
  function seatDriver() {
    const c = car();
    if (!c || driver || !c.chassisPivot) return;
    const seat = new THREE.Group();
    seat.position.set(0.37, 0, -0.2);
    c.chassisPivot.add(seat);
    driver = seat;
    const f = makeFigure(0.4242);
    sitFigure(f);
    f.mats.shirt.color.set(0x2a3a52); f.mats.pants.color.set(0x2c456d); f.mats.hair.color.set(0x1c140e);
    f.group.position.y += 0.6;
    seat.add(f.group);
    loadDriverAvatar(seat, f.group);
  }
  function loadDriverAvatar(seat, standIn) {
    const A = window.CITY.Addons, renderer = window.__CITY_APP?.renderer;
    if (!A?.GLTFLoader || !renderer) return;
    const loader = new A.GLTFLoader().setMeshoptDecoder(A.MeshoptDecoder);
    loader.setKTX2Loader(new A.KTX2Loader().detectSupport(renderer));
    // the jean jacket, white T-shirt & jeans of one Rocketbox avatar (male-adult-12) with the head of another
    // (business-male-02): both on the same Bip01 skeleton, posed alike, each showing only its part
    Promise.all(['male-adult-12', 'business-male-02'].map((id) => loader.loadAsync(`./assets/people/rocketbox/${id}_lod2.glb`))).then(([bodyG, headG]) => {
      let bones = null, root = null;
      for (const [g, keep] of [[bodyG, /body/i], [headG, /head|opacity/i]]) {
        const r = g.scene;
        r.traverse((o) => {
          if (o.isSkinnedMesh) { o.geometry.morphAttributes = {}; o.morphTargetInfluences = undefined; o.frustumCulled = false; }
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.visible = keep.test(o.material?.name || ''); }
        });
        const box = new THREE.Box3().setFromObject(r);
        r.scale.setScalar(1.78 / Math.max(0.5, box.max.y - box.min.y));
        seat.add(r);
        const b = poseSeated(r);
        r.updateMatrixWorld(true);
        const hip = new THREE.Vector3(); b.Pelvis.getWorldPosition(hip);
        seat.worldToLocal(hip);
        r.position.x -= hip.x; r.position.z -= hip.z; r.position.y += 0.6 - hip.y;
        r.updateMatrixWorld(true);
        if (!root) { root = r; bones = b; gripWheel(r, b, seat); } else addShades(r, b);
      }
      avatar = { root, bones, beard: null, face: null };
      seat.remove(standIn);
    }).catch((e) => console.warn('driver avatar', e));
  }
  // Hands on the rim at ten and two: a two-bone solve per arm (shoulder, elbow, hand), elbows dropped and out.
  // The wheel's centre and tilt are js/lebaron.js's, in the car's frame; the seat sits at (0.37, 0, -0.2) in it
  function gripWheel(root, bones, seat) {
    const W = { x: 0.37, y: 0.86, z: 0.31, r: 0.185, tilt: 0.48 };
    const aim = (bone, target) => {
      const child = bone.children.find((c) => c.isBone);
      if (!child) return;
      root.updateMatrixWorld(true);
      const a = new THREE.Vector3(), b = new THREE.Vector3(); bone.getWorldPosition(a); child.getWorldPosition(b);
      const q = new THREE.Quaternion().setFromUnitVectors(b.sub(a).normalize(), target.clone().sub(a).normalize());
      const wq = new THREE.Quaternion(), pq = new THREE.Quaternion();
      bone.getWorldQuaternion(wq); bone.parent.getWorldQuaternion(pq);
      bone.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
      root.updateMatrixWorld(true);
    };
    for (const [k, side] of [['L', 1], ['R', -1]]) {
      const up = bones[`${k}_UpperArm`], fore = bones[`${k}_Forearm`], hand = bones[`${k}_Hand`];
      if (!up || !fore || !hand) continue;
      // the rim point at 10 or 2 o'clock, in the car's frame, then the world's
      const ang = side > 0 ? Math.PI * 0.8 : Math.PI * 0.2; // (+x is the driver's left: 10 o'clock on that side)
      const lx = Math.cos(ang) * W.r * -1, ly = Math.sin(ang) * W.r;
      const p = new THREE.Vector3(W.x + lx, W.y + ly * Math.cos(W.tilt), W.z + ly * Math.sin(W.tilt) - 0.02);
      const R = seat.parent.localToWorld(p);
      root.updateMatrixWorld(true);
      const S = new THREE.Vector3(), E0 = new THREE.Vector3(), H0 = new THREE.Vector3();
      up.getWorldPosition(S); fore.getWorldPosition(E0); hand.getWorldPosition(H0);
      // the wrist stops short of the rim by about a palm, so the hand closes round it rather than through it
      const T = R.clone().sub(R.clone().sub(S).normalize().multiplyScalar(0.075));
      const la = S.distanceTo(E0), lb = E0.distanceTo(H0);
      const toT = T.clone().sub(S); const d = Math.min(toT.length(), la + lb - 1e-3); const dir = toT.normalize();
      // bend: down and outward, in the world (the car's up is near enough the world's for a parked pose)
      const pole = new THREE.Vector3(0, -1, 0).add(seat.parent.localToWorld(new THREE.Vector3(side * 0.6, 0, 0)).sub(seat.parent.localToWorld(new THREE.Vector3())));
      const perp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
      const E = S.clone().add(dir.clone().multiplyScalar(x)).add(perp.multiplyScalar(h));
      aim(up, E);
      aim(fore, T);
      aim(hand, R.clone().add(new THREE.Vector3(0, -0.02, 0)));
    }
  }
  // Turn each limb bone, parent first, to point along a direction in the avatar's own frame (it faces +z, T-pose)
  function poseSeated(root) {
    const bones = {};
    root.traverse((o) => { if (o.isBone) bones[o.name.replace(/^Bip01[ _]?/, '')] = o; });
    const wq = new THREE.Quaternion(), pq = new THREE.Quaternion(), q = new THREE.Quaternion(), rootQ = new THREE.Quaternion();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), cur = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.getWorldQuaternion(rootQ);
    const point = (name, childName, x, y, z) => {
      const bone = bones[name], child = bones[childName];
      if (!bone || !child) return;
      root.updateMatrixWorld(true);
      bone.getWorldPosition(a); child.getWorldPosition(b);
      cur.subVectors(b, a).normalize();
      const want = new THREE.Vector3(x, y, z).normalize().applyQuaternion(rootQ);
      q.setFromUnitVectors(cur, want);
      bone.getWorldQuaternion(wq);
      bone.parent.getWorldQuaternion(pq);
      bone.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
    };
    point('Spine', 'Neck', 0, 1, -0.26); // leaned back in the seat, cruising
    point('Neck', 'Head', 0, 1, 0.12); // (head up, eyes on the road)
    for (const [k, side] of [['L', 1], ['R', -1]]) {
      point(`${k}_Thigh`, `${k}_Calf`, side * 0.12, 0.14, 1); // knees up a little, the low seat
      point(`${k}_Calf`, `${k}_Foot`, side * 0.03, -0.75, 0.45);
      point(`${k}_Foot`, `${k}_Toe0`, 0, -0.2, 1);
      point(`${k}_UpperArm`, `${k}_Forearm`, side * 0.22, -0.55, 0.6);
      point(`${k}_Forearm`, `${k}_Hand`, -side * 0.32, 0.38, 0.85);
    }
    root.updateMatrixWorld(true);
    return bones;
  }
  // Your face on the driver: a photo (cropped to the face, with a soft oval edge) on a curved patch over his face
  const FACE_STORE = 'lebaron-szn:face';
  let avatar = null;
  function setDriverFace(url) {
    if (!avatar) return false;
    const { root, bones } = avatar;
    if (avatar.face) { avatar.face.parent?.remove(avatar.face); avatar.face = null; }
    if (!url) { if (avatar.beard) avatar.beard.visible = true; return true; }
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.04, roughness: 0.75 });
    // the front of a squashed sphere, a little bigger than his head: u runs across the face, v up it
    const geo = new THREE.SphereGeometry(0.105, 32, 24, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.12, Math.PI * 0.78);
    const patch = new THREE.Mesh(geo, mat);
    patch.scale.set(0.95, 1.3, 1.05);
    const s = 1 / root.scale.x;
    const g = new THREE.Group(); g.add(patch); g.scale.setScalar(s);
    root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); bones.Head.getWorldPosition(hp);
    g.position.copy(root.worldToLocal(hp)).add(new THREE.Vector3(0, 0.1 * s, 0.018 * s));
    root.add(g);
    avatar.face = g;
    if (avatar.beard) avatar.beard.visible = false;
    try { localStorage.setItem(FACE_STORE, url); } catch { /* too big for storage: it shows this visit only */ }
    return true;
  }
  // Black wraparound sunglasses on the head bone
  function addShades(root, bones) {
    const head = bones.Head;
    if (!head) return;
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x050608, metalness: 0.7, roughness: 0.08 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.4 });
    const g = new THREE.Group();
    for (const sx of [1, -1]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.006, 20), glassMat);
      lens.rotation.x = Math.PI / 2; lens.scale.set(1.25, 1, 0.85); lens.position.set(sx * 0.033, 0, 0); g.add(lens);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.1), frameMat);
      arm.position.set(sx * 0.068, 0.004, -0.045); g.add(arm);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.005, 0.005), frameMat); g.add(bridge);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.007, 0.007), frameMat); top.position.y = 0.019; g.add(top);
    const s = 1 / root.scale.x;
    root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); head.getWorldPosition(hp);
    g.scale.setScalar(s);
    g.position.copy(root.worldToLocal(hp)).add(new THREE.Vector3(0, 0.118 * s, 0.098 * s));
    root.add(g);
  }
  function addBeard(root, bones) {
    const head = bones.Head;
    if (!head) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0x1b130d, roughness: 1 });
    const g = new THREE.Group();
    const s = 1 / root.scale.x;
    // a full dark beard round the chin and jaw, and a moustache over the mouth (in metres from the head bone, which
    // sits about at the chin; the face looks +z)
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.056, 24, 16), mat);
    chin.scale.set(1.28, 0.82, 0.62); chin.position.set(0, -0.055, 0.072); g.add(chin);
    for (const sx of [1, -1]) { // along the jaw toward the ears
      const jawl = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.05, 4, 10), mat);
      jawl.position.set(sx * 0.052, -0.035, 0.045); jawl.rotation.set(0.3, sx * 0.5, sx * 0.55); g.add(jawl);
    }
    const mo = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.045, 4, 10), mat);
    mo.rotation.z = Math.PI / 2; mo.position.set(0, -0.022, 0.098); g.add(mo);
    root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); head.getWorldPosition(hp);
    g.scale.setScalar(s);
    g.position.copy(root.worldToLocal(hp)).add(new THREE.Vector3(0, 0.075 * s, 0.008 * s));
    root.add(g);
    return g;
  }

  // ------------------------------------------------------------ fares waiting
  const waiting = [];
  function spawnFare() {
    const c = car(); if (!c) return;
    const spot = kerbSpotNear(c.position.x, c.position.z, 110, 520, waiting);
    if (!spot) return;
    const y = (window.CITY.terrainHeightAt?.(spot.x, spot.z) ?? 0) || 0;
    const fig = makeFigure(Math.random());
    fig.group.position.set(spot.x, y, spot.z);
    fig.group.rotation.y = Math.atan2(spot.faceX, spot.faceZ);
    const beacon = makeBeacon(); beacon.position.set(spot.x, y, spot.z);
    scene.add(fig.group, beacon);
    waiting.push({ ...spot, y, fig, beacon, seed: Math.random(), born: performance.now() });
  }
  function removeFare(f) {
    scene.remove(f.fig.group, f.beacon);
    const i = waiting.indexOf(f); if (i >= 0) waiting.splice(i, 1);
  }
  function nearestFare() {
    const c = car(); if (!c) return null;
    let best = null, bd = Infinity;
    for (const f of waiting) { const d = Math.hypot(f.x - c.position.x, f.z - c.position.z); if (d < bd) { bd = d; best = f; } }
    return best ? { f: best, d: bd } : null;
  }

  // ------------------------------------------------------------ the ride
  let ride = null; // { character, dest, fig, start, distance, lastPos, transcript, mood, crashes, topSpeed, ... }
  let busy = false, lastSpoke = 0, lastEventAt = 0;

  function addLine(kind, text) {
    const d = el('div', `ln ${kind}`, kind === 'me' ? text : kind === 'ev' ? text : text);
    log.appendChild(d);
    while (log.children.length > 40) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  function setChips(list) {
    chips.replaceChildren();
    for (const t of (list || []).slice(0, 3)) {
      if (typeof t !== 'string' || !t.trim()) continue;
      const b = el('button', '', t.trim()); b.type = 'button';
      b.onclick = () => say(t.trim());
      chips.appendChild(b);
    }
  }
  async function speak(text) {
    if (!ride) return;
    if (tts && voicesOn) {
      window.CITY.Radio?.duck(true);
      try { await tts.speak(text, { voice: ride.character.voice || 'rounded' }); } catch { /* text is on screen */ }
      window.CITY.Radio?.duck(false);
    }
  }
  function passengerSays(line, replies) {
    if (!ride || !line) return;
    ride.transcript.push({ who: 'passenger', text: line });
    addLine('them', `${ride.character.name}: ${line}`);
    setChips(replies);
    lastSpoke = performance.now();
    speak(line);
  }

  async function startRide(f) {
    const c = car();
    removeFare(f);
    const fig = makeFigure(f.seed); sitFigure(fig);
    c.rearSeat.add(fig.group);
    fig.group.rotation.y = 0;
    const dest = destinationFrom(c.position.x, c.position.z);
    const pickupWhere = where(c.position.x, c.position.z);
    ride = {
      fig, dest, pickupWhere, start: performance.now(), distance: 0, lastPos: { x: c.position.x, z: c.position.z },
      transcript: [], mood: 6, crashes: 0, topSpeed: 0, health0: c.health ?? 100, arrivedAt: 0,
      character: { name: '…', bio: '', voice: pick(VOICES) }
    };
    log.replaceChildren(); setChips([]);
    whoName.textContent = 'Passenger'; whoBio.textContent = '';
    talk.classList.add('show');
    help.style.display = 'none';
    hStatus.textContent = `→ ${dest.name}`;
    const routed = tourGuide?.routeTo?.({ kind: 'place', name: dest.name, x: dest.x, z: dest.z });
    if (!routed) toast?.(`Take them to ${dest.name}`);
    window.CITY.Radio?.onChange && !ride.unsub && (ride.unsub = window.CITY.Radio.onChange(() => event('The song on the radio just changed.')));

    const ctx = context(game);
    if (sample) {
      busy = true; typing.textContent = 'Getting in…';
      try {
        const arche = pick(ARCHETYPES);
        const ch = await sample.json(`${RULES}

Invent the passenger. They are ${arche}. They hailed the LeBaron at ${pickupWhere} and are going to ${dest.name} (${dest.cat}). Give them a real name, an age, a specific reason for the trip, a way of talking, two or three firm opinions, and one secret or running bit that could come out in conversation. Their voice in the game is "${ride.character.voice}".
Right now: ${ctx.date}, ${ctx.time}. Weather: ${ctx.weather}. Radio: ${ctx.radio}.
${news.length ? 'In the news today (they may have heard some of it):\n- ' + news.join('\n- ') : ''}

Return JSON: {"name": string, "age": number, "bio": "under 12 words: who they are", "sheet": "4-6 sentences: personality, voice, opinions, reason for the trip, the secret or running bit", "line": "their first words getting into the car, naming the destination", "replies": ["three short things the driver could say back, varied in tone"]}`, { modelTier: 'default' });
        if (!ride) return;
        ride.character = { ...ride.character, name: String(ch?.name || 'Passenger').slice(0, 40), bio: String(ch?.bio || '').slice(0, 90), sheet: String(ch?.sheet || ''), age: ch?.age };
        whoName.textContent = ride.character.name; whoBio.textContent = ride.character.bio;
        typing.textContent = '';
        busy = false;
        passengerSays(String(ch?.line || `${dest.name}, please.`), ch?.replies);
      } catch (e) {
        busy = false; typing.textContent = '';
        scriptedStart();
      }
    } else scriptedStart();
  }
  function scriptedStart() {
    const s = pick(SCRIPTED);
    ride.script = s;
    ride.character = { ...ride.character, name: s.name, bio: s.bio, voice: s.voice };
    whoName.textContent = s.name; whoBio.textContent = s.bio;
    passengerSays(pick(s.open).replace('{dest}', ride.dest.name), ['Buckle up.', 'Nice choice.', 'Any music requests?']);
  }

  // The next line: to something the driver said, or to something that happened
  async function respond({ driver = null, happening = null }) {
    if (!ride || busy) return;
    if (ride.script) {
      const s = ride.script, np = window.CITY.Radio?.nowPlaying?.();
      let line;
      if (happening && /crash|hit/i.test(happening)) line = pick(s.crash);
      else if (happening && /fast|speed/i.test(happening)) line = pick(s.fast);
      else if (happening && /song|radio/i.test(happening)) line = np ? pick(s.music).replace('{song}', np.title) : pick(s.idle);
      else if (driver) line = pick(s.reply) + (Math.random() < 0.5 ? ' ' + pick(s.idle) : '');
      else line = pick(s.idle);
      passengerSays(line, []);
      return;
    }
    if (!sample) return;
    busy = true; typing.textContent = `${ride.character.name} is thinking…`;
    const ctx = context(game);
    const mins = ((performance.now() - ride.start) / 60000).toFixed(1);
    const left = (() => { const n = tourGuide?.navigation; return n?.route ? Math.max(0, Math.round((n.route.distance - (n.along || 0)) / 100) / 10) : null; })();
    const convo = ride.transcript.slice(-16).map((t) => `${t.who === 'driver' ? 'DRIVER' : ride.character.name.toUpperCase()}: ${t.text}`).join('\n');
    const prompt = `${RULES}

THE PASSENGER: ${ride.character.name}${ride.character.age ? ', ' + ride.character.age : ''}. ${ride.character.sheet}
Going from ${ride.pickupWhere} to ${ride.dest.name}.

RIGHT NOW: ${ctx.date}, ${ctx.time}. Weather: ${ctx.weather}. Passing: ${ctx.location}. Speed: ${ctx.speedKmh} km/h. ${left != null ? `About ${left} km to go.` : ''} ${mins} min into the ride. Radio: ${ctx.radio}. The driver has crashed ${ride.crashes} time${ride.crashes === 1 ? '' : 's'} so far; top speed ${Math.round(ride.topSpeed * 3.6)} km/h.
${news.length ? 'IN THE NEWS TODAY:\n- ' + news.join('\n- ') : ''}

CONVERSATION SO FAR:
${convo || '(nothing yet)'}

${driver ? `The driver just said: "${driver}"` : `What just happened: ${happening}`}

Write ${ride.character.name}'s next line, in character, reacting to that. Their mood toward the driver is ${ride.mood}/10 and changes with how the driver talks and drives.
Return JSON: {"line": string, "mood": number 0-10, "replies": ["three short, varied things the driver could say next"]}`;
    try {
      const v = await sample.json(prompt, { modelTier: 'default' });
      if (!ride) return;
      if (Number.isFinite(+v?.mood)) ride.mood = Math.max(0, Math.min(10, +v.mood));
      typing.textContent = ''; busy = false;
      passengerSays(String(v?.line || '').slice(0, 400), v?.replies);
    } catch (e) {
      typing.textContent = ''; busy = false;
      if (e?.code === 'rate_limited') addLine('ev', '(your passenger goes quiet for a bit)');
    }
  }

  function say(text) {
    if (!ride || !text) return;
    ride.transcript.push({ who: 'driver', text });
    addLine('me', `You: ${text}`);
    setChips([]);
    tts?.stop?.();
    respond({ driver: text });
  }
  function event(what, minGap = 18) {
    if (!ride || busy) return;
    const now = performance.now();
    if (now - lastEventAt < minGap * 1000 || now - lastSpoke < 6000) return;
    lastEventAt = now;
    respond({ happening: what });
  }

  function endRide({ paid }) {
    if (!ride) return;
    const r = ride; ride = null;
    r.unsub?.();
    tts?.stop?.();
    r.fig.group.parent?.remove(r.fig.group);
    tourGuide?.endNavigation?.();
    talk.classList.remove('show');
    help.style.display = '';
    form.classList.remove('show');
    hStatus.textContent = 'Find a fare';
    if (!paid) return;
    const km = r.distance / 1000, min = (performance.now() - r.start) / 60000;
    const meter = 4.25 + km * 1.75 + min * 0.55;
    const damage = Math.max(0, r.health0 - (car()?.health ?? r.health0));
    const tipPct = Math.max(0, (r.mood - 4) * 0.035 - r.crashes * 0.04 - damage * 0.002);
    const tip = Math.round(meter * tipPct * 4) / 4;
    const total = meter + tip;
    career.cash += total; career.fares += 1; career.best = Math.max(career.best, tip); saveCareer();
    hCash.textContent = money(career.cash);
    const lastLine = [...r.transcript].reverse().find((t) => t.who === 'passenger')?.text || '';
    card.replaceChildren();
    const h = el('h3', '', `${r.character.name} paid`);
    const rows = el('div');
    rows.append(el('div', '', `Meter: ${money(meter)} · ${km.toFixed(1)} km · ${Math.round(min)} min`),
      el('div', '', `Tip: ${money(tip)}${r.crashes ? ` (${r.crashes} crash${r.crashes > 1 ? 'es' : ''})` : ''} · mood ${Math.round(r.mood)}/10`));
    const tot = el('div', 'tot', money(total));
    const q = el('div', '', lastLine ? `“${lastLine}”` : ''); q.style.cssText = 'margin-top:8px;color:#cdbf9f;font-style:italic;max-width:360px';
    const meta = el('div', '', `Career: ${money(career.cash)} over ${career.fares} fare${career.fares === 1 ? '' : 's'}`); meta.style.cssText = 'margin-top:6px;font-size:12px;color:#a08a6a';
    const ok = el('button', '', 'Back to work'); ok.onclick = () => { card.style.display = 'none'; };
    card.append(h, rows, tot, q, meta, ok);
    card.style.display = 'block';
    setTimeout(() => { card.style.display = 'none'; }, 9000);
  }

  // ------------------------------------------------------------ input
  bType.onclick = () => openType();
  function openType() {
    if (!ride) return;
    form.classList.add('show');
    input.focus();
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); const t = input.value.trim(); input.value = ''; form.classList.remove('show'); input.blur(); if (t) say(t); });
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { form.classList.remove('show'); input.blur(); } });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  function toggleMic() {
    if (!dict || !ride) return;
    if (bMic.classList.contains('live')) { d_stop(); return; }
    tts?.stop?.();
    dict.start().catch(() => {});
  }
  function d_stop() { dict?.stop?.().catch?.(() => {}); }
  bMic.onclick = toggleMic;
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === 'KeyK') { if (help.isConnected) help.remove(); else document.body.appendChild(help); }
    else if (e.code === 'KeyT' && ride) { e.preventDefault(); openType(); }
    else if (e.code === 'KeyY' && ride) { e.preventDefault(); toggleMic(); }
    else if (e.code === 'KeyF' && !ride) {
      const n = nearestFare();
      if (n) { tourGuide?.routeTo?.({ kind: 'place', name: `fare on ${n.f.street || 'the kerb'}`, x: n.f.roadX, z: n.f.roadZ }); }
      else toast?.('No fares nearby yet: keep driving');
    }
  });

  // ------------------------------------------------------------ every frame
  let spawnTimer = 1, silenceCheck = 0, lastHealth = null, speedingFor = 0, stoppedFor = 0;
  function update(dt) {
    const c = car();
    if (!c || !(dt > 0)) return;
    seatDriver();
    // the LCD dash: the speed, the revs and the gear
    c.cluster?.update(Math.abs(c.speed) * 3.6, c.rpm || 850, c.gear < 0 ? 'R' : Math.abs(c.speed) < 0.2 && !inCar() ? 'P' : 'D');
    if (driver) driver.visible = inCar() && cameraSystem?.activePresetId !== 'pov';
    // (the on-foot you waits out of sight while you drive: he reappears beside the car when you get out)
    const me = controllerManager.entities?.person;
    if (me) { if (me.mesh) me.mesh.visible = !inCar(); for (const m of me.crowd?.meshes || []) m.visible = !inCar(); }
    const t = performance.now() / 1000;
    // waiting fares: keep three around the driver, drop far ones, wave, pulse the rings
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnTimer = 2.5;
      for (const f of [...waiting]) if (Math.hypot(f.x - c.position.x, f.z - c.position.z) > 900) removeFare(f);
      if (waiting.length < 3 && !ride) spawnFare();
    }
    for (const f of waiting) {
      f.fig.arms[0].rotation.z = -2.6 + Math.sin(t * 6 + f.seed * 10) * 0.35; // hailing
      const s = 1 + 0.12 * Math.sin(t * 3);
      f.beacon.userData.ring.scale.set(s, s, s);
    }
    // the nearest fare, on the HUD
    if (!ride) {
      const n = nearestFare();
      hStatus.textContent = n ? `Fare ${Math.round(n.d)} m · F for GPS` : 'Looking for fares…';
      if (n && inCar() && n.d < 12 && Math.abs(c.speed) < 1.6) startRide(n.f);
      return;
    }
    // the ride
    const step = Math.hypot(c.position.x - ride.lastPos.x, c.position.z - ride.lastPos.z);
    if (step < 30) ride.distance += step;
    ride.lastPos.x = c.position.x; ride.lastPos.z = c.position.z;
    ride.topSpeed = Math.max(ride.topSpeed, Math.abs(c.speed));
    if (!inCar()) { // got out of the car: the fare leaves
      addLine('ev', `${ride.character.name} got out and walked off without paying.`);
      endRide({ paid: false });
      return;
    }
    const h = c.health ?? 100;
    if (lastHealth != null && h < lastHealth - 1.5) {
      ride.crashes++; ride.mood = Math.max(0, ride.mood - 1.5);
      addLine('ev', '*crunch*');
      event(`The driver just crashed into something at about ${Math.round(Math.abs(c.speed) * 3.6 + 10)} km/h. The passenger got thrown around.`, 4);
    }
    lastHealth = h;
    if (Math.abs(c.speed) * 3.6 > 95) speedingFor += dt; else speedingFor = 0;
    if (speedingFor > 4) { speedingFor = -20; event(`The driver is flooring it at ${Math.round(Math.abs(c.speed) * 3.6)} km/h through the city.`); }
    silenceCheck -= dt;
    if (silenceCheck <= 0) {
      silenceCheck = 5;
      if (!busy && performance.now() - lastSpoke > rand(35, 55) * 1000) event(`It has gone quiet for a while. Passing ${where(c.position.x, c.position.z)}. Say something: about what you see, the song, the weather, the news, or yourself.`, 30);
    }
    // arrival: the GPS says arrived (or we're close), and the car has stopped
    const d = Math.hypot(ride.dest.x - c.position.x, ride.dest.z - c.position.z);
    const nav = tourGuide?.navigation;
    const end = nav?.route?.points?.[nav.route.points.length - 1];
    const dEnd = end ? Math.hypot(end[0] - c.position.x, end[2] - c.position.z) : Infinity;
    const there = (nav?.arrived) || dEnd < 25 || d < 40;
    if (there && Math.abs(c.speed) < 1.2) {
      stoppedFor += dt;
      if (stoppedFor > 0.8 && !ride.arrivedAt) {
        ride.arrivedAt = performance.now();
        hStatus.textContent = 'Arrived';
        if (sample) {
          respond({ happening: `You have arrived at ${ride.dest.name}. Say goodbye in character as you get out (one or two sentences), with a final verdict on the ride.` });
        } else if (ride.script) passengerSays(pick(ride.script.bye), []);
        setTimeout(() => endRide({ paid: true }), 5200);
      }
    } else stoppedFor = 0;
    if (ride && !ride.arrivedAt) {
      const left = nav?.route ? Math.max(0, (nav.route.distance - (nav.along || 0)) / 1000) : d / 1000;
      hStatus.textContent = `→ ${ride.dest.name} · ${left.toFixed(1)} km`;
    }
  }

  function spawnFareAt(x, z, faceX = 0, faceZ = 1) {
    const y = (window.CITY.terrainHeightAt?.(x, z) ?? 0) || 0;
    const fig = makeFigure(Math.random());
    fig.group.position.set(x, y, z); fig.group.rotation.y = Math.atan2(faceX, faceZ);
    const beacon = makeBeacon(); beacon.position.set(x, y, z);
    scene.add(fig.group, beacon);
    const f = { x, z, roadX: x, roadZ: z, street: '', faceX, faceZ, y, fig, beacon, seed: Math.random(), born: performance.now() };
    waiting.push(f);
    return f;
  }
  const game = { update, car, weatherReading, setDriverFace, spawnFareAt, get ride() { return ride; }, get waiting() { return waiting; }, get nav() { return tourGuide?.navigation; } };
  return game;
}

Object.assign(window.CITY, { createTaxiGame });
})();
