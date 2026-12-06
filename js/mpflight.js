// 多人任務：同步玩家位置、房主權威的敵機／任務狀態、命中回報
import * as THREE from 'three';
import { buildAircraft, buildJet, buildHeli, buildDrone, KinAircraft, GEAR_H } from './aircraft.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
const TYPE = { jet: 0, heli: 1, drone: 2 }, KIND = { hostile: 0, unknown: 1, drill: 2 }, KINDN = ['hostile', 'unknown', 'drill'], TYPEN = ['jet', 'heli', 'drone'];

export function installMP(Flight) {
  const P = Flight.prototype;
  P.mpInit = function (m) { const net = this.app.net; this.mp = null; this.remotes = new Map(); if (!net || !net.active || !net.inFlight || !m.mp) return;
    this.mp = net; this.mpHost = net.host; this.mpGuest = !net.host; this.mpSlot = m.mp.slot || 0; this.mpT = 0; this.mpEnT = 0; this.mpObjT = 0; this.mpBy = new Map(); this.mpHostObj = null;
    const L = this.mpUn = [];
    L.push(net.listen('st', d => this.mpState(d)), net.listen('left', d => this.mpDrop(d.id)), net.listen('chat', d => this.say(d.call || net.call(d.id), d.text, '#9dffb0', true)), net.listen('sys', d => this.say('房間', d.text, '#9dffb0', true)));
    if (this.mpGuest) { L.push(net.listen('en', d => this.mpEnemies(d)), net.listen('hurt', d => this.mpHurt(d)), net.listen('kill', d => this.mpKill(d)), net.listen('fx', d => this.combat.boom(V(...d.p), d.s || 1)),
      net.listen('say', d => this.say(d.who, d.text, d.color, true)), net.listen('obj', d => { this.mpHostObj = d; }), net.listen('mw', () => { this.combat.extWarn = 6; this.say('雷達', '飛彈警告！做大 G 轉彎，自動熱焰彈待命。', '#ff9d9d', true); }),
      net.listen('closed', () => { if (!this.over) { this.say('房間', '與房主斷線，改為單人飛行：自行返航降落。', '#9dffb0', true); this.mpHostObj = { over: true, ok: true, lost: true }; } })); }
    else L.push(net.listen('hit', d => this.mpHit(d)));
  };
  P.mpDispose = function () { for (const u of this.mpUn || []) u(); this.mpUn = []; for (const r of this.remotes.values()) this.scene.remove(r.model); this.remotes.clear(); };
  P.mpSpawn = function (W, m, H) { const s = this.mpSlot; return H ? this.padPos(this.base, 3 + s) : W.runwayStart(m.base, 380 + 170 * s, s % 2 ? 13 : -13); };
  // ---- 玩家狀態 ----
  P.mpState = function (d) { if (!d.id || d.id === this.mp.myId) return; let r = this.remotes.get(d.id);
    if (!r || r.jet !== d.jet) { if (r) this.scene.remove(r.model); const model = buildAircraft(d.jet, { serial: '', seed: 5 }); this.scene.add(model); r = { id: d.id, jet: d.jet, model, pos: V(...d.p), q: new THREE.Quaternion(...d.q), vel: V(), tp: V(), tq: new THREE.Quaternion(), rt: 0 }; this.remotes.set(d.id, r); }
    r.call = d.call; r.tp.set(...d.p); r.tq.set(...d.q); r.vel.set(...d.v); r.rt = this.t; r.hp = d.hp; r.crashed = !!d.c; r.onGround = !!d.o; r.gear = !!d.g; r.rpm = d.r || 0; r.thr = d.th || 0; };
  P.mpDrop = function (id) { const r = this.remotes.get(id); if (r) { this.scene.remove(r.model); this.remotes.delete(id); } };
  P.mpTick = function (dt) { if (!this.mp) return; const fm = this.fm, net = this.mp; this.mpT -= dt;
    if (this.mpT <= 0) { this.mpT = .1; const q = fm.q; net.send({ t: 'st', id: net.myId, call: this.app.save.pilot ? this.app.save.pilot.call : '隊員', jet: this.jet.id, p: [r1(fm.pos.x), r1(fm.pos.y), r1(fm.pos.z)], q: [r3(q.x), r3(q.y), r3(q.z), r3(q.w)], v: [r1(fm.vel.x), r1(fm.vel.y), r1(fm.vel.z)], hp: Math.round(this.combat.hp), c: fm.crashed ? 1 : 0, o: fm.onGround ? 1 : 0, g: fm.gear ? 1 : 0, r: r3(fm.rpm ?? 0), th: r3(fm.throttle || 0) }); }
    for (const [id, r] of this.remotes) { const age = Math.min(.6, this.t - r.rt); const pred = r.tp.clone().addScaledVector(r.vel, age); r.pos.lerp(pred, Math.min(1, dt * 10)); r.q.slerp(r.tq, Math.min(1, dt * 10));
      r.model.position.copy(r.pos); r.model.quaternion.copy(r.q); r.model.userData.rpm = r.rpm; r.model.visible = !r.crashed; if (r.model.userData.gear) r.model.userData.gear.visible = r.gear; this.flames(r.model, r.thr);
      if (this.t - r.rt > 12) this.mpDrop(id); }
    if (this.mpHost) { this.mpEnT -= dt; if (this.mpEnT <= 0) { this.mpEnT = .1; const CB = this.combat; const e = [];
        for (const x of CB.enemies) { if (x.sent && !x.m.visible) continue; const k = x.k, q = k.q; e.push([x.id, TYPE[x.type || 'jet'] ?? 0, KIND[x.kind] ?? 0, r1(k.pos.x), r1(k.pos.y), r1(k.pos.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r1(k.vel.x), r1(k.vel.y), r1(k.vel.z), (x.dead ? 1 : 0) | (x.out ? 2 : 0) | (x.smoking ? 4 : 0) | (x.m.visible ? 0 : 8) | (x.big ? 16 : 0)]); x.sent = true; }
        net.broadcast({ t: 'en', e, m: CB.missiles.slice(0, 24).map(mm => [r1(mm.pos.x), r1(mm.pos.y), r1(mm.pos.z), r1(mm.vel.x), r1(mm.vel.y), r1(mm.vel.z), mm.owner === 'enemy' ? 1 : 0]) }); }
      this.mpObjT -= dt; if (this.mpObjT <= 0) { this.mpObjT = 1; this.mpSendObj(); } }
  };
  P.mpSendObj = function (extra) { if (!this.mpHost) return; const o = this.obj[this.oi]; this.mp.broadcast(Object.assign({ t: 'obj', oi: this.oi, n: this.obj.length, text: o ? o.text : '返航', k: o ? o.k : 'end', bp: this.bp ? [r1(this.bp.x), r1(this.bp.y), r1(this.bp.z)] : null, over: this.over, ok: this.report ? this.report.ok : null, reason: this.report ? this.report.reason : '' }, extra || {})); };
  // ---- 房主：接收命中、計算敵機對遠端玩家的攻擊 ----
  P.mpByOf = function (id) { let b = this.mpBy.get(id); if (!b) { b = { d: { call: this.mp.call(id), color: '#9dffb0', lines: { kill: '擊落一架！' } }, kills: 0, remote: id }; this.mpBy.set(id, b); } return b; };
  P.mpHit = function (d) { const e = this.combat.enemies.find(x => x.id === d.eid); if (!e || e.dead || e.out) return; if (e.kind === 'unknown' && !e.hostileNow) { this.mp.sendTo(d.id, { t: 'say', who: '管制', text: '停止射擊！對方未表明敵意，不可開火！', color: '#ff9d9d' }); return; } this.combat.damage(e, d.dmg, this.mpByOf(d.id)); };
  P.mpBlues = function () { const out = []; for (const r of this.remotes.values()) if (!r.crashed && !r.onGround) out.push({ pos: r.pos, vel: r.vel, remote: r, key: r, fwd: r.vel.clone().normalize() }); return out; };
  // ---- 隊員：鏡像房主的敵機 ----
  P.mpEnemies = function (d) { const CB = this.combat, seen = new Set();
    for (const a of d.e) { const [id, ty, kd, x, y, z, qx, qy, qz, qw, vx, vy, vz, fl] = a; seen.add(id); let e = CB.enemies.find(q => q.id === id && q.remote);
      if (!e) { const type = TYPEN[ty] || 'jet', kind = KINDN[kd] || 'hostile'; const m = type === 'drone' ? buildDrone({ scale: fl & 16 ? 1.6 : 1 }) : type === 'heli' ? buildHeli('hostile', { noRoundel: true, rpm: 1 }) : buildJet(kind === 'drill' ? 'aggr' : 'enemy', { serial: kind === 'drill' ? '假想敵' : '', seed: 40 + id, noRoundel: kind !== 'drill' }); this.add(m);
        const k = new KinAircraft(m, 200); k.pos.set(x, y, z); e = { id, k, m, kind, type, remote: true, alive: true, dead: false, out: false, hp: 100, shadow: 0, tp: V(x, y, z), tq: new THREE.Quaternion(qx, qy, qz, qw), tv: V(vx, vy, vz), rt: this.t, msl: 0 }; CB.enemies.push(e); }
      e.kind = KINDN[kd] || e.kind; e.hostileNow = e.kind !== 'unknown'; e.tp.set(x, y, z); e.tq.set(qx, qy, qz, qw); e.tv.set(vx, vy, vz); e.rt = this.t; e.smoking = !!(fl & 4); e.m.visible = !(fl & 8) || (e.dead && e.m.visible);
      if (fl & 1 && !e.dead) { e.dead = true; e.alive = false; e.fallV = e.tv.clone(); CB.boom(e.k.pos, 1.2); }
      if (fl & 2 && !e.out) { e.out = true; e.outT = 0; } }
    for (const e of CB.enemies) if (e.remote && !seen.has(e.id) && !e.dead) e.m.visible = false;
    // 敵我飛彈（只做顯示）
    const ms = this.mpMsl = this.mpMsl || []; while (ms.length < d.m.length) { const mm = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 3, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8e8e8 })); this.add(mm); ms.push(mm); }
    ms.forEach((mm, i) => { const a = d.m[i]; mm.visible = !!a; if (a) { mm.position.set(a[0], a[1], a[2]); mm.lookAt(a[0] + a[3], a[1] + a[4], a[2] + a[5]); if (this.t % .05 < .02) this.grey.emit(mm.position.clone(), V(0, 1, 0), 3, 2.2, 3); } }); };
  P.mpRemoteStep = function (e, dt) { const k = e.k, age = Math.min(.6, this.t - e.rt); k.pos.lerp(e.tp.clone().addScaledVector(e.tv, age), Math.min(1, dt * 10)); k.q.slerp(e.tq, Math.min(1, dt * 10)); k.vel.copy(e.tv); e.m.position.copy(k.pos); e.m.quaternion.copy(k.q); this.flames(e.m, .7); };
  P.mpHurt = function (d) { const CB = this.combat; const dmg = d.w === 'msl' ? (CB.simple ? 45 : 70) : (CB.simple ? 2 : 4) * (d.k || 1); if (d.w === 'msl' && CB.flares > 0 && Math.random() < (CB.simple ? .45 : .3)) { CB.flares -= 2; CB.flareFx(this.fm.pos); this.bannerMsg('閃避成功', '熱焰彈騙開飛彈', 1000); return; } CB.hurtPlayer(dmg, null); };
  P.mpKill = function (d) { if (d.by === this.mp.myId) { this.combat.kills++; this.bannerMsg('擊落敵機！', `本任務擊落 ${this.combat.kills} 架`, 1800); this.app.input.rumble(.5, .7, 300); } else if (d.call) this.say(d.call, `${d.call}擊落一架！`, '#9dffb0', true); };
  // ---- 隊員的任務：跟隨房主的任務進度 ----
  P.mpMirror = function (o, next) { const h = this.mpHostObj; if (!h) { o.text = '等待房主任務資料…'; return null; }
    if (h.over) { if (h.ok || h.lost) { next(h.lost ? '改為自行返航' : '房主完成任務・返航降落'); } else this.finish(false, `任務失敗（${h.reason || '房主任務失敗'}）`); return null; }
    o.text = `房主任務 ${h.oi + 1}/${h.n}：${h.text}`; return h.bp ? V(...h.bp) : null; };
}
