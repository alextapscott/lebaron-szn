(function () {
// js/radio.js — LeBaron SZN's car radio.
// Two stations: LeBaron FM, an original synth station generated live in the browser (no recordings, nothing licensed),
// and Your Records: audio files the player loads from their own computer (kept in this browser's IndexedDB so they
// are there next visit; never uploaded anywhere). Keys: L power/next station, , and . previous/next track.
// window.CITY.Radio.nowPlaying() tells the taxi's passengers what's on.

const css = `
#szn-radio{position:fixed;right:14px;bottom:200px;z-index:60;font:13px/1.3 "Helvetica Neue",Arial,sans-serif;color:#f4e3c1;
  background:linear-gradient(180deg,#1b1410,#0d0a08);border:1px solid #6b4a2b;border-radius:10px;padding:8px 10px;min-width:270px;max-width:340px;
  box-shadow:0 6px 24px rgba(0,0,0,.45)}
#szn-radio .row{display:flex;align-items:center;gap:6px}
#szn-radio .lcd{flex:1;background:#0b1a10;color:#56ff9a;font-family:"Courier New",monospace;font-size:12px;padding:5px 7px;border-radius:4px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 6px rgba(86,255,154,.55)}
#szn-radio button{background:#2a1f17;color:#f4e3c1;border:1px solid #6b4a2b;border-radius:5px;padding:3px 7px;cursor:pointer;font:inherit}
#szn-radio button:hover{background:#3a2a1e}
#szn-radio .st{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#d9c08c;margin-bottom:5px;display:flex;justify-content:space-between}
#szn-radio .hint{font-size:10px;color:#a08a6a;margin-top:5px}
#szn-radio.off .lcd{color:#24452f;text-shadow:none}
#szn-yt{position:fixed;right:14px;bottom:322px;z-index:60;width:212px;background:#0d0a08;border:1px solid #6b4a2b;border-radius:10px;padding:6px;display:none;
  font:11px "Helvetica Neue",Arial,sans-serif;color:#d9c08c;box-shadow:0 6px 24px rgba(0,0,0,.45)}
#szn-yt.show{display:block}
#szn-yt .cap{margin-top:4px;display:flex;justify-content:space-between}
#szn-drop{position:fixed;inset:0;z-index:80;background:rgba(20,12,6,.7);display:none;align-items:center;justify-content:center;
  color:#f4e3c1;font:600 22px "Helvetica Neue",Arial,sans-serif;border:4px dashed #d9c08c}
`;

const STATIONS = ['LeBaron FM', 'Lightfoot FM', 'Your Records'];
const FM_TRACKS = [
  { title: 'Night Shift on the Gardiner', bpm: 104, root: 45, scale: [0, 3, 7, 10, 12, 15], prog: [0, -4, -2, -5] },
  { title: 'Woodgrain Heart', bpm: 96, root: 48, scale: [0, 4, 7, 11, 12, 14], prog: [0, 5, -3, 2] },
  { title: 'Rosedale After Midnight', bpm: 88, root: 43, scale: [0, 3, 5, 7, 10, 12], prog: [0, -2, -4, -5] },
  { title: 'Turbo I (Extended Mix)', bpm: 118, root: 47, scale: [0, 2, 3, 7, 8, 12], prog: [0, 3, -4, -2] },
  { title: 'Lakeshore Static', bpm: 100, root: 50, scale: [0, 4, 7, 9, 12, 16], prog: [0, -3, -5, -7] },
  { title: 'Fare Thee Well, King Street', bpm: 92, root: 44, scale: [0, 3, 7, 8, 12, 15], prog: [0, -4, 3, -2] }
];
const FM_ARTIST = 'The Pentastars';

function createRadio() {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  const el = document.createElement('div');
  el.id = 'szn-radio';
  el.innerHTML = `<div class="st"><span class="sn"></span><span class="pw">OFF</span></div>
    <div class="row"><div class="lcd"></div></div>
    <div class="row" style="margin-top:6px">
      <button data-a="power" title="Power / next station (L)">⏻</button>
      <button data-a="prev" title="Previous track (,)">⏮</button>
      <button data-a="next" title="Next track (.)">⏭</button>
      <button data-a="add" title="Load songs from your computer">+ Your music</button>
      <input type="range" min="0" max="1" step="0.05" value="0.7" title="Volume" style="width:60px">
    </div>
    <div class="hint">L station (Lightfoot FM · LeBaron FM · Your Records) · , . tracks</div>`;
  document.body.appendChild(el);
  const drop = document.createElement('div');
  drop.id = 'szn-drop';
  drop.textContent = 'Drop your songs into the LeBaron';
  document.body.appendChild(drop);
  const picker = document.createElement('input');
  picker.type = 'file'; picker.accept = 'audio/*'; picker.multiple = true; picker.style.display = 'none';
  document.body.appendChild(picker);
  const $ = (s) => el.querySelector(s);

  const state = { on: false, station: 0, fmIndex: 0, recIndex: 0, records: [], volume: 0.7, duck: 1, listeners: new Set() };
  let ctx = null, master = null, fm = null, audioEl = null, mediaNode = null;

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = state.volume;
    master.connect(ctx.destination);
    audioEl = new Audio();
    audioEl.crossOrigin = 'anonymous';
    audioEl.addEventListener('ended', () => nextTrack());
    mediaNode = ctx.createMediaElementSource(audioEl);
    // a little car-speaker colour on the records too
    const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 120; lo.gain.value = 3;
    const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 6000; hi.gain.value = -3;
    mediaNode.connect(lo).connect(hi).connect(master);
    return ctx;
  }
  function applyGain() {
    if (master) master.gain.setTargetAtTime(state.on ? state.volume * state.duck : 0, ctx.currentTime, 0.15);
    try { yt?.setVolume?.(ytVolume()); } catch { /* */ }
  }

  // ---------- LeBaron FM: a generative synth band ----------
  function startFM() {
    stopFM();
    const t = FM_TRACKS[state.fmIndex % FM_TRACKS.length];
    const beat = 60 / t.bpm, bar = beat * 4;
    const bus = ctx.createGain(); bus.gain.value = 0.55; bus.connect(master);
    const delay = ctx.createDelay(1); delay.delayTime.value = beat * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const wet = ctx.createGain(); wet.gain.value = 0.3;
    delay.connect(fb).connect(delay); delay.connect(wet).connect(bus);
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const voice = (type, freq, at, dur, gain, cutoff, dest = bus, send = false) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 4;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
      o.connect(f).connect(g).connect(dest); if (send) g.connect(delay);
      o.start(at); o.stop(at + dur + 0.05);
    };
    const noise = (at, dur, gain, hp) => {
      const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(); s.buffer = b;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
      const g = ctx.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
      s.connect(f).connect(g).connect(bus); s.start(at);
    };
    const kick = (at) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.setValueAtTime(140, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.18);
      g.gain.setValueAtTime(0.9, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
      o.connect(g).connect(bus); o.start(at); o.stop(at + 0.32);
    };
    let barN = 0, next = ctx.currentTime + 0.1;
    const seed = state.fmIndex * 7 + 3;
    const pat = Array.from({ length: 16 }, (_, i) => ((i * 5 + seed) % 7) < 4);
    fm = { timer: null, started: Date.now() };
    const schedule = () => {
      while (next < ctx.currentTime + 0.6) {
        const chord = t.root + t.prog[barN % t.prog.length];
        // pad
        for (const iv of [0, 7, t.scale[1] + 12]) voice('sawtooth', hz(chord + iv + 12), next, bar * 0.98, 0.035, 1400);
        for (let s = 0; s < 16; s++) {
          const at = next + s * beat / 4;
          if (s % 2 === 0) voice('sawtooth', hz(chord - 12 + (s % 8 === 6 ? 12 : 0)), at, beat / 2.2, 0.16, 600); // bass
          if (pat[s]) voice('square', hz(chord + 24 + t.scale[(s * 3 + barN) % t.scale.length]), at, beat / 3, 0.035, 2600, bus, true); // arp
          if (s % 4 === 0) kick(at);
          if (s % 8 === 4) noise(at, 0.22, 0.35, 1200); // snare
          noise(at, 0.04, s % 2 ? 0.05 : 0.09, 7000); // hats
        }
        // a lead line every other phrase
        if ((barN >> 2) % 2) for (let k = 0; k < 4; k++) voice('triangle', hz(chord + 24 + t.scale[(k * 2 + barN) % t.scale.length] + 12), next + k * beat, beat * 0.9, 0.06, 3500, bus, true);
        next += bar; barN++;
      }
      // each tune runs about two and a half minutes, then the DJ moves on
      if (Date.now() - fm.started > 150000) { state.fmIndex++; startFM(); notify(); return; }
      fm.timer = setTimeout(schedule, 200);
    };
    fm.bus = bus;
    schedule();
  }
  function stopFM() {
    if (!fm) return;
    clearTimeout(fm.timer);
    const b = fm.bus; fm = null;
    if (b) { b.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => b.disconnect(), 600); }
  }

  // ---------- Lightfoot FM: Gordon Lightfoot's official uploads, played by YouTube's own player ----------
  // (the licensed way to play his recordings on a web page: YouTube's embed, shown on screen as YouTube requires.
  // Gord's Gold is RHINO's official full-album video; Vol. II is the official album on YouTube Music)
  const GORDS_GOLD = [
    ["I'm Not Sayin' / Ribbon of Darkness", 184], ["Song for a Winter's Night", 183], ['Canadian Railroad Trilogy', 426],
    ['Softly', 160], ["For Lovin' Me / Did She Mention My Name", 210], ['Affair on 8th Avenue', 229], ['Steel Rail Blues', 170],
    ['Wherefore and Why', 169], ['Bitter Green', 167], ['Early Morning Rain', 199], ['Minstrel of the Dawn', 208], ['Sundown', 214],
    ['Beautiful', 203], ['Summer Side of Life', 245], ['Rainy Day People', 169], ['Cotton Jenny', 205], ['Don Quixote', 220],
    ['Circle of Steel', 169], ["Old Dan's Records", 184], ['If You Could Read My Mind', 229], ['Cold on the Shoulder', 200]
  ];
  const LF_SOURCES = [
    { album: "Gord's Gold", videoId: 'kqA-RLkHLlk' },
    { album: "Gord's Gold, Vol. II", list: 'OLAK5uy_kI3NyQUBZAgzlcfJafszyKJsrIGIYXoig' }
  ];
  const ytBox = document.createElement('div');
  ytBox.id = 'szn-yt';
  ytBox.innerHTML = '<div class="pl"></div><div class="cap"><span>Lightfoot FM</span><span>via YouTube</span></div>';
  document.body.appendChild(ytBox);
  let yt = null, ytReady = null, lfSource = 0, lfTitle = '';
  function loadYT() {
    if (ytReady) return ytReady;
    ytReady = new Promise((res) => {
      if (window.YT?.Player) { res(); return; }
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); res(); };
      const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc);
    });
    return ytReady;
  }
  const ytVolume = () => Math.round(state.volume * state.duck * 100);
  function gordsGoldTrack(t) {
    let acc = 0;
    for (const [title, d] of GORDS_GOLD) { if (t < acc + d) return title; acc += d; }
    return "Gord's Gold";
  }
  async function startLF() {
    ytBox.classList.add('show');
    lcd('Tuning in…');
    try { await loadYT(); } catch { lcd('YouTube could not load'); return; }
    if (state.station !== 1 || !state.on) return;
    const src = LF_SOURCES[lfSource % LF_SOURCES.length];
    const vars = { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1 };
    if (src.list) { vars.listType = 'playlist'; vars.list = src.list; }
    if (yt) {
      if (src.list) yt.loadPlaylist({ listType: 'playlist', list: src.list }); else yt.loadVideoById(src.videoId);
      yt.setVolume(ytVolume());
      return;
    }
    const holder = document.createElement('div');
    ytBox.querySelector('.pl').replaceChildren(holder);
    yt = new window.YT.Player(holder, {
      width: 200, height: 200, videoId: src.videoId, playerVars: vars,
      events: {
        onReady: (e) => { e.target.setVolume(ytVolume()); e.target.playVideo(); },
        onStateChange: (e) => {
          if (e.data === window.YT.PlayerState.PLAYING) { lfTitle = ''; render(); notify(); }
          if (e.data === window.YT.PlayerState.ENDED && !LF_SOURCES[lfSource % LF_SOURCES.length].list) { lfSource++; startLF(); }
        },
        onError: () => { lfSource++; if (state.station === 1 && state.on) setTimeout(startLF, 800); }
      }
    });
  }
  function stopLF() { try { yt?.pauseVideo(); } catch { /* */ } ytBox.classList.remove('show'); }
  function lfNow() {
    const src = LF_SOURCES[lfSource % LF_SOURCES.length];
    let title = src.album;
    try {
      if (src.list) title = (yt?.getVideoData?.().title || src.album).replace(/^Gordon Lightfoot\s*[-–]\s*/i, '');
      else if (yt?.getCurrentTime) title = gordsGoldTrack(yt.getCurrentTime());
    } catch { /* */ }
    return title;
  }
  // the LCD and the passengers follow the song as Gord's Gold plays through
  setInterval(() => {
    if (!state.on || state.station !== 1) return;
    const t = lfNow();
    if (t !== lfTitle) { lfTitle = t; render(); notify(); }
  }, 2000);
  function nextLF(d) {
    const src = LF_SOURCES[lfSource % LF_SOURCES.length];
    try {
      if (src.list) { d > 0 ? yt.nextVideo() : yt.previousVideo(); return; }
      const t = yt.getCurrentTime(); let acc = 0;
      for (const [, dur] of GORDS_GOLD) {
        if (d > 0 && acc > t + 1) { yt.seekTo(acc, true); return; }
        if (d < 0 && acc + dur > t - 3) { yt.seekTo(Math.max(0, acc - (t - acc < 3 ? 0 : 0)), true); return; }
        acc += dur;
      }
      lfSource++; startLF();
    } catch { /* */ }
  }

  // ---------- Your Records ----------
  const parseName = (name) => {
    const base = name.replace(/\.[a-z0-9]+$/i, '').replace(/^\d+[\s._-]+/, '').replace(/_/g, ' ').trim();
    const m = base.split(/\s+-\s+/);
    return m.length >= 2 ? { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() } : { artist: '', title: base };
  };
  function playRecord() {
    if (!state.records.length) { lcd('No records yet: press "+ Your music"'); return; }
    const r = state.records[state.recIndex % state.records.length];
    if (audioEl.src) URL.revokeObjectURL(audioEl.src);
    audioEl.src = URL.createObjectURL(r.blob);
    audioEl.play().catch(() => {});
  }
  function stopRecord() { if (audioEl) audioEl.pause(); }

  // IndexedDB persistence (best effort)
  const DB = 'lebaron-szn-records';
  function idb() {
    return new Promise((res, rej) => {
      try {
        const q = indexedDB.open(DB, 1);
        q.onupgradeneeded = () => q.result.createObjectStore('songs', { keyPath: 'name' });
        q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
      } catch (e) { rej(e); }
    });
  }
  async function saveRecords(list) {
    try { const db = await idb(); const tx = db.transaction('songs', 'readwrite'); for (const r of list) tx.objectStore('songs').put({ name: r.name, blob: r.blob }); } catch { /* fine */ }
  }
  async function loadRecords() {
    try {
      const db = await idb();
      const all = await new Promise((res) => { const q = db.transaction('songs').objectStore('songs').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
      for (const r of all) if (!state.records.some((x) => x.name === r.name)) state.records.push({ ...r, ...parseName(r.name) });
      render();
    } catch { /* fine */ }
  }
  async function addFiles(files) {
    const list = [...files].filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name))
      .map((f) => ({ name: f.name, blob: f, ...parseName(f.name) }));
    if (!list.length) return;
    for (const r of list) if (!state.records.some((x) => x.name === r.name)) state.records.push(r);
    saveRecords(list);
    ensureCtx(); ctx.resume();
    state.station = 2; state.recIndex = state.records.length - list.length;
    if (!state.on) state.on = true;
    tune();
  }

  // ---------- controls ----------
  function tune() {
    if (!ensureCtx()) return;
    ctx.resume();
    stopFM(); stopRecord(); if (!(state.on && state.station === 1)) stopLF();
    if (state.on) state.station === 0 ? startFM() : state.station === 1 ? startLF() : playRecord();
    applyGain(); render(); notify();
  }
  function power() { // off -> Lightfoot FM -> LeBaron FM -> Your Records -> off
    if (!state.on) { state.on = true; state.station = 1; }
    else if (state.station === 1) state.station = 0;
    else if (state.station === 0) state.station = 2;
    else state.on = false;
    tune();
  }
  function nextTrack(d = 1) {
    if (!state.on) return;
    if (state.station === 1) { nextLF(d); return; }
    if (state.station === 0) { state.fmIndex = (state.fmIndex + d + FM_TRACKS.length) % FM_TRACKS.length; }
    else if (state.records.length) state.recIndex = (state.recIndex + d + state.records.length) % state.records.length;
    tune();
  }
  function nowPlaying() {
    if (!state.on) return null;
    if (state.station === 0) return { station: 'LeBaron FM (a made-up synth station)', artist: FM_ARTIST, title: FM_TRACKS[state.fmIndex % FM_TRACKS.length].title, own: false };
    if (state.station === 1) return { station: `Lightfoot FM (${LF_SOURCES[lfSource % LF_SOURCES.length].album})`, artist: 'Gordon Lightfoot', title: lfNow(), own: false };
    const r = state.records[state.recIndex % (state.records.length || 1)];
    return r ? { station: "the driver's own records", artist: r.artist, title: r.title, own: true } : null;
  }
  const describe = () => { const n = nowPlaying(); return n ? `${n.artist ? n.artist + ' – ' : ''}${n.title}` : ''; };
  function lcd(t) { $('.lcd').textContent = t; }
  function render() {
    el.classList.toggle('off', !state.on);
    $('.sn').textContent = state.on ? STATIONS[state.station] : 'Radio';
    $('.pw').textContent = state.on ? (state.station === 2 ? `${state.records.length} song${state.records.length === 1 ? '' : 's'}` : state.station === 1 ? 'FM 101.1' : 'FM 88.6') : 'OFF';
    lcd(state.on ? describe() || '…' : 'Press L to turn the radio on');
  }
  function notify() { const n = nowPlaying(); for (const f of state.listeners) try { f(n); } catch { /* */ } }

  el.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'power') power();
    else if (a === 'prev') nextTrack(-1);
    else if (a === 'next') nextTrack(1);
    else if (a === 'add') picker.click();
  });
  $('input[type=range]').addEventListener('input', (e) => { state.volume = +e.target.value; ensureCtx(); applyGain(); });
  picker.addEventListener('change', () => { addFiles(picker.files); picker.value = ''; });
  window.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); drop.style.display = 'flex'; } });
  drop.addEventListener('dragleave', () => { drop.style.display = 'none'; });
  window.addEventListener('drop', (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); drop.style.display = 'none'; addFiles(e.dataTransfer.files); });
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === 'KeyL') power();
    else if (e.code === 'Comma') nextTrack(-1);
    else if (e.code === 'Period') nextTrack(1);
  });
  loadRecords();
  render();

  return {
    nowPlaying, describe, power, nextTrack,
    get on() { return state.on; },
    duck(on) { state.duck = on ? 0.3 : 1; applyGain(); },
    onChange(f) { state.listeners.add(f); return () => state.listeners.delete(f); }
  };
}

let radio = null;
function start() { if (!radio) radio = createRadio(); window.CITY.Radio = radio; }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
