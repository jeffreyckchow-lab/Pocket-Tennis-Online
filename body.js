// Player bodies: a detailed human mesh for each player with its own skin, kit and hair pictures (built by art/build.py).
import * as THREE from 'three';

const packs = {};
// Reads players/<id>.body once. Until it is here, the light model from the data file stands in.
export function loadBody(id) {
  return packs[id] ||= fetch(`players/${id}.body`).then(r => { if (!r.ok) throw new Error(`${id} ${r.status}`); return r.arrayBuffer(); }).then(async b => {
    if (new Uint32Array(b, 0, 1)[0] !== 0x31425450) throw new Error('not a body file');
    const n = new Uint32Array(b, 4, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))), at = (k, T) => { const [o, l] = h.arrays[k]; return new T(b, 8 + n + o, l / T.BYTES_PER_ELEMENT); };
    const P = at('pos', Int16Array), geo = new THREE.BufferGeometry(), A = (k, a, s, norm) => geo.setAttribute(k, new THREE.BufferAttribute(a, s, norm)); A('position', Float32Array.from(P, v => v / 1600), 3); A('normal', pad3(at('nor', Int8Array)), 4, true); A('uv', at('uv', Uint16Array), 2, true); A('skinIndex', at('si', Uint8Array), 4); A('skinWeight', at('sw', Uint8Array), 4, true); A('part', Float32Array.from(at('part', Uint8Array)), 1);
    geo.setIndex(new THREE.BufferAttribute(at('idx', Uint16Array), 1)); h.groups.forEach(([s, c], i) => geo.addGroup(s, c, i));
    const pic = async k => { const im = await createImageBitmap(new Blob([at(k, Uint8Array)], { type: 'image/webp' }), { premultiplyAlpha: 'none' }), t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return { t, im }; };
    const [skin, def, wim, hair] = await Promise.all(['skin', 'default', 'wim', 'hair'].map(pic)), kit = { default: def, wim };
    for (const k in kit) kit[k].main = { tee: median(kit[k].im, 30, 100, 260, 250), shorts: median(kit[k].im, 90, 500, 200, 130) };
    return { id, geo, skin: skin.t, hair: hair.t, tint: h.tint, kit };
  }).catch(e => { delete packs[id]; throw e; });
}
const pad3 = a => { const o = new Int8Array(a.length / 3 * 4); for (let i = 0, j = 0; i < a.length; i += 3, j += 4) { o[j] = a[i]; o[j + 1] = a[i + 1]; o[j + 2] = a[i + 2]; } return o; };
function median(im, x, y, w, h) {
  const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, x, y, w, h, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data;
  return new THREE.Vector3(...[0, 1, 2].map(i => { const v = []; for (let j = i; j < d.length; j += 4) v.push(d[j]); return v.sort((a, b) => a - b)[v.length >> 1] / 255; }));
}

// Light that softens at the edge of the shadow (skin a little red), and a faint rim from the sky.
const SOFT = `#include <lights_fragment_end>
{ vec3 vd = normalize(vViewPosition); float fr = pow(1.0 - saturate(dot(normal, vd)), 3.0);
#if NUM_DIR_LIGHTS > 0
float nl = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += diffuseColor.rgb * WRAP * smoothstep(-0.45, 0.1, nl) * (1.0 - smoothstep(0.05, 0.6, nl)) * directionalLights[0].color * 0.32;
#endif
reflectedLight.indirectDiffuse += diffuseColor.rgb * fr * RIM * vec3(0.8, 0.88, 1.0); }`;
const SKIN = new THREE.Color(1.06, 0.95, 0.85); // skin and head as on the match photos
const patch = (m, key, f) => { m.onBeforeCompile = f; m.customProgramCacheKey = () => key; return m; };
export function bodyMaterials(pack, which, U, noise, face) {
  const skin = patch(new THREE.MeshStandardMaterial({ map: pack.skin, color: SKIN, roughness: 0.52 }), 'skin3', s => {
    s.uniforms.nz = { value: noise }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D nz;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.46 + 0.16 * texture2D(nz, vMapUv * 11.0).r;')
      .replace('#include <lights_fragment_end>', SOFT.replace('WRAP', 'vec3(0.30, 0.11, 0.06)').replace('RIM', '0.03')); });
  const kit = patch(new THREE.MeshStandardMaterial({ map: pack.kit[which].t, roughness: 0.92, side: THREE.DoubleSide }), 'kit4', s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; varying float vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vPart; uniform vec2 dyeOn; uniform vec3 teeM, shoM, teeC, shoC; 
vec3 dyed(vec3 lin, vec3 m, vec3 to) { vec3 c = pow(lin, vec3(0.4545)), d = c - m; float k = smoothstep(0.3, 0.5, length(d)); return pow(mix(clamp(to + dot(d, vec3(0.3, 0.59, 0.11)) * 0.9, 0.0, 1.0), c, k), vec3(2.2)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float tee = step(0.5, vPart) * step(vPart, 1.5), sho = step(1.5, vPart) * step(vPart, 2.5), cloth = max(tee, sho);
if (tee > 0.5 && dyeOn.x > 0.5) diffuseColor.rgb = dyed(diffuseColor.rgb, teeM, teeC); if (sho > 0.5 && dyeOn.y > 0.5) diffuseColor.rgb = dyed(diffuseColor.rgb, shoM, shoC);
if (cloth > 0.5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.96) * 0.93;
if (!gl_FrontFacing) diffuseColor.rgb *= 0.45;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPart > 3.5 && vPart < 4.5 ? 0.62 : 0.93;')
      .replace('#include <lights_fragment_end>', SOFT.replace('WRAP', 'vec3(0.10)').replace('RIM', '0.22')); });
  // The head keeps the player's own picture. Skin, hair and headband each take the light in their own way.
  const head = patch(new THREE.MeshStandardMaterial({ map: face, color: SKIN, alphaTest: 0.45, side: THREE.DoubleSide }), 'head12', s => { s.uniforms.hairA = { value: pack.hair }; s.uniforms.nz = { value: noise }; s.uniforms.tint = { value: new THREE.Vector3(...pack.tint) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; varying float vScalp, vShell;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvScalp = saturate((part - 30.0) / 20.0) * step(part, 55.0); vShell = max(0.0, part - 60.0);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D hairA, nz; uniform vec3 tint; varying float vScalp, vShell;')
    .replace('#include <map_fragment>', `#include <map_fragment>
vec2 u = vMapUv; float band = step(0.812, u.x) * step(u.y, 0.71), hair = step(0.304, u.x) * step(u.x, 0.515) * step(0.5063, u.y) * step(u.y, 0.68), lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb /= mix(vec3(1.0), diffuse, band); if (hair > 0.5) { diffuseColor.a = texture2D(hairA, (u * 1024.0 - vec2(300.0, 500.0)) / vec2(230.0, 210.0)).r; diffuseColor.rgb = max(diffuseColor.rgb * tint, vec3(0.022, 0.017, 0.013)); float hs = texture2D(nz, u * vec2(13.0, 40.0)).r * 0.6 + texture2D(nz, u * vec2(27.0, 71.0) + 0.37).r * 0.4; if (vShell > 0.5 && !gl_FrontFacing) discard; if (vShell > 0.5) diffuseColor.a *= smoothstep(-0.05, 0.10, hs - 0.26 - vShell * 0.07); diffuseColor.rgb *= (0.9 + vShell * 0.05) * (0.8 + 0.4 * hs); } else if (band < 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.014) * tint, vScalp * 0.92);
hair = max(hair, (1.0 - band) * smoothstep(0.035, 0.012, lum));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.56, 0.86, hair), 0.93, band);')
    .replace('#include <lights_fragment_end>', SOFT.replace('WRAP', 'mix(vec3(0.30, 0.11, 0.06), vec3(0.15), max(hair, band))').replace('RIM', 'mix(0.04, 0.4, hair)')); });
  head.alphaToCoverage = true; return [skin, kit, head];
}
