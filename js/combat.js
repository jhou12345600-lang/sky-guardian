// 空戰系統：不明機攔截驅離、敵機、假想敵、機槍、飛彈、熱焰彈、受損
import * as THREE from 'three';
import { buildJet, buildHeli, buildDrone, KinAircraft } from './aircraft.js';
import { EnemyBrain } from './enemyai.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const segDist = (a, b, p) => { const ab = b.clone().sub(a); const t = clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1); return a.clone().addScaledVector(ab, t).distanceTo(p); };
let MSL_GEO, MSL_MAT;
const pick = a => a[(Math.random() * a.length) | 0];
const ACE_NAMES = ['紅十三', '幽靈', '毒蛇', '夜叉', '黑鷹', '赤焰'];
const ACE = { intro: ['台灣的飛行員，我等你很久了。', '就是你？讓我看看你有多少本事。', '這片空域，今天由我說了算。'], taunt: ['你甩不掉我的！', '太慢了！', '我已經咬住你了！', '就這點本事嗎？', '下一發就是你！'],
  hurt: ['可惡……你比我想的強！', '我中彈了……但還沒結束！'], hit: ['打中了！', '感覺到了嗎？這只是開始。'], flare: ['熱焰彈！想打中我還早得很！', '這種飛彈也想打中我？'], dead: ['不可能……彈射！彈射！', '我竟然……輸了……'] };
const tdistCall = (tgt, k) => tgt.pos.distanceTo(k.pos) < 2000 && k.vel.clone().normalize().dot(tgt.pos.clone().sub(k.pos).normalize()) > .9;

export class Combat {
  constructor(fl) {
    this.fl = fl; this.scene = fl.scene; const S = fl.app.save.settings; this.simple = S.simple !== false; this.easy = S.easy;
    this.enemies = []; this.missiles = []; this.bullets = []; this.ebullets = [];
    this.mslMax = Math.round((fl.jet.fm.missiles ?? 4) * (this.simple ? 1.5 : 1)); this.msl = this.mslMax; this.ammoMax = fl.jet.fm.gun === false ? 0 : this.simple ? 1020 : 510; this.ammo = this.ammoMax;
    this.weapon = this.ammoMax > 0 || !this.mslMax ? 'gun' : 'msl'; this.hp = 100; this.flares = 30; this.fireCD = 0; this.mslCD = 0; this.lockT = 0; this.warn = 0; this.kills = 0; this.roe = false; this.mslFired = 0; this.hits = 0; this.stat = { hit: 0, decoy: 0, timeout: 0, ground: 0 };
    this.brain = new EnemyBrain(this);
    this.tr = this.lines(0xffd27a, 320); this.etr = this.lines(0xff6a5a, 240);
    if (!MSL_GEO) { MSL_GEO = new THREE.CylinderGeometry(.09, .09, 3, 8); MSL_GEO.rotateX(Math.PI / 2); MSL_MAT = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: .5, metalness: .3 }); }
  }
  lines(color, n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setDrawRange(0, 0);
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); l.frustumCulled = false; this.scene.add(l); return l; }
  dispose() { this.scene.remove(this.tr, this.etr); for (const m of this.missiles) this.scene.remove(m.mesh); }
  get rank() { return this.fl.app.save.rank; }
  // kind：drill 假想敵（訓練判定）／unknown 不明機（需驅離）／hostile 敵機
  spawn(kind, n, center, opt = {}) {
    const fm = this.fl.fm; const list = [];
    for (let i = 0; i < n; i++) {
      const type = opt.type || 'jet', jet = type === 'jet';
      const m = type === 'drone' ? buildDrone({ scale: opt.big ? 1.6 : 1, color: kind === 'drill' ? 0xd8b46a : 0xb9bec3 }) : type === 'heli' ? buildHeli('hostile', { noRoundel: true, rpm: 1, seed: 40 + i }) : buildJet(kind === 'drill' ? 'aggr' : 'enemy', { serial: kind === 'drill' ? '假想敵' : '', seed: 40 + i + this.enemies.length, noRoundel: kind !== 'drill' }); this.fl.add(m);
      const spd = opt.spd || (jet ? (kind === 'unknown' ? 220 : 260) : type === 'heli' ? 62 : 55);
      const k = new KinAircraft(m, spd); if (!jet) k.minSpd = type === 'heli' ? 25 : spd * .8; const side = (i - (n - 1) / 2) * (jet ? 1400 : 500);
      const toP = fm.pos.clone().sub(center).setY(0).normalize(); const r = V(-toP.z, 0, toP.x);
      k.pos.copy(center).addScaledVector(r, side).add(V(0, (opt.alt || 6000) + i * (jet ? 250 : 40) - center.y, 0)); k.pos.y = Math.max(k.pos.y, opt.strike ? 400 : jet ? 1500 : 200);
      const head = opt.toward ? opt.toward.clone().sub(k.pos).setY(0).normalize() : toP; k.vel.copy(head).multiplyScalar(spd); k.orient(V(), 1);
      const e = { k, m, kind, type, spd, hp: type === 'drone' ? 45 : 100, alive: true, out: false, dead: false, skill: opt.skill !== undefined ? clamp(opt.skill + Math.random() * .08, .2, .97) : clamp(.45 + this.rank * .045 + Math.random() * .1, .4, .95), msl: opt.msl !== undefined ? opt.msl : jet && kind !== 'unknown' ? 2 : 0, strike: opt.strike ? opt.strike.clone() : null, engaged: !opt.strike, gun: type !== 'drone', mslCD: 3 + Math.random() * 6, gunCD: 0,
        shadow: 0, willTurn: kind === 'unknown' && Math.random() < (opt.hostileChance || 0), goal: opt.toward ? opt.toward.clone() : null, alt: opt.alt || 6000, jink: 1, jt: 0, flare: jet ? 2 + (this.rank >= 3 ? 1 : 0) : 0, id: this.enemies.length };
      e.hpMax = e.hp; if (opt.ace && i === 0) { e.ace = { name: pick(ACE_NAMES), taunt: this.fl.t + 8 }; e.hp = e.hpMax = jet ? 260 : 200; e.skill = Math.max(e.skill, .9 + Math.random() * .06); e.msl = jet ? 4 : 0; e.flare = jet ? 4 : 2; e.mslCD = 5; e.spd = spd + 20; e.dmgK = 1.3; }
      this.enemies.push(e); list.push(e);
    }
    if (opt.ace && list[0]) this.fl.say(`王牌・${list[0].ace.name}`, `「${pick(ACE.intro)}」`, '#ff6a5a');
    if (kind !== 'unknown' && opt.type !== 'drone' && list.length && !opt.noGroup) this.brain.addGroup(list, { mission: opt.mission || (opt.strike ? 'strike' : kind === 'drill' ? 'drill' : opt.ambush ? 'ambush' : 'sweep'), goal: opt.goal || opt.toward || fm.pos, home: center, protect: opt.protect, quiet: opt.quiet, fuel: opt.fuel, noReinforce: opt.noReinforce });
    return list;
  }
  get active() { return this.enemies.filter(e => e.alive && !e.out && !e.dead); }
  get threats() { return this.enemies.filter(e => e.alive && !e.out && !e.dead && e.kind !== 'unknown'); }
  // ---------------- 每幀更新 ----------------
  update(dt, inp) {
    const fl = this.fl, fm = fl.fm, W = fl.world, snd = fl.app.sound; const myF = fm.forward.clone(); this.brain.update(dt);
    // 自動選擇目標
    let best = null, bs = 1e9; for (const e of this.active) { const d = e.k.pos.clone().sub(fm.pos); const dist = d.length(); const ang = Math.acos(clamp(myF.dot(d.normalize()), -1, 1)); e.dist = dist; e.ang = ang;
      const sc = ang * 2 + dist / 4000 + (e.kind === 'unknown' ? 1.5 : 0); if (sc < bs) { bs = sc; best = e; } }
    if (!this.target || !this.target.alive || this.target.out || this.target.dead || (best && best !== this.target && bs < (this.target.ang * 2 + this.target.dist / 4000) - .4)) this.target = best;
    fl.target = this.target;
    // 武器切換
    if (inp.weaponSwitch && (!this.ammoMax || !this.mslMax)) { if (fl.t - (this.hintT || -9) > 1) { this.hintT = fl.t; fl.bannerMsg(!this.ammoMax && !this.mslMax ? '本機無武裝' : this.ammoMax ? '本機只有機槍' : '本機只有飛彈', !this.ammoMax && !this.mslMax ? '遇到不明機請伴飛監控、回報並呼叫戰機支援' : '', 1300); } }
    else if (inp.weaponSwitch) { this.weapon = this.weapon === 'gun' ? 'msl' : 'gun'; fl.bannerMsg(this.weapon === 'gun' ? '武器：機槍' : '武器：飛彈', this.weapon === 'gun' ? `彈藥 ${this.ammo} 發・目標在瞄準圈內會自動修正彈道` : `剩餘 ${this.msl} 枚・鎖定目標後發射`, 1300); snd.click(); }
    // 飛彈鎖定
    const t = this.target, mCone = (this.simple ? 35 : this.easy ? 25 : 18) * D2R; const canLock = t && !fm.onGround && t.dist > 500 && t.dist < 9000 && t.ang < mCone;
    if (this.weapon === 'msl' && canLock) { const before = this.lockT; this.lockT = Math.min(1.2, this.lockT + dt); if (before < 1.2 && this.lockT >= 1.2) snd.tone(1600, .25, 'sine', .06); else if (fl.t % .25 < dt && this.lockT < 1.2) snd.tone(900, .05, 'square', .04); }
    else this.lockT = Math.max(0, this.lockT - dt * 2);
    this.locked = this.lockT >= 1.2 ? t : null;
    // 開火
    this.fireCD -= dt; this.mslCD -= dt;
    const gCone = (this.simple ? 25 : this.easy ? 14 : 9) * D2R; this.gunReady = !!(t && t.kind !== 'unknown' && t.dist < 1600 && t.ang < gCone);
    if (inp.fire && !fm.onGround && !fl.over && !this.ammoMax && !this.mslMax) { if (fl.t - (this.hintT || -9) > 1.5) { this.hintT = fl.t; fl.bannerMsg('本機無武裝', '請伴飛監控不明目標並回報，敵對目標交給隊友或戰機處理', 1200); } }
    else if (inp.fire && !fm.onGround && !fl.over && this.simple && ((this.weapon === 'gun' && !this.gunReady) || (this.weapon === 'msl' && !this.locked))) { // 簡易模式：自動瞄準就緒才開火
      if (fl.t - (this.hintT || -9) > 1.2) { this.hintT = fl.t; fl.bannerMsg(this.weapon === 'gun' ? (t && t.kind === 'unknown' ? '不可對不明機開火' : '機槍未就緒') : '飛彈鎖定中…', this.weapon === 'gun' ? '目標進入 1.6 公里內、瞄準圈內會自動開火' : '把目標放進虛線圈約 1 秒即可鎖定', 900); } }
    else if (inp.fire && !fm.onGround && !fl.over) {
      if (this.weapon === 'gun' && this.ammo > 0) { while (this.fireCD <= 0 && this.ammo > 0) { this.fireCD += .05; this.ammo = Math.max(0, this.ammo - 5); this.gunShot(fm.pos, fm.forward.clone(), V(0, 1, 0).applyQuaternion(fm.q), fm.vel, 'player'); if (Math.random() < .5) snd.burst(.04, .06, 700); } }
      const guiding = this.simple && this.locked && this.missiles.some(x => x.owner === 'player' && x.target === this.locked && !x.decoy);
      if (this.weapon === 'msl' && this.mslCD <= 0 && this.msl > 0 && guiding && fl.t - (this.hintT || -9) > 1.2) { this.hintT = fl.t; fl.bannerMsg('飛彈導引中', '等這枚飛彈命中或被騙開再發射下一枚', 900); }
      if (this.weapon === 'msl' && this.mslCD <= 0 && this.msl > 0 && !guiding) { this.msl--; this.mslCD = .9; this.mslFired++; this.launch(fm.pos.clone().addScaledVector(V(0, -1, 0).applyQuaternion(fm.q), 1.2), fm.vel, fm.forward.clone(), this.locked, 'player', null); snd.burst(.6, .25, 300);
        fl.bannerMsg(this.locked ? '飛彈發射！' : '飛彈發射（未鎖定）', this.locked ? '已鎖定目標，飛彈自動導引' : '沒有鎖定，飛彈直線飛行', 1000); }
      if (this.weapon === 'gun' && this.ammo <= 0 && fl.t % 1 < dt) fl.bannerMsg('機槍彈藥用完', '按 R 切換飛彈', 900);
      if (this.weapon === 'msl' && this.msl <= 0 && fl.t % 1 < dt) fl.bannerMsg('飛彈用完', '按 R 切換機槍', 900);
    }
    if (this.fireCD < 0) this.fireCD = 0;
    this.updateEnemies(dt); this.updateBullets(dt); this.updateMissiles(dt);
    this.drawLines(this.tr, this.bullets); this.drawLines(this.etr, this.ebullets);
  }
  gunShot(pos, fwd, up, vel, owner, shooter) {
    const fl = this.fl; const muzzle = pos.clone().addScaledVector(fwd, 6).addScaledVector(up, .4); let dir = fwd.clone();
    const t = owner === 'player' ? this.target : shooter && shooter.gunTarget; const cone = owner === 'player' ? (this.simple ? 25 : this.easy ? 14 : 9) * D2R : 10 * D2R;
    if (t && t.alive && !t.dead) { const lp = this.leadPoint(muzzle, vel, t.k.pos, t.k.vel); if (lp) { const to = lp.sub(muzzle).normalize(); if (Math.acos(clamp(to.dot(fwd), -1, 1)) < cone) dir = to; } } // 自動瞄準（彈道修正，含本機速度）
    const sp = owner === 'player' ? .004 : .012; dir.add(V((Math.random() - .5) * sp, (Math.random() - .5) * sp, (Math.random() - .5) * sp)).normalize();
    this.bullets.push({ p: muzzle, v: dir.multiplyScalar(1050).add(vel), t: 0, owner, shooter });
    if (this.bullets.length > 300) this.bullets.shift();
  }
  leadPoint(muzzle, vel, tp, tv) { const rv = tv.clone().sub(vel); let t = tp.distanceTo(muzzle) / 1050; if (t > 1.6) return null; for (let i = 0; i < 3; i++) { const rel = tp.clone().sub(muzzle).addScaledVector(rv, t); t = rel.length() / 1050; } return muzzle.clone().add(tp.clone().sub(muzzle).addScaledVector(rv, t)); }
  enemyShot(e, target) { const k = e.k; const muzzle = k.pos.clone().addScaledVector(k.vel.clone().normalize(), 6); const tp = target.pos; const d = tp.distanceTo(muzzle);
    const lead = tp.clone().addScaledVector(target.vel, d / 1000); const err = (this.simple ? 3.5 : this.easy ? 2.4 : 1.6) * (1.3 - e.skill) * D2R * 3; const dir = lead.sub(muzzle).normalize().add(V((Math.random() - .5) * err, (Math.random() - .5) * err, (Math.random() - .5) * err)).normalize();
    if (Math.random() < .5) this.fl.fire.emit(muzzle.clone(), k.vel.clone(), 2.6, .06, 1); // 槍口火光
    this.ebullets.push({ p: muzzle, v: dir.multiplyScalar(1000).add(k.vel), t: 0, e }); if (this.ebullets.length > 240) this.ebullets.shift(); }
  updateBullets(dt) {
    const fl = this.fl, fm = fl.fm;
    for (const b of this.bullets) { const a = b.p.clone(); b.p.addScaledVector(b.v, dt); b.t += dt; if (b.t > 1.8) { b.dead = true; continue; }
      for (const e of this.enemies) { if (!e.alive || e.dead || e.out && e.kind === 'drill') continue; if (Math.abs(e.k.pos.x - b.p.x) > 200 || Math.abs(e.k.pos.z - b.p.z) > 200) continue;
        if (segDist(a, b.p, e.k.pos) < 9) { b.dead = true; this.damage(e, 9, b.owner === 'player' ? 'player' : b.shooter); break; } } }
    this.bullets = this.bullets.filter(b => !b.dead);
    for (const b of this.ebullets) { const a = b.p.clone(); b.p.addScaledVector(b.v, dt); b.t += dt; if (b.t > 1.6) { b.dead = true; continue; }
      if (!b.nm && !fm.onGround && Math.abs(b.p.x - fm.pos.x) < 300 && Math.abs(b.p.z - fm.pos.z) < 300) { const sd = segDist(a, b.p, fm.pos); if (sd < 45 && sd >= (fl.heli ? 6 : 8)) { b.nm = true; if (fl.t - (this.whizT || -9) > .12) { this.whizT = fl.t; fl.app.sound.burst(.07, .08, 2800); fl.shk = Math.min(1.5, (fl.shk || 0) + .1); } } }
      if (!fm.onGround && segDist(a, b.p, fm.pos) < (fl.heli ? 6 : 8)) { b.dead = true; this.hurtPlayer((this.simple ? 2 : 4) * ((b.e && b.e.dmgK) || 1), b.e); continue; }
      if (!b.dead && fl.remotes) for (const r of fl.remotes.values()) if (!r.crashed && !r.onGround && segDist(a, b.p, r.pos) < 9) { b.dead = true; fl.mp.sendTo(r.id, { t: 'hurt', w: 'gun', k: (b.e && b.e.dmgK) || 1 }); break; }
      if (!b.dead) for (const al of this.brain.allies) if (!al.dead && !al.out && segDist(a, b.p, al.k.pos) < 9) { b.dead = true; this.damage(al, 5, b.e); break; }
      if (!b.dead) for (const w of fl.wing) if (!w.landed && w.state === 'air' && segDist(a, b.p, w.k.pos) < 8) { b.dead = true; w.dmg = (w.dmg || 0) + 3; break; } }
    this.ebullets = this.ebullets.filter(b => !b.dead);
  }
  drawLines(l, arr) { const P = l.geometry.attributes.position.array; const n = Math.min(arr.length, P.length / 6); for (let i = 0; i < n; i++) { const b = arr[i]; const tail = b.p.clone().addScaledVector(b.v, -.025); P.set([b.p.x, b.p.y, b.p.z, tail.x, tail.y, tail.z], i * 6); }
    l.geometry.setDrawRange(0, n * 2); l.geometry.attributes.position.needsUpdate = true; }
  launch(pos, vel, dir, target, owner, shooter) {
    const mesh = new THREE.Mesh(MSL_GEO, MSL_MAT); mesh.position.copy(pos); this.scene.add(mesh);
    this.missiles.push({ pos: pos.clone(), vel: vel.clone().addScaledVector(dir, 40), spd: vel.length() + 40, target, owner, shooter, t: 0, mesh, decoy: null, warned: false });
  }
  tgtOf(m) { const fm = this.fl.fm; if (m.target && m.target.remote) { const r = m.target.remote; return { pos: r.pos, vel: r.vel, alive: !r.crashed && this.fl.remotes.has(r.id) }; } if (m.target === 'player') return { pos: fm.pos, vel: fm.vel, alive: !fm.crashed && !this.fl.over }; if (m.target && m.target.k) return { pos: m.target.k.pos, vel: m.target.k.vel, alive: m.target.alive && !m.target.dead && !m.target.out }; if (m.target && m.target.wing) return { pos: m.target.wing.k.pos, vel: m.target.wing.k.vel, alive: !m.target.wing.landed }; return null; }
  updateMissiles(dt) {
    const fl = this.fl, fm = fl.fm, W = fl.world; this.warn = 0;
    for (const m of this.missiles) {
      m.t += dt; m.spd = Math.min(780, m.spd + 160 * dt); const T = this.tgtOf(m); let aim = null;
      if (m.decoy) aim = m.decoy; else if (T && T.alive) { const d = T.pos.distanceTo(m.pos); aim = T.pos.clone().addScaledVector(T.vel, clamp(d / m.spd, 0, 3)); }
      const dir = m.vel.clone().normalize();
      if (aim && m.t > .25) { const want = aim.clone().sub(m.pos).normalize(); const ang = Math.acos(clamp(dir.dot(want), -1, 1)); const maxT = (m.owner === 'enemy' ? (this.simple ? .9 : this.easy ? 1.1 : 1.3) : 1.6) * dt; dir.lerp(want, ang > 1e-4 ? Math.min(1, maxT / ang) : 1).normalize(); }
      m.vel.copy(dir).multiplyScalar(m.spd); m.pos.addScaledVector(m.vel, dt); m.mesh.position.copy(m.pos); m.mesh.lookAt(m.pos.clone().add(dir));
      if (fl.t % .04 < dt) { fl.grey.emit(m.pos.clone(), V(0, 1, 0), 3, 2.2, 3); fl.fire.emit(m.pos.clone(), V(), 2.2, .12, 1); }
      // 側飛（Beam）與近距離大 G 急轉：讓敵方飛彈丟失鎖定
      if (m.target === 'player' && m.owner === 'enemy' && T && T.alive && !m.decoy) { const d = T.pos.distanceTo(m.pos); const los = T.pos.clone().sub(m.pos).normalize(); const beam = fm.speed > 60 && d > 900 && d < 8000 && Math.abs(fm.vel.clone().normalize().dot(los)) < .35;
        m.notch = beam ? (m.notch || 0) + dt : Math.max(0, (m.notch || 0) - dt * .5); const need = this.simple ? 1.3 : this.easy ? 1.8 : 2.4;
        if (beam && m.notch > .35 && !m.notchSaid && fl.t - (this.notchHintT || -9) > 2) { m.notchSaid = true; this.notchHintT = fl.t; fl.bannerMsg('側飛中…', '保持飛彈在你的 3 點或 9 點鐘方向', 900); }
        if (m.notch > need) { m.decoy = m.pos.clone().addScaledVector(m.vel, 2).add(V(0, -300, 0)); m.dk = 'notch'; this.stat.notch = (this.stat.notch || 0) + 1; this.dodged = (this.dodged || 0) + 1; fl.bannerMsg('飛彈丟失鎖定！', '側飛（Beam）甩開飛彈', 1500); fl.say('天眼', '漂亮！飛彈被你甩掉了！', '#9fd3ff'); }
        else if (d < 650 && fm.g > (this.simple ? 5.5 : 6.5) && !m.breakTried) { m.breakTried = true; if (Math.random() < (this.simple ? .55 : .4)) { m.decoy = fm.pos.clone().addScaledVector(fm.vel, -1.2).add(V(0, -80, 0)); m.dk = 'break'; this.dodged = (this.dodged || 0) + 1; fl.bannerMsg('急轉閃避成功！', `${fm.g.toFixed(1)} G 急轉，飛彈追不上`, 1400); } } }
      // 熱焰彈誘餌
      if (T && T.alive && !m.decoy) { const d = T.pos.distanceTo(m.pos);
        if (m.target === 'player') { this.warn = Math.max(this.warn, 1 - d / 8000); if (!m.warned) { m.warned = true; fl.say('雷達', '飛彈警告！做大 G 轉彎，自動熱焰彈待命。', '#ff9d9d'); }
          if (d < 1300 && !m.flareTried && this.flares > 0) { m.flareTried = true; this.flares -= 2; this.flareFx(fm.pos); if (Math.random() < (this.simple ? .8 : this.easy ? .65 : .5) + (fm.g > 6 ? .15 : 0)) { m.decoy = fm.pos.clone().add(V(0, -60, 0)).addScaledVector(fm.vel, -.5); m.dk = 'flare'; this.dodged = (this.dodged || 0) + 1; } } }
        else if (m.target && m.target.k && d < 1300 && !m.flareTried) { m.flareTried = true; const e = m.target; if (e.flare && Math.random() < (e.ace ? .6 : .3 + e.skill * .25)) { e.flare = e.flare === true ? 0 : e.flare - 1; this.flareFx(e.k.pos); if (e.ace && m.owner === 'player') fl.say(`王牌・${e.ace.name}`, `「${pick(ACE.flare)}」`, '#ff6a5a'); m.decoy = e.k.pos.clone().add(V(0, -60, 0)).addScaledVector(e.k.vel, -.5); } } }
      // 命中
      if (T && T.alive && !m.decoy && segDist(m.pos.clone().addScaledVector(m.vel, -dt), m.pos, T.pos) < 22) { m.dead = true; if (m.owner === 'player') this.stat.hit++; this.boom(m.pos, 1); if (m.target === 'player') this.hurtPlayer(this.simple ? 45 : 70, m.shooter); else if (m.target.remote) fl.mp.sendTo(m.target.remote.id, { t: 'hurt', w: 'msl' }); else if (m.target.k) this.damage(m.target, 100, m.owner === 'player' ? 'player' : m.shooter); else if (m.target.wing) m.target.wing.dmg = 100; }
      if (m.decoy && m.pos.distanceTo(m.decoy) < 40) { m.dead = true; if (m.owner === 'player') this.stat.decoy++; this.boom(m.pos, .5); if (m.target === 'player' && m.dk === 'flare') fl.bannerMsg('閃避成功', '熱焰彈騙開飛彈', 1000); }
      if (!m.dead && (m.t > 14 || m.pos.y < Math.max(0, W.heightAt(m.pos.x, m.pos.z)))) { m.dead = true; if (m.owner === 'player') this.stat[m.t > 14 ? 'timeout' : 'ground']++; this.boom(m.pos, .5); }
      if (m.dead) this.scene.remove(m.mesh);
    }
    this.missiles = this.missiles.filter(m => !m.dead);
    if (this.extWarn > 0) { this.extWarn -= dt; this.warn = Math.max(this.warn, .6); }
    if (this.warn > 0 && fl.t % (.5 - this.warn * .35) < dt) fl.app.sound.tone(1400, .08, 'square', .06);
    const hot = this.enemies.some(e => !e.dead && !e.out && (e.kind === 'hostile' || e.kind === 'drill') && e.engaged !== false && e.k.pos.distanceTo(fm.pos) < 12000); // 交戰中的緊張心跳鼓點
    if (hot && !fl.over) { this.beat = (this.beat || 0) + dt * (1.6 + this.warn * 1.4); if (this.beat >= 1) { this.beat -= 1; fl.app.sound.tone(52, .16, 'sine', .16); fl.app.sound.tone(78, .1, 'triangle', .05, .18); } }
  }
  flareFx(p) { for (let i = 0; i < 6; i++) this.fl.fire.emit(p.clone().add(V((Math.random() - .5) * 8, -i * 4, (Math.random() - .5) * 8)), V((Math.random() - .5) * 20, -30, (Math.random() - .5) * 20), 6, 1.6, 1); }
  boom(p, s = 1) { const fl = this.fl; for (let i = 0; i < 8 * s; i++) fl.fire.emit(p.clone(), V((Math.random() - .5) * 40, (Math.random() - .5) * 40, (Math.random() - .5) * 40), 14 * s, .9, 3); for (let i = 0; i < 5 * s; i++) fl.grey.emit(p.clone(), V((Math.random() - .5) * 10, 6, (Math.random() - .5) * 10), 20 * s, 4, 3);
    const d = p.distanceTo(fl.cam.position); if (d < 6000) fl.app.sound.burst(.5, .3 * (1 - d / 6000), 160); if (d < 900) { fl.shk = Math.min(1.5, (fl.shk || 0) + (1 - d / 900) * .8 * s); fl.app.input.rumble(.4 * s, .3, 160); } }
  damage(e, dmg, by) {
    const fl = this.fl; if (e.dead || e.out) return;
    if (e.remote) { if (by === 'player') { fl.mp.send({ t: 'hit', eid: e.id, dmg }); this.hits++; if (e.kind === 'unknown') { if (fl.t - (this.roeT || -9) > 3) { this.roeT = fl.t; fl.bannerMsg('不可開火！', '對方未表明敵意', 1200); } } } return; }
    if (e.side === 'blue') { e.hp -= dmg; if (e.hp > 0) { if (e.hp < 50 && !e.hurtSaid) { e.hurtSaid = true; fl.say(e.d.call, `${e.d.call}中彈了，還能飛！`, e.d.color); } return; } e.dead = true; e.alive = false; e.fallV = e.k.vel.clone(); this.boom(e.k.pos, 1.2); fl.say(e.d.call, `${e.d.call}被擊落！彈射逃生！`, '#ff9d9d'); fl.alliesLost = (fl.alliesLost || 0) + 1; return; }
    if (e.kind === 'unknown' && !e.hostileNow) { if (by === 'player') { this.roe = true; fl.say('管制', '停止射擊！對方未表明敵意，你違反了交戰規則。', '#ff9d9d'); fl.finish(false, '違反交戰規則：對不明機開火'); } return; }
    if (by === 'player') this.hits++;
    e.hp -= dmg; if (e.hp > 0) { if (e.hp < e.hpMax * .5 && !e.smoking) { e.smoking = true; if (e.ace) fl.say(`王牌・${e.ace.name}`, `「${pick(ACE.hurt)}」`, '#ff6a5a'); } return; }
    e.alive = e.kind !== 'drill'; e.lastBy = by;
    if (e.kind === 'drill') { e.out = true; e.alive = true; e.outT = 0; if (by === 'player') { this.kills++; fl.bannerMsg('判定擊落！', '假想敵退出演習', 1600); } else if (by && by.d) { by.kills++; fl.say(by.d.call, by.d.lines.kill, by.d.color); } fl.app.sound.tone(1600, .3, 'sine', .07); return; }
    e.dead = true; e.alive = false; e.fallV = e.k.vel.clone(); this.boom(e.k.pos, 1.2); if (fl.mpHost) fl.mp.broadcast({ t: 'kill', eid: e.id, by: by === 'player' ? fl.mp.myId : by && by.remote ? by.remote : null, call: by === 'player' ? (fl.app.save.pilot ? fl.app.save.pilot.call : '房主') : by && by.d ? by.d.call : '' });
    if (by && by.remote) { by.kills++; return; }
    if (e.ace) fl.say(`王牌・${e.ace.name}`, `「${pick(ACE.dead)}」`, '#ff6a5a');
    if (by === 'player') { this.kills++; const st = this.streak = fl.t - (this.lastKillT ?? -99) < 12 ? (this.streak || 1) + 1 : 1; this.lastKillT = fl.t; this.bestStreak = Math.max(this.bestStreak || 0, st); if (e.ace) this.aceKills = (this.aceKills || 0) + 1;
      const B = e.ace ? [`擊落敵方王牌「${e.ace.name}」！`, '你才是這片天空真正的王牌！'] : st >= 4 ? ['殺戮狂潮！', `${st} 連續擊落・本任務 ${this.kills} 架`] : st === 3 ? ['三連擊落！TRIPLE', `本任務擊落 ${this.kills} 架`] : st === 2 ? ['連續擊落！DOUBLE', `本任務擊落 ${this.kills} 架`] : ['擊落敵機！', `本任務擊落 ${this.kills} 架`];
      fl.bannerMsg(B[0], B[1], e.ace ? 3400 : 1900); fl.slowmo = e.ace ? 1.8 : st >= 2 ? .9 : .5; fl.app.input.rumble(.5, .7, 300); fl.app.sound.tone(988, .1, 'sine', .07); fl.app.sound.tone(1319, .18, 'sine', .07, .1);
      if (this.kills === 5 && !this.ace5) { this.ace5 = true; fl.say('天眼', '單次任務擊落五架！你成為王牌飛行員了！', '#ffd27a'); } else if (st >= 2 && Math.random() < .6) { const w = fl.wing.find(x => x.state === 'air' && !x.landed); if (w) fl.say(w.d.call, pick(['好身手！又一架！', '太猛了！繼續！', '漂亮！敵人亂掉了！']), w.d.color); } } else if (by && by.d) { by.kills++; fl.say(by.d.call, `${by.d.call}，擊落一架！`, by.d.color); }
  }
  hurtPlayer(dmg, by) {
    const fl = this.fl; if (fl.over) return; this.hp = Math.max(0, this.hp - dmg); fl.shk = Math.min(1.5, (fl.shk || 0) + dmg / 25); fl.app.input.rumble(.8, .5, 200); this.hitFlash = 1;
    const drill = by && by.kind === 'drill'; if (by && by.ace && !by.dead && fl.t - (by.ace.hitT || -99) > 12) { by.ace.hitT = fl.t; fl.say(`王牌・${by.ace.name}`, `「${pick(ACE.hit)}」`, '#ff6a5a'); }
    if (this.hp <= 0) { if (drill) { fl.say('演習管制', '你已被假想敵判定擊落，退出演習。', '#ff9d9d'); fl.finish(false, '演習中被判定擊落'); }
      else { fl.say('塔台', '跳傘！跳傘！搜救隊已出發。', '#9fd3ff'); this.boom(fl.fm.pos, 1); fl.fm.crash('被敵機擊落，彈射逃生'); } }
  }
  // ---------------- 敵機 AI ----------------
  updateEnemies(dt) {
    const fl = this.fl, fm = fl.fm, W = fl.world; const easyK = this.simple ? .75 : this.easy ? .9 : 1.1;
    for (const e of this.enemies) {
      const k = e.k;
      if (e.dead) { if (e.m.visible) { e.fallV.y -= 9.81 * dt; k.pos.addScaledVector(e.fallV, dt); e.m.rotation.z += dt * 2; if (fl.t % .06 < dt) { fl.fire.emit(k.pos.clone(), V(0, 4, 0), 8, .6, 2); fl.grey.emit(k.pos.clone(), V(0, 3, 0), 14, 5, 3); }
          if (k.pos.y < Math.max(0, W.heightAt(k.pos.x, k.pos.z)) + 2) { this.boom(k.pos, 1.5); e.m.visible = false; } } continue; }
      if (e.remote) { if (e.out) { e.outT = (e.outT || 0) + dt; if (e.outT > 30) e.m.visible = false; } fl.mpRemoteStep(e, dt); continue; }
      if (e.out) { e.outT = (e.outT || 0) + dt; const away = e.exitDir || (e.exitDir = k.pos.clone().sub(fm.pos).setY(0).normalize()); const jet = e.type === 'jet' || !e.type; k.steer(k.pos.clone().addScaledVector(away, 6000).setY(jet ? Math.max(k.pos.y, 3000) + 300 : Math.max(k.pos.y, 300)), jet ? 280 : e.spd * 1.3, dt, jet ? 3 : 1.5, W);
        if (e.kind === 'drill' && fl.t % .3 < dt) fl.grey.emit(k.pos.clone(), V(0, 2, 0), 6, 3, 3); if (e.outT > 40 || k.pos.distanceTo(fm.pos) > 30000) e.m.visible = false; fl.flames(e.m, k.thr); continue; }
      if (e.smoking && fl.t % .15 < dt) fl.grey.emit(k.pos.clone(), V(0, 2, 0), 5, 2, 2);
      const to = fm.pos.clone().sub(k.pos); const dist = to.length(); const kf = k.vel.clone().normalize();
      if (e.kind === 'unknown' && !e.hostileNow) { // 不明機：飛往目標，玩家伴飛監控即可驅離
        const goal = e.goal || fm.pos; if (Math.hypot(goal.x - k.pos.x, goal.z - k.pos.z) < 4000) e.goal = k.pos.clone().add(V(Math.cos(fl.t * .05 + e.id) * 8000, 0, Math.sin(fl.t * .05 + e.id) * 8000));
        const jt = e.type === 'jet' || !e.type; k.steer(V(goal.x, jt ? Math.max(goal.y || 6000, 1500) : Math.max(e.alt, 250), goal.z), jt ? (dist < 7000 ? 170 : Math.min(220, e.spd)) : e.spd, dt, jt ? 2.5 : 1.2, W); // 被我機接近時減速觀察 fl.flames(e.m, k.thr);
        let dmin = fm.onGround ? 1e9 : dist; if (fl.remotes) for (const r of fl.remotes.values()) if (!r.onGround && !r.crashed) dmin = Math.min(dmin, r.pos.distanceTo(k.pos));
        if (dmin < 2000) { e.shadow += dt; if (!e.warnSaid) { e.warnSaid = true; fl.say('管制', `已接近${e.type === 'drone' ? '無人機' : '不明機'}。保持 2 公里內伴飛監控並廣播警告。`, '#cfd8e3'); } }
        if (e.shadow >= 15) { if (e.willTurn) { e.hostileNow = true; e.kind = 'hostile'; e.msl = (e.type === 'jet' || !e.type) && this.rank >= 2 ? 2 : 0; e.mslCD = 3; fl.say('管制', e.type === 'drone' ? '警告！無人機無視警告持續逼近，判定敵對，允許擊落！' : '警告！不明機開啟火控雷達轉向攻擊，允許開火！', '#ff9d9d'); fl.bannerMsg('對方轉為敵對！', '允許開火：選擇機槍或飛彈攻擊', 2200); }
          else { e.out = true; e.outT = 0; fl.say('管制', `${e.type === 'drone' ? '無人機' : '不明機'}已轉向離開，驅離成功。`, '#9fd3ff'); fl.bannerMsg('驅離成功', `${e.type === 'drone' ? '無人機' : '不明機'}轉向離開`, 1600); } }
        continue; }
      if (e.type === 'drone') { // 敵對無人機：沒有武裝，改變航向試圖逃離並持續偵察
        e.jt -= dt; if (e.jt < 0) { e.jt = 6 + Math.random() * 6; e.wan = k.pos.clone().add(V((Math.random() - .5) * 9000, 0, (Math.random() - .5) * 9000)); }
        k.steer(V(e.wan.x, Math.max(e.alt, 250), e.wan.z), e.spd * 1.15, dt, 1.5, W); continue; }
      if (e.strike && !e.engaged) { // 敵攻擊機：低空高速直撲目標，被攻擊或被貼近才反擊
        const g = e.strike, dg = Math.hypot(g.x - k.pos.x, g.z - k.pos.z); e.toGoal = dg;
        k.steer(V(g.x, Math.max(Math.max(0, W.heightAt(k.pos.x, k.pos.z)) + 350, 500), g.z), e.spd, dt, 2.5, W); fl.flames(e.m, k.thr);
        if ((dist < 1800 && e.skill > .55) || e.hp < 100) { e.engaged = true; fl.say('天眼', '敵攻擊機拋棄炸彈，轉向與你纏鬥！', '#ffb38a'); }
        if (dg < 2500) { e.out = true; e.outT = 0; e.reached = true; fl.onStrikeReached && fl.onStrikeReached(e); }
        continue; }
      // 戰鬥機 AI（假想敵與敵機）：依編隊大腦的命令行動（巡航、掩護長機、攻擊、防禦、撤退）
      const od = e.order || { mode: 'attack' }; const slow = e.type === 'heli'; const cruise = slow ? e.spd : 250;
      if (od.mode === 'flank' && od.tgt) { const tv = od.tgt.vel.clone().setY(0); const tf = tv.lengthSq() > 1 ? tv.normalize() : V(0, 0, 1); const tr = V(-tf.z, 0, tf.x); const goal = od.tgt.pos.clone().addScaledVector(tr, od.side * (slow ? 1200 : 3500)).addScaledVector(tf, slow ? 400 : 1500); goal.y = Math.max(goal.y, slow ? Math.max(0, W.heightAt(goal.x, goal.z)) + 150 : 1500); k.steer(goal, slow ? e.spd * 1.2 : 310, dt, slow ? 1.6 : 4.5, W); fl.flames(e.m, k.thr); continue; }
      if (od.mode === 'transit' || od.mode === 'cover' || od.mode === 'withdraw') {
        let goal, sp = cruise;
        if (od.mode === 'cover' && e.lead && !e.lead.dead && !e.lead.out) { const lk = e.lead.k, lf = lk.vel.clone().setY(0).normalize(), lr = V(-lf.z, 0, lf.x); goal = lk.pos.clone().addScaledVector(lr, (e.slot % 2 ? 1 : -1) * (slow ? 60 : 350) * Math.ceil(e.slot / 2)).addScaledVector(lf, -(slow ? 50 : 300) * Math.ceil(e.slot / 2)); const gap = goal.distanceTo(k.pos); sp = lk.vel.length() + Math.min(slow ? 20 : 90, gap * .08); goal.addScaledVector(lk.vel, 1.5); }
        else if (od.mode === 'withdraw') { const g = e.group; goal = (g ? g.home.clone() : k.pos.clone().addScaledVector(to, -1)).setY(Math.max(k.pos.y, slow ? 300 : 4000)); sp = slow ? e.spd * 1.3 : 300; }
        else { goal = (od.goal || (e.group && e.group.goal) || fm.pos).clone(); goal.y = slow ? Math.max(e.alt || 350, Math.max(0, W.heightAt(goal.x, goal.z)) + 150) : Math.max(goal.y || 5000, 2500); if (e.group && e.group.mission === 'recon' && Math.hypot(goal.x - k.pos.x, goal.z - k.pos.z) < 3500) goal = k.pos.clone().add(V(Math.cos(fl.t * .15 + e.id) * 3000, 0, Math.sin(fl.t * .15 + e.id) * 3000)).setY(goal.y); }
        k.steer(goal, sp, dt, slow ? 1.4 : 3.5, W); fl.flames(e.m, k.thr); continue; }
      let tgt = { pos: fm.pos, vel: fm.vel, isPlayer: true }; const wings = fl.wing.filter(w => w.state === 'air' && !w.landed && !w.rtb);
      if (od.mode === 'attack' && od.tgt) tgt = od.tgt;
      else if (!e.group) { if (wings.length && Math.random() < dt * .05) { e.prefWing = Math.random() < .35 ? wings[(Math.random() * wings.length) | 0] : null; if (e.prefWing && fl.t - (this.wingCallT || -99) > 25) { this.wingCallT = fl.t; const w = e.prefWing; fl.say(w.d.call, ['我被咬住了！誰來幫我甩掉牠！', '六點鐘有敵機，我甩不掉！快支援！', '敵機在我後面，請求支援！'][(Math.random() * 3) | 0], w.d.color); } } if (e.prefWing && wings.includes(e.prefWing)) tgt = { pos: e.prefWing.k.pos, vel: e.prefWing.k.vel, wing: e.prefWing }; }
      if (tgt.wing && tdistCall(tgt, k) && fl.t - (this.wingCallT || -99) > 25) { this.wingCallT = fl.t; const w = tgt.wing; fl.say(w.d.call, ['我被咬住了！誰來幫我甩掉牠！', '六點鐘有敵機，我甩不掉！快支援！', '敵機在我後面，請求支援！'][(Math.random() * 3) | 0], w.d.color); }
      const tto = tgt.pos.clone().sub(k.pos); const tdist = tto.length();
      const headOn = tgt.isPlayer && kf.dot(tto.clone().normalize()) > .9; const threatened = od.mode === 'defend' || (!headOn && fm.forward.dot(k.pos.clone().sub(fm.pos).normalize()) > .88 && dist < 3000); // 正面對頭時不閃，硬碰硬互射 e.jt -= dt; if (threatened && e.jt < 0) { e.jink = Math.random() < .5 ? -1 : 1; e.jt = 1.5 + Math.random() * 2; }
      let aim = tgt.pos.clone().addScaledVector(tgt.vel, Math.min(2, tdist / 450)); if (threatened) { const side = V(0, 1, 0).cross(kf).normalize().multiplyScalar(e.jink * 3000); aim = k.pos.clone().addScaledVector(kf, 1500).add(side).add(V(0, (Math.random() - .5) * 700, 0)); }
      if (slow) aim.y = Math.max(aim.y, Math.max(0, W.heightAt(aim.x, aim.z)) + 120); const reverse = !slow && !threatened && kf.dot(tto.clone().normalize()) < .4; k.steer(aim, slow ? e.spd * (1 + e.skill * .2) : reverse ? 215 + e.skill * 30 : (tdist > 2500 && tgt.isPlayer ? 320 : 260) + e.skill * 50 + (e.ace ? 25 : 0), dt, (slow ? 1.6 + e.skill : (5 + e.skill * 2.5) * easyK * (reverse ? 1.5 : 1)) * (e.ace ? 1.2 : 1), W); fl.flames(e.m, k.thr);
      if (e.ace && tgt.isPlayer && fl.t - e.ace.taunt > 22 && dist < 9000) { e.ace.taunt = fl.t; fl.say(`王牌・${e.ace.name}`, `「${pick(ACE.taunt)}」`, '#ff6a5a'); }
      if (fm.onGround || fl.over) continue;
      if (tgt.isPlayer && dist < 2200 && kf.dot(to.clone().normalize()) > .85 && fm.forward.dot(to.clone().normalize()) > .5 && fl.t - (this.sixT || -99) > 14) { this.sixT = fl.t; fl.say(fl.wing.length && !fl.wing[0].landed ? fl.wing[0].d.call : '天眼', '注意！敵機咬在你六點鐘！快轉彎甩開！', '#ff9d9d'); fl.bannerMsg('敵機在你後方！', '大 G 急轉或放熱焰彈', 1400); fl.app.sound.tone(520, .25, 'sawtooth', .07); }
      const tang = Math.acos(clamp(kf.dot(tto.clone().normalize()), -1, 1));
      // 機槍
      e.gunCD -= dt; e.bt = (e.bt || Math.random() * 3) + dt; const burstOk = e.type !== 'heli' || e.bt % 3.2 < 1.1; if (e.gun !== false && burstOk && tdist < (slow ? 1200 : 1500) && tang < (slow ? 10 : 12) * D2R && e.gunCD <= 0) { e.gunCD = .08; this.enemyShot(e, tgt); if (Math.random() < .35) fl.app.sound.burst(.04, tgt.isPlayer ? .06 : .03, 600); if (tgt.isPlayer) { this.gunWarnT = fl.t; this.gunWarnE = e; if (fl.t - (this.gunSayT || -99) > 10) { this.gunSayT = fl.t; const w = fl.wing.find(x => x.state === 'air' && !x.landed); const rel = e.k.pos.clone().sub(fm.pos), up = V(0, 1, 0).applyQuaternion(fm.q), rt = fm.forward.clone().cross(up).normalize(); const clk = ((Math.round(Math.atan2(rel.dot(rt), rel.dot(fm.forward)) / (Math.PI / 6)) % 12) + 12) % 12 || 12; fl.say(w ? w.d.call : '天眼', `敵機在你 ${clk} 點鐘開火！${clk >= 4 && clk <= 8 ? '快甩開他！' : '正面對頭，回擊！'}`, w ? w.d.color : '#ff9d9d'); } } }
      // 飛彈
      const mslR = e.ace ? 11000 : this.rank >= 2 ? 9500 : 8500;
      e.mslCD -= dt; if (e.msl > 0 && e.mslCD <= 0 && tdist > 1500 && tdist < mslR && tang < 25 * D2R) { e.msl--; e.mslCD = e.ace ? 9 + Math.random() * 5 : (this.simple ? 22 : 14) + Math.random() * 10; if (tgt.isPlayer && tdist > 7200) fl.say('天眼', `敵機在 ${(tdist / 1000).toFixed(0)} 公里外發射長程飛彈！準備側飛閃避！`, '#ff9d9d');
        this.launch(k.pos.clone(), k.vel, kf.clone(), tgt.isPlayer ? 'player' : tgt.remote ? { remote: tgt.remote } : tgt.ally ? tgt.ally : { wing: tgt.wing }, 'enemy', e); if (tgt.remote) fl.mp.sendTo(tgt.remote.id, { t: 'mw' }); const vic = tgt.ally || tgt.wing; if (vic) fl.say(vic.d.call, `${vic.d.call}遭飛彈攻擊，閃避中！`, vic.d.color); if (e.group && Math.random() < .5) this.brain.radio(e.group, `${e.callN} 號，飛彈發射！`); }
    }
  }
}
