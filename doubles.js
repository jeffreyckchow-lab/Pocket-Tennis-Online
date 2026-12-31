// Doubles: four players on the wider court. sim.js runs the match; this file says who serves, who receives, who takes each ball,
// where everyone stands, and where the computer players hit.
// Players 0 and 2 are one team (near side), 1 and 3 the other. One person and three computer players, or two people on the same or on opposite teams.
import { Match, Player, LEVELS, COURT, DUEL, team, rnd } from './sim.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mate = i => (i + 2) % 4;
export const DBL = {
  net: 3.1, cover: 5, both: 4.3, // metres from the net: closing in, while the partner hits, and with both players up
  lane: 2.35, back: 2.7, follow: 0.3, // metres from the middle, and how much of the ball's own position is added
  server: 2, serveNet: [2.5, 2.7], waitNet: [2.3, 5.9], // where the server, the server's partner and the returner's partner start: across, from the net
  claim: 1.5, late: 0.12, // pressing a stroke takes the ball from a computer partner when it is this close to being yours anyway
  person: 0.35, // a ball that either could play goes to the person before the computer partner
  rescue: 0.12, // seconds before a person's ball is gone at which the partner takes over, if no stroke was chosen
  apart: 1, // partners keep this far from each other
};

export class Doubles extends Match {
  // o.players = [near 1, far 1, near 2, far 2], o.humans = the numbers of the people
  cast(o) {
    const H = o.humans || [0]; this.dbl = true; this.wide = COURT.double; this.duel = H.length > 1 && team(H[0]) !== team(H[1]) ? DUEL : null; this.taker = 0;
    this.p = o.players.map((q, i) => { const p = new Player(q, i & 1 ? -1 : 1, o.clips, H.includes(i) ? null : LEVELS[o.auto || o.level || 'medium']); p.lane = i < 2 ? 1 : -1; return p; });
  }
  // The four take turns to serve for a whole game each; in a tiebreak the same order goes on, two points at a time.
  get server() {
    const s = this.score, turn = s.turn ||= [0, 0], t = super.server, k = s.tb ? s.pts[0] + s.pts[1] + 1 >> 2 : 0;
    return t + 2 * ((turn[t] + k) % 2);
  }
  // The first player of a team returns from the right for the whole match, the partner from the left.
  get returner() { return 1 - team(this.server) + (this.deuceCourt ? 0 : 2); }
  foes(i) { return i & 1 ? [0, 2] : [1, 3]; }
  owes(i) { return this.taker === i && team(this.last) !== team(i); }
  rival(i) { const [a, b] = this.foes(i); return this.p[team(this.taker) !== team(i) ? this.taker : Math.abs(this.p[a].z) > Math.abs(this.p[b].z) ? a : b]; }
  oppUp(i) { return this.foes(i).every(n => Math.abs(this.p[n].z) < 7); }
  ups(i) { return this.foes(i).filter(n => Math.abs(this.p[n].z) < 7.5).length; }

  place() {
    const i = this.server, S = this.p[i], r = this.returner, C = this.p[r], sx = this.sx = S.side * (this.deuceCourt ? 1 : -1), put = (n, x, z, net, act) => { const p = this.p[n]; Object.assign(p, { x, z: p.side * z, vx: 0, vz: 0, net, act, lane: Math.sign(x) || 1, lost: false }); };
    for (const p of this.p) p.reset();
    const w = this.stand(C);
    put(i, sx * DBL.server, COURT.half + 0.35, false, 'servewait'); put(mate(i), -sx * DBL.serveNet[0], DBL.serveNet[1], true, 'ret');
    put(r, -sx * w.x, w.z, false, 'ret'); put(mate(r), sx * DBL.waitNet[0], DBL.waitNet[1], true, 'ret');
    this.phase = 'serve'; this.phaseT = 0; this.serving = null; this.path = null; this.live = false; this.hits = 0; this.last = i; this.taker = r; this.bounces = 0; this.aiServeAt = 1.6 + rnd() * 0.8;
  }
  // The returner chooses a spot as in singles; the players at the net may move about in their own half.
  serveMove(p, i) {
    if (i === this.returner) return super.serveMove(p);
    return { x: p.lane * clamp((p.x + p.moveX * 1.5) * p.lane, 0.4, 5.2), z: p.side * clamp((p.z + p.moveZ * 1.5) * p.side, 1.6, 12.6) };
  }

  // ---- whose ball is it?
  assign() {
    const t = 1 - team(this.last); if (this.isServe && this.hits === 1) { this.taker = 1 - t === team(this.server) ? this.returner : t; return; }
    let best = null; for (const n of [t, t + 2]) { const p = this.p[n], P = this.path?.length ? this.planFor(p, 'normal', Math.max(0, p.think)) : null, c = (P ? P.cost : 50 + Math.abs(p.x - this.ball.x)) - (p.human && !this.p[mate(n)].human ? DBL.person : 0); if (!best || c < best.c) best = { n, c }; }
    this.taker = best.n;
  }
  give(n) { const q = this.p[mate(n)]; q.plan = q.stroke = null; q.held = false; if (q.swing && !q.swing.done) q.swing = null; this.taker = n; const p = this.p[n]; p.lost = false; p.plan = null; p.think = Math.max(0, p.think - (this.t - this.hitT)); }
  // Pressing a stroke says "mine": it takes over a ball that is nearly as good for you, as long as the partner has not started to swing.
  mayPlay(n, type) {
    if (team(this.last) === team(n) || this.taker === n) return true; const q = this.p[mate(n)]; if (this.isServe && this.hits === 1 || q.swing && !q.swing.done || q.human && q.stroke) return false;
    const P = this.planFor(this.p[n], type), Q = this.planFor(q, q.stroke || 'normal'); if (!P || P.late > DBL.late || Q && Q.late < DBL.late && P.cost > Q.cost + DBL.claim) return false;
    this.give(n); return true;
  }
  // A miss is not always the end: the partner behind may still get there.
  whiffed(i) { const n = mate(i), P = this.planFor(this.p[n], 'normal'); if (P && P.late < 0.2) { this.p[n].think = 0; this.give(n); } }
  step(dt) {
    super.step(dt);
    if (this.phase === 'rally' && team(this.last) !== team(this.taker)) {
      const p = this.p[this.taker], q = this.p[mate(this.taker)];
      if (this.path !== this.known) { if (this.known && this.path && this.hits === this.knownHit && !p.stroke) this.assign(); } // a net cord changed the ball
      else if (p.human && !p.stroke && !q.human && !(this.isServe && this.hits === 1) && p.plan && p.plan.t - this.t < DBL.rescue) { const P = this.planFor(q, 'normal'); if (P && P.late < 0.15) { q.think = 0; this.give(mate(this.taker)); } }
    }
    this.known = this.path; this.knownHit = this.hits;
    for (const t of [0, 1]) {
      const a = this.p[t], b = this.p[t + 2], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
      if (Math.abs(dx) > 0.8 && this.phase !== 'serve') { a.lane = Math.sign(dx); b.lane = -a.lane; } // whoever crosses over keeps the new half
      if (d < DBL.apart && this.phase !== 'serve') { const o = this.taker === t + 2 ? a : b, s = o === a ? 1 : -1, k = Math.min(DBL.apart - d, dt * 2.5) / Math.max(d, 0.05); o.x += (Math.abs(dx) < 0.05 ? o.lane * 0.05 : dx) * s * k; o.z += dz * s * k; } // the one without the ball makes room
    }
  }

  // ---- positions when it is not your ball
  homeFor(p) {
    const i = this.p.indexOf(p), q = this.p[mate(i)], ours = team(this.taker) === team(i) && team(this.last) !== team(i), T = this.p[this.taker], land = this.path?.land;
    const bx = clamp(ours ? T.plan?.bx ?? this.ball.x : T.plan?.bx ?? land?.x ?? 0, -5, 5), L = p.lane; let x, z;
    // Net players shade towards the ball, cover their alley, and drop back a little while the partner is hitting.
    if (p.net) { x = L * DBL.lane + bx * (ours ? 0.12 : DBL.follow); z = ours ? DBL.cover : q.net ? DBL.both : DBL.net; }
    else { x = L * DBL.back + bx * 0.22; z = this.court.surface === 'clay' ? 13.6 : 13.1; }
    x = L * clamp(x * L, 0.7, 4.5); if (ours && Math.abs(q.z - p.side * z) < 3) { const px = T.plan?.x ?? T.x; if (Math.abs(x - px) < 1.8) x = px + L * 1.8; }
    const h = p.home; return h && Math.hypot(h.x - x, h.z - p.side * z) < 0.35 ? h : { x, z: p.side * z }; // small changes are not worth a step
  }
  restSpot(p) { return { x: p.lane * 2.4, z: p.side * (p.net ? 6 : 12.8) }; }
  // Serve and volley, and coming in behind a short ball. A person decides alone, with the stick.
  afterShot(p, i, P, type) {
    if (p.human || p.net) return; const n = p.s.net / 60, ups = this.ups(i);
    if (type !== 'drop' && rnd() < (P.kind || Math.abs(P.bz) < 9.5 ? 0.9 : Math.abs(P.bz) < 11.6 && p.set > 0 ? 0.2 + 0.45 * n : type === 'lob' && ups ? 0.45 * n : 0.04 + 0.1 * n) * (ups > 1 ? 0.6 : 1)) p.net = true;
  }
  hitServe(i, S) { super.hitServe(i, S); const p = this.p[i]; if (!p.human) p.net = rnd() < clamp((this.fault ? -0.05 : 0.12) + p.s.net / 90 - (this.court.surface === 'clay' ? 0.1 : 0), 0.05, 0.85); }

  // Volleys traded across the net come back within half a second. Each one is harder to control than the last, so somebody wins the exchange.
  exchange(p, kind, err) {
    const quick = clamp((0.85 - (this.t - this.hitT)) / 0.45, 0, 1); this.trade = quick > 0 ? (this.tradeHit === this.hits - 1 ? this.trade + 1 : 1) : 0; this.tradeHit = this.hits;
    return err + (kind === 'smash' ? 0.25 : 0.55 + 0.9 * quick + 0.35 * Math.min(6, this.trade)) * (p.human ? 0.5 : 1) * (1.35 - (p.s.volF + p.s.volB) / 200);
  }

  // ---- the computer's choices
  pickStroke(p, i) {
    const P = p.plan, sk = p.s, r = rnd(), ups = this.ups(i), slack = P.d / Math.max(0.05, p.max * (P.t - this.t)), stretched = P.late > 0.02 || slack > 0.85, good = P.by > 0.55 && P.by < 1.6;
    if (!ups) return super.pickStroke(p, i);
    if (P.kind === 'half') return r < 0.3 ? 'slice' : 'normal'; if (P.kind) return P.kind === 'volley' && ups < 2 && r < sk.drop / 600 ? 'drop' : 'normal';
    if (this.hits === 1) return r < 0.05 ? 'lob' : stretched || P.w === 'bh' && r < (p.info.bh === 1 ? 0.45 : 0.2) ? 'slice' : r < 0.75 ? 'topspin' : 'normal';
    if (stretched) return r < (ups > 1 ? 0.45 : 0.2) ? 'lob' : r < 0.6 ? 'slice' : 'normal';
    if (r < (ups > 1 ? 0.06 + sk.lob / 600 : 0.02 + sk.lob / 1000)) return 'lob';
    if (good && slack < 0.6 && rnd() < (Math.abs(P.bz) < 11 ? 0.6 : 0.18) * (0.5 + 0.5 * p.level.aim)) return 'power';
    return rnd() < 0.6 + sk.lift / 300 ? 'topspin' : 'normal';
  }
  // Looks for the widest gap: every target is judged by how far the ball passes from each opponent, at the depth where they stand.
  aiTarget(p, i, P, q) {
    const L = p.level, type = p.stroke, lob = type === 'lob', bx = this.ball.x, bz = Math.abs(this.ball.z), far = 4.7 * (0.72 + 0.28 * L.aim) * (0.75 + 0.25 * q), v = P.kind === 'smash' ? 34 : P.kind ? 20 : type === 'power' ? 30 : 23, F = this.foes(i).map(n => this.p[n]), W = this.p[mate(i)]; let best = null;
    for (const depth of type === 'drop' ? [2.6] : lob ? [9.9] : P.kind ? [7.8, 5.6] : [9.6, 6.4]) for (let k = -6; k <= 6; k++) {
      const x = far * k / 6; if (depth < 7 && Math.abs(x) < 3) { if (type !== 'drop') continue; } let open = 2.2;
      for (const o of F) {
        const oz = Math.abs(o.z); if (lob && oz < 8) continue; const u = (bz + oz) / (bz + depth), t = (bz + oz) / v, r = 0.75 + Math.min(4.5, 5 * Math.max(0, t - 0.35));
        open = Math.min(open, Math.abs(bx + (x - bx) * u - o.x - o.vx * 0.3) - r);
      }
      if (lob) for (const o of F) if (Math.abs(o.z) < 8) open -= 0.12 * Math.abs(x - o.x); // over the net player's head
      const wz = Math.abs(W.z), own = wz < bz - 1 ? Math.abs(bx + (x - bx) * (bz - wz) / (bz + depth) - W.x) : 9; // and not into the partner's back
      const s = Math.max(-4, open) - (own < 0.8 ? 2.5 : 0) - Math.max(0, Math.abs(x) - 3.9) * 0.6 - (depth < 7 && !P.kind ? 0.7 : 0) + rnd() * (0.35 + 2.6 * (1.05 - L.aim)); if (!best || s > best.s) best = { s, x, depth };
    }
    return { x: best.x, depth: lob || type === 'drop' ? 0 : best.depth };
  }
}
