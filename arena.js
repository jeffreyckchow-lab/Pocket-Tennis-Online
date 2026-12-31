// The four venues, built in 3D: court surface, net, stands, crowd, officials, sky and light.
import * as THREE from 'three';

const V = THREE.Vector3, col = h => new THREE.Color(h);
let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const HX = 11.9, HZ = 20.4, RAD = 2.2;

// Venue looks. Colours are the surfaces people know; signs carry the city's name only.
export const VENUES = {
  '01': { city: 'PARIS', kind: 0, in: '#c1602f', out: '#b95a2c', wall: '#0e4a35', sign: '#f3ead6', seat: '#7d8f5a', stand: '#b9ab93', roof: '#e9e4d8', crowd: ['#f4f1ea', '#e8dcc4', '#c9d3dc', '#23324a', '#d8a04a', '#b8433a', '#ffffff', '#8aa0b5'], sun: [-13, 20, 8], tint: '#fff1dc', kids: '#d9572b', judge: '#1d3a6b', chair: '#0e4a35', wind: 0.9 },
  '02': { city: 'LONDON', kind: 1, in: '#6b8a45', out: '#5f7d40', wall: '#0f3d2a', sign: '#e9e6da', seat: '#1d4a35', stand: '#6f7a70', roof: '#dfe4e2', crowd: ['#ffffff', '#f2efe6', '#dfe7ee', '#27324b', '#b9c7d6', '#d9b7c4', '#6f86a8', '#e8d9a8'], sun: [-11, 21, 9], tint: '#fff6e6', kids: '#1f2f5c', judge: '#23335f', chair: '#17543a', wind: 0.7 },
  '03': { city: 'MELBOURNE', kind: 2, in: '#2a6db0', out: '#5b9cc9', wall: '#0d4f96', sign: '#ffffff', seat: '#2a6fb0', stand: '#9aa6b2', roof: '#e8edf2', crowd: ['#ffffff', '#f5e14c', '#2e8bd0', '#1d2f55', '#e86a3a', '#d9e2ea', '#39a36b', '#f2b8a0'], sun: [-9, 23, 6], tint: '#fffaf0', kids: '#f08a2c', judge: '#17417c', chair: '#0c2f5c', wind: 1.2 },
  '04': { city: 'NEW YORK', kind: 2, in: '#2b5ca8', out: '#4a8560', wall: '#12264d', sign: '#ffffff', seat: '#27457c', stand: '#8b94a3', roof: '#cfd6df', crowd: ['#ffffff', '#1c2a48', '#c8d0da', '#b8343a', '#3e6db5', '#e9e2d2', '#4c4f57', '#e2b04a'], sun: [-12, 20, 5], tint: '#fff3e2', kids: '#2f6bd0', judge: '#1a2c55', chair: '#12264d', wind: 1.5 },
  '06': { city: 'INDIAN WELLS', kind: 2, in: '#453f86', out: '#5b8f52', wall: '#1c4031', sign: '#f1efe6', seat: '#35563f', stand: '#b3a28c', roof: '#ddd5c6', crowd: ['#ffffff', '#f3ead2', '#d8e2ea', '#2c3b52', '#e2b04a', '#c9574a', '#8fb0c9', '#e9c7c9'], sun: [-10, 24, 5], tint: '#fff4dc', kids: '#3f74b8', judge: '#22314a', chair: '#1c4031', wind: 1.1 },
  '10': { city: 'LAVER CUP', kind: 2, in: '#1d1f24', out: '#5a5b62', wall: '#101217', sign: '#ffffff', seat: '#24262c', stand: '#3a3c43', roof: '#2a2c32', crowd: ['#ffffff', '#2b4c9b', '#b8343a', '#c8ccd4', '#23262e', '#4c4f57', '#8a93a5', '#e2d8c8'], sun: [-9, 23, 6], tint: '#f4f7ff', kids: '#2a2c33', judge: '#1a1c22', chair: '#17191e', wind: 0, indoor: true },
  // Photo only: these three have no stadium of their own.
  '11': { city: 'PARIS', kind: 2, in: '#3f8068', out: '#4b4c57', wall: '#0d3b2a', sign: '#ffffff', seat: '#1c2a26', stand: '#4a4f58', roof: '#8a909a', crowd: ['#ffffff', '#23262e', '#c8ccd4', '#b8343a', '#4c4f57', '#2b4c9b', '#8a93a5', '#e2d8c8'], sun: [-9, 23, 6], tint: '#f4f7ff', kids: '#2a2c33', judge: '#1d2536', chair: '#0d3b2a', wind: 0, indoor: true },
  '12': { city: 'BEIJING', kind: 2, in: '#2f6ba8', out: '#2090f5', wall: '#2a2c38', sign: '#ffffff', seat: '#3a5f8f', stand: '#4a4f58', roof: '#8a909a', crowd: ['#ffffff', '#23262e', '#c8ccd4', '#b8343a', '#4c4f57', '#2b4c9b', '#8a93a5', '#e2d8c8'], sun: [-9, 23, 6], tint: '#fffaf2', kids: '#6db8e8', judge: '#1d2536', chair: '#5b5f63', wind: 0.9 },
  '13': { city: 'SHANGHAI', kind: 2, in: '#464a86', out: '#6f9a62', wall: '#1d5a2c', sign: '#ffffff', seat: '#2b4c9b', stand: '#4a4f58', roof: '#8a909a', crowd: ['#ffffff', '#23262e', '#c8ccd4', '#b8343a', '#4c4f57', '#2b4c9b', '#8a93a5', '#e2d8c8'], sun: [-9, 23, 6], tint: '#fff8ee', kids: '#3f8a7c', judge: '#1d2536', chair: '#3d7a48', wind: 0.5 },
};
export const TIMES = {
  day: { name: 'Day', sunI: 3.3, hemi: 1.5, sky: ['#2f74c4', '#9cc8ec', '#e4eef4'], ground: '#b7a58e', env: 0.7, exp: 0.98, glow: 0 },
  sunset: { name: 'Sunset', sunI: 3.4, hemi: 0.95, sky: ['#38588f', '#dba283', '#ffd9ad'], ground: '#a27a63', env: 0.5, exp: 1.0, glow: 0.5, sun: [-19, 10, 7], tint: '#ffc795' },
  night: { name: 'Night', sunI: 3.3, hemi: 0.42, sky: ['#04070f', '#0a1428', '#16233c'], ground: '#5b6470', env: 0.28, exp: 1.02, glow: 1, sun: [-10, 24, 10], tint: '#f1f6ff' },
};

// ---- tiling noise shared by the court, clothes and stands: r soft clouds, g fine grain, b streaks, a broad patches
let NZ = null;
export function noise() {
  if (NZ) return NZ; const n = 256, d = new Uint8Array(n * n * 4), lat = (s, k) => { const g = new Float32Array(k * k); for (let i = 0; i < k * k; i++) g[i] = rnd(); return (x, y) => { x *= k / n; y *= k / n; const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = t => t * t * (3 - 2 * t), G = (i, j) => g[((j % k + k) % k) * k + (i % k + k) % k]; return (G(a, b) * (1 - f(u)) + G(a + 1, b) * f(u)) * (1 - f(v)) + (G(a, b + 1) * (1 - f(u)) + G(a + 1, b + 1) * f(u)) * f(v); }; };
  const a = lat(1, 8), b = lat(2, 16), c = lat(3, 32), e = lat(4, 64), h = lat(5, 128), p = lat(6, 4), s = lat(7, 64);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = 255 * Math.min(1, (a(x, y) * 0.42 + b(x, y) * 0.28 + c(x, y) * 0.18 + e(x, y) * 0.12) * 1.5 - 0.25); d[i + 1] = 255 * (h(x, y) * 0.5 + rnd() * 0.5); d[i + 2] = 255 * (s(x, (y / 8)) * 0.7 + rnd() * 0.3); d[i + 3] = 255 * (p(x, y) * 0.65 + a(x, y) * 0.35); }
  NZ = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); NZ.wrapS = NZ.wrapT = THREE.RepeatWrapping; NZ.magFilter = THREE.LinearFilter; NZ.minFilter = THREE.LinearMipmapLinearFilter; NZ.generateMipmaps = true; NZ.anisotropy = 8; NZ.needsUpdate = true; return NZ;
}
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---- court surface: lines, wear and texture are worked out per pixel, so they stay crisp at any distance
function courtMaterial(v) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { nz: { value: noise() }, cIn: { value: col(v.in) }, cOut: { value: col(v.out) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; uniform sampler2D nz; uniform vec3 cIn, cOut; float gRough; vec2 gTilt;
float band(float d, float w, float aa) { return smoothstep(w + aa, w - aa, abs(d)); }`)
      .replace('#include <map_fragment>', `
vec2 P = vW.xz, A = abs(P); float ax = fwidth(P.x) * 0.7 + 1e-4, az = fwidth(P.y) * 0.7 + 1e-4;
vec4 n1 = texture2D(nz, P * 0.11), n2 = texture2D(nz, P * 0.9), n3 = texture2D(nz, P * vec2(3.1, 2.7)), n4 = texture2D(nz, P.yx * 0.031 + 0.37);
float inX = step(A.x, 5.51), inZ = step(A.y, 11.91), ln = 0.0;
ln = max(ln, band(A.y - 11.835, 0.05, az) * step(A.x, 5.485)); ln = max(ln, band(A.x - 5.46, 0.027, ax) * inZ); ln = max(ln, band(A.x - 4.09, 0.027, ax) * inZ);
ln = max(ln, band(A.y - 6.375, 0.027, az) * step(A.x, 4.115)); ln = max(ln, band(P.x, 0.027, ax) * step(A.y, 6.4)); ln = max(ln, band(P.x, 0.027, ax) * step(11.66, A.y) * inZ);
// Where players spend the match: behind each baseline, and a little at the service line.
float base = exp(-pow((A.y - 12.5) / 1.15, 2.0)) * exp(-pow(P.x / 4.3, 2.0)), mid = exp(-pow((A.y - 6.6) / 1.5, 2.0)) * exp(-pow(P.x / 2.2, 2.0)) * 0.3, wear = clamp(base + mid, 0.0, 1.0);
vec3 c;
${v.kind === 0 ? `
c = cIn * (0.9 + 0.2 * n1.r); c = mix(c, c * vec3(0.80, 0.74, 0.70), smoothstep(0.48, 0.85, n4.a) * 0.55); c = mix(c, vec3(0.62, 0.30, 0.16), smoothstep(0.3, 1.0, n2.r * 0.6 + n3.r * 0.4) * 0.28);
float broom = texture2D(nz, vec2(P.x * 1.9 + sin(P.y * 0.23) * 0.8, P.y * 0.09)).b; c *= 0.94 + 0.12 * broom; c *= 0.91 + 0.18 * n3.g;
float scuff = smoothstep(0.5, 0.9, texture2D(nz, P * vec2(1.3, 1.7) + 0.2).r * 0.7 + n3.r * 0.4) * wear; c = mix(c, c * vec3(0.78, 0.72, 0.68), scuff * 0.6); c = mix(c, vec3(0.62, 0.31, 0.17), wear * 0.30 * n3.r);
gTilt = (vec2(n3.g, n3.b) - 0.5) * 0.22 + (vec2(n2.r, n1.r) - 0.5) * 0.16; gRough = 0.96; ln *= 0.86 + 0.14 * smoothstep(0.3, 0.5, n3.r) - 0.12 * wear * n2.r;` : v.kind === 1 ? `
float st = smoothstep(-0.12, 0.12, sin(P.x * 3.14159 / 1.372 + 1.5708)); c = mix(cIn * vec3(0.88, 0.90, 0.84), cIn * vec3(1.14, 1.10, 1.08), st);
c *= 0.88 + 0.24 * n1.r; float blade = texture2D(nz, P * vec2(5.5, 2.4)).b; c *= 0.80 + 0.40 * blade; c *= 0.93 + 0.14 * n3.g; c = mix(c, c * vec3(1.12, 1.04, 0.8), smoothstep(0.5, 0.8, n4.a) * 0.5);
float w2 = clamp(wear * 1.9 - 0.9 * (1.0 - n2.r) - 0.55 * (1.0 - n3.r) - 0.25 * (1.0 - n1.r), 0.0, 1.0); c = mix(c, vec3(0.42, 0.33, 0.17) * (0.8 + 0.4 * n3.g), smoothstep(0.0, 0.9, w2) * 0.8);
gTilt = (vec2(blade, n3.g) - 0.5) * 0.35 + vec2(st - 0.5, 0.0) * 0.10; gRough = 0.88; ln *= 0.82 + 0.2 * blade;` : `
c = mix(cOut, cIn, smoothstep(5.51 + ax, 5.51 - ax, A.x) * smoothstep(11.91 + az, 11.91 - az, A.y)); c *= 0.95 + 0.10 * n1.r; c *= 0.96 + 0.08 * n3.g; c = mix(c, c * 1.16 + 0.012, wear * 0.4 * n2.r);
float mark = smoothstep(0.70, 0.78, texture2D(nz, P * vec2(1.7, 0.45) + 0.6).r) * wear; c *= 1.0 - mark * 0.12; gTilt = (vec2(n3.g, texture2D(nz, P * 7.0).g) - 0.5) * 0.07; gRough = 0.60 + 0.16 * n1.r;`}
c = mix(c, vec3(0.88, 0.89, 0.87), clamp(ln, 0.0, 1.0)); c *= 0.72 + 0.28 * smoothstep(0.0, 1.6, min(${HX.toFixed(1)} - A.x, ${HZ.toFixed(1)} - A.y));
diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gTilt.x, 0.0, gTilt.y, 0.0)).xyz * smoothstep(60.0, 8.0, length(vViewPosition)));');
  };
  m.customProgramCacheKey = () => 'court' + v.kind; return m;
}

// ---- net: a cloth that ripples where the ball hits it
const NET = { half: 6.4 }, netTop = x => 0.914 + (1.07 - 0.914) * Math.min(1, Math.abs(x) / 5.03);
const netWave = U => m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 hit, amp;').replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec4 wp = modelMatrix * vec4(position, 1.0); float d = length(vec2(wp.x - hit.x, (wp.y - hit.y) * 1.3)), t = hit.z; if (t >= 0.0 && t < 2.5) { float push = exp(-d * d * 3.2) * exp(-t * 5.0) * sin(min(t * 16.0, 1.5708)), ring = sin(d * 7.0 - t * 17.0) * exp(-d * 0.9) * exp(-t * 2.6) * smoothstep(0.0, 0.12, t); float hold = 0.35 + 0.65 * sin(clamp(wp.y / 1.05, 0.0, 1.0) * 2.7); transformed.z += (push * 1.0 + ring * 0.16) * amp.x * hold; } }`); }; m.customProgramCacheKey = () => 'net'; return m; };
function buildNet(S) {
  const g = S.group, U = S.netU = { hit: { value: new V(0, 0.6, -99) }, amp: { value: new V() } }, geo = new THREE.PlaneGeometry(NET.half * 2, 1, 96, 10); const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = p.getY(i) + 0.5; p.setY(i, 0.02 + k * (netTop(x) - 0.03)); uv.setXY(i, x / 0.045, p.getY(i) / 0.045); }
  const mesh = canvasTex(64, 64, (c, w) => { c.clearRect(0, 0, w, w); c.strokeStyle = '#0c0d0f'; c.lineWidth = 15; c.strokeRect(0, 0, w, w); }); mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping; mesh.anisotropy = 16;
  const wave = netWave(U);
  const cloth = new THREE.Mesh(geo, wave(new THREE.MeshStandardMaterial({ map: mesh, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }))); g.add(cloth);
  const strip = (h0, h1, z, thick = 0) => { const q = new THREE.PlaneGeometry(NET.half * 2, 1, 96, 1), a = q.attributes.position; for (let i = 0; i < a.count; i++) { const top = a.getY(i) > 0, x = a.getX(i); a.setY(i, top ? netTop(x) - h1 : netTop(x) - h0); } q.computeVertexNormals(); const m = new THREE.Mesh(q, wave(new THREE.MeshStandardMaterial({ color: 0xf6f6f2, side: THREE.DoubleSide, roughness: 0.85 }))); m.position.z = z; m.castShadow = true; m.receiveShadow = true; return m; };
  g.add(strip(0.062, 0, 0.012), strip(0.062, 0, -0.012));
  const std = (c, r = 0.6, mt = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt }), box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  box(0.05, 0.9, 0.034, std(0xf2f2ee), 0, 0.45, 0); const post = std(S.v.kind === 1 ? 0x7a5a34 : 0x16382c, 0.45, 0.2); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.1, 14), post); q.position.set(s * NET.half, 0.55, 0); q.castShadow = true; g.add(q); box(0.03, 1.07, 0.03, std(0xe9e7de), s * 5.03, 0.535, 0); }
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(NET.half * 2, 0.98), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); fill.position.y = 0.5; const sh = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 }); void sh; cloth.castShadow = false;
}

// ---- stands
const SEG = [22, 9, 13, 9, 22, 9, 13, 9]; // straight and corner pieces round the bowl
function ring(off) { // evenly described points round a rounded rectangle, `off` metres outside the court wall
  const cx = HX - RAD, cz = HZ - RAD, r = RAD + off, o = [], corner = (x, z, a0, n) => { for (let i = 0; i < n; i++) { const a = a0 + (Math.PI / 2) * i / n; o.push([x + Math.cos(a) * r, z + Math.sin(a) * r, -Math.cos(a), -Math.sin(a)]); } }, line = (x0, z0, x1, z1, nx, nz, n) => { for (let i = 0; i < n; i++) { const t = i / n; o.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx, nz]); } };
  line(cx + r, -cz, cx + r, cz, -1, 0, SEG[0]); corner(cx, cz, 0, SEG[1]); line(cx, cz + r, -cx, cz + r, 0, -1, SEG[2]); corner(-cx, cz, Math.PI / 2, SEG[3]); line(-cx - r, cz, -cx - r, -cz, 1, 0, SEG[4]); corner(-cx, -cz, Math.PI, SEG[5]); line(-cx, -cz - r, cx, -cz - r, 0, 1, SEG[6]); corner(cx, -cz, Math.PI * 1.5, SEG[7]); return o;
}
class Strips { // builds bands between two rings; the camera's end is kept apart so it can be hidden
  constructor() { this.a = { far: { p: [], c: [] }, near: { p: [], c: [] } }; }
  band(o0, y0, o1, y1, color, alt) { const A = ring(o0), B = ring(o1), n = A.length, c = col(color), c2 = alt ? col(alt) : c; for (let i = 0; i < n; i++) { const j = (i + 1) % n, z = (A[i][1] + A[j][1]) / 2, s = this.a[z > HZ - 0.5 ? 'near' : 'far'], k = alt && i % 10 === 4 ? c2 : c; const q = [[A[i], y0], [A[j], y0], [B[j], y1], [B[i], y1]].map(([e, y]) => [e[0], y, e[1]]); for (const t of [0, 1, 2, 0, 2, 3]) { s.p.push(...q[t]); s.c.push(k.r, k.g, k.b); } } }
  mesh(k, m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.a[k].p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.a[k].c, 3)); g.computeVertexNormals(); return new THREE.Mesh(g, m); }
}
// The west side sits in its own shade during the day, so the bowl gets depth without a second shadow map.
const shadeChunk = U => s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nvWp = (modelMatrix * q).xyz; }');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec2 shade;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float k = smoothstep(-1.0, 1.0, (vWp.x + 12.0) * 0.8 + 1.0 + (vWp.y - 2.0) * 0.25) ; float cut = mix(1.0, mix(0.10, 1.0, k), shade.x); reflectedLight.directDiffuse *= cut * (1.0 - shade.y * 0.62); reflectedLight.directSpecular *= cut * (1.0 - shade.y); reflectedLight.indirectDiffuse *= 0.55 + 0.45 * smoothstep(1.0, 9.0, vWp.y); }'); };

const TIER1 = { n: 15, y: 2.25, rise: 0.44, run: 0.86, off: 0.9 }, TIER2 = { n: 17, y: 13.2, rise: 0.58, run: 0.82, off: 12.2 };
function buildStands(S) {
  const v = S.v, g = S.group, U = S.shadeU = { shade: { value: new THREE.Vector2(1, 0) } }, B = new Strips(), mk = o => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = shadeChunk(U); m.customProgramCacheKey = () => 'stand'; return m; };
  const dark = col(v.stand).multiplyScalar(0.55).getStyle(), seatD = v.seat;
  B.band(0.12, 2.0, TIER1.off, 2.0, v.wall); B.band(TIER1.off, 2.0, TIER1.off, TIER1.y, dark);
  for (const T of [TIER1, TIER2]) for (let i = 0; i < T.n; i++) { const o = T.off + i * T.run, y = T.y + i * T.rise; B.band(o, y, o + T.run, y, dark, v.stand); B.band(o + T.run - 0.12, y, o + T.run - 0.12, y + T.rise + 0.34, seatD, v.stand); }
  const e1 = TIER1.off + TIER1.n * TIER1.run, y1 = TIER1.y + TIER1.n * TIER1.rise; B.band(e1, y1, e1, y1 + 0.6, dark); B.band(e1, y1 + 3.3, TIER2.off, 12.1, '#2a2e35'); B.band(TIER2.off, 12.1, TIER2.off, 13.2, v.wall);
  const e2 = TIER2.off + TIER2.n * TIER2.run, y2 = TIER2.y + TIER2.n * TIER2.rise; B.band(e2, y2, e2, y2 + 4.6, col(v.stand).multiplyScalar(0.7).getStyle()); B.band(e2 + 1, y2 + 4.6, e2 - 9.5, y2 + 5.6, v.roof); B.band(e2 - 9.5, y2 + 5.6, e2 - 9.5, y2 + 4.9, v.roof); B.band(e2 - 9.5, y2 + 4.9, e2 + 1, y2 + 4.0, '#59606a');
  const m = mk(); S.near = new THREE.Group(); g.add(S.near); g.add(B.mesh('far', m)); S.near.add(B.mesh('near', m));
  // Suites between the tiers, lit from inside at night.
  const suite = canvasTex(1024, 64, (c, w, h) => { c.fillStyle = '#10151c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { const x = i * 32; c.fillStyle = ['#3b4a5c', '#465666', '#2e3a48', '#6d6250'][rnd() * 4 | 0]; c.fillRect(x + 2, 8, 28, 44); c.fillStyle = '#0d1218aa'; for (let k = 0; k < 4; k++) c.fillRect(x + 4 + rnd() * 20, 30 + rnd() * 6, 4, 22); } c.fillStyle = '#d5d9dd'; c.fillRect(0, 0, w, 5); }); suite.wrapS = THREE.RepeatWrapping;
  const wrap = (o, y0, y1, tex, rep, mat) => { const A = ring(o), n = A.length, parts = { far: [[], []], near: [[], []] }; let L = 0; for (let i = 0; i < n; i++) { const a = A[i], b = A[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = (a[1] + b[1]) / 2 > HZ - 0.5 ? 'near' : 'far', [p, t] = parts[k], u0 = L / rep, u1 = (L + l) / rep; L += l; p.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]); t.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1); } for (const k in parts) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(parts[k][0], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(parts[k][1], 2)); q.computeVertexNormals(); (k === 'near' ? S.near : g).add(new THREE.Mesh(q, mat)); } };
  S.suite = new THREE.MeshStandardMaterial({ map: suite, emissiveMap: suite, emissive: 0xffe2b0, emissiveIntensity: 0, roughness: 0.4, side: THREE.DoubleSide }); wrap(e1 + 0.05, y1 + 0.6, y1 + 3.3, suite, 24, S.suite);
  const led = canvasTex(2048, 64, (c, w, h) => { c.fillStyle = v.wall; c.fillRect(0, 0, w, h); c.fillStyle = v.sign; c.font = '700 44px "Barlow Condensed", "Avenir Next Condensed", sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center'; for (let i = 0; i < 4; i++) c.fillText(v.city, 256 + i * 512, h / 2 + 2); }); led.wrapS = THREE.RepeatWrapping;
  S.led = new THREE.MeshStandardMaterial({ map: led, emissiveMap: led, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.5, side: THREE.DoubleSide }); S.ledTex = led; wrap(TIER2.off - 0.04, 12.15, 13.1, led, 34, S.led);
  // The wall round the court, with the city's name.
  const wall = canvasTex(2048, 256, (c, w, h) => { c.fillStyle = v.wall; c.fillRect(0, 0, w, h); const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffffff18'); q.addColorStop(1, '#00000048'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = '#00000030'; for (let i = 0; i < 9; i++) c.fillRect(i * 256 - 1, 0, 2, h); c.fillStyle = v.sign; c.fillRect(0, 0, w, 6); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 118px "Barlow Condensed", "Avenir Next Condensed", sans-serif'; c.letterSpacing = '10px'; c.fillText(v.city, w / 2, h * 0.45); });
  const wm = new THREE.MeshStandardMaterial({ map: wall, roughness: 0.75 }), flat = new THREE.MeshStandardMaterial({ color: v.wall, roughness: 0.75, side: THREE.DoubleSide }), W = (len, x, z, ry, near) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.02), wm); q.position.set(x, 1.01, z); q.rotation.y = ry; q.receiveShadow = true; (near ? S.near : g).add(q); };
  const cx = (HX - RAD) * 2, cz = (HZ - RAD); W(cx, 0, -HZ, 0); W(cx, 0, HZ, Math.PI, true); for (const s of [-1, 1]) for (const z of [-1, 1]) W(cz, s * HX, z * cz / 2, -s * Math.PI / 2);
  for (const [x, z, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(RAD, RAD, 2.02, 12, 1, true, Math.PI / 2 - (a + 1) * Math.PI / 2, Math.PI / 2), flat); q.position.set(x * (HX - RAD), 1.01, z * (HZ - RAD)); (z > 0 ? S.near : g).add(q); }
  // Floodlights under the roof edge.
  S.lamps = new THREE.Group(); g.add(S.lamps); const lm = S.lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), glow = canvasTex(64, 64, (c, w) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#ffffffff'); q.addColorStop(0.18, '#e6f0ffb0'); q.addColorStop(0.5, '#a9c8ff30'); q.addColorStop(1, '#0000'); c.fillStyle = q; c.fillRect(0, 0, w, w); }); S.glowMat = new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  const R = ring(e2 - 9.6); for (let i = 3; i < R.length; i += 8) { const [x, z, nx, nz] = R[i], b = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 0.2), lm); b.position.set(x + nx * 0.2, y2 + 4.7, z + nz * 0.2); b.lookAt(0, 0, 0); S.lamps.add(b); const sp = new THREE.Sprite(S.glowMat); sp.position.copy(b.position).addScaledVector(new V(nx, -0.3, nz), 0.4); sp.scale.setScalar(9); S.lamps.add(sp); }
}

// ---- crowd: thousands of small figures in one draw call. They follow the ball with their heads and clap.
function person(full) {
  const p = [], n = [], part = [], ix = []; const push = (g, k, m) => { if (m) g.applyMatrix4(m); if (g.index) g = g.toNonIndexed(); const a = g.attributes.position, b = g.attributes.normal; for (let i = 0; i < a.count; i++) { p.push(a.getX(i), a.getY(i), a.getZ(i)); n.push(b.getX(i), b.getY(i), b.getZ(i)); part.push(k); } }, T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const t = new THREE.CylinderGeometry(0.235, 0.2, 0.58, full ? 7 : 5, 1, false); t.scale(1, 1, 0.62); push(t, 0, T(0, 0.62, 0)); push(new THREE.IcosahedronGeometry(0.125, full ? 1 : 0), 1, T(0, 1.05, 0.01));
  if (full) { const l = new THREE.BoxGeometry(0.34, 0.13, 0.42); push(l, 3, T(0, 0.4, 0.2)); for (const s of [-1, 1]) { const a = new THREE.BoxGeometry(0.075, 0.075, 0.36); push(a, s < 0 ? 4 : 5, T(s * 0.17, 0.62, 0.2)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); void ix; return g;
}
function buildCrowd(S, density) {
  const U = S.crowdU = { ...S.shadeU, time: { value: 0 }, clap: { value: 0 }, eye: { value: new V() } }, m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = s => { shadeChunk(U)(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; attribute vec4 who; uniform float time, clap; uniform vec3 eye; varying vec3 vTone;').replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float hy = 0.0; if (part > 0.5 && part < 1.5) { vec3 d = eye - instanceMatrix[3].xyz; hy = clamp(atan(dot(d, instanceMatrix[0].xyz), dot(d, instanceMatrix[2].xyz)), -1.1, 1.1) * (0.7 + 0.3 * who.y); float c0 = cos(hy), s0 = sin(hy); objectNormal.xz = mat2(c0, -s0, s0, c0) * objectNormal.xz; }`).replace('#include <begin_vertex>', `#include <begin_vertex>
vTone = vec3(1.0); float ph = who.x * 6.28, me = clamp(clap * 1.6 - who.y * 0.6, 0.0, 1.0);
if (part > 0.5 && part < 1.5) { float c0 = cos(hy), s0 = sin(hy); vec3 h = transformed - vec3(0.0, 1.05, 0.0); float hair = step(0.0, h.y * 0.9 - h.z * 0.55 - 0.005); vTone = mix(mix(vec3(0.76, 0.58, 0.49), vec3(0.45, 0.31, 0.25), step(0.72, who.z)), who.z < 0.18 ? vec3(0.72, 0.68, 0.62) : who.z < 0.36 ? vec3(0.55, 0.38, 0.18) : vec3(0.07, 0.05, 0.045), hair); if (who.w > 0.8) vTone = mix(vTone, vec3(0.92), hair); h.xz = mat2(c0, -s0, s0, c0) * h.xz; transformed = h + vec3(0.0, 1.05, 0.0); }
if (part > 2.5 && part < 3.5) vTone = vec3(0.16, 0.18, 0.24);
if (part > 3.5) { float sg = part < 4.5 ? -1.0 : 1.0, open = 0.5 + 0.5 * sin(time * (15.0 + who.x * 6.0) + ph); transformed.y += me * (0.16 + 0.12 * who.y) * smoothstep(0.1, 0.4, transformed.z); transformed.x -= sg * me * smoothstep(0.05, 0.38, transformed.z) * (0.17 - 0.12 * open); if (transformed.z > 0.3) vTone = vec3(0.76, 0.58, 0.49); }
transformed.y += sin(time * 0.9 + ph) * 0.006 + me * step(0.72, who.w + clap * 0.2) * 0.32 + me * abs(sin(time * 5.0 + ph)) * 0.03; transformed.x += sin(time * 0.6 + ph * 3.0) * 0.012;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vTone.x < 0.995 || vTone.y < 0.995) diffuseColor.rgb = vTone * vTone;'); };
  m.customProgramCacheKey = () => 'crowd';
  const pal = S.v.crowd.map(col), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new V(0, 1, 0), spots = { lowF: [], lowN: [], hiF: [], hiN: [] }; S.fans = [];
  for (const [T, name] of [[TIER1, 'low'], [TIER2, 'hi']]) for (let r = 0; r < T.n; r++) {
    const o = T.off + r * T.run + 0.42, R = ring(o), y = T.y + r * T.rise; for (let i = 0; i < R.length; i++) { if (i % 10 === 4) continue; const a = R[i], b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(l / 0.5)); for (let k = 0; k < n; k++) { if (rnd() > density) continue; const u = (k + 0.5 + (r % 2 ? 0.24 : -0.24) + (rnd() - 0.5) * 0.3) / n, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, nx = a[2] + (b[2] - a[2]) * u, nz = a[3] + (b[3] - a[3]) * u; spots[name + (z > HZ - 0.5 ? 'N' : 'F')].push([x, y, z, Math.atan2(nx, nz)]); } }
  }
  const geo = { low: person(true), hi: person(false) };
  for (const k in spots) { const l = spots[k]; if (!l.length) continue; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } const g = geo[k.slice(0, -1)].clone(), who = new Float32Array(l.length * 4), im = new THREE.InstancedMesh(g, m, l.length); l.forEach(([x, y, z, a], i) => { const s = 0.94 + rnd() * 0.14; M4.compose(new V(x, y - 0.08 + rnd() * 0.05, z), q.setFromAxisAngle(UP, a + (rnd() - 0.5) * 0.3), new V(s, s, s)); im.setMatrixAt(i, M4); im.setColorAt(i, pal[Math.min(pal.length - 1, Math.floor(rnd() ** 1.25 * pal.length))].clone().lerp(new THREE.Color('#5b6068'), 0.12 + rnd() * 0.4).multiplyScalar(0.55 + rnd() * 0.4)); for (let n = 0; n < 4; n++) who[i * 4 + n] = rnd(); }); g.setAttribute('who', new THREE.InstancedBufferAttribute(who, 4)); im.frustumCulled = false; (k.endsWith('N') ? S.near : S.group).add(im); S.fans.push(im); }
}

function buildMarks(S) {
  const g = S.group, v = S.v;
  // Marks left by the ball and by sliding feet.
  const spot = canvasTex(64, 64, (c, w) => { const q = c.createRadialGradient(32, 32, 4, 32, 32, 31); q.addColorStop(0, '#fff'); q.addColorStop(0.62, '#ffffffc8'); q.addColorStop(1, '#fff0'); c.fillStyle = q; c.fillRect(0, 0, w, w); });
  S.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, opacity: v.kind === 0 ? 0.42 : v.kind === 1 ? 0.16 : 0.15, color: v.kind === 0 ? 0x5a2411 : v.kind === 1 ? 0x3a3a16 : 0x0d1c30, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 260); S.marks.frustumCulled = false; const z0 = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 260; i++) S.marks.setMatrixAt(i, z0); S.marks.position.y = 0.004; S.markN = 0; g.add(S.marks);
}

// ---- things at the side of the court
function buildSide(S) {
  const g = S.group, v = S.v, M = (c, r = 0.7, mt = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt }), box = (w, h, d, m, x, y, z, ry = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  const wood = M(v.chair, 0.55), pale = M('#e8e6df', 0.6), dark = M('#1b1f26', 0.6), X = 8.9;
  // Umpire's chair.
  for (const z of [-0.42, 0.42]) { box(0.07, 1.95, 0.07, wood, X - 0.38, 0.97, z).rotation.z = -0.08; box(0.07, 1.95, 0.07, wood, X + 0.5, 0.97, z).rotation.z = 0.16; } for (let i = 1; i < 5; i++) box(0.12, 0.05, 0.8, wood, X - 0.44 + i * 0.03, i * 0.36, 0); box(0.75, 0.08, 0.95, wood, X, 1.92, 0); box(0.08, 0.8, 0.95, wood, X + 0.4, 2.3, 0); for (const z of [-0.5, 0.5]) box(0.6, 0.06, 0.08, wood, X, 2.22, z); box(0.2, 0.3, 0.5, wood, X - 0.45, 2.05, 0); S.chair = { x: X + 0.05, y: 1.92, z: 0 };
  // Players' benches, bags, towels, bottles and drinks boxes.
  for (const s of [-1, 1]) { box(0.5, 0.07, 1.7, pale, X + 0.6, 0.45, s * 2.9); box(0.06, 0.5, 1.7, pale, X + 0.85, 0.75, s * 2.9); for (const k of [-0.7, 0.7]) box(0.45, 0.42, 0.07, dark, X + 0.6, 0.21, s * 2.9 + k); const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.62, 4, 10), M(s < 0 ? '#c23a34' : '#24406f', 0.8)); bag.rotation.x = Math.PI / 2; bag.position.set(X + 0.1, 0.22, s * 4.3); bag.castShadow = true; g.add(bag); box(0.4, 0.03, 0.6, M(S.v.kind === 1 ? '#3b2a63' : '#f2f2ee', 1), X + 0.6, 0.5, s * 2.4); box(0.62, 0.7, 0.62, M(v.wall, 0.6), X + 0.7, 0.35, s * 1.55); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), M(['#dfeaf2', '#e8a13a', '#7fc4e8'][i], 0.25)); b.position.set(X + 0.55 + i * 0.12, 0.82, s * 1.55); g.add(b); } }
  // Two result boards on the back wall, redrawn as the match goes on.
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192; S.boardCv = cv; S.boardTex = new THREE.CanvasTexture(cv); S.boardTex.colorSpace = THREE.SRGBColorSpace; const bm = new THREE.MeshBasicMaterial({ map: S.boardTex, toneMapped: false, color: 0xd8d8d8 });
  for (const s of [-1, 1]) { box(2.7, 1.12, 0.16, dark, s * 7.75, 1.2, -HZ + 0.22); const q = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 0.96), bm); q.position.set(s * 7.75, 1.2, -HZ + 0.31); g.add(q); }
  buildMarks(S);
}

function sky(t, sun) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: col(t.sky[0]) }, b: { value: col(t.sky[1]) }, c: { value: col(t.sky[2]) }, nz: { value: noise() }, sun: { value: sun.clone().normalize() }, cloud: { value: t.glow === 1 ? 0.12 : 0.85 }, sc: { value: col(t.tint || '#fff6e0') } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 d; uniform vec3 a, b, c, sun, sc; uniform sampler2D nz; uniform float cloud; void main() { vec3 n = normalize(d); float h = max(n.y, 0.0); vec3 k = mix(c, b, smoothstep(0.0, 0.22, h)); k = mix(k, a, smoothstep(0.15, 0.85, h)); vec2 p = n.xz / (h + 0.18); float q = texture2D(nz, p * 0.09).r * 0.65 + texture2D(nz, p * 0.31).r * 0.35; float cl = smoothstep(0.5, 0.78, q) * smoothstep(0.03, 0.3, h) * cloud; k = mix(k, mix(b, vec3(1.0), 0.8), cl); float s = max(dot(n, sun), 0.0); k += sc * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.18) * step(0.2, cloud); gl_FragColor = vec4(k, 1.0); #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }'.replace(' #include <tonemapping_fragment>', '\n#include <tonemapping_fragment>') });
  const s = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

export class Arena {
  constructor(scene, renderer, id, time, opt = {}) {
    seed = 5 + +id; this.id = id; this.v = VENUES[id]; this.group = new THREE.Group(); this.scene = scene; this.renderer = renderer; scene.add(this.group);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2 + 40).rotateX(-Math.PI / 2), courtMaterial(this.v)); ground.receiveShadow = true; this.group.add(ground);
    buildNet(this); buildStands(this); buildCrowd(this, opt.density ?? 0.93); buildSide(this); this.setTime(time); this.excite = 0; this.t = 0;
  }
  setTime(k) {
    const T = this.T = TIMES[k] || TIMES.day, L = this.lights; this.sunDir = new V(...(T.sun || this.v.sun)); this.shadeU.shade.value.set(T.glow === 1 ? 0 : 1, T.glow === 1 ? 1 : 0);
    if (!L) { const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 21, bottom: -21, near: 1, far: 75 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; sun.layers.enableAll(); hemi.layers.enableAll(); this.lights = { sun, hemi }; this.group.add(sun, hemi, sun.target); }
    const { sun, hemi } = this.lights; sun.position.copy(this.sunDir).setLength(38); sun.color.set(T.tint || this.v.tint); sun.intensity = T.sunI; hemi.color.set(T.sky[1]).lerp(col('#ffffff'), 0.45); hemi.groundColor.set(this.v.in).lerp(col(T.ground), 0.4); hemi.intensity = T.hemi;
    if (this.sky) { this.group.remove(this.sky); this.sky.material.dispose(); } this.sky = sky(T, this.sunDir); this.group.add(this.sky);
    this.suite.emissiveIntensity = 0.1 + T.glow * 1.5; this.led.emissiveIntensity = 0.12 + T.glow * 0.75; this.lampMat.color.setScalar(T.glow ? 1.6 : 0.75); this.glowMat.opacity = T.glow * 0.8; this.glowMat.visible = T.glow > 0;
    const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(); s.add(sky(T, this.sunDir)); const fl = new THREE.Mesh(new THREE.CircleGeometry(140, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.v.in })); fl.position.y = -3; s.add(fl); const w = new THREE.Mesh(new THREE.CylinderGeometry(60, 45, 26, 24, 1, true), new THREE.MeshBasicMaterial({ color: col(this.v.seat).multiplyScalar(T.glow === 1 ? 0.35 : 0.8), side: THREE.BackSide })); w.position.y = 8; s.add(w); this.env?.dispose(); this.env = pm.fromScene(s, 0.03, 0.1, 400); pm.dispose(); this.scene.environment = this.env.texture; this.scene.environmentIntensity = T.env; this.renderer.toneMappingExposure = T.exp;
  }
  mark(x, z, len, wid, ang) { const i = this.markN++ % 260, m = new THREE.Matrix4().makeRotationY(ang); m.scale(new V(wid, 1, len)); m.setPosition(x, 0, z); this.marks.setMatrixAt(i, m); this.marks.instanceMatrix.needsUpdate = true; }
  wipe() { const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 260; i++) this.marks.setMatrixAt(i, z); this.marks.instanceMatrix.needsUpdate = true; }
  hitNet(x, y, push) { this.netU.hit.value.set(x, y, 0); this.netU.amp.value.x = push; }
  result(rows, note) { const c = this.boardCv.getContext('2d'); c.fillStyle = '#05080d'; c.fillRect(0, 0, 512, 192); c.font = '700 58px "Barlow Condensed", "Avenir Next Condensed", sans-serif'; c.textBaseline = 'middle'; rows.forEach(([n, ...v], i) => { const y = 50 + i * 68; c.textAlign = 'left'; c.fillStyle = '#ffe9a8'; c.fillText(n, 20, y, 290); c.textAlign = 'center'; c.fillStyle = '#fff'; v.slice(-3).forEach((t, k, a) => c.fillText(t, 480 - (a.length - 1 - k) * 66, y)); }); if (note) { c.fillStyle = '#9fe06a'; c.font = '700 40px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.fillText(note, 256, 170); } this.boardTex.needsUpdate = true; }
  tick(dt, ball, cam) { this.t += dt; const U = this.crowdU; U.time.value = this.t; if (ball) U.eye.value.lerp(ball, 1 - Math.exp(-dt * 6)); this.excite = Math.max(0, this.excite - dt * 0.32); U.clap.value += (Math.min(1, this.excite) - U.clap.value) * Math.min(1, dt * 4); if (this.netU.hit.value.z >= 0) { this.netU.hit.value.z += dt; if (this.netU.hit.value.z > 2.5) this.netU.hit.value.z = -99; } this.ledTex.offset.x = (this.t * 0.012) % 1; this.near.visible = !(cam.position.z > HZ - 1 && cam.position.y > 1.5); }
  thin(k) { for (const f of this.fans) { f.userData.n ??= f.count; f.count = Math.floor(f.userData.n * k); } }
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { o.geometry?.dispose?.(); const m = o.material; if (m && !Array.isArray(m)) { for (const k of ['map', 'alphaMap']) if (m[k] && m[k] !== NZ) m[k].dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); }); this.lights.sun.shadow.map?.dispose(); this.env?.dispose(); }
}

// ---- small loose bits: clay dust, chalk, grass and ball fluff
export class Dust {
  constructor(scene) { const n = this.n = 160; this.a = Array.from({ length: n }, () => ({ life: 0 })); this.pos = new Float32Array(n * 3); this.al = new Float32Array(n * 4); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tone', new THREE.BufferAttribute(this.al, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.sz = new Float32Array(n), 1)); this.g = g; this.i = 0;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 800 } }, vertexShader: 'attribute vec4 tone; attribute float size; uniform float px; varying vec4 c; void main() { c = tone; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(size * px / -p.z, 120.0); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec4 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c.rgb, c.a * smoothstep(1.0, 0.1, d)); }' }); this.p = new THREE.Points(g, this.m); this.p.frustumCulled = false; scene.add(this.p); }
  puff(x, y, z, n, color, { up = 1, out = 0.7, vx = 0, vz = 0, size = 0.1, life = 0.7, a = 0.5 } = {}) { const c = col(color).convertLinearToSRGB(); for (let i = 0; i < n; i++) { const o = this.a[this.i++ % this.n], q = Math.random() * 6.283, r = Math.random() * out; Object.assign(o, { x, y, z, vx: vx + Math.cos(q) * r, vz: vz + Math.sin(q) * r, vy: Math.random() * up, life, max: life, s: size * (0.6 + Math.random() * 0.8), a, r: c.r, gg: c.g, b: c.b }); } }
  tick(dt) { let any = false; this.a.forEach((o, i) => { if (o.life > 0) { any = true; o.life -= dt; const k = Math.exp(-dt * 2.6); o.vx *= k; o.vz *= k; o.vy = o.vy * k - 0.9 * dt; o.x += o.vx * dt; o.y = Math.max(0.01, o.y + o.vy * dt); o.z += o.vz * dt; const u = Math.max(0, o.life / o.max); this.pos.set([o.x, o.y, o.z], i * 3); this.al.set([o.r, o.gg, o.b, o.a * u], i * 4); this.sz[i] = o.s * (1.9 - 0.9 * u); } else { this.sz[i] = 0; this.al[i * 4 + 3] = 0; } }); this.p.visible = any; if (any) for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true; }
}

// ---- a court photo seen from other places, for replays. The photo is thrown back from where it was taken onto the
// ground, the walls and upright cut-outs of whatever stands on the court, so a camera can move around in it.
// All numbers are pixels in a 960 x 540 picture: wall = foot of the back wall, left/right = two points along the foot of
// each side wall, top = rows of crowd above the wall (repeated upwards), badge = stamps to leave off the walls,
// cards = things standing on the court [x0, x1, y0, y1, 1 = only paint it out].
export const PLAN = {
  '01': { wall: 79, left: [163, 79, 0, 235], right: [803, 83, 960, 275], top: 12, cards: [[104, 208, 136, 268], [90, 152, 262, 322], [56, 102, 215, 254], [0, 60, 200, 250], [0, 30, 237, 290], [722, 774, 229, 264], [874, 924, 235, 277], [65, 115, 138, 194], [108, 162, 97, 143]] },
  '02': { wall: 105, left: [122, 105, 0, 196], right: [840, 105, 960, 198], top: 5, badge: [[878, 951, 8, 81], [841, 870, 4, 32]], cards: [[776, 862, 110, 272], [834, 894, 243, 303]] },
  '03': { wall: 92, left: [105, 95, 0, 165], right: [830, 93, 960, 200], top: 9, cards: [[130, 180, 213, 262], [735, 858, 100, 260], [840, 960, 155, 222], [0, 50, 140, 192], [45, 97, 100, 152], [914, 960, 212, 288, 1]] },
  '04': { wall: 80, left: [190, 80, 0, 243], right: [735, 80, 960, 303], top: 18, cards: [[205, 268, 93, 222], [180, 242, 163, 255], [108, 138, 125, 158], [150, 177, 80, 122], [18, 65, 193, 231], [58, 95, 160, 205]] },
  '06': { wall: 113, left: [85, 145, 0, 208], right: [870, 142, 960, 210], top: 26, cards: [[90, 137, 210, 267], [130, 184, 218, 258], [745, 850, 134, 262], [822, 910, 243, 304], [78, 98, 115, 148], [864, 885, 118, 152], [0, 34, 212, 262]] },
  '10': { wall: 117, left: [85, 122, 0, 209], right: [868, 119, 960, 214], top: 20, cards: [[18, 105, 137, 288], [0, 52, 250, 332], [873, 916, 122, 178], [914, 960, 160, 222], [902, 960, 226, 272], [817, 881, 245, 283], [78, 127, 70, 121]] },
  '11': { wall: 117, left: [85, 122, 0, 209], right: [868, 119, 960, 214], top: 20, cards: [[18, 105, 137, 288], [0, 52, 250, 332], [873, 916, 122, 178], [914, 960, 160, 222], [902, 960, 226, 272], [817, 881, 245, 283], [78, 127, 70, 121]] },
  '12': { wall: 64, left: [205, 76, 0, 266], right: [736, 80, 960, 267], top: 3, cards: [[162, 236, 95, 215], [232, 252, 168, 196], [97, 184, 192, 277], [60, 106, 158, 215], [132, 158, 130, 153], [166, 190, 94, 114], [193, 231, 37, 65], [337, 360, 44, 77], [457, 480, 42, 74], [543, 570, 40, 74], [705, 742, 185, 211], [746, 784, 187, 222], [844, 892, 194, 250], [780, 830, 114, 181], [746, 780, 80, 119], [920, 960, 265, 292], [0, 26, 265, 292]] },
  '13': { wall: 95, left: [138, 96, 0, 171], right: [824, 97, 960, 193], top: 30, cards: [[142, 198, 192, 247], [80, 112, 96, 138], [32, 56, 156, 174], [0, 55, 158, 228], [784, 876, 110, 242], [874, 900, 183, 222], [880, 938, 200, 282], [836, 884, 234, 258], [944, 960, 262, 298], [225, 271, 62, 95], [360, 385, 64, 98], [576, 598, 66, 98]] },
};
export function photoStage(c, img) {
  img = { src: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height }; // the picture's own size, not the size it is shown at
  const P = PLAN[c.id], W = 960, H = 540, [f, pitch, cy, cz, cx, yaw] = c.cam, g = new THREE.Group(), cam = new THREE.PerspectiveCamera(2 * Math.atan(270 / f) * 180 / Math.PI, 16 / 9, 0.3, 200); cam.position.set(cx, cy, cz); cam.rotation.order = 'YXZ'; cam.rotation.set(-pitch, -yaw, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const ray = (x, y) => new V(x / W * 2 - 1, 1 - y / H * 2, 0.5).unproject(cam).sub(cam.position), foot = (x, y) => { const d = ray(x, y); return cam.position.clone().addScaledVector(d, -cam.position.y / d.y); };
  const mk = () => { const q = document.createElement('canvas'); q.width = img.width; q.height = img.height; return q; }, k = img.width / W, cv = mk(), cut = mk(), x2 = cv.getContext('2d', { willReadFrequently: true }); x2.drawImage(img.src, 0, 0); const D = x2.getImageData(0, 0, cv.width, cv.height), d = D.data, O = new Uint8ClampedArray(d), w = cv.width, C = new ImageData(new Uint8ClampedArray(d.length), w, cv.height);
  // Paint the ground clean behind each standing thing, row by row, then keep what differs as the cut-out.
  const mask = new Uint8Array(w * cv.height); for (const [a, b, t, u] of P.cards) for (let y = Math.max(0, (t - 3) * k | 0); y < Math.min(cv.height, (u + 5) * k); y++) mask.fill(1, y * w + Math.max(0, (a - 4) * k | 0), y * w + Math.min(w, (b + 4) * k | 0));
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { let e = x; while (e < w && mask[y * w + e]) e++; const mean = (p, q) => { const m = [0, 0, 0]; for (let i = p; i < q; i++) for (let n = 0; n < 3; n++) m[n] += O[(y * w + i) * 4 + n] / (q - p); return m; }, R_ = e < w ? mean(e, Math.min(w, e + 10)) : null, L_ = x > 0 ? mean(Math.max(0, x - 10), x) : R_, Q = R_ || L_;
    for (let i = x; i < e; i++) { const u = (i - x) / (e - x), o = (y * w + i) * 4; let df = 0; for (let n = 0; n < 3; n++) { d[o + n] = L_[n] + (Q[n] - L_[n]) * u; df += Math.abs(d[o + n] - O[o + n]); C.data[o + n] = O[o + n]; } C.data[o + 3] = Math.max(0, Math.min(255, (df - 40) * 5)); } x = e; }
  x2.putImageData(D, 0, 0); cut.getContext('2d').putImageData(C, 0, 0);
  const tx = s => { const t = new THREE.CanvasTexture(s); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.MirroredRepeatWrapping; return t; }, full = mk(); { const q = full.getContext('2d'); q.drawImage(img.src, 0, 0); for (const [a, b, t, u] of P.badge || []) for (let y = t; y < u; y += 0.5) { q.drawImage(img.src, (a - 5) * k, y * k, 3 * k, 1, a * k, y * k, (b - a) / 2 * k, 1); q.drawImage(img.src, (b + 2) * k, y * k, 3 * k, 1, (a + b) / 2 * k, y * k, (b - a) / 2 * k, 1); } } const T = { ground: tx(cv), wall: tx(full), card: tx(cut) }, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const mat = (kind, x) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: kind === 'card', uniforms: { map: { value: T[kind] }, vp: { value: vp }, top: { value: P.top / H }, line: { value: x || new THREE.Vector4() } }, defines: { [kind.toUpperCase()]: 1, ...(x ? { SIDE: 1 } : {}) }, vertexShader: 'varying vec3 q; void main() { q = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 q; uniform sampler2D map; uniform mat4 vp; uniform float top; uniform vec4 line; void main() { vec3 w = q;
#ifdef SIDE
      { float n = (q.z - line.x) / line.y, m = fract(n); if (n > 1.0) { w.z = line.x + line.y * m; w.x += line.z * (w.z - q.z); } } // past the edge of the photo the side wall repeats
#endif
      vec4 p = vp * vec4(w, 1.0); vec2 u = p.xy / p.w * 0.5 + 0.5; vec4 k;
#ifdef WALL
      float a = (u.y - 1.0) / top; if (a > 0.0) { float r = floor(a), z = fract(a); z = mod(r, 2.0) < 0.5 ? z : 1.0 - z; k = textureLod(map, vec2(u.x + r * 0.137, 1.0 - top * (0.1 + 0.8 * z)), 1.6); k.rgb *= mix(0.75, 0.1, min(1.0, a / 12.0)); } else k = texture2D(map, u);
#else
      vec2 c = clamp(u, vec2(0.004, 0.014), vec2(0.996, 0.998)); k = distance(c, u) > 0.0 ? textureLod(map, c, 3.0) : texture2D(map, c);
#endif
#ifdef CARD
      if (k.a < 0.02) discard; gl_FragColor = k;
#else
      gl_FragColor = vec4(k.rgb, 1.0);
#endif
      #include <colorspace_fragment>
    }` });
  const quad = (m, pts, order) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); b.setIndex([0, 1, 2, 0, 2, 3]); const o = new THREE.Mesh(b, m); o.renderOrder = order; o.frustumCulled = false; g.add(o); }, gm = mat('ground'), wm = mat('wall'), cm = mat('card');
  gm.polygonOffset = true; gm.polygonOffsetFactor = 2; gm.polygonOffsetUnits = 2;
  const z0 = foot(W / 2, P.wall).z, side = ([a, b, e, h]) => { const p = foot(a, b), q = foot(e, h), at = z => p.x + (q.x - p.x) * (z - p.z) / (q.z - p.z); let e_ = z0 + 2; while (e_ < 20 && Math.abs(new V(at(e_), 3, e_).project(cam).x) < 0.99) e_ += 0.25; return [at(z0), at(29), mat('wall', new THREE.Vector4(z0, e_ - z0, (q.x - p.x) / (q.z - p.z)))]; }, [l0, l1, lm] = side(P.left), [r0, r1, rm] = side(P.right), Y = 34;
  quad(gm, [[-60, 0, z0 - 1], [60, 0, z0 - 1], [60, 0, 30], [-60, 0, 30]], -9); quad(wm, [[l0, 0, z0], [r0, 0, z0], [r0, Y, z0], [l0, Y, z0]], -8); quad(lm, [[l0, 0, z0], [l1, 0, 29], [l1, Y, 29], [l0, Y, z0]], -8); quad(rm, [[r0, 0, z0], [r1, 0, 29], [r1, Y, 29], [r0, Y, z0]], -8);
  for (const [a, b, t, u, gone] of P.cards) { if (gone) continue; const z = foot((a + b) / 2, u).z, on = (x, y) => { const r = ray(x, y); return cam.position.clone().addScaledVector(r, (z - cam.position.z) / r.z).toArray(); }; quad(cm, [on(a - 4, u), on(b + 4, u), on(b + 4, t - 3), on(a - 4, t - 3)], -7); }
  g.room = { z0, l0, l1, r0, r1 }; g.free = () => { for (const t of Object.values(T)) t.dispose(); for (const m of [gm, wm, lm, rm, cm]) m.dispose(); }; return g;
}

// ---- photo courts: the broadcast picture stays behind, and only the net, lines, shadows and marks are drawn over it.
// The picture was taken from one place, so the camera can zoom and pan across it but not move round the court.
// Light read off each court photo: where the shadows of the chair, the umpire and the ball kids fall, how long and how soft they are.
// sun = [direction, strength, how dark its shadow is, how soft]. Floodlit courts have several, so players throw a few faint shadows, as on television.
const PHOTO = {
  '01': { suns: [[[-5, 20, 9], 1.7, 0.42, 5]], hemi: 2.2, env: 0.75, dark: 0.5 }, // thin cloud over Paris
  '02': { suns: [[[21, 11, 1.5], 3.1, 1, 1.8]], hemi: 1.35, env: 0.6, dark: 0.5 }, // late sun from the right
  '03': { suns: [[[-15, 21, 12], 1.35, 0.5, 2.6], [[16, 21, 10], 1.15, 0.42, 2.6], [[-3, 22, -16], 1.1, 0.34, 3]], hemi: 1.75, env: 0.5, dark: 0.62 },
  '04': { suns: [[[17, 14, 2], 2.9, 0.9, 2.2]], hemi: 1.6, env: 0.6, dark: 0.46 },
  '06': { suns: [[[-15, 17, -3], 3.3, 1, 1.5]], hemi: 1.75, env: 0.6, dark: 0.55 },
  '10': { suns: [[[-14, 21, 11], 1.35, 0.5, 2.6], [[15, 21, 11], 1.2, 0.45, 2.6], [[2, 22, -16], 1.0, 0.36, 3]], hemi: 1.6, env: 0.35, dark: 0.7 },
  '11': { suns: [[[-14, 21, 11], 1.3, 0.5, 2.6], [[15, 21, 11], 1.2, 0.45, 2.6], [[2, 22, -16], 1.0, 0.36, 3]], hemi: 1.5, env: 0.35, dark: 0.7 },
  '12': { suns: [[[-15, 21, 12], 1.35, 0.5, 2.6], [[16, 21, 10], 1.15, 0.42, 2.6], [[-3, 22, -16], 1.1, 0.34, 3]], hemi: 1.75, env: 0.5, dark: 0.62 }, // evening, floodlights
  '13': { suns: [[[-15, 21, 12], 1.35, 0.5, 2.6], [[16, 21, 10], 1.15, 0.42, 2.6], [[-3, 22, -16], 1.1, 0.34, 3]], hemi: 1.75, env: 0.5, dark: 0.62 }, // evening, floodlights
};
let blob = null; const soft = () => { if (blob) return blob; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.45, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return blob = new THREE.CanvasTexture(c); };
export class PhotoCourt {
  constructor(scene, renderer, c, netMap) {
    this.photo = true; this.netMap = netMap; this.face(1); this.c = c; this.id = c.id; this.v = VENUES[c.id]; this.scene = scene; this.renderer = renderer; const g = this.group = new THREE.Group(); scene.add(g); this.near = new THREE.Group(); this.excite = 0; this.t = 0;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(50, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: c.surface === 'clay' ? 0.45 : 0.5 })); ground.receiveShadow = true; g.add(ground);
    if (c.lines) { const m = new THREE.MeshBasicMaterial({ color: 0xf4f7f8, transparent: true, opacity: 0.93, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), L = (x, z, w, d) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); q.position.set(x, 0.003, z); q.renderOrder = -1; g.add(q); };
      for (const s of [-1, 1]) { L(0, s * 11.835, 10.97, 0.1); L(s * 5.46, 0, 0.05, 23.77); L(s * 4.09, 0, 0.05, 23.77); L(0, s * 6.4, 8.23, 0.05); L(0, s * 11.7, 0.05, 0.2); } L(0, 0, 0.05, 12.8); }
    const U = this.netU = { hit: { value: new V(0, 0.6, -99) }, amp: { value: new V() } }, net = new THREE.Mesh(new THREE.PlaneGeometry(10.26, 1.07, 80, 10), netWave(U)(new THREE.MeshBasicMaterial({ map: netMap, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }))); net.position.y = 0.535; g.add(net);
    buildMarks(this); const T = this.T = TIMES.day, K = PHOTO[c.id] || PHOTO['06'], hemi = new THREE.HemisphereLight(0xffffff, col(this.v.in).lerp(col('#b9a48c'), 0.35), K.hemi); hemi.layers.enableAll(); g.add(hemi); ground.material.opacity = K.dark;
    const suns = this.suns = K.suns.map(([at, k, d, r]) => { const l = new THREE.DirectionalLight(this.v.tint, k); l.position.set(...at).setLength(38); l.castShadow = true; Object.assign(l.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 75 }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.intensity = d; l.shadow.radius = r; l.layers.enableAll(); g.add(l, l.target); return l; }), sun = suns[0]; this.lights = { sun, hemi };
    // A soft dark patch under the body and each shoe, which is what makes someone look as if they stand on the ground.
    this.under = Array.from({ length: 12 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0, color: 0 })); m.position.y = 0.004 + i * 0.0003; m.renderOrder = -1; g.add(m); return m; });
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(); s.add(sky(T, sun.position)); const fl = new THREE.Mesh(new THREE.CircleGeometry(140, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.v.in })); fl.position.y = -3; s.add(fl); this.env = pm.fromScene(s, 0.03, 0.1, 400); pm.dispose(); scene.environment = this.env.texture; scene.environmentIntensity = K.env; renderer.toneMappingExposure = T.exp;
  }
  ground(figs) { figs.forEach((f, i) => { const on = f.root.visible, put = (m, x, y, z, w, k) => { m.visible = on; m.position.x = x; m.position.z = z; m.scale.set(w, 1, w); m.material.opacity = k * Math.max(0, 1 - y * 2.2); }; const a = this.under, L = f.soles(); if (!L) return; put(a[i * 3], (L[0].x + L[1].x) / 2, Math.min(L[0].y, L[1].y), (L[0].z + L[1].z) / 2, 1.5, 0.3); for (const n of [0, 1]) put(a[i * 3 + 1 + n], L[n].x, L[n].y, L[n].z, 0.48, 0.55); }); }
  // Replays: the photo as a room the camera can move in, turned round when looking from the far end.
  walk(img, end) { if (!this.stage) { this.stage = photoStage(this.c, img); this.group.add(this.stage); } this.stage.visible = !!end; this.stage.rotation.y = end < 0 ? Math.PI : 0; this.face(end); }
  face(end) { const t = this.netMap; t.wrapS = THREE.RepeatWrapping; t.repeat.x = end < 0 ? 1 : -1; t.offset.x = end < 0 ? 0 : 1; } // so that lettering on the net reads the right way round
  setTime() {} result() {} thin() {}
  tick(dt) { this.t += dt; const h = this.netU.hit.value; if (h.z >= 0 && (h.z += dt) > 2.5) h.z = -99; }
  dispose() { this.scene.remove(this.group); this.stage?.free(); this.group.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); if (o.isInstancedMesh) o.dispose(); }); this.suns.forEach(l => l.shadow.map?.dispose()); this.env.dispose(); }
}
for (const k of ['mark', 'wipe', 'hitNet']) PhotoCourt.prototype[k] = Arena.prototype[k];
