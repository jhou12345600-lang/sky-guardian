// 多人連線：WebRTC 點對點（PeerJS 公用信令伺服器），房主為權威端，最多 6 人
const PEER_JS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'skyguard-tw-';

export class Net {
  constructor(app) { this.app = app; this.peer = null; this.conns = new Map(); this.host = false; this.code = null; this.players = new Map(); this.ls = {}; this.myId = null; this.inFlight = false; }
  get active() { return !!this.peer && !!this.code; }
  get count() { return this.host ? this.players.size : this.lobby ? this.lobby.players.length : 1; }
  loadLib() { if (window.Peer) return Promise.resolve(); return new Promise((res, rej) => { const s = document.createElement('script'); s.src = PEER_JS; s.onload = res; s.onerror = () => rej(new Error('無法載入連線元件，請確認網路')); document.head.appendChild(s); }); }
  opts() { const q = new URLSearchParams(location.search); const o = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' }, { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }] } };
    const ph = q.get('peerhost'); if (ph) { const [h, p] = ph.split(':'); Object.assign(o, { host: h, port: +p || 9000, path: '/', secure: false }); o.config.iceServers = []; } return o; } // peerhost：區網／測試用自架信令伺服器
  me() { const S = this.app.save; return { id: this.myId, name: (S.pilot && S.pilot.name) || '飛行員', call: (S.pilot && S.pilot.call) || '無名', jet: S.jet, rank: S.rank }; }
  open(id) { return new Promise((res, rej) => { const p = new window.Peer(id, this.opts()); this.peer = p; const to = setTimeout(() => rej(new Error('連線伺服器逾時，請稍後再試')), 15000);
    p.on('open', i => { clearTimeout(to); this.myId = i; res(i); }); p.on('error', e => { clearTimeout(to); if (!this.myId || this.joining) rej(e); else this.fire('neterr', e); }); p.on('disconnected', () => { try { if (!p.destroyed) p.reconnect(); } catch (e) { } }); }); }
  async create() { await this.loadLib(); this.leave(true); this.host = true;
    for (let i = 0; i < 4 && !this.code; i++) { const code = String(100000 + Math.floor(Math.random() * 900000)); try { await this.open(PREFIX + code); this.code = code; } catch (e) { try { this.peer.destroy(); } catch (x) { } this.peer = null; if (!/unavailable-id/.test(e.type || '')) throw new Error('建立房間失敗：' + (e.type || e.message)); } }
    if (!this.code) throw new Error('建立房間失敗，請再試一次'); this.players.set(this.myId, Object.assign(this.me(), { host: true })); this.peer.on('connection', c => this.accept(c)); this.emitLobby(); return this.code; }
  async join(code) { await this.loadLib(); this.leave(true); this.host = false; this.joining = true; await this.open(undefined);
    return new Promise((res, rej) => { const c = this.peer.connect(PREFIX + code, { reliable: true }); const to = setTimeout(() => { this.joining = false; rej(new Error('找不到房間，或房主已離線')); }, 15000);
      this.peer.on('error', e => { if (this.joining) { clearTimeout(to); this.joining = false; rej(new Error(e.type === 'peer-unavailable' ? '找不到這個房號' : '連線失敗：' + e.type)); } });
      c.on('open', () => { clearTimeout(to); this.joining = false; this.code = code; this.hostConn = c; this.conns.set('host', c); c.send(Object.assign({ t: 'hello' }, this.me())); res(); });
      c.on('data', d => this.recv(d, c)); c.on('close', () => { const was = this.code; this.leave(true); if (was) this.fire('closed'); }); }); }
  accept(c) {
    c.on('open', () => { if (this.players.size >= 6 || this.inFlight) { c.send({ t: 'full', why: this.inFlight ? '房間已經出發了，等他們回來再加入' : '房間已滿（最多 6 人）' }); setTimeout(() => c.close(), 800); return; } this.conns.set(c.peer, c); });
    c.on('data', d => this.recv(d, c));
    c.on('close', () => { this.conns.delete(c.peer); const p = this.players.get(c.peer); this.players.delete(c.peer); if (p) { const tx = `${p.call} 離開房間`; this.broadcast({ t: 'sys', text: tx }); this.fire('sys', { text: tx }); this.fire('left', { id: c.peer }); this.broadcast({ t: 'left', id: c.peer }); } this.emitLobby(); }); }
  recv(d, c) { if (!d || !d.t) return;
    if (this.host) { const id = c.peer;
      if (d.t === 'hello') { if (!this.conns.has(id)) return; this.players.set(id, { id, name: d.name, call: d.call, jet: d.jet, rank: d.rank }); this.emitLobby(); const tx = `${d.call} 加入房間`; this.broadcast({ t: 'sys', text: tx }); this.fire('sys', { text: tx }); return; }
      if (d.t === 'me') { const p = this.players.get(id); if (p) { Object.assign(p, { jet: d.jet, call: d.call, name: d.name, rank: d.rank }); this.emitLobby(); } return; }
      d.id = id; if (d.t === 'chat' || d.t === 'st') this.broadcast(d, id); }
    else { if (d.t === 'lobby') this.lobby = d; if (d.t === 'full') { this.fire('sys', { text: d.why }); const was = this.code; this.leave(true); if (was) this.fire('closed', d.why); return; } }
    this.fire(d.t, d); }
  emitLobby() { if (!this.host) return; const L = { t: 'lobby', code: this.code, players: [...this.players.values()], inFlight: this.inFlight }; this.lobby = L; this.broadcast(L); this.fire('lobby', L); }
  updateMe() { if (!this.active) return; if (this.host) { const p = this.players.get(this.myId); if (p) Object.assign(p, this.me(), { host: true }); this.emitLobby(); } else this.send(Object.assign({ t: 'me' }, this.me())); }
  send(d) { if (this.host) this.broadcast(d); else if (this.hostConn && this.hostConn.open) try { this.hostConn.send(d); } catch (e) { } }
  sendTo(id, d) { const c = this.conns.get(id); if (c && c.open) try { c.send(d); } catch (e) { } }
  broadcast(d, except) { for (const [id, c] of this.conns) if (id !== except && c.open) try { c.send(d); } catch (e) { } }
  listen(t, f) { (this.ls[t] = this.ls[t] || []).push(f); return () => { this.ls[t] = (this.ls[t] || []).filter(x => x !== f); }; }
  fire(t, d) { for (const f of (this.ls[t] || []).slice()) try { f(d); } catch (e) { console.error(e); } }
  call(id) { const p = this.host ? this.players.get(id) : this.lobby && this.lobby.players.find(x => x.id === id); return p ? p.call : '隊員'; }
  leave(silent) { try { for (const c of this.conns.values()) c.close(); } catch (e) { } this.conns.clear(); this.hostConn = null; if (this.peer) try { this.peer.destroy(); } catch (e) { } this.peer = null; this.players.clear(); this.code = null; this.myId = null; this.inFlight = false; this.lobby = null; this.host = false; if (!silent) this.fire('lobby', null); }
}
