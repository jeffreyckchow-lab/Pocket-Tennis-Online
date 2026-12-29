// PeerJS 1v1 room-code networking for Pocket Tennis Online
const PREFIX = 'pto-room-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const PEER_OPTS = {
  debug: 1,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  }
};

export const net = {
  peer: null,
  conn: null,
  role: null, // 'host' | 'guest' | null
  code: '',
  timer: null,
  onData: null,
  onStatus: null,
  onClose: null, // the link has ended for good
  onQuiet: null, // true when the other side has gone silent, false when it is heard again
  heard: 0, beat: null, quiet: false,

  get active() { return !!(this.conn && this.conn.open); },
  get idx() { return this.role === 'guest' ? 1 : 0; },

  genCode() {
    let s = '';
    for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.random() * CODE_CHARS.length | 0];
    return s;
  },

  host(onOpen) {
    this.close();
    this.role = 'host';
    this.code = this.genCode();
    this.onStatus?.('Contacting server…');
    this.peer = new Peer(PREFIX + this.code, PEER_OPTS);
    this.peer.on('open', () => {
      this.onStatus?.('Share this code with your opponent. Keep this screen open while waiting.', this.code);
    });
    this.peer.on('connection', c => {
      if (this.conn) { c.close(); return; }
      this.conn = c;
      this.onStatus?.('Opponent found! Establishing link…', this.code);
      this.wire(c, onOpen);
    });
    this.peer.on('error', e => this.onStatus?.(`Host error: ${e.type}`));
  },

  join(code, onOpen) {
    this.close();
    this.role = 'guest';
    this.code = code.trim().toUpperCase();
    this.onStatus?.('Contacting server…');
    this.peer = new Peer(PEER_OPTS);
    this.peer.on('open', () => {
      this.onStatus?.(`Connecting to room ${this.code}…`);
      const c = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
      this.conn = c;
      this.wire(c, onOpen);
      this.timer = setTimeout(() => {
        if (!this.active) {
          this.onStatus?.(`Timed out joining ${this.code}. Make sure the host screen is open, or try switching both devices to Wi-Fi.`);
        }
      }, 12000);
    });
    this.peer.on('error', e => {
      const msg = e.type === 'peer-unavailable'
        ? `Room ${this.code} not found. Check the code or ask the host to create a new room.`
        : `Connection error (${e.type}).`;
      this.onStatus?.(msg);
    });
  },

  wire(c, onOpen) {
    c.on('open', () => {
      clearTimeout(this.timer);
      this.onStatus?.('Connected! Starting match…');
      this.watch(c);
      onOpen?.();
    });
    c.on('data', d => { if (c !== this.conn) return; this.heard = Date.now(); if (this.quiet) { this.quiet = false; this.onQuiet?.(false); } if (d.t !== 'ping') this.onData?.(d); });
    c.on('error', e => this.onStatus?.(`Link error: ${e.type || e.message || e}`));
    c.on('close', () => {
      clearTimeout(this.timer);
      this.onStatus?.('Opponent disconnected.');
      if (c === this.conn) this.onClose?.();
    });
    if (c.peerConnection) {
      c.peerConnection.oniceconnectionstatechange = () => {
        const st = c.peerConnection.iceConnectionState;
        if (st === 'failed') {
          this.onStatus?.('Blocked by network firewall/NAT. Try Wi-Fi or a different network.');
        }
      };
    }
  },

  // A closed tab does not always say goodbye, so each side sends a small beat and listens for the other's.
  watch(c) {
    clearInterval(this.beat); this.heard = Date.now(); this.quiet = false; let was = Date.now();
    this.beat = setInterval(() => {
      if (c !== this.conn) return clearInterval(this.beat);
      const now = Date.now(); if (now - was > 4000) this.heard = now; was = now; // this device was asleep, so start listening afresh
      this.send({ t: 'ping' }); const gone = now - this.heard;
      if (gone > 30000) { clearInterval(this.beat); this.onClose?.(); } else if (gone > 6000 && !this.quiet) { this.quiet = true; this.onQuiet?.(true); }
    }, 1500);
  },

  send(data) {
    if (this.conn?.open) this.conn.send(data);
  },

  close() {
    clearTimeout(this.timer);
    this.timer = null; clearInterval(this.beat); this.quiet = false;
    const c = this.conn; this.conn = null;
    try { c?.close(); } catch {}
    try { this.peer?.destroy(); } catch {}
    this.peer = null;
    this.role = null;
    this.code = '';
  }
};
