// 敵我雙方自主 AI：敵方編隊大腦（長機／僚機、任務目標、戰況判斷）與友軍支援機
// 遊戲內為虛構的空中對抗，敵方編隊名稱皆為虛構。
import * as THREE from 'three';
import { buildJet, KinAircraft } from './aircraft.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const pick = a => a[(Math.random() * a.length) | 0];
const RED_NAMES = ['赤狐', '黑鳶', '灰狼', '紅隼', '夜梟', '鐵鷲'];
const BLUE_NAMES = ['雷神', '天弓', '神鷹', '飛虎'];
const MISSION_NAME = { sweep: '掃蕩', cap: '巡邏', strike: '突擊', recon: '偵察', escort: '護航', ambush: '伏擊', hunt: '獵殺', drill: '演習' };

export class EnemyBrain {
  constructor(cb) { this.cb = cb; this.fl = cb.fl; this.groups = []; this.allies = []; this.nameI = (Math.random() * 6) | 0; this.blueI = (Math.random() * 4) | 0; this.chatT = -99; }
  // ---- 敵方編隊 ----
  addGroup(list, opt = {}) {
    const fl = this.fl; const lead = list[0]; if (!lead) return null;
    const name = RED_NAMES[this.nameI++ % RED_NAMES.length]; const home = opt.home ? opt.home.clone() : lead.k.pos.clone();
    const g = { id: this.groups.length, name, mission: opt.mission || 'sweep', goal: opt.goal ? opt.goal.clone() : fl.fm.pos.clone(), home, members: list.slice(), n0: list.length, state: 'transit', t: 0, think: 0, morale: 1,
      fuel: 260 + Math.random() * 160 + (opt.fuel || 0), detect: 16000 + this.cb.rank * 1500 + Math.random() * 4000, said: {}, drill: lead.kind === 'drill', protect: opt.protect || null, loiter: 0, lead, reinforced: !!opt.noReinforce };
    list.forEach((e, i) => { e.group = g; e.role = i === 0 ? 'lead' : 'wing'; e.slot = i; e.lead = lead; e.callN = i + 1; e.order = { mode: 'transit' }; });
    this.groups.push(g);
    if (!opt.quiet) this.radio(g, { sweep: '編隊進入空域，搜索目標。', cap: '開始巡邏，保持警戒。', strike: '低空突穿，直撲目標！', recon: '偵察航線，拍完就走。', escort: '護航機就位，盯緊攻擊機。', ambush: '目標沒發現我們，從後方進入。', hunt: '雷達找到他們了，全隊追上去！', drill: '假想敵編隊就位，開始演習。' }[g.mission]);
    return g;
  }
  radio(g, text, force) { const fl = this.fl; if (!force && fl.t - this.chatT < 6) return; this.chatT = fl.t; fl.say(`截獲・${g.name}`, `「${text}」`, '#ff8f7a'); }
  blues() { // 我方可被攻擊的目標：玩家、隊友、友軍支援機、運輸機
    const fl = this.fl, fm = fl.fm, out = [];
    if (!fm.onGround && !fm.crashed && !fl.over) out.push({ pos: fm.pos, vel: fm.vel, isPlayer: true, key: 'player', fwd: fm.forward });
    for (const w of fl.wing) if (w.state === 'air' && !w.landed && !w.rtb && !w.lost) out.push({ pos: w.k.pos, vel: w.k.vel, wing: w, key: w, fwd: w.k.vel.clone().normalize() });
    for (const a of this.allies) if (!a.dead && !a.out) out.push({ pos: a.k.pos, vel: a.k.vel, ally: a, key: a, fwd: a.k.vel.clone().normalize() });
    if (fl.mpBlues) out.push(...fl.mpBlues());
    return out;
  }
  update(dt) {
    const fl = this.fl; if (fl.over) return; const blues = this.blues();
    for (const g of this.groups) {
      const alive = g.members.filter(e => !e.dead && !e.out); if (!alive.length) { g.state = 'gone'; continue; }
      g.t += dt; g.think -= dt; if (g.think > 0) continue; g.think = .5 + Math.random() * .3;
      const lead = alive.includes(g.lead) ? g.lead : alive[0]; if (lead !== g.lead) { g.lead = lead; lead.role = 'lead'; alive.forEach(e => e.lead = lead); this.radio(g, `長機被擊落！${lead.callN} 號接替指揮！`, true); }
      const c = alive.reduce((a, e) => a.add(e.k.pos), V()).multiplyScalar(1 / alive.length);
      let near = null, nd = 1e9; for (const b of blues) { const d = b.pos.distanceTo(c); if (d < nd) { nd = d; near = b; } }
      const lost = g.n0 - alive.length, hpAvg = alive.reduce((a, e) => a + Math.max(0, e.hp), 0) / alive.length / 100, dry = alive.every(e => !e.msl && e.gun === false);
      g.morale = Math.max(0, 1 - lost / g.n0 * .75 - (1 - hpAvg) * .4 - (g.t > g.fuel ? .5 : 0));
      if (lost > (g.lostSaid || 0)) { g.lostSaid = lost; if (g.drill) this.radio(g, `${lost} 號機被判定擊落，剩下的繼續！`, true); else this.radio(g, pick(['我們損失一架！', '僚機被擊中了！', '可惡，他們很強！']), true); }
      // 撤退判斷：損失過半、受創、燃油不足（演習則不撤退）
      if (!g.drill && g.state !== 'withdraw' && (g.morale < .42 || dry || g.t > g.fuel + 60)) { g.state = 'withdraw'; this.radio(g, g.t > g.fuel ? '燃油不足，全隊脫離返航！' : '損失太重，撤退！撤退！', true); fl.onEnemyWithdraw && fl.onEnemyWithdraw(g); }
      // 呼叫增援：中高階、士氣下滑時一次
      if (!g.drill && !g.reinforced && g.state === 'engage' && g.morale < .65 && this.cb.rank >= 2 && (fl.reinforceN || 0) < (this.cb.rank >= 6 ? 2 : 1) && Math.random() < .5) { fl.reinforceN = (fl.reinforceN || 0) + 1; g.reinforced = true; this.radio(g, '請求增援！目標比預期強！', true); fl.onEnemyReinforce && fl.onEnemyReinforce(g); }
      if (g.state === 'withdraw') { for (const e of alive) { e.order = { mode: 'withdraw' }; if (!near || e.k.pos.distanceTo(near.pos) > 14000) { e.out = true; e.outT = 0; e.exitDir = g.home.clone().sub(e.k.pos).setY(0).normalize(); } } continue; }
      // 任務目標：偵察機飛到目標後盤旋拍照再離開
      if (g.mission === 'recon' && g.state === 'transit' && Math.hypot(g.goal.x - c.x, g.goal.z - c.z) < 3000) { g.loiter += .6; if (g.loiter > 25 && !g.reconDone) { g.reconDone = true; this.radio(g, '偵照完成，脫離！', true); fl.onEnemyRecon && fl.onEnemyRecon(g); g.state = 'withdraw'; continue; } }
      // 主動搜索：雷達發現我方就轉為交戰；巡邏／掃蕩任務會主動找上門
      if (g.state === 'transit') {
        if (near && nd < g.detect && g.mission !== 'strike' && g.mission !== 'recon') { g.state = 'engage'; const fk = !g.drill && alive.length >= 2 && Math.random() < .3 + this.cb.rank * .07; g.flankT = fk ? 8 : 0; this.radio(g, fk ? pick(['二號從左翼、三號從右翼，包夾他！', '分兩邊包抄，別讓他跑了！']) : pick(['發現目標！全隊散開攻擊！', '雷達接觸，準備接戰！', '看到他們了，二號跟上，咬住他們！']), true); if (fk && near.isPlayer) fl.say('天眼', '注意！敵機分成兩路，想從側翼包夾你！', '#ff9d9d'); }
        else if (near && g.mission === 'recon' && nd < 6000) { g.state = 'engage'; this.radio(g, '被發現了！先甩掉他們！', true); }
        else if (g.mission === 'sweep' || g.mission === 'hunt' || g.mission === 'drill') { if (near && nd < 45000) g.goal.copy(near.pos); }
        else if (g.mission === 'escort' && g.protect) { const p = g.protect.find(e => !e.dead && !e.out); if (p) g.goal.copy(p.k.pos); if (near && g.protect.some(s => !s.dead && !s.out && s.k.pos.distanceTo(near.pos) < 9000)) { g.state = 'engage'; this.radio(g, '敵機接近攻擊機！攔住他們！', true); } }
      } else if (g.state === 'engage' && (!near || nd > 30000)) { g.state = 'transit'; this.radio(g, '丟失目標，重新集結。'); }
      // 指派命令
      if (g.flankT > 0) g.flankT -= .65;
      for (const e of alive) {
        if (g.state === 'transit') { e.order = e.role === 'lead' ? { mode: 'transit', goal: g.goal } : { mode: 'cover' }; continue; }
        if (e.strike && !e.engaged) continue;
        // 受飛彈追擊 → 防禦機動
        if (this.cb.missiles.some(m => m.target === e && m.pos.distanceTo(e.k.pos) < 3500 && !m.decoy)) { if (e.order.mode !== 'defend') { e.order = { mode: 'defend', t: 3 }; if (Math.random() < .5) this.radio(g, `${e.callN} 號遭飛彈攻擊，緊急迴避！`); } continue; }
        if (e.order.mode === 'defend' && (e.order.t -= .6) > 0) continue;
        // 隊友被咬住 → 前往支援（相互掩護）
        let help = null; for (const m of alive) if (m !== e) for (const b of blues) { const rel = m.k.pos.clone().sub(b.pos); if (rel.length() < 2500 && b.fwd.dot(rel.normalize()) > .8) { help = b; break; } }
        if (help && (e.role === 'wing' || Math.random() < .4)) { if (e.order.tgtKey !== help.key) { e.order = { mode: 'attack', tgt: help, tgtKey: help.key }; if (Math.random() < .6) this.radio(g, `${e.lead === e ? '僚機' : '長機'}，你後面有敵機，我來掩護！`); } else e.order.tgt = help; continue; }
        // 目標分配：長機選威脅最大的，僚機與長機攻擊同一目標或分散
        let best = null, bs = 1e9; for (const b of blues) { let s = b.pos.distanceTo(e.k.pos) / 1000; if (b.transport) s -= g.mission === 'strike' || g.mission === 'hunt' ? 12 : 4; if (b.isPlayer) s -= e.role === 'lead' ? 8 : 5; const takers = alive.filter(o => o !== e && o.order.tgtKey === b.key).length; s += takers * (e.role === 'wing' ? -1.5 : 3); if (s < bs) { bs = s; best = b; } }
        if (best && g.flankT > 0 && e.role === 'wing' && best.pos.distanceTo(e.k.pos) > 2500) e.order = { mode: 'flank', tgt: best, tgtKey: best.key, side: e.slot % 2 ? 1 : -1 };
        else if (best) e.order = { mode: 'attack', tgt: best, tgtKey: best.key }; else e.order = { mode: 'transit', goal: g.goal };
      }
    }
    this.updateAllies(dt, blues);
  }
  // ---- 友軍支援機（我方 AI）----
  spawnAllies(n, from, opt = {}) {
    const fl = this.fl, out = []; const name = opt.name || BLUE_NAMES[this.blueI++ % BLUE_NAMES.length]; const jets = ['f16', 'idf', 'm2000', 'f16b70'];
    for (let i = 0; i < n; i++) { const type = opt.type || pick(jets); const m = buildJet(type, { serial: String(6600 + ((Math.random() * 300) | 0)), seed: 70 + i }); fl.add(m);
      const k = new KinAircraft(m, 250); k.pos.copy(from).add(V(i * 300, 200 * i, i * 200)); k.pos.y = Math.max(k.pos.y, 2000); const toP = (opt.toward || fl.fm.pos).clone().sub(k.pos).setY(0).normalize(); k.vel.copy(toP).multiplyScalar(250); k.orient(V(), 1);
      const a = { k, m, side: 'blue', kind: 'ally', alive: true, dead: false, out: false, hp: 100, msl: opt.msl ?? 2, mslCD: 4 + i * 2, gunCD: 0, skill: .55 + Math.random() * .3, flare: true, kills: 0, type: 'jet', spd: 250,
        d: { call: `${name}${['一', '二', '三', '四'][i]}號`, color: '#7fd8ff', lines: { kill: '擊落一架！' } }, helpPlayer: opt.helpPlayer !== false };
      this.allies.push(a); out.push(a); }
    return out;
  }
  updateAllies(dt, blues) {
    const fl = this.fl, cb = this.cb, W = fl.world, fm = fl.fm;
    for (const a of this.allies) {
      const k = a.k; if (a.dead) { if (a.m.visible) { a.fallV.y -= 9.81 * dt; k.pos.addScaledVector(a.fallV, dt); if (fl.t % .06 < dt) { fl.fire.emit(k.pos.clone(), V(0, 4, 0), 8, .6, 2); fl.grey.emit(k.pos.clone(), V(0, 3, 0), 14, 5, 3); } if (k.pos.y < Math.max(0, W.heightAt(k.pos.x, k.pos.z)) + 2) { cb.boom(k.pos, 1.5); a.m.visible = false; } } continue; }
      if (a.out) { k.steer(k.pos.clone().add(a.exit || (a.exit = V(Math.random() - .5, 0, Math.random() - .5).normalize().multiplyScalar(9000))).setY(5000), 270, dt, 3, W); fl.flames(a.m, k.thr); if ((a.outT = (a.outT || 0) + dt) > 60) a.m.visible = false; continue; }
      const reds = cb.enemies.filter(e => !e.dead && !e.out && e.kind !== 'unknown');
      if (!reds.length) { // 沒有敵機：與玩家會合一段時間後返航
        a.idle = (a.idle || 0) + dt; const slot = fm.pos.clone().add(V(-200 - a.k.pos.x % 7 * 30, 150, 300)); k.steer(slot, Math.max(200, fm.speed), dt, 3, W); fl.flames(a.m, k.thr);
        if (a.idle > 40 && !a.byeSaid) { a.byeSaid = true; fl.say(a.d.call, '空域淨空，我們返航了，祝順利！', a.d.color); a.out = true; } continue; }
      a.idle = 0;
      // 選目標：優先攻擊正咬住玩家或隊友的敵機
      let tg = null, bs = 1e9; for (const e of reds) { let s = e.k.pos.distanceTo(k.pos) / 1000; const o = e.order || {}; if (o.tgt && (o.tgt.isPlayer || o.tgt.wing || o.tgt.ally) && e.k.pos.distanceTo(o.tgt.pos) < 3000) s -= 6; if (s < bs) { bs = s; tg = e; } }
      const to = tg.k.pos.clone().sub(k.pos), dist = to.length(), kf = k.vel.clone().normalize();
      const threatened = reds.some(e => e.order && e.order.tgt && e.order.tgt.ally === a && e.k.pos.distanceTo(k.pos) < 2200);
      let aim = tg.k.pos.clone().addScaledVector(tg.k.vel, Math.min(2, dist / 450)); if (threatened && Math.random() < dt * .8) aim.add(V((Math.random() - .5) * 4000, (Math.random() - .5) * 800, (Math.random() - .5) * 4000));
      k.steer(aim, 270 + a.skill * 40, dt, 5 + a.skill * 2.5, W); fl.flames(a.m, k.thr);
      const ang = Math.acos(Math.max(-1, Math.min(1, kf.dot(to.clone().normalize()))));
      a.gunCD -= dt; if (dist < 900 && ang < 7 * Math.PI / 180 && a.gunCD <= 0) { a.gunCD = .1; cb.gunShot(k.pos.clone().addScaledVector(kf, 8), to.clone().normalize(), V(0, 1, 0).applyQuaternion(k.q), k.vel, 'npc', a); }
      a.mslCD -= dt; if (a.msl > 0 && a.mslCD <= 0 && dist > 1300 && dist < 6500 && ang < 18 * Math.PI / 180) { a.msl--; a.mslCD = 10 + Math.random() * 8; cb.launch(k.pos.clone(), k.vel, kf.clone(), tg, 'npc', a); fl.say(a.d.call, `${a.d.call}，飛彈發射！`, a.d.color); }
    }
  }
}
