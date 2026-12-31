// Match simulation: ball flight, bounces, footwork, strokes, opponent and scoring.
// Units are metres and seconds. x is right, y is up, and the near player stands at z > 0.
export const COURT = { half: 11.885, single: 4.115, double: 5.485, service: 6.4, net: 0.914, post: 1.07 };
const G = 9.81, R = 0.033, AREA = 0.5 * 1.21 * Math.PI * R * R / 0.058;
const STEP = 1 / 120;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
// The net rises to the singles sticks, or in doubles to the posts, which stand further out.
export const posts = { x: 5.03 };
export const netHeight = x => COURT.net + (COURT.post - COURT.net) * Math.min(1, Math.abs(x) / posts.x);
// Player numbers: 0 and 1 face each other. In doubles 2 is the partner of 0 and 3 the partner of 1, so odd and even are the two teams. Scores and stats are kept per team.
export const team = i => i & 1;

let seed = 1;
export const setSeed = s => { seed = s >>> 0 || 1; };
export function rnd() { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

// Air at each venue: density relative to sea level at 15 C, and a light steady breeze in m/s.
export const air = { rho: 1, wx: 0, wz: 0 };
// Spin is an angular velocity vector in rad/s. Drag and lift follow wind tunnel fits for tennis balls:
// lift = 1 / (2 + v/(Rw)), and drag rises with spin from about 0.51 to 0.62. Spin fades a little in flight.
function accel(b, vx, vy, vz, o) {
  const ux = vx - air.wx, uz = vz - air.wz, v = Math.sqrt(ux * ux + vy * vy + uz * uz) || 1e-6, w = Math.sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz), S = R * w / v, k = AREA * air.rho * v;
  const drag = k * (0.507 + 0.24 * S / (1 + S)); o.x = -drag * ux; o.y = -G - drag * vy; o.z = -drag * uz;
  if (w > 1) { const l = k / (2 + 1 / S) / w; o.x += l * (b.wy * uz - b.wz * vy); o.y += l * (b.wz * ux - b.wx * uz); o.z += l * (b.wx * vy - b.wy * ux); }
}
const a1 = {}, a2 = {};
export function fly(b, dt) {
  accel(b, b.vx, b.vy, b.vz, a1); const h = dt / 2; accel(b, b.vx + a1.x * h, b.vy + a1.y * h, b.vz + a1.z * h, a2);
  b.x += b.vx * dt + a1.x * dt * h; b.y += b.vy * dt + a1.y * dt * h; b.z += b.vz * dt + a1.z * dt * h;
  b.vx += a2.x * dt; b.vy += a2.y * dt; b.vz += a2.z * dt; const f = 1 - 0.045 * dt; b.wx *= f; b.wy *= f; b.wz *= f;
}

// The surface is not perfectly even. The same spot always plays the same, so both players can read it.
const spotAt = (x, z) => { const h = Math.sin(Math.round(x * 9) * 12.9898 + Math.round(z * 9) * 78.233) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; };
// Impact with a gripping or sliding surface. The court's own friction, elasticity and speed drive it.
// A ball that slides the whole time loses speed to friction. One that bites stores a little stretch in the felt,
// so it leaves with slightly more spin than plain rolling. That is what makes heavy topspin jump.
const BITE = 0.1, UNEVEN = { clay: 0.022, grass: 0.03, hard: 0.006 };
export function bounce(b, court) {
  const vn = -b.vy; if (vn <= 0) return; const uneven = vn > 2 ? (UNEVEN[court.surface] || 0) * spotAt(b.x, b.z) : 0;
  const e = clamp((court.elasticity * 0.97 - 0.0065 * vn) * (1 + uneven), 0.45, 0.9);
  const mu = clamp(court.friction - 0.13 * court.speed, 0.3, 0.9);
  // Velocity of the contact point: v + w x r, with r = (0, -R, 0).
  const sx = b.vx + b.wz * R, sz = b.vz - b.wx * R, s = Math.hypot(sx, sz);
  if (s > 1e-6) {
    const grip = s * (1 + BITE) / (1 + 1 / 0.55), j = Math.min(mu * (1 + e) * vn, grip), jx = -j * sx / s, jz = -j * sz / s;
    b.vx += jx; b.vz += jz;
    b.wz += jx / (0.55 * R); b.wx -= jz / (0.55 * R);
  }
  b.vy = e * vn; b.y = R; b.wy *= 0.7;
}

function spinFor(vx, vz, top, side) {
  // Topspin turns about the horizontal axis square to travel.
  const h = Math.hypot(vx, vz) || 1;
  return { wx: top * vz / h, wy: side, wz: -top * vx / h };
}

// Find the launch that lands on the target at close to the wanted speed and clears the net.
export function solveShot(p, tx, tz, speed, top, side, margin, arc = 0) {
  let best = null;
  const flight = (az, el, sp) => {
    const vx = Math.sin(az) * Math.cos(el) * sp, vz = Math.cos(az) * Math.cos(el) * sp;
    const b = { x: p.x, y: p.y, z: p.z, vx, vy: Math.sin(el) * sp, vz, ...spinFor(vx, vz, top, side) };
    let clear = 9, t = 0;
    while (b.y > R && t < 5) {
      const z0 = b.z, y0 = b.y, x0 = b.x; fly(b, 1 / 60); t += 1 / 60;
      if (z0 * b.z <= 0 && z0 !== b.z) { const u = z0 / (z0 - b.z); clear = lerp(y0, b.y, u) - netHeight(lerp(x0, b.x, u)); }
    }
    return { b, clear, t };
  };
  const D = Math.hypot(tx - p.x, tz - p.z);
  // Lobs and drop shots start from a chosen height of arc, and the speed follows from it.
  if (arc) {
    for (let el = arc, n = 0; n < 8; n++, el += 0.07) {
      let az = Math.atan2(tx - p.x, tz - p.z), lo = 4, hi = 34, r;
      for (let i = 0; i < 14; i++) { const sp = (lo + hi) / 2; r = flight(az, el, sp); const dx = r.b.x - p.x, dz = r.b.z - p.z; if (Math.hypot(dx, dz) > D) hi = sp; else lo = sp; az += (Math.atan2(tx - p.x, tz - p.z) - Math.atan2(dx, dz)) * 0.7; }
      best = { az, el, sp: (lo + hi) / 2, top, side, t: r.t, clear: r.clear }; if (r.clear >= margin) break;
    }
    return best;
  }
  for (let sp = speed, n = 0; n < 30; n++, sp *= 0.97) {
    let az = Math.atan2(tx - p.x, tz - p.z), lo = -0.35, hi = 0.75, r;
    for (let i = 0; i < 13; i++) {
      const el = (lo + hi) / 2; r = flight(az, el, sp);
      const dx = r.b.x - p.x, dz = r.b.z - p.z, d = Math.hypot(dx, dz);
      if (d > D) hi = el; else lo = el;
      az += (Math.atan2(tx - p.x, tz - p.z) - Math.atan2(dx, dz)) * 0.7;
    }
    const el = (lo + hi) / 2, miss = Math.hypot(r.b.x - tx, r.b.z - tz);
    best = { az, el, sp, top, side, t: r.t, clear: r.clear, miss };
    if (r.clear >= margin && miss < 0.8) break;
  }
  return best;
}
export function launch(b, s) {
  b.vx = Math.sin(s.az) * Math.cos(s.el) * s.sp; b.vz = Math.cos(s.az) * Math.cos(s.el) * s.sp; b.vy = Math.sin(s.el) * s.sp;
  Object.assign(b, spinFor(b.vx, b.vz, s.top, s.side));
}

const RPM = Math.PI / 30;
export const STROKES = {
  normal: { v: 30, dv: 7, top: 1500, lift: 9, margin: 0.55, depth: 9.1, risk: 0.85 },
  topspin: { v: 27, dv: 6, top: 2300, lift: 20, margin: 0.85, depth: 9.0, risk: 0.72 },
  power: { v: 37, dv: 9, top: 900, lift: 5, margin: 0.16, depth: 9.6, risk: 1 }, // called Flat in the game
  slice: { v: 21, dv: 3, top: -1700, lift: 0, margin: 0.35, depth: 9.0, risk: 0.75 },
  drop: { v: 13, dv: 1, top: -2300, lift: 0, arc: 0.2, margin: 0.25, depth: 2.6, risk: 1.0 },
  lob: { v: 21, dv: 1, top: 1500, lift: 6, arc: 0.75, margin: 3, depth: 10.3, risk: 0.9 },
};
// Overheads. Going back for a lob is slower than running: turn = seconds to turn sideways, speed = metres per second while still facing the ball, from = metres back that cost nothing.
// run = metres back beyond which a player who gives up the overhead turns round and runs, and cannot change their mind. near and far = metres from the net between which a smash fades from full to soft,
// back = metres of retreat that count as much, pace = share of the pace lost, err = extra spread. flat = how much lower a lob hit in balance flies (radians): less time to get under it. high = metres up at which a ball counts as a lob. safe = how much shorter the computer aims its own lobs.
export const OVER = { turn: 0.3, speed: 3.2, from: 0.7, run: 1.5, near: 5, far: 9, back: 5, pace: 0.32, err: 1.3, flat: 0.06, high: 3.5, safe: 0.5 };
// A player's own version of a stroke. Federer's slice is a knife: quick, close to the net and heavily underspun (measured at about 3,700 rpm in match film), so it stays low.
// hard = metres per second added by a full hold of the button, deep = metres of length added by it.
export const OWN = { federer: { slice: { v: 24.8, hard: 1.8, deep: 1.6, dv: 3, top: -3400, lift: 0, margin: 0.1, depth: 7.6, risk: 0.75 } } };
// How long a person's player takes to read a shot before running for it, in seconds.
export const HUMAN = { react: 0.2 };
export const WEAK = { short: 8, from: 0.73 };
export const CPU = { short: 0.95, base: 0.15, slow: 15.5, slowUp: 0.45, gap: 0.6, reach: 13.4, open: 0.9, wide: 3.5, more: 0.35, go: 1 };
export const RUSH = { from: 1.25, q: 0.45, flat: 0.8 };
// Holding Topspin adds a little speed and a little risk. Flat: risk on a tap, what a hold adds, how fast it climbs in a bad moment, extra speed when set, then spread up and sideways.
export const HOLD = { low: 0.25, top: 2.5, topV: 3, risk: 0.3, late: 0.2, heavy: 0.7 }, FLAT = { base: 0.3, hold: 0.3, trouble: 4.2, far: 0.5, q: 2, line: 12.6, set: 0.25, up: 0.008, side: 0.5, slow: 0.13, back: 0.15, ready: 0.12, low: 0.6, deep: 10.5 };
// Aiming at the corners, Topspin (risk) and Flat (flat): aim closer to a line than `from` (metres from the middle) and the spread grows, more when deep, and much more when late or running.
export const EDGE = { from: 2.3, full: 3.5, risk: 0.15, late: 1.2, flat: 0.3, free: 0.5 };
// How much of the trouble caused by a heavy or stretching ball the smartest level shrugs off: control against heavy topspin, and length of a rushed reply.
export const CALM = { heavy: 0.75, short: 0.35 };
// Hard limits in m/s from the player's own power settings, whatever the level or the time a button is held.
export const SET = 0.1; // how much faster a full shot can be when the player is set early
export const capServe = s => (158 + s.svP * 1.04) / 3.6, capShot = (s, fh) => (fh ? 100 + s.fhP * 0.9 : 95 + s.bhP * 0.9) / 3.6;
// Top men run at about 6 m/s at most and need roughly a second to get there, so a ball far enough away is a winner.
export const ACCEL = 9.5;
// Footing: clay gives and lets players slide into the ball, grass is a touch slippery on the first step.
export const FOOTING = { hard: { go: 9.5, stop: 11.5 }, clay: { go: 9.2, stop: 8.2 }, grass: { go: 9.1, stop: 9.6 } };
// Running has weight. Push-off is strongest from a standstill and fades with speed; stopping or cutting across is easy at a jog and hard at a sprint;
// and turning right round from a sprint costs a planted step. fade, stop, side = share of the grip lost at full speed, plant = longest planted step in seconds, from = speed it starts at.
// Serve targets, metres from the centre line and from the net, and the area a returner may wait in.
export const SERVE = { mid: 2.05, wide: 3.95, tee: 0.22, pull: 0.95, short: 4.2, deep: 5.95 };
export const RETURN = { x0: 1.4, x1: 5.7, z0: 8.5, z1: 16.4, second: 0.7, lean: 0.8 };
// Sliding into a stroke: how long before contact it may start, the sideways speed it needs (m/s), then the chance and length in seconds on each surface.
export const GROUND = /forehand|backhand/, SLIDE = { lead: 0.24, speed: 3, clay: { chance: 1, time: 0.36 }, hard: { chance: 0.85, time: 0.26 }, grass: { chance: 0.4, time: 0.22 },
  // How readily each player slides away from clay: [forehand, backhand]. Sinner, Alcaraz and Djokovic do it off both legs, Federer rarely.
  who: { sinner: [0.95, 0.95], djokovic: [0.9, 1], alcaraz: [0.95, 0.9], nadal: [0.55, 0.45], wawrinka: [0.4, 0.25], federer: [0.35, 0.2], zverev: [0.7, 0.8], kyrgios: [0.6, 0.45] } };
// The chance of a slide into this ball: v = running speed, late = metres the player will still be short of it at contact.
export const slideChance = (id, wing, k, v, late) => { const own = (SLIDE.who[id] || [0.6, 0.6])[wing === 'fh' ? 0 : 1], need = clamp((v - 2.8) / 1.4, 0.15, 1) * 0.65 + clamp(late / 0.6, 0, 1) * 0.35; return SLIDE[k].chance * (k === 'clay' ? 0.7 + 0.3 * own : own) * (k === 'clay' ? 0.55 + 0.45 * need : need); };
export const TURN = { boost: 1.08, fade: 0.42, stop: 0.5, side: 0.38, plant: 0.2, from: 3, brake: 6.8, back: 4.5 };
// Two people playing each other online. Solo play does not use any of this. serve = share of the usual serve speed, react and read = seconds before a player runs for a rally ball and for a serve,
// turn = share of the usual cost of stopping and turning at speed, grip = extra push-off, err = share of the usual spread, edge = share of the extra spread near the lines, on Topspin and Flat.
// guess and save = turn and grip while returning a serve, so that leaning the wrong way before the serve can still be put right. lean = fastest move (m/s) while the server is swinging.
export const DUEL = { serve: 0.96, react: 0.16, read: 0.1, turn: 0.5, grip: 1.08, err: 0.9, edge: 0.8, guess: 0, save: 1.5, lean: 2.4 };
// A person playing the computer: lean as above; steady = how much of the sideways spread of a rally shot is taken away when it is hit on the run. Turning and grip stay as they are, or the computer never hits an ace.
export const SOLO = { lean: 2.4, steady: 0.5 };
export const LEVELS = {
  easy: { name: 'Easy', err: 1.9, pace: 0.8, run: 0.84, react: 0.42, aim: 0.45 },
  medium: { name: 'Medium', err: 1.5, pace: 0.9, run: 0.92, react: 0.33, aim: 0.65 },
  hard: { name: 'Hard', err: 1.2, pace: 1, run: 0.97, react: 0.28, aim: 0.82 },
  pro: { name: 'Pro', err: 1.0, pace: 1.06, run: 1.02, react: 0.2, aim: 0.95 },
  // Half way: reads the play like Legend some of the time, and still gives away a few errors.
  elite: { name: 'Elite', err: 0.6, pace: 1.08, run: 1.03, react: 0.15, aim: 0.98, smart: 0.8 },
  // Same speed limits as Pro. It reads the play sooner, misses less, and attacks the open court with depth and angle.
  legend: { name: 'Legend', err: 0.38, pace: 1.1, run: 1.04, react: 0.1, aim: 1, smart: 1 },
};

export class Player {
  constructor(info, side, clips, level) {
    this.info = info; this.side = side; this.s = info.skill; this.level = level; this.human = !level;
    this.scale = info.height / 100 / 18.25; this.mir = info.hand === 'L' ? -1 : 1;
    this.slide = 0; this.split = 0; this.x = 0; this.z = side * 12.6; this.vx = this.vz = 0; this.stam = 1;
    this.max = (4.7 + this.s.speed / 60 * 1.4) * (level ? level.run : 1.02);
    this.clips = {};
    for (const k in info.clips) {
      const c = clips[info.clips[k]], hit = Math.round((c.info || [0])[0]), h = c.head[Math.min(hit, c.n - 1)];
      // The near player is turned half a circle to face the net.
      const f = -side;
      this.clips[k] = { key: info.clips[k], n: c.n, hit, throwAt: c.info && c.info[2], ox: h[0] * this.scale * this.mir * f, oy: h[1] * this.scale, oz: h[2] * this.scale * f };
    }
    this.reset();
  }
  reset() { this.stroke = null; this.plan = null; this.swing = null; this.charge = 0; this.buffer = null; this.aimX = this.aimZ = 0; this.moveX = this.moveZ = 0; this.home = null; this.think = 0; this.act = 'wait'; }
  clipFor(type, wing, volley) {
    if (volley === 'smash') return this.clips.smash;
    if (volley === 'half') return this.clips[wing === 'fh' ? 'fhS' : 'bhS']; // the lowest contact of all the strokes, played short
    if (volley) return this.clips[wing === 'fh' ? 'vfh' : 'vbh'];
    if (type === 'slice' || type === 'drop') return this.clips[wing === 'fh' ? 'fhS' : 'bhS'];
    return (type === 'power' && this.clips[wing + 'A']) || this.clips[wing];
  }
}

// Half volley: the ball is met within HALF seconds of its bounce, below the knee, with a short push. BLOCK slows the swing so only its middle is seen.
export const HALF = 0.13, BLOCK = 0.35;
const touch = (s, fh) => ((fh ? s.volF : s.volB) * 0.7 + s.drop * 0.3) / 50;
const FOLLOW = 0.85; // seconds of follow-through shown after a stroke
// won = points, errors = every missed ball except double faults, unforced = the part of those hit from a comfortable position, in = first serves in, serves = service points,
// serve and top = fastest serve and fastest other shot in m/s. For each player: won = own aces + winners + the other's errors + the other's double faults.
export const newStats = () => ({ rally: 0, points: 0, shots: 0, won: [0, 0], aces: [0, 0], df: [0, 0], winners: [0, 0], errors: [0, 0], unforced: [0, 0], in: [0, 0], serves: [0, 0], serve: [0, 0], top: [0, 0] });
export class Match {
  constructor(o) {
    this.court = o.court; const W = o.wind || 0, wa = rnd() * 6.283; Object.assign(air, { rho: o.rho || 1, wx: Math.cos(wa) * W, wz: Math.sin(wa) * W }); this.foot = FOOTING[o.court.surface] || FOOTING.hard; this.cast(o); posts.x = this.wide > COURT.single ? 6.4 : 5.03;
    this.assist = o.assist !== false; this.practice = !!o.practice; this.best = o.best || 0; this.games = o.games || 3; this.sets = o.sets || 1; this.tbMode = o.tbMode || 'standard';
    this.t = 0; this.events = []; this.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
    this.score = { pts: [0, 0], games: [0, 0], sets: [0, 0], done: [], server: rnd() < 0.5 ? 0 : 1, tb: false };
    if (o.score) this.score = o.score;
    this.stats = newStats(); if (o.stats) for (const k in this.stats) if (o.stats[k] !== undefined) this.stats[k] = structuredClone(o.stats[k]);
    this.over = false; this.fault = 0; this.setupPoint();
  }
  // Doubles (doubles.js) replaces the short methods from here to the next empty line; everything else is shared.
  cast(o) { this.wide = COURT.single; this.duel = o.p2Human ? DUEL : null; this.p = [new Player(o.players[0], 1, o.clips, o.auto ? LEVELS[o.auto] : null), new Player(o.players[1], -1, o.clips, o.p2Human ? null : LEVELS[o.level || 'medium'])]; }
  get returner() { return 1 - this.server; }
  foes(i) { return [1 - i]; }
  owes(i) { return this.last !== i; } // is it this player's turn to hit?
  rival(i) { return this.p[1 - i]; } // the opponent this player watches
  oppUp(i) { return Math.abs(this.p[1 - i].z) < 7; }
  assign() {} mayPlay() { return true; } whiffed() {} afterShot() {}
  homeFor(p) { const L = this.path && this.path.land; return p.home || { x: L ? L.x * -0.12 : 0, z: p.side * (p.net ? 3.4 : this.court.surface === 'clay' ? 13.6 : 13.1) }; }
  restSpot(p) { return { x: p.x * 0.6, z: p.side * 12.8 }; }
  serveMove(p) { const k = -this.sx; return { x: k * clamp((p.x + p.moveX * 1.5) * k, RETURN.x0, RETURN.x1), z: p.side * clamp((p.z + p.moveZ * 1.5) * p.side, RETURN.z0, RETURN.z1) }; } // choosing where to return from

  emit(type, d) { this.events.push({ type, ...d }); }
  get server() { const s = this.score; if (!s.tb) return s.server; const n = s.pts[0] + s.pts[1]; return ((n + 1) >> 1) % 2 ? 1 - s.server : s.server; }
  get deuceCourt() { return (this.score.pts[0] + this.score.pts[1]) % 2 === 0; }
  // Practice: the opponent feeds an easy ball and both players rally until someone misses.
  setupFeed() {
    const [a, b] = this.p, base = this.court.surface === 'clay' ? 13.4 : 12.9; a.reset(); b.reset();
    Object.assign(a, { x: 0, z: base, vx: 0, vz: 0, lost: false, act: 'ret' }); Object.assign(b, { x: 0, z: -base, vx: 0, vz: 0, lost: false, act: 'ret' });
    Object.assign(this, { phase: 'feed', phaseT: 0, serving: null, path: null, live: false, hits: 0, last: 1, bounces: 0, isServe: false, fault: 0, fed: null }); this.ball.held = 1;
  }
  stepFeed() {
    const p = this.p[1], b = this.ball, c = p.clips.fh, lead = 0.35, hit = Math.min(c.hit / 30, 0.8);
    if (!p.swing) { if (this.phaseT > 0.9) p.swing = { clip: c, t0: this.t + hit - c.hit / 30, hitT: this.t + hit, until: this.t + hit + Math.min(0.62, (c.n - c.hit) / 30), done: true, w: 'fh' }; return; }
    const left = p.swing.hitT - this.t, at = { x: p.x + c.ox, y: c.oy, z: p.z + c.oz }; if (left > lead) return;
    b.held = -1; const f = this.fed ||= this.handAt ? this.handAt(1) : { x: p.x - 0.3, y: 1.2, z: p.z + 0.3 }, k = clamp(1 - left / lead, 0, 1);
    b.x = lerp(f.x, at.x, k); b.z = lerp(f.z, at.z, k); b.y = lerp(f.y, at.y, k) + 0.9 * k * (1 - k);
    if (left > 0) return;
    Object.assign(b, at); const s = solveShot(b, (rnd() - 0.5) * 3.6, 7.6 + rnd() * 1.4, 22, 1800 * RPM, 0, 0.7); launch(b, s); this.phase = 'rally'; this.phaseT = 0; this.afterHit(1, 'stroke', s.sp, 1);
  }
  setupPoint() {
    if (this.tbMode === 'tiebreak' && !this.score.tb && this.score.games[0] === 0 && this.score.games[1] === 0 && this.score.done.length === 0) this.score.tb = true;
    if (this.practice) return this.setupFeed(); this.place();
  }
  place() {
    const i = this.server, S = this.p[i], C = this.p[1 - i];
    S.reset(); C.reset();
    this.sx = S.side * (this.deuceCourt ? 1 : -1);
    S.x = this.sx * 0.9; S.z = S.side * (COURT.half + 0.35); S.vx = S.vz = 0;
    const R_ = this.stand(C); C.x = -this.sx * R_.x; C.z = C.side * R_.z; C.vx = C.vz = 0;
    S.act = 'servewait'; C.act = 'ret'; this.phase = 'serve'; this.phaseT = 0; this.serving = null; this.path = null; this.live = false; this.hits = 0; this.last = i; this.bounces = 0;
    this.aiServeAt = 1.6 + rnd() * 0.8;
  }
  // ---- input for the human player
  press(type, idx = 0) {
    const p = this.p[idx]; if (!p.human || this.over) return;
    const drive = t => t === 'topspin' || t === 'power';
    if (this.phase === 'serve' && this.server === idx && this.serving) { const S = this.serving; if (S.held && drive(S.type) && drive(type)) S.type = type; return; }
    if (this.phase === 'serve' && this.server === idx) { if (!this.serving && this.phaseT > 0.4) this.startServe(type); return; }
    if (this.phase !== 'rally' || !this.mayPlay(idx, type)) return;
    // A second tap of Slice soon after the first is a lob.
    if (type === 'slice') { const again = this.t - (p.tapT || -9) < 0.4; p.tapT = this.t; if (again) type = 'lob'; } else p.tapT = -9;
    if (team(this.last) === team(idx)) { p.buffer = { type, t: this.t }; p.held = true; return; }
    // The last button pressed is the shot that counts, right up to contact. Its power is built up from its own press,
    // except between Topspin and Flat with the finger still down: sliding from one to the other keeps the power.
    if (p.stroke !== type && !(p.held && drive(p.stroke) && drive(type))) p.charge = 0; p.held = true; if (p.swing && !p.swing.done) this.reswing(p, type); else { p.stroke = type; p.plan = null; }
  }
  // Another shot chosen during the backswing: same ball, same meeting point. The arm changes over only while there is time for it to look like one swing.
  reswing(p, type) {
    const P = p.plan, s = p.swing; if (p.stroke === type) return; p.stroke = type; if (!P || P.kind || s.hitT - this.t < 0.26) return;
    const c = p.clipFor(type, P.w, P.kind); if (c === s.clip) return; P.x = P.bx - c.ox; P.z = P.bz - c.oz; P.c = c;
    s.clip = c; s.t0 = s.hitT - c.hit / 30; s.until = s.hitT + Math.min(FOLLOW, (c.n - c.hit) / 30);
  }
  release(idx = 0) { this.p[idx].held = false; if (this.serving && this.server === idx) this.serving.held = false; }
  startServe(type) {
    const p = this.p[this.server], c = p.clips.serve;
    if (type === 'lob') type = 'topspin';
    this.serving = { type, t: 0, c, held: true, charge: 0, thrown: false }; p.act = 'serve'; p.actT = 0;
  }
  tick(dt) {
    this.acc = (this.acc || 0) + dt;
    while (this.acc >= STEP) { this.acc -= STEP; const n = this.p.length, w = this.was ||= Array.from({ length: n + 1 }, () => ({})); for (let i = 0; i < n; i++) { const p = this.p[i], o = w[i]; o.x = p.x; o.z = p.z; o.vx = p.vx; o.vz = p.vz; } Object.assign(w[n], { x: this.ball.x, y: this.ball.y, z: this.ball.z }); this.step(STEP); }
  }
  // What to draw. The match moves in fixed steps that never line up with the screen's own, so pictures are taken between the last two steps. i = player, or -1 for the ball.
  seen(i) {
    if (!this.was) return null; const n = this.p.length, body = i >= 0, j = body ? i : n, u = clamp((this.acc || 0) / STEP, 0, 1), a = this.was[j], b = body ? this.p[i] : this.ball, o = (this.now ||= Array.from({ length: n + 1 }, () => ({})))[j], far = Math.hypot(b.x - a.x, b.z - a.z) > (body ? 0.3 : 1) ? 1 : u;
    o.t = this.t - STEP * (1 - u); for (const k of body ? ['x', 'z', 'vx', 'vz'] : ['x', 'y', 'z']) o[k] = lerp(a[k], b[k], far); return o;
  }
  step(dt) {
    this.t += dt; this.phaseT += dt;
    if (this.phase === 'serve') this.stepServe(dt); else if (this.phase === 'feed') this.stepFeed();
    if (this.phase === 'rally' || this.phase === 'dead') { this.stepBall(dt); }
    for (let i = 0; i < this.p.length; i++) this.stepPlayer(i, dt);
    if (this.phase === 'dead' && this.phaseT > this.deadFor && !this.over) this.setupPoint();
  }
  stepServe(dt) {
    const i = this.server, p = this.p[i], b = this.ball, S = this.serving;
    b.held = i;
    if (!S) { if (!p.human && this.phaseT > this.aiServeAt) this.startServe(this.fault ? 'topspin' : rnd() < 0.55 ? 'power' : rnd() < 0.5 ? 'slice' : 'topspin'); return; }
    S.t += dt; if (S.held) S.charge = Math.min(1, S.charge + dt / 1.1);
    const hit = S.c.hit / 30, th = (S.c.throwAt || S.c.hit - 26) / 30;
    p.actT = S.t;
    const hx = p.x + S.c.ox, hz = p.z + S.c.oz, hy = S.c.oy;
    if (S.t >= th) {
      b.held = -1;
      if (!S.from) S.from = this.handAt ? this.handAt(i) : { x: p.x + 0.3 * p.side, y: 1.7, z: p.z - p.side * 0.3 };
      const T = hit - th, u = Math.min(S.t - th, T), k = u / T;
      b.x = lerp(S.from.x, hx, k); b.z = lerp(S.from.z, hz, k); b.y = lerp(S.from.y, hy, k) + 0.5 * G * u * (T - u);
    }
    if (S.t >= hit) {
      Object.assign(b, { x: hx, y: hy, z: hz }); this.hitServe(i, S);
      p.act = 'serve'; p.swing = { clip: S.c, t0: this.t - hit, hitT: this.t, until: this.t + Math.min(0.75, (S.c.n - S.c.hit) / 30), serve: true, done: true };
      this.serving = null; this.phase = 'rally'; this.phaseT = 0;
    }
  }
  hitServe(i, S) {
    const p = this.p[i], sk = p.s, L = p.level, second = this.fault === 1, dir = -p.side;
    const boxSign = -this.sx, C = this.p[this.returner], k = this.deuceCourt ? 0 : 1; let at;
    if (p.human) at = this.serveAim(p, S.type);
    else { // the computer looks at where the returner stands: more to the middle when they wait wide, more out wide when they cover the middle
      const gap = clamp((C.x * boxSign - 3.5) * L.aim * 0.2, -0.25, 0.25), u = rnd(), wide = 0.45 - gap, tee = 0.38 + gap;
      at = this.serveSpot((u < wide ? 1 : u < wide + tee ? -1 : 0) * (0.6 + 0.4 * rnd()) * Math.min(1, 0.92 * L.aim), 0, S.type);
    }
    if (C.human) (C.spot ||= [])[k] = { x: C.x * boxSign, z: C.z * C.side };
    const ty = S.type === 'topspin' ? { v: 45, top: 2900, side: 60 } : S.type === 'slice' ? { v: 49, top: 900, side: 190 } : S.type === 'power' ? { v: 57, top: 700, side: 20 } : { v: 47, top: 1600, side: 60 };
    const svFat = 0.86 + 0.14 * p.stam;
    const svBonus = !L && S.charge > 0.65 ? (S.charge - 0.65) * 0.14 : 0; let v = (ty.v + sk.svP / 60 * 6) * (L ? L.pace * 0.97 : 0.88 + 0.12 * S.charge + svBonus) * svFat; if (second && S.type !== 'power') v *= 0.88; v = Math.min(v, capServe(sk) * (0.985 + svBonus * 0.35) * svFat); if (this.duel) v *= this.duel.serve;
    const svCost = S.type === 'power' ? 0.032 : S.charge > 0.65 ? 0.02 : 0.01;
    p.stam = clamp(p.stam - svCost * (1.2 - Math.min(0.4, (sk.stam ?? 65) * 0.004)), 0.42, 1);
    const riskV = S.type === 'power' ? 1.35 : S.type === 'normal' ? 1 : 0.7;
    const err = (1.35 - sk.svC / 100 - sk.svP / 400) * riskV * (second ? 0.6 : 1) * (L ? L.err ** 0.5 : 0.85);
    const s = solveShot(this.ball, boxSign * at.across, dir * at.depth, v, ty.top * RPM, -ty.side * p.mir * dir * -1, S.type === 'power' ? 0.07 : 0.14);
    s.el += gauss() * 0.0125 * err; s.az += gauss() * (p.human ? 0.011 : 0.017) * err; s.sp = Math.min(s.sp * (1 + gauss() * 0.012), capServe(sk));
    launch(this.ball, s); this.isServe = true; this.afterHit(i, S.type, s.sp, 1);
    // What the computer remembers for later points: where this serve went, as anyone could see. It never reads the stick.
    if (p.human && this.path.land) (this.lean ||= [0, 0])[k] = lerp(this.lean[k], clamp((this.path.land.x * boxSign - SERVE.mid) / 1.9, -1, 1), 0.3);
  }
  afterHit(i, type, speed, q) {
    this.hitT = this.t; if (this.isServe) this.heavy = 0;
    this.last = i; this.hits++; this.bounces = 0; this.live = true; this.netTouch = false; this.stats.shots++;
    this.path = this.predict(); for (const n of this.foes(i)) this.p[n].split = 0.34; { const first = this.isServe && this.hits === 1, st = first ? this.stats.serve : this.stats.top; st[team(i)] = Math.max(st[team(i)], speed); this.easy = !first && this.hits > 2 && q > 0.5; }
    for (const n of this.foes(i)) { const o = this.p[n]; o.plan = null; o.stroke = null; if (!o.swing?.done) o.swing = null; o.think = o.level ? o.level.react * (1.3 - o.s.reflex / 100) + 0.05 : this.duel ? (this.isServe && this.hits === 1 ? this.duel.read : this.duel.react) : HUMAN.react; if (o.level && this.isServe && this.hits === 1) o.think = Math.max(o.think, HUMAN.react); o.home = null; o.lost = false; o.z0 = Math.abs(o.z); o.turned = false; } this.assign(); // reading a serve takes the computer as long as it takes you
    for (const n of this.foes(i)) { const o = this.p[n]; if (o.human && o.buffer && (o.held || this.t - o.buffer.t < (o.buffer.type === 'lob' ? 1 : 0.35)) && this.mayPlay(n, o.buffer.type)) { o.stroke = o.buffer.type; o.charge = 0; o.held = true; }
    o.buffer = null; } this.emit('hit', { i, shot: type, speed, q, serve: this.isServe && this.hits === 1 });
  }
  predict() {
    const b = { ...this.ball }, out = []; let n = 0, t = this.t;
    for (let k = 0; k < 600 && n < 2; k++) {
      const z0 = b.z, y0 = b.y, x0 = b.x; fly(b, STEP); t += STEP;
      // Measured where the ball crosses the net, exactly as stepBall() does. A quick serve travels half a metre in one step and drops several centimetres, so looking only at the end of the step called good serves into the net: no landing mark, and nobody could play them.
      if (z0 * b.z <= 0 && z0 !== b.z) { const u = z0 / (z0 - b.z), nx = lerp(x0, b.x, u); if (Math.abs(nx) < 6.4 && lerp(y0, b.y, u) < netHeight(nx) + R) { this.pathNet = true; out.net = true; return out; } }
      if (b.y <= R && b.vy < 0) { bounce(b, this.court); n++; if (n === 1) out.land = { x: b.x, z: b.z }; }
      out.push({ t, x: b.x, y: b.y, z: b.z, n, v: Math.hypot(b.vx, b.vz) });
    }
    this.pathNet = false; return out;
  }
  stepBall(dt) {
    const b = this.ball, z0 = b.z, y0 = b.y, x0 = b.x; if (b.held >= 0) return;
    fly(b, dt);
    if (z0 * b.z <= 0 && z0 !== b.z) {
      const u = z0 / (z0 - b.z), y = lerp(y0, b.y, u), nx = lerp(x0, b.x, u), h = netHeight(nx), over = y - h;
      if (Math.abs(nx) < 6.4 && over < R) {
        const dir = Math.sign(b.vz) || 1, speed = Math.hypot(b.vx, b.vy, b.vz);
        if (over > -R * 0.9) { // The tape: a soft rounded edge. How far the ball sits above it decides whether it climbs over or falls back.
          const k = clamp(over / R, -0.9, 1), ny = k * 0.5 + 0.5, nz = -dir * Math.sqrt(1 - ny * ny), vn = b.vy * ny + b.vz * nz;
          if (vn < 0) { const j = -(1 + 0.32) * vn; b.vy += j * ny; b.vz += j * nz; } b.vx *= 0.8; b.vz *= 0.72; b.wx *= -0.3; b.wy *= 0.4; b.wz *= 0.4; b.y = h + R + 0.004; b.z = (b.vz * dir > 0 ? 1 : -1) * dir * 0.03;
          this.netTouch = true; this.emit('net', { cord: true, x: nx, y: h, v: speed * 0.35, dir }); this.path = b.vz * dir > 0 ? this.predict() : null;
        } else { b.x = nx; b.y = y; b.z = -dir * 0.07; b.vz = -dir * Math.min(1.1, Math.abs(b.vz) * 0.05); b.vx *= 0.15; b.vy *= 0.2; b.wx = b.wy = b.wz = 0; this.emit('net', { x: nx, y, v: speed, dir }); this.path = null; }
      }
    }
    if (b.y <= R && b.vy < 0) {
      const hard = -b.vy; bounce(b, this.court); if (hard > 0.8) this.emit('bounce', { x: b.x, z: b.z, v: hard, vx: b.vx, vz: b.vz });
      if (this.phase === 'rally') this.onBounce();
    }
    if (Math.abs(b.z) > 19 || Math.abs(b.x) > 11) {
      if (this.phase === 'rally') { if (this.bounces >= 1) this.point(team(this.last), this.isServe && this.hits === 1 ? 'ace' : 'winner'); else this.missed('out'); }
      const lim = 19.2; if (Math.abs(b.z) > lim) { b.z = Math.sign(b.z) * lim; b.vz *= -0.15; b.vx *= 0.4; } if (Math.abs(b.x) > 11) { b.x = Math.sign(b.x) * 11; b.vx *= -0.2; }
    }
  }
  onBounce() {
    const b = this.ball, L = this.last, side = this.p[L].side; this.bounces++;
    if (this.bounces === 1) {
      const e = R + 0.02, over = b.z * side < 0;
      let ok = over && Math.abs(b.x) <= this.wide + e && Math.abs(b.z) <= COURT.half + e;
      if (this.isServe && this.hits === 1) ok = over && Math.abs(b.z) <= COURT.service + e && b.x * -this.sx >= -e && Math.abs(b.x) <= COURT.single + e;
      this.emit('land', { ok, x: b.x, z: b.z }); if (!ok) this.missed(over ? 'out' : 'net');
    } else this.point(team(L), this.isServe && this.hits === 1 ? 'ace' : 'winner');
  }
  missed(why) {
    if (this.isServe && this.hits === 1) {
      if (this.fault === 0) { this.fault = 1; this.phase = 'dead'; this.phaseT = 0; this.deadFor = 1.3; this.emit('fault', { why }); return; }
      this.stats.df[team(this.last)]++; this.point(1 - team(this.last), 'double'); return;
    }
    this.point(1 - team(this.last), why);
  }
  point(w, why) {
    if (this.practice) {
      const n = Math.max(0, this.hits - (why === 'out' || why === 'net' ? 2 : 1)), record = n > this.best; this.best = Math.max(this.best, n); this.phase = 'dead'; this.phaseT = 0; this.deadFor = 1.7;
      for (const p of this.p) { p.stroke = null; p.plan = null; p.home = null; } this.emit('rally', { n, why, record }); return;
    }
    const st = this.stats, s = this.score; st.points++; st.rally += this.hits; st.won[w]++; st.serves[team(this.server)]++; if (!this.fault) st.in[team(this.server)]++;
    if (why === 'ace') st.aces[w]++; else if (why === 'winner') st.winners[w]++; else if (why !== 'double') { st.errors[1 - w]++; if (this.easy) st.unforced[1 - w]++; }
    this.phase = 'dead'; this.phaseT = 0; this.deadFor = 2.6; this.fault = 0; this.isServe = false;
    for (const p of this.p) { p.stroke = null; p.plan = null; p.home = null; }
    const server = this.server; s.pts[w]++; const need = s.tb ? 7 : 4, o = 1 - w; let game = false, set = false;
    if (s.pts[w] >= need && s.pts[w] - s.pts[o] >= 2) {
      game = true; s.games[w]++; const wasTb = s.tb, tbPts = s.pts; s.pts = [0, 0]; s.tb = false; if (s.turn) s.turn[s.server] ^= 1; s.server = 1 - s.server;
      if (this.tbMode === 'tiebreak' && wasTb) { set = true; s.sets[w]++; s.done.push(tbPts); s.games = [0, 0]; this.deadFor = 4; this.over = true; } else if (wasTb || (s.games[w] >= this.games && s.games[w] - s.games[o] >= 2)) { set = true; s.sets[w]++; s.done.push(s.games); s.games = [0, 0]; this.deadFor = 4; if (s.sets[w] >= this.sets) { this.over = true; } }
      else if (s.games[0] === this.games && s.games[1] === this.games) s.tb = true;
    } else if (!s.tb && s.pts[0] >= 4 && s.pts[0] === s.pts[1]) s.pts = [3, 3];
    for (const [n, p] of this.p.entries()) if (team(n) === w) { p.act = 'cheer'; p.cheer = game || why === 'winner' || why === 'ace'; }
    if (game && !this.over) {
      const totalGames = this.score.games[0] + this.score.games[1] + this.score.done.reduce((a, g) => a + g[0] + g[1], 0);
      if (totalGames % 2 === 1) {
        for (const pl of this.p) {
          const rec = 0.14 + Math.max(0, Math.min(0.08, ((pl.s?.stam ?? 65) - 50) * 0.0016));
          pl.stam = Math.min(1, pl.stam + rec);
        }
      }
    }
    this.emit('point', { w, why, game, set, match: this.over, server, rally: this.hits });
  }
  // ---- footwork and strokes
  // lag = seconds before the player can start to run
  planFor(p, type, lag = 0) {
    const path = this.path; if (!path) return null; let best = null; const L = p.level; let tb = null; const high = path.some(q => q.n === 0 && q.y > OVER.high);
    const wings = ['fh', 'bh'];
    // A person coming forward wants the ball out of the air: they may volley from anywhere inside the baseline, and are not sent back to wait for the bounce.
    const up = p.human ? Math.abs(p.z) < 11.9 && (p.net || p.moveZ * p.side < -0.25 || p.vz * p.side < -1.5) : this.wide > COURT.single && p.net && Math.abs(p.z) < 9;
    for (let k = 0; k < path.length; k += 3) {
      const q = path[k], left = q.t - this.t; if (left < 0.05 || q.z * p.side < 0.45) continue;
      if (q.n === 0 && (this.isServe && this.hits === 1)) continue;
      if (q.n >= 2) break; if (q.n === 1 && tb === null) tb = q.t;
      const near = Math.abs(q.z) < (up ? 11.2 : 8.5); let kind = null;
      if (q.y > 2.05 && q.y < 3.0 && Math.abs(q.z) < 10.5) kind = 'smash'; else if (q.n === 0) { if (!near || q.y > 2.05) continue; kind = 'volley'; } else if (q.t - tb < HALF && q.y > 0.07 && q.y < 0.62) kind = 'half'; else if (q.y > 1.9) continue;
      if ((q.y < 0.18 && kind !== 'half') || (kind === 'smash' && type === 'lob') || (p.turned && q.n === 0)) continue;
      for (const w of wings) {
        if (kind === 'smash' && w === 'bh') continue;
        const c = p.clipFor(type, w, kind), tx = q.x - c.ox, tz = q.z - c.oz;
        if (tz * p.side < 0.7) continue;
        const roll = up ? Math.min(0.28, left * 0.5) : 0, d = Math.hypot(tx - p.x - p.vx * roll, tz - p.z - p.vz * roll), need = d > p.max * p.max / ACCEL ? d / p.max + p.max / ACCEL : 2 * Math.sqrt(d / ACCEL), away = -((tx - p.x) * p.vx + (tz - p.z) * p.vz) / Math.max(d, 0.3); let late = Math.max(0, need + (away > 1 ? 2 * away / TURN.back * Math.min(1, d) : 0) - left + lag), back = kind === 'smash' || (q.n === 0 && high) ? tz * p.side - Math.abs(p.z) : 0;
        if (back > OVER.from) { const short = OVER.turn * Math.min(1, back / 2) + back / OVER.speed - left + lag; if (short > 0.05) continue; late = Math.max(late, short); } // no time to get behind it: let it bounce
        let cost = late * 7 + (kind === 'half' ? 1.75 - 0.35 * touch(p.s, w === 'fh') : Math.abs(q.y - c.oy) * 1.3) + d * 0.06 + left * 0.28 + (w === 'bh' ? 0.12 : 0) + (kind === 'smash' ? -0.35 : 0) + (left < 0.22 ? 0.5 : 0);
        if (p.plan && p.plan.w === w) cost -= 0.12;
        if (up) cost += q.n === 0 ? -0.6 : 0.35 * Math.max(0, tz * p.side - Math.abs(p.z));
        if (!best || cost < best.cost) best = { cost, w, kind, c, t: q.t, x: tx, z: tz, bx: q.x, by: q.y, bz: q.z, late, v: q.v, d };
      }
    }
    return best;
  }
  stepPlayer(i, dt) {
    const p = this.p[i], mine = this.phase === 'rally' && this.owes(i) && this.path, free = () => !p.swing || p.swing.done; let gx = null, gz = null, urgent = false;
    if (p.swing && this.t > p.swing.until && p.swing.done) p.swing = null;
    if (mine) {
      const land = this.path.land, leave = !p.human && land && this.path.length && free() && this.calledOut(land, p);
      p.think -= dt;
      if (!p.human && p.think <= 0 && !p.stroke && !leave && !p.lost) { p.plan = this.planFor(p, 'normal'); if (p.plan) { p.stroke = this.pickStroke(p, i); p.charge = 0; p.held = true; p.plan = this.planFor(p, p.stroke); } }
      if (p.stroke) { if (p.held) p.charge = Math.min(1, p.charge + dt / 0.75); }
      const ready = p.think <= 0 && !p.lost;
      if (ready && free() && (p.stroke || (p.human && this.assist)) && (!p.plan || (this.t - (p.planT || 0) > 0.1 && p.plan.t - this.t > 0.4))) { p.plan = this.planFor(p, p.stroke || 'normal'); p.planT = this.t; }
      if (ready && p.plan && p.plan.kind !== 'smash' && Math.abs(p.plan.z) - Math.abs(p.z) > OVER.run && this.path.some(q => q.n === 0 && q.y > OVER.high)) p.turned = true; // back turned to the ball: it has to bounce now
      const P = p.plan, joy = p.human && Math.hypot(p.moveX, p.moveZ) > 0.25 && !(this.assist && this.isServe && this.hits === 1); // the player goes to the serve even while the stick is still held to one side
      if (P && ready && !leave && (p.stroke || !joy)) { gx = P.x; gz = P.z; urgent = true; }
      p.set = P && Math.hypot(P.x - p.x, P.z - p.z) < 0.4 ? (p.set || 0) + dt : 0;
      if (P && p.stroke && free() && !p.lost && P.t - this.t <= (P.kind === 'half' ? 0.4 : Math.min(P.c.hit / 30, 0.8))) { p.swing = { clip: P.c, t0: P.t - P.c.hit / 30, hitT: P.t, until: P.t + Math.min(P.kind === 'half' ? 0.5 : FOLLOW, (P.c.n - P.c.hit) / 30), done: false, w: P.w, half: P.kind === 'half', at: { x: P.bx, y: P.by, z: P.bz } }; }
      if (p.swing && !p.swing.done && this.t >= p.swing.hitT) { p.swing.done = true; p.swing.hx = p.x; p.swing.hz = p.z; p.swing.at = { x: this.ball.x, y: this.ball.y, z: this.ball.z }; this.tryHit(i, P); }
      if (joy) p.net = Math.abs(p.z) < 9.5;
      if (joy && (!p.stroke || ready && !P)) { gx = p.x + p.moveX * 3; gz = p.z + p.moveZ * 3; urgent = true; }
    } else if (this.phase === 'rally') {
      const joy = p.human && Math.hypot(p.moveX, p.moveZ) > 0.25;
      if (joy) { gx = p.x + p.moveX * 3; gz = p.z + p.moveZ * 3; p.net = Math.abs(p.z) < 9.5; p.home = null; } // let go inside the court and the player keeps closing in, not back to the baseline
      else if (!p.human || this.assist) {
        p.home = this.homeFor(p, i);
        gx = p.home.x; gz = p.home.z;
      }
    } else if (this.phase === 'serve' && this.server !== i && p.human && Math.hypot(p.moveX, p.moveZ) > 0.25) {
      const q = this.serveMove(p, i); gx = q.x; gz = q.z;
    } else if (this.phase === 'dead' && !this.over && this.phaseT > 1.2) { const q = this.restSpot(p, i); gx = q.x; gz = q.z; }
    // Steer with limited acceleration, slowing down in time to stop on the spot.
    let tvx = 0, tvz = 0;
    if (gx !== null && !(p.swing && p.swing.done && this.t < p.swing.hitT + 0.28)) {
      const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz), left = urgent && p.plan ? p.plan.t - this.t : 9;
      let v = Math.min(p.max * (urgent ? 1 : p.human ? 0.68 : 0.62 + 0.28 * p.level.aim) * (0.9 + 0.1 * p.stam), Math.sqrt(2 * TURN.brake * d)); if (urgent && left < 5) v = Math.min(v, Math.max(1.6, d / Math.max(left - (p.human ? (p.plan.kind === 'volley' ? 0.75 : 0.6) : 0.25), 0.08)));
      if ((this.duel || p.human) && this.phase === 'serve' && this.serving) v = Math.min(v, (this.duel || SOLO).lean); // once the server has started, guessing a side is a lean, not a sprint
      if (d > 0.02) { tvx = dx / d * v; tvz = dz / d * v; }
    }
    if (this.phase === 'serve' && this.server === i) tvx = tvz = 0;
    const ax = tvx - p.vx, az = tvz - p.vz, a = Math.hypot(ax, az), sp0 = Math.hypot(p.vx, p.vz), u = Math.min(1, sp0 / p.max), c = sp0 > 0.4 && a > 1e-6 ? (ax * p.vx + az * p.vz) / (a * sp0) : 1, braking = c < 0;
    const back = this.duel && this.isServe && this.hits === 1 && this.owes(i) && this.phase === 'rally', E = back ? this.duel.guess : this.duel ? this.duel.turn : 1, gr = back ? this.duel.save : this.duel ? this.duel.grip : 1, go = gr * this.foot.go * (TURN.boost - TURN.fade * E * u), cut = lerp(go, gr * this.foot.stop, 0.5) * (1 - TURN.side * E * u * u), stop = gr * this.foot.stop * (1 - TURN.stop * E * u * u);
    // The planted step: the faster the run was, the longer the foot stays down before the push the other way.
    p.fast = Math.max(sp0, (p.fast || 0) - dt * 9); if (sp0 < 0.8 && p.fast > TURN.from && a > 1.5) { p.plant = E * TURN.plant * clamp((p.peak - TURN.from) / (p.max - TURN.from), 0, 1); p.fast = 0; } if (sp0 > TURN.from) p.peak = Math.max(sp0, p.peak || 0); else if (sp0 < 0.3 && !(p.plant > 0)) p.peak = 0; p.plant = Math.max(0, (p.plant || 0) - dt);
    const lim = (p.plant > 0 ? go * 0.25 : c < 0 ? lerp(cut, stop, -c) : lerp(cut, go, c)) * (p.human && urgent && p.stroke && (p.plan?.kind === 'volley' || p.plan?.kind === 'half') ? 1.6 : 1) * dt, k = a > lim ? lim / a : 1; // a volley is met with a lunge
    p.vx += ax * k; p.vz += az * k; const sp = Math.hypot(p.vx, p.vz); const stamMax = p.max * (0.86 + 0.14 * p.stam); if (sp > stamMax) { p.vx *= stamMax / sp; p.vz *= stamMax / sp; }
    // Hard stops from speed: a slide on clay, a squeak on a hard court.
    p.slide = Math.max(0, p.slide - dt); p.split = Math.max(0, p.split - dt); if (braking && a * k > lim * 0.9 && sp0 > 3.1 && !(p.slid > this.t)) { p.slid = this.t + 0.9; if (this.court.surface === 'clay') p.slide = 0.36; this.emit('stop', { i, x: p.x, z: p.z, vx: p.vx, vz: p.vz }); }
    // Open-stance slide into a wide ground stroke: only when still running fast sideways as the ball arrives. One chance per stroke, likeliest on clay.
    const sw = p.swing, left = sw && !sw.serve && !sw.done && GROUND.test(sw.clip.key) ? sw.hitT - this.t : 9;
    if (left < SLIDE.lead && !sw.slid) {
      const fast = Math.abs(p.vx) > SLIDE.speed && Math.abs(p.vx) > Math.abs(p.vz), k = this.court.surface;
      if (fast) { sw.slid = true; if (p.slide <= 0.05 && rnd() < slideChance(p.info.id, sw.w, k, Math.abs(p.vx), p.plan ? Math.hypot(p.plan.x - p.x, p.plan.z - p.z) - Math.hypot(p.vx, p.vz) * left : 0)) { p.slid = this.t + 1; p.slide = SLIDE[k].time; p.openStance = 1; this.emit('stop', { i, x: p.x, z: p.z, vx: p.vx, vz: p.vz }); } }
    }
    if (p.slide <= 0.02) p.openStance = Math.max(0, (p.openStance || 0) - dt * 4.5);
    // Persistent match stamina: drains on sprints/slides, recovers slowly between points, and gets a real-world-style boost on odd changeovers.
    const statStam = Math.max(25, Math.min(95, p.s?.stam ?? 65));
    const drainRate = (0.014 - statStam * 0.00009) * (p.slide > 0 ? 1.35 : 1);
    const recRate = this.phase === 'rally' ? 0.0025 : this.phase === 'dead' ? 0.022 : 0.008;
    p.stam = clamp(p.stam + (sp > 3.2 ? -dt * drainRate : dt * recRate), 0.42, 1);
    p.x = clamp(p.x + p.vx * dt, -8.5, 8.5); p.z += p.vz * dt; const m = p.z * p.side; if (m < 0.7) p.z = 0.7 * p.side; const far = this.court.id === '02' ? 16.6 : 17.5; if (m > far) p.z = far * p.side;
  }
  calledOut(l, p) {
    if (this.isServe && this.hits === 1) return false;
    const over = Math.max(Math.abs(l.x) - this.wide, Math.abs(l.z) - COURT.half); return over > 0.18 + (1 - p.level.aim) * 0.5;
  }
  // How bad a moment it is for a flat ball, 0 (set, waist high, inside the court) to about 2: late or running, ball too low or too high, too far back.
  trouble(p, P, run) { const late = Math.max(1 - clamp((p.set || 0) / FLAT.ready, 0, 1), clamp(run * 1.6, 0, 1)); return Math.max(0, late - 0.25) * 1.33 + Math.max(0, FLAT.low - P.by) * 1.2 + Math.max(0, P.by - 1.35) * 1.2 + clamp((Math.abs(P.bz) - 11.6) / 3, 0, 0.7) * FLAT.back; }
  shotFor(p, i, ch) {
    let type = p.stroke, S = OWN[p.info.id]?.[type] || STROKES[type] || STROKES.normal; if (S.hard) S = { ...S, v: S.v + S.hard * ch, depth: S.depth + S.deep * ch };
    if (p.human && type === 'slice' && p.aimZ * p.side > 0.5) S = STROKES[type = this.oppUp(i) ? 'lob' : 'drop'];
    // Topspin is always topspin: a hold adds spin, height and depth, and hardly any speed. Flat is always flat: a hold adds speed, and with it risk.
    if (p.human && type === 'topspin') S = { ...S, v: S.v + HOLD.top + HOLD.topV * ch, top: S.top - 300 + 900 * ch, margin: S.margin - HOLD.low + 0.2 * ch, depth: S.depth - 0.5 + 0.9 * ch };
    if (p.human && type === 'power') S = { ...S, v: S.v - 6 + 6 * ch };
    return { type, S };
  }
  // The stick covers the whole court: up for the baseline, down for short, and down and across for a sharp angle inside the service line.
  humanAim(p, type, depth) {
    const m = Math.max(Math.abs(p.aimX), Math.abs(p.aimZ)), k = m > 0.05 ? Math.min(1.42, Math.hypot(p.aimX, p.aimZ) / m) : 1, ax = clamp(p.aimX * k, -1, 1), az = clamp(p.aimZ * k, -1, 1) * p.side;
    const a = Math.abs(ax) < 0.2 ? 0 : ax, x = Math.sign(a) * Math.abs(a) ** 1.3 * (3.65 + (this.wide - COURT.single)) + (a ? 0 : this.wide > COURT.single ? clamp(p.x * -0.4, -1.8, 1.8) : clamp(p.x * -0.15, -0.8, 0.8));
    return { x, depth: type === 'drop' || type === 'lob' ? depth : az < 0 ? lerp(depth, Math.max(depth, type === 'power' ? FLAT.deep : type === 'topspin' ? 10.7 : 11), -az) : lerp(depth, 5, az) };
  }
  // Where the returner waits. The human player's own spot is remembered for each side of the court; the computer steps in on a second serve and leans to where the serves have been going.
  stand(p) {
    const z = this.court.surface === 'clay' ? 14 : 13.1, k = this.deuceCourt ? 0 : 1; if (p.human) return p.spot?.[k] || { x: 3.5, z };
    return { x: 3.5 + (this.lean?.[k] || 0) * RETURN.lean * p.level.aim, z: z - (this.fault ? RETURN.second : 0) };
  }
  // The whole service box. Wide serves drop shorter, which is what opens the angle; the stick up or down lands it deeper or shorter still.
  serveSpot(ax, az, type) {
    const flat = type === 'power', far = SERVE.wide - (flat ? 0.2 : type === 'slice' ? 0.08 : 0), wide = Math.max(0, ax), across = clamp(SERVE.mid + ax * (ax > 0 ? far - SERVE.mid : SERVE.mid - SERVE.tee), SERVE.tee, far), base = (flat ? 5.7 : 5.35) - SERVE.pull * (flat ? 0.35 : type === 'slice' ? 0.75 : 1) * wide * wide;
    return { across, depth: az > 0 ? lerp(base, Math.min(base, SERVE.short), az) : lerp(base, Math.max(base, SERVE.deep), -az) };
  }
  serveAim(p, type) {
    const m = Math.max(Math.abs(p.aimX), Math.abs(p.aimZ)), k = m > 0.05 ? Math.min(1.42, Math.hypot(p.aimX, p.aimZ) / m) : 1;
    return this.serveSpot(clamp(p.aimX * k, -1, 1) * -this.sx, clamp(p.aimZ * k, -1, 1) * p.side, type);
  }
  // Where the human player is aiming right now, before any error is added.
  aimPoint(idx = 0) {
    const p = this.p[idx]; if (!p.human) return null;
    if (this.phase === 'serve' && this.server === idx) { const a = this.serveAim(p, this.serving?.type); return { x: -this.sx * a.across, z: -p.side * a.depth }; }
    if (this.phase !== 'rally' || !this.owes(idx) || !p.stroke) return null;
    const { type, S } = this.shotFor(p, idx, p.charge), t = this.humanAim(p, type, p.plan && p.plan.kind ? (type === 'drop' ? 2.4 : p.plan.kind === 'half' ? (type === 'slice' ? 7.4 : 9.3) : 8) : S.depth); return { x: t.x, z: -p.side * t.depth };
  }
  tryHit(i, P) {
    const p = this.p[i], b = this.ball; if (!P || !this.owes(i) || this.phase !== 'rally') return;
    const e = Math.hypot(P.x - p.x, P.z - p.z), near = Math.hypot(b.x - P.bx, b.y - P.by, b.z - P.bz);
    if (e > (p.human && (P.kind === 'volley' || P.kind === 'half') ? 1.25 : 0.95) || near > 0.6) { p.stroke = null; p.plan = null; p.lost = true; this.emit('whiff', { i }); this.whiffed(i); return; }
    const ch = p.human ? p.charge : 0.75, L = p.level;
    const { type, S } = this.shotFor(p, i, ch);
    const sk = p.s, fh = P.w === 'fh'; const volley = P.kind;
    const pow = (volley === 'smash' ? sk.smash + 10 : volley ? (fh ? sk.volF : sk.volB) : fh ? sk.fhP : sk.bhP) / 60, cons = (volley === 'smash' ? sk.smash : volley ? (fh ? sk.volF : sk.volB) : fh ? sk.fhC : sk.bhC) / 60, prec = (volley ? (fh ? sk.volF : sk.volB) : fh ? sk.fhA : sk.bhA) / 60;
    const run = Math.hypot(p.vx, p.vz) / p.max, half = volley === 'half', high = half ? 0 : Math.abs(P.by - P.c.oy);
    const rush = volley || this.hits < 2 ? 0 : clamp((RUSH.from - (this.t - this.hitT)) / 0.4, 0, 1); // little time since the other player's shot: a flat ball hit from inside the court does this
    let q = clamp(1 - e * 0.45 - run * 0.3 - Math.max(0, high - 0.25) * 0.35 - Math.max(0, P.v - 16) * 0.028 - RUSH.q * rush, 0.12, 1); q *= 0.8 + 0.2 * ch;
    const hitFat = 0.84 + 0.16 * p.stam;
    q *= 0.88 + 0.12 * p.stam;
    const chBonus = p.human && ch > 0.65 ? (ch - 0.65) * 0.16 : 0; let depth = S.depth + (p.human && ch > 0.65 ? (ch - 0.65) * 1.4 : 0), tx, v = (S.v + S.dv * pow) * (0.74 + 0.26 * q) * (L ? L.pace : 0.9 + 0.12 * ch + chBonus) * hitFat, top = (S.top + S.lift * sk.lift) * RPM * (0.9 + 0.1 * p.stam), margin = S.margin, side = 0;
    const stCost = type === 'power' ? 0.026 : ch > 0.65 ? 0.016 : 0.006;
    p.stam = clamp(p.stam - stCost * (1.2 - Math.min(0.4, (sk.stam ?? 65) * 0.004)), 0.42, 1);
    if (!fh && S.top > 0) { v *= 0.95; top *= 0.8; }
    if (S.top < 0) side = (fh ? 1 : -1) * p.mir * p.side * 35;
    const strain = volley === 'smash' ? clamp((Math.abs(P.bz) - OVER.near) / (OVER.far - OVER.near), 0, 1) * 0.6 + clamp((Math.abs(p.z) - (p.z0 ?? 99)) / OVER.back, 0, 1) * 0.4 : 0; // a smash from deep, or hit going backwards
    if (volley === 'volley') { v = type === 'power' ? 27 : type === 'drop' ? 9 : type === 'lob' ? 15 : 21; top = type === 'lob' ? 0 : -500 * RPM; margin = type === 'lob' ? 2.5 : 0.18; depth = type === 'drop' ? 2.4 : 8.2; }
    if (volley === 'smash') { v = 42; top = 300 * RPM; margin = 0.25; depth = 7.8; v *= 1 - OVER.pace * strain; }
    if (half) { // The other player's pace does the work. Topspin sends it back early, slice takes the pace off.
      if (type === 'drop') { v = 10; top = -1200 * RPM; margin = 0.2; depth = 2.6; } else if (type === 'lob') { v = 16; top = 200 * RPM; margin = 2.6; depth = 9.6; }
      else if (type === 'slice') { v = 15 + Math.abs(b.z) * 0.35; top = -900 * RPM; margin = 0.3; depth = 7.4; } else { v = clamp(12 + P.v * 0.55 + ch * 4, 17, 27); top = 500 * RPM; margin = 0.3; depth = 9.3; if (L && Math.abs(b.z) > 9.5) { v = clamp(v * 1.22, 25, 31); top = 1300 * RPM; } } // picked up at the baseline, the computer drives through it instead of floating it back
    }
    let az;
    if (p.human) { const t = this.humanAim(p, type, depth); tx = t.x; depth = t.depth; }
    else { const t = this.aiTarget(p, i, P, q); tx = t.x; depth = t.depth || depth; if (type === 'drop') depth = 2.7; if (type === 'lob' && !volley) depth -= OVER.safe; }
    let err = (0.34 + 0.5 * (1.15 - prec) + 0.5 * (1.05 - cons) + (1 - q) * 2.6) * (half ? 3 - 1.3 * touch(sk, fh) : S.risk) * (L ? L.err * 1.25 : 1);
    const flat = type === 'power' && !volley, inside = clamp((FLAT.line - Math.abs(P.bz)) / 2, 0, 1), trouble = flat || (p.human && type === 'topspin' && !volley) ? this.trouble(p, P, run) + RUSH.flat * Math.max(0, rush - 0.25) : 0; if (flat) err = (0.3 + 0.35 * (1.15 - prec) + 0.35 * (1.05 - cons)) * (L ? 0.55 + 0.45 * L.err : 1) * (FLAT.base + (FLAT.hold * ch)) * (1 + FLAT.trouble * trouble + FLAT.far * (1 - inside) + FLAT.q * (1 - q));
    const early = !volley && S.top > 0 && ch >= 0.5 && type !== 'lob' ? clamp(((p.set || 0) - 0.3) / 0.35, 0, 1) * (p.human ? ch : type === 'power' ? (0.6 + 0.4 * (L.smart || 0)) : 0) : 0; v *= 1 + (flat ? FLAT.set * inside : SET) * early;
    if (p.human && !flat && trouble) err *= 1 + HOLD.late * trouble * (0.4 + 0.6 * ch); if (p.human && type === 'topspin' && !volley) err *= 1 + HOLD.risk * ch;
    const edge = p.human && (flat || type === 'topspin') && !volley ? clamp((Math.abs(tx) - (this.wide - COURT.single) - EDGE.from) / (EDGE.full - EDGE.from), 0, 1) * (0.55 + 0.45 * clamp((depth - 8) / 2.2, 0, 1)) : 0; if (edge) err *= 1 + (flat ? EDGE.flat : EDGE.risk) * (this.duel ? this.duel.edge : 1) * edge * (1 + EDGE.late * Math.min(1, trouble));
    if (p.human && !volley && !flat && type !== 'topspin' && ch > 0.5) err *= 1 + 0.9 * (ch - 0.5) * 2 * (1 - clamp((p.set || 0) / 0.3, 0, 1)); // Hitting flat out on the run is a gamble.
    if (p.human && flat) v *= 1 - FLAT.slow * (1 - inside); // from behind the baseline a flat ball has further to go and is hit with a little less pace, not with more mistakes
    if (volley !== 'smash') v = Math.min(v, capShot(sk, fh) * (1 + (flat ? FLAT.set * inside : SET) * early));
    if (p.human && !volley && depth < 7 && S.top > 0) top *= 1.25;
    if (L && L.smart && P.late > 0.1 && !P.kind && S.top > 0 && !S.arc) { v *= 0.94; err *= 1 + 0.8 * L.smart; } // at full stretch even the best levels can only hit back with less pace and less control
    if (!p.human && !volley) err *= 1 + HOLD.heavy * (this.heavy || 0) * (1 - CALM.heavy * (L.smart || 0)); this.heavy = p.human && type === 'topspin' && !volley ? ch : 0; // a heavy ball is harder to control for the computer
    if (!volley && type !== 'drop') depth -= WEAK.short * (1 - CALM.short * (L?.smart || 0)) * (type === 'lob' ? 0.3 : 1) * clamp(WEAK.from - q, 0, 0.4); // a stretched or rushed reply drops short, and the other player can step in
    if (strain) err *= 1 + OVER.err * strain;
    if (this.practice && !p.human) err *= 0.45; if (this.duel) err *= this.duel.err;
    if (this.wide > COURT.single && volley && !half) err = this.exchange(p, volley, err);
    tx += gauss() * err * (flat ? FLAT.side : p.human ? 0.34 : 0.62) * (p.human && !this.duel && !volley ? 1 - SOLO.steady * clamp(run * 1.6, 0, 1) : 1); if (p.human && !flat && q > 0.4 && edge < EDGE.free) { const m = 3.9 + (this.wide - COURT.single); tx = clamp(tx, -m, m); } depth += gauss() * err * (p.human && depth < 7 ? 0.5 : 0.95); if (p.human && !flat && q > 0.4 && depth > 11.3) depth = 11.3 + (depth - 11.3) * (type === 'topspin' ? 0.55 + 0.45 * ch : 0.55); const tz = -p.side * Math.max(1.4, depth);
    const s = solveShot(b, tx, tz, v, top, side, margin, S.arc && !(volley && !half && type === 'drop') ? S.arc - (type === 'lob' && !volley ? OVER.flat * clamp((q - 0.55) / 0.3, 0, 1) : 0) : 0); s.el += gauss() * (half ? 0.011 : flat ? FLAT.up : 0.0045) * err;
    launch(b, s); this.isServe = false; p.stroke = null; p.plan = null; p.held = false;
    p.net = !!((volley && !half) || (Math.abs(p.z) < (p.human ? 8.5 : 7.5)) || (!p.human && type !== 'drop' && Math.abs(p.z) < 9.5 && rnd() < sk.net / 90)); p.home = null; this.afterShot(p, i, P, type);
    this.emit('contact', { i, x: b.x, y: b.y, z: b.z }); this.afterHit(i, volley === 'smash' ? 'smash' : half ? 'half' : volley ? 'volley' : 'stroke', s.sp, q);
  }
  pickStroke(p, i) {
    if (this.practice) return 'topspin';
    const P = p.plan, o = this.rival(i), sk = p.s, r = rnd(), opNet = Math.abs(o.z) < 6, stretched = P.late > 0.02 || P.d > p.max * (P.t - this.t) * 0.85;
    if (P.kind === 'half') return r < 0.3 ? 'slice' : 'normal'; if (P.kind) return P.kind === 'volley' && r < sk.drop / 500 ? 'drop' : 'normal';
    const slack = P.d / Math.max(0.05, p.max * (P.t - this.t)), set = slack < 0.6 && P.late < 0.02, good = P.by > 0.55 && P.by < 1.6, short = Math.abs(P.bz) < 11, A = CPU;
    if (opNet) return r < 0.25 + sk.lob / 300 ? 'lob' : r < 0.75 || !set ? 'topspin' : 'power';
    // On the run: drive it or slice it back. A high defensive lob only makes sense when the ball is nearly out of reach, or the other player has come in.
    if (stretched) return r < (Math.abs(o.z) < 9 ? 0.2 : P.late > 0.35 ? 0.05 : 0) ? 'lob' : rnd() < (P.w === 'fh' ? 0.25 : 0.5) ? 'slice' : 'normal';
    const nerve = (0.55 + 0.45 * p.level.aim) * (0.75 + sk.fhP / 200);
    if (set && good && short) return r < A.short * nerve ? 'power' : r < A.short * nerve + sk.drop / 700 ? 'drop' : 'topspin';
    if (r < sk.drop / 1600 && Math.abs(o.z) > 13) return 'drop';
    // From the baseline: flat now and then, when set, and more often if the ball came slowly or the other player has left a gap.
    if (set && good && Math.abs(P.bz) < A.reach && rnd() < (A.base + (P.v < A.slow ? A.slowUp : 0) + (Math.abs(o.x) > 1.7 ? A.gap : 0)) * nerve) return 'power';
    if (P.w === 'bh' && r < (p.info.bh === 1 ? 0.3 : 0.12)) return 'slice';
    return r < 0.5 + sk.lift / 180 ? 'topspin' : 'normal';
  }
  aiTarget(p, i, P, q) {
    if (this.practice) return { x: (rnd() - 0.5) * 2 * (1 + 1.8 * p.level.aim), depth: 8.4 };
    { // The other player is out of position and this ball can be attacked: go for the open side, close to the line.
      const o = this.p[1 - i], ox = o.x + o.vx * 0.35, x = CPU.wide + CPU.more * rnd();
      if (!P.kind && q > 0.55 && Math.abs(ox) > CPU.open && (p.stroke === 'power' || p.stroke === 'topspin' || p.stroke === 'normal') && rnd() < p.level.aim ** 2 * CPU.go * 1.6) return { x: -Math.sign(ox) * x, depth: 10.2 };
    }
    if (p.level.smart && rnd() < p.level.smart && !P.kind && q > 0.45) {
      // Play into the space the other player has left, wide and deep, or short and sharp when they are far behind the baseline on the other side.
      const o = this.p[1 - i], ox = o.x + o.vx * 0.45, sgn = Math.abs(ox) < 0.5 ? (rnd() < 0.5 ? -1 : 1) : -Math.sign(ox), wrong = Math.abs(o.vx) > 2.5 && rnd() < 0.3 ? -1 : 1;
      if (Math.abs(ox) > 1.2 && Math.sign(P.bx) === -sgn && p.stroke === 'topspin' && rnd() < 0.45) return { x: sgn * 3.4, depth: 5.6 };
      return { x: sgn * wrong * (2.8 + 0.6 * rnd()), depth: p.stroke === 'drop' || p.stroke === 'lob' ? 0 : 10.1 };
    }
    const o = this.p[1 - i], aim = p.level.aim, ideal = Math.max(-1, Math.min(1, -(o.x + o.vx * 0.35) / 2.2)), r = rnd();
    let x = r < 0.18 ? -ideal * 2 : (Math.abs(ideal) < 0.25 ? (rnd() < 0.5 ? -1 : 1) * 2.9 : ideal * 4 + Math.sign(ideal) * 0.5); x = clamp(x * (0.45 + 0.55 * aim) * (0.55 + 0.45 * q), -3.8, 3.8);
    return { x };
  }
  scoreText() { const s = this.score; if (s.tb) return s.pts.map(String); const N = ['0', '15', '30', '40']; const [a, b] = s.pts; if (a >= 3 && b >= 3) return a === b ? ['40', '40'] : a > b ? ['Ad', ''] : ['', 'Ad']; return [N[a], N[b]]; }
}
