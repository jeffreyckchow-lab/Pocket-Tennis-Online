// Footwork: where each foot stands on the court and when it steps. Modelled on match film (Alcaraz v Sinner, Federer v Nadal):
// tall and light between shots, a wide low landing from the split step, side shuffles for short distances, a turned run for long ones,
// small adjusting steps into the ball, then the back foot and the front foot set in an open, neutral or closed stance.
// Feet are kept in court metres, so a planted foot never slides. figure.js bends the legs to reach them.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, u) => a + (b - a) * u;
const ease = u => u * u * (3 - 2 * u);

// No step lands further from the body than this, in metres. Longer ones lock the knee and pull the hips down; quick feet take one more step instead.
const REACH = 0.52;

export class Steps {
  constructor() { this.L = this.foot(); this.R = this.foot(); this.on = false; this.idle = 0; this.last = 'L'; }
  foot() { return { x: 0, z: 0, h: 0, pitch: 0, yaw: 0, sw: false, t: 0, T: 0.2, fx: 0, fz: 0, fh: 0, lift: 0.05, tx: 0, tz: 0, fix: false }; }
  // Take over from wherever the feet are now.
  take(L, R) { for (const [f, a] of [[this.L, L], [this.R, R]]) { Object.assign(f, { x: a.x, z: a.z, h: a.h, sw: false, fix: false }); if (a.h > 0.03) this.go(f, 0.16, 0.03); } this.on = true; }
  go(f, T, lift, fix) { Object.assign(f, { sw: true, t: 0, T, lift, fx: f.x, fz: f.z, fh: f.h, fix: !!fix }); }
  // o: x z vx vz = body, fx fz = facing, lx lz = towards the left foot, w = half the width of the stance, mode, stance = feet for a stroke, left = seconds to contact
  tick(dt, o) {
    const sp = Math.hypot(o.vx, o.vz), moving = sp > 0.35, dx = moving ? o.vx / sp : 0, dz = moving ? o.vz / sp : 0, side = Math.abs(dx * o.lx + dz * o.lz);
    // Stride: quick and short when shuffling, longer and slower when walking between points.
    const walk = o.mode === 'walk', w = o.w + (walk ? 0 : 0.045 * Math.min(4, sp) * side), cyc = walk ? clamp((0.55 + 0.12 * sp) / Math.max(0.4, sp), 0.5, 1.1) : o.mode === 'adjust' ? 0.3 : mix(0.46, 0.31, clamp(sp / 3.4, 0, 1));
    let s = sp * cyc; if (side > 0.5) s = Math.min(s, 2 * w - 0.12); const go = walk || sp > 3.5 ? 0 : o.start || 0, T = clamp((walk ? cyc * 0.42 : cyc * 0.46) * (1 - 0.12 * go), 0.12, 0.4), lift = walk ? 0.07 : 0.03 + 0.014 * sp + 0.03 * go;
    const rest = (g, k = 0) => [o.x + (o.sx || 0) + o.vx * k + o.lx * g * w + o.fx * (o.fore || 0) * g, o.z + (o.sz || 0) + o.vz * k + o.lz * g * w + o.fz * (o.fore || 0) * g];
    const pair = [['L', this.L, 1], ['R', this.R, -1]];
    if (o.hop) { for (const [, f] of pair) this.go(f, 0.23 + (f === this.L ? 0.02 : 0) * (o.hopSide || 0), 0.055); this.hop = true; }
    if (o.stance) { // set the back foot first, then the front one
      for (const [k, f] of pair) { const q = o.stance[k], lead = k === o.stance.first ? 0.27 : 0.17, far = Math.hypot(f.x - q.x, f.z - q.z); f.tx = q.x; f.tz = q.z; if (f.set && !f.sw && far > 0.2 && o.left > 0.13) f.set = false; // the body was still coming: one more small step into place
        if (o.left < lead && !f.set) { f.set = true; if (far > 0.05) this.go(f, clamp(o.left - 0.02, 0.09, k === o.stance.first ? 0.19 : 0.17), 0.035 + 0.05 * Math.min(1, far), true); } }
    } else { this.L.set = this.R.set = false; }
    if (!o.skid && !this.hop) {
      let pick = null, worst = 0, cross = false;
      for (const [k, f, g] of pair) {
        const other = k === 'L' ? this.R : this.L; if (f.sw || f.set || (o.stance && other.set && o.left < 0.2)) continue; const gap = Math.hypot(f.x - other.x, f.z - other.z); if (other.sw && !(moving && other.t > other.T * (gap > 1 ? 0.2 : 0.55))) continue;
        const [rx, rz] = rest(g), ex = f.x - rx, ez = f.z - rz, off = ex * dx + ez * dz, far = Math.hypot(ex, ez); let need = moving ? Math.max(-off - s / 2, (Math.abs(ex * dz - ez * dx) - 0.26), far - s / 2 - 0.2, off < 0 ? gap - 1.12 : -1) : far - 0.15;
        const over = ((other.x - f.x) * o.lx + (other.z - f.z) * o.lz) * g; need = Math.max(need, over - 0.06 - (far < 0.12 ? 9 : 0)); // never stand with crossed feet
        if (go > 0.3 && (dx * o.lx + dz * o.lz) * g > -0.3 && !f.sw && off < 0.06) need = Math.max(need, 0.02 - off + 0.1 * go); // setting off: the foot on that side goes with the body, not after it
        if (moving && !walk && off < 0 && far > REACH + 0.06) need = Math.max(need, far - REACH); // about to be dragged
        if (need > worst) { worst = need; pick = f; cross = over > 0.1; }
      }
      // Light feet: while waiting, one foot now and then lifts and settles a few centimetres away.
      this.idle += dt; if (!pick && !moving && o.light > 0.2 && !this.L.sw && !this.R.sw && !o.stance && this.idle > mix(0.7, 0.3, o.light)) { this.last = this.last === 'L' ? 'R' : 'L'; pick = this[this.last]; pick.nx = (Math.random() - 0.5) * 0.09; pick.nz = (Math.random() - 0.5) * 0.09; }
      if (pick) { this.idle = 0; this.go(pick, moving ? (o.stance && o.left > 0.2 && o.left < 0.5 ? clamp(o.left - 0.08, T, 0.3) : T) : 0.19, cross ? 0.13 : moving ? lift : 0.035); }
    }
    // Sliding in across the body: the front foot steps past the other one through the air, on the net side; two feet on the ground never slide through each other.
    if (o.skid && !this.skid && sp > 0.8 && o.stance) { const { L: a, R: b } = o.stance, gap = (this.L.x - this.R.x) * dx + (this.L.z - this.R.z) * dz, to = (a.x - b.x) * dx + (a.z - b.z) * dz; if (Math.abs(to) > 0.3 && gap * Math.sign(to) < 0.25) { const f = to > 0 ? this.L : this.R; if (!f.sw || f.t > f.T * 0.4) this.go(f, 0.17, 0.13, true); f.over = true; } }
    this.skid = !!o.skid;
    let down = 0;
    for (const [k, f, g] of pair) {
      if (o.skid && !f.over) { const q = o.stance[k], u = 1 - Math.exp(-dt * 11); f.x += (q.x - f.x) * u + o.vx * dt * (1 - u); f.z += (q.z - f.z) * u + o.vz * dt * (1 - u); f.h += (0 - f.h) * u; f.sw = false; f.set = true; f.pitch *= 1 - u; continue; }
      if (f.over) { if (!f.sw) f.over = false; else if (o.stance) { f.tx = o.stance[k].x; f.tz = o.stance[k].z; } }
      if (!f.sw) { f.h = 0; f.pitch = Math.max(0, f.pitch - dt * 3.5); continue; }
      f.t += dt; const u = clamp(f.t / f.T, 0, 1), left = Math.max(0, f.T - f.t); let tx, tz;
      if (f.fix || o.stance && !o.skid && o.left > 0 && o.left - left < 0.32) { tx = f.tx; tz = f.tz; } else { // the last steps before a stroke already go to where that foot will stand
        const [rx, rz] = rest(g, left), a = this.hop || !moving ? 0 : s / 2 * (1 - 0.7 * go); tx = rx + dx * a + (moving ? 0 : f.nx || 0); tz = rz + dz * a + (moving ? 0 : f.nz || 0); }
      if (!walk) { const bx = o.x + o.vx * left, bz = o.z + o.vz * left, d = Math.hypot(tx - bx, tz - bz), max = f.fix ? (o.wide || f.over ? 0.72 : 0.6 + 0.04 * Math.min(4, sp)) : REACH; if (d > max) { tx = bx + (tx - bx) * max / d; tz = bz + (tz - bz) * max / d; } }
      const e = ease(u); if (f.over) { f.fx += o.vx * dt; f.fz += o.vz * dt; } const by = f.over ? Math.sin(Math.PI * u) * 0.16 : 0; f.x = mix(f.fx, tx, e) + o.fx * by; f.z = mix(f.fz, tz, e) + o.fz * by; f.h = f.fh * (1 - e) + Math.sin(Math.PI * Math.pow(u, 0.85)) * f.lift; f.pitch = Math.sin(Math.PI * Math.min(1, u * 1.25)) * clamp(0.15 + Math.hypot(tx - f.fx, tz - f.fz) * 0.6, 0.15, 0.6);
      if (u >= 1) { f.sw = false; f.h = 0; f.fh = 0; down++; f.nx = f.nz = 0; o.land?.(f); }
    }
    if (this.hop && !this.L.sw && !this.R.sw) this.hop = false;
    return down;
  }
}

// Stance for a ground stroke, from how the player gets to the ball. 1 = open, 0 = neutral, -1 = closed.
// out = metres still to go towards the hitting side, inn = metres to go forward, speed = metres per second towards the hitting side, r = 0 to 1, fixed for this stroke,
// need = metres per second it takes to get there in time. With time a backhand steps across; hurried, there is only time to plant the outside foot.
const OPEN = { federer: 0.45, nadal: 0.7, djokovic: 0.7, alcaraz: 0.72, sinner: 0.72, wawrinka: 0.55, zverev: 0.65, kyrgios: 0.75 }; // how often a forehand is open when there is a choice
// A one-hander steps across whenever there is a choice; open is the rarest of the three stances, for balls that leave no time. [normally, late]: how often the backhand is open.
const OPEN1 = { federer: [0.03, 0.15], wawrinka: [0.08, 0.3] };
export function stanceFor({ id, wing, hands, out, inn, speed, r, need = 0, slide }) {
  const wide = out > 0.9 || speed > 1.8, step = inn > 0.55, open1 = r > 1 - (OPEN1[id] || OPEN1.wawrinka)[need > 3.6 ? 1 : 0];
  if (slide) return wing === 'fh' ? 1 : hands === 1 ? (open1 ? 0.75 : -0.6) : 0.9; // slides go in off the outside leg; a one-hander slides across
  if (wing === 'fh') return wide ? 0.95 : step ? (r < 0.75 ? 0.05 : 0.5) : r < (OPEN[id] ?? 0.6) ? 0.8 : r < 0.92 ? 0.25 : -0.2;
  if (hands === 1) return open1 && !(step && !wide) ? 0.5 : wide ? -1.2 : step ? -0.15 : -0.4; // a one-handed backhand steps across
  return wide ? (r < (need > 3.6 ? 0.85 : 0.6) ? 0.8 : -0.65) : step ? -0.05 : r < 0.35 ? 0.6 : 0;
}
// The angle of the line between the feet for that stance: 0 = level with the net, 90 degrees = pointing at it.
export const stanceAngle = s => (s > 0 ? mix(66, 12, s) : mix(66, 112, -s)) * Math.PI / 180;
