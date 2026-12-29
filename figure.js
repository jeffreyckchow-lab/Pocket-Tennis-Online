// Players: smoothed body mesh, skin and cloth shading, and a motion system.
// Motion = the player's own recorded clips, plus footwork that matches ground speed, planted feet,
// momentum lean, eyes on the ball, and a racket arm that reaches the real contact point.
import * as THREE from 'three';
import { BLOCK, GROUND } from './sim.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const UNIT = 18.25; // height of the model in its own units, from the sole of the shoe to the top of the head

// ---- headbands: the game's band covers the whole forehead, so it is cut to a real width above its lower edge
const BAND = { federer: 0.32, nadal: 0.44 }, LOW = [[-0.55, 17.17], [-0.21, 17.33], [0.17, 17.55], [0.72, 17.69], [1.2, 17.73], [1.7, 17.77]];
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
  if (info.id === 'federer' || info.id === 'nadal') for (let i = 0; i < P.length / 3; i++) if (T[i * 2] > 0.812 && T[i * 2 + 1] > 0.5 && T[i * 2 + 1] < 0.7 && P[i * 3 + 1] > 15) for (let n = 0; n < 3; n++) P[i * 3 + n] += N[i * 3 + n] * 0.045;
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
    const F = n => new Float32Array(n); this.q = F(B * 4); this.p = F(B * 3); this.oq = F(B * 4); this.op = F(B * 3); this.lq = F(B * 4); this.lp = F(B * 3); this.t1 = F(B * 4); this.t2 = F(B * 3);
    this.G = Array.from({ length: B }, () => new Q()); this.P = Array.from({ length: B }, () => new V()); this.L = Array.from({ length: B }, () => new Q());
    this.foot = { L: { on: false, at: new V(), rel: new V() }, R: { on: false, at: new V(), rel: new V() } };
    this.reset(); if (layer) this.root.traverse(o => o.layers.set(layer));
  }
  reset() { this.kLeg = this.kTop = null; this.age = 9; this.dur = 0.2; this.has = false; this.phase = 0; this.yaw = 0; this.yawV = 0; this.lean = { x: 0, z: 0 }; this.look = new V(0, 0, 1); this.lw = 0; this.dip = 0; this.sw = undefined; this.pv = { x: 0, z: 0 }; this.foot.L.on = this.foot.R.on = false; this.foot.L.rel.set(0, 0, 0); this.foot.R.rel.set(0, 0, 0); this.breath = Math.random() * 6; this.step = Math.random() * 6; this.light = 0; this.quick = 0; this.splitAt = -9; this.tall = 0; this.nudge = { L: { x: 0, z: 0, up: false }, R: { x: 0, z: 0, up: false } }; }
  free(scene) { scene.remove(this.root); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); this.racket.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }

  // Read a clip at a fractional frame into q and p arrays. A smooth cubic is used between frames so 30 fps motion plays cleanly at 60.
  read(c, f, q, p, only = null) {
    f = clamp(f, 0, c.n - 1); const a = Math.floor(f), b = Math.min(a + 1, c.n - 1), u = f - a, B = this.B, K = c.quat;
    for (let j = 0; j < B; j++) {
      if (only && !only[j]) continue; const i = (a * B + j) * 4, k = (b * B + j) * 4, o = j * 4;
      let x = K[i] + (K[k] - K[i]) * u, y = K[i + 1] + (K[k + 1] - K[i + 1]) * u, z = K[i + 2] + (K[k + 2] - K[i + 2]) * u, w = K[i + 3] + (K[k + 3] - K[i + 3]) * u; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
      q[o] = x * l; q[o + 1] = y * l; q[o + 2] = z * l; q[o + 3] = w * l; if (p) for (let n = 0; n < 3; n++) p[j * 3 + n] = c.off[j * 3 + n];
    }
    if (p) for (let n = 0; n < 3; n++) { p[n] = c.rootp[a * 3 + n] * (1 - u) + c.rootp[b * 3 + n] * u; p[this.R * 3 + n] = c.rpp[a * 3 + n] * (1 - u) + c.rpp[b * 3 + n] * u; }
  }
  // Clip changes keep the body's current position and let the difference fade, so nothing snaps or freezes.
  settle(dt, changed, dur) {
    const B = this.B;
    if (changed && this.has) {
      for (let j = 0; j < B; j++) { qa.fromArray(this.lq, j * 4); qb.fromArray(this.q, j * 4).invert(); qa.multiply(qb); if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w); qa.toArray(this.oq, j * 4); for (let n = 0; n < 3; n++) this.op[j * 3 + n] = this.lp[j * 3 + n] - this.p[j * 3 + n]; }
      this.age = 0; this.dur = dur;
    }
    this.age += changed ? 0 : dt; const t = Math.min(1, this.age / this.dur), k = 1 - t * t * t * (10 - 15 * t + 6 * t * t);
    if (k > 0.001) for (let j = 0; j < B; j++) { qa.copy(ID).slerp(qb.fromArray(this.oq, j * 4), k); qc.fromArray(this.q, j * 4); qa.multiply(qc).toArray(this.q, j * 4); for (let n = 0; n < 3; n++) this.p[j * 3 + n] += this.op[j * 3 + n] * k; }
    this.lq.set(this.q); this.lp.set(this.p); this.has = true;
  }
  // Skeleton maths in model space.
  fk(from = 0) { const D = this.D; for (let j = from; j < this.B; j++) { const p = D.parent[j]; va.fromArray(this.p, j * 3); if (p < 0) { this.G[j].copy(this.L[j]); this.P[j].copy(va); } else { this.G[j].multiplyQuaternions(this.G[p], this.L[j]); this.P[j].copy(va.applyQuaternion(this.G[p])).add(this.P[p]); } } }
  spinG(j, r) { const p = this.D.parent[j]; qa.multiplyQuaternions(r, this.G[j]); this.L[j].copy(p < 0 ? qa : qb.copy(this.G[p]).invert().multiply(qa)); this.fk(j); } // turn a joint by r in model space
  setG(j, g) { const p = this.D.parent[j]; this.L[j].copy(qb.copy(this.G[p]).invert().multiply(g)); this.fk(j); }
  // Bend a two-bone limb so its end reaches a target, keeping the way the knee or elbow points.
  reach([a, b, c], to, w = 1) {
    const A = this.P[a], Bp = this.P[b], C = this.P[c], l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(C), T = vd.copy(C).lerp(to, w).clone(), d = clamp(A.distanceTo(T), Math.abs(l1 - l2) + 0.05, (l1 + l2) * 0.998);
    const u = va.copy(A).sub(Bp).normalize().clone(), v = vb.copy(C).sub(Bp).normalize().clone(), now = Math.acos(clamp(u.dot(v), -1, 1)), want = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)), ax = vc.crossVectors(u, v); if (ax.lengthSq() < 1e-5) ax.set(1, 0, 0).applyQuaternion(this.G[0]); ax.normalize();
    this.spinG(b, qc.setFromAxisAngle(ax, want - now).clone()); const from = this.P[c].clone().sub(this.P[a]).normalize(), dir = T.sub(this.P[a]).normalize(); this.spinG(a, new Q().setFromUnitVectors(from, dir));
  }
  // Fixed pose, used by the menu and by people at the side of the court.
  pose(key, f, dt, fade = 0.2) { const ch = key !== this.kTop; this.read(this.D.clips[key], f, this.q, this.p); this.kTop = key; this.settle(dt, ch, fade); for (let j = 0; j < this.B; j++) this.L[j].fromArray(this.q, j * 4); this.apply(); }
  apply() { this.bones.forEach((b, j) => { b.quaternion.copy(this.L[j]); b.position.fromArray(this.p, j * 3); }); }
  save(o, i) { let n = i; for (let j = 0; j < this.B; j++) { const q = this.L[j]; o[n++] = q.x; o[n++] = q.y; o[n++] = q.z; o[n++] = q.w; } for (const j of [0, this.R]) for (let k = 0; k < 3; k++) o[n++] = this.p[j * 3 + k]; const r = this.root; o[n++] = r.position.x; o[n++] = r.position.y; o[n++] = r.position.z; o[n++] = r.rotation.x; o[n++] = r.rotation.y; o[n++] = r.rotation.z; return n; }
  load(a, b, u) { let n = 0; const m = k => a[k] + (b[k] - a[k]) * u; for (let j = 0; j < this.B; j++) { qa.set(a[n], a[n + 1], a[n + 2], a[n + 3]); qb.set(b[n], b[n + 1], b[n + 2], b[n + 3]); this.bones[j].quaternion.copy(qa.slerp(qb, u)); n += 4; } for (const j of [0, this.R]) { this.bones[j].position.set(m(n), m(n + 1), m(n + 2)); n += 3; } this.root.position.set(m(n), m(n + 1), m(n + 2)); let dy = b[n + 4] - a[n + 4]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.root.rotation.set(m(n + 3), a[n + 4] + dy * u, m(n + 5)); }

  // ---- live motion: choose clips from what the simulated player is doing, then adapt the body to the ball and the ground
  show(p, M, dt, ball) {
    const D = this.D, c = this.info.clips, t = M.t, side = p.side, f = -side, sp = Math.hypot(p.vx, p.vz), lx = p.vx * f * this.mir, lz = p.vz * f, me = M.p.indexOf(p), clay = M.court.surface === 'clay', root = this.root;
    const S = p.swing, isGround = !!(S && !S.serve && GROUND.test(S.clip.key)), serving = p.act === 'serve' && M.serving && M.server === me, waitServe = !serving && !S && M.phase === 'serve' && M.server === me, rem = S && !S.serve ? S.hitT - t : -9;
    // Footwork: side steps for short adjustments, a turned sprint to cover ground, back-pedal to give room.
    const ang = Math.atan2(lx, lz), was = this.kLeg; let mv; const slide = p.slide > 0;
    if (sp > (was === 'run' ? 2.5 : 3.3) && Math.abs(ang) < 2.2) mv = 'run'; else if (Math.abs(lx) > Math.abs(lz) * 0.8) mv = lx < 0 ? 'right' : 'left'; else mv = lz > 0 ? 'run' : 'back';
    // Going back quickly: turn side on and use long side steps, eyes still on the ball.
    const open = Math.abs(ang) > 1.95 && sp > (this.open ? 1.3 : 1.9); this.open = open; if (open) mv = ang > 0 ? 'left' : 'right';
    if (sp < 0.45) mv = was || 'left'; else if (was && was !== mv && this.hold > 0) mv = was; if (mv !== was) this.hold = 0.16; this.hold = (this.hold || 0) - dt;
    const clip = D.clips[c[mv === 'run' ? 'fwd' : mv]], rate = mv === 'run' ? clamp(sp / 4.7, 0.62, 1.45) : clamp(sp / 1.9, 0.7, 2.3); this.phase = (this.phase + dt * 30 * rate) % (clip.n - 1);
    // How much of the legs belongs to running. It returns to the stroke's own stance just before contact, and hands back to running after it.
    let want = serving || waitServe ? 0 : S ? (rem > 0 ? smooth(0.1, 0.34, rem) : smooth(0.16, 0.36, -rem)) * smooth(0.5, 1.6, sp) : smooth(0.35, 1.1, sp); if (slide) want *= 0.35;
    this.lw += clamp(want - this.lw, -dt * 5.6, dt * 5.6); const lw = this.lw * this.lw * (3 - 2 * this.lw);
    // Upper body.
    let top, fr, fade = 0.2;
    if (serving) { top = c.serve; fr = M.serving.t * 30; fade = 0.3; }
    else if (S) { top = S.clip.key; fr = S.half ? S.clip.hit + (t - S.hitT) * 30 * BLOCK : (t - S.t0) * 30; fade = S.half ? 0.2 : rem > 0 ? 0.26 : 0.22; }
    else if (waitServe) { const k = D.clips[c.servewait], [, a = 0, b = k.n - 1] = k.info || []; this.sw = (this.sw ?? a) + dt * 30; if (this.sw > b) this.sw = a + (this.sw - b) % Math.max(1, b - a); top = c.servewait; fr = this.sw; fade = 0.4; }
    else if (M.phase === 'dead' && p.act === 'cheer' && p.cheer && M.phaseT > 0.35 && sp < 0.6) { top = c.cheer; fr = Math.min((M.phaseT - 0.35) * 30, D.clips[top].n - 1); fade = 0.35; }
    else if (this.lw > 0.5) { top = c[mv === 'run' ? 'fwd' : mv]; fr = this.phase; fade = 0.24; }
    else {
      top = M.phase === 'dead' ? c.wait : c.ret; const k = D.clips[top], n = k.n - 1; this.idle ??= 0; if (this.idle > n) this.idle = 0;
      this.idle = (this.idle + dt * 30) % n;
      fr = this.idle; fade = 0.3;
    }
    // Between shots of a rally the player waits taller, chest up and racket in front. The deep crouch is for returning serve.
    const rally = M.phase === 'rally' && top === c.ret; this.tall += clamp((rally ? 1 : 0) - this.tall, -dt * 6, dt * 6);
    const changed = top !== this.kTop || mv !== was; this.read(D.clips[top], fr, this.q, this.p);
    if (rally) { this.read(D.clips[c.left], 0, this.t1, this.t2); for (let j = 1; j < this.B; j++) if (!this.leg[j]) qa.fromArray(this.q, j * 4).slerp(qb.fromArray(this.t1, j * 4), 0.7).toArray(this.q, j * 4); }
    if (this.lw > 0.01) { this.read(clip, this.phase, this.t1, this.t2, null); for (let j = 0; j < this.B; j++) if (this.leg[j]) { qa.fromArray(this.q, j * 4).slerp(qb.fromArray(this.t1, j * 4), lw).toArray(this.q, j * 4); } for (let n = 0; n < 3; n++) this.p[n] += (this.t2[n] - this.p[n]) * lw * (S || top !== c[mv === 'run' ? 'fwd' : mv] ? 0.8 : 1); }
    this.kTop = top; this.kLeg = mv; this.settle(dt, changed, fade);
    // Turn the hips into the run. The chest stays half way, ready to hit.
    const turn = (serving || waitServe ? 0 : mv === 'run' ? clamp(ang, -1.75, 1.75) * smooth(1.2, 3.4, sp) : open ? clamp(ang - Math.sign(ang) * Math.PI / 2, -1.25, 1.25) * smooth(1.2, 2.6, sp) : 0) * (S ? (rem > 0 ? smooth(0.14, 0.42, rem) : smooth(0.25, 0.5, -rem)) : 1);
    { const k = S && rem > 0 && rem < 0.4 ? 13.5 : 8.5, a = (turn - this.yaw) * k * k - this.yawV * 2.1 * k; this.yawV += a * dt; this.yaw += this.yawV * dt; if (S && rem < 0.12 && rem > -0.1) { this.yaw *= Math.exp(-dt * 18); this.yawV *= 0.85; } }
    // Lean with acceleration, from the ground up.
    const acx = dt > 0 ? (p.vx - this.pv.x) / dt : 0, acz = dt > 0 ? (p.vz - this.pv.z) / dt : 0; this.pv.x = p.vx; this.pv.z = p.vz; const kl = 1 - Math.exp(-dt * 7), still = S && Math.abs(rem) < 0.16 ? 0.4 : 1;
    this.lean.x += (clamp(acx * 0.017 + p.vx * 0.008, -0.2, 0.2) * still - this.lean.x) * kl; this.lean.z += (clamp(acz * 0.017 + p.vz * 0.008, -0.2, 0.2) * still - this.lean.z) * kl;
    root.position.set(p.x, 0, p.z); const face = (side > 0 ? Math.PI : 0) + this.yaw * this.mir, cy = Math.cos(face), sy = Math.sin(face);
    root.rotation.set((this.lean.z * cy + this.lean.x * sy), face, -(this.lean.x * cy - this.lean.z * sy)); root.updateMatrix(); root.matrixWorld.copy(root.matrix); mi.copy(root.matrix).invert();
    for (let j = 0; j < this.B; j++) this.L[j].fromArray(this.q, j * 4);
    // Split step: load the knees, leave the ground just before the opponent's contact, land wide just after it, then push off.
    this.breath += dt; let hop = 0, sink = 0, land = 0; const o = M.p[1 - me], due = M.serving && M.server !== me ? t + M.serving.c.hit / 30 - M.serving.t : o.swing && !o.swing.done && M.last === me ? o.swing.hitT : null;
    if (due !== null && due - t < 0.3 && due - t > 0) this.splitAt = due; else if (p.split > 0.3 && t - this.splitAt > 0.3) this.splitAt = t;
    const live = M.phase === 'rally' || (M.phase === 'serve' && M.server !== me), sT = t - this.splitAt, free = !S || (S.done && rem < -0.4);
    if (live && free && sT > -0.3 && sT < 0.36) {
      const k = 1 - 0.6 * smooth(2, 4.5, sp); if (sT < -0.13) sink = Math.sin((sT + 0.3) / 0.17 * Math.PI) * 0.035 * k; else if (sT < 0.12) hop = Math.sin((sT + 0.13) / 0.25 * Math.PI) * 0.1 * k; else sink = Math.sin((sT - 0.12) / 0.24 * Math.PI) * (0.075 + 0.05 * this.tall) * k;
      land = smooth(-0.1, 0.12, sT) * smooth(0.36, 0.2, sT) * k;
    }
    // Light feet: small alternating steps on the toes while waiting, quicker ones when lining up a shot. Still only when set and loading the stroke.
    const mine = M.phase === 'rally' && M.last !== me, loading = p.stroke && p.set > 0.12;
    const feetOn = !live || slide || serving ? 0 : S && !free ? (rem > 0 ? smooth(0.36, 0.52, rem) * (loading ? 0.25 : 0.8) : 0) : (sT > -0.2 && sT < 0.2 ? 0 : mine ? (loading ? 0.35 : 1) : M.phase === 'serve' ? 0.7 : 0.85);
    this.light += clamp(feetOn - this.light, -dt * 7, dt * 5); this.quick += clamp((mine ? 1 : 0) - this.quick, -dt * 4, dt * 6); const lightly = this.light * (1 - lw);
    this.step += dt * Math.PI * 2 * (1.95 + 0.65 * this.quick + 0.2 * Math.sin(this.breath * 1.3)); const beat = Math.sin(this.step);
    sink += lightly * (0.03 - 0.022 * Math.abs(beat));
    if (serving && M.serving.t > 0.15 && M.serving.t < 0.72) sink += Math.sin((M.serving.t - 0.15) / 0.57 * Math.PI) * 0.065; if (slide) sink += 0.1; if (sp < 0.5 && !S) sink += Math.sin(this.breath * 2.1) * 0.006;
    // Contact: move the hips, then the arm, so the strings meet the real ball.
    let w = 0; this.fk(); const off = ve.set(0, 0, 0).clone();
    if (S && S.at && !S.serve) {
      w = rem > 0 ? smooth(0.3, 0, rem) : smooth(0.26, 0, -rem);
      off.set(S.at.x - (S.hx ?? p.x) - S.clip.ox, S.at.y - S.clip.oy, S.at.z - (S.hz ?? p.z) - S.clip.oz); if (off.length() > 1.2) off.setLength(1.2);
      if (S.half && rem < 0) { w = smooth(0.5, 0.1, -rem); off.y += Math.min(0.75, -rem * 3); } // lift through a half volley, so the racket clears the ground
      off.set(off.x * f * this.mir, off.y, off.z * f).divideScalar(this.s); // model units, before the body turn
      if (this.yaw) off.applyAxisAngle(UP, -this.yaw);
    }
    const m = 1 / this.s, drop = clamp(off.y * (S && S.half ? 0.85 : 0.6), (S && S.half ? -0.5 : -0.4) * m, 0.14 * m), jump = Math.max(0, off.y - 0.32 * m) * 0.7; const hips = va.set(off.x * 0.45, drop, off.z * 0.45).multiplyScalar(w).clone(); hips.y += (hop - sink + 0.09 * this.tall * (1 - lw)) * m; hips.x -= beat * 0.022 * lightly * m;
    // Feet are measured before the hips move, so they stay put while the body goes down.
    // Stance: feet under the hips while bouncing, wide on landing from the split step.
    const span = Math.abs(this.P[this.J.L.leg[2]].x - this.P[this.J.R.leg[2]].x) * this.s, to_ = (a, b) => clamp(a / Math.max(0.2, span), 0.5, b); let wide = 1 + (to_(0.6, 1.1) - 1) * lightly * 0.85; wide += (to_(0.86, 1.6) - wide) * land * (1 - lw);
    const feet = {}; for (const k of ['L', 'R']) { const leg = this.J[k].leg; feet[k] = { a: this.P[leg[2]].clone(), g: this.G[leg[2]].clone(), toe: this.P[this.J[k].toe].y, up: 0, pitch: 0 }; const n = this.nudge[k], x = k === 'L' ? beat : -beat;
      // Each little step lands in a slightly different place.
      if (x > 0 !== n.up) { n.up = x > 0; if (n.up) { n.tx = (Math.random() - 0.5) * 0.1; n.tz = (Math.random() - 0.5) * 0.12; } } if (n.up) { const g = 1 - Math.exp(-dt * 14); n.x += ((n.tx || 0) - n.x) * g; n.z += ((n.tz || 0) - n.z) * g; }
      const F = feet[k], up = Math.max(0, x) * lightly; F.a.x = this.P[0].x + (F.a.x - this.P[0].x) * wide + n.x * lightly * m; F.a.z += n.z * lightly * m;
      F.up = up * (0.085 - 0.02 * this.quick); F.pitch = lightly * 0.16 + up * 0.35 + clamp(hop * 5, 0, 0.42); }
    this.p[0] += hips.x; this.p[1] += hips.y + jump * w; this.p[2] += hips.z; this.fk();
    const lift = (hop * m + jump * w);
    // Chest and head.
    const tw = -this.yaw * (S ? 0.92 : 0.55); if (Math.abs(tw) > 0.01) for (const j of this.J.sp) this.spinG(j, new Q().setFromAxisAngle(UP, clamp(tw, -1.5, 1.5) / 3));
    if (w > 0.001) this.arm(off, w, hips, jump * w);
    if (ball && !serving) this.gaze(ball, dt, M.phase === 'dead' ? 0.35 : 0.85);
    this.feet(feet, dt, { lift, free: serving || slide || hop > 0.004 || jump * w > 0.3, sp }); { // the slide opens the stance and lowers the body, eased in and out so nothing jumps
      const want = slide && isGround ? Math.min(1, p.slide / 0.12) : 0; this.open = (this.open || 0) + clamp(want - (this.open || 0), -dt * 7, dt * 10); if (isGround) this.openDir = (S.w === 'bh' ? -1 : 1) * this.mir;
      if (this.open > 0.001) { this.root.rotation.y += this.openDir * 0.22 * this.open; this.root.position.y -= 0.055 * this.open; }
    }
    this.apply();
    this.dust = slide && clay;
  }
  arm(off, w, hips, up) {
    const J = this.J, c = this.D.racketCentre, tip = () => vb.fromArray(c).applyQuaternion(this.G[this.R]).add(this.P[this.R]);
    // Remember how the other hand holds the racket, so a two-handed grip stays closed.
    const inv = this.G[this.R].clone().invert(), hold = this.P[J.lh].clone().sub(this.P[this.R]).applyQuaternion(inv), hg = inv.clone().multiply(this.G[J.lh]), handle = Math.hypot(hold.x, hold.y), two = smooth(1.5, 0.9, handle) * (hold.z < 0.5 && hold.z > -5 ? 1 : 0);
    const to = tip().clone().addScaledVector(off, w).sub(hips); to.y -= up; to.y += Math.min(0, 0);
    for (let n = 0; n < 8; n++) for (const [j, k] of [[J.R.arm[1], 0.45], [J.R.arm[0], 0.8], [J.sp[2], 0.35]]) {
      const a = va.copy(tip()).sub(this.P[j]).normalize().clone(), b = vc.copy(to).sub(this.P[j]).normalize().clone(); qc.setFromUnitVectors(a, b); const r = new Q().copy(ID).slerp(qc, k); this.spinG(j, r);
    }
    if (two > 0.05) { const at = hold.applyQuaternion(this.G[this.R]).add(this.P[this.R]); this.reach(J.L.arm, at, two); this.setG(J.lh, this.G[J.lh].clone().slerp(this.G[this.R].clone().multiply(hg), two)); }
    this.miss = tip().distanceTo(to) * this.s;
    // The sleeve bones follow the upper arms.
    for (const k of ['L', 'R']) for (const j of [J[k].tw[0]]) { const arm = this.P[J[k].arm[1]].clone().sub(this.P[J[k].arm[0]]).normalize(), child = this.P[J[k].tw[1]].clone().sub(this.P[j]); if (child.lengthSq() > 0.01) { qc.setFromUnitVectors(child.normalize(), arm); if (qc.w > 0.7) this.spinG(j, qc.clone()); } }
  }
  gaze(ball, dt, w) {
    const J = this.J, to = va.set(ball.x, ball.y, ball.z).applyMatrix4(mi).sub(this.P[J.head]).normalize(); this.look.lerp(to, 1 - Math.exp(-dt * 11)); if (this.look.lengthSq() < 0.01) this.look.copy(to);
    for (const [j, k] of [[J.neck, 0.4], [J.head, 0.75]]) {
      const now = vb.copy(this.headFwd).applyQuaternion(this.G[J.head]).normalize(), dir = vc.copy(this.look).normalize(), a = Math.atan2(now.x, now.z), b = Math.atan2(dir.x, dir.z); let dy = Math.atan2(Math.sin(b - a), Math.cos(b - a)); dy = clamp(dy, -0.95, 0.95); const dp = clamp(Math.asin(clamp(dir.y, -1, 1)) - Math.asin(clamp(now.y, -1, 1)), -0.5, 0.55);
      const r = new Q().setFromAxisAngle(UP, dy * k * w), right = new V(-Math.cos(a), 0, Math.sin(a)); r.multiply(new Q().setFromAxisAngle(right, dp * k * w)); this.spinG(j, r);
    }
  }
  // Planted feet hold their spot on the court until the body has moved on.
  feet(F, dt, o) {
    const s = this.s, mw = this.root.matrixWorld;
    for (const k of ['L', 'R']) {
      const st = this.foot[k], leg = this.J[k].leg, a = F[k].a, low = F[k].toe * s < 0.075 && a.y * s < 0.17 && F[k].up < 0.012, at = va.copy(a).applyMatrix4(mw).clone(); at.y = a.y * s;
      const go = Math.hypot(st.at.x - at.x, st.at.z - at.z);
      if (st.on && (!low || o.free || go > (o.sp > 2.8 ? 0.34 : 0.24))) { st.on = false; st.rel.set(st.at.x - at.x, 0, st.at.z - at.z); }
      else if (!st.on && low && !o.free && st.rel.lengthSq() < 0.0025) { st.on = true; st.at.copy(at); st.at.x += st.rel.x; st.at.z += st.rel.z; }
      if (st.on) { at.x = st.at.x; at.z = st.at.z; } else { st.rel.multiplyScalar(Math.exp(-dt * 15)); at.x += st.rel.x; at.z += st.rel.z; }
      at.y = Math.max(at.y, 0.085) + o.lift * s + F[k].up + Math.sin(F[k].pitch) * 0.13; const g = F[k].pitch > 0.001 ? new Q().setFromAxisAngle(SIDE, F[k].pitch).multiply(F[k].g) : F[k].g.clone(), to = vb.copy(at).applyMatrix4(mi).clone(); this.reach(leg, to); this.setG(leg[2], g);
    }
  }
  handWorld(out) { this.root.updateMatrixWorld(); return this.bones[this.J.lh].getWorldPosition(out); }
}
