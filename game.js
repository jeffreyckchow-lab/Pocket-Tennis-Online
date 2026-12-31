// Pocket Tennis Online: drawing, cameras, replays, touch controls and menus.
// sim.js runs the match, figure.js moves the players, arena.js builds the venue, sound.js makes the noise.
import * as THREE from 'three';
import { Match, LEVELS, setSeed, COURT, fly, team } from './sim.js';
import { Doubles } from './doubles.js';
import { Figure, bodyMesh, bodyMaterial, kitUniforms, forget, UNIT } from './figure.js';
import { MORE } from './courts.js';
import { Arena, PhotoCourt, Dust, VENUES, TIMES, noise, HZ } from './arena.js';
import * as snd from './sound.js';
import { net } from './net.js';
// Which player this device controls: 0, or online 1 (across the net) or 2 (partner of the host in doubles). The picture is turned round for whoever plays on the far side.
const me = () => M?.you ?? 0;
const flip = () => me() & 1 ? -1 : 1;

const $ = id => document.getElementById(id);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// ---- the saved data file
const db = () => new Promise((ok, no) => { const r = indexedDB.open('pocket-tennis', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function saved() { try { const d = await db(); return await new Promise((ok, no) => { const q = d.transaction('f').objectStore('f').get('data'); q.onsuccess = () => ok(q.result); q.onerror = no; }); } catch { return null; } }
async function keep(buf) { try { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(buf, 'data'); t.oncomplete = ok; t.onerror = no; }); navigator.storage?.persist?.().catch(() => {}); return true; } catch { return false; } }

let D = null, base = 0, buf = null;
const bytes = ([o, n]) => new Uint8Array(buf, base + o, n);
const arr = (T, [o, n]) => new T(buf, base + o, n / T.BYTES_PER_ELEMENT);
const url = (r, type) => typeof r === 'string' ? r : URL.createObjectURL(new Blob([bytes(r)], { type }));
// Zverev and Kyrgios come in a second, small file next to the page, so a data file that is already saved on a device stays good.
let extra = null;
const more = async () => { if (!extra) try { const r = await fetch('./players-2.bin'); if (r.ok) extra = await r.arrayBuffer(); } catch {} return extra; }; // without it the game still runs, with the first six
function join(b, h, from) {
  if (!extra || h.players.some(p => p.id === 'zverev')) return b;
  const n = new DataView(extra).getUint32(4, true), x = JSON.parse(new TextDecoder().decode(new Uint8Array(extra, 8, n))), blob = new Uint8Array(extra, 8 + n);
  const at = b.byteLength - from + 3 & ~3, out = new Uint8Array(from + at + blob.length), mv = r => [r[0] + at, r[1]]; out.set(new Uint8Array(b)); out.set(blob, from + at);
  for (const p of x.players) { for (const k in p.skins) p.skins[k] = mv(p.skins[k]); for (const k of ['pos', 'nor', 'uv', 'idx', 'si', 'sw']) p.geo[k] = mv(p.geo[k]); h.players.push(p); }
  for (const k in x.clips) { const c = x.clips[k]; for (const j of ['q', 'root', 'rp', 'head']) c[j] = mv(c[j]); h.clips[k] ||= c; }
  return out.buffer;
}
function parse(b) {
  const v = new DataView(b);
  if (b.byteLength < 100 || String.fromCharCode(...new Uint8Array(b, 0, 4)) !== 'TWP1') throw new Error('That isn\u2019t the tennis data file. Choose the file named tennis-data.bin.');
  const n = v.getUint32(4, true); let h;
  try { h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))); } catch { throw new Error('The data file is damaged or incomplete. Copy it to your phone again, then choose it here.'); }
  for (const p of h.players || []) if (p.id === 'sinner') p.height = 191; // the data file has his old height, 188
  if (!(h.v >= 2)) throw Object.assign(new Error('That is the earlier data file. Choose the new tennis-data.bin, which has the corrected player movements.'), { old: true });
  base = 8 + n; buf = join(b, h, base); D = h; const net = (h.courts.find(c => c.id === '10') || h.courts[0]).net; h.courts.push(...MORE.map(c => ({ net, ...c })));
  for (const k in D.clips) {
    const c = D.clips[k]; c.quat = arr(Int16Array, c.q); c.rootp = arr(Float32Array, c.root); c.rpp = arr(Float32Array, c.rp);
    const f = arr(Float32Array, c.head); c.head = Array.from({ length: c.n }, (_, i) => [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]]);
  }
}

// ---- scene
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.12; renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 2, 0.3, 320), V3 = THREE.Vector3;
let arena = null; const dust = new Dust(scene);
const felt = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#c8df2c'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 4200; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(235,252,110,0.22)' : 'rgba(115,134,12,0.24)';
    g.fillRect(Math.random() * 256, Math.random() * 128, 2, 2);
  }
  const seam = (col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let x = 0; x <= 256; x += 4) g.lineTo(x, 64 + Math.sin(x / 256 * Math.PI * 4) * 34); g.stroke(); };
  seam('rgba(70,82,10,0.45)', 7.5); seam('#f3f6ea', 4.5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const ball = new THREE.Mesh(new THREE.SphereGeometry(0.036, 22, 16), new THREE.MeshStandardMaterial({ map: felt, roughness: 0.96, metalness: 0.0, emissive: 0x9cb814, emissiveIntensity: 0.14 })); ball.castShadow = true; scene.add(ball);
const TR = 6, /* a short streak, as long as a TV camera's shutter leaves */ trailPos = new Float32Array(TR * 2 * 3), trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
{ const ix = [], al = new Float32Array(TR * 2 * 4); for (let i = 0; i < TR; i++) { for (const j of [0, 1]) al.set([0.92, 1, 0.55, 0.5 * (1 - i / (TR - 1)) ** 1.4], (i * 2 + j) * 4); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); } trailGeo.setAttribute('color', new THREE.BufferAttribute(al, 4)); trailGeo.setIndex(ix); }
const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); trail.frustumCulled = false; scene.add(trail);
// High-contrast broadcast target reticle: dark backing ring for visibility on bright/light courts + crisp white/neon reticle.
const [reticleTex, reticleFillTex, reticleBackTex] = (() => {
  const mk = fn => { const c = document.createElement('canvas'); c.width = c.height = 256; fn(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
  const back = mk(g => {
    const cx = 128; g.strokeStyle = 'rgba(4,10,18,0.72)';
    g.lineWidth = 10; g.beginPath(); g.arc(cx, cx, 76, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 6.5; g.setLineDash([8, 6]); g.beginPath(); g.arc(cx, cx, 102, 0, Math.PI * 2); g.stroke();
  });
  const ring = mk(g => {
    const cx = 128; g.strokeStyle = '#fff';
    g.lineWidth = 5.5; g.beginPath(); g.arc(cx, cx, 76, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.92; g.lineWidth = 3.2; g.setLineDash([8, 6]); g.beginPath(); g.arc(cx, cx, 102, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]); g.globalAlpha = 1; g.lineWidth = 4;
    for (let a = 0; a < 4; a++) { const th = a * Math.PI / 2, ca = Math.cos(th), sa = Math.sin(th); g.beginPath(); g.moveTo(cx + ca * 86, cx + sa * 86); g.lineTo(cx + ca * 122, cx + sa * 122); g.stroke(); }
  });
  const fill = mk(g => {
    const d = g.createRadialGradient(128, 128, 4, 128, 128, 86);
    d.addColorStop(0, 'rgba(255,255,255,0.78)'); d.addColorStop(0.6, 'rgba(255,255,255,0.34)'); d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d; g.fillRect(0, 0, 256, 256);
  });
  return [ring, fill, back];
})();
const spot = new THREE.Group(), drop = new THREE.Group(); for (const g of [spot, drop]) {
  const mkM = (map, o, col = 0xd9f24a) => new THREE.MeshBasicMaterial({ map, color: col, transparent: true, opacity: o, depthWrite: false });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), mkM(reticleBackTex, 0.85, 0x050b14));
  const a = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), mkM(reticleTex, 0.98));
  const b = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), mkM(reticleFillTex, 0.48));
  g.add(bg, a, b); g.rotation.x = -Math.PI / 2; g.position.y = 0.016; g.visible = false; scene.add(g);
}
const lands = (M_, t, serve) => (serve ? Math.abs(t.z) <= 6.45 && t.x * -M_.sx >= -0.05 && Math.abs(t.x) <= 4.17 : Math.abs(t.x) <= M_.wide + 0.055 && Math.abs(t.z) <= 11.94);
function drawDrop() {
  const i = me(), fl = flip(), t = M.phase === 'rally' && team(M.last) !== team(i) && M.bounces === 0 && !M.pathNet && M.path?.land; drop.visible = !demo && !!t && t.z * fl > 0; if (!drop.visible) return;
  drop.position.x = t.x * fl; drop.position.z = t.z * fl; for (let k = 1; k < drop.children.length; k++) drop.children[k].material.color.set(lands(M, t, M.isServe && M.hits === 1) ? 0xd9f24a : 0xff5a3c);
  const mine = M.owes(i); drop.children.forEach((m, k) => { m.material.opacity = [0.85, 0.98, 0.48][k] * (mine ? 1 : 0.3); }); // faint when the ball is for the partner
}
// Doubles: a ring under the player you control, bright when the ball is yours.
const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); ring.position.y = 0.014; ring.visible = false; scene.add(ring);
function drawRing() {
  ring.visible = !!M.dbl && !demo && M.phase !== 'dead'; if (!ring.visible) return; const i = me(), q = figs[i].root.position, mine = M.phase === 'rally' ? M.owes(i) : M.server === i || M.returner === i;
  ring.position.x = q.x; ring.position.z = q.z; ring.scale.setScalar(mine ? 1.12 : 1); ring.material.color.set(mine ? 0xd9f24a : 0xffffff); ring.material.opacity = mine ? 0.95 : 0.5;
}
function drawSpot() {
  const M_ = M, i = me(), fl = flip(), L = M_.phase === 'rally' && M_.last === i && M_.bounces === 0 && M_.path?.land, A = L ? null : M_.aimPoint(i); spot.visible = !demo && !!(L || A) && !(L && M_.pathNet);
  if (!spot.visible) return; const t = L || A; spot.position.x = t.x * fl; spot.position.z = t.z * fl; spot.children[1].visible = !!L;
  const inside = !L || lands(M_, t, M_.isServe) && t.z * fl < 0;
  for (let k = 1; k < spot.children.length; k++) spot.children[k].material.color.set(inside ? (L ? 0xd9f24a : 0xffffff) : 0xff5a3c);
}
const mcam = new THREE.PerspectiveCamera(16, 1, 1, 60); mcam.position.set(0, 0, 20); mcam.layers.set(1);
// Dedicated studio key & rim lighting for crisp 3D menu players (layer 1 only)
{ const mk = new THREE.DirectionalLight(0xfffaf0, 1.35); mk.position.set(4, 6, 12); mk.layers.set(1); scene.add(mk);
  const mr = new THREE.DirectionalLight(0x8ec8ff, 0.85); mr.position.set(-7, 5, -6); mr.layers.set(1); scene.add(mr);
  const gRim = new THREE.DirectionalLight(0xaad0ff, 0.45); gRim.position.set(-8, 9, -14); scene.add(gRim);
  const gFill = new THREE.HemisphereLight(0xeef4ff, 0x3b444e, 0.32); scene.add(gFill); }
// Dynamic height-scaled ball contact shadow (crucial for depth perception on photo courts)
const ballShadow = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 3, 32, 32, 30);
  d.addColorStop(0, 'rgba(6,10,16,0.72)'); d.addColorStop(0.55, 'rgba(6,10,16,0.32)'); d.addColorStop(1, 'rgba(6,10,16,0)');
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.015; m.visible = false; scene.add(m); return m;
})();
// Subtle realistic surface scuff & soft contact glow (replaces fake neon sprite flash/ring)
const bounceRing = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.09, 24), new THREE.MeshBasicMaterial({ color: 0x1a1d18, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
bounceRing.rotation.x = -Math.PI / 2; bounceRing.position.y = 0.016; bounceRing.visible = false; scene.add(bounceRing);
let bounceT = 0;
const impactFlash = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 4, 32, 32, 28);
  d.addColorStop(0, 'rgba(255,255,255,0.45)'); d.addColorStop(0.5, 'rgba(220,235,140,0.14)'); d.addColorStop(1, 'rgba(220,235,140,0)');
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.NormalBlending }));
  sp.visible = false; scene.add(sp); return sp;
})();
let flashT = 0, flashS = 0.25;
let court = null;

// ---- picture quality: starts high and steps down by itself if the phone can't keep up
const Q = [{ dpr: 1.2, sh: 1024, fans: 0.45 }, { dpr: 1.6, sh: 1536, fans: 0.75 }, { dpr: 2, sh: 2560, fans: 1 }]; let ql = 2, slow = 0, seen = 0;
function quality(l) { ql = l; const q = Q[l]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr)); renderer.setSize(innerWidth, innerHeight, false); if (arena) { arena.thin(q.fans); const all = arena.suns || [arena.lights.sun], size = all.length > 1 ? q.sh / 2 : q.sh; all.forEach((l, i) => { const s = l.shadow; s.soft ??= s.radius; if (arena.suns) { l.castShadow = i === 0 || ql > 0; s.radius = s.soft * size / 1024; } if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; } }); } }
function watchSpeed(dt) { if (cfg.gq !== 'auto' || walking || dt <= 0 || dt > 0.2) return; seen++; slow += dt; if (seen >= 100) { const a = slow / seen; if (a > 0.0205 && ql > 0) quality(ql - 1); seen = 0; slow = 0; } }
function layout() { quality(ql); for (const c of [cam, mcam]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); } }
addEventListener('resize', layout);
const urls = {}, tex = {}, tl = new THREE.TextureLoader();
function texture(key, ref, type) { if (!tex[key]) { const t = tex[key] = tl.load(url(ref, type)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; } return tex[key]; }
// Roland Garros and Wimbledon are narrower than a phone screen, so a picture of what lies beyond each side is laid next to the photo. Without the file the edges just fade as before.
const SIDED = new Set(['01', '02']), SIDE = 264 / 1920, OVER = 48 / 1920; let sideId = '';
function sides(id) {
  if (id === sideId) return; sideId = id; document.body.classList.remove('sided'); if (!id) return;
  const im = new Image(), u = `sides-${id}.webp`; im.onload = () => { if (sideId !== id) return; $('sl').style.backgroundImage = $('sr').style.backgroundImage = `url(${u})`; document.body.classList.add('sided'); }; im.onerror = () => { if (sideId === id) sideId = ''; }; im.src = u;
}
const flat = () => cfg.vw !== '3d' || !!court?.photoOnly; // photo courts unless the 3D stadiums are chosen; some courts have only a photo
const tod = c => VENUES[c.id].indoor ? 'night' : cfg.td; // an indoor court always has the lights on
function setCourt(c) {
  if (replay) endReplay();
  court = c; const ph = flat();
  if (!arena || arena.id !== c.id || !!arena.photo !== ph) { arena?.dispose(); if (ph) { const n = texture('net' + c.id, c.net, 'image/webp'); n.flipY = true; arena = new PhotoCourt(scene, renderer, c, n); } else { arena = new Arena(scene, renderer, c.id, tod(c)); staff(); } renderer.shadowMap.once = false; } else if (!ph && arena.T !== TIMES[tod(c)]) arena.setTime(tod(c));
  document.body.classList.toggle('flat', ph); if (ph) { const u = urls[c.id] ||= url(c.image, 'image/jpeg'); for (const i of ['photo', 'blur']) if ($(i).src !== u) $(i).src = u; } else cam.clearViewOffset();
  sides(ph && SIDED.has(c.id) ? c.id : ''); view.snap = true; layout();
}

// ---- kit colours: move the cloth's main colour to the chosen one, keeping folds, trim and logos
const CLOTH = { tee: [0, 0, 520, 518], shorts: [0, 519, 311, 505] }, mains = {};
const DYES = [['White', '#f4f4f2'], ['Black', '#1d1e22'], ['Navy', '#1b2c57'], ['Blue', '#1f6fd6'], ['Sky', '#7cc4f0'], ['Teal', '#0c8a8a'], ['Green', '#2f9a4a'], ['Yellow', '#f4dc3a'], ['Orange', '#f58a24'], ['Red', '#d8283c'], ['Pink', '#f27aa8'], ['Purple', '#7a4fb8']];
const WHITE = '#f4f4f2'; // Wimbledon's rule: white only, whatever colours are saved
const rgb = h => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
function mainColours(key, ref) {
  return mains[key] ||= createImageBitmap(new Blob([bytes(ref)], { type: 'image/webp' })).then(im => {
    const out = {}; for (const k in CLOTH) {
      const [x, y, w, h] = CLOTH[k], c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, x, y, w, h, 0, 0, 48, 48);
      const d = g.getImageData(0, 0, 48, 48).data; out[k] = new THREE.Vector3(...[0, 1, 2].map(i => { const v = []; for (let j = i; j < d.length; j += 4) v.push(d[j]); return v.sort((a, b) => a - b)[v.length >> 1] / 255; }));
    } return out;
  });
}
// The same player may be on court more than once. The second one has an outfit of their own, and never the same as the first, so you can tell them apart.
const ALT = [['#1d1e22', '#1d1e22'], ['#7cc4f0', '#1b2c57'], ['#f4dc3a', '#1f6fd6'], ['#0c8a8a', '#f58a24']].map(([tee, shorts]) => ({ tee, shorts })), sameKit = (a, b) => (a.tee || '') === (b.tee || '') && (a.shorts || '') === (b.shorts || '');
const unlike = (ids, kits) => ids.reduce((out, id, i) => { const used = out.filter((k, j) => ids[j] === id), k = kits[i] || {}; out.push(used.some(u => sameKit(u, k)) ? ALT.find(a => !used.some(u => sameKit(u, a))) : k); return out; }, []);
const kitKey = i => { const ids = cast(), n = ids.slice(0, i).filter(id => id === ids[i]).length; return ids[i] + (n ? '#' + n : ''); }, kitOf = i => unlike(cast(), cast().map((id, k) => cfg.kit?.[kitKey(k)]))[i] || {};
function makeFigure(info, courtId, layer, kitOverride, slot) {
  const skin = courtId === '02' && info.skins.wim ? 'wim' : 'default', key = info.id + skin, ref = info.skins[skin], U = kitUniforms(), tex = texture(key, ref, 'image/webp'), mat = bodyMaterial(tex, U, noise()), f = new Figure(D, info, bodyMesh(info, arr), mat, tex, layer); scene.add(f.root);
  let ready = false; f.paint = () => { const light = v => Math.min(v.x, v.y, v.z) > 0.82, kit = cfg.ct === '02' ? { tee: light(U.teeM.value) ? '' : WHITE, shorts: light(U.shoM.value) ? '' : WHITE } : (kitOverride !== undefined ? kitOverride : kitOf(slot)) || {}; U.dyeOn.value.set(ready && kit.tee ? 1 : 0, ready && kit.shorts ? 1 : 0); if (kit.tee) U.teeC.value.copy(rgb(kit.tee)); if (kit.shorts) U.shoC.value.copy(rgb(kit.shorts)); };
  mainColours(key, ref).then(m => { U.teeM.value.copy(m.tee); U.shoM.value.copy(m.shorts); ready = true; f.paint(); }).catch(() => {});
  return f;
}
// Umpire, line judges and ball kids: the same body model frozen in a few poses, dressed in the venue's colours, with caps.
const stills = {};
function still(pose) {
  if (stills[pose]) return stills[pose]; const inf = D.players.find(p => p.id === 'wawrinka') || D.players[0], g = inf.geo, src = new THREE.BufferGeometry(), A = (n, T, r, s, nn) => src.setAttribute(n, new THREE.BufferAttribute(arr(T, r), s, nn)); A('position', Float32Array, g.pos, 3); A('normal', Int8Array, g.nor, 3, true); A('uv', Float32Array, g.uv, 2); A('skinIndex', Uint8Array, g.si, 4); A('skinWeight', Uint8Array, g.sw, 4, true); src.setIndex(new THREE.BufferAttribute(arr(Uint16Array, g.idx).slice(0, g.racketStart), 1));
  const f = new Figure(D, inf, src, new THREE.MeshBasicMaterial(), null); f.pose(pose === 'ready' ? inf.clips.ret : inf.clips.wait, 3, 1);
  if (pose === 'sit' || pose === 'kneel' || pose === 'stand') { f.fk(); const X = new V3(1, 0, 0), turn = (j, a) => f.spinG(j, new THREE.Quaternion().setFromAxisAngle(X, a)), sit = pose === 'sit', st = pose === 'stand';
    for (const [k, a, b] of sit ? [['L', -1.35, 1.35], ['R', -1.35, 1.35]] : st ? [] : [['L', -1.35, 1.45], ['R', 0.25, 1.6]]) { turn(f.J[k].leg[0], a); turn(f.J[k].leg[1], b); }
    for (const k of ['L', 'R']) { const h = f.P[f.J.sp[0]].clone(), s = k === 'L' ? 1 : -1; f.reach(f.J[k].arm, st ? h.add(new V3(s * 0.7, -1.6, -2.1)) : h.add(new V3(s * 1.4, sit ? -0.2 : 0.6, 3.6))); } f.p[1] -= sit ? 0 : st ? 0 : 4.2; f.apply(); }
  f.root.scale.setScalar(1); f.root.updateMatrixWorld(true); const P = src.attributes.position, N = P.count, out = new Float32Array(N * 3), v = new V3(); for (let i = 0; i < N; i++) { v.fromBufferAttribute(P, i); f.mesh.applyBoneTransform(i, v); out.set([v.x, v.y, v.z], i * 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); geo.setAttribute('uv', src.attributes.uv.clone()); geo.setIndex(src.index); geo.computeVertexNormals(); const head = new V3().setFromMatrixPosition(f.bones[f.J.head].matrixWorld); f.root.updateMatrixWorld(true); const hq = f.G[f.J.head].clone(), fw = f.headFwd.clone().applyQuaternion(hq); return stills[pose] = { geo, head, fw, inf, sitY: f.P[1].y };
}
function staff() {
  const v = VENUES[court.id], S = 1.8 / UNIT, put = (pose, tee, shorts, x, y, z, ry, k = 1, cap = null) => {
    const q = still(pose), U = kitUniforms(), key = q.inf.id + 'default', ref = q.inf.skins.default, m = bodyMaterial(texture(key, ref, 'image/webp'), U, noise()); mainColours(key, ref).then(c => { U.teeM.value.copy(c.tee); U.shoM.value.copy(c.shorts); U.teeC.value.copy(rgb(tee)); U.shoC.value.copy(rgb(shorts)); U.dyeOn.value.set(1, 1); });
    const o = new THREE.Mesh(q.geo.clone(), m); o.scale.setScalar(S * k); o.position.set(x, y - (pose === 'sit' ? (q.sitY - 0.9) * S * k : 0), z); o.rotation.y = ry; o.castShadow = true; arena.group.add(o);
    if (cap) { const c = new THREE.Group(), cm = new THREE.MeshStandardMaterial({ color: cap, roughness: 0.9 }), dome = new THREE.Mesh(new THREE.SphereGeometry(0.98, 14, 8, 0, 6.3, 0, 1.55), cm), brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.07, 14), cm); dome.scale.set(0.86, 0.9, 1.05); brim.position.set(0, 0.08, 0.95); c.add(dome, brim); c.position.copy(q.head).addScaledVector(q.fw, 0.15); c.position.y += 0.92; c.rotation.x = Math.asin(Math.max(-1, Math.min(1, -q.fw.y))) * 0.8; o.add(c); } };
  const cap = v.kind === 1 ? null : '#f4f4f0', W = v.kind === 1 ? '#f1efe6' : '#e9e6da';
  for (const x of [-4.1, 0, 4.1]) put('ready', v.judge, W, x, 0, -HZ + 0.75, 0, 1, cap); for (const x of [-10.6, 10.6]) put('stand', v.kids, v.kind === 0 ? '#1d2f4a' : v.kids, x, 0, -HZ + 1.3, 0, 0.9, cap);
  put('kneel', v.kids, v.kind === 0 ? '#1d2f4a' : v.kids, 7.2, 0, 0.55, -Math.PI / 2, 0.9, cap); put('kneel', v.kids, v.kind === 0 ? '#1d2f4a' : v.kids, -7.2, 0, 0.3, Math.PI / 2, 0.9, cap);
  for (const z of [-11.8, 6.4]) put('ready', v.judge, W, -10.9, 0, z, Math.PI / 2, 1, cap); put('ready', v.judge, W, 10.9, 0, -11.8, -Math.PI / 2, 1, cap);
  put('sit', v.judge, W, arena.chair.x - 0.05, arena.chair.y + 0.05, 0, -Math.PI / 2, 1, v.kind === 1 ? '#e8dfc4' : '#f4f4f0');
}
const v3 = new V3();

// ---- match running
let M = null, figs = [], cfg = store.get('pt2-cfg', {}), running = false, demo = null;
const SLOT = ['me', 'op', 'pa', 'o2'], dbl = () => cfg.md === 'doubles', cast = pr => SLOT.slice(0, dbl() && !pr ? 4 : 2).map(k => cfg[k]); // the players: you, opponent, your partner, their partner
let online = null; // two people: { humans, you }
const teamName = t => M.p.filter((p, i) => team(i) === t).map(p => last(p.info.name)).join(' / ');
const stam = t => { const P = M.p.filter((p, i) => team(i) === t), own = P.includes(M.p[me()]) ? M.p[me()].stam : P.reduce((a, p) => a + (p.stam ?? 1), 0) / P.length; return Math.max(0, Math.min(1, own ?? 1)); }; // the bar shows your own player, or the average of the other team
const last = n => n.split(' ').slice(-1)[0], PAN = 8, SURF = { clay: 0, grass: 1, hard: 2 };
function figures(menu = $('menu').hidden === false, kits = null) { figs.forEach(f => f.free(scene)); figs = cast(!menu && cfg.pr).map((id, i) => makeFigure(D.players.find(p => p.id === id), cfg.ct, menu ? 1 : 0, kits ? kits[i] : undefined, i)); }
function newMatch(score, seedOverride, kits = null, stats = null) {
  setSeed(seedOverride ?? ((Math.random() * 1e9) | 0)); const c = D.courts.find(q => q.id === cfg.ct);
  const four = dbl() && !cfg.pr; M = new (four ? Doubles : Match)({ humans: demo ? [] : online?.humans || [0], court: c, wind: VENUES[c.id].wind, rho: { '01': 0.985, '02': 1, '03': 0.965, '04': 0.97, '06': 0.96, '10': 0.98, '11': 0.98, '12': 0.99, '13': 0.97 }[c.id], players: cast(cfg.pr).map(id => D.players.find(p => p.id === id)), clips: D.clips, level: cfg.lv, games: cfg.ln === 'quick' ? 2 : cfg.ln === 'short' ? 4 : 6, sets: cfg.ln === 'long' ? 2 : 1, tbMode: cfg.ln === 'tb' ? 'tiebreak' : 'standard', assist: cfg.as === 'auto', auto: demo, p2Human: net.active && !four, score, stats, practice: !!cfg.pr, best: store.get('pt2-best', 0) });
  M.you = net.active ? online?.you ?? net.idx : 0; M.them = online ? online.humans.find(i => i !== M.you) : 1 - M.you; if (tape.f[0]?.q.length !== M.p.length) tape.f.length = 0;
  M.handAt = i => { figs[i].handWorld(v3); const fl = flip(); return { x: v3.x * fl, y: v3.y, z: v3.z * fl }; };
  $('menu').hidden = true; figures(false, kits); figs.forEach((f, i) => { f.onStep = (x, z, sp) => stepped(i, x, z, sp); }); setCourt(c); arena.wipe(); stageFor(false); $('hud').hidden = false; running = true; tape.n = 0; hitAt.length = 0; lp = null; $('photo').decode?.().then(ready, () => {}); close = null; $('hawk').hidden = $('rep').hidden = true; board(); view.snap = true;
  intro = score || demo || cfg.pr || net.active ? 0 : INTRO; $('card').hidden = !intro; if (intro) { $('card').querySelector('b').textContent = `${teamName(0)} v ${teamName(1)}`; $('card').classList.toggle('four', four); $('card').querySelector('span').textContent = arena.photo ? c.name : `${c.name}, ${TIMES[tod(c)].name.toLowerCase()}`; } $('hud').classList.toggle('show', !intro);
}
function board() {
  boardArena(); if (M.practice) { const n = M.phase === 'dead' ? M.lastN || 0 : Math.max(0, M.hits - 1); [['RALLY', n], ['BEST', Math.max(M.best, n)]].forEach(([t, v], i) => { const r = $('board').rows[i], th = document.createElement('th'), c = document.createElement('td'); th.textContent = t; c.textContent = v; c.className = 'pt'; r.replaceChildren(th, c); }); return; }
  const s = M.score, pts = M.scoreText(), sv = M.server;
  [...$('board').rows].forEach((r, i) => {
    r.replaceChildren(); const th = document.createElement('th'); if (team(sv) === i && !M.over) th.className = 'srv';
    if (M.dbl) [i, i + 2].forEach((n, k) => { const b = el('b', n === sv && !M.over ? 'on' : '', last(M.p[n].info.name)); th.append(k ? ' / ' : '', b); }); else th.textContent = last(M.p[i].info.name); // in doubles the name of the one who serves is lit
    const bar = document.createElement('i'), st = stam(i);
    bar.className = 'stam' + (st < 0.62 ? ' low' : st < 0.8 ? ' mid' : '');
    bar.style.setProperty('--s', Math.round(st * 100) + '%');
    th.append(bar); r.append(th);
    for (const g of s.done) { const c = r.insertCell(); c.textContent = g[i]; } if (!M.over) { r.insertCell().textContent = s.games[i]; const c = r.insertCell(); c.textContent = pts[i]; c.className = 'pt'; }
  });
}
function boardArena() { if (!arena) return; if (M.practice) return arena.result([['Rally', String(M.phase === 'dead' ? M.lastN || 0 : Math.max(0, M.hits - 1))], ['Best', String(M.best)]]); const p = M.scoreText(), s = M.score; arena.result([0, 1].map(i => [teamName(i), ...s.done.map(g => String(g[i])), ...(M.over ? [] : [String(s.games[i]), p[i] || '-'])])); }
let callT = 0, spT = 0; function call(t, d = 1.4) { $('call').textContent = t; $('call').classList.add('on'); callT = d; }
function say() { if (M.score.tb || M.over) return; const o = team(M.server), p = M.scoreText(), a = p[o], b = p[1 - o]; if (a === '' || b === '' || (a === '0' && b === '0')) return; snd.play(`ann_score_${a}-${b}`, 0.9); }
const PACE = [0.8, 0.55, 0.42];
function stepped(i, x, z, sp) { const k = SURF[M.court.surface], fl = flip(), near = M.p[i].side * fl > 0; snd.step(k, Math.min(0.12, 0.02 + sp * 0.012) * (near ? 1 : 0.45), x * fl / PAN); if (k === 0 && sp > 2.5) { dust.puff(x * fl, 0.03, z * fl, 3, '#c98058', { up: 0.35, out: 0.35, size: 0.12, life: 0.5, a: 0.28 }); arena.mark(x * fl, z * fl, 0.26, 0.11, Math.random() * 3); } }
function events() {
  const k = SURF[M.court.surface], fl = flip();
  for (const e of M.events) {
    if (e.type === 'hit') {
      const s = e.speed > 33 ? 'str' : e.speed > 22 ? 'med' : 'low', v = { '01': 'rg', '02': 'u1', '03': 'ao', '04': 'u1', '06': 'ao', '10': 'u1', '11': 'u1', '12': 'ao', '13': 'u1' }[M.court.id], n = 1 + (Math.random() * (s === 'low' ? 5 : 10) | 0);
      const farH = M.p[e.i].side * fl < 0; snd.play(`${v}_hit_${s}${n}`, farH ? 0.62 : 0.95, 0.97 + Math.random() * 0.06, M.ball.x * fl / PAN, farH ? 1 : 0); trailCut = true; if (e.serve) hitAt.length = 0; hitAt.push({ t: M.t, i: e.i }); if (M.practice) board(); snd.murmur(0.06); squash = 0.04;
      if (e.speed > 28) {
        flashT = 0.07; flashS = 0.22 + Math.min(0.14, (e.speed - 28) * 0.012);
        impactFlash.position.set(M.ball.x * fl, Math.max(0.15, M.ball.y), M.ball.z * fl);
        impactFlash.visible = true;
      }
      if (e.speed > 32 && k === 0) dust.puff(M.ball.x * fl, 0.04, M.ball.z * fl, 3, '#c98058', { up: 0.25, out: 0.45, size: 0.06, life: 0.32, a: 0.32 });
      if (e.serve) { $('speed').textContent = Math.round(e.speed * 3.6) + ' km/h'; $('speed').classList.add('on'); spT = 2.2; }
    } else if (e.type === 'bounce') {
      snd.thud(Math.min(0.5, e.v / 16), e.x * fl / PAN, k); squash = 0.045; const sp = Math.hypot(e.vx, e.vz), a = Math.atan2(e.vx * fl, e.vz * fl); if (e.v > 2) {
        arena.mark(e.x * fl, e.z * fl, 0.1 + sp * 0.0045, 0.085, a);
        bounceT = 0.14; bounceRing.position.set(e.x * fl, 0.016, e.z * fl); bounceRing.visible = true;
        bounceRing.material.color.set(k === 0 ? 0x9c5a3c : k === 1 ? 0x5c6e32 : 0x1b222a);
      }
      if (e.v > 3) { if (k === 0) dust.puff(e.x * fl, 0.03, e.z * fl, 9, '#d58a5e', { up: 0.9, out: 0.45, vx: e.vx * fl * 0.05, vz: e.vz * fl * 0.05, size: 0.13, life: 0.6, a: 0.42 }); else if (k === 1) dust.puff(e.x * fl, 0.03, e.z * fl, 4, '#8fae5a', { up: 0.9, out: 0.4, vx: e.vx * fl * 0.04, vz: e.vz * fl * 0.04, size: 0.035, life: 0.4, a: 0.7 }); const g = gap(e.x, e.z, false); if (Math.abs(g) < 0.05) dust.puff(e.x * fl, 0.03, e.z * fl, 6, '#f4f4f0', { up: 0.7, out: 0.4, size: 0.09, life: 0.5, a: 0.4 }); }
    } else if (e.type === 'land') close = { ...e, g: gap(e.x, e.z, M.isServe && M.hits === 1) };
    else if (e.type === 'stop') { snd.shoe(k, Math.min(0.5, 0.12 + Math.hypot(e.vx, e.vz) * 0.06) * (M.p[e.i].side * fl < 0 ? 0.5 : 1), e.x * fl / PAN); if (k === 0) dust.puff(e.x * fl, 0.05, e.z * fl, 14, '#c98058', { up: 0.6, out: 0.5, vx: e.vx * fl * 0.35, vz: e.vz * fl * 0.35, size: 0.22, life: 0.8, a: 0.34 }); }
    else if (e.type === 'net') { arena.hitNet(e.x * fl, e.y, (e.dir || 1) * fl * Math.min(0.5, 0.06 + e.v * 0.013)); snd.play('net' + (1 + (Math.random() * 5 | 0) || ''), 0.8) || snd.play('net', 0.8); }
    else if (e.type === 'fault') { call(e.why === 'net' ? 'Fault, net' : 'Fault'); if (e.why === 'out') hawk(false); }
    else if (e.type === 'rally') {
      M.lastN = e.n; board(); store.set('pt2-best', M.best); call((e.why === 'out' ? 'Out. ' : e.why === 'net' ? 'Net. ' : '') + (e.record && e.n > 2 ? `New best, ${e.n} shots` : `${e.n} ${e.n === 1 ? 'shot' : 'shots'}`), 1.5); if (e.record && e.n > 9) { snd.claps(2.2, 0.35); arena.excite = 0.7; }
    } else if (e.type === 'point') {
      lp = { w: e.w, hits: hitAt.slice(), from: served };
      const T = { ace: 'Ace', winner: 'Winner', out: 'Out', net: 'Net', double: 'Double fault' }[e.why], nm = teamName(e.w), big = e.why === 'winner' || e.why === 'ace' || e.game || e.rally > 9;
      call(e.match ? `Game, set and match, ${nm}` : e.set ? `Set, ${nm}` : e.game ? `Game, ${nm}` : T, e.game ? 2.6 : 1.6); board(); arena.excite = e.match ? 2.6 : e.game ? 1.7 : big ? 1.3 : 0.5; (big ? snd.cheer : snd.claps)(e.match ? 3.8 : e.game ? 3.4 : big ? 2.8 : 1.6, e.game ? 0.6 : big ? 0.5 : 0.22); snd.murmur(0.13);
      if (e.why === 'out') hawk(false); else if ((e.why === 'winner' || e.why === 'ace') && close?.ok) hawk(true);
      // Highlights: winners, aces, longer rallies and every point that ends a game. The replay follows whoever won the point.
      const clean = e.why === 'winner' || e.why === 'ace'; if (!demo && !net.active && e.why !== 'double' && (cfg.rp === 'all' || cfg.rp === 'on' && (clean || e.game || e.match || e.rally > 5))) want = { w: e.w };
      const m = M; setTimeout(() => M === m && say(), 1300 / pace()); if (!online || !M.dbl) store.set('pt2-save', M.over ? null : { cfg, score: M.score, stats: M.stats }); if (statBox?.isConnected && $('dlg').open) fillStats(statBox); if (M.over) { const done = () => { if (M === m) want || replay ? setTimeout(done, 300) : result(); }; setTimeout(done, 2900); }
    }
  }
  M.events.length = 0;
}
// Distance past the nearest line that matters: below zero is in.
function gap(x, z, serve) { const r = 0.033; return serve ? Math.max(Math.abs(z) - COURT.service, Math.abs(x) - COURT.single, x * M.sx) - r : Math.max(Math.abs(x) - M.wide, Math.abs(z) - COURT.half) - r; }
let close = null;
function hawk(inn) { // Line review picture for very close balls
  if (!close || Math.abs(close.g) > 0.075 || (inn ? close.g > 0 : close.g <= 0)) return; const c = $('hawk').querySelector('canvas'), g = c.getContext('2d'), W = c.width, H = c.height, v = VENUES[court.id], px = 800, mm = Math.max(1, Math.round(Math.abs(close.g) * 1000));
  g.fillStyle = v.in; g.fillRect(0, 0, W, H); g.fillStyle = v.out; g.fillRect(0, 0, W, H * 0.56); g.fillStyle = '#f5f6f3'; g.fillRect(0, H * 0.56, W, 0.05 * px); g.save(); g.translate(W / 2, H * 0.56 - close.g * px - 0.033 * px); g.rotate(0.2); g.fillStyle = '#1a1f16b8'; g.beginPath(); g.ellipse(0, 0, 0.036 * px, 0.033 * px, 0, 0, 7); g.fill(); g.restore();
  $('hawk').querySelector('p').textContent = inn ? `In by ${mm} mm` : `Out by ${mm} mm`; $('hawk').hidden = false; hawkT = 2.4;
}
const pace = () => net.active ? 0.92 : cfg.sp === 'real' ? 1 : cfg.sp === 'slow' ? 0.68 : 0.84;

// ---- cameras
const INTRO = 5.2; let intro = 0; const view = { p: new V3(0, 9, 38), a: new V3(), fov: 20, snap: true }, at = new V3(), eye = new V3();
function shot(p, a, fov, dt, k = 5) { const u = view.snap ? 1 : 1 - Math.exp(-dt * k); view.p.lerp(p, u); view.a.lerp(a, u); view.fov += (fov - view.fov) * u; view.snap = false; cam.position.copy(view.p); cam.up.set(0, 1, 0); cam.lookAt(view.a); if (Math.abs(cam.fov - view.fov) > 0.001) { cam.fov = view.fov; cam.updateProjectionMatrix(); } }
// Broadcast picture, worked out for any screen shape so both players and the lines always fit.
function broadcast(px, bx) {
  const A = innerWidth / innerHeight, wide = A > 1.15, H = wide ? 9.0 : 14.5, D_ = wide ? 37 : 33, need = Math.atan((wide ? 7.9 : 6.1) / Math.hypot(H, D_ - 12)), v = Math.max(wide ? 18.2 : 24, 2 * Math.atan(Math.tan(need) / A) * 180 / Math.PI), half = v / 2 * Math.PI / 180, low = wide ? 0.95 : 0.34, z = wide ? 15.3 : 14.5, pitch = Math.atan2(H, D_ - z) - Math.atan(low * Math.tan(half)), sx = wide ? 0.12 : 0.26;
  eye.set(px * sx, H, D_); at.set(px * sx * 1.25 + bx * 0.05, H - Math.tan(pitch) * 40, D_ - 40); return v;
}
// Photo courts: the drawing camera copies the one that took the picture. Zoom and pan move the picture and the drawing together.
const REACH = 3.35; // as high as a server's racket and toss go, metres
const lens = { z: 1, u: 0.5, v: 0.5, h: 400, y: 0 }, pv = new V3();
function photoShot(zoom, x, y, z, dt, k = 4) {
  const W = innerWidth, H = innerHeight, land = W >= H, [f, pitch, cy, cz, cx, yaw] = court.cam;
  cam.clearViewOffset(); cam.fov = view.fov = 2 * Math.atan(270 / f) * 180 / Math.PI; cam.aspect = 16 / 9; cam.position.set(cx, cy, cz); cam.rotation.order = 'YXZ'; cam.rotation.set(-pitch, -yaw, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const at_ = (y, z) => (1 - pv.set(0, y, z).project(cam).y) / 2; // how far down the photo a spot in the middle of the court is, 0 to 1
  // One size and one place for the whole match, worked out from the court and the screen alone, never from where the players are. On a screen wider than the photo
  // the picture grows towards the full width, as far as there is still room for the far server's racket and toss at the top and a near player two or three steps behind the baseline at the bottom.
  const top = Math.min(at_(REACH, -12.3), at_(2.1, -17)), h = !land ? W * 1.34 * 9 / 16 : W > H * 16 / 9 ? Math.max(H, Math.min(W * 9 / 16, H * 0.97 / (at_(0, 15) - top))) : Math.min(H, W * 1.34 * 9 / 16), w = h * 16 / 9;
  lens.y = land && h > H ? Math.max(H - h, Math.min(0, H * 0.015 - top * h)) / H : 0; pv.set(x, y, z).project(cam);
  const q = view.snap ? 1 : 1 - Math.exp(-dt * k); view.snap = false; lens.z += (zoom - lens.z) * q; lens.u += ((pv.x + 1) / 2 - lens.u) * q; lens.v += ((1 - pv.y) / 2 - lens.v) * q;
  const s = lens.z, w2 = w * s, h2 = h * s, a = Math.min(1, (s - 1) / 0.35), x0 = (W - w) / 2, y0 = !land ? H * 0.1 : h <= H ? (H - h) / 2 : lens.y * H, fit = (o, size, room) => size >= room ? Math.max(room - size, Math.min(0, o)) : (room - size) / 2, X = x0 + (fit(W / 2 - lens.u * w2, w2, W) - x0) * a, Y = y0 + (fit(H * 0.52 - lens.v * h2, h2, H) - y0) * a;
  lens.h = h2; cam.setViewOffset(w2, h2, -X, -Y, W, H); const p = $('photo').style; p.width = w + 'px'; document.body.classList.toggle('fill', w >= W - 1); p.setProperty('--m', Math.min(5, Math.max(0, W - w) / W * 100).toFixed(2) + '%'); p.height = h + 'px'; p.transform = `translate(${X}px,${Y}px) scale(${s})`;
  document.body.classList.toggle('wide', w * (1 + 2 * SIDE) >= W - 1); for (const [i, x] of [['sl', -SIDE], ['sr', 1 - OVER]]) { const e = $(i).style; e.width = (SIDE + OVER) * w + 'px'; e.height = h + 'px'; e.transform = `translate(${X + x * w * s}px,${Y}px) scale(${s})`; }
}
function close_(p, b) { const A = innerWidth / innerHeight, port = A < 1.15; eye.set(p.x * 0.86, port ? 4.6 : 3.15, p.z + (port ? 8.6 : 6.6)); at.set(p.x * 0.42 + b.x * 0.12, port ? -1.2 : 0.55, -7); return port ? 62 : 44; }
function camera(dt) {
  const fl = flip(), my = me();
  if (arena.photo) { if (intro > 0) { const u = 1 - intro / INTRO, q = M.p[M.server]; return u < 0.4 ? photoShot(1 + u * 0.25, 0, 1, 0, dt, 9) : photoShot(q.side * fl > 0 ? 1.8 : 2.7, q.x * fl, 1.1, q.z * fl, dt, 2.2); } return photoShot(1, 0, 1, 0, dt, 4); }
  const p = M.p[my], px = p.x * fl, pz = p.z * fl, b = M.ball, B = b.held >= 0 ? 0 : b.x * fl;
  if (intro > 0) { const u = 1 - intro / INTRO, e = u * u * (3 - 2 * u); if (u < 0.5) { eye.set(-30 + 22 * u, 23 - 14 * u, 4 + 26 * u); at.set(4 - 6 * u, 1, -8 + 6 * u); return shot(eye, at, 46, dt, 99); } const s = figs[M.server], k = (u - 0.5) * 2, z = M.p[M.server].side * fl; void s; eye.set(M.p[M.server].x * fl + 2.9 - k * 1.2, 1.35, M.p[M.server].z * fl - z * (3.6 - 0.6 * k)); at.set(M.p[M.server].x * fl, 1.15, M.p[M.server].z * fl); void e; if (u - dt / INTRO < 0.5) view.snap = true; return shot(eye, at, 34, dt, 99); }
  const f = cfg.cv === 'close' ? close_({ x: px, z: pz }, { x: b.x * fl }) : broadcast(px, B); shot(eye, at, f, dt, cfg.cv === 'close' ? 6 : 3.2);
}

// ---- replay, cut like a TV highlight: the point winner's last shot and up to two shots before it, from one of three
// places: the TV camera, behind the player, or behind the opponent. The last seconds are kept as they were drawn.
const ANGLES = ['tv', 'back', 'front'], bag = []; let lastAngle = '';
function angle() { if (!bag.length) { bag.push(...ANGLES.slice().sort(() => Math.random() - 0.5)); if (bag.at(-1) === lastAngle) bag.unshift(bag.pop()); } return lastAngle = bag.pop(); }
// On photo courts the two low angles look into the same photo, thrown back onto the ground and walls (photoStage in arena.js).
let walking = false;
function ready() { if (!walking && arena?.photo && cfg.rp !== 'off' && !demo && $('photo').naturalWidth) { arena.walk($('photo'), 1); renderer.compile(scene, cam); arena.walk(null, 0); } }
function walk(end) { if (!arena?.photo || !end && !walking) return; walking = !!end; arena.walk($('photo'), end); document.body.classList.toggle('flat', !end); if (end) { cam.clearViewOffset(); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } }
// The tape holds about 90 seconds, enough for a whole long point. "lp" is the last finished point: when it was served, every shot, and who won it.
const tape = { f: [], n: 0, cap: 5400 }, hitAt = []; let replay = null, want = null, lp = null;
const lastT = () => tape.n ? tape.f[(tape.n - 1) % tape.cap].t : -9;
function record() { const t = M.seen(-1)?.t ?? M.t; if (tape.n && t - lastT() < 0.011) return; const i = tape.n++ % tape.cap, r = tape.f[i] ||= { t: 0, b: new Float32Array(4), q: figs.map(() => new Float32Array(150)) }; r.t = t; r.b.set([ball.position.x, ball.position.y, ball.position.z, 1]); figs.forEach((f, k) => f.save(r.q[k], 0)); }
function startReplay(full, paused) {
  want = null; if (!lp) return false; const { w, hits } = lp, now = lp.until ?? lastT();
  let k = hits.length - 1; while (k > 0 && team(hits[k].i) !== w) k--; if (k < 0) return false; const hit = hits[k].t, end = Math.min(now, Math.max(hit + 1.9, hits.at(-1).t + 1.2));
  let j = Math.max(0, k - 2); while (j < k && hit - hits[j].t > 3.6) j++; let from = hits[j].t - (j ? 0.7 : 1.1); if (full) { j = 0; from = Math.max(lp.from, hits[0].t - 1.7); }
  const F = []; for (let i = Math.max(0, tape.n - tape.cap); i < tape.n; i++) { const f = tape.f[i % tape.cap]; if (f.t >= from - 0.05 && f.t <= now) F.push(f); } if (!F.length) return false; from = Math.max(F[0].t, from); if (from >= end - 0.6) return false;
  const kind = full ? replay?.kind || 'tv' : angle(); walk(0); replay = { F, t: from, end, hit, i: 0, kind, w: hits[k].i, o: hits.slice(0, k).findLast(h => team(h.i) !== w)?.i ?? hits.slice(k + 1).find(h => team(h.i) !== w)?.i ?? 1 - w, s: M.p[w].side * flip(), off: 0, shots: k - j + 1, full: !!full, paused: paused || replay?.paused }; aimReplay(); $('full').hidden = !!full;
  hist.length = 0; view.snap = true; $('hud').classList.remove('show'); $('rep').hidden = false; $('call').classList.remove('on'); $('hawk').hidden = true; wipe(); return true;
}
function aimReplay() { const r = replay; r.off = 0; walk(r.kind === 'tv' ? 0 : r.kind === 'back' ? r.s : -r.s); view.snap = true; hist.length = 0; }
function nextAngle() { replay.kind = ANGLES[(ANGLES.indexOf(replay.kind) + 1) % 3]; aimReplay(); }
function wipe() { const w = $('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
function endReplay() { const back = replay?.paused; walk(0); replay = null; $('rep').hidden = true; $('hud').classList.add('show'); view.snap = true; hist.length = 0; wipe(); if (back) pause(); }
function playReplay(dt) {
  const r = replay, o = r.t - r.hit, slow = Math.max(0, Math.min(1, (o + 0.5) / 0.25, (0.5 - o) / 0.3)); r.t += dt * ((o < 0 ? (r.full ? pace() : 0.85) : 0.6) * (1 - slow) + 0.22 * slow); if (r.t >= r.end) return endReplay(); while (r.i < r.F.length - 2 && r.F[r.i + 1].t <= r.t) r.i++; const a = r.F[r.i], b = r.F[Math.min(r.i + 1, r.F.length - 1)], u = b.t > a.t ? Math.max(0, Math.min(1, (r.t - a.t) / (b.t - a.t))) : 0;
  figs.forEach((f, k) => f.load(a.q[k], b.q[k], u)); ball.position.set(...[0, 1, 2].map(n => a.b[n] + (b.b[n] - a.b[n]) * u)); const B = ball.position, P = figs[r.w].root.position, O = figs[r.o].root.position, port = innerWidth < innerHeight * 1.15, s = r.s;
  ball.scale.setScalar(r.kind === 'tv' ? B.z < 0 ? 1.08 : 0.96 : Math.max(0.82, Math.min(1.25, cam.position.distanceTo(B) / 17))); trailStep(B);
  if (r.kind === 'tv') { // the match camera, leaning in on the winning shot
    if (arena.photo) return photoShot(1 + 0.22 * slow, P.x * 0.6 + B.x * 0.2, 1, P.z * 0.6, dt, 2.5); const f = broadcast(P.x, B.x); at.lerp(P, 0.12 * slow); return shot(eye, at, f * (1 - 0.16 * slow), dt, 2.5);
  }
  // Both low cameras stand just above the back wall and tilt so that the nearer player stays in the picture, feet included.
  const back = r.kind === 'back', N = back ? P : O, e = back ? s : -s, half = (port ? 28 : 19.5) * (1 - (back ? 0.08 : 0.4) * slow); r.off ||= O.x > P.x ? -1 : 1;
  eye.set(back ? P.x * 0.7 : O.x * 0.45 + r.off * 2, 3.9, e * 19.9); const run = Math.abs(eye.z - N.z), tilt = Math.max(port ? 6 : 8, Math.min(17, Math.atan(3.9 / Math.max(3, run)) * 57.3 + 3 - half)) * (back ? 1 : 1 - 0.45 * slow) / 57.3;
  at.set(back ? P.x * 0.4 + B.x * 0.15 + O.x * 0.15 : (P.x * 0.6 + O.x * 0.2 + B.x * 0.1) * (1 - slow) + P.x * 0.95 * slow, 3.9 - Math.tan(tilt) * 26, -e * 6.1); shot(eye, at, half * 2, dt, 2.8);
}
const skip = () => { if (intro > 0) { intro = 0.001; return true; } if (replay) { endReplay(); return true; } return false; };

let served = 0, lastC = 0, trailCut = false, wasPhase = '', squash = 0, hawkT = 0; const hist = [];
function frame(dt) {
  if (M && running) {
    const g = dt * pace(), hold = intro > 0 || replay; if (intro > 0 && (intro -= dt) <= 0) { intro = 0; $('card').hidden = true; $('hud').classList.add('show'); view.snap = true; wipe(); }
    if (!hold) {
      if (net.active && net.role === 'guest') {
        M.t += g; M.phaseT += g;
        if (M.serving) M.serving.t += g;
        if (M.phase === 'rally' && M.ball.held < 0) fly(M.ball, g);
        const kP = 1 - Math.exp(-g * 18), kB = 1 - Math.exp(-g * 22);
        if (M._tb && M.ball.held < 0) {
          M.ball.x += (M._tb[0] - M.ball.x) * kB;
          M.ball.y += (M._tb[1] - M.ball.y) * kB;
          M.ball.z += (M._tb[2] - M.ball.z) * kB;
          M._tb[0] += M.ball.vx * g; M._tb[1] += M.ball.vy * g; M._tb[2] += M.ball.vz * g;
        }
        M.p.forEach((q, i) => {
          q.x += q.vx * g; q.z += q.vz * g;
          const tp = M._tp?.[i];
          if (tp) {
            tp.x += q.vx * g; tp.z += q.vz * g;
            q.x += (tp.x - q.x) * kP;
            q.z += (tp.z - q.z) * kP;
          }
        });
      } else {
        M.tick(g);
        const ev = net.active ? M.events.slice() : null;
        events();
        if (net.active && net.role === 'host' && (ev.length || !M._sync || M.t - M._sync > 0.033)) {
          M._sync = M.t;
          net.send({
            t: 'sync', mt: M.t, ph: M.phase, pt: M.phaseT, sx: M.sx, flt: M.fault,
            hi: M.hits, la: M.last, tk: M.taker, bn: M.bounces, is: M.isServe, ov: M.over, sc: M.score, ss: M.stats,
            b: [M.ball.x, M.ball.y, M.ball.z, M.ball.vx, M.ball.vy, M.ball.vz, M.ball.wx, M.ball.wy, M.ball.wz, M.ball.held],
            sv: M.serving ? { type: M.serving.type, t: M.serving.t, ch: M.serving.charge, h: M.serving.held } : null,
            p: M.p.map(q => ({
              x: q.x, z: q.z, vx: q.vx, vz: q.vz, act: q.act, actT: q.actT || 0,
              ch: q.charge || 0, st: q.stroke, hd: !!q.held, sl: q.slide || 0, sp: q.split || 0, cr: !!q.cheer, stm: q.stam ?? 1,
              sw: q.swing ? { k: Object.keys(q.clips).find(k => q.clips[k] === q.swing.clip) || 'fh', t0: q.swing.t0, hitT: q.swing.hitT, until: q.swing.until, done: !!q.swing.done, w: q.swing.w, half: !!q.swing.half, serve: !!q.swing.serve } : null
            })),
            ev
          });
        }
      } if (M.phase !== wasPhase) { if (M.phase === 'serve' || M.phase === 'feed') { if (M.phase === 'feed') M.lastN = 0; board(); figs.forEach(f => { f.sw = undefined; }); hist.length = 0; want = null; if (lp) lp.until ??= lastT(); served = M.t; if (wasPhase === 'dead') { figs.forEach(f => f.reset()); view.snap = true; const g = $('gl'); g.classList.remove('cut'); void g.offsetWidth; g.classList.add('cut'); } snd.murmur(0.05); } wasPhase = M.phase; } }
    if (replay) playReplay(dt);
    else {
      const far = M.ball.held < 0 && M.phase !== 'dead' ? M.ball : M.ball.held >= 0 ? (q => ({ x: q.x, y: 1.4, z: q.z }))(M.p[M.dbl ? M.returner : 1 - M.ball.held]) : M.ball; for (const [i, f] of figs.entries()) f.show(M.p[i], M, intro > 0 ? dt : g, M.ball.held === i ? null : M.ball.held >= 0 ? { x: M.p[M.ball.held].x, y: 1.4, z: M.p[M.ball.held].z } : far);
      if (flip() < 0) for (const f of figs) { f.root.position.x = -f.root.position.x; f.root.position.z = -f.root.position.z; f.root.rotation.y += Math.PI; f.root.rotation.x = -f.root.rotation.x; f.root.rotation.z = -f.root.rotation.z; f.root.updateMatrix(); f.root.matrixWorldNeedsUpdate = true; }
      drawBall(g); drawSpot(); drawDrop(); drawRing(); camera(dt); under(); if (!hold) record(); if (want && M.phase === 'dead' && M.phaseT > 1.15) startReplay();
    }
    if (replay || intro > 0) spot.visible = drop.visible = ring.visible = false; dust.tick(g * (replay ? 0.4 : 1));
    const my = me(), p = M.p[my]; { const c = M.serving && M.server === my ? M.serving.charge / 0.99 : p.stroke ? p.charge : 0; if (c !== lastC) { lastC = c; const k = $('pad'), on = c ? (M.serving && M.server === my ? M.serving.type : p.stroke) : ''; for (const b of k.children) b.style.setProperty('--c', b.dataset.s === on ? c : 0); } }
    if (M && !M.practice) { const bars = $('board').querySelectorAll('.stam'); bars.forEach((b, i) => { const st = stam(i); b.style.setProperty('--s', Math.round(st * 100) + '%'); b.className = 'stam' + (st < 0.62 ? ' low' : st < 0.8 ? ' mid' : ''); }); }
    if (callT > 0 && (callT -= dt) <= 0) $('call').classList.remove('on'); if (spT > 0 && (spT -= dt) <= 0) $('speed').classList.remove('on'); if (hawkT > 0 && (hawkT -= dt) <= 0) $('hawk').hidden = true;
  } else if (figs.length && !$('menu').hidden) { showcase(dt); const t = arena ? arena.t * 0.05 : 0; if (arena?.photo) photoShot(1, 0, 1, 0, dt); else { eye.set(Math.sin(t) * 9, 5.2 + Math.sin(t * 0.7) * 0.8, 16.5); at.set(Math.sin(t) * -2, 2.6, -8); shot(eye, at, innerWidth < innerHeight ? 62 : 40, dt, 2); } }
  if (!arena || !running && $('menu').hidden) return; const menu_ = !$('menu').hidden; arena.tick(dt, menu_ ? null : ball.position, cam); dust.m.uniforms.px.value = (arena.photo ? lens.h : innerHeight) * renderer.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360)); if (window.__quiet) return; if (arena.photo && !menu_) { figs.forEach(f => f.root.updateMatrixWorld(true)); arena.ground(figs); }
  renderer.shadowMap.autoUpdate = !menu_; if (menu_ && !renderer.shadowMap.once) { renderer.shadowMap.once = true; renderer.shadowMap.needsUpdate = true; } if (!menu_) renderer.shadowMap.once = false;
  renderer.clear(); renderer.render(scene, cam); if (menu_) { renderer.clearDepth(); renderer.render(scene, mcam); }
}
// The buttons go fainter while the near player stands behind them.
let hid = false; function under() { const q = figs[me()].root.position; pv.set(q.x, 0.9, q.z).project(cam); const x = (pv.x + 1) / 2 * innerWidth, y = (1 - pv.y) / 2 * innerHeight, on = [...document.querySelectorAll('.k')].some(b => { const r = b.getBoundingClientRect(); return r.width && x > r.left - 30 && x < r.right + 30 && y > r.top - 40 && y < r.bottom + 40; }); if (on !== hid) $('pad').classList.toggle('faint', hid = on); }
const wv = new V3(), wq = new THREE.Quaternion();
function drawBall(dt) {
  const b = M.ball, fl = flip(); ball.visible = true; const bs = M.seen(-1) || b; let x = bs.x * fl, y = bs.y, z = bs.z * fl; const k = !arena.photo && cfg.cv === 'close' ? 0.82 : z < 0 ? 1.08 : 0.96;
  if (b.held >= 0) {
    const f = figs[b.held]; f.handWorld(v3); x = v3.x; y = v3.y - 0.05; z = v3.z - M.p[b.held].side * fl * 0.08;
    if (!M.serving) { const [, a = 0, e = 1, t = 9e9] = D.clips[f.info.clips.servewait].info || []; if (f.sw > t && f.sw <= e) { const u = (f.sw - t) / (e - t); y = 0.04 + (y - 0.04) * (u < 0.5 ? 1 - (2 * u) ** 2 : 1 - (2 - 2 * u) ** 2); } }
  } else { wv.set(b.wx * fl, b.wy, b.wz * fl); const w = wv.length(); if (w > 1) ball.quaternion.premultiply(wq.setFromAxisAngle(wv.multiplyScalar(1 / w), Math.min(w * dt * 0.35, 1.2))); }
  y = Math.max(0.04 * k, y); ball.position.set(x, y, z); squash = Math.max(0, squash - dt); ball.scale.set(k * (1 + squash * 3), k * (1 - squash * 5), k * (1 + squash * 3)); if (trailCut) { hist.length = 0; trailCut = false; }
  trailStep(ball.position, b.held < 0 && M.phase !== 'serve' && M.phase !== 'feed');
  const shOn = b.held < 0 && M.phase !== 'dead';
  ballShadow.visible = shOn;
  if (shOn) {
    ballShadow.position.set(x, 0.015, z);
    const sc = (0.58 + Math.min(1.8, y * 0.28)) * (z < 0 ? 1.15 : 1.0);
    ballShadow.scale.setScalar(sc);
    ballShadow.material.opacity = Math.max(0.08, 0.62 * Math.exp(-y * 0.42));
  }
  if (bounceT > 0) {
    bounceT = Math.max(0, bounceT - dt);
    const u = 1 - bounceT / 0.14;
    bounceRing.scale.setScalar(0.75 + u * 0.9);
    bounceRing.material.opacity = (1 - u) * 0.24;
    if (bounceT <= 0) bounceRing.visible = false;
  }
  if (flashT > 0) {
    flashT = Math.max(0, flashT - dt);
    const u = flashT / 0.07;
    impactFlash.scale.setScalar(flashS * (1.05 - 0.2 * u));
    impactFlash.material.opacity = u * 0.35;
    if (flashT <= 0) impactFlash.visible = false;
  }
}
function trailStep(P, on = true) {
  if (!hist.length) for (let i = 1; i < TR; i++) hist.push([P.x, P.y, P.z]); hist.unshift([P.x, P.y, P.z]); if (hist.length > TR) hist.length = TR; trail.visible = on; if (!on) return;
  for (let i = 0; i < TR; i++) { const h = hist[i], n = hist[Math.min(i + 1, TR - 1)]; wv.set(h[0] - n[0], h[1] - n[1], h[2] - n[2]); v3.set(h[0], h[1], h[2]).sub(cam.position); wv.cross(v3); const l = wv.length() || 1, w = 0.034 * (1 - 0.5 * i / TR) / l; trailPos.set([h[0] - wv.x * w, h[1] - wv.y * w, h[2] - wv.z * w, h[0] + wv.x * w, h[1] + wv.y * w, h[2] + wv.z * w], i * 6); } trailGeo.attributes.position.needsUpdate = true;
}
// Browsers round the time of a frame, so steps close to an even 60 or 120 per second are taken as exactly that.
const even = d => { for (const r of [1 / 60, 1 / 120]) if (Math.abs(d - r) < 0.0012) return r; return d; };
let prev = 0; function loop(t) { requestAnimationFrame(loop); const dt = Math.min(0.05, even((t - prev) / 1000 || 0)); if (D && !window.__hold) { watchSpeed((t - prev) / 1000); kbRamp(dt); frame(dt); } prev = t; }

// ---- touch and keys
const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
function aim(x, y) { const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } stick.x = x; stick.y = y; $('stick').firstElementChild.style.transform = `translate(${x * 42}px,${y * 42}px)`; if (M) { const i = me(), fl = flip(), p = M.p[i]; if (p.human) { const sx = x * fl, sy = y * fl; p.aimX = p.moveX = sx; p.aimZ = p.moveZ = sy; if (net.active) net.send({ t: 'aim', x: sx, y: sy }); } } }
$('zone').addEventListener('pointerdown', e => { if (stick.id !== null) return; e.preventDefault(); stick.id = e.pointerId; try { $('zone').setPointerCapture(e.pointerId); } catch {} const z = $('zone').getBoundingClientRect(), s = $('stick'), r = s.offsetWidth / 2; stick.cx = Math.max(z.left + r + 6, Math.min(z.right - r, e.clientX)); stick.cy = Math.max(z.top + r, Math.min(z.bottom - r - 6, e.clientY)); Object.assign(s.style, { left: stick.cx - z.left - r + 'px', bottom: z.bottom - stick.cy - r + 'px' }); aim(0, 0); });
addEventListener('pointermove', e => { if (e.pointerId === stick.id) aim((e.clientX - stick.cx) / 48, (e.clientY - stick.cy) / 48); });
const lift = e => { if (e.pointerId === stick.id) { stick.id = null; Object.assign($('stick').style, { left: '', bottom: '' }); aim(0, 0); } };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
let lastDown = ''; const audioOn = () => snd.audioOn(D, bytes);
function down(s) { if (!M || !running) return; if (skip()) return; lastDown = s; const i = me(); if (!net.active || net.role === 'host') M.press(s, i); if (net.active) net.send({ t: 'press', s }); audioOn(); document.querySelectorAll('.k').forEach(b => b.classList.toggle('on', b.dataset.s === s)); }
function up() { const i = me(); if (!net.active || net.role === 'host') M?.release(i); if (net.active) net.send({ t: 'rel' }); document.querySelectorAll('.k').forEach(b => b.classList.remove('on')); }
// A thumb held on Topspin can slide to Flat, or back: the shot changes and the power stays. The whole path counts, so a quick swipe across Flat is not missed.
const slid = new Map();
function slide(e) {
  const f = slid.get(e.pointerId); if (!f) return; const x0 = f.x, y0 = f.y; f.x = e.clientX; f.y = e.clientY;
  const to = { topspin: 'power', power: 'topspin' }[f.s]; if (!to || f.s !== lastDown || !M || !running || replay || intro > 0) return;
  const r = document.querySelector(`.k[data-s=${to}]`).getBoundingClientRect(), R = r.width / 2 + 4;
  for (let i = 1; i <= 6; i++) if (Math.hypot(x0 + (f.x - x0) * i / 6 - r.left - r.width / 2, y0 + (f.y - y0) * i / 6 - r.top - r.height / 2) < R) { f.s = to; down(to); return; }
}
document.querySelectorAll('.k').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} slid.set(e.pointerId, { s: b.dataset.s, x: e.clientX, y: e.clientY }); down(b.dataset.s); }); b.addEventListener('pointermove', slide); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, e => { const s = slid.get(e.pointerId)?.s || b.dataset.s; slid.delete(e.pointerId); if (lastDown === s) up(); }); }); // letting go of an earlier button leaves the newer one held
for (const n of ['touchmove', 'gesturestart', 'contextmenu', 'dblclick']) $('hud').addEventListener(n, e => e.preventDefault(), { passive: false });
$('hud').addEventListener('pointerdown', e => { if ((replay || intro > 0) && e.target.id !== 'pause' && !e.target.closest('#rep button')) { skip(); e.stopPropagation(); } }, true);
$('full').addEventListener('click', () => { if (replay) startReplay(true); }); $('ang').addEventListener('click', () => { if (replay) nextAngle(); });
const KEY = { w: 'lob', a: 'slice', s: 'topspin', d: 'power', ' ': 'topspin' }, MOVE = { ArrowRight: 'r', ArrowLeft: 'l', ArrowUp: 'u', ArrowDown: 'd' }, held = new Set();
const move = e => MOVE[e.key];
// PC analog ramp: holding Left/Right/Up/Down ramps aim smoothly from center (~0.32) to full (~1.0) so PC players can hit controlled angles without always maxing out.
const kbAim = { x: 0, y: 0, t: 0 };
const kbRamp = dt => {
  if (!document.body.classList.contains('kb') || stick.id !== null) return;
  const dx = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0);
  const dy = (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0);
  if (!dx && !dy) { kbAim.t = 0; kbAim.x = 0; kbAim.y = 0; aim(0, 0); return; }
  kbAim.t = Math.min(1, kbAim.t + dt * 1.45);
  const mag = 0.32 + 0.68 * (kbAim.t ** 1.35);
  const l = Math.hypot(dx, dy) || 1;
  kbAim.x = (dx / l) * mag; kbAim.y = (dy / l) * mag;
  aim(kbAim.x, kbAim.y);
};
addEventListener('keydown', e => {
  if ($('hud').hidden || $('dlg').open || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Escape' || e.key.toLowerCase() === 'p') { e.preventDefault(); return pause(); }
  if (e.key.toLowerCase() === 'c' && !e.repeat && !flat()) { cfg.cv = cfg.cv === 'close' ? 'tv' : 'close'; keepCfg(); view.snap = true; return; }
  const m = move(e), k = KEY[e.key.toLowerCase()]; if (m || k) { e.preventDefault(); document.body.classList.add('kb'); } if (e.repeat) return; if (m) { if (!held.size) kbAim.t = 0.15; held.add(m); keys(); } if (k) { down(k); if (M?.p?.[me()] && M.p[me()].charge < 0.22) M.p[me()].charge = 0.22; }
});
addEventListener('keyup', e => { const m = move(e); if (m) { held.delete(m); if (!held.size) kbAim.t = 0; if (!$('hud').hidden) keys(); } const k = KEY[e.key.toLowerCase()]; if (k && k === lastDown) up(); });
addEventListener('blur', () => { held.clear(); kbAim.t = 0; keys(); up(); });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.remove('kb'); });
if (matchMedia('(hover:hover) and (pointer:fine)').matches) document.body.classList.add('kb');
const keys = () => {
  if (stick.id !== null) return;
  const dx = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0);
  const dy = (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0);
  if (!dx && !dy) { aim(0, 0); return; }
  const mag = 0.32 + 0.68 * (Math.max(0.15, kbAim.t) ** 1.35);
  const l = Math.hypot(dx, dy) || 1;
  aim((dx / l) * mag, (dy / l) * mag);
};

// ---- menus
function dialog(title, body, a, onA, b, onB) { $('dt').textContent = title; $('db').replaceChildren(...body); $('d1').textContent = a; $('d2').textContent = b || ''; $('d2').hidden = !b; $('d1').onclick = () => { $('dlg').close(); onA(); }; $('d2').onclick = () => { $('dlg').close(); onB(); }; $('dlg').oncancel = e => e.preventDefault(); $('dlg').showModal(); }
const para = t => { const p = document.createElement('p'); p.textContent = t; return p; };
// Court view and, for the 3D stadiums, the camera. Both can change in the middle of a match.
function pickRow(list, key, then) { const d = el('div', 'seg'); for (const [v, t] of list) { const b = el('button', '', t); b.setAttribute('aria-pressed', cfg[key] === v); b.onclick = () => { if (cfg[key] === v) return; cfg[key] = v; keepCfg(); for (const c of d.children) c.setAttribute('aria-pressed', c === b); then(); running = true; frame(0.0001); running = false; }; d.append(b); } return d; }
function camPick() { const c = pickRow(CAMS, 'cv', () => { view.snap = true; }); c.hidden = flat(); const v = pickRow(VIEWS, 'vw', () => { setCourt(court); c.hidden = flat(); board(); }); v.hidden = !!court.photoOnly; return [v, c]; }
// The whole of the last point, from the serve. When it ends the pause menu comes back, so the match goes on only when asked to.
function lastPoint() { if (!lp || M.over) return []; const b = el('button', 'btn quiet lastpt', 'Watch the last point'); b.onclick = () => { $('dlg').close(); if (replay) { replay.paused = false; endReplay(); } running = true; if (!startReplay(true, true)) pause(); }; return [b]; }
function pause() { if (!M || !running) return; if (!net.active) running = false; up(); snd.murmur(0.03); const help = el('details', 'help'); help.append(el('summary', '', 'Controls'), ...(document.body.classList.contains('kb') ? [para(`Arrow keys move you and aim. W is a lob, A slice, S topspin, D flat. P pauses${flat() ? '' : ' and C changes the camera'}.`)] : [para('Stick: moves you, and aims once you press a button.')]), para('Topspin: safe, hold for more spin. Risky close to the lines, most of all when late. Flat: fast, hold for more speed. Best on a short ball, risky when late.'), para('Slice: low. A longer hold is quicker. Stick down for a drop shot (a lob if they are at the net). Tap twice for a lob.')); dialog(net.active ? `Online Room ${net.code}` : 'Paused', [...(M.practice ? [] : [statTable()]), ...lastPoint(), ...camPick(), help], 'Resume', () => { running = true; view.snap = true; audioOn(); }, M.practice ? 'Leave practice' : 'Leave match', menu); }
$('pause').addEventListener('click', pause); document.addEventListener('visibilitychange', () => { if (document.hidden && !net.active) pause(); });
// The match so far. Used by the pause menu and at the end; it is refilled after every point while it is on screen.
function statRows() {
  const s = M.stats, pc = (a, b) => b ? `${Math.round(a / b * 100)}%` : '-', kmh = v => v ? `${Math.round(v * 3.6)} km/h` : '-', sets = M.score.done.map(g => g).concat(M.over ? [] : [M.score.tb && M.tbMode === 'tiebreak' ? M.score.pts : M.score.games]);
  return [['', teamName(0), teamName(1)], [M.tbMode === 'tiebreak' ? 'Tiebreak' : M.sets > 1 ? 'Sets' : 'Games', ...[0, 1].map(i => sets.map(g => g[i]).join('  '))], ['Points won', ...s.won], ['Winners', ...s.winners], ['Aces', ...s.aces], ['Double faults', ...s.df], ['Errors (unforced)', ...[0, 1].map(i => `${s.errors[i]} (${s.unforced[i]})`)], ['First serves in', ...[0, 1].map(i => pc(s.in[i], s.serves[i]))], ['Fastest serve', ...s.serve.map(kmh)], ['Fastest shot', ...s.top.map(kmh)]];
}
function fillStats(t) { t.replaceChildren(); for (const [n, a, b] of statRows()) { const r = t.insertRow(), h = document.createElement('th'); h.textContent = n; r.append(h); for (const v of [a, b]) r.insertCell().textContent = v; } return t; }
let statBox = null; const statTable = () => (statBox = fillStats(el('table', 'stats')));
function result() {
  if (!M) return; running = false; const w = M.score.sets[0] > M.score.sets[1] ? 0 : 1;
  dialog(w === team(me()) ? 'You win' : `${teamName(w)} ${M.dbl ? 'win' : 'wins'}`, [statTable()], net.active ? 'Menu' : 'Play again', () => net.active ? menu() : newMatch(), net.active ? '' : 'Menu', menu);
}
// Online: the other player left, or nothing has been heard from them for a long time.
function linkLost() { if (!M || M.over) return; const n = last(M.p[M.them].info.name), with_ = team(M.them) === team(M.you); running = false; up(); dialog(with_ ? 'Partner left' : 'Opponent left', [para(`The player using ${n} is no longer connected. The match has ended.`), statTable()], 'Menu', menu, '', null); net.close(); }
net.onClose = () => { if (M) return linkLost(); if (!lobby) return; lobby = null; net.close(); dialog('Room closed', [para('The other player left the room.')], 'OK', () => {}, '', null); };
net.onQuiet = q => { if (!M || M.over) return; $('call').textContent = q ? `Waiting for ${M.dbl && team(M.them) === team(M.you) ? 'partner' : 'opponent'}\u2026` : ''; $('call').classList.toggle('on', q); callT = q ? 60 : 0; };
// The menu is a small stage: each .fig box in the page says where a live player stands and how tall.
let page = 'home', who = 0, part = 'tee', spin = 0, spinV = 0.5, drag = null;
const shade = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, 'rgba(4,12,28,.62)'); d.addColorStop(1, 'rgba(4,12,28,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  return [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.26), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.visible = false; m.layers.set(1); scene.add(m); return m; }); })();
const veil = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshBasicMaterial({ color: 0x06101f, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false })); veil.position.z = -8; veil.renderOrder = -5; veil.layers.set(1); veil.visible = false; scene.add(veil);
function stageFor(on) {
  document.body.classList.toggle('inmenu', on); veil.visible = false; for (const m of shade) m.visible = false; view.snap = true; ball.visible = trail.visible = drop.visible = spot.visible = ring.visible = ballShadow.visible = bounceRing.visible = impactFlash.visible = false; if (on) snd.murmur(0.035);
}
function showcase(dt) {
  const px = innerHeight / (2 * 20 * Math.tan(Math.PI * 8 / 180)); if (!drag && page === 'outfit') spin += dt * spinV;
  figs.forEach((f, i) => {
    const box = document.querySelector(`#menu .pg[data-p=${page}] .fig[data-f="${i}"]`), r = box?.getBoundingClientRect(), on = !!r && r.width > 0 && !box.hidden; f.root.visible = shade[i].visible = on; if (!on) return;
    const k = Math.min(r.height / 2.12, r.width / 1.25) / px, s = f.info.height / 100 / 17.7 * k, x = (r.left + r.width / 2 - innerWidth / 2) / px, y = (innerHeight / 2 - r.bottom) / px + 0.07 * k;
    f.root.scale.set(f.info.hand === 'L' ? -s : s, s, s); f.root.position.set(x, y, 0); f.root.rotation.x = f.root.rotation.z = 0; f.root.rotation.y = page === 'outfit' ? spin : box.closest('.flip') ? -0.42 : 0.42; shade[i].position.set(x, y + 0.02 * k, -0.6); shade[i].scale.setScalar(k);
    f.idle = (f.idle || 0) + dt * 30; const c = f.info.clips; if (f.show1 !== undefined) { f.show1 += dt * 30; if (f.show1 < D.clips[c.fhA].n - 1) return f.pose(c.fhA, f.show1, dt, 0.2); f.show1 = undefined; }
    f.pose(c.wait, f.idle % (D.clips[c.wait].n - 1), dt, 0.3);
  });
}
function go(p) { page = p; const m = $('menu'); m.dataset.s = p; for (const s of m.querySelectorAll('.pg')) s.hidden = s.dataset.p !== p; for (const b of $('tabs').children) b.setAttribute('aria-current', b.dataset.go === p ? 'page' : 'false'); if (p === 'outfit') { spin = 0.35; figs.forEach(f => { f.show1 = undefined; }); } setup(); }
function menu() { if (net.active || net.peer) net.close(); if (before) { Object.assign(cfg, before); before = null; keepCfg(); } online = null; M = null; running = false; walk(0); replay = null; intro = 0; $('rep').hidden = $('card').hidden = $('hawk').hidden = true; $('hud').hidden = true; $('menu').hidden = false; $('load').hidden = true; setCourt(D.courts.find(c => c.id === cfg.ct)); figures(true); stageFor(true); go('home'); }
const keepCfg = () => store.set('pt2-cfg', cfg), info = i => D.players.find(p => p.id === cfg[SLOT[i]]);
let before = null; const own = () => { const o = {}; for (const k of ['md', 'me', 'op', 'pa', 'o2', 'ln', 'sp', 'as', 'lv']) o[k] = cfg[k]; return o; }; // your own menu choices, put back after an online match
let pair = 0; const shown = () => !dbl() ? [0, 1] : pair ? [1, 3] : [0, 2]; // the two players on the Players page
const el = (tag, cls, text) => { const e = document.createElement(tag); if (tag === 'button') e.type = 'button'; if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
function setPlayer(i, id) { cfg[SLOT[i]] = id; keepCfg(); figures(); figs[i].show1 = 0; setup(); }
const step = (i, d) => { const ids = D.players.map(p => p.id); setPlayer(i, ids[(ids.indexOf(info(i).id) + d + ids.length) % ids.length]); };
function chips(id, list, key) { $(id).replaceChildren(...list.map(([v, t]) => { const b = el('button', '', t); b.dataset.v = v; b.setAttribute('aria-pressed', cfg[key] === v); b.onclick = () => { cfg[key] = v; keepCfg(); if (key === 'gq') { quality(v === 'low' ? 0 : 2); seen = slow = 0; } if (key === 'vw') { setCourt(court); figures(true); stageFor(true); } if (key === 'td' && arena) { arena.setTime(v); renderer.shadowMap.once = false; } setup(); }; return b; })); }
const KITS = [['Classic white', '#f4f4f2', '#f4f4f2'], ['Night', '#1d1e22', '#1d1e22'], ['Navy and white', '#1b2c57', '#f4f4f2'], ['Red and black', '#d8283c', '#1d1e22'], ['Sky and navy', '#7cc4f0', '#1b2c57'], ['Yellow and blue', '#f4dc3a', '#1f6fd6'], ['Pink and white', '#f27aa8', '#f4f4f2'], ['Teal and orange', '#0c8a8a', '#f58a24']];
function wear(o) { const kit = (cfg.kit ||= {})[kitKey(who)] = { ...kitOf(who) }; for (const k in o) if (o[k]) kit[k] = o[k]; else delete kit[k]; keepCfg(); figs.forEach(f => f.paint()); setup(); }
function outfit() {
  const white = cfg.ct === '02'; $('ofig').parentElement.classList.toggle('white', white); $('rule').hidden = !white;
  if (who >= cast().length) who = 0; const p = info(who), kit = kitOf(who); $('ofig').dataset.f = who; $('oname').textContent = p.name;
  $('whom').replaceChildren(...(dbl() ? [0, 2, 1, 3] : [0, 1]).map(i => { const b = el('button', '', last(info(i).name)); b.setAttribute('aria-pressed', who === i); b.onclick = () => { who = i; setup(); }; return b; }));
  $('part').replaceChildren(...[['tee', 'Tee'], ['shorts', 'Shorts']].map(([k, t]) => { const b = el('button', '', t), d = el('i', kit[k] ? '' : 'none'); if (kit[k]) d.style.background = kit[k]; b.append(d); b.dataset.part = k; b.setAttribute('aria-pressed', part === k); b.onclick = () => { part = k; setup(); }; return b; }));
  $('dyes').replaceChildren(...DYES.map(([n, c]) => { const b = el('button', 'sw'); b.style.setProperty('--c', c); b.setAttribute('aria-label', n); b.title = n; b.setAttribute('aria-pressed', kit[part] === c); b.onclick = () => wear({ [part]: c }); return b; }));
  $('kits').replaceChildren(...KITS.map(([n, a, b]) => { const e = el('button', 'kit'); e.style.setProperty('--c', a); e.style.setProperty('--d', b); e.setAttribute('aria-label', n); e.title = n; e.setAttribute('aria-pressed', kit.tee === a && kit.shorts === b); e.onclick = () => wear({ tee: a, shorts: b }); return e; }));
  $('orig').disabled = !kit.tee && !kit.shorts;
}
const VIEWS = [['photo', 'Photo court'], ['3d', '3D stadium']], CAMS = [['tv', 'Broadcast'], ['close', 'Behind player']], LN = [['tb', 'Tiebreak'], ['quick', 'First to 2'], ['short', 'First to 4'], ['set', 'One set'], ['long', 'Best of 3']];
function setup() {
  const ids = D.players.map(p => p.id), pick = (k, l, d) => { if (!l.includes(cfg[k])) cfg[k] = d; };
  if (cfg.ln === 'practice') cfg.ln = 'quick';
  pick('me', ids, ids[0]); pick('op', ids, ids.find(i => i !== cfg.me)); pick('md', ['singles', 'doubles'], 'singles');
  for (const k of ['pa', 'o2']) pick(k, ids, ids.find(i => i !== cfg.me && i !== cfg.op && (k === 'pa' || i !== cfg.pa))); // different players to begin with; any may be chosen twice
  pick('ct', D.courts.map(c => c.id), '03'); pick('lv', Object.keys(LEVELS), 'pro'); pick('ln', LN.map(l => l[0]), 'set'); pick('sp', ['slow', 'easy', 'real'], 'real'); pick('as', ['auto', 'self'], 'auto');
  const court = D.courts.find(c => c.id === cfg.ct); pick('vw', ['photo', '3d'], 'photo'); pick('td', Object.keys(TIMES), 'day'); pick('cv', CAMS.map(c => c[0]), 'tv'); pick('gq', ['auto', 'high', 'low'], 'auto'); pick('rp', ['all', 'on', 'off'], 'on');
  shown().forEach((i, k) => { // left and right half of the Players page
    const h = document.querySelectorAll('[data-p=players] .pl')[k]; h.querySelector('h2').textContent = info(i).name; h.querySelector('small').textContent = dbl() ? ['You', 'Opponent 1', 'Partner', 'Opponent 2'][i] : k ? 'Opponent' : 'You'; h.querySelector('.fig').dataset.f = i; for (const b of h.querySelectorAll('.arr')) b.dataset.w = i;
  });
  $('pairs').hidden = !dbl(); for (const b of $('pairs').children) b.setAttribute('aria-pressed', +b.dataset.v === pair); document.querySelector('[data-p=players]').classList.toggle('four', dbl());
  for (const b of $('mode').children) b.setAttribute('aria-pressed', b.dataset.v === cfg.md);
  { const n = i => last(info(i).name), us = dbl() ? `${n(0)} / ${n(2)}` : n(0), them = dbl() ? `${n(1)} / ${n(3)}` : n(1); $('lineup').replaceChildren(el('b', '', us), el('i', '', 'v'), el('b', '', them)); $('lineup').setAttribute('aria-label', `${us} against ${them}. Change players`); $('create-room').textContent = dbl() ? 'CREATE DOUBLES ROOM' : 'CREATE SINGLES ROOM'; }
  $('sum').textContent = `${LN.find(l => l[0] === cfg.ln)[1]}, ${LEVELS[cfg.lv].name}, ${court.name}`;
  shown().forEach((i, n) => $('st' + n).replaceChildren(...[['Serve', 'svP'], ['Forehand', 'fhP'], ['Backhand', 'bhP'], ['Speed', 'speed'], ['Net', 'net']].map(([t, k]) => { const v = info(i).skill[k] | 0, d = el('div', 'bar', t), b = el('i'); b.style.setProperty('--v', Math.min(100, v / 62 * 100) + '%'); d.append(b); return d; })));
  $('ct').replaceChildren(...D.courts.map(c => { const b = el('button', 'court'), im = el('img'); im.src = flat() || c.id > '04' ? urls['t' + c.id] ||= url(c.thumb, 'image/jpeg') : `court-${c.id}.jpg`; im.alt = ''; b.append(im, el('b', '', c.name), el('span', '', c.surface[0].toUpperCase() + c.surface.slice(1))); b.dataset.v = c.id; b.setAttribute('aria-pressed', cfg.ct === c.id); b.onclick = () => { cfg.ct = c.id; keepCfg(); setCourt(c); figures(true); stageFor(true); setup(); }; return b; }));
  if ($('qcourts')) {
    const order = ['02', '01', '03', '04', '06', '10', '11', '12', '13'];
    const allCourts = [...order.map(id => D.courts.find(c => c.id === id)).filter(Boolean), ...D.courts.filter(c => !order.includes(c.id))];
    $('qcourts').replaceChildren(...allCourts.map(c => {
      const b = el('button', 'qc'), im = el('img');
      im.src = flat() || c.id > '04' ? urls['t' + c.id] ||= url(c.thumb, 'image/jpeg') : `court-${c.id}.jpg`;
      im.alt = '';
      b.append(im, el('span', '', `${c.name} (${c.surface})`));
      b.setAttribute('aria-pressed', cfg.ct === c.id);
      b.onclick = () => { cfg.ct = c.id; keepCfg(); setCourt(c); figures(true); stageFor(true); setup(); };
      return b;
    }));
    const q = $('qcourts'), on = q.querySelector('[aria-pressed=true]'); if (on) q.scrollLeft = on.offsetLeft - q.offsetLeft - (q.clientWidth - on.offsetWidth) / 2; // the row can be wider than the screen
  }
  chips('lv', Object.entries(LEVELS).map(([k, l]) => [k, l.name]), 'lv'); chips('ln', LN, 'ln'); chips('sp', [['slow', 'Slow'], ['easy', 'Relaxed'], ['real', 'Real time']], 'sp'); chips('as', [['auto', 'Runs to the ball'], ['self', 'I move']], 'as');
  chips('vw', VIEWS, 'vw'); $('vw').parentElement.hidden = !!court.photoOnly; $('tdrow').hidden = $('cvrow').hidden = cfg.vw !== '3d'; chips('cv', CAMS, 'cv'); chips('gq', [['auto', 'Auto'], ['high', 'High'], ['low', 'Light']], 'gq'); chips('rp', [['all', 'Every point'], ['on', 'Highlights'], ['off', 'Off']], 'rp'); chips('td', Object.entries(TIMES).map(([k, t]) => [k, t.name]), 'td');
  outfit(); const v = store.get('pt2-save', null); $('resume').hidden = !v; if (v?.score) $('resume').textContent = `Continue ${v.score.games[0]}-${v.score.games[1]}`;
}
const start1 = pr => { audioOn(); cfg.pr = pr; keepCfg(); newMatch(); };
$('play').addEventListener('click', () => start1(false)); $('prac').addEventListener('click', () => start1(true)); $('go').addEventListener('click', () => start1(false));
for (const b of $('mode').children) b.addEventListener('click', () => { if (cfg.md === b.dataset.v) return; cfg.md = b.dataset.v; keepCfg(); figures(); setup(); });
for (const b of $('pairs').children) b.addEventListener('click', () => { pair = +b.dataset.v; setup(); });
$('home').addEventListener('click', () => go('home')); for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => go(b.dataset.go));
for (const b of document.querySelectorAll('[data-step]')) b.addEventListener('click', () => step(+b.dataset.w, +b.dataset.step));
$('orig').addEventListener('click', () => wear({ tee: '', shorts: '' }));
for (const f of document.querySelectorAll('.fig')) {
  f.addEventListener('pointerdown', e => { drag = { x: e.clientX, x0: e.clientX, f }; try { f.setPointerCapture(e.pointerId); } catch {} });
  f.addEventListener('pointermove', e => { if (drag?.f !== f) return; if (page === 'outfit') { spin += (e.clientX - drag.x) * 0.012; spinV = Math.sign(e.clientX - drag.x || spinV) * 0.5; } drag.x = e.clientX; });
  const end = e => { if (drag?.f !== f) return; const d = e.clientX - drag.x0, i = +f.dataset.f; drag = null; if (page === 'home' && Math.abs(d) < 10) go('players'); else if (page !== 'outfit' && Math.abs(d) > 36) step(i, d < 0 ? 1 : -1); };
  f.addEventListener('pointerup', end); f.addEventListener('pointercancel', () => { drag = null; });
}
$('resume').addEventListener('click', () => { const s = store.get('pt2-save', null); if (!s) return; audioOn(); cfg = { ...s.cfg, kit: cfg.kit, pr: false }; setup(); newMatch(s.score, undefined, null, s.stats); });
$('reload').addEventListener('click', () => { $('menu').hidden = true; $('load').hidden = false; $('stage').style.visibility = 'hidden'; document.body.classList.remove('inmenu'); });
async function open(b, fresh) { await more(); parse(b); if (fresh) { for (const k in tex) delete tex[k]; for (const k in mains) delete mains[k]; for (const k in urls) delete urls[k]; for (const k in stills) delete stills[k]; forget(); arena?.dispose(); arena = null; const ok = await keep(b); if (!ok) $('loadtext').textContent = 'This browser won\u2019t keep the file, so you\u2019ll be asked for it again next time.'; } $('stage').style.visibility = ''; setup(); quality(cfg.gq === 'low' ? 0 : 2); menu(); }
$('file').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; $('loaderr').textContent = ''; $('filebtn').textContent = 'Loading\u2026'; try { await open(await f.arrayBuffer(), true); } catch (x) { $('loaderr').textContent = x.message || 'The file couldn\u2019t be read. Try again.'; } $('filebtn').textContent = 'Choose data file'; e.target.value = ''; });
layout(); requestAnimationFrame(loop);
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ live: M && !M.over ? { cfg, score: M.score, stats: M.stats } : null }));
let lobby = null;
// Two people in a room can play singles, or doubles as partners against two computer players, or doubles against each other with a computer partner each.
const MODES = [['singles', 'Singles'], ['with', 'Doubles, same team'], ['against', 'Doubles, opponents']];
function openLobby() {
  const my = net.idx, seat = id => ({ id, kit: {}, ready: false, cpu: '' }); // cpu = the computer player this person picks: a partner, or one of the two opponents
  lobby = { ct: cfg.ct, lv: cfg.lv, md: dbl() ? 'with' : 'singles', p: [seat(cfg.me), seat(cfg.op)] };
  lobby.p[my] = { id: cfg.me, kit: { ...(cfg.kit?.[cfg.me] || {}) }, ready: false, cpu: my ? cfg.o2 : cfg.pa };
  const byId = (id, d) => D.players.find(p => p.id === id) || D.players[d];
  // The host has the last word on what everyone sees, so the two screens never disagree for long.
  const sendPick = (extra = {}) => { const m = lobby.p[my]; net.send({ t: 'pick', id: m.id, kit: m.kit, ready: m.ready, cpu: m.cpu, ...(net.role === 'host' ? { ct: lobby.ct, lv: lobby.lv, md: lobby.md } : {}), ...extra }); };
  // To begin with, the computer players are ones nobody has chosen. After that anyone may be picked twice.
  const settle = () => { const m = lobby.p[my], o = lobby.p[1 - my], used = [m.id, o.id, ...(my ? [o.cpu] : [])]; if (!m.cpu) m.cpu = D.players.map(p => p.id).find(id => !used.includes(id)); };
  const change = (extra, all) => { lobby.p[my].ready = false; if (all) lobby.p[1 - my].ready = false; // a change that both people see asks both to say Ready again
    settle(); sendPick(extra); renderLobby(); };

  const renderLobby = () => {
    if (!lobby) return;
    const mine = lobby.p[my], opp = lobby.p[1 - my], host = net.role === 'host', four = lobby.md !== 'singles', wrap = el('div', 'lobby');
    const cpu0 = mine.cpu; settle(); if (cpu0 !== mine.cpu) sendPick();
    const row = (label, ...x) => { const r = el('div', 'lrow'); r.append(el('span', 'llab', label), ...x); return r; };
    const wheel = (name, turn) => { const c = el('div', 'lctrl'), a = el('button', 'btn', '\u2039'), b = el('button', 'btn', '\u203a'); a.setAttribute('aria-label', 'Previous'); b.setAttribute('aria-label', 'Next'); a.onclick = () => turn(-1); b.onclick = () => turn(1); c.append(a, el('b', '', name), b); return c; };
    const next = (ids, id, d) => ids[(ids.indexOf(id) + d + ids.length) % ids.length], ids = D.players.map(p => p.id);

    // Match type: either person may change it.
    const seg = el('div', 'lmode'); for (const [v, t] of MODES) { const b = el('button', '', t); b.dataset.v = v; b.setAttribute('aria-pressed', lobby.md === v); b.onclick = () => { if (lobby.md === v) return; lobby.md = v; change({ md: v }, true); }; seg.append(b); }

    const who = row('Your player', wheel(byId(mine.id, 0).name, d => { mine.id = next(ids, mine.id, d); mine.kit = { ...(cfg.kit?.[mine.id] || {}) }; cfg.me = mine.id; keepCfg(); change(); }));
    const cpuRow = four && row(lobby.md === 'with' ? `Opponent ${my + 1} (computer)` : 'Your partner (computer)', wheel(byId(mine.cpu, 2).name, d => { mine.cpu = next(ids, mine.cpu, d); change(); }));

    const grid = el('div', 'lkits'), orig = el('button', 'kit orig-kit', 'Orig'); orig.setAttribute('aria-pressed', !mine.kit.tee && !mine.kit.shorts);
    orig.onclick = () => { mine.kit = {}; if (cfg.kit) delete cfg.kit[mine.id]; keepCfg(); change(); }; grid.append(orig);
    for (const [n, a, b] of KITS) { const k = el('button', 'kit'); k.style.setProperty('--c', a); k.style.setProperty('--d', b); k.title = n; k.setAttribute('aria-label', n); k.setAttribute('aria-pressed', mine.kit.tee === a && mine.kit.shorts === b); k.onclick = () => { mine.kit = { tee: a, shorts: b }; (cfg.kit ||= {})[mine.id] = { tee: a, shorts: b }; keepCfg(); change(); }; grid.append(k); }

    // Court and computer level: the host chooses, the guest sees the choice.
    const ctName = (D.courts.find(c => c.id === lobby.ct) || D.courts[0]).name, lvName = LEVELS[lobby.lv]?.name || '';
    const court_ = row('Court', host ? wheel(ctName, d => { lobby.ct = cfg.ct = next(D.courts.map(c => c.id), lobby.ct, d); keepCfg(); change({}, true); }) : el('b', 'lval', ctName));
    const level = four && row('Computer level', host ? wheel(lvName, d => { lobby.lv = cfg.lv = next(Object.keys(LEVELS), lobby.lv, d); keepCfg(); change({}, true); }) : el('b', 'lval', lvName));

    const two = (a, b) => { if (!b) return a; const d = el('div', 'lpair'); d.append(a, b); return d; };
    const status = el('div', 'lopp'), st = el('span', '', opp.ready ? 'Ready \u2713' : 'Choosing\u2026'); status.append(`${lobby.md === 'with' ? 'Partner' : 'Opponent'}: `, el('b', '', byId(opp.id, 1).name), ...(four ? [lobby.md === 'with' ? `, Opponent ${2 - my}: ${byId(opp.cpu, 3).name}` : ` with ${byId(opp.cpu, 3).name}`] : []), ' \u2014 ', st);
    wrap.append(seg, two(who, cpuRow), row(lobby.ct === '02' ? 'Outfit (All white at Wimbledon)' : 'Your outfit', grid), two(court_, level), status);

    dialog(`Room ${net.code}`, [wrap], mine.ready ? (opp.ready ? 'Starting\u2026' : 'Waiting for the other player\u2026') : 'Ready', () => {
      mine.ready = !mine.ready;
      sendPick();
      if (host && lobby.p[0].ready && lobby.p[1].ready) launchOnline();
      else renderLobby();
    }, 'Leave', () => { lobby = null; net.close(); });
  };

  lobby.render = renderLobby;
  settle(); sendPick();
  renderLobby();
}

function launchOnline() {
  if (!lobby || net.role !== 'host') return;
  const [h, g] = lobby.p, md = lobby.md, cpu = [h.cpu || cfg.pa, g.cpu || cfg.o2];
  before = own(); before.me = h.id;
  // Players 0 and 2 are the host's team. As partners the guest is number 2; as opponents number 1.
  const pick = md === 'with' ? { me: h.id, op: cpu[0], pa: g.id, o2: cpu[1] } : { me: h.id, op: g.id, pa: cpu[0], o2: cpu[1] }, humans = md === 'with' ? [0, 2] : [0, 1];
  Object.assign(cfg, pick, { md: md === 'singles' ? md : 'doubles', ct: lobby.ct, lv: lobby.lv, pr: false });
  const seed = (Math.random() * 1e9) | 0, guest = humans[1], kits = unlike(cast(), cast().map((id, i) => i === 0 ? h.kit : i === guest ? g.kit : {}));
  const c = {}; for (const k of ['me', 'op', 'pa', 'o2', 'md', 'ct', 'ln', 'sp', 'as', 'lv']) c[k] = cfg[k];
  net.send({ t: 'start', seed, cfg: c, kits, humans });
  beginOnline(seed, kits, humans, 0);
}
function beginOnline(seed, kits, humans, n) { lobby = null; online = { humans, you: humans[n] }; $('dlg').close(); setup(); newMatch(null, seed, kits); }

net.onData = d => {
  if (d.t === 'pick' && lobby) {
    const o = 1 - net.idx;
    lobby.p[o] = { id: d.id, kit: d.kit || {}, ready: !!d.ready, cpu: d.cpu || '' };
    if (net.role === 'guest') { for (const k of ['ct', 'lv', 'md']) if (d[k]) { if (lobby[k] !== d[k]) lobby.p[1].ready = false; lobby[k] = d[k]; } }
    else if (d.md && d.md !== lobby.md) { lobby.md = d.md; lobby.p[0].ready = false; net.send({ t: 'pick', ...lobby.p[0], ct: lobby.ct, lv: lobby.lv, md: lobby.md }); }
    if (net.role === 'host' && lobby.p[0].ready && lobby.p[1].ready) launchOnline();
    else lobby.render?.();
  } else if (d.t === 'start') {
    before = own();
    cfg = { ...cfg, ...d.cfg, pr: false };
    beginOnline(d.seed, d.kits || null, d.humans || [0, 1], 1);
  } else if (M && d.t === 'aim') {
    const p = M.p[M.them]; p.aimX = p.moveX = d.x; p.aimZ = p.moveZ = d.y;
  } else if (M && d.t === 'press' && net.role === 'host') {
    M.press(d.s, M.them);
  } else if (M && d.t === 'rel' && net.role === 'host') {
    M.release(M.them);
  } else if (M && d.t === 'sync' && net.role === 'guest') {
    M.t = d.mt; M.phase = d.ph; M.phaseT = d.pt; M.sx = d.sx; M.fault = d.flt;
    M.hits = d.hi; M.last = d.la; M.taker = d.tk; M.bounces = d.bn; M.isServe = d.is; M.over = d.ov; M.score = d.sc; if (d.ss) M.stats = d.ss;
    const [bx, by, bz, bvx, bvy, bvz, bwx, bwy, bwz, bheld] = d.b;
    if (bheld >= 0 || Math.hypot(bx - M.ball.x, by - M.ball.y, bz - M.ball.z) > 1.8) {
      M.ball.x = bx; M.ball.y = by; M.ball.z = bz; M._tb = null;
    } else { M._tb = [bx, by, bz]; }
    M.ball.vx = bvx; M.ball.vy = bvy; M.ball.vz = bvz; M.ball.wx = bwx; M.ball.wy = bwy; M.ball.wz = bwz; M.ball.held = bheld;
    M.serving = d.sv ? { type: d.sv.type, t: d.sv.t, charge: d.sv.ch, held: d.sv.h, c: M.p[M.server].clips.serve } : null;
    M._tp ||= M.p.map(q => ({ x: q.x, z: q.z }));
    d.p.forEach((v, i) => {
      const q = M.p[i];
      if (Math.hypot(v.x - q.x, v.z - q.z) > 1.8) { q.x = v.x; q.z = v.z; }
      M._tp[i].x = v.x; M._tp[i].z = v.z;
      q.vx = v.vx; q.vz = v.vz;
      q.act = v.act; q.actT = v.actT; q.charge = v.ch; q.stroke = v.st; q.held = v.hd;
      q.slide = v.sl; q.split = v.sp; q.cheer = v.cr; if (v.stm !== undefined) q.stam = v.stm;
      q.swing = v.sw ? { clip: q.clips[v.sw.k] || q.clips.fh, t0: v.sw.t0, hitT: v.sw.hitT, until: v.sw.until, done: v.sw.done, w: v.sw.w, half: v.sw.half, serve: v.sw.serve } : null;
    });
    if (d.ev && d.ev.length) {
      M.events.push(...d.ev);
      if (d.ev.some(e => e.type === 'hit')) M.path = M.predict();
      events();
    }
    board();
  }
};

$('create-room').addEventListener('click', () => {
  audioOn();
  const codeBox = el('div', 'room-code', '…');
  const wait = para('Creating room…');
  net.onStatus = (msg, code) => { wait.textContent = msg; if (code) codeBox.textContent = code; };
  dialog('Host Room', [codeBox, wait], 'Cancel', () => net.close());
  net.host(() => openLobby());
});

function joinByCode(raw) {
  const code = (raw || '').trim().toUpperCase();
  if (!code) { $('room-inp').focus(); return; }
  audioOn();
  const wait = para(`Connecting to room ${code}…`);
  net.onStatus = msg => { wait.textContent = msg; };
  dialog('Joining Room', [wait], 'Cancel', () => net.close());
  net.join(code, () => openLobby());
}
$('join-room').addEventListener('click', () => joinByCode($('room-inp').value));
$('room-inp').addEventListener('keydown', e => { if (e.key === 'Enter') joinByCode($('room-inp').value); });

async function start(s) {
  const b = await saved();
  if (b) try {
    await open(b);
    if (s?.live) { cfg = s.live.cfg; setup(); newMatch(s.live.score, undefined, null, s.live.stats); pause(); }
    return;
  } catch (x) {
    if (x.old) $('loadtext').textContent = 'The player movements have been corrected, so the game needs the new tennis-data.bin.';
  }
  try {
    $('loadtext').textContent = 'Loading tennis data\u2026';
    $('filebtn').hidden = true;
    const res = await fetch('./tennis-data-6-courts.bin');
    if (res.ok) { await open(await res.arrayBuffer(), true); return; }
  } catch {}
  $('filebtn').hidden = false;
  $('loadtext').textContent = 'Load your tennis data file to start. You only need to do this once on each device.';
}
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
// Test hooks: step the match without the clock.
window.__pt = { frame, cfg: () => cfg, get M() { return M; }, demo(l) { demo = l; newMatch(); }, open, figs: () => figs, cam, ball, drop, newMatch, setCourt, view, renderer, scene, get arena() { return arena; }, get replay() { return replay; }, get bag() { return bag; }, get walking() { return walking; }, want(w) { want = w; }, get intro() { return intro; }, set intro(v) { intro = v; }, menu, setup, go, hawk(c) { close = c; hawk(c.ok); } };
