(function () {
// js/photoreal.js — LeBaron SZN's Photorealistic mode: Google's Photorealistic 3D Tiles (the 3D city in Google Earth)
// stand in for the game's own ground, buildings, trees and street furniture, while the traffic, the pedestrians, the
// LeBaron, the sky and the lights stay. The game still drives on its own (now invisible) streets; the tiles are lined up
// with them through the city's own projection (js/city-config.js) and the ground height is matched under the car.
// Needs the player's own free Cesium ion token (or a Google Maps Platform key), kept in this browser only. G toggles.
// The tiles come from 3d-tiles-renderer (NASA-AMMOS, Apache-2.0), bundled in js/photoreal-tiles.mjs.

const { THREE } = window.CITY;
const KEY_STORE = 'lebaron-szn:google-key';
const ON_STORE = 'lebaron-szn:photoreal';
const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } };
const wantOn = () => { try { return localStorage.getItem(ON_STORE) !== '0'; } catch { return true; } };

// The game's own world, hidden while Google's city shows (scene children by name)
const HIDE = /^(CityGround|Terrain|Surroundings|CityLandmarks|HumberArchBridge|Waterfront|StorefrontSigns|Mapped|FreedomArches|TorontoSign|StreetClustered|CityStreet|Trees|TreeShadow|BikePosts|CityParkSigns|CityBikeShare|PublicArt|CafeTO|YongeDundas|DrivewayCars|TtcPylons|HighPark|IslandGarden|ShadowProxies|WaterEdges|ParkDetail|RosedaleZone|CityParkedCars|ParkedCars)/;

function createPhotoreal({ scene, renderer, cameraSystem, controllerManager, toast }) {
  let tiles = null, loading = null, on = false, offsetY = 0, calibratedAt = null, calibrating = 0;
  const holder = new THREE.Group();
  holder.name = 'GooglePhotorealTiles';
  holder.matrixAutoUpdate = false;
  scene.add(holder);

  const credit = document.createElement('div');
  credit.style.cssText = 'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:59;font:11px "Helvetica Neue",Arial,sans-serif;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none;display:none;white-space:nowrap;max-width:70vw;overflow:hidden;text-overflow:ellipsis';
  document.body.appendChild(credit);

  // ECEF -> the game's frame: the east-north-up frame at the projection's origin, then the grid's turn and offset
  function placeTiles() {
    const P = window.CITY.GEO.frame.projection;
    const enu = new THREE.Matrix4();
    // ellipsoid height of the game's y = 0: Union Station's 79 m above sea level, plus the geoid there (about -36.5 m)
    const h0 = (window.CITY.GEO.frame.elevation ?? 79) - 36.5;
    tiles.ellipsoid.getEastNorthUpFrame(P.lat0 * Math.PI / 180, P.lon0 * Math.PI / 180, h0, enu);
    const c = Math.cos(P.theta), s = Math.sin(P.theta);
    // (x = e c - n s - ox, z = -(e s + n c) - oz, y = up), js/city-config.js worldFromLatLon
    const grid = new THREE.Matrix4().set(
      c, -s, 0, -P.ox,
      0, 0, 1, offsetY,
      -s, -c, 0, -P.oz,
      0, 0, 0, 1);
    holder.matrix.copy(grid).multiply(enu.invert());
    holder.matrixWorldNeedsUpdate = true;
  }

  async function load() {
    if (tiles || loading) return loading;
    const key = getKey();
    if (!key) return null;
    loading = (async () => {
      const M = await import('./photoreal-tiles.mjs');
      const t = new M.TilesRenderer();
      // a free Cesium ion token (a JWT, eyJ…) streams Google's tiles through Cesium ion (asset 2275207, no Google account
      // needed); a Google Maps Platform key (AIza…) goes to Google directly
      if (/^eyJ/.test(key)) t.registerPlugin(new M.CesiumIonAuthPlugin({ apiToken: key, assetId: '2275207', autoRefreshToken: true }));
      else t.registerPlugin(new M.GoogleCloudAuthPlugin({ apiToken: key, autoRefreshToken: true }));
      const draco = new M.DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      t.registerPlugin(new M.GLTFExtensionsPlugin({ dracoLoader: draco }));
      t.registerPlugin(new M.TileCompressionPlugin());
      t.errorTarget = 8;
      // Google's tiles are photographs with the light already in them: show them unlit, as they were captured
      t.addEventListener('load-model', ({ scene: s }) => {
        s.traverse((o) => {
          if (!o.isMesh) return;
          const old = o.material;
          o.material = new THREE.MeshBasicMaterial({ map: old.map || null, color: old.map ? 0xffffff : (old.color || 0xcccccc) });
          old.dispose?.();
          o.castShadow = false; o.receiveShadow = false;
        });
      });
      t.addEventListener('load-error', (e) => {
        const msg = String(e?.error?.message || e?.error || '');
        if (/403|401|404|API key|forbidden|token/i.test(msg)) { toast?.(/^eyJ/.test(getKey()) ? 'Cesium ion refused that token: check Google Photorealistic 3D Tiles is in your ion assets' : 'Google refused that API key: check the Map Tiles API is on'); disable(); }
      });
      holder.add(t.group);
      tiles = t;
      placeTiles();
      return t;
    })().catch((e) => { console.warn('photoreal', e); toast?.('Photorealistic mode could not start'); loading = null; return null; });
    return loading;
  }

  function setWorldVisible(v) {
    for (const ch of scene.children) if (ch.name && HIDE.test(ch.name)) ch.visible = v;
  }
  async function enable() {
    if (!getKey()) { toast?.('Photorealistic mode needs a free Cesium ion token: press K'); return; }
    const t = await load();
    if (!t) return;
    on = true; holder.visible = true; calibratedAt = null;
    try { localStorage.setItem(ON_STORE, '1'); } catch { /* */ }
    toast?.('Photorealistic Toronto (Google 3D Tiles)');
  }
  function disable() {
    on = false; holder.visible = false; setWorldVisible(true); credit.style.display = 'none';
    try { localStorage.setItem(ON_STORE, '0'); } catch { /* */ }
  }

  // Match Google's ground to the game's under the player: a ray down through the tiles
  const ray = new THREE.Raycaster();
  function calibrate(px, py, pz) {
    ray.set(new THREE.Vector3(px, py + 300, pz), new THREE.Vector3(0, -1, 0));
    ray.far = 600;
    const hits = ray.intersectObject(tiles.group, true);
    if (!hits.length) return false;
    // the lowest hit near the player is the street (the highest can be a tree or an awning)
    let best = null;
    for (const h of hits) if (Math.abs(h.point.y - py) < 60 && (!best || h.point.y < best.point.y)) best = h;
    if (!best) best = hits[hits.length - 1];
    const d = py - best.point.y;
    if (Math.abs(d) > 80) return false;
    offsetY += d;
    placeTiles();
    return true;
  }

  const camPos = new THREE.Vector3();
  let creditTimer = 0;
  function update(dt) {
    if (!tiles || !on) return;
    const cam = cameraSystem.camera;
    if (!cam) return;
    setWorldVisible(false);
    tiles.setCamera(cam);
    tiles.setResolutionFromRenderer(cam, renderer);
    holder.updateMatrixWorld(true);
    tiles.update();
    const ent = controllerManager.entities?.[controllerManager.activeMode] || controllerManager.entities?.car;
    if (ent) {
      const p = ent.position;
      const moved = calibratedAt ? Math.hypot(p.x - calibratedAt.x, p.z - calibratedAt.z) : Infinity;
      calibrating -= dt;
      if ((moved > 250 || !calibratedAt) && calibrating <= 0) {
        calibrating = 1;
        if (calibrate(p.x, p.y, p.z)) calibratedAt = { x: p.x, z: p.z };
      }
    }
    creditTimer -= dt;
    if (creditTimer <= 0) {
      creditTimer = 2;
      const a = tiles.getAttributions?.() || [];
      const text = a.filter((x) => x.type === 'string').map((x) => x.value).join(' · ');
      credit.textContent = `Google Maps · ${text || 'Map data ©Google'}`;
      credit.style.display = '';
    }
  }

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) on ? disable() : enable();
  });
  if (getKey() && wantOn()) enable();

  return { update, enable, disable, get on() { return on; }, hasKey: () => !!getKey(), KEY_STORE };
}

Object.assign(window.CITY, { createPhotoreal });
})();
