// Sound: recorded racket hits and umpire calls from the data file, plus a synthesised stadium:
// crowd murmur, clapping made of thousands of single claps, shoe squeaks, clay slides and echo.
let ac = null, dry = null, wet = null, amb = null, clapBuf = null; const snd = {};
const ok = () => ac && ac.state === 'running';
const buffer = (len, ch, fill) => { const n = ac.sampleRate * len | 0, b = ac.createBuffer(ch, n, ac.sampleRate); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), n, c); return b; };
export async function audioOn(D, bytes) {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); const out = ac.createDynamicsCompressor(); out.threshold.value = -12; out.ratio.value = 3; out.connect(ac.destination); dry = ac.createGain(); dry.gain.value = 0.9; dry.connect(out);
      // The bowl's echo: a few early slaps off the stands, then a short tail.
      const sr = ac.sampleRate, rev = ac.createConvolver(); rev.buffer = buffer(1.5, 2, (d, n, c) => { let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.27 * Math.min(1, t)); d[i] = t < 0.03 ? 0 : lp * Math.exp(-t * 4.2) * 0.5; } for (const [t, a] of [[0.045, 0.5], [0.071, 0.4], [0.098, 0.3], [0.134, 0.22]]) d[(t + c * 0.004) * sr | 0] += a; }); wet = ac.createGain(); wet.gain.value = 0.2; wet.connect(rev); rev.connect(out);
      clapBuf = buffer(4, 2, (d, n) => { for (let k = 0; k < 2600; k++) { const at = Math.random() * n | 0, l = sr * (0.004 + Math.random() * 0.008) | 0, a = 0.05 + Math.random() ** 3 * 0.32, f = 900 + Math.random() * 1500; for (let i = 0; i < l * 3; i++) { const j = (at + i) % n; d[j] += (Math.random() * 2 - 1) * a * Math.exp(-i / l) * (0.55 + 0.45 * Math.sin(i / sr * f * 6.283)); } } });
      const mur = buffer(9, 2, (d, n) => { let a = 0, b = 0, e = 0.5, g = 0.5; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a += (w - a) * 0.06; b += (a - b) * 0.012; if (i % 3000 === 0) g = 0.35 + Math.random() * 0.65; e += (g - e) * 0.0003; d[i] = (a - b) * e * 1.7; } for (let i = 0, m = sr * 0.6 | 0; i < m; i++) { const u = i / m; d[i] = d[i] * u + d[n - m + i] * (1 - u); } });
      const s = ac.createBufferSource(); s.buffer = mur; s.loop = true; s.loopEnd = 8.4; amb = ac.createGain(); amb.gain.value = 0; s.connect(amb).connect(out); s.start();
      for (const k in D.sounds) ac.decodeAudioData(bytes(D.sounds[k]).slice().buffer, b => { snd[k] = b; }, () => {});
    }
    if (ac.state !== 'running') await ac.resume();
  } catch {}
}
function run(b, { vol = 1, rate = 1, pan = 0, at = 0, dur = 0, echo = 1, filter = null } = {}) {
  const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime; s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; let n = s; if (filter) { const f = ac.createBiquadFilter(); f.type = filter[0]; f.frequency.value = filter[1]; f.Q.value = filter[2] || 0.7; n = n.connect(f); } n = n.connect(g); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); n = n.connect(p); } n.connect(dry); if (echo) n.connect(wet); s.start(t, at, dur || undefined); return g;
}
export function play(k, vol = 1, rate = 1, pan = 0, far = 0) { const b = snd[k]; if (!b || !ok()) return false; run(b, { vol, rate, pan, filter: far ? ['lowpass', 5200 - far * 2200] : null }); return true; }
export function murmur(v) { if (ok()) amb.gain.setTargetAtTime(v, ac.currentTime, 0.6); }
export function claps(len, vol) { if (!ok()) return; const g = run(clapBuf, { vol: 0, rate: 0.92 + Math.random() * 0.16, at: Math.random() * 0.4, dur: len, echo: 0 }).gain, t = ac.currentTime; g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(vol, t + 0.35); g.setValueAtTime(vol, t + len * 0.4); g.exponentialRampToValueAtTime(0.0008, t + len); }
export function cheer(len, vol) { claps(len, vol); if (!ok()) return; const b = buffer(len, 2, (d, n) => { let a = 0; for (let i = 0; i < n; i++) { const u = i / n; a += ((Math.random() * 2 - 1) - a) * 0.3; d[i] = a * Math.min(1, u * 9) * (1 - u) ** 1.8; } }); run(b, { vol: vol * 0.9, filter: ['bandpass', 760, 0.8], echo: 0 }); run(b, { vol: vol * 0.5, filter: ['bandpass', 1500, 1.2], echo: 0 }); }
export function thud(vol, pan, kind) { if (!ok()) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime, f = [210, 165, 260][kind] || 230; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.06); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); o.connect(g); g.connect(dry); g.connect(wet); o.start(t); o.stop(t + 0.1); if (clapBuf) hiss(vol * [0.35, 0.22, 0.16][kind], 0.035, [2200, 1400, 3400][kind], pan); }
function hiss(vol, len, freq, pan, q = 0.8) { const b = buffer(len, 1, (d, n) => { for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 1.6 * Math.min(1, i / 60); }); run(b, { vol, pan, filter: ['bandpass', freq, q], echo: 0 }); }
export function shoe(kind, vol, pan) { if (!ok()) return; if (kind === 0) return hiss(vol * 1.5, 0.34, 1900, pan, 0.6); if (kind === 1) return hiss(vol * 0.6, 0.12, 900, pan);
  const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(), t = ac.currentTime, l = 0.05 + Math.random() * 0.07, h = 1500 + Math.random() * 900; o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = h * 1.4; f.Q.value = 5; o.frequency.setValueAtTime(h, t); o.frequency.linearRampToValueAtTime(h * (0.8 + Math.random() * 0.45), t + l); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.32, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + l); o.connect(f).connect(g); g.connect(dry); g.connect(wet); o.start(t); o.stop(t + l + 0.02); }
export function step(kind, vol, pan) { if (ok()) hiss(vol, 0.045, [700, 420, 900][kind], pan); }
