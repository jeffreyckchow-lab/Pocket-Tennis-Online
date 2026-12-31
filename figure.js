// Players: smoothed body mesh, skin and cloth shading, and a motion system.
// Motion = the player's own recorded clips, plus footwork that matches ground speed, planted feet,
// momentum lean, eyes on the ball, and a racket arm that reaches the real contact point.
import * as THREE from 'three';
import { BLOCK, GROUND, team } from './sim.js';
import { Steps, stanceFor, stanceAngle } from './footwork.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const UNIT = 18.25; // height of the model in its own units, from the sole of the shoe to the top of the head

// ---- headbands: the game's band covers the whole forehead, so it is cut to a real width above its lower edge
const BAND = { federer: 0.32, nadal: 0.44, zverev: 0.5 }, LOW = [[-0.55, 17.17], [-0.21, 17.33], [0.17, 17.55], [0.72, 17.69], [1.2, 17.73], [1.7, 17.77]];
function trimBand(width, { P, N, T, S, W, I }) {
  const low = z => { let k = 1; while (k < LOW.length - 1 && z > LOW[k][0]) k++; const [a, b] = [LOW[k - 1], LOW[k]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); };
  const band = i => T[i * 2] > 0.812 && T[i * 2 + 1] > 0.5 && T[i * 2 + 1] < 0.7 && P[i * 3 + 1] > 15, over = i => P[i * 3 + 2] < -0.56 ? -1 : P[i * 3 + 1] - low(P[i * 3 + 2]) - width;
  const cuts = new Map(), copy = (a, b, u) => { const k = P.length / 3, mix = (A, n) => { for (let j = 0; j < n; j++) A.push(A[a * n + j] * (1 - u) + A[b * n + j] * u); }; mix(P, 3); mix(N, 3); mix(T, 2); for (let j = 0; j < 4; j++) { S.push(S[a * 4 + j]); W.push(W[a * 4 + j]); } return k; };
  const cut = (a, b) => { const key = a < b ? a * 65536 + b : b * 65536 + a; if (!cuts.has(key)) cuts.set(key, copy(a, b, over(a) / (over(a) - over(b)))); return cuts.get(key); };
  const hem = new Map(), inner = i => { if (!hem.has(i)) { const k = copy(i, i, 0); for (let n = 0; n < 3; n++) P[k * 3 + n] -= N[k * 3 + n] * 0.32; hem.set(i, k); } return hem.get(i); };
  const out = [];
  for (let t = 0; t < I.length; t += 3) {
    const tri = [I[t], I[t + 1], I[t + 2]]; if (!tri.every(band)) { out.push(...tri); continue; }
    const poly = [], edge = []; tri.forEach((a, n) => { const b = tri[(n + 1) % 3], x = over(a) <= 0, y = over(b) <= 0; if (x) poly.push(a); if (x !== y) { const c = cut(a, b); poly.push(c); edge.push(c); } });
    for (let n = 2; n < poly.length; n++) out.push(poly[0], poly[n - 1], poly[n]);
    if (edge.length === 2) { const [a, b] = edge; out.push(a, inner(a), b, b, inner(a), inner(b)); } // a folded edge, so the cloth has some thickness
  }
  // Above the new edge the scalp is tucked in, the loose fringe that rested on the old band is laid back, and the band leans in to the head.
  const scalp = []; for (let t = 0; t < out.length; t += 3) if ([0, 1, 2].every(n => { const i = out[t + n]; return T[i * 2] > 0.304 && T[i * 2] < 0.64 && T[i * 2 + 1] > 0.683 && P[i * 3 + 1] > 17.4 && over(i) > -0.2; })) scalp.push(t);
  const fit = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  for (let i = 0; i < P.length / 3; i++) {
    const u = T[i * 2], v = T[i * 2 + 1], y = P[i * 3 + 1], z = P[i * 3 + 2], o = over(i), skin = u > 0.304 && u < 0.64 && v > 0.683 && y > 17.4, hair = u > 0.304 && u < 0.515 && v > 0.5063 && v < 0.68 && y > 17.6;
    const k = skin ? fit(o, -0.25, -0.08) * 0.4 : band(i) && z > 0 ? fit(o, -width, 0) * 0.08 : 0; for (let n = 0; n < 3; n++) P[i * 3 + n] -= N[i * 3 + n] * k;
    if ((hair || skin) && z > 1.15) P[i * 3 + 2] -= (P[i * 3 + 2] - 1.15) * 0.35 * fit(o, -0.15, 0.1);
  }
  // Gaps in the hair used to be under the band. What shows through them now is given the hair's colour.
  const dark = new Map(); for (const t of scalp) for (let n = 0; n < 3; n++) { const i = out[t + n]; if (!dark.has(i)) { const k = copy(i, i, 0); T[k * 2] = 0.41 + P[i * 3] * 0.03; T[k * 2 + 1] = 0.6 + P[i * 3 + 1] % 1 * 0.03; dark.set(i, k); } out[t + n] = dark.get(i); }
  // Slide the picture down, so a logo printed on the front still fits the narrower band.
  const seen = new Set(out); for (const i of seen) if (T[i * 2] > 0.812 && T[i * 2 + 1] > 0.5 && T[i * 2 + 1] < 0.7 && P[i * 3 + 1] > 15 && P[i * 3 + 2] > 1) T[i * 2 + 1] = 0.692 - (0.692 - T[i * 2 + 1]) * 1.4;
  I.length = 0; for (const i of out) I.push(i);
}

// ---- one extra level of smooth detail: every triangle becomes four, curved to follow the surface
const meshes = {};
export function bodyMesh(info, arr) {
  if (meshes[info.id]) return meshes[info.id];
  const g = info.geo, P0 = arr(Float32Array, g.pos), N0 = arr(Int8Array, g.nor), T0 = arr(Float32Array, g.uv), I0 = arr(Uint16Array, g.idx).subarray(0, g.racketStart), S0 = arr(Uint8Array, g.si), W0 = arr(Uint8Array, g.sw);
  const map = new Map(), P = [], N = [], T = [], S = [], W = [], I = [];
  const add = i => { let k = map.get(i); if (k !== undefined) return k; k = P.length / 3; map.set(i, k); for (let n = 0; n < 3; n++) { P.push(P0[i * 3 + n]); N.push(N0[i * 3 + n] / 127); } T.push(T0[i * 2], T0[i * 2 + 1]); for (let n = 0; n < 4; n++) { S.push(S0[i * 4 + n]); W.push(W0[i * 4 + n]); } return k; };
  const tri = Array.from(I0, add);
  // Corners split only for the texture share one normal, so the surface has no visible seams.
  const same = new Map(); for (let i = 0; i < P.length / 3; i++) { const k = [0, 1, 2].map(n => Math.round(P[i * 3 + n] * 200)).join(); (same.get(k) || same.set(k, []).get(k)).push(i); }
  const N1 = N.slice(); for (const l of same.values()) if (l.length > 1) for (const i of l) { const s = [0, 0, 0]; for (const j of l) { const d = N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2]; if (d > 0.15) for (let n = 0; n < 3; n++) s[n] += N[j * 3 + n]; } const q = Math.hypot(...s) || 1; for (let n = 0; n < 3; n++) N1[i * 3 + n] = s[n] / q; }
  for (let i = 0; i < N.length; i++) N[i] = N1[i];
  const mids = new Map(), mid = (a, b) => {
    const key = a < b ? a * 65536 + b : b * 65536 + a; let k = mids.get(key); if (k !== undefined) return k; k = P.length / 3; mids.set(key, k);
    const m = [0, 1, 2].map(n => (P[a * 3 + n] + P[b * 3 + n]) / 2), off = i => { let d = 0; for (let n = 0; n < 3; n++) d += (m[n] - P[i * 3 + n]) * N[i * 3 + n]; return d; }, da = off(a), db_ = off(b), nn = [0, 1, 2].map(n => N[a * 3 + n] + N[b * 3 + n]), l = Math.hypot(...nn) || 1;
    for (let n = 0; n < 3; n++) { P.push(m[n] - 0.36 * (da * N[a * 3 + n] + db_ * N[b * 3 + n])); N.push(nn[n] / l); }
    T.push((T[a * 2] + T[b * 2]) / 2, (T[a * 2 + 1] + T[b * 2 + 1]) / 2);
    const w = {}; for (const i of [a, b]) for (let n = 0; n < 4; n++) if (W[i * 4 + n]) w[S[i * 4 + n]] = (w[S[i * 4 + n]] || 0) + W[i * 4 + n] / 2;
    const e = Object.entries(w).sort((x, y) => y[1] - x[1]).slice(0, 4), t = e.reduce((x, y) => x + y[1], 0) || 1; for (let n = 0; n < 4; n++) { S.push(e[n] ? +e[n][0] : 0); W.push(e[n] ? e[n][1] / t * 255 : 0); } return k;
  };
  for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]], x = mid(a, b), y = mid(b, c), z = mid(c, a); I.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  // Headbands sit just outside the hair. Caps already do.
  if (BAND[info.id]) for (let i = 0; i < P.length / 3; i++) if (T[i * 2] > 0.812 && T[i * 2 + 1] > 0.5 && T[i * 2 + 1] < 0.7 && P[i * 3 + 1] > 15) for (let n = 0; n < 3; n++) P[i * 3 + n] += N[i * 3 + n] * 0.045;
  if (BAND[info.id]) trimBand(BAND[info.id], { P, N, T, S, W, I });
  const geo = new THREE.BufferGeometry(), A = (n, a, s, norm) => geo.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
  A('position', new Float32Array(P), 3); A('normal', new Float32Array(N), 3); A('uv', new Float32Array(T), 2); A('skinIndex', new Uint8Array(S), 4); A('skinWeight', new Float32Array(W.map(w => w / 255)), 4); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1));
  return meshes[info.id] = geo;
}
export const forget = () => { for (const k in meshes) { meshes[k].dispose(); delete meshes[k]; } };

// ---- body shading: cloth with folds and weave, skin with soft red shadows, hair and shoes
export const kitUniforms = () => ({ dyeOn: { value: new THREE.Vector2() }, teeM: { value: new V() }, shoM: { value: new V() }, teeC: { value: new V() }, shoC: { value: new V() } });
export function bodyMaterial(map, U, noise) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { nz: { value: noise } });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec2 dyeOn; uniform vec3 teeM, shoM, teeC, shoC; uniform sampler2D nz;
vec3 dyed(vec3 lin, vec3 m, vec3 to) { vec3 c = pow(lin, vec3(0.4545)), d = c - m; float k = smoothstep(0.3, 0.5, length(d)); return pow(mix(clamp(to + dot(d, vec3(0.3, 0.59, 0.11)) * 0.9, 0.0, 1.0), c, k), vec3(2.2)); }
float gSkin, gCloth; vec2 gFold;
float foldAt(vec2 u) { vec2 q = gFold.x > 0.5 ? vec2(u.x * 1.5, u.y * 0.6) : vec2(u.x * 2.2, u.y * 0.8); return texture2D(nz, q + texture2D(nz, u * 0.9).rg * 0.12).r; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec2 u = vMapUv; float tee = step(u.x, 0.5075) * step(u.y, 0.5063), sho = step(u.x, 0.3037) * step(0.5063, u.y);
if (tee > 0.5) { if (dyeOn.x > 0.5) diffuseColor.rgb = dyed(diffuseColor.rgb, teeM, teeC); }
else if (sho > 0.5) { if (dyeOn.y > 0.5) diffuseColor.rgb = dyed(diffuseColor.rgb, shoM, shoC); }
gCloth = max(tee, sho); if (u.x > 0.735 && u.y > 0.5 && u.y < 0.782) gCloth = 0.6;
gSkin = max(step(0.5075, u.x) * step(u.y, 0.5), step(0.304, u.x) * step(u.x, 0.62) * step(0.683, u.y));
float hair = step(0.304, u.x) * step(u.x, 0.515) * step(0.5063, u.y) * step(u.y, 0.68);
float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
// Folds run down the cloth and gather at the waist and under the arms.
gFold = tee > 0.5 ? vec2(1.0, 0.0) : sho > 0.5 ? vec2(0.0, 1.0) : vec2(0.0); float fold = foldAt(u);
if (gCloth > 0.9) diffuseColor.rgb *= 0.88 + 0.16 * smoothstep(0.2, 0.75, fold);
if (gSkin > 0.5) {
  diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.0, 0.99, 0.97));
  float faceUV = step(0.304, vMapUv.x) * step(vMapUv.x, 0.64) * step(0.66, vMapUv.y) * step(vMapUv.y, 0.86);
  diffuseColor.rgb *= mix(1.0, 1.06, faceUV);
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = gSkin > 0.5 ? 0.40 + 0.14 * texture2D(nz, vMapUv * 14.0).r : gCloth > 0.5 ? 0.90 : hair > 0.5 ? 0.48 : 0.46;`)
      .replace('#include <normal_fragment_maps>', `if (gCloth > 0.9 || gSkin > 0.5) { // surface relief, from height differences one pixel apart
vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); float h0, h1, h2; if (gCloth > 0.9) { h0 = fold; h1 = foldAt(vMapUv + ux); h2 = foldAt(vMapUv + uy); h1 = (h1 - h0) * 0.09; h2 = (h2 - h0) * 0.09; } else { vec3 L = vec3(0.3, 0.6, 0.1); h0 = dot(texture2D(map, vMapUv).rgb, L); h1 = (dot(texture2D(map, vMapUv + ux).rgb, L) - h0) * 0.05; h2 = (dot(texture2D(map, vMapUv + uy).rgb, L) - h0) * 0.05; }
vec3 px = dFdx(-vViewPosition) * 9.6, py = dFdy(-vViewPosition) * 9.6; vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection, near = smoothstep(0.012, 0.002, max(length(ux), length(uy)));
normal = normalize(abs(det) * normal - sign(det) * near * (h1 * r1 + h2 * r2)); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 vd = normalize(vViewPosition); float fr = pow(1.0 - saturate(dot(normal, vd)), 3.0);
#if NUM_DIR_LIGHTS > 0
float nl = dot(normal, directionalLights[0].direction);
if (gSkin > 0.5) reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.24, 0.08, 0.045) * smoothstep(-0.4, 0.1, nl) * (1.0 - smoothstep(0.05, 0.55, nl)) * directionalLights[0].color * 0.32;
#endif
reflectedLight.indirectDiffuse += diffuseColor.rgb * fr * (gCloth > 0.5 ? 1.1 : 0.5) * vec3(0.75, 0.85, 1.0); }`);
  };
  m.customProgramCacheKey = () => 'body2'; return m;
}

// ---- a modelled racket in place of the flat picture, painted with the player's own racket picture
let stringTex = null;
function strings() {
  // 16 by 19 strings, each about a tenth as wide as the gap between them, like a real racket.
  if (stringTex) return stringTex; const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (let i = 0; i < 16; i++) { const x = 256 + (i - 7.5) * 30.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } for (let i = 0; i < 19; i++) { const y = 256 + (i - 9) * 26; g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  stringTex = new THREE.CanvasTexture(c); stringTex.anisotropy = 4; return stringTex;
}
// Where a point of the racket (x across, z along) sits in the 1024 px player picture.
const RU = z => (660.9 + 42.55 * z) / 1024, RV = x => (614.3 + 45.19 * x) / 1024;
function racketPaint(map, opt, strung = false) {
  const m = new THREE.MeshStandardMaterial({ map, ...opt }); if (!map) return m;
  // The picture's alpha only marks the gaps between the strings, so it is ignored. Dark paint is deepened, because the picture draws black frames as grey.
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec3 pic = texture2D(map, vMapUv).rgb; diffuseColor.rgb *= pic * mix(0.35, 1.0, smoothstep(0.03, 0.22, max(pic.r, max(pic.g, pic.b))));`);
    // From a distance the strings blur into a sheet, so dark ones fade to grey while painted logos stay readable, as they do on television.
    if (strung) s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
float far = smoothstep(0.008, 0.035, max(length(dFdx(vAlphaMapUv)), length(dFdy(vAlphaMapUv)))); diffuseColor.a = min(1.0, diffuseColor.a * mix(1.0, mix(0.7, 1.7, smoothstep(0.1, 0.4, max(pic.r, max(pic.g, pic.b)))), far)); diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.3)), far);`); };
  m.customProgramCacheKey = () => strung ? 'strings' : 'racket'; return m;
}
export function racket(map) {
  const G = new THREE.Group(), frame = racketPaint(map, { roughness: 0.34, metalness: 0.1 }), grip = racketPaint(map, { roughness: 0.95, color: new THREE.Color(1.5, 1.5, 1.5) });
  const HX = 1.38, HZ = 1.82, CZ = 1.98;
  class Oval extends THREE.Curve { getPoint(t, o = new V()) { const u = Math.PI * 2 * t; return o.set(Math.sin(u) * HX, 0, CZ - Math.cos(u) * HZ); } }
  const add = (g, m, uv) => { const P = g.attributes.position, T = g.attributes.uv; for (let i = 0; i < P.count; i++) T.setXY(i, ...uv(P.getX(i), P.getZ(i))); const q = new THREE.Mesh(g, m); q.castShadow = true; G.add(q); };
  const flat = (x, z) => [RU(z), RV(x)];
  // The hoop is read from inside the pictured frame band, so no string or background shows on its edges.
  add(new THREE.TubeGeometry(new Oval(), 64, 0.1, 8, true).scale(1, 1.35, 1), frame, (x, z) => { const a = x / HX, b = (z - CZ) / HZ, r = Math.hypot(a, b), t = Math.max(-1, Math.min(1, (r - 1) / 0.07)), k = 1 + 0.055 * THREE.MathUtils.smoothstep(-b / r, 0.4, 0.9); return [(745 + b / r * (79.3 + 2 * t) * k) / 1024, (614.6 + a / r * (63.2 + 2.8 * t) * k) / 1024]; });
  for (const s of [-1, 1]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V(s * 1.0, 0, 0.72), new V(s * 0.62, 0, 0.0), new V(s * 0.28, 0, -0.85), new V(s * 0.1, 0, -1.5), new V(s * 0.08, 0, -1.78)]), 20, 0.13, 8), frame, flat);
  const along = g => g.rotateX(Math.PI / 2), hold = (x, z) => [(558.5 + x / 0.24 * 15) / 1024, (530 + (-1.7 - z) / 2.16 * 172) / 1024];
  add(along(new THREE.CylinderGeometry(0.17, 0.2, 2.15, 10, 6)).translate(0, 0, -2.78), grip, hold); add(along(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 10)).translate(0, 0, -3.84), grip, hold);
  const sg = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).scale(1.33, 1, 1.77), P = sg.attributes.position, T = sg.attributes.uv, gaps = strings(); sg.setAttribute('uv1', T.clone()); gaps.channel = 1;
  for (let i = 0; i < P.count; i++) T.setXY(i, ...flat(P.getX(i) * 0.95, P.getZ(i) * 0.95 + CZ));
  const st = new THREE.Mesh(sg, racketPaint(map, { alphaMap: gaps, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 }, true)); st.position.z = CZ; G.add(st);
  return G;
}

const qa = new Q(), qb = new Q(), qc = new Q(), va = new V(), vb = new V(), vc = new V(), vd = new V(), ve = new V(), mi = new THREE.Matrix4(), ID = new Q(), UP = new V(0, 1, 0), SIDE = new V(1, 0, 0);
const LEG = /Thigh|Calf|Foot|Toe/;
// The turn that takes b to a, as an axis times an angle, the short way round.
const rq = new Q(), rot = (a, b, o) => { rq.copy(b).invert().premultiply(a); const s = rq.w < 0 ? -1 : 1, l = Math.hypot(rq.x, rq.y, rq.z); return l < 1e-7 ? o.set(0, 0, 0) : o.set(rq.x, rq.y, rq.z).multiplyScalar(s * 2 * Math.atan2(l, Math.abs(rq.w)) / l); };
// Some looping clips end on a copy of their first frame and some do not. Playing one kind as the other skips or repeats a frame on every step.
function loopLength(c, B) { const K = c.quat, gap = (a, b) => { let d = 0; for (let j = 0; j < B; j++) { let e = 0; for (let n = 0; n < 4; n++) e += K[(a * B + j) * 4 + n] * K[(b * B + j) * 4 + n]; d += 1 - Math.abs(e); } return d; }; return gap(c.n - 1, 0) < 0.05 * (gap(0, 1) + gap(c.n - 2, c.n - 1)) / 2 ? c.n - 1 : c.n; }

export class Figure {
  constructor(D, info, geo, mat, paint, layer = 0) {
    this.D = D; this.info = info; const B = this.B = D.bones.length, ix = n => D.bones.indexOf(n);
    this.bones = D.bones.map(n => { const b = new THREE.Bone(); b.name = n; return b; }); D.parent.forEach((p, i) => { if (p >= 0) this.bones[p].add(this.bones[i]); });
    this.mesh = new THREE.SkinnedMesh(geo, mat); this.root = new THREE.Group(); this.root.add(this.bones[0], this.mesh); this.root.rotation.order = 'YXZ';
    this.mesh.bind(new THREE.Skeleton(this.bones, D.bind.map(m => new THREE.Matrix4().fromArray(m).invert())), new THREE.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.R = ix('racket'); this.racket = racket(paint); this.bones[this.R].add(this.racket);
    const s = this.s = info.height / 100 / UNIT; this.mir = info.hand === 'L' ? -1 : 1; this.root.scale.set(s * this.mir, s, s);
    const J = this.J = { sp: [ix('Bip01_Spine'), ix('Bip01_Spine1'), ix('Bip01_Spine2')], neck: ix('Bip01_Neck'), head: ix('Bip01_Head'), lh: ix('Bip01_L_Hand'), rh: ix('Bip01_R_Hand') };
    for (const [k, n] of [['L', 'L'], ['R', 'R']]) J[k] = { arm: [ix(`Bip01_${n}_UpperArm`), ix(`Bip01_${n}_Forearm`), ix(`Bip01_${n}_Hand`)], leg: [ix(`Bip01_${n}_Thigh`), ix(`Bip01_${n}_Calf`), ix(`Bip01_${n}_Foot`)], toe: ix(`Bip01_${n}_Toe0`), tw: [ix(`Bip01_${n}UpArmTwist`), ix(`Bip01_${n}UpArmTwist1`)] };
    this.leg = D.bones.map(n => LEG.test(n));
    // Which way the head and hips point in their own axes, taken from the resting pose where the model faces +z.
    const rest = i => new Q().setFromRotationMatrix(new THREE.Matrix4().extractRotation(new THREE.Matrix4().fromArray(D.bind[i]))); this.headFwd = new V(0, 0, 1).applyQuaternion(rest(J.head).invert());
    const F = n => new Float32Array(n); this.q = F(B * 4); this.p = F(B * 3); this.ox = F(B * 3); this.ov = F(B * 3); this.op = F(B * 3); this.ow = F(B * 3); this.kq = F(B * 4); this.kp = F(B * 3); this.bq = F(B * 4); this.bp = F(B * 3); this.lq = F(B * 4); this.lp = F(B * 3); this.t1 = F(B * 4); this.t2 = F(B * 3);
    this.G = Array.from({ length: B }, () => new Q()); this.P = Array.from({ length: B }, () => new V()); this.L = Array.from({ length: B }, () => new Q());
    this.steps = new Steps(); this.ankle = new V().fromArray(D.bind[J.L.leg[2]], 12).y; this.bindG = { L: [rest(J.L.leg[1]), rest(J.L.leg[2])], R: [rest(J.R.leg[1]), rest(J.R.leg[2])] }; this.flat = { L: rest(J.L.leg[2]), R: rest(J.R.leg[2]) }; this.foot = { L: { on: false, at: new V(), rel: new V() }, R: { on: false, at: new V(), rel: new V() } }; for (const k of ['fwd', 'left', 'ret', 'wait']) { const c = D.clips[info.clips[k]]; c.loop ??= loopLength(c, B); } this.gait = this.study(D.clips[info.clips.fwd], 'fwd');
    this.reset(); if (layer) this.root.traverse(o => o.layers.set(layer));
  }
  reset() { this.two = false; this.fade = this.sl = this.hop = this.hd = this.sink = this.gy = this.gp = this.gw = 0; this.kLeg = this.kTop = null; this.age = 9; this.dur = 0.2; this.has = false; this.phase = 0; this.yaw = 0; this.yawV = 0; this.lean = { x: 0, z: 0 }; this.look = new V(0, 0, 1); this.lw = 0; this.dip = 0; this.sw = undefined; this.pv = { x: 0, z: 0 }; this.foot.L.on = this.foot.R.on = false; this.foot.L.raw = this.foot.R.raw = this.foot.L.out = this.foot.R.out = null; this.foot.L.rel.set(0, 0, 0); this.foot.R.rel.set(0, 0, 0); this.breath = Math.random() * 6; this.light = 0; this.splitAt = -9; this.tall = 0; this.steps.on = false; this.pl = 0; this.ft = null; this.drop = this.dropV = 0; this.stS = this.st = null; this.preW = 0; this.preK = null; this.sT = 9; this.hold = 0; }
  // Where the soles are now, in court metres.
  soles() { return ['L', 'R'].map((k, n) => { const v = (this.sol ||= [new V(), new V()])[n].setFromMatrixPosition(this.bones[this.J[k].toe].matrixWorld).lerp(va.setFromMatrixPosition(this.bones[this.J[k].leg[2]].matrixWorld), 0.4); v.y = Math.max(0, v.y - 0.05); return v; }); }
  free(scene) { scene.remove(this.root); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); this.racket.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }

  // Read a clip at a fractional frame into q and p arrays. A smooth cubic is used between frames so 30 fps motion plays cleanly at 60. Footwork and waiting clips run round without a seam.
  read(c, f, q, p, only = null) {
    const L = c.loop, last = c.n - 1; f = L ? ((f % L) + L) % L : clamp(f, 0, last); const a = Math.min(Math.floor(f), last), at = i => L ? ((i % L) + L) % L : clamp(i, 0, last), b = at(a + 1), y = at(a - 1), z = at(a + 2), u = f - a, B = this.B, K = c.quat;
    const u2 = u * u, u3 = u2 * u, k0 = (-u3 + 2 * u2 - u) / 2, k1 = (3 * u3 - 5 * u2 + 2) / 2, k2 = (-3 * u3 + 4 * u2 + u) / 2, k3 = (u3 - u2) / 2;
    for (let j = 0; j < B; j++) {
      if (only && !only[j]) continue; const i = (a * B + j) * 4, k = (b * B + j) * 4, m = (y * B + j) * 4, n_ = (z * B + j) * 4, o = j * 4, dot = e => K[i] * K[e] + K[i + 1] * K[e + 1] + K[i + 2] * K[e + 2] + K[i + 3] * K[e + 3] < 0 ? -1 : 1, s0 = k0 * dot(m), s2 = k2 * dot(k), s3 = k3 * dot(n_); let l = 0;
      for (let n = 0; n < 4; n++) { const v = q[o + n] = K[m + n] * s0 + K[i + n] * k1 + K[k + n] * s2 + K[n_ + n] * s3; l += v * v; } l = 1 / Math.sqrt(l); for (let n = 0; n < 4; n++) q[o + n] *= l; if (p) for (let n = 0; n < 3; n++) p[j * 3 + n] = c.off[j * 3 + n];
    }
    if (p) for (let n = 0; n < 3; n++) { p[n] = c.rootp[y * 3 + n] * k0 + c.rootp[a * 3 + n] * k1 + c.rootp[b * 3 + n] * k2 + c.rootp[z * 3 + n] * k3; p[this.R * 3 + n] = c.rpp[a * 3 + n] * (1 - u) + c.rpp[b * 3 + n] * u; }
  }
  // Clip changes keep the body's current position and speed, and let the difference fade, so nothing snaps, stalls or changes pace at the join. bq and bp hold the new motion one frame ago.
  settle(dt, changed, dur) {
    const B = this.B, h = Math.max(dt, 1e-4), g = Math.max(this.ldt || h, 1e-4);
    if (changed && this.has) {
      for (let j = 0; j < B; j++) {
        rot(qa.fromArray(this.lq, j * 4), qb.fromArray(this.bq, j * 4), va); rot(qa, qb.fromArray(this.kq, j * 4), vb).divideScalar(g); rot(qa.fromArray(this.q, j * 4), qb.fromArray(this.bq, j * 4), vc).divideScalar(h); vb.sub(vc); if (dt < 0.004 || !this.two) vb.set(0, 0, 0); vb.clampLength(0, 1.6 / dur);
        va.toArray(this.ox, j * 3); vb.toArray(this.ov, j * 3);
        for (let n = j * 3; n < j * 3 + 3; n++) { this.op[n] = this.lp[n] - this.bp[n]; this.ow[n] = dt < 0.004 || !this.two ? 0 : clamp((this.lp[n] - this.kp[n]) / g - (this.p[n] - this.bp[n]) / h, -12, 12); }
      }
      this.age = 0; this.dur = dur;
    }
    this.age += dt; const T = this.dur, t = Math.min(1, this.age / T), t3 = t * t * t, k = this.fade = 1 - t3 * (10 - 15 * t + 6 * t * t), v = (t - t3 * (6 - 8 * t + 3 * t * t)) * T;
    if (t < 1) for (let j = 0; j < B; j++) { const i = j * 3; va.set(this.ox[i] * k + this.ov[i] * v, this.ox[i + 1] * k + this.ov[i + 1] * v, this.ox[i + 2] * k + this.ov[i + 2] * v); const l = va.length(); if (l > 1e-6) qa.setFromAxisAngle(va.multiplyScalar(1 / l), l).multiply(qc.fromArray(this.q, j * 4)).toArray(this.q, j * 4); for (let n = i; n < i + 3; n++) this.p[n] += this.op[n] * k + this.ow[n] * v; }
    const a = this.kq, b = this.kp; this.kq = this.lq; this.kp = this.lp; this.lq = a; this.lp = b; a.set(this.q); b.set(this.p); this.two = this.has; this.has = true; this.ldt = dt;
  }
  // Skeleton maths in model space.
  fk(from = 0) { const D = this.D; for (let j = from; j < this.B; j++) { const p = D.parent[j]; va.fromArray(this.p, j * 3); if (p < 0) { this.G[j].copy(this.L[j]); this.P[j].copy(va); } else { this.G[j].multiplyQuaternions(this.G[p], this.L[j]); this.P[j].copy(va.applyQuaternion(this.G[p])).add(this.P[p]); } } }
  spinG(j, r) { const p = this.D.parent[j]; qa.multiplyQuaternions(r, this.G[j]); this.L[j].copy(p < 0 ? qa : qb.copy(this.G[p]).invert().multiply(qa)); this.fk(j); } // turn a joint by r in model space
  setG(j, g) { const p = this.D.parent[j]; this.L[j].copy(qb.copy(this.G[p]).invert().multiply(g)); this.fk(j); }
  // Bend a two-bone limb so its end reaches a target, keeping the way the knee or elbow points.
  reach([a, b, c], to, w = 1) {
    const A = this.P[a], Bp = this.P[b], C = this.P[c], l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(C), T = vd.copy(C).lerp(to, w).clone(), full = l1 + l2, far = A.distanceTo(T) / full, d = Math.max(Math.abs(l1 - l2) + 0.05, full * (far < 0.97 ? far : 1 - 0.03 * Math.exp((0.97 - far) / 0.03))); // a limb straightens softly
    const u = va.copy(A).sub(Bp).normalize().clone(), v = vb.copy(C).sub(Bp).normalize().clone(), now = Math.acos(clamp(u.dot(v), -1, 1)), want = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)), ax = vc.crossVectors(u, v); if (ax.lengthSq() < 1e-5) ax.set(1, 0, 0).applyQuaternion(this.G[0]); ax.normalize();
    this.spinG(b, qc.setFromAxisAngle(ax, want - now).clone()); const from = this.P[c].clone().sub(this.P[a]).normalize(), dir = T.sub(this.P[a]).normalize(); this.spinG(a, new Q().setFromUnitVectors(from, dir));
  }
  // Fixed pose, used by the menu and by people at the side of the court.
  pose(key, f, dt, fade = 0.2) { const ch = key !== this.kTop; this.read(this.D.clips[key], f, this.q, this.p); this.kTop = key; this.settle(dt, ch, fade); for (let j = 0; j < this.B; j++) this.L[j].fromArray(this.q, j * 4); this.apply(); }
  apply() { this.bones.forEach((b, j) => { b.quaternion.copy(this.L[j]); b.position.fromArray(this.p, j * 3); }); }
  save(o, i) { let n = i; for (let j = 0; j < this.B; j++) { const q = this.L[j]; o[n++] = q.x; o[n++] = q.y; o[n++] = q.z; o[n++] = q.w; } for (const j of [0, this.R]) for (let k = 0; k < 3; k++) o[n++] = this.p[j * 3 + k]; const r = this.root; o[n++] = r.position.x; o[n++] = r.position.y; o[n++] = r.position.z; o[n++] = r.rotation.x; o[n++] = r.rotation.y; o[n++] = r.rotation.z; return n; }
  load(a, b, u) { let n = 0; const m = k => a[k] + (b[k] - a[k]) * u; for (let j = 0; j < this.B; j++) { qa.set(a[n], a[n + 1], a[n + 2], a[n + 3]); qb.set(b[n], b[n + 1], b[n + 2], b[n + 3]); this.bones[j].quaternion.copy(qa.slerp(qb, u)); n += 4; } for (const j of [0, this.R]) { this.bones[j].position.set(m(n), m(n + 1), m(n + 2)); n += 3; } this.root.position.set(m(n), m(n + 1), m(n + 2)); let dy = b[n + 4] - a[n + 4]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.root.rotation.set(m(n + 3), a[n + 4] + dy * u, m(n + 5)); }

  // The running clip is measured once: where each foot is on average, how fast the ground passes under the standing foot, and at which point of the loop the left foot stands.
  study(c, k) {
    const dir = k === 'left' ? [1, 0] : k === 'right' ? [-1, 0] : k === 'back' ? [0, -1] : [0, 1], N = c.loop, H = []; for (let i = 0; i < N; i++) { this.read(c, i, this.q, this.p); for (let j = 0; j < this.B; j++) this.L[j].fromArray(this.q, j * 4); this.fk(); H.push(['L', 'R'].map(s => this.P[this.J[s].leg[2]].clone())); }
    const mean = [0, 1].map(n => H.reduce((a, h) => a.add(h[n]), new V()).divideScalar(N)); let v = 0, m = 0, x = 0, y = 0;
    for (let i = 0; i < N; i++) { const a = H[i], b = H[(i + 1) % N], n = a[0].y + b[0].y < a[1].y + b[1].y ? 0 : 1, u = -((b[n].x - a[n].x) * dir[0] + (b[n].z - a[n].z) * dir[1]) * 30 * this.s; if (u > 0.3) { v += u * u; m += u; } const w = 2 * Math.PI * i / N; x += (a[1].y - a[0].y) * Math.cos(w); y += (a[1].y - a[0].y) * Math.sin(w); }
    return { dir, L: mean[0], R: mean[1], speed: m ? v / m : 1.5, tab: H.map(h => h.map(q => [(q.x * dir[0] + q.z * dir[1]) * this.s, q.y * this.s])), at: Math.atan2(y, x) / (2 * Math.PI) };
  }

  // ---- live motion: choose clips from what the simulated player is doing, then adapt the body to the ball and the ground
  show(p, M, dt, ball) {
    const now = M.seen?.(M.p.indexOf(p)) || p, D = this.D, c = this.info.clips, t = now.t ?? M.t, side = p.side, f = -side, sp = Math.hypot(now.vx, now.vz), lx = now.vx * f * this.mir, lz = now.vz * f, me = M.p.indexOf(p), clay = M.court.surface === 'clay', root = this.root;
    const S = p.swing, isGround = !!(S && !S.serve && GROUND.test(S.clip.key)), serving = p.act === 'serve' && M.serving && M.server === me, waitServe = !serving && !S && M.phase === 'serve' && M.server === me, rem = S && !S.serve ? S.hitT - t : -9;
    // Footwork: a turned run to cover ground, shuffles and small steps (footwork.js) for everything else.
    const ang = Math.atan2(lx, lz), was = this.kLeg, slide = p.slide > 0 && !(S && this.stS === S && this.st?.s < -0.3 && rem < -0.28), rally_ = M.phase === 'rally', P = p.plan, mineNow = rally_ && M.owes(me);
    const goal = mineNow && P ? P : rally_ && !mineNow ? p.home : null, far = goal ? Math.hypot(goal.x - now.x, goal.z - now.z) : sp > 2.8 ? 9 : 0;
    // Run when there is ground to cover, shuffle the last metre and a half. Straight back is done side on.
    let run = was === 'run'; if (sp > (run ? 1.9 : 2.3) && far > (run ? 0.9 : 2.1) || sp > 3.7) run = true; else if (sp < 1.7 || far < 0.9) run = false; if (M.phase === 'dead' && sp < 3) run = false;
    if (S && !S.serve && this.through) run = true; // a ball met at full stride needs running legs, also when the sprint only just began
    const back = Math.abs(ang) > 1.95 && sp > 1.2 && !(sp > (this.kLeg === 'run' ? 2.6 : 3.2)); if (back) run = false; if (run !== (was === 'run') && this.hold > 0) run = !run; if (run !== (was === 'run')) this.hold = 0.18; this.hold = (this.hold || 0) - dt;
    const mv = run ? 'run' : 'step', clip = D.clips[c.fwd], gait = this.gait, rate = clamp(0.5 + 0.5 * sp / gait.speed, 0.7, 1.4), turns = dt * 30 * rate; this.phase = (this.phase + turns) % clip.loop;
    // The run takes over from the feet as they are: start the stride where its feet match best, so no leg has to jump.
    if (run && was !== 'run' && this.lw < 0.2 && this.ft && sp > 0.5) { let best = 9; const at = ['L', 'R'].map(k => { const q = this.ft[k]; return [((q.x - now.x) * now.vx + (q.z - now.z) * now.vz) / sp, q.h + this.ankle * this.s]; }), N = clip.loop; for (let i = 0; i < N; i++) { const h = gait.tab[i]; let e = 0; for (const n of [0, 1]) e += (h[n][0] - at[n][0]) ** 2 + 1.5 * (h[n][1] - at[n][1]) ** 2; if (e < best) { best = e; this.phase = i; } } }
    // Too late to stop for this ball (close to full speed, or still far from it): it is hit in full stride, and the legs keep running through the stroke.
    if (S && !S.serve && rem < 0.36 && rem > 0.2) this.through = !slide && (sp > 4.6 && far > sp * rem * 0.8 + 0.12 || sp > 2.2 && far > sp * rem + 0.8); else if (!S || rem > 0.36) this.through = false; if (slide) this.through = false;
    // Players time their last strides so that the ball is met with the legs apart, not while one foot passes the other: the stride speeds up or slows down a little to get there.
    if (this.through && run && rem > 0.02) { const N = clip.loop, T = gait.tab; gait.wide ||= [0, 1].map(k => { let b = 0; for (let i = 1; i < N; i++) if (T[i][k][0] - T[i][1 - k][0] > T[b][k][0] - T[b][1 - k][0]) b = i; return b; }); const at = this.phase + rem * 30 * rate; let d = 9e9; for (const w of gait.wide) { const e = ((w - at) % N + 1.5 * N) % N - N / 2; if (Math.abs(e) < Math.abs(d)) d = e; } this.phase = (this.phase + clamp(d * dt / rem, -0.5 * turns, 0.5 * turns) + N) % N; }
    // On film a wide ball is braked, not walked off: a slide on a long outside leg, or, after a shot at full stride, one big low step with that leg. Direction is kept from while the body still moved.
    if (sp > 1.2 && !(S && !S.serve && rem < 0)) { this.dir = { x: now.vx / sp, z: now.vz / sp }; }
    if (S && isGround && !S.half && this.dir && rem < 0.3) { const slow = this.ac ? -(this.ac.x * this.dir.x + this.ac.z * this.dir.z) : 0; if (slide) this.lunge = 'slide'; else if (!this.lunge && this.through && rem <= 0 && rem > -0.2 && slow > 4) { this.lunge = 'step'; this.through = false; } if (rem < -0.4 || rem < -0.28 && this.lunge === 'slide' && this.stS === S && this.st?.s < -0.3 || this.lunge && !slide && rem < -0.1 && slow < -5) this.lunge = null; } else this.lunge = null;
    const thru = S && this.through && !slide && sp > 2, skid = slide || this.lunge === 'slide'; { const to = this.lunge ? 0.66 : 0.82; this.cap = (this.cap ?? to) + clamp(to - (this.cap ?? to), -dt * 1.2, dt * 0.7); }
    // How much of the legs belongs to running. It hands over to the set-up steps a third of a second before contact.
    let want = serving || waitServe || !run || slide ? 0 : S && !thru ? (rem > 0 ? smooth(0.3, 0.42, rem) : smooth(0.24, 0.4, -rem)) : 1;
    this.lw += clamp(want - this.lw, -dt * 8, dt * 7); const lw = this.lw * this.lw * (3 - 2 * this.lw);
    // Upper body.
    const one = S && isGround && !S.half && this.info.bh === 1 && S.w === 'bh';
    let top, fr, fade = 0.2;
    if (serving) { top = c.serve; fr = M.serving.t * 30; fade = 0.3; }
    // The finish of a one-hander is held for a moment before the body comes back.
    else if (S) { top = S.clip.key; fr = S.half ? S.clip.hit + (t - S.hitT) * 30 * BLOCK : (t - S.t0) * 30;
      if (one) fr -= 30 * (/slice/.test(top) ? 0.07 : 0.17) * smooth(0.07, 0.36, -rem) * smooth(0.8, 0.45, -rem); fade = S.half ? 0.2 : rem > 0 ? 0.26 : 0.22; }
    else if (waitServe) { const k = D.clips[c.servewait], [, a = 0, b = k.n - 1] = k.info || []; this.sw = (this.sw ?? a) + dt * 30; if (this.sw > b) this.sw = a + (this.sw - b) % Math.max(1, b - a); top = c.servewait; fr = this.sw; fade = 0.4; }
    else if (M.phase === 'dead' && p.act === 'cheer' && p.cheer && M.phaseT > 0.35 && sp < 0.6) { top = c.cheer; fr = Math.min((M.phaseT - 0.35) * 30, D.clips[top].n - 1); fade = 0.35; }
    else if (this.lw > 0.5) { top = c.fwd; fr = this.phase; fade = 0.24; }
    else {
      top = M.phase === 'dead' ? c.wait : c.ret; const n = D.clips[top].loop; this.idle = ((this.idle || 0) + dt * 30) % n;
      fr = this.idle; fade = 0.3;
    }
    // Between shots of a rally the player waits taller, chest up and racket in front. The deep crouch is for returning serve.
    const rally = M.phase === 'rally' && top === c.ret; this.tall += clamp((rally ? 1 : 0) - this.tall, -dt * 6, dt * 6);
    const changed = top !== this.kTop, legsOnly = top === c.fwd, arms = this.ready(p, M, dt, S, mineNow);
    const mix = (back, q, p) => { // the wanted pose now, or one frame ago
      this.read(D.clips[top], fr - (legsOnly ? (back ? turns : 0) : back * 30 * (S && S.half ? BLOCK : 1)), q, p);
      if (rally && this.tall > 0) { this.read(D.clips[c.left], 0, this.t1, this.t2); for (let j = 1; j < this.B; j++) if (!this.leg[j]) qa.fromArray(q, j * 4).slerp(qb.fromArray(this.t1, j * 4), 0.7 * smooth(0, 1, this.tall)).toArray(q, j * 4); }
      if (this.lw > 0.01) { this.read(clip, this.phase - (back ? turns : 0), this.t1, this.t2, null); for (let j = 0; j < this.B; j++) if (this.leg[j]) qa.fromArray(q, j * 4).slerp(qb.fromArray(this.t1, j * 4), lw).toArray(q, j * 4); for (let n = 0; n < 3; n++) p[n] += (this.t2[n] - p[n]) * lw * (S || !legsOnly ? 0.8 : 1); }
      if (arms) this.prepare(arms, q, p);
    };
    if (changed) mix(dt, this.bq, this.bp); mix(0, this.q, this.p);
    this.kTop = top; this.kLeg = mv; this.settle(dt, changed, fade);
    // Turn the hips into the run. The chest stays half way, ready to hit.
    const turn = (serving || waitServe ? 0 : run ? clamp(ang, -2.3, 2.3) * smooth(1.2, 3.4, sp) : M.phase === 'dead' && sp > 0.5 ? ang * smooth(0.4, 1.1, sp) : back ? clamp(ang - Math.sign(ang) * Math.PI / 2, -1.25, 1.25) * smooth(1.2, 2.6, sp) : 0) * (S ? (thru ? 0.55 : rem > 0 ? smooth(0.14, 0.42, rem) : smooth(0.25, 0.5, -rem)) : 1);
    { const k = S && rem > 0 && rem < 0.4 ? 13.5 : run ? 11 : 8.5, a = (turn - this.yaw) * k * k - this.yawV * 2.1 * k; this.yawV += a * dt; this.yaw += this.yawV * dt; if (S && !thru && rem < 0.12 && rem > -0.1) { this.yaw *= Math.exp(-dt * 18); this.yawV *= Math.exp(-dt * 10); } }
    // Lean with acceleration, from the ground up.
    const acx = dt > 0 ? (now.vx - this.pv.x) / dt : 0, acz = dt > 0 ? (now.vz - this.pv.z) / dt : 0; this.pv.x = now.vx; this.pv.z = now.vz; { const k = 1 - Math.exp(-dt * 20), a = this.ac ||= { x: 0, z: 0 }; a.x += (clamp(acx, -14, 14) - a.x) * k; a.z += (clamp(acz, -14, 14) - a.z) * k; } const kl = 1 - Math.exp(-dt * 7), still = S && Math.abs(rem) < 0.16 ? 0.75 : 1;
    this.lean.x += (clamp(acx * 0.017 + now.vx * 0.008, -0.2, 0.2) * still - this.lean.x) * kl; this.lean.z += (clamp(acz * 0.017 + now.vz * 0.008, -0.2, 0.2) * still - this.lean.z) * kl;
    this.sl += clamp((slide ? isGround ? 0.1 : 0.05 : 0) - this.sl, -dt * 0.6, dt * 0.9); const yaw = this.yaw;
    root.position.set(now.x, 0, now.z); const face = (side > 0 ? Math.PI : 0) + yaw * this.mir, cy = Math.cos(face), sy = Math.sin(face);
    root.rotation.set((this.lean.z * cy + this.lean.x * sy), face, -(this.lean.x * cy - this.lean.z * sy)); root.updateMatrix(); root.matrixWorld.copy(root.matrix); mi.copy(root.matrix).invert();
    for (let j = 0; j < this.B; j++) this.L[j].fromArray(this.q, j * 4);
    // Split step: load the knees, leave the ground just before the opponent's contact, land wide and low just after it, then push off.
    this.breath += dt; let hop = 0, sink = 0, hopNow = false; const o = M.rival(me), due = M.serving && M.server !== me ? t + M.serving.c.hit / 30 - M.serving.t : o.swing && !o.swing.done && team(M.last) === team(me) ? o.swing.hitT : null, was_ = this.sT ?? 9;
    if (due !== null && due - t < 0.3 && due - t > 0) this.splitAt = due; else if (p.split > 0.3 && t - this.splitAt > 0.3) this.splitAt = t;
    const live = M.phase === 'rally' || (M.phase === 'serve' && M.server !== me), sT = this.sT = t - this.splitAt, free = !S || (S.done && rem < -0.3), low = (1 - 0.55 * smooth(2.2, 4.5, sp)) * (run ? 0.3 : 1);
    if (live && free && sT > -0.3 && sT < 0.42) {
      if (sT < -0.13) sink = Math.sin((sT + 0.3) / 0.17 * Math.PI) * 0.045 * low; else if (sT < 0.1) hop = Math.sin((sT + 0.13) / 0.23 * Math.PI) * 0.085 * low; else sink = Math.sin((sT - 0.1) / 0.32 * Math.PI) * 0.13 * low;
      hopNow = was_ < -0.13 && sT >= -0.13 && !run;
    }
    const wide = live && free ? smooth(-0.13, 0.05, sT) * smooth(0.55, 0.3, sT) : 0;
    const mine = rally_ && M.owes(me), loading = p.stroke && p.set > 0.12, feetOn = !live || slide || serving || S && !free ? 0 : mine ? (loading ? 0.3 : 1) : M.phase === 'serve' ? 0.6 : 0.8;
    this.light += clamp(feetOn - this.light, -dt * 7, dt * 5); const lightly = this.light * (1 - lw), sway = Math.sin(this.breath * 5.2);
    if (serving && M.serving.t > 0.15 && M.serving.t < 0.72) sink += Math.sin((M.serving.t - 0.15) / 0.57 * Math.PI) * 0.065; sink += this.sl; if (sp < 0.5 && !S) sink += Math.sin(this.breath * 2.1) * 0.006 + lightly * 0.012 * (1 + Math.sin(this.breath * 10.4));
    this.hop += clamp(hop - this.hop, -dt * 1.9, dt * 1.9); hop = this.hop; this.sink += clamp(sink - this.sink, -dt * 1.6, dt * 1.6); sink = this.sink; // never faster than legs can move the body
    // Contact: move the hips, then the arm, so the strings meet the real ball.
    let w = 0; this.fk();
    // One turn, not two: the run already turns the hips, and the recorded swing turns them again. The larger of the two counts, so the hips never go round past the run and the legs stride where the body goes.
    const head_ = (a, b) => { const l = this.P[a], r = this.P[b]; return Math.atan2(r.z - l.z, l.x - r.x); }, both = (c, y) => { const g = Math.sign(y) || 1, a = Math.max(0, c * g), b = Math.abs(y); return g * Math.max(0, (a + b - Math.sqrt((a - b) ** 2 + 0.02)) / 2); };
    this.pk = clamp((this.pk || 0) + (S && !S.serve || run && rally_ ? dt * 8 : -dt * 6), 0, 1);
    if (this.pk > 0 && Math.abs(yaw) > 0.01) { const a = -both(head_(this.J.L.leg[0], this.J.R.leg[0]), yaw) * this.pk; if (Math.abs(a) > 0.002) { this.spinG(0, new Q().setFromAxisAngle(UP, a)); this.spinG(this.J.sp[0], new Q().setFromAxisAngle(UP, -a)); } }
    const off = ve.set(0, 0, 0).clone();
    if (S && S.at && !S.serve) {
      const wide_ = S.at.y < S.clip.oy ? clamp((S.clip.oy - S.at.y) / 0.5, 0, 1) * 0.16 : 0; w = rem > 0 ? smooth(0.3 + wide_, 0, rem) : smooth(0.26 + wide_, 0, -rem); // the lower the ball, the earlier the trunk starts down and the later it comes up
      off.set(S.at.x - (S.hx ?? now.x) - S.clip.ox, S.at.y - S.clip.oy, S.at.z - (S.hz ?? now.z) - S.clip.oz); if (off.length() > 1.2) off.setLength(1.2);
      if (S.half && rem < 0) { w = smooth(0.5, 0.1, -rem); off.y += Math.min(0.75, -rem * 3); } // lift through a half volley, so the racket clears the ground
      this.pull = { x: off.x * 0.45, z: off.z * 0.45 }; off.set(off.x * f * this.mir, off.y, off.z * f).divideScalar(this.s); // model units, before the body turn
      if (yaw) off.applyAxisAngle(UP, -yaw);
    }
    // Low balls: on film (Alcaraz, Federer) the head stays near standing height at contact. The knees give a little, the trunk tilts and the racket drops; only a ball at the shins needs a real squat.
    const m = 1 / this.s, under = Math.max(0, -off.y), drop = S && S.half ? clamp(off.y * 0.85, -0.5 * m, 0.14 * m) : off.y > 0 ? Math.min(off.y * 0.6, 0.14 * m) : -Math.min(0.17 * under + 0.4 * Math.max(0, under - 0.7 * m), 0.36 * m), jump = Math.max(0, off.y - 0.32 * m) * 0.7; const hips = va.set(off.x * 0.45, drop, off.z * 0.45).multiplyScalar(w).clone(); hips.y += (hop - sink + 0.09 * this.tall * (1 - lw)) * m; hips.x -= sway * 0.018 * lightly * m;
    // Loading is a knee bend, not a kneel: the recorded swings dip far lower than the players do on film. Only a slide or a ball at the shins goes deep.
    { const ground = isGround, at = (this.P[this.J.L.leg[0]].y + this.P[this.J.R.leg[0]].y) / 2 + hips.y, to = ground ? (slide ? 0.66 : S.half ? 0.76 : 0.82) - (S.half ? 0.2 : 0.4) * Math.max(0, 0.42 - (S.at?.y ?? 1)) : rally_ ? 0.74 : 0.55; this.floor = (this.floor ?? to) + clamp(to - (this.floor ?? to), -dt * 1.2, dt * 1.2); const k = this.floor * this.s * 18.25 / 1.87 * m - at; if (k > 0) hips.y += k * 0.75; }
    // Which way the clip itself turns the hips: celebrations and the walk between points turn right round, and the feet have to come along.
    { const l = this.P[this.J.L.leg[0]], r_ = this.P[this.J.R.leg[0]], h = S && M.phase !== 'dead' || serving || waitServe ? 0 : Math.atan2(r_.z - l.z, l.x - r_.x), d = Math.atan2(Math.sin(h - (this.hd || 0)), Math.cos(h - (this.hd || 0))); this.hd = (this.hd || 0) + clamp(d, -dt * 9, dt * 9); }
    // Feet are measured before the hips move, so they stay put while the body goes down.
    const feet = {}, ax = { fx: Math.sin(face), fz: Math.cos(face), lx: Math.cos(face) * this.mir, lz: -Math.sin(face) * this.mir }, spot_ = (x, z, q) => ({ x: q.x + (ax.lx * x + ax.fx * z) * this.s, z: q.z + (ax.lz * x + ax.fz * z) * this.s });
    const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), gx = sp > 0.1 ? (lx * cy_ - lz * sy_) / sp : gait.dir[0], gz = sp > 0.1 ? (lx * sy_ + lz * cy_) / sp : gait.dir[1], long = clamp(sp / (gait.speed * rate), 0.45, 1.45);
    // The stance is chosen once for each ground stroke, from how the player is getting there.
    if (S && isGround && !S.half && rem > 0 && this.stS !== S) { this.stS = S; this.st = this.pickStance(p, S, rem, ax); this.stSl = null; }
    if (slide && S && isGround && this.st && this.stS === S && rem > 0.05 && !this.stSl) this.stSl = this.pickStance(p, S, rem, ax, true); // the slide goes in on the outside leg
    if (this.stSl && this.st && this.stS === S) { const u = 1 - Math.exp(-dt * 20), a = this.st, b = this.stSl; for (const k of ['s', 'turn', 'size', 'cx', 'cz']) a[k] += (b[k] - a[k]) * u; for (const k of ['L', 'R']) { a[k].x += (b[k].x - a[k].x) * u; a[k].z += (b[k].z - a[k].z) * u; } }
    const st = S && isGround && this.stS === S && !thru ? this.st : null, K = st ? rem > 0 ? smooth(0.5, 0.2, rem) : smooth(0.6, 0.3, -rem) : 0;
    for (const k of ['L', 'R']) { const leg = this.J[k].leg, F = feet[k] = { a: this.P[leg[2]].clone(), g: this.G[leg[2]].clone(), toe: this.P[this.J[k].toe].y, up: 0, pitch: 0 };
      // Running steps are stretched and turned to cover exactly the ground the body covers.
      if (lw > 0.01) { const o = lw * ((F.a.x - gait[k].x) * gait.dir[0] + (F.a.z - gait[k].z) * gait.dir[1]); { const x = o * gx * long, m = 0.2 / this.s; F.a.x += m * Math.tanh(x / m) - o * gait.dir[0]; } F.a.z += o * (gz * long - gait.dir[1]); { const m = 0.09 / this.s * smooth(1.5, 3.5, sp); F.a.x += lw * (gx * m + hips.x); F.a.z += lw * (gz * m + hips.z); } } // the feet run under the hips, also when those reach for the ball
      if (st && K > 0) { const x = F.a.x - st.cx, z = F.a.z - st.cz, a = -st.turn * K, k_ = 1 + (st.size - 1) * K; F.a.x = st.cx + (x * Math.cos(a) + z * Math.sin(a)) * k_; F.a.z = st.cz + (z * Math.cos(a) - x * Math.sin(a)) * k_; F.g.premultiply(qa.setFromAxisAngle(UP, a * 0.7)); } }
    // A stroke met on the move is braced: the feet stay where they were set to stop the body, through the hit and after it.
    if (S && isGround && rem < 0.3 && rem > 0.05) this.brace = !thru && !slide && !S.half && sp > 1 && sp < 4.8; else if (!S || rem > 0.3) this.brace = false; const brace = this.brace && !!st;
    // Steps own the feet except while running, serving, and through the hit itself.
    // A one-hander who stepped across stays sideways through the finish: feet planted, hips closed. Then the front foot pushes back.
    const hold = st && st.s < -0.3 && this.info.bh === 1 && S.w === 'bh' && !thru && rem < 0.06 && rem > -0.3; this.closed = clamp((this.closed || 0) + (hold ? dt * 8 : this.closed && this.over_ && rem > -0.75 && rem < 0 ? 0 : -dt * 5), 0, 1);
    const T = this.steps, own = hold || brace || this.lunge && st ? 1 : thru || serving || waitServe || top === c.cheer || (S && S.serve && rem > -0.42) || (S && !S.serve && !(rem > 0.03 || rem < -0.34) && !slide) ? 0 : S && !isGround && rem > -0.34 ? 0 : 1, pw = own * (this.lw > 0.55 ? 0 : 1);
    this.pl = clamp((this.pl ?? 0) + (pw ? dt * 9 : -dt * 9), 0, 1); if (S && rem <= 0.03 && rem > -0.1 && !slide && !brace && !this.lunge && !hold) this.pl = Math.min(this.pl, smooth(-0.1, 0.03, rem));
    if (!pw && this.pl < 0.5 || !this.ft) T.on = false; else if (pw && !T.on) T.take(this.ft.L, this.ft.R);
    if (T.on) {
      const go_ = Math.max(0, S ? rem : 0) * 0.75, run_ = sp * go_, q = P && far < run_ ? { x: P.x, z: P.z } : { x: now.x + now.vx * go_, z: now.z + now.vz * go_ }, set = st && (rem > (brace ? -0.16 : 0) || skid || this.lunge || hold) ? { first: st.first } : null; if (set) for (const k of ['L', 'R']) { set[k] = spot_(st[k].x, st[k].z, slide ? now : q);
        // The feet are set where they can stop the body: ahead of it in the direction it still moves, and under the reach for the ball.
        const b = sp > 0.1 ? Math.min(0.3, sp * 0.1) / sp : 0, r_ = S.at && this.pull ? Math.min(1, 0.3 / Math.max(0.01, Math.hypot(this.pull.x, this.pull.z))) : 0; if (this.lunge) { const e = this.dir, out = e.x * ax.lx + e.z * ax.lz > 0 ? 'L' : 'R', front = (k === out) !== (st.s < -0.3 && this.lunge === 'slide'), a = front ? 0.64 : -0.5, on = (this.lunge === 'step' ? 0.06 * sp : 0) + (this.pull ? clamp((this.pull.x * e.x + this.pull.z * e.z) * smooth(0.3, 0, Math.abs(rem)), -0.1, 0.25) : 0); set[k].x = now.x + e.x * (a + on); set[k].z = now.z + e.z * (a + on); if (front) set.lead = k; } else if (!slide) { set[k].x += now.vx * b + (r_ && this.pull.x * r_); set[k].z += now.vz * b + (r_ && this.pull.z * r_); } }
      if (set && this.lunge === 'step') set.first = set.lead;
      // Braking without a stroke: both feet down and sliding, one ahead of the other.
      const brake = skid && !set ? { first: 'L', L: spot_(0.17 / this.s, 0.3 / this.s, now), R: spot_(-0.17 / this.s, -0.3 / this.s, now) } : null, ch = Math.cos(this.hd), sh = Math.sin(this.hd), hx = { fx: ax.fx * ch + ax.lx * sh, fz: ax.fz * ch + ax.lz * sh, lx: ax.lx * ch - ax.fx * sh, lz: ax.lz * ch - ax.fz * sh };
      const al = Math.hypot(this.ac.x, this.ac.z), way = al > 0.5 && sp > 0.2 && M.phase !== 'dead' ? -(this.ac.x * now.vx + this.ac.z * now.vz) / al / sp : 0, push = Math.min(0.036, 0.32 / Math.max(0.01, al)) * Math.max(0, way); // feet get ahead of a body that is stopping
      T.tick(dt, { sx: -this.ac.x * push, sz: -this.ac.z * push, start: Math.max(0, -way) * clamp(al / 7, 0, 1), x: now.x + (set || !this.pull || !S ? 0 : this.pull.x * w * 0.8), z: now.z + (set || !this.pull || !S ? 0 : this.pull.z * w * 0.8), vx: now.vx, vz: now.vz, ...hx, w: M.phase === 'dead' && sp > 0.5 ? 0.11 : 0.29 + 0.22 * wide, mode: M.phase === 'dead' && sp > 0.5 ? 'walk' : mine && P && far < 0.9 ? 'adjust' : 'shuffle', light: lightly, hop: hopNow, hopSide: Math.sin(this.breath * 7), stance: set || brake, left: S ? this.lunge === 'step' ? 0.2 + rem : rem : 9, wide: this.lunge === 'step', skid, land: f => this.onStep?.(f.x, f.z, sp) });
    }
    this.p[0] += hips.x; this.p[1] += hips.y + jump * w; this.p[2] += hips.z; this.fk();
    if (st && K > 0 && Math.abs(st.turn) > 0.05) { const a = -st.turn * 0.4 * K * (rem > 0 ? smooth(0.34, 0.05, rem) : 1); this.spinG(0, new Q().setFromAxisAngle(UP, a)); this.spinG(this.J.sp[0], new Q().setFromAxisAngle(UP, -a)); } // hips follow the feet part of the way, the chest and the swing do not
    const lift = (hop * m + jump * w);
    // Chest and head.
    this.tk = (this.tk ?? 0.55) + clamp((S ? 0.92 : M.phase === 'dead' ? 0.2 : 0.5) - (this.tk ?? 0.55), -dt * 2.5, dt * 2.5); 
    // Unit turn: running to the hitting side, the shoulders go round with the hips and a little further, as soon as the stroke is known.
    const wing = S && !S.serve ? S.w : mineNow && P && !P.kind && this.preW > 0 ? P.c?.w || (/fore/.test(P.c?.key) ? 'fh' : 'bh') : null, with_ = wing && yaw * (wing === 'fh' ? -1 : 1) > 0.05 ? S ? (rem > 0 ? smooth(0.12, 0.4, rem) : 0) : 1 : 0; this.ut = (this.ut || 0) + clamp(with_ - (this.ut || 0), -dt * 5, dt * 5);
    const cs = this.ut > 0 ? head_(this.J.L.arm[0], this.J.R.arm[0]) : 0, tw = -yaw * this.tk * (1 - this.ut) + this.ut * (Math.sign(yaw) * 0.16 * Math.min(1, Math.abs(yaw)) * (S ? smooth(0.3, 0.7, rem) : 1) - both(cs, yaw)); if (Math.abs(tw) > 0.01) for (const j of this.J.sp) this.spinG(j, new Q().setFromAxisAngle(UP, clamp(tw, -1.5, 1.5) / 3));
    this.tip0 = w > 0.001 ? new V().fromArray(D.racketCentre).applyQuaternion(this.G[this.R]).add(this.P[this.R]) : null;
    // On the run and in a slide the trunk stays almost upright: any lean along the way of the body beyond a few degrees comes out at the waist.
    { const on = S && !S.serve && !(S.at?.y > 1.7) && this.dir && rem > -0.6 && (sp > 1 || this.lunge); this.upr = clamp((this.upr || 0) + (on ? dt * 6 : -dt * 5), 0, 1);
      if (this.upr > 0 && this.dir) { const v = va.copy(this.P[this.J.neck]).addScaledVector(this.P[this.J.L.leg[0]], -0.5).addScaledVector(this.P[this.J.R.leg[0]], -0.5), e = this.dir, x = e.x * ax.lx + e.z * ax.lz, z = e.x * ax.fx + e.z * ax.fz, a = Math.max(0, Math.atan2(v.x * x + v.z * z, v.y) + this.lean.x * e.x + this.lean.z * e.z - 0.07) * 0.8 * this.upr;
        if (a > 0.01) { const q = new Q().setFromAxisAngle(vb.set(-z, 0, x).normalize(), a / 2); this.spinG(this.J.sp[0], q.clone()); this.spinG(this.J.sp[1], q.clone()); } } }
    // The trunk tilts towards a low ball in one smooth move, planned from where the ball will be met.
    if (w > 0.001 && S && S.at && !S.half && off.y < 0) { const u = va.set(S.clip.ox * f * this.mir, 0, S.clip.oz * f).applyAxisAngle(UP, -yaw), l = Math.hypot(u.x, u.z); if (l > 0.1) { const a = Math.min(0.42, -off.y * this.s * 0.6) * w, q = new Q().setFromAxisAngle(vb.set(u.z / l, 0, -u.x / l), a / 3); for (const j of this.J.sp) this.spinG(j, q.clone()); } }
    if (w > 0.001) this.arm(off, w, hips, jump * w);
    if (this.info.bh === 1) this.finish(dt, one ? -rem : -1, one && /slice/.test(S.clip.key));
    this.gw += clamp((ball && !serving ? (M.phase === 'dead' ? 0.35 : 0.85) : 0) - this.gw, -dt * 3.5, dt * 3.5); if (ball) (this.eye ||= new V()).copy(ball); if (this.gw > 0 && this.eye) this.gaze(this.eye, dt, this.gw);
    this.feet(feet, dt, { hit: isGround && rem > -0.24 && rem < 0.1, lift, free: serving || (S && S.serve) || jump * w > 0.3, sp, hop, slide: slide || !!this.lunge, soon: S && !S.serve ? smooth(0.36, 0.2, rem) * smooth(-0.35, -0.2, rem) : 0, px: S && this.pull && !S.serve ? this.pull.x * w * 7 : 0, pz: S && this.pull && !S.serve ? this.pull.z * w * 7 : 0 });
    this.apply();
    this.dust = slide && clay;
  }
  arm(off, w, hips, up) {
    const J = this.J, c = this.D.racketCentre, tip = () => vb.fromArray(c).applyQuaternion(this.G[this.R]).add(this.P[this.R]);
    // Remember how the other hand holds the racket, so a two-handed grip stays closed.
    const inv = this.G[this.R].clone().invert(), hold = this.P[J.lh].clone().sub(this.P[this.R]).applyQuaternion(inv), hg = inv.clone().multiply(this.G[J.lh]), handle = Math.hypot(hold.x, hold.y), two = smooth(1.5, 0.9, handle) * (hold.z < 0.5 && hold.z > -5 ? 1 : 0);
    const to = (this.tip0 || tip()).clone().addScaledVector(off, w).sub(hips); to.y -= up; to.y += Math.min(0, 0);
    for (let n = 0; n < 12; n++) for (const [j, k] of [[J.R.arm[1], 0.45], [J.R.arm[0], 0.8], [J.sp[2], off.y < 0 ? 0.2 : 0.35]]) {
      const a = va.copy(tip()).sub(this.P[j]).normalize().clone(), b = vc.copy(to).sub(this.P[j]).normalize().clone(); qc.setFromUnitVectors(a, b); const r = new Q().copy(ID).slerp(qc, k); this.spinG(j, r);
    }
    if (two > 0.05) { const at = hold.applyQuaternion(this.G[this.R]).add(this.P[this.R]); this.reach(J.L.arm, at, two); this.setG(J.lh, this.G[J.lh].clone().slerp(this.G[this.R].clone().multiply(hg), two)); }
    this.miss = tip().distanceTo(to) * this.s;
    // The sleeve bones follow the upper arms.
    this.sleeves(['L', 'R']);
  }
  sleeves(ks) { const J = this.J;
    for (const k of ks) for (const j of [J[k].tw[0]]) { const arm = this.P[J[k].arm[1]].clone().sub(this.P[J[k].arm[0]]).normalize(), child = this.P[J[k].tw[1]].clone().sub(this.P[j]); if (child.lengthSq() > 0.01) { qc.setFromUnitVectors(child.normalize(), arm); if (qc.w > 0.7) this.spinG(j, qc.clone()); } }
  }
  // The end of a one-handed backhand, set against film of Federer (Melbourne 2017, same camera side as the game): the arm goes up long and
  // almost straight, hand above the head, in front of the shoulders and not behind them, and comes down only as the chest opens.
  finish(dt, r, slice) {
    const [a, b] = this.J.R.arm, to = r > 0.03 ? smooth(0.03, 0.15, r) * smooth(0.68, 0.36, r) : 0; this.fin = (this.fin || 0) + clamp(to - (this.fin || 0), -dt * 6, dt * 12); if (r > 0) { this.finUp = slice ? 0 : 0.8; this.finBack = slice ? 0.6 : 0.1; }
    if (this.fin < 0.002) return; const u = va.copy(this.P[b]).sub(this.P[a]).normalize().clone(), v = vb.copy(this.P[a]).sub(this.P[this.J.L.arm[0]]), d = Math.atan2(u.x, u.z) - Math.atan2(v.x, v.z), past = -Math.atan2(Math.sin(d), Math.cos(d)); // how far the arm is behind the line of the shoulders
    const el = Math.asin(clamp(u.y, -1, 1)), az = Math.atan2(u.x, u.z) + Math.max(0, past - this.finBack) * this.fin, up = el + Math.max(0, this.finUp - el) * this.fin * (this.finUp ? 1 : 0);
    this.spinG(a, new Q().setFromUnitVectors(u, new V(Math.sin(az) * Math.cos(up), Math.sin(up), Math.cos(az) * Math.cos(up)))); this.sleeves(['R']);
  }
  gaze(ball, dt, w) {
    const J = this.J, to = va.set(ball.x, ball.y, ball.z).applyMatrix4(mi).sub(this.P[J.head]).normalize(); this.look.lerp(to, 1 - Math.exp(-dt * 11)); if (this.look.lengthSq() < 0.01) this.look.copy(to);
    const aim = () => { const now = vb.copy(this.headFwd).applyQuaternion(this.G[J.head]).normalize(), dir = vc.copy(this.look).normalize(), a = Math.atan2(now.x, now.z), b = Math.atan2(dir.x, dir.z), dy = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return [a, dy, Math.asin(clamp(dir.y, -1, 1)) - Math.asin(clamp(now.y, -1, 1))]; };
    // A ball passing behind the player is let go, not followed round the other way.
    { const [, dy, dp] = aim(), k = 1 - Math.exp(-dt * 13); this.gy += (clamp(dy, -0.95, 0.95) * smooth(2.8, 1.7, Math.abs(dy)) - this.gy) * k; this.gp += (clamp(dp, -0.5, 0.55) - this.gp) * k; }
    for (const [j, k] of [[J.neck, 0.35], [J.head, 0.5]]) { const [a] = aim(), r = new Q().setFromAxisAngle(UP, this.gy * k * w), right = new V(-Math.cos(a), 0, Math.sin(a)); r.multiply(new Q().setFromAxisAngle(right, this.gp * k * w)); this.spinG(j, r); }
  }
  // Early preparation: once the player knows the stroke, the shoulders turn and the racket goes back while the legs still run.
  ready(p, M, dt, S, mine) {
    const P = p.plan, key = !S && mine && P && P.c && !P.kind ? P.c.key : null, left = P ? P.t - M.t : 9; if (key && key !== this.preK) { this.preK = key; this.preW = Math.min(this.preW || 0, 0.15); }
    this.preW = clamp((this.preW || 0) + (key && left < 1.25 ? dt * 4 : -dt * 6), 0, 0.72); if (S || !this.preK || this.preW < 0.01) { if (S) this.preW = 0; return null; }
    const c = this.D.clips[this.preK]; return c ? { c, f: Math.max(0, Math.round((c.info || [0])[0]) - 24), k: this.preW * this.preW * (3 - 2 * this.preW) } : null;
  }
  prepare({ c, f, k }, q, p) {
    this.read(c, f, this.t1, this.t2);
    for (let j = 1; j < this.B; j++) if (!this.leg[j] && j !== 1) qa.fromArray(q, j * 4).slerp(qb.fromArray(this.t1, j * 4), k).toArray(q, j * 4);
    for (let n = 0; n < 3; n++) p[this.R * 3 + n] += (this.t2[this.R * 3 + n] - p[this.R * 3 + n]) * k;
  }
  // Where the feet will be at contact: the stroke's own spots, turned to an open, neutral or closed stance.
  pickStance(p, S, rem, ax, slide) {
    const c = this.D.clips[S.clip.key], sv = this.L.map(q => q.clone()), sp = this.p.slice(); this.read(c, S.clip.hit, this.t1, this.t2); for (let j = 0; j < this.B; j++) this.L[j].fromArray(this.t1, j * 4); this.p.set(this.t2); this.fk();
    const l = this.P[this.J.L.leg[2]].clone(), r = this.P[this.J.R.leg[2]].clone(); this.p.set(sp); sv.forEach((q, j) => this.L[j].copy(q)); this.fk();
    const P = p.plan || p, dx = P.x - p.x, dz = P.z - p.z, lat = dx * ax.lx + dz * ax.lz, fh = S.w === 'fh', g = fh ? 1 : -1, h = Math.sin(S.hitT * 91.7) * 43758.5, rnd = h - Math.floor(h);
    const s = stanceFor({ id: this.info.id, wing: S.w, hands: this.info.bh, out: -lat * g, inn: dx * ax.fx + dz * ax.fz, speed: -(p.vx * ax.lx + p.vz * ax.lz) * g, r: rnd, need: S.need = slide ? S.need || 0 : -lat * g / Math.max(0.12, rem), slide });
    const now = Math.atan2(l.z - r.z, l.x - r.x), aim = stanceAngle(s) * g; let turn = Math.atan2(Math.sin(aim - now), Math.cos(aim - now)); turn = Math.sign(turn) * Math.max(0, Math.abs(turn) - 0.12); // close enough stays as recorded
    const span = Math.hypot(l.x - r.x, l.z - r.z), size = clamp((s > 0.6 ? 0.88 : 0.76) / this.s / Math.max(1, span), 0.9, 1.5), cx = (l.x + r.x) / 2, cz = (l.z + r.z) / 2, at = q => { const x = q.x - cx, z = q.z - cz; return { x: cx + (x * Math.cos(turn) - z * Math.sin(turn)) * size, z: cz + (z * Math.cos(turn) + x * Math.sin(turn)) * size }; };
    return { s, turn, size, cx, cz, L: at(l), R: at(r), first: fh ? 'R' : 'L' };
  }
  // Planted feet hold their spot on the court until the body has moved on.
  feet(F, dt, o) {
    const s = this.s, mw = this.root.matrixWorld, T = this.steps, pl = T.on ? this.pl * this.pl * (3 - 2 * this.pl) : 0, to_ = {}; this.ft ||= { L: { x: 0, z: 0, h: 0 }, R: { x: 0, z: 0, h: 0 } };
    for (const k of ['L', 'R']) {
      const st = this.foot[k], a = F[k].a, low = F[k].toe * s < 0.075 && a.y * s < 0.17, at = va.copy(a).applyMatrix4(mw).clone(), base = this.ankle * s; at.y = Math.max(a.y * s, 0.085) + o.lift * s;
      // Whenever a foot changes hands (planted, running, stepping) it keeps its place, height, angle and speed, and the difference fades.
      const raw = (st.raw ||= at.clone()), rv = vc.copy(at).sub(raw).divideScalar(Math.max(dt, 1e-3)).clone(), go = Math.hypot(st.at.x - at.x, st.at.z - at.z), g = F[k].g.clone(); raw.copy(at); if (dt < 0.004 || rv.length() > 14) rv.set(0, 0, 0);
      const let_go = () => { st.on = false; st.rel.copy(st.out).sub(at).addScaledVector(st.ov, dt); if (st.rel.length() > 0.7) st.rel.setLength(0.7); st.vel.copy(st.ov).sub(rv); if (st.vel.length() > 9) st.vel.setLength(9); st.turn.copy(st.og).multiply(qa.copy(g).invert()); if (st.turn.w < 0) st.turn.set(-st.turn.x, -st.turn.y, -st.turn.z, -st.turn.w); st.tw = 1; };
      if (!st.out) { Object.assign(st, { out: at.clone(), ov: new V(), og: g.clone(), vel: new V(), turn: new Q(), tw: 0, own: false }); }
      if (st.own && pl === 0) let_go();
      else if (st.on && (!low || o.free || pl > 0.5 || go > (o.hit ? 0.55 : o.sp > 2.8 ? 0.34 : 0.26))) let_go();
      else if (!st.on && pl === 0 && low && !o.free && (st.rel.lengthSq() < 0.0025 || o.sp < 2)) { st.on = true; st.at.copy(at).add(st.rel); }
      st.own = pl > 0;
      if (st.on) { at.x = st.at.x; at.z = st.at.z; st.rel.set(0, st.rel.y * Math.exp(-dt * 20), 0); at.y += st.rel.y; } else { const K = 17; va.copy(st.rel).multiplyScalar(-K * K).addScaledVector(st.vel, -2 * K); st.vel.addScaledVector(va, dt); st.rel.addScaledVector(st.vel, dt); at.add(st.rel); at.y = Math.max(at.y, 0.085); }
      if (st.tw > 0.01) { st.tw *= Math.exp(-dt * 12); g.premultiply(qa.copy(ID).slerp(st.turn, st.tw)); }
      if (pl > 0) { const q = T[k], y = base + q.h + Math.sin(q.pitch) * 0.13; at.x += (q.x - at.x) * pl; at.z += (q.z - at.z) * pl; at.y += (y - at.y) * pl; const v = va.set(0, 0, 1).applyQuaternion(qa.copy(this.flat[k]).invert()).applyQuaternion(F[k].g), sg = k === 'L' ? 1 : -1, hd = v.x * v.x + v.z * v.z > 0.09 ? clamp(Math.atan2(v.x, v.z) * sg, -0.4, 1.1) * sg : st.hd ?? sg * 0.3; st.hd = pl < 0.05 || st.hd === undefined ? hd : st.hd + clamp(hd - st.hd, -dt * 8, dt * 8); const w = qc.setFromAxisAngle(UP, st.hd).multiply(qb.setFromAxisAngle(SIDE, q.pitch)).multiply(this.flat[k]); g.slerp(w, pl); }
      if (dt >= 0.004) st.ov.copy(at).sub(st.out).divideScalar(dt); if (st.ov.length() > 9) st.ov.setLength(9); st.out.copy(at); st.og.copy(g);
      Object.assign(this.ft[k], { x: at.x, z: at.z, h: Math.max(0, at.y - base) }); to_[k] = { p: vb.copy(at).applyMatrix4(mi).clone(), g };
    }
    // Running, the foot that comes through folds up behind the knee: the two feet never pass each other side by side on the ground.
    { const e = { x: this.pv.x / Math.max(o.sp, 0.1), z: this.pv.z / Math.max(o.sp, 0.1) }, on = this.lw * smooth(1.4, 2.8, o.sp) * (1 - pl), L = this.foot.L, R = this.foot.R, gap = Math.hypot(L.out.x - R.out.x, L.out.z - R.out.z), v = (L.ov.x - R.ov.x) * e.x + (L.ov.z - R.ov.z) * e.z; this.fold ||= { L: 0, R: 0 };
      for (const [k, a, b, g] of [['L', L, R, 1], ['R', R, L, -1]]) { const up = on * smooth(0.6, 0.12, gap) * smooth(0.3, 1.5, v * g) * Math.max(0, 0.32 - (a.out.y - b.out.y)); this.fold[k] += clamp(up - this.fold[k], -dt * 2.2, dt * 2.6); if (this.fold[k] > 0.002) to_[k].p.y += this.fold[k] / s; } }
    // A moving body always has a foot near enough to hold it up: when both are left behind, the front one comes through; when both are far ahead, the back one stays under.
    { const v = this.pv, g = vb.set(v.x + o.px, 0, v.z + o.pz), on = smooth(0.4, 1.1, g.length()) * (o.free ? 0 : 1); this.sup ||= { L: 0, R: 0 }; const to = { L: 0, R: 0 };
      if (on > 0) { g.transformDirection(mi); this.supg = { x: g.x, z: g.z }; const hx = (this.P[this.J.L.leg[0]].x + this.P[this.J.R.leg[0]].x) / 2, hz = (this.P[this.J.L.leg[0]].z + this.P[this.J.R.leg[0]].z) / 2, al = k => ((to_[k].p.x - hx) * g.x + (to_[k].p.z - hz) * g.z) * s, a = al('L'), b = al('R'), lead = a > b ? 'L' : 'R', rear = a > b ? 'R' : 'L'; const out = -0.14 + 0.4 * Math.max(smooth(1, 2.6, Math.hypot(o.px, o.pz)), o.soon * smooth(0.6, 2, o.sp)) * (1 - this.lw) * (o.slide ? 0 : 1); if (Math.max(a, b) < out) to[lead] = (out + 0.02 - Math.max(a, b)) * on; if (Math.min(a, b) > 0.2) to[rear] = (0.18 - Math.min(a, b)) * on; if (!o.slide && this.lw < 0.3 && Math.max(a, b) > 0.64 && Math.min(a, b) > -0.3) to[lead] = (0.62 - Math.max(a, b)) * on; const back = o.slide ? 0.95 : 0.68; if (Math.min(a, b) < -back && Math.max(a, b) < 0.5) to[rear] = (-back - Math.min(a, b)) * on; }
      for (const k of ['L', 'R']) { const q = this.sup[k]; this.sup[k] += clamp(to[k] - q, -dt * 4, dt * 4); const u = this.sup[k]; if (Math.abs(u) > 0.002 && this.supg) { to_[k].p.x += this.supg.x * u / s; to_[k].p.z += this.supg.z * u / s; to_[k].p.y += Math.min(0.06, Math.abs(u) * 0.3) / s; const w = va.set(this.supg.x, 0, this.supg.z).transformDirection(mw); this.ft[k].x += w.x * u; this.ft[k].z += w.z * u; } } }
    // Two feet never share one spot: closer than a shoe's width, they are pushed apart, unless one is well above the other.
    { const hl = va.copy(this.P[this.J.L.leg[0]]).sub(this.P[this.J.R.leg[0]]), h = Math.hypot(hl.x, hl.z) || 1, a = to_.L.p, b = to_.R.p; let x = (a.x - b.x) * s, z = (a.z - b.z) * s; const d = Math.hypot(x, z), min = 0.17 * smooth(0.3, 0.1, Math.abs(a.y - b.y) * s), v = this.apart ||= { x: 0, z: 0 }; let tx = 0, tz = 0;
      if (d < min) { x += hl.x / h * 0.05; z += hl.z / h * 0.05; const n = Math.hypot(x, z) || 1; tx = x / n * (min - d) / 2; tz = z / n * (min - d) / 2; } const m = dt * 1.5; v.x += clamp(tx - v.x, -m, m); v.z += clamp(tz - v.z, -m, m); a.x += v.x / s; a.z += v.z / s; b.x -= v.x / s; b.z -= v.z / s; }
    // Feet that end up crossed turn the hips towards them, under a chest that stays with the ball.
    { const hl = va.copy(this.P[this.J.L.leg[0]]).sub(this.P[this.J.R.leg[0]]), h = Math.hypot(hl.x, hl.z) || 1, x = to_.L.p.x - to_.R.p.x, z = to_.L.p.z - to_.R.p.z, across = (x * hl.x + z * hl.z) / h, ahead = (z * hl.x - x * hl.z) / h, a_ = Math.atan2(ahead, across), a = this.closed > 0 && Math.abs(a_) > 2 && Math.abs(this.tw) > 0.3 ? -Math.sign(this.tw) * (a_ * this.tw > 0 ? 2 * Math.PI - Math.abs(a_) : Math.abs(a_)) : a_, over = -Math.sign(a) * Math.max(0, Math.abs(a) - 1.2) * smooth(0, 0.18, -across * s + 0.13);
      this.over_ = across * s < 0.05; const hr = 12 + 10 * smooth(0, 0.2, -across * s); // quicker while the feet are the wrong way round
      this.tw = (this.tw || 0) + clamp(clamp(over, -1.4 - this.closed, 1.4 + this.closed) - (this.tw || 0), -dt * hr, dt * hr); if (Math.abs(this.tw) > 0.005) { this.spinG(0, new Q().setFromAxisAngle(UP, this.tw)); this.spinG(this.J.sp[0], new Q().setFromAxisAngle(UP, -this.tw * (1 - 0.5 * this.closed))); } }
    // Lower the hips until both feet can be reached with the knees still bent: a wide stance is a low stance.
    let need = 0; for (const k of ['L', 'R']) { const leg = this.J[k].leg, h = this.P[leg[0]], q = to_[k].p, len = (this.P[leg[0]].distanceTo(this.P[leg[1]]) + this.P[leg[1]].distanceTo(this.P[leg[2]])) * (0.992 - 0.017 * pl), d2 = (h.x - q.x) ** 2 + (h.z - q.z) ** 2; need = Math.max(need, (h.y - q.y - Math.sqrt(Math.max(4, len * len - d2))) * (pl > 0.5 && T[k].sw ? 0.4 : 1)); }
{ const K = need > this.drop ? 24 : 16; this.dropV += ((need - this.drop) * K * K - 2 * K * this.dropV) * dt; this.drop = Math.max(0, this.drop + this.dropV * dt); if (!this.drop) this.dropV = 0; } if (this.drop > 0.01) { this.p[1] -= Math.min(this.drop, Math.max(0.12 / this.s, (this.P[this.J.L.leg[0]].y + this.P[this.J.R.leg[0]].y) / 2 - (this.cap ?? 0.82) / this.s)); this.fk(); }
    // A leg at full stretch drags its toe along the ground instead of hanging in the air.
    if (!o.free) for (const k of ['L', 'R']) { const leg = this.J[k].leg, h = this.P[leg[0]], q = to_[k].p, len = (this.P[leg[0]].distanceTo(this.P[leg[1]]) + this.P[leg[1]].distanceTo(this.P[leg[2]])) * 0.99, up = h.y - q.y - 0.05 / s, x = q.x - h.x, z = q.z - h.z, d = Math.hypot(x, z), far = Math.sqrt(Math.max(0, len * len - up * up)); if (up < len * 0.98 && d > far && q.y * s < 0.24) { const u = far / d; q.x = h.x + x * u; q.z = h.z + z * u; } }
    for (const k of ['L', 'R']) { const leg = this.J[k].leg; this.reach(leg, to_[k].p); this.untwist(k, to_[k].g, dt); const g = to_[k].g, was = this.foot[k].g; if (was) { const a = was.angleTo(g), m = dt * 22; if (a > m) g.slerp(was, 1 - m / a); was.copy(g); } else this.foot[k].g = g.clone(); this.setG(leg[2], g); } // no foot whips round faster than an ankle can
  }
  // An ankle turns about 25 degrees and no more. Beyond that the whole leg turns from the hip, and the foot gives way for the rest.
  untwist(k, g, dt) {
    const [a, b, c] = this.J[k].leg, f_ = this.foot[k];
    // Knees stay off the ground: a leg folded under a low body turns out from the hip instead of kneeling.
    { const A = this.P[a], n = va.copy(this.P[c]).sub(A).normalize().clone(), o = vb.copy(this.P[b]).sub(A), mid = o.dot(n), bend = o.addScaledVector(n, -mid).clone(), l = bend.length(), up = vc.copy(UP).addScaledVector(n, -n.y).clone(), uy = up.length(), y = A.y + n.y * mid; let q = 0;
      if (l > 0.3 && uy > 0.1 && this.P[c].y * this.s < 0.3) { up.normalize(); const phi = Math.acos(clamp(bend.dot(up) / l, -1, 1)), to = Math.acos(clamp((0.34 / this.s - y) / (l * uy), -1, 0.95)); if (phi > to) q = Math.min(1, phi - to) * Math.sign(vd.crossVectors(bend, up).dot(n)); }
      f_.up = (f_.up || 0) + clamp(q - (f_.up || 0), -dt * 7, dt * 7); if (Math.abs(f_.up) > 0.003) this.spinG(a, new Q().setFromAxisAngle(n, f_.up)); }
    const shin = this.P[c].clone().sub(this.P[b]).normalize(), fwd = (j, q, r) => { const v = r.set(0, 0, 1).applyQuaternion(qa.copy(this.bindG[k][j]).invert()).applyQuaternion(q); return v.addScaledVector(shin, -v.dot(shin)); };
    const toe = new V(0, 0, 1).applyQuaternion(qb.copy(this.bindG[k][1]).invert()).applyQuaternion(g), bend = Math.acos(clamp(toe.dot(shin), -1, 1)), give = clamp(bend, 0.55, 2.1) - bend;
    if (give) { const side = vc.crossVectors(shin, toe); if (side.lengthSq() > 0.001) g.premultiply(qa.setFromAxisAngle(side.normalize(), give)); } // the heel comes up when the shin leans far over the foot
    const kn = fwd(0, this.G[b], va), ft = fwd(1, g, vb); if (ft.length() < 0.25) return; const t = Math.atan2(vc.crossVectors(kn, ft).dot(shin), kn.dot(ft)), over = Math.sign(t) * Math.max(0, Math.abs(t) - 0.42), st = this.foot[k]; st.hip = (st.hip || 0) + clamp(clamp(over * 0.6, -0.45, 0.45) - (st.hip || 0), -dt * 4, dt * 4); const hip = st.hip; if (!over && Math.abs(hip) < 0.002) return;
    const line = this.P[c].clone().sub(this.P[a]).normalize(); this.spinG(a, new Q().setFromAxisAngle(line, hip)); g.premultiply(qa.setFromAxisAngle(shin, over && Math.sign(over) === Math.sign(over - hip) ? hip - over : 0));
  }
  handWorld(out) { this.root.updateMatrixWorld(); return this.bones[this.J.lh].getWorldPosition(out); }
}
