import * as THREE from 'three';
import { buildJet, buildAircraft, buildTransport, FlightModel, HeliModel, KinAircraft, spinRotors, GEAR_H } from './aircraft.js';
import { Combat } from './combat.js';
import { apGuide } from './apguide.js';
import { installMP } from './mpflight.js';
import { JETS, BASES, NPCS, COMMANDS, MISSION_TYPES, ll2xz, hostileChance, armed, CITIES, threatLevel } from './data.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const VIEWN = { cockpit: '駕駛艙視角', chase: '近距追尾', far: '遠距追尾', cine: '電影視角' };
const KT = 1.94384, FT = 3.28084, D2R = Math.PI / 180;
export const POI = [['台北 101', 121.565, 25.034, 1800], ['日月潭', 120.91, 23.86, 2800], ['玉山主峰', 120.957, 23.47, 5000], ['雪山', 121.23, 24.38, 4800], ['太魯閣峽谷', 121.6, 24.16, 3200],
  ['墾丁', 120.8, 21.95, 1500], ['澎湖群島', 119.58, 23.57, 1500], ['綠島', 121.49, 22.66, 1500], ['蘭嶼', 121.55, 22.04, 1500], ['蘇澳港', 121.86, 24.6, 1500], ['台中港', 120.5, 24.29, 1500],
  ['阿里山', 120.8, 23.51, 3800], ['淡水河口', 121.4, 25.18, 1500], ['高雄港', 120.27, 22.6, 1500], ['花東縱谷', 121.3, 23.3, 2600], ['龜山島', 121.95, 24.84, 1500], ['大安溪口', 120.55, 24.4, 1500]];
const SHIPS = ['貨櫃船 遠帆號', '漁船 金順發', '科研船 海鷺號', '郵輪 星河號', '貨輪 青鳥號', '漁船 福滿財', '油輪 東昇號'];

function smokeTex(r, g, b) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, `rgba(${r},${g},${b},.9)`); gr.addColorStop(.5, `rgba(${r},${g},${b},.4)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
class Puffs { // 簡易粒子（煙、火）
  constructor(scene, tex, n, additive = false) { this.items = []; this.g = new THREE.Group(); scene.add(this.g); for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending })); s.visible = false; this.g.add(s); this.items.push({ s, life: 0 }); } this.i = 0; }
  emit(p, v, size, life, grow = 2) { const it = this.items[this.i++ % this.items.length]; it.s.position.copy(p); it.v = v.clone(); it.size = size; it.grow = grow; it.life = it.max = life; it.s.visible = true; }
  update(dt) { for (const it of this.items) { if (it.life <= 0) continue; it.life -= dt; const k = 1 - it.life / it.max; it.s.position.addScaledVector(it.v, dt); it.s.scale.setScalar(it.size * (1 + k * it.grow)); it.s.material.opacity = Math.max(0, 1 - k) * .9; if (it.life <= 0) it.s.visible = false; } }
  dispose(scene) { scene.remove(this.g); }
}
class Ribbon { // 翼尖凝結尾
  constructor(scene, n = 50, w = .5) { this.n = n; this.w = w; this.pts = []; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 8), 4));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; scene.add(this.mesh); }
  push(p, up, a) { this.pts.unshift({ p: p.clone(), up: up.clone(), a }); if (this.pts.length > this.n) this.pts.pop(); const P = this.mesh.geometry.attributes.position.array, C = this.mesh.geometry.attributes.color.array;
    for (let i = 0; i < this.n; i++) { const q = this.pts[Math.min(i, this.pts.length - 1)]; if (!q) continue; const w = this.w * (1 + i * .04); P.set([q.p.x + q.up.x * w, q.p.y + q.up.y * w, q.p.z + q.up.z * w, q.p.x - q.up.x * w, q.p.y - q.up.y * w, q.p.z - q.up.z * w], i * 6);
      const al = i < this.pts.length ? q.a * (1 - i / this.n) : 0; C.set([1, 1, 1, al, 1, 1, 1, al], i * 8); }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true; }
}
function buildCockpit(jetId, radarCanvas) {
  const g = new THREE.Group(); const dark = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: .85 }), mid = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: .7 });
  const box = (w, h, d, x, y, z, m = dark, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.x = rx; g.add(b); return b; };
  box(1.0, .34, .32, 0, -.56, -.68, dark, -.3); box(.86, .05, .26, 0, -.36, -.7); box(.26, .22, .9, -.44, -.62, -.05, mid); box(.26, .22, .9, .44, -.62, -.05, mid);
  const rt = new THREE.CanvasTexture(radarCanvas); rt.colorSpace = THREE.SRGBColorSpace;
  const pc = document.createElement('canvas'); pc.width = pc.height = 256; const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace;
  for (const [x, t] of [[-.19, rt], [.19, pt]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.2, .2), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(x, -.5, -.52); m.rotation.x = -.3; g.add(m);
    box(.23, .23, .02, x, -.502, -.527, mid, -.3); }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(.17, .15), new THREE.MeshBasicMaterial({ color: 0x9effd0, transparent: true, opacity: .03, depthWrite: false, toneMapped: false })); glass.position.set(0, -.22, -.6); glass.rotation.x = -.15; g.add(glass);
  box(.012, .07, .012, -.09, -.29, -.6, mid); box(.012, .07, .012, .09, -.29, -.6, mid);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(.62, .02, 6, 28, Math.PI), mid); bow.position.set(0, -.3, .15); g.add(bow);
  if (jetId !== 'f16') { const b2 = new THREE.Mesh(new THREE.TorusGeometry(.5, .025, 6, 24, Math.PI), mid); b2.position.set(0, -.3, -.75); b2.rotation.x = -.5; g.add(b2); }
  box(.04, .04, 1.6, -.58, -.3, -.2, mid); box(.04, .04, 1.6, .58, -.3, -.2, mid);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(.018, .022, .14, 8), mid); stick.position.set(jetId === 'f16' ? .4 : 0, -.55, -.25); g.add(stick);
  g.userData = { rt, pt, pc }; return g;
}

export class Flight {
  constructor(app) { this.app = app; this.scene = app.scene; this.world = app.world; this.cam = app.camera; }
  start(m) {
    const app = this.app, W = this.world, S = app.save; this.m = m; this.t = 0; this.over = false; this.endT = -1; this.objs3d = [];
    this.mode = ['cockpit', 'chase', 'far', 'cine'].includes(S.settings.view) ? S.settings.view : 'chase'; this.zoom = 1; this.fovZ = 1; this.lk = { x: 0, y: 0 }; this.lookEff = this.lk; this.cmd = 0; this.radioLog = []; this.helpT = 25; this.flyT = 0; this.started = false;
    W.setEnvironment(m.time, m.weather); this.turb = m.weather === 'storm' ? 1 : m.weather === 'cloudy' ? .25 : 0;
    const jet = this.jet = JETS[S.jet] || JETS.f16; const H = this.heli = jet.cat === 'heli'; this.armed = armed(jet.id); const fm = this.fm = H ? new HeliModel(jet.fm, S.settings.easy) : new FlightModel(jet.fm, S.settings.easy);
    this.base = BASES[m.base]; this.mpInit(m); const st = this.mp && this.mpSlot > 0 ? this.mpSpawn(W, m, H) : H ? this.padPos(BASES[m.base], 0) : W.runwayStart(m.base, 380, 0); fm.place(st.x, st.y + GEAR_H, st.z, st.hdg); app.input.throttle = 0; app.input.absMode = false; app.input.lookX = app.input.lookY = 0;
    this.model = buildAircraft(jet.id, { serial: jet.serial }); this.add(this.model);
    this.cockpit = buildCockpit(jet.id, app.radar); this.cockpit.position.set(...jet.eye); this.model.add(this.cockpit);
    this.base = BASES[m.base]; this.safety = 100; this.pen = {}; this.formS = []; this.kills = 0; this.events = []; this.touch = null; this.threatT = 0;
    // 停機坪靜態機
    for (let i = 0; i < 2; i++) { const p = buildAircraft(jet.id, { serial: String(+jet.serial + 7 + i), seed: 9 + i }); const b = this.base; const lx = 330, lz = H ? 200 + i * 40 : -150 + i * 60;
      p.position.set(b.x + b.rx * lx - b.fx * lz, b.elev + GEAR_H, b.z + b.rz * lx - b.fz * lz); p.rotation.y = -b.hdg * D2R + Math.PI / 2; this.add(p); }
    // 隊友
    this.wing = m.wingmen.map((id, i) => { const d = NPCS.find(n => n.id === id), sv = S.npcs[id]; const model = buildAircraft(jet.id, { serial: String(+jet.serial + 1 + i), seed: i + 2 }); this.add(model);
      const lead = m.type === 'formation' && i === 0; const p = H ? this.padPos(BASES[m.base], i + 1) : W.runwayStart(m.base, lead ? 540 : 380 - 120 * (m.type === 'formation' ? i : i + 1), lead ? 0 : (i % 2 ? 13 : -13));
      const k = new KinAircraft(model, 0); k.pos.set(p.x, p.y + GEAR_H, p.z); const h = p.hdg * D2R; k.vel.set(Math.sin(h), 0, -Math.cos(h)).multiplyScalar(.1); k.orient(V(), 1);
      return { d, sv, k, model, i, state: 'wait', delay: lead ? 5 : 4 + i * 3.5, cmd: 0, status: '待命', lead, inForm: true, warnT: 0, lockT: 0, kills: 0, hdg: h, landed: false };
    });
    if (m.type === 'formation' && this.wing.length) this.leader = this.wing[0];
    this.buildObjectives(m);
    // 信標
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(25, 25, 6000, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x5dd6ff, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(400, 8, 8, 48), new THREE.MeshBasicMaterial({ color: 0x5dd6ff, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = Math.PI / 2;
    this.beacon = new THREE.Group(); this.beacon.add(beam, ring); this.beacon.userData = { beam, ring }; this.add(this.beacon);
    this.smoke = new Puffs(this.scene, smokeTex(240, 120, 40), 90); this.fire = new Puffs(this.scene, smokeTex(255, 170, 60), 180, true); this.grey = new Puffs(this.scene, smokeTex(70, 70, 72), 260); this.combat = new Combat(this);
    this.trails = [new Ribbon(this.scene, 45, .35), new Ribbon(this.scene, 45, .35), new Ribbon(this.scene, 70, 1.6)];
    const twr = this.base.name.replace('基地', '');
    this.say('塔台', `${twr}塔台：${S.pilot.call}，${H ? '停機坪' : `跑道 ${String(Math.round(this.base.hdg / 10) || 36).padStart(2, '0')}`} 許可起飛。${m.weather === 'storm' ? '注意強陣風與雷雨。' : m.time === 'night' ? '夜間目視條件，跑道燈已開啟。' : '天氣良好。'}`, '#9fd3ff');
    if (this.wing.length && m.type !== 'formation') this.say('任務', `隊友就位：${this.wing.map(w => w.d.call).join('、')}。數字鍵 1–6 下達隊友指令。`, '#cfd8e3');
    if (m.type === 'formation') this.say(this.leader.d.call, `我是領隊${this.leader.d.call}，起飛後到我右後方僚機位置，保持隊形。`, this.leader.d.color);
    this.camQ = this.fm.q.clone(); this.cine = null; app.sound.init(); this.autoNav = false; this.autoLand = null; this.autoTO = false; this.airOnce = false; this.target = null; this.taxi = null; this.parkedMid = false;
    app.$('#flightHint').innerHTML = H ? '<b>直升機操作</b><br>W / S 上升・下降（按 W 垂直起飛）<br>A / D 左右轉向<br>Shift 加速前進・F 減速／懸停／後退<br><b style="color:#ff9d9d">空白鍵 開火・R 切換武器</b><br><b style="color:#7fe3ff">按住 E 自動追擊・瞄準目標</b><br>N 自動飛往航點<br><b style="color:#7fe3ff">L 自動返航並降落停機坪</b><br>C／F1–F4 切換視角・滾輪縮放<br>按住 Q 看向目標・按住 X 回頭看<br>1–6 隊友指令・P 暫停<br>手把：左搖桿上下＝升降、左右＝轉向；RT 加速、LT 減速<br>專業模式：R / F 調整前進速度' : S.settings.simple !== false ? '<b>簡易操作</b><br>W / S 爬升・俯衝<br>A / D 左右轉彎（自動壓坡度）<br>Shift 加速・F 減速<br><b style="color:#ff9d9d">空白鍵 開火・R 切換機槍／飛彈</b><br><b style="color:#7fe3ff">按住 E 自動追擊・瞄準敵機</b><br>N 自動飛往航點<br><b style="color:#7fe3ff">L 自動返航降落（任何距離）</b><br>C／F1–F4 切換視角・滾輪縮放<br>按住 Q 看向目標・按住 X 回頭看<br>拖曳滑鼠環顧（放開自動回正）<br>1–6 隊友指令・P 暫停<br>手把：右搖桿環顧、按住 R3 看目標<br>左搖桿飛行、RT 加速、LT 減速、RB 開火、LB 切換武器<br>按住 A 自動追擊、X 自動航點、十字鍵↓ 自動返航降落'
      : '<b>專業操作</b><br>W/S 俯仰・A/D 滾轉・Q/E 方向舵<br>R/F 油門・T 後燃器・G 起落架<br>B 煞車・Z 減速板・空白鍵 開火・Y 切換武器<br>C／F1–F4 視角・滾輪縮放・Tab 看目標・X 回頭看<br>按住 V 自動追擊・N 自動航點・L 自動返航降落<br>1–6 隊友指令・M 雷達距離・H 說明・P 暫停';
  }
  add(o) { this.scene.add(o); this.objs3d.push(o); return o; }
  padPos(b, i) { const u = -200 - i * 45, v = 270; return { x: b.x + b.fx * u + b.rx * v, z: b.z + b.fz * u + b.rz * v, y: b.elev + .15, hdg: b.hdg }; } // 直升機停機坪
  dispose() { this.mpDispose && this.mpDispose(); if (this.combat) this.combat.dispose(); for (const o of this.objs3d) this.scene.remove(o); this.smoke.dispose(this.scene); this.fire.dispose(this.scene); this.grey.dispose(this.scene); for (const r of this.trails) this.scene.remove(r.mesh); this.app.sound.engine(0, 0, false, false, false); }
  pt(lon, lat, alt) { const p = ll2xz(lon, lat); return V(p.x, Math.max(alt, this.world.heightAt(p.x, p.z) + 900), p.z); }
  seaPoint() { const b = this.base; const east = b.lon > 121.1; for (let k = 0; k < 40; k++) { const lon = east ? 121.95 + Math.random() * .25 : 119.85 + Math.random() * .25, lat = Math.max(22.3, Math.min(25.1, b.lat + (Math.random() - .5) * .8)); const p = ll2xz(lon, lat); if (this.world.heightAt(p.x, p.z) < -30) return V(p.x, 0, p.z); } const p = ll2xz(east ? 122.1 : 119.9, b.lat); return V(p.x, 0, p.z); }
  route(n) { const b = this.base, R = this.heli ? 38000 : 75000; let cand = POI.map(p => ({ n: p[0], v: this.pt(p[1], p[2], this.heli ? 300 : p[3]) })).filter(c => (!(this.heli || this.lowRoute) || this.world.heightAt(c.v.x, c.v.z) < 1500) && Math.hypot(c.v.x - b.x, c.v.z - b.z) < R && Math.hypot(c.v.x - b.x, c.v.z - b.z) > (this.heli ? 5000 : 9000));
    if (cand.length < n) cand = POI.map(p => ({ n: p[0], v: this.pt(p[1], p[2], this.heli ? 300 : p[3]) })).sort((a, c) => Math.hypot(a.v.x - b.x, a.v.z - b.z) - Math.hypot(c.v.x - b.x, c.v.z - b.z)).slice(1, n + 3);
    cand.sort(() => Math.random() - .5); cand = cand.slice(0, n); const out = []; let cur = V(b.x, 0, b.z); while (cand.length) { cand.sort((a, c) => a.v.distanceTo(cur) - c.v.distanceTo(cur)); const c = cand.shift(); out.push(c); cur = c.v; } return out; }
  buildObjectives(m) {
    const O = this.obj = [{ k: 'takeoff', text: '起飛並爬升至 150 公尺' }]; const b = this.base;
    if (this.mpGuest) { O.push({ k: 'mirror', text: '跟隨房主完成任務' }, { k: 'land', text: this.heli ? '返回任一基地降落（停機坪、滑行道或跑道）' : '返場降落（任一基地跑道）' }); this.oi = 0; return; }
    const loc = (u, v, y) => V(b.x + b.fx * u + b.rx * v, b.elev + y, b.z + b.fz * u + b.rz * v);
    const wps = (list) => list.forEach((w, i) => O.push({ k: 'wp', p: w.v, r: 2500, text: `航點 ${i + 1}：${w.n}` }));
    const T = m.check ? m.checkType : m.type;
    const H = this.heli, A = this.armed, rk = this.app.save.rank, hc = A ? hostileChance(rk) : 0;
    if (T === 'pattern' && H) { O.push({ k: 'wp', p: loc(3500, 0, 250), r: 600, text: '離場：沿跑道方向 3.5 公里' }, { k: 'wp', p: loc(3500, 2500, 250), r: 600, text: '側風邊' }, { k: 'wp', p: loc(-2500, 2500, 250), r: 600, text: '順風邊' }, { k: 'wp', p: loc(-2500, 600, 120), r: 500, text: '進場：對準停機坪' }); }
    else if (T === 'pattern') { O.push({ k: 'wp', p: loc(7000, 0, 500), r: 1500, text: '離場邊：跑道延伸 7 公里' }, { k: 'wp', p: loc(7000, 4500, 500), r: 1500, text: '側風邊' }, { k: 'wp', p: loc(-5000, 4500, 500), r: 1500, text: '順風邊' }, { k: 'wp', p: loc(-10000, 3500, 520), r: 1500, text: '底邊：轉向跑道' }); }
    else if (T === 'sea') { const c = this.seaPoint(); c.y = 900; O.push({ k: 'wp', p: c.clone(), r: 6000, text: '飛往巡邏海域' });
      const ships = []; for (let i = 0; i < 3; i++) { let p; for (let k = 0; k < 30; k++) { p = c.clone().add(V((Math.random() - .5) * 12000, 0, (Math.random() - .5) * 12000)); if (this.world.heightAt(p.x, p.z) < -25) break; } ships.push(this.makeShip(p, SHIPS[(Math.random() * SHIPS.length) | 0])); }
      O.push({ k: 'ident', ships, text: '低空識別船隻' }); }
    else if (T === 'rescue') { const c = this.seaPoint(); c.y = 1200; const tp = c.clone().add(V((Math.random() - .5) * 8000, 0, (Math.random() - .5) * 8000)); tp.y = 0;
      O.push({ k: 'wp', p: c, r: 7000, text: '飛往失聯飛機最後位置' }, { k: 'search', p: tp, found: false, orbit: 0, text: '搜尋信號煙' }); this.rescue = tp; this.makeRaft(tp); }
    else if (T === 'uav') { const c = this.seaPoint(); c.y = H ? 500 : 3500; O.push({ k: 'wp', p: c, r: H ? 4000 : 8000, text: '飛往無人機出沒海域' }, { k: 'intercept', p: c, n: rk >= 5 ? 3 : rk >= 2 ? 2 : 1, hc, type: 'drone', spd: H ? 48 : 115, alt: H ? 450 : 3500, big: !H, text: '驅離無人機' }); }
    else if (T === 'scramble') { const c = this.seaPoint(); const d = c.clone().sub(V(b.x, 0, b.z)); if (d.length() > 45000) c.copy(V(b.x, 0, b.z).addScaledVector(d.normalize(), 45000)); c.y = 5000; O[0].text = '緊急起飛！爬升至 150 公尺'; O.push({ k: 'wp', p: c, r: 12000, text: '全速飛往攔截點' }, { k: 'intercept', p: c, n: rk >= 6 ? 2 : 1, hc: A ? Math.min(.6, hc + .08) : 0, text: '攔截不明機' }); }
    else if (T === 'recon') { this.lowRoute = true; const r = this.route(2); this.lowRoute = false; r.forEach((w, i) => O.push({ k: 'photo', p: w.v.clone().setY(Math.max(0, this.world.heightAt(w.v.x, w.v.z)) + (H ? 300 : 550)), r: H ? 700 : 1500, maxAgl: 900, text: `偵照目標 ${i + 1}：${w.n}（離地 900 公尺以下飛越）` })); }
    else if (T === 'sar') { const c = this.seaPoint(); c.y = 300; const d = c.clone().sub(V(b.x, 0, b.z)); if (d.length() > 32000) { c.copy(V(b.x, 0, b.z).addScaledVector(d.normalize(), 32000)); for (let k = 0; k < 20 && this.world.heightAt(c.x, c.z) > -15; k++) c.addScaledVector(d.clone().normalize(), 1500); } c.y = 300; const tp = c.clone().add(V((Math.random() - .5) * 3000, 0, (Math.random() - .5) * 3000)); tp.y = 0;
      O.push({ k: 'wp', p: c, r: 3500, text: '飛往救生筏最後位置' }, { k: 'hoist', p: tp, t: 0, text: '低空懸停在救生筏正上方完成吊掛' }); this.rescue = tp; this.makeRaft(tp); }
    else if (T === 'medevac') { const lz = this.findLZ(b); O.push({ k: 'wp', p: lz.clone().setY(lz.y + 300), r: 2500, text: '飛往臨時降落場' }, { k: 'lz', p: lz, t: 0, text: '在降落場標記內降落' }, { k: 'takeoff', text: '傷患已登機，起飛（離地 150 公尺）' }); this.makeLZ(lz); }
    else if (T === 'hinf') { const c = this.seaPoint(); c.y = 400; const d = c.clone().sub(V(b.x, 0, b.z)); if (d.length() > 30000) c.copy(V(b.x, 0, b.z).addScaledVector(d.normalize(), 30000)); c.y = 400; O.push({ k: 'wp', p: c, r: 5000, text: '前往海岸防區' }, { k: 'combat', n: Math.min(4, 1 + Math.floor(rk / 3)), type: 'heli', text: '擊落敵方直升機' }); }
    else if (T === 'dogfight') { const tl = threatLevel(rk); const c = this.seaPoint(); const d = c.clone().sub(V(b.x, 0, b.z)); const lim = H ? 22000 : 38000; if (d.length() > lim) c.copy(V(b.x, 0, b.z).addScaledVector(d.normalize(), lim)); c.y = H ? 400 : 4500;
      const waves = []; for (let i = 0; i < tl.waves; i++) waves.push({ n: Math.max(1, tl.n - (i === 0 ? 0 : 1) + (i === 2 ? 1 : 0)), skill: tl.skill + i * .05, msl: H ? 0 : tl.msl, pincer: i > 0 && rk >= 2 }); if (rk >= 4 && waves.length > 1 && Math.random() < .35) waves[waves.length - 1].ace = true;
      O.push({ k: 'wp', p: c, r: H ? 6000 : 14000, text: '前往交戰空域' }, { k: 'combat', n: waves[0].n, waves, wave: 0, type: H ? 'heli' : 'jet', skill: waves[0].skill, msl: waves[0].msl, text: '迎戰敵機' }); }
    else if (T === 'gauntlet' || T === 'ace') { const tl = threatLevel(rk); const c = this.seaPoint(); const d = c.clone().sub(V(b.x, 0, b.z)); const lim = H ? 20000 : 32000; if (d.length() > lim) c.copy(V(b.x, 0, b.z).addScaledVector(d.normalize(), lim)); c.y = H ? 400 : 5000; const waves = [];
      if (T === 'gauntlet') { const nW = 4 + (rk >= 3 ? 1 : 0) + (rk >= 6 ? 1 : 0); for (let i = 0; i < nW; i++) waves.push({ n: Math.min(H ? 4 : 5, 1 + Math.floor(i / 2) + tl.n - 1), skill: Math.min(.92, tl.skill + i * .05), msl: H ? 0 : Math.max(1, tl.msl), ace: i === nW - 1, pincer: i >= 2 }); }
      else waves.push({ n: rk >= 3 ? 2 : 1, skill: Math.min(.95, tl.skill + .25), msl: H ? 0 : 2, ace: true });
      O.push({ k: 'wp', p: c, r: H ? 6000 : 14000, text: T === 'ace' ? '前往王牌指定的決鬥空域' : '前往死守空域' }, { k: 'combat', n: waves[0].n, waves, wave: 0, type: H ? 'heli' : 'jet', skill: waves[0].skill, msl: waves[0].msl, ace: waves[0].ace, gauntlet: T === 'gauntlet', text: T === 'ace' ? '擊落敵方王牌' : '撐過所有波次' }); }
    else if (T === 'defend') { const tl = threatLevel(rk); const c = this.seaPoint(); const d = c.clone().sub(V(b.x, 0, b.z)).normalize(); const start = V(b.x, 0, b.z).addScaledVector(d, rk < 1 ? 60000 : 55000);
      const goal = V(b.x, 0, b.z); O[0].text = '緊急起飛！敵攻擊機來襲'; O.push({ k: 'strike', start, goal, n: Math.min(4, 1 + Math.floor(rk / 2)), esc: rk >= 3 ? 1 + (rk >= 7 ? 1 : 0) : 0, skill: tl.skill, msl: tl.msl, spd: rk < 1 ? 190 : rk < 4 ? 215 : 240, text: '攔截敵攻擊機' }); }
    else if (T === 'evade') { const r = this.route(1); O.push({ k: 'wp', p: r[0].v, r: 2500, text: `前往任務區域：${r[0].n}` }, { k: 'evade', t: 0, dur: 75 + rk * 8, n: 1 + (rk >= 4 ? 1 : 0), skill: threatLevel(rk).skill, text: '甩開敵直升機' }); }
    else if (T === 'drill') { const c = this.seaPoint(); c.y = 5500; O.push({ k: 'wp', p: c, r: 5000, text: '進入海上訓練空域' }, { k: 'drill', n: m.check ? 1 : Math.min(3, 1 + Math.floor((this.app.save.rank) / 3)), text: '空戰演習：判定擊落' }); }
    else if (T === 'escort') { const dests = Object.values(BASES).filter(x => x.id !== b.id).sort((a, c) => Math.hypot(c.x - b.x, c.z - b.z) - Math.hypot(a.x - b.x, a.z - b.z)); const d = dests[0];
      const start = loc(9000, 0, 1800); const tr = buildTransport(); this.add(tr); const k = new KinAircraft(tr, 140); k.pos.copy(start); k.vel.set(b.fx, 0, b.fz).multiplyScalar(140); this.transport = { k, dest: d, lost: 0, joined: false, done: false, total: Math.hypot(d.x - start.x, d.z - start.z) };
      O.push({ k: 'escort', text: `與運輸機會合，護送至${d.name}` }); }
    else if (T === 'intercept') { const c = this.seaPoint(); c.y = 6000; O.push({ k: 'wp', p: c, r: 9000, text: '飛往攔截空域' }, { k: 'intercept', p: c, n: rk >= 6 ? 2 : 1, hc, text: '攔截不明機' }); }
    else if (T === 'cap') { const c = this.seaPoint(); c.y = 6000; O.push({ k: 'wp', p: c, r: 9000, text: '進入空中戰鬥巡邏空域' }, { k: 'combat', n: Math.min(5, 2 + Math.floor(this.app.save.rank / 3)), text: '擊落敵機' }); }
    else if (T === 'formation') { const r = this.route(2); this.leaderRoute = r.map(x => x.v); O.push({ k: 'formhold', need: 75, t: 0, text: '保持在領隊右後方僚機位置' }); }
    else { const n = T === 'patrol' ? (H ? 2 : 3) : 2; wps(this.route(m.check ? 2 : n)); if (m.check && this.app.save.rank >= 3) { const c = this.seaPoint(); c.y = 5000; O.push({ k: 'wp', p: c, r: 5000, text: '考核：進入訓練空域' }, { k: 'drill', n: 1, text: '考核：模擬空戰' }); } }
    if (!m.check && ['patrol', 'sea', 'night', 'weather', 'escort', 'recon', 'sar', 'medevac'].includes(T) && Math.random() < .16 + rk * .05) { // 臨時敵情：每一階段都可能發生
      const at = Math.min(O.length, 2); const c = this.seaPoint(); if (H) { const d = c.clone().sub(V(b.x, 0, b.z)); if (d.length() > 28000) c.copy(V(b.x, 0, b.z).addScaledVector(d.normalize(), 28000)); }
      c.y = H ? 500 : rk < 2 ? 3500 : 6000; const drone = H || rk < 2;
      O.splice(at, 0, { k: 'wp', p: c, r: H ? 4000 : 9000, text: drone ? '臨時任務：前往無人機出沒空域' : '臨時任務：前往不明機空域', urgent: true }, { k: 'intercept', p: c, n: 1 + (rk >= 7 ? 1 : 0), hc, type: drone ? 'drone' : 'jet', spd: drone ? (H ? 48 : 115) : 0, alt: c.y, big: !H, text: drone ? '驅離無人機' : '攔截不明機' }); }
    if (!m.check && A && !MISSION_TYPES[T].combat && T !== 'intercept' && T !== 'uav' && T !== 'scramble' && Math.random() < (T === 'pattern' ? .1 : .2) + rk * .04) this.ambushAt = 70 + Math.random() * 160; // 伏擊：任何階段都可能被敵機偷襲
    O.push({ k: 'land', text: H ? '返回任一基地降落（停機坪、滑行道或跑道）' : '返場降落（任一基地跑道）' }); this.oi = 0; this.planEvent(T, m);
  }
  makeShip(p, name) { const g = new THREE.Group(); const big = !name.startsWith('漁船'); const L = big ? 140 + Math.random() * 80 : 28, Wd = big ? 22 : 7;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(Wd, big ? 12 : 4, L), new THREE.MeshStandardMaterial({ color: big ? 0x7a2a22 : 0x2f6fa8, roughness: .7 })); hull.position.y = big ? 3 : 1; g.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(Wd * .9, big ? 2 : 1.5, L * .95), new THREE.MeshStandardMaterial({ color: big ? 0x3d4a4f : 0xe8e8e8 })); deck.position.y = big ? 9.5 : 3.6; g.add(deck);
    const br = new THREE.Mesh(new THREE.BoxGeometry(Wd * .8, big ? 14 : 4, big ? 16 : 6), new THREE.MeshStandardMaterial({ color: 0xf0f0ec })); br.position.set(0, big ? 17 : 5.5, L * .35); g.add(br);
    if (big) for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(Wd * .85, 8, 13), new THREE.MeshStandardMaterial({ color: [0x2b6cb0, 0xc0392b, 0x27ae60, 0xd68910][i % 4] })); c.position.set(0, 14, -L * .35 + i * 15); g.add(c); }
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(Wd * 2.5, L * 3), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35, depthWrite: false })); wake.rotation.x = -Math.PI / 2; wake.position.set(0, .4, L * 1.9); g.add(wake);
    g.position.set(p.x, 0, p.z); g.rotation.y = Math.random() * 6.28; this.add(g); return { g, name, id: false, spd: big ? 7 : 4 }; }
  makeRaft(p) { const g = new THREE.Group(); const raft = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, .8, 16), new THREE.MeshStandardMaterial({ color: 0xff6a00 })); g.add(raft);
    const dye = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: 0x3cff9a, transparent: true, opacity: .45, depthWrite: false })); dye.rotation.x = -Math.PI / 2; dye.position.y = .2; g.add(dye); g.position.set(p.x, .3, p.z); this.add(g); }
  // ---------------- 隨機突發事件 ----------------
  planEvent(T, m) { const rk = this.app.save.rank, H = this.heli, A = this.armed; this.evt = null;
    if (m.check || (T === 'pattern' && rk === 0) || Math.random() > .45 + rk * .03) return;
    const pool = ['failure', 'retask']; if (m.weather !== 'storm') pool.push('weather'); if (this.wing.length) pool.push('lostWing', 'lostWing');
    if (A) pool.push('encounter'); if (A && !H) pool.push('allyHelp', 'allyHelp'); if (m.time === 'night' || m.time === 'dusk') pool.push('nightEnc', 'nightEnc');
    this.evt = { type: pool[(Math.random() * pool.length) | 0], at: 55 + Math.random() * 170 }; }
  updateEvents() { const E = this.evt, fm = this.fm; if (!E || E.done || this.over || fm.onGround || !this.airOnce || this.autoLand || this.flyT < E.at) return; const o = this.obj[this.oi];
    if (!o || !['wp', 'ident', 'search', 'escort', 'photo', 'formhold'].includes(o.k)) return; E.done = true; this['evt_' + E.type](); this.events.push(E.type); }
  insertObj(...objs) { this.obj.splice(this.oi, 0, ...objs); }
  aheadPoint(d, side = 0) { const fm = this.fm, f = fm.forward.clone().setY(0).normalize(), r = V(-f.z, 0, f.x); return fm.pos.clone().addScaledVector(f, d).addScaledVector(r, side); }
  evt_weather() { const W = this.world; W.setEnvironment(this.m.time, 'storm'); this.m.weather = 'storm'; this.turb = 1;
    this.say('指揮中心', '指揮中心呼叫，全體注意：前方雷雨胞快速發展，能見度下降，注意亂流與雷擊！', '#cfd8e3'); this.bannerMsg('天候突變', '雷雨胞發展・能見度下降', 2400); if (this.wing[0]) setTimeout(() => this.say(this.wing[0].d.call, '隊長，天氣變得很糟，跟緊我，別進到雲裡太久。', this.wing[0].d.color), 3500); }
  evt_failure() { const fm = this.fm, H = this.heli; const types = H ? ['engine', 'fuel', 'hyd'] : ['engine', 'fuel', 'hyd']; const t = types[(Math.random() * types.length) | 0];
    const info = { engine: ['引擎推力下降', '一號引擎異常，最大推力只剩六成'], fuel: ['油箱洩漏', '燃油持續洩漏中'], hyd: ['液壓系統異常', '操縱面反應變慢'] }[t];
    if (t === 'engine') fm.thrK = .6; if (t === 'hyd') fm.ctrlK = .55; if (t === 'fuel') this.leak = fm.s ? .9 : (this.jet.fm.burnMil || 1) * 1.6;
    this.caution = info[0]; this.emergency = t; this.obj.splice(this.oi, this.obj.length - this.oi, { k: 'land', emergency: true, text: `緊急返航：${info[0]}，安全降落最近基地` });
    this.say('座艙警告', `主警告！${info[1]}！`, '#ff5a4f'); this.say('指揮中心', '收到你的緊急狀況，取消原任務，立即返航！最近的基地已清空跑道。', '#cfd8e3'); if (this.wing[0]) this.say(this.wing[0].d.call, '隊長我在你旁邊，陪你回去，慢慢來。', this.wing[0].d.color);
    this.bannerMsg('飛行設備異常！', `${info[0]}・按 L 可自動返航`, 3000); for (let i = 0; i < 3; i++) this.app.sound.tone(980, .18, 'square', .09, i * .3); this.app.input.rumble(.6, .6, 500); }
  evt_retask() { const r = this.route(1)[0]; if (!r) return; const A = this.armed, H = this.heli; const c = r.v.clone(); const rest = this.obj.slice(this.oi).filter(o => o.k === 'land');
    const add = [{ k: 'wp', p: c, r: H ? 3000 : 6000, urgent: true, text: `任務變更：前往${r.n}` }]; if (A) add.push({ k: 'intercept', p: c.clone().setY(H ? 500 : 4000), n: 1, hc: hostileChance(this.app.save.rank) + .1, type: H ? 'drone' : 'jet', spd: H ? 48 : 0, alt: H ? 450 : 4000, text: '查證不明目標' }); else add.push({ k: 'photo', p: c.clone().setY(Math.max(0, this.world.heightAt(c.x, c.z)) + 300), r: 900, maxAgl: 900, text: `偵照${r.n}` });
    this.obj.splice(this.oi, this.obj.length - this.oi, ...add, ...rest); this.say('指揮中心', `指揮中心呼叫，全體注意，任務內容更新：立即改飛${r.n}，查證可疑目標！`, '#cfd8e3'); this.bannerMsg('任務臨時變更', `改飛 ${r.n}`, 2400); if (this.wing[0]) this.say(this.wing[0].d.call, '收到，跟你一起轉向。', this.wing[0].d.color); }
  evt_lostWing() { const ws = this.wing.filter(w => w.state === 'air' && !w.landed && !w.rtb && !w.lead); if (!ws.length) return this.evt_retask(); const w = ws[(Math.random() * ws.length) | 0];
    const p = this.aheadPoint(9000 + Math.random() * 6000, (Math.random() - .5) * 16000); p.y = Math.max(Math.max(0, this.world.heightAt(p.x, p.z)) + (this.heli ? 200 : 900), this.heli ? 300 : 1500); w.lost = { p };
    this.say(w.d.call, `${w.d.call}……無線電……雜訊……航向……聽不……`, w.d.color); this.say('指揮中心', `${w.d.call}的雷達訊號忽隱忽現，可能是無線電故障迷航。去把他找回來！`, '#cfd8e3');
    this.insertObj({ k: 'findwing', w, text: `尋找失聯隊友 ${w.d.call}` }); this.bannerMsg('隊友失去聯絡！', `前往 ${w.d.call} 最後位置`, 2600); }
  evt_encounter() { const H = this.heli, rk = this.app.save.rank; const c = this.aheadPoint(H ? 9000 : 24000, (Math.random() < .5 ? -1 : 1) * (H ? 5000 : 12000)); c.y = H ? 400 : 5000; const goal = this.aheadPoint(H ? 2000 : 6000, 0);
    const list = this.combat.spawn('hostile', H ? 1 : 2, c, { alt: c.y, type: H ? 'heli' : 'jet', skill: .35 + rk * .06, msl: H ? 0 : rk < 1 ? 0 : 1, mission: 'recon', goal, toward: goal });
    this.insertObj({ k: 'combat', list, all: list.slice(), n: list.length, type: H ? 'heli' : 'jet', text: '空中相遇：攔截敵偵察編隊' }); this.say('天眼', `空中相遇！${list.length} 架敵偵察機正切入我方空域，在它們完成偵照前攔下來！`, '#ff9d9d'); this.bannerMsg('空中相遇！', '敵偵察編隊出現・允許開火', 2400); this.app.sound.tone(1100, .15, 'square', .08); this.app.sound.tone(1100, .15, 'square', .08, .22); }
  evt_allyHelp() { const rk = this.app.save.rank; const p = this.aheadPoint(20000, (Math.random() - .5) * 20000); p.y = 4500; const B = this.combat.brain;
    const allies = B.spawnAllies(2, p, { toward: this.fm.pos, msl: 1 }); const name = allies[0].d.call.replace(/一號$/, ''); const rp = p.clone().addScaledVector(p.clone().sub(this.fm.pos).setY(0).normalize(), 6000); rp.y = 5000;
    const reds = this.combat.spawn('hostile', 2 + (rk >= 5 ? 1 : 0), rp, { alt: 5000, skill: .4 + rk * .06, msl: rk < 1 ? 0 : rk < 3 ? 1 : 2, mission: 'hunt', goal: p });
    this.insertObj({ k: 'support', allies, list: reds, name, text: `支援友軍${name}` }); this.say(allies[0].d.call, `Mayday！這裡是${allies[0].d.call}，被敵機咬住了，請求支援！位置在你前方 ${Math.round(p.distanceTo(this.fm.pos) / 1000)} 公里！`, '#7fd8ff');
    this.bannerMsg('友軍需要協助！', `${name}編隊遭攻擊`, 2600); this.app.sound.tone(1000, .2, 'square', .08); this.app.sound.tone(800, .2, 'square', .08, .25); }
  evt_nightEnc() { const H = this.heli, c = this.aheadPoint(H ? 8000 : 22000, (Math.random() - .5) * 10000); c.y = H ? 450 : 4500;
    this.insertObj({ k: 'intercept', p: c, n: 1, hc: this.armed ? hostileChance(this.app.save.rank) + .15 : 0, type: H ? 'drone' : 'jet', spd: H ? 48 : 0, alt: c.y, text: '夜間遭遇：無燈號不明機' });
    this.say('天眼', '雷達發現一架關閉航行燈的不明機在低能見度中移動，前往查證！', '#ff9d9d'); this.bannerMsg('夜間遭遇', '無燈號不明機・小心接近', 2400); }
  curList(g) { for (const o of this.obj) { const L = o.all || o.list; if (L && g.members.some(e => L.includes(e))) return o; } return null; }
  onEnemyReinforce(g) { const o = this.curList(g); if (!o || this.over) return; const hh = g.members[0].type === 'heli'; const rk = this.app.save.rank; const n = 1 + (rk >= 5 ? 1 : 0);
    const nl = this.combat.spawn('hostile', n, g.home.clone().setY(hh ? 400 : 5000), { alt: hh ? 400 : 5000, type: hh ? 'heli' : 'jet', skill: .4 + rk * .06, msl: hh ? 0 : rk < 3 ? 1 : 2, mission: 'hunt', goal: this.fm.pos, quiet: true, noReinforce: true });
    if (rk >= 3 && Math.random() < .6 && !this.alliesSent && !this.heli) { this.alliesSent = true; const nb = Object.values(BASES).reduce((a, c) => Math.hypot(a.x - this.fm.pos.x, a.z - this.fm.pos.z) < Math.hypot(c.x - this.fm.pos.x, c.z - this.fm.pos.z) ? a : c); const al = this.combat.brain.spawnAllies(2, V(nb.x, 3000, nb.z), { msl: 2 }); setTimeout(() => this.say(al[0].d.call, `${al[0].d.call}起飛支援，${Math.round(Math.hypot(nb.x - this.fm.pos.x, nb.z - this.fm.pos.z) / 1000)} 公里外，馬上到！`, '#7fd8ff'), 2500); }
    o.list.push(...nl); if (o.all) o.all.push(...nl); if (o.n) o.n += n; this.say('天眼', `注意！敵方增援 ${n} 架正從外海進入，${Math.round(g.home.distanceTo(this.fm.pos) / 1000)} 公里！`, '#ff9d9d'); this.bannerMsg('敵方增援！', `${n} 架敵機加入戰場`, 2000); this.app.sound.tone(880, .15, 'square', .07); }
  onEnemyWithdraw(g) { this.withdrawn = (this.withdrawn || 0) + 1; this.say('天眼', `${g.name}編隊撤退了！不要追太遠。`, '#9fd3ff'); this.bannerMsg('敵機撤退', `${g.name}編隊脫離戰場`, 1600); }
  onEnemyRecon(g) { this.penal('recon' + g.id, 6, '敵偵察機完成偵照'); this.say('天眼', '敵偵察機已完成偵照並脫離，情報外洩！下次要更早攔截。', '#ffb38a'); }
  onStrikeReached(e) { if (this.over) return; this.say('天眼', '敵攻擊機突破防線，目標遭到轟炸！', '#ff5a4f'); this.bannerMsg('防線失守！', '敵攻擊機抵達目標', 3000); this.app.sound.boom(); setTimeout(() => this.finish(false, '敵攻擊機突破防線，目標遭到攻擊'), 2500); }
  findLZ(b) { const W = this.world; let best = null;
    for (let k = 0; k < 220; k++) { const a = Math.random() * 6.283, r = 8000 + Math.random() * 22000; const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; const h = W.heightAt(x, z); if (h < 30 || h > 1600) continue;
      const g = W.groundAt(x, z); if (g.surface !== 'ground') continue; if (CITIES.some(c => { const p = ll2xz(c.lon, c.lat); return Math.hypot(p.x - x, p.z - z) < c.r * 1.1; })) continue;
      let sl = 0; for (const [dx, dz] of [[25, 0], [-25, 0], [0, 25], [0, -25]]) sl = Math.max(sl, Math.abs(W.heightAt(x + dx, z + dz) - h)); if (sl > 4) continue; const sc = sl + (h > 600 ? 0 : 2) + Math.random(); if (!best || sc < best.sc) best = { x, z, h, sc }; }
    if (!best) { const p = this.padPos(b, 6); return V(p.x, b.elev, p.z); } return V(best.x, best.h, best.z); }
  makeLZ(p) { const g = new THREE.Group(); const pad = new THREE.Mesh(new THREE.RingGeometry(14, 18, 40), new THREE.MeshBasicMaterial({ color: 0xffe14a, side: THREE.DoubleSide, transparent: true, opacity: .9, depthWrite: false })); pad.rotation.x = -Math.PI / 2;
    const hmk = new THREE.Group(); for (const [w, h, x, z] of [[2.5, 14, -4.5, 0], [2.5, 14, 4.5, 0], [9, 2.5, 0, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pad.material); m.rotation.x = -Math.PI / 2; m.position.set(x, 0, z); hmk.add(m); }
    g.add(pad, hmk); g.position.set(p.x, p.y + .6, p.z); this.add(g); this.lzMark = g; this.lzSmoke = p.clone(); }
  say(who, text, color = '#fff', noRelay) { this.radioLog.push({ who, text, color, t: this.t }); if (this.radioLog.length > 6) this.radioLog.shift(); this.app.sound.radio();
    if (this.mpHost && !noRelay && (['天眼', '指揮中心', '管制', '演習管制', '救援協調', '友軍戰機'].includes(who) || String(who).startsWith('截獲') || /號$/.test(who))) this.mp.broadcast({ t: 'say', who, text, color });
    if (this.app.save.settings.voice === false) return; const wi = NPCS.findIndex(n => n.call === who); const key = String(who).startsWith('截獲') ? 'enemy' : ['座艙警告', '雷達'].includes(who) ? 'warn' : wi >= 0 ? 'wing' + wi : ['指揮中心', '天眼', '管制'].includes(who) ? 'hq' : /號$/.test(who) || who === '友軍戰機' ? 'ally' : 'tower';
    this.app.sound.speak((key === 'enemy' ? '截獲敵方通訊，' : '') + text, key, key === 'warn'); }
  // 隊友依情境主動發話
  chatter(dt) { const fm = this.fm, w0 = this.wing.find(w => w.state === 'air' && !w.landed && !w.lost); const F = this.chat = this.chat || {}; if (this.over || !w0) return; const say = (k, t) => { if (!F[k]) { F[k] = 1; this.say(w0.d.call, t, w0.d.color); } };
    if (this.airOnce && this.flyT > 25) { if (this.m.weather === 'storm') say('wx', '隊長，今天的天氣不太好，雷雨區裡跟緊我。'); else if (this.m.weather === 'cloudy') say('wx', '隊長，雲層有點厚，穿雲時注意儀表。'); else if (this.m.time === 'night') say('wx', '夜航能見度差，我會開著航行燈跟在你旁邊。'); }
    const fp = fm.fuel / (this.jet.fm.fuel || 1); if (fp < .25) say('fuel', '隊長，油量剩不多了，建議盡快返航。'); if (fp < .1) say('fuel2', '燃油快見底了！現在就回去！');
    if (this.combat.hp < 50) say('hp', '隊長你冒煙了！先脫離戰場，我掩護你！');
    if (this.combat.kills > (F.k || 0)) { F.k = this.combat.kills; if (Math.random() < .55 && this.t - (F.kt || -9) > 8) { F.kt = this.t; this.say(w0.d.call, ['漂亮！擊落一架！', '好樣的隊長！', '命中！牠掉下去了！'][(Math.random() * 3) | 0], w0.d.color); } }
    if (this.combat.threats.length && !F.spot) { F.spot = 1; this.say(w0.d.call, '看到敵機了，我跟著你，注意彼此的六點鐘！', w0.d.color); }
    if (this.autoLand && !F.rtb) { F.rtb = 1; this.say(w0.d.call, '收到，編隊準備返航。', w0.d.color); } }
  bannerMsg(t, sub = '', ms = 2500) { this.app.banner(t, sub, ms); }
  // ---------------- 主迴圈 ----------------
  update(dt) {
    const app = this.app, fm = this.fm, W = this.world; let inp = app.input.poll(dt); this.t += dt; this.dtLast = dt; this.inp = inp; const simple = app.save.settings.simple !== false; this.simple = simple;
    for (const p of inp.press) {
      if (p === 'gear' && !fm.onGround) { fm.gear = !fm.gear; this.bannerMsg(fm.gear ? '起落架 放下' : '起落架 收起', '', 900); app.sound.click(); }
      if (p === 'camera' || p.startsWith('view')) { this.mode = p === 'camera' ? { cockpit: 'chase', chase: 'far', far: 'cine', cine: 'cockpit' }[this.mode] : ['cockpit', 'chase', 'far', 'cine'][+p[4]]; app.save.settings.view = this.mode; this.cine = null; this.bannerMsg(VIEWN[this.mode], '', 800); }
      if (p === 'pause') { app.pauseFlight(); return; }
      if (p.startsWith('cmd') && p.length === 4) this.command(+p[3]);
      if (p === 'cmdNext') this.cmd = (this.cmd + 1) % 6; if (p === 'cmdPrev') this.cmd = (this.cmd + 5) % 6; if (p === 'cmdSend') this.command(this.cmd);
      if (p === 'ab') app.input.throttle = app.input.throttle > .95 ? .85 : 1;
      if (p === 'radar') app.radarRange = { 20000: 40000, 40000: 80000, 80000: 20000 }[app.radarRange || 40000];
      if (p === 'autoNav' && this.obj[this.oi] && this.obj[this.oi].k === 'land' && !fm.onGround && !this.autoNav) { this.toggleAutoLand(true); if (this.autoLand) continue; }
      if (p === 'autoNav') { this.autoLand = null; this.autoNav = !this.autoNav && !!this.bp && !fm.onGround; this.bannerMsg(this.autoNav ? '自動駕駛：飛往航點' : (fm.onGround ? '起飛後才能使用自動駕駛' : '自動駕駛 關閉'), this.autoNav ? '推動搖桿即可接手' : '', 1400); }
      if (p === 'autoLand') this.toggleAutoLand();
      if (p === 'help') this.helpT = this.helpT > 0 ? 0 : 30;
    }
    this.helpT -= dt; if (inp.wheel) { if (this.mode === 'cockpit') this.fovZ = Math.max(.45, Math.min(1.25, this.fovZ * (1 + inp.wheel * .08))); else this.zoom = Math.max(.45, Math.min(2.8, this.zoom * (1 + inp.wheel * .1))); }
    if (!this.over) {
      inp = this.automate(inp, dt, simple); this.inp = inp; this.autoActive = this.chasing || this.autoNav || !!this.autoLand || this.autoTO;
      fm.simple = simple || this.autoActive || this.gcas; fm.throttle = (simple && !app.input.absMode) || this.autoActive ? this.autoThrottle(inp) : inp.throttle;
      if (fm.throttle > .05 || fm.speed > 3) this.started = true; if (this.started) this.flyT += dt;
      if (this.taxi) this.taxiStep(dt); else if (this.autoLand && !fm.onGround && !fm.crashed) (this.heli ? this.apFlyHeli(dt) : this.apFly(dt)); else { const n = Math.ceil(dt / (1 / 120)); for (let i = 0; i < n; i++) { fm.step(dt / n, inp, W, this.turb * (fm.onGround ? 0 : 1)); if (fm.crashed) break; } }
      for (const e of fm.events) this.onEvent(e); fm.events.length = 0;
      if (!this.heli && !this.taxi && fm.onGround && this.airOnce && this.touch && this.touch.surface === 'runway' && this.touch.base && fm.speed < 12 && !this.over && !fm.crashed) this.startTaxi(this.touch.base, 'park');
      if (this.heli && !this.taxi && fm.onGround && this.airOnce && this.touch && this.touch.base && !this.over && !fm.crashed) { this.autoLand = null; this.taxi = { b: this.touch.base, mode: 'park', path: [], i: 0, parked: false }; this.taxiDone(); } // 直升機：在基地落地即完成停妥
      this.monitor(dt); this.updateObjectives(dt);
    } else if (this.crashT !== undefined) { this.crashT += dt; if (this.crashT < 3) { this.fire.emit(this.wreck, V((Math.random() - .5) * 20, 15 + Math.random() * 20, (Math.random() - .5) * 20), 25, 1.2, 3); this.grey.emit(this.wreck, V(0, 18, 0), 30, 5, 4); } }
    this.updateModel(dt); if (this.heli) this.updateWingHeli(dt); else this.updateWing(dt); this.updateActors(dt); this.mpTick(dt); this.updateEvents(); if (this.leak && !this.over && !fm.onGround) fm.fuel = Math.max(0, fm.fuel - this.leak * dt);
    this.chatT = (this.chatT || 0) - dt; if (this.chatT <= 0) { this.chatT = 1; this.chatter(); const ic = !fm.onGround && W.inCloud(fm.pos); if (ic !== !!this.inCloudNow) { this.inCloudNow = ic; app.sound.cloud(ic); if (ic && !this.cloudSaid && this.flyT > 30) { this.cloudSaid = true; const w = this.wing.find(x => x.state === 'air' && !x.landed); if (w) this.say(w.d.call, '穿雲中，看不到你了，保持航向與高度！', w.d.color); } } }
    if (this.inCloudNow) this.shk = Math.max(this.shk || 0, .25 + this.turb * .3);
    const lk = this.combat.enemies.some(e => !e.dead && !e.out && e.order && e.order.tgt && e.order.tgt.isPlayer && e.k.pos.distanceTo(fm.pos) < 7000 && e.k.vel.clone().normalize().dot(fm.pos.clone().sub(e.k.pos).normalize()) > .93);
    if (lk && !this.locked && this.t - (this.lockSaidT || -99) > 20) { this.lockSaidT = this.t; this.say('座艙警告', '雷達鎖定警告！', '#ff5a4f'); } this.locked = lk; if (lk && this.t % .7 < dt) app.sound.tone(720, .09, 'square', .05);
    this.shk = (this.shk || 0) * Math.exp(-dt * 2.5);
    for (const o of this.objs3d) if (o.userData && o.userData.rotors) spinRotors(o, dt);
    this.smoke.update(dt); this.fire.update(dt); this.grey.update(dt);
    this.updateCamera(dt); W.update(dt, this.cam, this.fm.pos);
    app.sound.engine(fm.throttle, fm.speed, fm.throttle > .9 && fm.fuel > 0, this.mode === 'cockpit', !fm.crashed, this.m.weather === 'storm');
    if (fm.throttle > .9 && !fm.crashed && Math.random() < dt * 4) app.input.rumble(.25, .4, 120); if (this.turb && !fm.onGround && Math.random() < dt * this.turb * 3) app.input.rumble(.3, .2, 160);
    this.drawHUD(); this.ui(dt);
    if (this.endT >= 0) { this.endT -= dt; if (this.endT < 0) app.debrief(this.report); }
  }
  // ---------------- 自動化（簡易操作／自動瞄準／自動駕駛）----------------
  automate(inp, dt, simple) {
    const fm = this.fm, W = this.world; const out = Object.assign({}, inp); const gh = Math.max(0, W.groundAt(fm.pos.x, fm.pos.z).h), agl = fm.pos.y - gh;
    const ap = this.autoNav || this.autoLand; if (!ap) this.apBase = null; else if (!this.apBase) this.apBase = { p: inp.pitch, r: inp.roll };
    const dev = (x, b) => Math.abs(x) > .5 && (Math.sign(x) !== Math.sign(b) || Math.abs(x) - Math.abs(b) > .5); // 只在「更用力」推動搖桿時才解除；放開按鍵不會誤觸
    const manual = !!this.apBase && (dev(inp.pitch, this.apBase.p) || dev(inp.roll, this.apBase.r));
    if (this.apBase) { const fol = (x, b) => Math.sign(b) * Math.min(Math.abs(b), Math.max(0, Math.abs(x) * Math.sign(x) * Math.sign(b))); this.apBase.p = fol(inp.pitch, this.apBase.p); this.apBase.r = fol(inp.roll, this.apBase.r); }
    if ((this.autoNav || this.autoLand) && manual && !fm.onGround) { this.apBase = null; this.autoNav = false; this.autoLand = null; this.bannerMsg('自動駕駛解除', '已交回手動操控', 1000); }
    if (this.taxi) { out.pitch = 0; out.roll = 0; out.yaw = 0; if (this.taxi.parked && this.parkedMid && !this.over && (inp.pitch > .3 || inp.boost || inp.throttle > (this.parkThr ?? 0) + .1 || (this.heli && Math.abs(inp.pitch) > .3))) { if (this.heli) { this.taxi = null; this.parkedMid = false; this.airOnce = false; this.autoTO = true; this.say('塔台', '直升機起飛許可，注意周邊。', '#9fd3ff'); } else this.startTaxi(this.taxi.b, 'runway'); } return out; }
    if (this.heli) return this.automateHeli(inp, out, dt, simple, agl);
    if (simple && fm.onGround && !this.airOnce && !this.autoTO && !this.over && (inp.pitch > .3 || inp.boost || inp.throttle > .1)) { this.autoTO = true; this.say('塔台', '自動起飛：油門全開，到達起飛速度會自動拉起。', '#9fd3ff'); }
    if (this.autoTO) { out.boost = true; out.roll = 0; out.yaw = 0; const a = fm.attitude(); out.pitch = fm.speed > this.jet.fm.stall * 1.22 ? (a.pitch < .2 ? .55 : 0) : 0; if (!fm.onGround && agl > 150) this.autoTO = false; }
    if (!fm.onGround) this.airOnce = true;
    if (simple && !fm.onGround) { if (fm.gear && agl > 120 && fm.vel.y > 2 && !this.autoLand) { fm.gear = false; this.bannerMsg('起落架 自動收起', '', 900); }
      const nb = Math.min(...Object.values(BASES).map(b => Math.hypot(b.x - fm.pos.x, b.z - fm.pos.z)));
      if (!fm.gear && ((this.autoLand && this.autoLand.phase === 'final') || (fm.speed < 112 && agl < 400 && nb < 9000))) { fm.gear = true; this.bannerMsg('起落架 自動放下', '', 900); } }
    if ((this.autoNav || inp.chase) && !this.autoLand && fm.gear && !fm.onGround && agl > 150) { fm.gear = false; this.bannerMsg('起落架 自動收起', '', 900); }
    this.chasing = false;
    this.shadowing = false;
    if (inp.chase && !fm.onGround && this.target && this.target.kind === 'unknown' && !this.target.hostileNow) { // 伴飛不明機：飛到對方側後方並同步速度
      const T = this.target.k, tf = T.vel.clone().setY(0).normalize(), r = V(-tf.z, 0, tf.x); const side = (fm.pos.clone().sub(T.pos).dot(r) >= 0) ? 1 : -1; const slot = T.pos.clone().addScaledVector(r, 450 * side).addScaledVector(tf, -200);
      const along = slot.clone().sub(fm.pos).dot(tf), myf = fm.forward.clone().setY(0).normalize(), d = fm.pos.distanceTo(T.pos);
      if (d > 2600 || myf.dot(tf) < .5) { const headOn = myf.dot(tf) < -.3; let goal; // 先繞到不明機後方：迎頭時先拉開側向間隔再迴轉
        if (headOn && d > 5000) { goal = T.pos.clone().addScaledVector(r, 5200 * side).addScaledVector(tf, 1500); this.chaseSpd = 260; }
        else { goal = T.pos.clone().addScaledVector(tf, -2500).addScaledVector(r, 450 * side); this.chaseSpd = myf.dot(tf) < .5 ? 215 : 330; }
        Object.assign(out, this.steerTo(goal, T.pos.y)); }
      else { this.chaseSpd = T.vel.length() + Math.max(-50, Math.min(80, along * .07)); Object.assign(out, this.steerTo(slot.clone().addScaledVector(tf, Math.max(800, Math.min(3000, along + 1500))), T.pos.y)); }
      this.chasing = true; this.shadowing = true; }
    else if (inp.chase && !fm.onGround && this.target) { const T = this.target.k; const lead = T.pos.clone().addScaledVector(T.vel, Math.min(1.5, T.pos.distanceTo(fm.pos) / 700)); Object.assign(out, this.steerTo(lead)); this.chasing = true; }
    else if (inp.chase && !this.target && this.t - (this.noTgtT ?? -9) > 3) { this.noTgtT = this.t; this.bannerMsg('目前沒有敵機', '空戰演習進入訓練空域後才會出現假想敵', 1500); }
    else if (this.autoLand && !fm.onGround) Object.assign(out, this.landStep());
    else if (this.autoLand && fm.onGround) { const L = this.autoLand, b = L.b; const dir = V(b.fx * L.sg, 0, b.fz * L.sg), right = V(-dir.z, 0, dir.x); const rel = fm.pos.clone().sub(V(b.x, 0, b.z));
      const lat = rel.x * right.x + rel.z * right.z, f = fm.forward, fh = V(f.x, 0, f.z).normalize(), course = Math.atan2(fh.x * dir.z - fh.z * dir.x, fh.dot(dir));
      out.pitch = 0; out.roll = 0; out.yaw = Math.max(-1, Math.min(1, course * 4 - lat * .04)); out.brake = fm.speed < 70 || !L.flare; }
    else if (this.autoNav && this.bp && !fm.onGround) { const lo = this.obj[this.oi]; if (lo && lo.k === 'land' && !this.autoLand) { if ((this.alT = (this.alT || 0) - dt) < 0) { this.alT = 2; this.toggleAutoLand(true); } }
      if (this.autoLand) Object.assign(out, this.landStep()); else Object.assign(out, this.steerTo(this.bp, Math.max(this.bp.y, lo && lo.k === 'land' ? 1500 : 700), true)); }
    else if (this.autoNav && !this.bp) this.autoNav = false;
    if (simple && fm.onGround && this.airOnce) out.brake = true;
    if (simple && !fm.onGround && !this.chasing && !this.autoNav && !this.autoLand && !this.autoTO && Math.abs(inp.pitch) < .05) { const g0 = Math.asin(Math.max(-1, Math.min(1, fm.vel.y / Math.max(1, fm.speed)))); out.pitch = Math.max(-.25, Math.min(.25, -g0 * 1.6)); } // 放開搖桿自動改平
    // 自動防撞系統（Auto-GCAS）：簡易操作與一般難度
    this.gcas = false; const landing = !!this.autoLand || (fm.gear && fm.speed < 115 && Math.min(...Object.values(BASES).map(b => Math.hypot(b.x - fm.pos.x, b.z - fm.pos.z))) < 7000);
    if ((simple || this.app.save.settings.easy) && !fm.onGround && !landing) { for (const ts of [1, 2, 3, 4.5, 6, 8]) { const px = fm.pos.x + fm.vel.x * ts, pz = fm.pos.z + fm.vel.z * ts, py = fm.pos.y + fm.vel.y * ts; if (py < Math.max(0, W.heightAt(px, pz)) + 90) { this.gcas = true; break; } } }
    if (this.gcas) { out.roll = 0; out.pitch = 1; this.autoNav = false; if (!fm.simple) fm.simple = true; if (this.t - (this.gcasT || -9) > 3) { this.gcasT = this.t; this.bannerMsg('自動防撞系統', '偵測到即將撞地，自動拉起', 1200); this.app.sound.tone(700, .2, 'square', .06); } }
    return out;
  }
  autoThrottle(inp) {
    const fm = this.fm; if (this.autoTO) return 1; if (fm.onGround) return 0; if (inp.boost) return 1;
    if (this.autoLand && this.autoLand.flare) return 0;
    const L = this.autoLand, tgt = L ? L.phase === 'cruise' ? 255 : L.phase === 'join' ? 190 : (L.phase === 'final' ? (L.along > 9000 ? 130 : L.along > 5000 ? 100 : 81) : 185) : fm.gear ? 95 : inp.slow ? 125 : this.shadowing ? this.chaseSpd : this.chasing ? 290 : 240;
    const e = tgt - fm.speed; this.thrI = Math.max(-.3, Math.min(.3, (this.thrI || 0) + e * .002)); return Math.max(.02, Math.min(.9, .42 + e * .035 + this.thrI));
  }
  steerTo(tp, alt, nav) {
    const fm = this.fm; const d = tp.clone().sub(fm.pos); const f = fm.forward; const fh = V(f.x, 0, f.z).normalize(), dh = V(d.x, 0, d.z).normalize();
    const he = Math.atan2(fh.x * dh.z - fh.z * dh.x, fh.dot(dh)); const spd = Math.max(1, fm.speed); const gam = Math.asin(Math.max(-1, Math.min(1, fm.vel.y / spd)));
    let gd = alt !== undefined ? Math.asin(Math.max(-.45, Math.min(.45, Math.max(-45, Math.min(45, (alt - fm.pos.y) * .12)) / spd))) : Math.max(-.6, Math.min(.6, Math.atan2(d.y, Math.hypot(d.x, d.z))));
    const gh = Math.max(0, this.world.heightAt(fm.pos.x, fm.pos.z)); let need = -1, gh3 = gh; const hv = Math.max(60, Math.hypot(fm.vel.x, fm.vel.z));
    for (const ts of [1.5, 3, 5, 8, 12, 17]) { const h = Math.max(0, this.world.heightAt(fm.pos.x + fm.vel.x * ts, fm.pos.z + fm.vel.z * ts)); if (ts === 3) gh3 = h; need = Math.max(need, Math.atan2(h + 380 - fm.pos.y, hv * ts)); }
    if (need > gd) gd = Math.min(.75, need + .06); if (fm.pos.y - gh < 350) gd = Math.max(gd, .18);
    const hr = (this._lastHe !== undefined ? (he - this._lastHe) / Math.max(1e-3, this.dtLast || 1 / 30) / 30 : 0); this._lastHe = he; let roll = Math.max(-1, Math.min(1, he * 2.2 + hr * 4)), pitch = Math.max(-1, Math.min(1, (gd - gam) * 3.5)); if (nav) { const R = spd * spd / 26; const rh = V(-fh.z, 0, fh.x).multiplyScalar(he >= 0 ? R : -R); const cxz = V(fm.pos.x + rh.x, 0, fm.pos.z + rh.z); if (Math.hypot(tp.x - cxz.x, tp.z - cxz.z) < R * 1.05) roll = 0; } // 航點在轉彎圈內：先拉直再轉
    if (!nav && alt === undefined && roll !== 0 && Math.abs(he) > 1.2) pitch = Math.max(pitch, .45); // 只有追擊敵機時才拉緊轉彎
    if ((fm.pos.y - gh < 250 && gam < 0) || gh3 > fm.pos.y - 120) { roll *= .2; pitch = 1; }
    return { roll, pitch, yaw: 0, airbrake: false };
  }
  toggleAutoLand(quiet) {
    const fm = this.fm; if (this.autoLand && !quiet) { this.autoLand = null; this.bannerMsg('自動降落 關閉', '', 1000); return; }
    if (fm.onGround) { this.bannerMsg('起飛後才能使用自動降落', '', 1200); return; }
    if (this.heli) { const near = Object.values(BASES).reduce((a, c) => Math.hypot(a.x - fm.pos.x, a.z - fm.pos.z) < Math.hypot(c.x - fm.pos.x, c.z - fm.pos.z) ? a : c); const b = Math.hypot(this.base.x - fm.pos.x, this.base.z - fm.pos.z) < 50000 ? this.base : near;
      this.autoNav = false; this.autoLand = { b, heli: true, pad: this.padPos(b, 0), gy: b.elev + .15, phase: 'cruise' }; this.say('塔台', `${b.name.replace('基地', '')}塔台：收到，自動返航，降落停機坪。`, '#9fd3ff'); if (!quiet) this.bannerMsg('自動返航降落', `${b.name}・停機坪`, 1800); return; }
    const lo = this.obj[this.oi]; const best = this.chooseRunway(fm.pos, fm.forward.clone(), null, Math.hypot(this.base.x - fm.pos.x, this.base.z - fm.pos.z) < 80000 ? this.base : null);
    const iaf = V(best.b.x, 0, best.b.z).addScaledVector(V(best.b.fx * best.sg, 0, best.b.fz * best.sg), -9300); const far = Math.hypot(iaf.x - fm.pos.x, iaf.z - fm.pos.z) > 15000;
    this.autoNav = false; this.autoLand = { b: best.b, sg: best.sg, phase: far ? 'cruise' : 'join' }; const rw = String(Math.round(((best.b.hdg + (best.sg < 0 ? 180 : 0)) % 360 || 360) / 10)).padStart(2, '0');
    const dB = Math.hypot(best.b.x - fm.pos.x, best.b.z - fm.pos.z), mins = Math.max(2, Math.round((dB / 200 + (dB < 15000 ? 200 : 90)) / 60)); this.say('塔台', `${best.b.name.replace('基地', '')}塔台：收到，自動返航。${dB < 15000 ? '你離跑道太近，先繞場對正跑道 ' + rw + '，' : '引導你進入跑道 ' + rw + ' 五邊，'}約 ${mins} 分鐘後落地。`, '#9fd3ff'); if (!quiet) this.bannerMsg('自動返航降落', `${best.b.name}・跑道 ${rw}`, 1800);
  }
  // 選跑道：距離、進場方向、五邊下滑道是否被地形擋住
  chooseRunway(pos, fwd, onlyBase, prefer) {
    let best = null; const tg = Math.tan(3 * D2R);
    for (const b of onlyBase ? [onlyBase] : Object.values(BASES)) for (const sg of [1, -1]) {
      const dir = V(b.fx * sg, 0, b.fz * sg), aimP = V(b.x, 0, b.z).addScaledVector(dir, -1300); const rel = pos.clone().sub(aimP); const along = -(rel.x * dir.x + rel.z * dir.z); const d = Math.hypot(rel.x, rel.z);
      let block = 0; for (let s = 800; s <= 16000; s += 800) { const p = aimP.clone().addScaledVector(dir, -s); const th = Math.max(0, this.world.heightAt(p.x, p.z)); const gs = b.elev + s * tg; if (th > gs - 90) block += th - gs + 90; }
      const score = d / 1000 + (along > 3000 ? 0 : 5) + (1 - (fwd.x * dir.x + fwd.z * dir.z)) * 3 + block / 25 + (prefer && b !== prefer ? 12 : 0);
      if (!best || score < best.score) best = { b, sg, score, block };
    }
    return best;
  }
  // 隊友完整返航降落：進場點 → 五邊下滑道 → 觸地滑跑 → 滑行到滑行道停放
  wingRTB(w, dt) {
    const k = w.k, R = w.rtb, b = R.b, W = this.world; const dir = V(b.fx * R.sg, 0, b.fz * R.sg), right = V(-dir.z, 0, dir.x), aimP = V(b.x, 0, b.z).addScaledVector(dir, -1300);
    const rel = k.pos.clone().sub(aimP); const along = -(rel.x * dir.x + rel.z * dir.z), lat = rel.x * right.x + rel.z * right.z; const tg = Math.tan(3 * D2R); const gy = b.elev + .15 + GEAR_H;
    if (R.phase === 'appr') { const hold = aimP.clone().addScaledVector(dir, -(13000 + w.i * 3500)); hold.y = b.elev + 700 + w.i * 150; w.status = '返航進場';
      k.steer(hold, 175, dt, 4.5, W); if (Math.hypot(hold.x - k.pos.x, hold.z - k.pos.z) < 1600) { R.phase = 'final'; this.say(w.d.call, `${w.d.call}，五邊，起落架放下。`, w.d.color); } this.gearVis(w.model, 0); this.flames(w.model, k.thr); return; }
    if (R.phase === 'final') { w.status = '五邊下滑'; const ta = Math.max(-400, along - 700); const tp = aimP.clone().addScaledVector(dir, -ta); tp.y = gy + Math.max(0, ta) * tg;
      k.steer(tp, along > 6000 ? 115 : 80, dt, 2.5, null); if (k.pos.y < gy) k.pos.y = gy; this.gearVis(w.model, 1); this.flames(w.model, .3);
      if ((k.pos.y - gy < 1.2 && along < 400) || along < -900) { R.phase = 'roll'; k.pos.y = gy; } else if (along < -2000) R.phase = 'appr'; return; }
    if (R.phase === 'parked') { w.status = '已落地'; w.landed = true; this.gearVis(w.model, 1); this.flames(w.model, 0); return; }
    k.pos.y = gy; let spd = k.vel.length(); w.status = '落地滑行';
    if (R.phase === 'roll') { spd = Math.max(12, spd - 6 * dt); k.vel.copy(dir).multiplyScalar(spd).addScaledVector(right, -lat * .5); if (spd <= 12.01) R.phase = 'taxi'; }
    else if (R.phase === 'taxi') { const tl = 152 * (b.fx * dir.x + b.fz * dir.z > 0 ? 1 : -1); const side = Math.max(-9, Math.min(9, (tl - lat) * .4)); k.vel.copy(dir).multiplyScalar(Math.abs(tl - lat) < 4 ? 0 : 6).addScaledVector(right, side);
      if (Math.abs(tl - lat) < 4) { R.phase = 'parked'; w.landed = true; w.status = '已落地'; this.say(w.d.call, `${w.d.call}已安全落地，滑回停機坪。`, w.d.color); } }
    if (R.phase !== 'parked') { k.pos.addScaledVector(k.vel, dt); if (k.vel.lengthSq() > .01) k.orient(V(), 1); }
    this.gearVis(w.model, 1); this.flames(w.model, .1);
  }
  startRTB(w, base, sg) { const r = base ? { b: base, sg } : this.chooseRunway(w.k.pos, w.k.vel.clone().normalize()); w.rtb = { b: r.b, sg: r.sg, phase: 'appr' }; w.cmd = 4; }
  // ---------------- 自動滑行：跑道 → 滑行道 → 停機坪（或回跑道起飛）----------------
  startTaxi(b, mode) {
    const fm = this.fm, f = V(b.fx, 0, b.fz), r = V(b.rx, 0, b.rz); const rel = fm.pos.clone().sub(V(b.x, 0, b.z)); const u0 = rel.dot(f), v0 = rel.dot(r);
    let path;
    if (mode === 'park') { const s = Math.sign(fm.vel.dot(f)) || 1; const u1 = Math.max(-1350, Math.min(1350, u0 + s * 110)), u2 = Math.max(-1350, Math.min(1350, u0 + s * 190));
      path = [[u1, 70], [u2, 152], [-60, 152], [-60, 320]]; }
    else path = [[-60, 152], [-1300, 152], [-1390, 70], [-1390, 2], [-1340, 0]];
    this.taxi = { b, mode, path, i: 0, parked: false }; this.autoLand = null; this.autoTO = false;
    this.bannerMsg(mode === 'park' ? '自動滑行回停機坪' : '自動滑行到跑道', mode === 'park' ? `${b.name}` : '到跑道頭後自動起飛', 1800);
  }
  taxiStep(dt) {
    const T = this.taxi, fm = this.fm, b = T.b; fm.onGround = true; if (this.heli) { fm.vel.set(0, 0, 0); fm.throttle = .1; if (fm.rpm !== undefined) fm.rpm = Math.max(0, fm.rpm - dt * .25); return; } fm.pos.y = b.elev + .15 + GEAR_H;
    if (T.parked) { fm.vel.set(0, 0, 0); fm.throttle = 0; return; }
    const f = V(b.fx, 0, b.fz), r = V(b.rx, 0, b.rz); const [u, v] = T.path[T.i]; const tgt = V(b.x + f.x * u + r.x * v, 0, b.z + f.z * u + r.z * v);
    const d = tgt.sub(fm.pos).setY(0); const dist = d.length();
    if (dist < 3) { T.i++; if (T.i >= T.path.length) this.taxiDone(); return; }
    d.normalize(); let cur = fm.attitude().hdg * D2R; let dh = Math.atan2(d.x, -d.z) - cur; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
    cur += Math.max(-dt * .9, Math.min(dt * .9, dh)); const spd = Math.abs(dh) > .5 ? 5 : Math.min(18, 3 + dist * .25); const dc = V(Math.sin(cur), 0, -Math.cos(cur));
    fm.pos.addScaledVector(dc, spd * dt); fm.vel.copy(dc).multiplyScalar(spd); fm.q.setFromEuler(new THREE.Euler(0, -cur, 0, 'YXZ')); fm.throttle = .12;
  }
  taxiDone() {
    const T = this.taxi, fm = this.fm, b = T.b; fm.vel.set(0, 0, 0);
    if (T.mode === 'park') { T.parked = true; fm.throttle = 0; this.say('塔台', `${b.name.replace('基地', '')}塔台：已停妥於停機坪，辛苦了。`, '#9fd3ff');
      const o = this.obj[this.oi]; if (o && o.k === 'land') { o.done = true; this.oi++; this.finish(true, `安全降落並停妥於${b.name}`); }
      else { this.parkedMid = true; this.airOnce = false; this.parkThr = Math.min(.9, this.app.input.throttle); this.bannerMsg('已停妥於停機坪', this.heli ? '任務尚未完成：按 W 重新垂直起飛' : '任務尚未完成：按 W 滑行到跑道重新起飛', 3000); } }
    else { this.taxi = null; this.parkedMid = false; this.airOnce = false; fm.vel.set(0, 0, 0); this.autoTO = true; this.say('塔台', '跑道淨空，許可起飛。', '#9fd3ff'); }
  }
  // ---------------- 直升機自動化 ----------------
  automateHeli(inp, out, dt, simple, agl) {
    const fm = this.fm, W = this.world; const vp = simple ? inp.pitch : -inp.pitch; out.pitch = vp; // 專業模式：W／前推搖桿＝上升
    if (fm.onGround && !this.airOnce && !this.autoTO && !this.over && (vp > .04 || inp.boost)) { this.autoTO = true; this.say('塔台', '垂直起飛：爬升到 60 公尺後自動前進。', '#9fd3ff'); }
    if (!fm.onGround) this.airOnce = true;
    if (this.autoTO) { out.vsT = agl < 60 ? 5 : 7; out.spdT = agl < 45 ? 0 : 40; out.turn = 0; if (!fm.onGround && agl > 150) this.autoTO = false; if (Math.abs(inp.roll) > .5 && !fm.onGround && agl > 30) this.autoTO = false; return out; }
    if (!fm.onGround) this.airOnce = true;
    this.chasing = false; this.shadowing = false;
    if (inp.chase && !fm.onGround && this.target) { const T = this.target.k, tv = T.vel.clone(), tf = tv.clone().setY(0).normalize(); let goal;
      if (this.target.kind === 'unknown' && !this.target.hostileNow) { const r = V(-tf.z, 0, tf.x); const side = fm.pos.clone().sub(T.pos).dot(r) >= 0 ? 1 : -1; goal = T.pos.clone().addScaledVector(r, 280 * side).addScaledVector(tf, -80); this.shadowing = true; }
      else goal = T.pos.clone().addScaledVector(tv, 1.2).addScaledVector(tf, -380);
      Object.assign(out, this.heliSteer(goal, goal.y, tv.length())); this.chasing = true; }
    else if (inp.chase && !this.target && this.t - (this.noTgtT ?? -9) > 3) { this.noTgtT = this.t; this.bannerMsg('目前沒有目標', '進入任務空域後才會出現無人機或敵機', 1500); }
    else if (this.autoNav && this.bp && !fm.onGround) { const lo = this.obj[this.oi];
      if (lo && lo.k === 'land') this.toggleAutoLand(true);
      else if (lo && lo.k === 'formhold' && this.leader) { const L = this.leader.k; const slot = V(45, 0, 45).applyQuaternion(L.q).add(L.pos); Object.assign(out, this.heliSteer(slot, slot.y, L.vel.length())); }
      else if (lo && lo.k === 'lz') { this.autoNav = false; this.autoLand = { b: this.base, heli: true, lz: true, pad: { x: lo.p.x, z: lo.p.z }, gy: lo.p.y, phase: 'cruise' }; this.bannerMsg('自動降落', '飛往臨時降落場並自動落地', 1500); }
      else Object.assign(out, this.heliSteer(this.bp, this.bp.y, lo && lo.k === 'hoist' ? 0 : undefined, lo && lo.k === 'hoist')); }
    else if (this.autoNav && !this.bp) this.autoNav = false;
    this.gcas = false; const hs = Math.hypot(fm.vel.x, fm.vel.z);
    if ((simple || this.app.save.settings.easy) && !fm.onGround && !this.autoLand && hs > 18) { for (const ts of [1, 2, 3, 4.5]) { const h = Math.max(0, W.heightAt(fm.pos.x + fm.vel.x * ts, fm.pos.z + fm.vel.z * ts)); if (fm.pos.y + Math.min(0, fm.vel.y) * ts < h + GEAR_H + 30) { this.gcas = true; break; } } }
    let tLim = 999; if (!fm.onGround && !this.autoLand && hs > 8) { tLim = this.heliTerrainSpeed(V(fm.vel.x, 0, fm.vel.z).setLength(2500), 2500); if (fm.u > tLim + 4) this.gcas = true; }
    if (this.gcas) { out.vsT = fm.s.climb; out.spdT = Math.min(Math.max(0, fm.u) * .9, 25, Math.max(4, tLim)); if (this.t - (this.gcasT || -9) > 3) { this.gcasT = this.t; this.bannerMsg('自動防撞系統', '前方地形過近，自動減速爬升', 1200); this.app.sound.tone(700, .2, 'square', .06); } }
    return out;
  }
  heliSteer(tp, alt, spd, low) { const fm = this.fm, W = this.world; const d = tp.clone().sub(fm.pos), dh = Math.hypot(d.x, d.z);
    let e = Math.atan2(d.x, -d.z) - fm.hdg; e = Math.atan2(Math.sin(e), Math.cos(e)); const turn = Math.max(-fm.s.turn, Math.min(fm.s.turn, e * 1.4));
    let tMin = 0; for (const r of [80, 200, 400, 700, 1100, 1600, 2200]) { const k = Math.min(1, r / Math.max(1, dh)); tMin = Math.max(tMin, W.heightAt(fm.pos.x + d.x * k, fm.pos.z + d.z * k)); }
    const altT = Math.max(alt ?? tp.y, tMin + (low && dh < 900 ? 12 : 100), Math.max(0, W.heightAt(fm.pos.x, fm.pos.z)) + GEAR_H + 15); const tLim = this.heliTerrainSpeed(d, dh);
    const vsT = Math.max(-7, Math.min(fm.s.climb, (altT - fm.pos.y) * .3));
    let spdT = spd !== undefined ? Math.min(fm.s.vmax, spd + Math.min(30, dh * .03)) : Math.min(fm.s.vmax, Math.sqrt(2 * 3.5 * Math.max(0, dh - 5)) + 2); if (spd === 0) spdT = Math.min(fm.s.vmax, Math.sqrt(2 * 3 * Math.max(0, dh - 2)));
    if (Math.abs(e) > .6 && dh > 40) spdT = Math.min(spdT, 18 + 50 * Math.max(0, 1 - (Math.abs(e) - .6)));
    if (dh < 30) { const al = d.x * Math.sin(fm.hdg) - d.z * Math.cos(fm.hdg); spdT = Math.max(-5, Math.min(8, al * .35)); }
    spdT = Math.min(spdT, tLim);
    return { turn: dh < 30 ? 0 : turn, vsT, spdT, pitch: 0, roll: 0, yaw: 0 }; }
  heliTerrainSpeed(d, dist) { // 前方地形若高於爬升能力：降低前進速度，先爬高再過山
    const fm = this.fm, W = this.world; let lim = 999; const dirs = [[d.x / Math.max(1, dist), d.z / Math.max(1, dist)]]; const hv = Math.hypot(fm.vel.x, fm.vel.z); if (hv > 3) dirs.push([fm.vel.x / hv, fm.vel.z / hv]);
    for (const [ux, uz] of dirs) for (const r of [60, 150, 300, 500, 800, 1200, 1700]) { if (r > dist - 250 && dirs.length > 1 && ux === dirs[0][0]) continue; const h = Math.max(0, W.heightAt(fm.pos.x + ux * r, fm.pos.z + uz * r)) + 90; const dy = h - fm.pos.y; if (dy <= 0) continue;
      const vmaxH = r * fm.s.climb * .65 / dy; lim = Math.min(lim, Math.max(r < 200 ? 0 : 4, vmaxH)); }
    return lim; }
  apFlyHeli(dt) { // 直升機自動返航：航向對準停機坪 → 計算剎車距離減速 → 懸停 → 垂直下降觸地
    const fm = this.fm, L = this.autoLand, W = this.world, P = L.pad; const d = V(P.x - fm.pos.x, 0, P.z - fm.pos.z), dist = d.length();
    const gy = L.gy, agl = fm.pos.y - gy - GEAR_H; let tMin = gy;
    for (const r of [80, 200, 400, 700, 1100, 1600, 2200]) { if (r > dist - 300) break; const k = r / dist; tMin = Math.max(tMin, W.heightAt(fm.pos.x + d.x * k, fm.pos.z + d.z * k)); }
    tMin = Math.max(tMin, W.heightAt(fm.pos.x, fm.pos.z));
    L.phase = dist > 2500 ? 'cruise' : dist > 40 ? 'join' : 'final'; L.along = dist; L.lat = 0; L.dist = dist;
    let altT = dist > 1800 ? Math.max(gy + 250, tMin + 150) : Math.max(gy + GEAR_H + 12 + Math.max(0, dist - 40) * .13, tMin + 60);
    const inp = { pitch: 0, roll: 0, yaw: 0 }; const sv = this.heliSteer(V(P.x, altT, P.z), altT, 0); inp.turn = sv.turn; inp.spdT = Math.min(sv.spdT, fm.s.vmax * .92);
    if (dist > 300 && fm.pos.y < Math.max(0, W.heightAt(fm.pos.x, fm.pos.z)) + GEAR_H + 35) { inp.spdT = Math.min(inp.spdT, 3); altT = Math.max(altT, fm.pos.y + 60); } // 太低：先停住爬升
    let vsT = Math.max(-7, Math.min(fm.s.climb, (altT - fm.pos.y) * .3));
    const hs = Math.hypot(fm.vel.x, fm.vel.z);
    if (dist < 6 && hs < 1.5) { L.desc = true; } if (L.desc && dist > 18) L.desc = false;
    if (L.desc) { vsT = -Math.max(.7, Math.min(3, agl * .35)); inp.spdT = 0; inp.turn = 0; }
    inp.vsT = vsT;
    if (dist < 40) { const k = Math.min(1, dt * .8); fm.pos.x += d.x * k * .5; fm.pos.z += d.z * k * .5; } // 末段精準修正（懸停時的側向微調）
    const n = Math.ceil(dt / (1 / 60)); for (let i = 0; i < n; i++) { fm.step(dt / n, inp, W, this.turb * .3); if (fm.onGround || fm.crashed) break; }
  }
  landStep() { return { roll: 0, pitch: 0, yaw: 0, airbrake: false }; } // 空中由 apFly 直接導引
  apFly(dt) { // 精準自動返航：導引律直接控制航跡 → 進場點 → 對正中心線 → 3° 下滑道 → 拉平觸地
    const fm = this.fm, L = this.autoLand, b = L.b, W = this.world; const dx = b.fx * L.sg, dz = b.fz * L.sg;
    if (!L.S) { const hv = Math.hypot(fm.vel.x, fm.vel.z); L.S = { x: 0, y: 0, z: 0, chi: hv > 5 ? Math.atan2(fm.vel.x, -fm.vel.z) : fm.attitude().hdg * D2R, spd: Math.max(95, fm.speed), vs: Math.max(-40, Math.min(40, fm.vel.y)), w: 0 }; L.up = null; }
    const S = L.S; S.x = fm.pos.x; S.y = fm.pos.y; S.z = fm.pos.z; const sp0 = S.spd;
    const E = { tdx: b.x - dx * 1100, tdz: b.z - dz * 1100, dx, dz, gy: b.elev + .15 + GEAR_H, vApp: this.jet.fm.stall * 1.38, hAt: (x, z) => W.heightAt(x, z) };
    const n = Math.ceil(dt / (1 / 60)); let r; for (let i = 0; i < n; i++) r = apGuide(S, E, dt / n);
    L.along = r.along + 200; L.lat = r.lat; L.dist = r.direct; if (L.phase !== r.phase && r.phase === 'final') this.say('塔台', '已切入五邊，捕獲航向道與下滑道。', '#9fd3ff'); L.phase = r.phase; L.flare = !!S.flare;
    if ((S.ga || 0) > (L.gaN || 0)) { L.gaN = S.ga; this.say('塔台', '重新對正，再進場一次。', '#9fd3ff'); }
    const hs = S.spd * Math.cos(r.gamma); fm.pos.set(S.x, S.y, S.z); fm.vel.set(Math.sin(S.chi) * hs, S.vs, -Math.cos(S.chi) * hs);
    if (r.gear && !fm.gear) { fm.gear = true; this.bannerMsg('起落架 放下', '', 800); } else if (!r.gear && fm.gear && S.y - E.gy > 400) fm.gear = false;
    const alphaV = .03 + .09 * Math.min(1.6, (E.vApp / S.spd) ** 2); fm.q.setFromEuler(new THREE.Euler(r.gamma + alphaV, -S.chi, -r.bank, 'YXZ'));
    fm.alpha = alphaV; fm.stall = false; fm.g = 1 / Math.cos(r.bank); fm.maxGseen = Math.max(fm.maxGseen, fm.g);
    fm.throttle = S.flare ? .05 : Math.max(.08, Math.min(.88, .42 + (S.spd - sp0) / dt * .12 + S.vs * .006));
    fm.fuel = Math.max(0, fm.fuel - dt * this.jet.fm.burnMil * (.25 + .75 * fm.throttle));
    const g = W.groundAt(S.x, S.z); if (S.y < g.h + GEAR_H) { fm.pos.y = g.h + GEAR_H; fm.touchdown(g, GEAR_H); }
  }
  onEvent(e) {
    const app = this.app;
    if (e.t === 'liftoff') { this.say('塔台', '起飛順利，祝任務順利。', '#9fd3ff'); }
    if (e.t === 'touchdown' && e.heli) { this.touch = e; this.autoLand = null; app.sound.thump(Math.min(1, e.vs / 4)); app.input.rumble(.5, .5, 200);
      this.bannerMsg('落地', `下降率 ${e.vs.toFixed(1)} m/s${e.base ? '・' + e.base.name : ''}`, 1800); if (e.vs < 1.2 && e.base) { this.perfect = true; this.say('塔台', '漂亮的懸停落地！', '#9fd3ff'); } if (e.vs > 3) this.penal('hard', 8, '重落地'); return; }
    if (e.t === 'touchdown') { if (e.base) { const fwd = this.fm.vel.x * e.base.fx + this.fm.vel.z * e.base.fz; e.zone = fwd > 0 ? (e.u > -1550 && e.u < -700) : (e.u < 1550 && e.u > 700); } this.touch = e; app.sound.thump(Math.min(1, e.vs / 4)); app.input.rumble(.6, .6, 260); const vs = e.vs.toFixed(1);
      this.bannerMsg(e.surface === 'runway' ? '著陸' : '跑道外著陸', `下降率 ${vs} m/s${e.base ? '・' + e.base.name : ''}`, 2200);
      if (e.surface === 'runway' && e.vs < 1.6 && Math.abs(e.off) < 4 && e.zone) { this.perfect = true; this.say('塔台', '完美降落！落在接地區、對正中心線。', '#9fd3ff'); setTimeout(() => this.bannerMsg('完美降落！', `下降率 ${e.vs.toFixed(1)} m/s・偏離中心線 ${Math.abs(e.off).toFixed(1)} m`, 2600), 900); }
      if (e.vs > 3) this.penal('hard', 8, '重落地'); if (Math.abs(e.off) > 12) this.penal('off', 5, '偏離中心線'); if (e.surface !== 'runway') this.penal('offrw', 15, '跑道外落地'); }
    if (e.t === 'crash') { app.sound.boom(); app.input.rumble(1, 1, 900); this.wreck = this.fm.pos.clone(); this.crashT = 0; this.model.visible = false; this.safety = 0;
      this.finish(false, `墜毀：${e.why}`); }
  }
  penal(key, pts, why, cd = 4) { const n = this.pen[key]; if (n && this.t - n.t < cd) return; this.pen[key] = { t: this.t, c: (n ? n.c : 0) + 1, why }; this.safety = Math.max(0, this.safety - pts); }
  monitor(dt) {
    const fm = this.fm, W = this.world; if (fm.onGround) return; const agl = fm.pos.y - Math.max(0, W.heightAt(fm.pos.x, fm.pos.z));
    if (fm.stall) { if (!this.stallOn) { this.stallOn = true; this.penal('stall', 6, '失速', 5); } } else this.stallOn = false;
    if (fm.g > this.jet.fm.maxG + .2) this.penal('overg', 6, '超過 G 限制', 3);
    const nearBase = Object.values(BASES).some(b => Math.hypot(b.x - fm.pos.x, b.z - fm.pos.z) < 9000);
    const identing = this.obj[this.oi] && this.obj[this.oi].k === 'ident';
    if (agl < (identing ? 60 : 120) && !nearBase && fm.speed > 90) this.penal('low', 4, '低空危險飛行', 5);
    if (fm.fuel / this.jet.fm.fuel < .15) this.penal('fuel', 8, '低油量', 999);
    // 編隊品質取樣
    const active = this.wing.filter(w => w.state === 'air' && w.cmd === 0 && !w.landed);
    if (active.length) this.formS.push(active.filter(w => w.inForm).length / active.length);
    if (this.m.type === 'formation' && this.leader && this.leader.state === 'air') this.formS.push(this.inSlot ? 1 : 0);
  }
  command(i) {
    if (i === 4 && !this.fm.onGround && !this.autoLand && !this.over) { this.toggleAutoLand(); this.bannerMsg('全隊返航', '隊友與你一起自動返回基地降落，滑行停妥', 2000); }
    if (!this.wing.length) { this.bannerMsg('本次任務沒有隊友', '', 1200); return; }
    this.cmd = i; for (const w of this.wing) { if (w.lead || w.landed) continue; if (i !== 4 && w.rtb && (this.heli || w.rtb.phase === 'appr' || w.rtb.phase === 'final')) w.rtb = null; w.cmd = i; }
    const resp = this.wing.filter(w => !w.lead && !w.landed); if (!resp.length) return;
    const w = resp[(Math.random() * resp.length) | 0]; const sv = w.sv.bond;
    this.say(w.d.call, sv > 60 ? `收到，${COMMANDS[i]}，交給我們。` : `${w.d.call}收到，${COMMANDS[i]}。`, w.d.color);
  }
  slotFor(w, ref) { const sp = [[-45, 0, 42], [45, 0, 42], [92, -4, 86], [-92, -4, 86]][this.leader ? [0, 2, 3, 0][w.i] : w.i % 4]; const k = 1 + (1 - w.sv.form) * .7; const wob = (3 + 22 * (1 - w.sv.form) * (1 - w.sv.bond / 100));
    const o = V(sp[0] * k + Math.sin(this.t * .7 + w.i) * wob, sp[1] + Math.sin(this.t * .5 + w.i * 2) * wob * .4, sp[2] * k); return o.applyQuaternion(ref.q).add(ref.pos); }
  updateWing(dt) {
    const fm = this.fm, W = this.world; const ref = { pos: fm.pos, q: fm.q, vel: fm.vel };
    for (const w of this.wing) {
      const k = w.k; if (w.dmg >= 100 && !w.landed) { w.landed = true; w.rtb = null; w.status = '彈射逃生'; this.combat.boom(k.pos, 1.2); this.say(w.d.call, `${w.d.call}中彈！彈射逃生！`, w.d.color); w.shot = true; }
      if (w.rtb) { this.wingRTB(w, dt); continue; } if (w.landed) { w.model.visible = false; continue; }
      if (w.lost) { const L = w.lost, op = L.p.clone().add(V(Math.cos(this.t * .12 + w.i) * 2500, 0, Math.sin(this.t * .12 + w.i) * 2500)); w.k.steer(op, 190, dt, 2.5, W); this.flames(w.model, w.k.thr); w.status = '失去聯絡'; continue; }
      if (w.state === 'air' && fm.onGround && this.airOnce && this.touch && !this.touch.crashed) { const sg = this.fm.vel.x * this.touch.base?.fx + this.fm.vel.z * this.touch.base?.fz >= 0 ? 1 : -1; if (this.touch.base) { this.startRTB(w, this.touch.base, sg); if (!this.rtbSaid) { this.rtbSaid = true; this.say(w.d.call, '看到你落地了，我們依序跟進降落。', w.d.color); } continue; } }
      if (w.state === 'wait') { w.status = '跑道待命'; const go = w.lead ? this.t > w.delay : this.started && fm.speed > 15; if (go) { w.delay -= w.lead ? 999 : dt; if (w.lead || w.delay < 0) w.state = 'roll'; } this.gearVis(w.model, 1); continue; }
      if (w.state === 'roll') { w.status = '起飛滑跑'; const f = V(Math.sin(w.hdg), 0, -Math.cos(w.hdg)); let s = k.vel.length() + 8 * dt; k.vel.copy(f).multiplyScalar(s); if (s > 80) k.vel.y = s * .16; k.pos.addScaledVector(k.vel, dt);
        const g = W.groundAt(k.pos.x, k.pos.z); if (k.pos.y < g.h + GEAR_H) k.pos.y = g.h + GEAR_H; k.orient(V(), dt); if (k.pos.y > g.h + 60) { w.state = 'air'; w.gearT = 0; this.say(w.d.call, w.lead ? '領隊離地，在跑道延伸線上等你。' : (w.sv.bond > 70 ? '又跟你一起飛了！' + w.d.lines.join : w.d.lines.join), w.d.color); }
        this.gearVis(w.model, 1); this.flames(w.model, 1); continue; }
      w.gearT = (w.gearT || 0) + dt; this.gearVis(w.model, Math.max(0, 1 - w.gearT / 3));
      const maxG = 5 + w.sv.skill * 3; let target = null, dv = null, tSpd = 230;
      if (w.lead) { // 編隊訓練領隊
        const r = this.leaderRoute; const d = fm.pos.distanceTo(k.pos); w.status = '領隊';
        if (this.formDone || !r.length) { target = V(this.base.x, 1500, this.base.z); tSpd = 200; } else { target = r[0]; if (Math.hypot(target.x - k.pos.x, target.z - k.pos.z) < 2500) { r.push(r.shift()); } tSpd = d > 2500 ? 150 : 210; if (d > 4000 && !fm.onGround) target = k.pos.clone().add(V(Math.cos(this.t * .12) * 3000, 0, Math.sin(this.t * .12) * 3000)).setY(Math.max(1500, k.pos.y)); if (fm.onGround) { target = k.pos.clone().add(V(Math.cos(this.t * .1) * 3000, 0, Math.sin(this.t * .1) * 3000)).setY(1200); tSpd = 150; } }
        k.steer(target, tSpd, dt, 4.5, W); this.flames(w.model, k.thr); continue; }
      const L = this.leader && this.leader !== w ? this.leader.k : null; const refA = L ? { pos: L.pos, q: L.q, vel: L.vel } : ref;
      let cmd = w.cmd; const ths = this.combat.threats;
      if (ths.length && (cmd === 5 || (cmd === 0 && ths.some(e => e.kind === 'hostile')))) { // 協同空戰
        const tg = ths.reduce((a, b) => a.k.pos.distanceTo(k.pos) < b.k.pos.distanceTo(k.pos) ? a : b); const lead = tg.k.pos.clone().addScaledVector(tg.k.vel, 1.2); k.steer(lead, 290, dt, maxG, W); w.status = '交戰中'; w.gunTarget = tg;
        const to = tg.k.pos.clone().sub(k.pos); const dist = to.length(); const fwd = k.vel.clone().normalize(); const ang = Math.acos(Math.max(-1, Math.min(1, fwd.dot(to.clone().normalize()))));
        w.gunCD = (w.gunCD || 0) - dt; if (dist < 900 && ang < 10 * D2R && w.gunCD <= 0) { w.gunCD = .1 / (.4 + w.sv.skill); this.combat.gunShot(k.pos, fwd, w.k.up, k.vel, 'npc', w); }
        w.mslCD = (w.mslCD ?? 6) - dt; if ((w.msl ?? 2) > 0 && w.mslCD <= 0 && dist > 1500 && dist < 7000 && ang < 15 * D2R) { w.msl = (w.msl ?? 2) - 1; w.mslCD = 12; this.combat.launch(k.pos.clone(), k.vel, fwd, tg, 'npc', w); this.say(w.d.call, `${w.d.call}，飛彈發射！`, w.d.color); }
        this.flames(w.model, k.thr); continue; }
      if (cmd === 4 && w.state === 'air') { this.startRTB(w); continue; }
      if (cmd === 4) { const b = Object.values(BASES).reduce((a, c) => Math.hypot(a.x - k.pos.x, a.z - k.pos.z) < Math.hypot(c.x - k.pos.x, c.z - k.pos.z) ? a : c); target = V(b.x, b.elev + 400, b.z); tSpd = 180; w.status = '返航中';
        if (Math.hypot(b.x - k.pos.x, b.z - k.pos.z) < 2500) { w.landed = true; w.status = '已落地'; this.say(w.d.call, `${w.d.call}已在${b.name}落地。`, w.d.color); } k.steer(target, tSpd, dt, maxG, W); this.flames(w.model, k.thr); continue; }
      if (cmd === 2 || cmd === 3) { const o = this.obj[this.oi]; let c = o && (o.p || (o.ships && o.ships[0].g.position)) ? (o.p ? o.p.clone() : o.ships[0].g.position.clone()) : fm.pos.clone().addScaledVector(fm.forward, 4000);
        const rad = cmd === 3 ? 4500 : 3000, ang = this.t * .07 + w.i * Math.PI / 2; target = c.clone().add(V(Math.cos(ang) * rad, 0, Math.sin(ang) * rad)); target.y = Math.max(c.y || 1200, 900); tSpd = 220; w.status = cmd === 3 ? '搜索中' : '巡邏中';
        if (cmd === 3 && this.rescue && o && o.k === 'search' && !o.found && Math.hypot(this.rescue.x - k.pos.x, this.rescue.z - k.pos.z) < 4000) { o.found = true; this.say(w.d.call, '找到信號煙了！就在我下方，標記在雷達上。', w.d.color); }
        k.steer(target, tSpd, dt, maxG, W); this.flames(w.model, k.thr); continue; }
      if (cmd === 1) { const f = fm.forward.clone(); target = fm.pos.clone().addScaledVector(f, -(600 + w.i * 300)); target.y += 30; dv = target.sub(k.pos).multiplyScalar(.4).add(fm.vel); w.status = '跟隨中'; }
      else { const slot = this.slotFor(w, refA); dv = slot.clone().sub(k.pos).multiplyScalar(.45 + w.sv.skill * .2).add(refA.vel); const dist = slot.distanceTo(k.pos); w.inForm = dist < 70 + 60 * (1 - w.sv.form);
        w.status = w.inForm ? '編隊中' : '追趕隊形'; if (!w.inForm && dist > 400) { w.warnT += dt; if (w.warnT > 6 && (!w.lastWarn || this.t - w.lastWarn > 25)) { w.lastWarn = this.t; this.say(w.d.call, w.d.lines.warn, w.d.color); } } else w.warnT = 0; }
      if (refA.vel.length() < 40 && fm.onGround && !L) { dv = null; target = V(this.base.x, 900, this.base.z).add(V(Math.cos(this.t * .1 + w.i) * 3000, 0, Math.sin(this.t * .1 + w.i) * 3000)); k.steer(target, 180, dt, maxG, W); w.status = '空中盤旋'; }
      else if (dv) k.steerVel(dv, dt, maxG, W);
      this.flames(w.model, k.thr);
    }
  }
  // 直升機隊友：垂直起飛、編隊、巡邏搜索、協同攻擊、返航降落停機坪
  updateWingHeli(dt) {
    const fm = this.fm, W = this.world, vmax = this.jet.fm.vmax * 1.08, cs = Math.cos(fm.hdg || 0), sn = Math.sin(fm.hdg || 0);
    const move = (w, dv, dt, hover) => { const k = w.k; const a = dv.clone().sub(k.vel); const al = a.length(), amax = 5.5 * dt; if (al > amax) a.multiplyScalar(amax / al); k.vel.add(a); if (k.vel.length() > vmax) k.vel.setLength(vmax);
      k.pos.addScaledVector(k.vel, dt); const g = Math.max(0, W.heightAt(k.pos.x, k.pos.z)); if (!hover && k.pos.y < g + 40) { k.pos.y += (g + 40 - k.pos.y) * Math.min(1, dt * 2); k.vel.y = Math.max(k.vel.y, 0); }
      const hv = Math.hypot(k.vel.x, k.vel.z); if (hv > 4) { let dh = Math.atan2(k.vel.x, -k.vel.z) - w.hdg; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); w.hdg += Math.max(-dt * .8, Math.min(dt * .8, dh)); }
      const fx = Math.sin(w.hdg), fz = -Math.cos(w.hdg); const af = (a.x * fx + a.z * fz) / Math.max(dt, 1e-3), ar = (a.x * -fz + a.z * fx) / Math.max(dt, 1e-3);
      w.pv = (w.pv || 0) + ((-af * .03 - hv / vmax * .1) - (w.pv || 0)) * Math.min(1, dt * 2.5); w.rv = (w.rv || 0) + ((Math.max(-.5, Math.min(.5, ar * .06))) - (w.rv || 0)) * Math.min(1, dt * 3);
      k.q.setFromEuler(new THREE.Euler(w.pv, -w.hdg, -w.rv, 'YXZ')); };
    for (const w of this.wing) {
      const k = w.k, mu = w.model.userData; if (w.dmg >= 100 && !w.landed) { w.landed = true; w.status = '迫降'; this.combat.boom(k.pos, 1.2); this.say(w.d.call, `${w.d.call}中彈！緊急迫降！`, w.d.color); w.shot = true; w.model.visible = false; }
      if (w.landed) { mu.rpm = Math.max(0, (mu.rpm || 0) - dt * .25); continue; }
      if (w.state === 'wait') { w.status = '停機坪待命'; mu.rpm = Math.min(1, (mu.rpm || 0) + dt * (this.started ? .35 : 0)); const go = w.lead ? this.t > w.delay + 3 : !fm.onGround && this.airOnce; if (go && mu.rpm > .9) { w.state = 'air'; this.say(w.d.call, w.lead ? '領隊離地，跟上來。' : w.d.lines.join, w.d.color); } continue; }
      mu.rpm = 1; const gy = Math.max(0, W.heightAt(k.pos.x, k.pos.z));
      if (w.lost) { const tg = w.lost.p.clone().add(V(Math.cos(this.t * .1 + w.i) * 800, 0, Math.sin(this.t * .1 + w.i) * 800)); tg.y = Math.max(gy + 120, 250); const dv = tg.sub(k.pos); dv.setLength(Math.min(vmax * .5, dv.length() * .1)); move(w, dv, dt); w.status = '失去聯絡'; continue; }
      if (w.rtb || (fm.onGround && this.airOnce && this.touch && this.touch.base && !w.lead)) { const b = (w.rtb && w.rtb.b) || (this.touch && this.touch.base) || this.base; w.rtb = w.rtb || { b }; const P = this.padPos(b, w.i + 1); const d = V(P.x - k.pos.x, 0, P.z - k.pos.z), dist = d.length();
        w.status = dist > 60 ? '返航中' : '降落中'; const alt = dist > 1500 ? Math.max(b.elev + 250, gy + 150) : b.elev + GEAR_H + Math.max(0, dist - 30) * .14; const sp = Math.min(vmax, Math.sqrt(2 * 3 * Math.max(0, dist - 2)));
        const dv = d.clone().setLength(sp); dv.y = Math.max(-5, Math.min(8, (alt - k.pos.y) * .35)); if (dist < 8) { dv.set(d.x * .5, -Math.max(.8, Math.min(3, (k.pos.y - b.elev - GEAR_H) * .35)), d.z * .5); }
        move(w, dv, dt, dist < 300); if (k.pos.y <= b.elev + .15 + GEAR_H + .05 && dist < 10) { k.pos.y = b.elev + .15 + GEAR_H; k.vel.set(0, 0, 0); w.landed = true; w.status = '已落地'; k.q.setFromEuler(new THREE.Euler(0, -w.hdg, 0, 'YXZ')); this.say(w.d.call, `${w.d.call}已在${b.name}停機坪落地。`, w.d.color); } continue; }
      if (w.lead) { const r = this.leaderRoute; w.status = '領隊'; let target; const d = fm.pos.distanceTo(k.pos);
        if (this.formDone || !r || !r.length) target = V(this.base.x, this.base.elev + 300, this.base.z); else { target = r[0]; if (Math.hypot(target.x - k.pos.x, target.z - k.pos.z) < 1200) r.push(r.shift()); }
        const tg = V(target.x, Math.max(gy + 200, 300), target.z); const wait = d > 1500 || fm.onGround; const sp = vmax * .55; const dv = wait ? V(0, (Math.max(gy + 200, 300) - k.pos.y) * .3, 0) : tg.sub(k.pos); const dist = dv.length(); if (!wait) dv.setLength(Math.min(sp, dist * .1)); if (wait && fm.pos.distanceTo(k.pos) > 200) { const to = fm.pos.clone().sub(k.pos); w.hdg += Math.max(-dt * .4, Math.min(dt * .4, Math.atan2(Math.sin(Math.atan2(to.x, -to.z) - w.hdg), Math.cos(Math.atan2(to.x, -to.z) - w.hdg)))); } w.status = wait ? '領隊等待會合' : '領隊'; move(w, dv, dt); continue; }
      const cmd = w.cmd, ths = this.combat.threats; const A = this.armed;
      if (A && ths.length && (cmd === 5 || (cmd === 0 && ths.some(e => e.kind === 'hostile')))) { const tg = ths.reduce((a, b) => a.k.pos.distanceTo(k.pos) < b.k.pos.distanceTo(k.pos) ? a : b); w.status = '交戰中'; w.gunTarget = tg;
        const to = tg.k.pos.clone().sub(k.pos), dist = to.length(); const goal = tg.k.pos.clone().addScaledVector(tg.k.vel, 1).addScaledVector(to.clone().normalize(), -350); const dv = goal.sub(k.pos).multiplyScalar(.3).add(tg.k.vel); move(w, dv, dt);
        const fwd = V(Math.sin(w.hdg), 0, -Math.cos(w.hdg)); const aim = to.clone().normalize(); const ang = Math.acos(Math.max(-1, Math.min(1, fwd.dot(V(aim.x, 0, aim.z).normalize()))));
        w.gunCD = (w.gunCD || 0) - dt; if (dist < 1000 && ang < 14 * D2R && w.gunCD <= 0) { w.gunCD = .12 / (.4 + w.sv.skill); this.combat.gunShot(k.pos, aim, V(0, 1, 0), k.vel, 'npc', w); } continue; }
      let dv;
      if (cmd === 4) { w.rtb = { b: this.base }; continue; }
      if (cmd === 2 || cmd === 3) { const o = this.obj[this.oi]; const c = o && o.p ? o.p.clone() : fm.pos.clone(); const rad = cmd === 3 ? 1600 : 1100, ang = this.t * .05 + w.i * Math.PI / 2;
        const tg = c.clone().add(V(Math.cos(ang) * rad, 0, Math.sin(ang) * rad)); tg.y = Math.max(gy + 150, 300); dv = tg.sub(k.pos); dv.setLength(Math.min(vmax * .7, dv.length() * .08)); w.status = cmd === 3 ? '搜索中' : '巡邏中';
        if (o && o.k === 'hoist' && !o.wingSaid && Math.hypot(o.p.x - k.pos.x, o.p.z - k.pos.z) < 1800) { o.wingSaid = true; this.say(w.d.call, '救生筏在我下方，已標示位置！', w.d.color); } }
      else if (cmd === 1) { const tg = fm.pos.clone().add(V(-sn, 0, cs).multiplyScalar(140 + w.i * 70)); tg.y = Math.max(tg.y + 10, gy + 30); dv = tg.sub(k.pos).multiplyScalar(.4).add(fm.vel); w.status = '跟隨中'; }
      else { const sp = [[-40, 0, 32], [40, 0, 32], [-80, 4, 64], [80, 4, 64]][w.i % 4]; const tg = V(fm.pos.x + sp[0] * cs - sp[2] * sn, fm.pos.y + sp[1], fm.pos.z + sp[0] * sn + sp[2] * cs);
        if (fm.onGround) { tg.copy(this.padPos(this.base, w.i + 1)); tg.y = this.base.elev + 150; }
        tg.y = Math.max(tg.y, gy + 30); dv = tg.clone().sub(k.pos).multiplyScalar(.45 + w.sv.skill * .2).add(fm.onGround ? V() : fm.vel); const dist = tg.distanceTo(k.pos); w.inForm = dist < 40 + 40 * (1 - w.sv.form); w.status = w.inForm ? '編隊中' : '追趕隊形'; }
      move(w, dv, dt);
    }
  }
  gearVis(m, k) { const g = m.userData.gear; g.visible = k > .02; g.scale.y = Math.max(.02, k); }
  flames(m, thr) { const ab = thr > .9; for (const f of m.userData.flames) { f.visible = thr > .55; const s = ab ? 1 + Math.random() * .15 : .35; f.scale.set(ab ? 1 : .7, s, ab ? 1 : .7); f.material.opacity = ab ? (f.geometry.type === 'ConeGeometry' ? .7 : .5) : .18; } }
  updateModel(dt) {
    const fm = this.fm, m = this.model; m.position.copy(fm.pos); m.quaternion.copy(fm.q); if (this.heli) m.userData.rpm = fm.crashed ? 0 : fm.rpm;
    const gk = this._gk = (this._gk ?? 1) + ((fm.gear ? 1 : 0) - (this._gk ?? 1)) * Math.min(1, dt * .8); this.gearVis(m, gk);
    this.flames(m, fm.fuel > 0 && !fm.crashed ? fm.throttle : 0);
    const ck = this.mode === 'cockpit'; m.userData.canopy.visible = !ck; m.userData.pilot.visible = !ck; this.cockpit.visible = ck;
    const st = m.userData.strobe; st.visible = (this.t % 1.2) < .08;
    // 凝結尾
    if (!fm.crashed && !this.heli) { const up = V(0, 1, 0).applyQuaternion(fm.q); const wt = (this.jet.id === 'm2000' ? 4.5 : this.jet.id === 'idf' ? 4.4 : 4.7); const vap = Math.min(1, Math.max(0, (fm.g - 4.5) / 3)) * (this.m.weather !== 'clear' || this.m.time !== 'day' ? 1 : .7);
      this.trails[0].push(V(-wt, 0, 2.6).applyQuaternion(fm.q).add(fm.pos), up, vap * .8); this.trails[1].push(V(wt, 0, 2.6).applyQuaternion(fm.q).add(fm.pos), up, vap * .8);
      const con = Math.min(1, Math.max(0, (fm.pos.y - 7600) / 1200)) * (this.m.time === 'night' ? .3 : .6); this.trails[2].push(V(0, 0, 9).applyQuaternion(fm.q).add(fm.pos), up, con); }
  }
  // ---------------- 任務目標 ----------------
  spawnWave(o, wv, dist, first) { // 一波敵機：可從兩個方向包夾，最後一波可能由敵方王牌帶隊
    const CB = this.combat, fm = this.fm, hh = o.type === 'heli'; const two = wv.pincer && wv.n >= 3; let all = [];
    const a0 = first ? Math.atan2(fm.forward.z, fm.forward.x) + (Math.random() - .5) * .6 : Math.random() * Math.PI * 2;
    for (let g = 0; g < (two ? 2 : 1); g++) { const n = !two ? wv.n : g === 0 ? Math.ceil(wv.n / 2) : Math.floor(wv.n / 2); const a = a0 + g * (Math.PI * .55 + Math.random() * .6); const dir = V(Math.cos(a), 0, Math.sin(a));
      all = all.concat(CB.spawn('hostile', n, fm.pos.clone().addScaledVector(dir, dist), { alt: hh ? Math.max(350, fm.pos.y) : Math.max(3500, fm.pos.y + (Math.random() - .3) * 1500), type: o.type || 'jet', skill: wv.skill, msl: wv.msl, ace: wv.ace && g === 0 })); }
    if (wv.ace) { const a = all[0]; this.bannerMsg(`敵方王牌「${a.ace.name}」出現！`, hh ? '他的直升機裝甲更厚、會放熱焰彈，小心！' : '他會遠距離射飛彈、放熱焰彈，側飛或大 G 急轉閃避！', 3000); this.app.sound.tone(330, .4, 'sawtooth', .07); this.app.sound.tone(247, .5, 'sawtooth', .07, .35); }
    return all; }
  rearm() { const CB = this.combat, fm = this.fm; CB.ammo = CB.ammoMax; CB.msl = Math.min(CB.mslMax, CB.msl + Math.max(1, Math.ceil(CB.mslMax / 2))); CB.flares = Math.min(30, CB.flares + 12); CB.hp = Math.min(100, CB.hp + 30); fm.fuel = Math.max(fm.fuel, this.jet.fm.fuel * .7);
    this.say(this.heli ? '補給機' : '加油機・天馬', '補給到位！彈藥、熱焰彈、燃油都補滿了，下一波快到了，撐住！', '#9fe7ff'); this.bannerMsg('空中補給完成', '機槍・飛彈・熱焰彈・燃油已補充、機體緊急修復，10 秒後下一波', 2400); this.app.sound.tone(1200, .12, 'sine', .06); this.app.sound.tone(1500, .12, 'sine', .06, .12); }
  updateObjectives(dt) {
    const fm = this.fm, o = this.obj[this.oi]; if (!o) return; const W = this.world; const hd = (p) => Math.hypot(p.x - fm.pos.x, p.z - fm.pos.z);
    const next = (msg) => { o.done = true; this.oi++; this.app.sound.tone(880, .08, 'sine', .06); this.app.sound.tone(1320, .12, 'sine', .06, .1); const n = this.obj[this.oi]; if (n) this.bannerMsg(msg || '目標完成', n.text, 2200); };
    if (this.ambushAt && !this.autoLand && !fm.onGround && this.airOnce && !this.over && this.flyT > this.ambushAt && ['wp', 'ident', 'search', 'escort', 'photo', 'hoist', 'formhold'].includes(o.k)) { // 伏擊
      this.ambushAt = null; const rk = this.app.save.rank, tl = threatLevel(rk); const n = Math.max(1, tl.n - (rk < 5 ? 0 : 1));
      this.obj.splice(this.oi, 0, { k: 'combat', ambush: true, n, type: this.heli ? 'heli' : 'jet', skill: tl.skill, msl: this.heli ? 0 : tl.msl, text: '擊退伏擊敵機' });
      this.say('天眼', `緊急！${n} 架${this.heli ? '敵方直升機' : '敵機'}從你後方偷襲！雷達鎖定警告！`, '#ff9d9d'); this.bannerMsg('遭到伏擊！', '敵機從六點鐘方向接近・立刻轉彎迎戰', 2600); this.app.sound.tone(1500, .12, 'square', .08); this.app.sound.tone(1500, .12, 'square', .08, .18); this.app.sound.tone(1500, .12, 'square', .08, .36); return; }
    let bp = null;
    if (o.k === 'takeoff') { if (!fm.onGround && fm.pos.y - W.groundAt(fm.pos.x, fm.pos.z).h > 150) next('起飛完成'); }
    else if (o.k === 'wp') { bp = o.p; if (hd(o.p) < o.r) next(`${o.text.split('：').pop()} 到達`); }
    else if (o.k === 'ident') { let left = 0; let near = null, nd = 1e9; for (const s of o.ships) { if (s.id) continue; left++; const d = hd(s.g.position); if (d < nd) { nd = d; near = s; }
        if (d < 1500 && fm.pos.y < 1200) { s.id = true; this.say('雷達', `已識別：${s.name}，航行正常。`, '#ffe08a'); } }
      o.text = `低空識別船隻 ${o.ships.length - left}/${o.ships.length}`; if (near) bp = near.g.position.clone().setY(300); if (!left) next('海域巡邏完成'); }
    else if (o.k === 'search') { const d = hd(o.p); if (!o.found && d < 3500) { o.found = true; this.say('救援協調', '目視確認信號煙！請在 2.5 公里內盤旋定位。', '#ffb38a'); }
      if (o.found) { bp = o.p.clone().setY(300); if (d < 2500) o.orbit += dt; o.text = `盤旋定位 ${Math.min(20, o.orbit).toFixed(0)}/20 秒`; if (o.orbit >= 20) { this.say('救援協調', '座標已回報，救難直升機已出發。感謝支援！', '#ffb38a'); next('救援定位完成'); } } else bp = this.obj[this.oi - 1].p; }
    else if (o.k === 'drill') { const CB = this.combat; if (!o.list) { o.list = CB.spawn('drill', o.n, fm.pos.clone().addScaledVector(fm.forward, 9000), { alt: fm.pos.y }); this.say('演習管制', `假想敵 ${o.n} 架進入空域，Fight's on！用機槍或飛彈（訓練彈）判定擊落，按 R 切換武器。`, '#ff9d9d'); if (this.wing.length) this.say('任務', '提示：按 6「緊急支援」讓隊友協同對抗。', '#cfd8e3'); }
      const left = o.list.filter(e => !e.out).length; o.text = `空戰演習：判定擊落 ${o.n - left}/${o.n}`; const nb = o.list.find(e => !e.out); if (nb) bp = nb.k.pos; if (!left) { this.say('演習管制', '演習結束，全部假想敵已判定退出。返場。', '#ff9d9d'); next('演習勝利'); } }
    else if (o.k === 'intercept') { const CB = this.combat; if (!o.list) { const out = o.p.clone().setY(0).normalize(); const sp = o.p.clone().addScaledVector(out, 20000); const goal = o.p.clone().addScaledVector(out, -15000); goal.y = 6000;
        const dr = o.type === 'drone'; if (dr) { goal.y = o.alt; sp.copy(o.p.clone().addScaledVector(out, this.heli ? 6000 : 12000)); } o.list = CB.spawn('unknown', o.n, sp, { alt: dr ? o.alt : 5800, toward: goal, hostileChance: o.hc, type: o.type || 'jet', spd: o.spd || 0, big: o.big }); const nm = dr ? '無人機' : '不明機';
        this.say('管制', `雷達發現 ${o.n} 架${nm}接近，前往攔截，伴飛監控 15 秒將其驅離。不要先開火！${this.armed ? '' : '本機無武裝，若對方轉為敵對請拉開距離並回報。'}`, '#cfd8e3'); this.bannerMsg(`${nm}接近！`, '前往攔截，靠近到 2 公里內伴飛驅離', 2200); }
      const hos = o.list.filter(e => e.kind === 'hostile'), live = o.list.filter(e => e.alive && !e.out && !e.dead); const near = live.reduce((a, e) => !a || e.k.pos.distanceTo(fm.pos) < a.k.pos.distanceTo(fm.pos) ? e : a, null); if (near) bp = near.k.pos;
      if (!this.armed && hos.length) for (const e of hos) if (!e.dead && !e.out && !e.handoff) { e.handoff = true; setTimeout(() => { if (!e.dead) { e.out = true; e.outT = 0; } }, 12000); this.say('管制', '收到回報，已派遣戰機接手敵對目標，你保持距離監控。', '#cfd8e3'); }
      o.text = hos.some(e => !e.dead && !e.out) ? `${o.type === 'drone' ? '無人機' : '不明機'}轉為敵對！${this.armed ? `擊落 ${hos.filter(e => e.dead).length}/${hos.length}` : '戰機接手中，保持距離監控'}` : `攔截${o.type === 'drone' ? '無人機' : '不明機'}並伴飛驅離 ${o.list.filter(e => e.out || e.dead).length}/${o.n}${near && near.shadow > 0 ? `（伴飛 ${Math.min(15, near.shadow).toFixed(0)}/15 秒）` : ''}`;
      if (!live.length) next(hos.length ? '敵機已擊落' : '驅離成功'); }
    else if (o.k === 'combat') { const CB = this.combat; if (!o.list) { const hh = o.type === 'heli'; const ctr = o.ambush ? fm.pos.clone().addScaledVector(fm.forward, -(hh ? 2500 : 5000)) : fm.pos.clone().addScaledVector(fm.forward, hh ? 5000 : 15000); o.list = o.waves || o.ace ? this.spawnWave(o, o.waves ? o.waves[0] : o, hh ? 5000 : 15000, true) : CB.spawn('hostile', o.n, ctr, { alt: hh ? Math.max(350, fm.pos.y) : Math.max(3000, fm.pos.y), type: o.type || 'jet', skill: o.skill, msl: o.msl }); o.all = o.list.slice(); this.say('管制', `${o.n} 架${hh ? '敵方直升機' : '敵機'}進入空域，允許開火！`, '#ff9d9d'); if (!o.ace) this.bannerMsg(o.gauntlet ? `第 1/${o.waves.length} 波敵機來襲！` : '敵機來襲！', '按住 E 自動追擊瞄準・空白鍵開火・R 切換機槍／飛彈', 2600); if (this.wing.length) this.say(this.wing[0].d.call, '隊友會自動協同作戰，跟緊我們！', this.wing[0].d.color); }
      if (o.waves && o.wave < o.waves.length - 1 && !o.list.some(e => e.alive && !e.dead && !e.out)) { if (o.gauntlet && o.breakT === undefined) { o.breakT = 10; this.rearm(); } if (o.breakT > 0) o.breakT -= dt;
        else { o.breakT = undefined; const wv = o.waves[++o.wave]; const hh = o.type === 'heli';
        const nl = this.spawnWave(o, wv, hh ? 6000 : 16000); o.list = nl; o.all.push(...nl);
        this.say('天眼', `雷達發現第 ${o.wave + 1} 波敵機 ${wv.n} 架高速接近！${wv.pincer && wv.n >= 3 ? '兩個方向同時來襲，小心被包夾！' : '準備接戰！'}`, '#ff9d9d'); if (!wv.ace) this.bannerMsg(`第 ${o.wave + 1} 波敵機來襲！`, `${wv.n} 架${wv.pincer && wv.n >= 3 ? '・兩路包夾' : ''}・檢查彈藥與燃油`, 2400); this.app.sound.tone(880, .15, 'square', .07); this.app.sound.tone(660, .15, 'square', .07, .2); } }
      const live = o.list.filter(e => e.alive && !e.dead && !e.out); const allK = (o.all || o.list).filter(e => e.dead).length; const wd = (o.all || o.list).filter(e => e.out && !e.dead && e.kind !== 'drill').length; o.text = (o.waves && o.waves.length > 1 ? `第 ${o.wave + 1}/${o.waves.length} 波・擊落 ${allK} 架（本波剩 ${live.length}）` : o.ambush ? `擊退伏擊敵機 ${allK}/${o.n}` : `擊落敵機 ${allK}/${(o.all || o.list).length}`) + (wd ? `・逼退 ${wd}` : '') + (o.breakT > 0 ? `・下一波 ${Math.ceil(o.breakT)} 秒後抵達` : ''); const near = live.reduce((a, e) => !a || e.k.pos.distanceTo(fm.pos) < a.k.pos.distanceTo(fm.pos) ? e : a, null); if (near) bp = near.k.pos; if (!live.length && !(o.waves && o.wave < o.waves.length - 1)) { const wd2 = (o.all || o.list).some(e => e.out && !e.dead); this.say('管制', wd2 ? '敵機撤出空域，我們守住了！返場。' : '空域淨空，全部敵機已擊落，返場。', '#9fd3ff'); next(wd2 ? '敵機撤退・空域淨空' : '空域淨空'); } }
    else if (o.k === 'escort') { const T = this.transport; bp = T.k.pos; const d = fm.pos.distanceTo(T.k.pos);
      if (!T.joined) { if (d < 3000 && !fm.onGround) { T.joined = true; this.say('運輸機', '看到你了，護航機。我們出發。', '#9fe7ff'); } o.text = '與運輸機會合（3 公里內）'; }
      else { if (this.app.save.rank >= 5 && !T.ambush && T.k.pos.distanceTo(V(T.dest.x, T.k.pos.y, T.dest.z)) < T.total * .6) { T.ambush = true; this.combat.spawn('hostile', 2, T.k.pos.clone().addScaledVector(T.k.vel.clone().normalize(), 12000), { alt: T.k.pos.y + 1500 }); this.say('管制', '敵機攔截運輸機航線！允許開火，保護運輸機！', '#ff9d9d'); }
        if (d > 7000) { T.lost += dt; if (T.lost > 35) this.finish(false, '護航目標脫離保護範圍'); } else T.lost = Math.max(0, T.lost - dt); o.text = `護送運輸機至${T.dest.name}${T.lost > 0 ? `（脫離 ${T.lost.toFixed(0)} 秒）` : ''}`;
        if (Math.hypot(T.dest.x - T.k.pos.x, T.dest.z - T.k.pos.z) < 4000) { T.done = true; this.say('運輸機', '已抵達，謝謝一路護送！', '#9fe7ff'); next('護航完成'); } } }
    else if (o.k === 'formhold') { const L = this.leader.k; const slot = V(45, 0, 45).applyQuaternion(L.q).add(L.pos); const d = slot.distanceTo(fm.pos); this.inSlot = d < 160 && !fm.onGround; if (this.inSlot) o.t += dt; bp = L.pos;
      o.text = `保持僚機位置 ${o.t.toFixed(0)}/${o.need} 秒（距離 ${d < 2000 ? d.toFixed(0) + ' 公尺' : (d / 1000).toFixed(1) + ' 公里'}）`; if (o.t >= o.need) { this.formDone = true; this.say(this.leader.d.call, '隊形非常好，解散隊形，各自返場。', this.leader.d.color); next('編隊訓練完成'); } }
    else if (o.k === 'strike') { const CB = this.combat;
      if (!o.list) { o.list = CB.spawn('hostile', o.n, o.start.clone().setY(600), { alt: 600, toward: o.goal, strike: o.goal, skill: o.skill, msl: o.msl, spd: o.spd });
        if (o.esc) { const strikers = o.list.slice(); o.list.push(...CB.spawn('hostile', o.esc, o.start.clone().addScaledVector(o.goal.clone().sub(o.start).normalize(), 3000).setY(5000), { alt: 5000, toward: o.goal, skill: o.skill + .05, msl: o.msl, mission: 'escort', protect: strikers })); }
        this.say('天眼', `${o.n} 架敵攻擊機低空突穿，目標${this.base.name}！${o.esc ? `另有 ${o.esc} 架護航戰機。` : ''}全速攔截，一架都不能放過！`, '#ff9d9d'); this.bannerMsg('敵攻擊機來襲！', `必須在抵達${this.base.name}前全部擊落`, 2800); this.app.sound.tone(880, .2, 'square', .08); this.app.sound.tone(880, .2, 'square', .08, .3); }
      const st = o.list.filter(e => e.strike); const live = st.filter(e => !e.dead && !e.out); const esc = o.list.filter(e => !e.strike && !e.dead && !e.out);
      const nearest = live.reduce((a, e) => Math.min(a, e.toGoal ?? 9e9), 9e9); const near = live.reduce((a, e) => !a || e.k.pos.distanceTo(fm.pos) < a.k.pos.distanceTo(fm.pos) ? e : a, null); if (near) bp = near.k.pos;
      o.text = live.length ? `擊落攻擊機 ${st.filter(e => e.dead).length}/${st.length}・最近一架距目標 ${(nearest / 1000).toFixed(1)} km${esc.length ? `・護航 ${esc.length}` : ''}` : `攻擊機已全滅，清除護航機 ${esc.length}`;
      if (live.length && nearest < 15000 && this.t - (o.warnT || -99) > 12) { o.warnT = this.t; this.say('天眼', `敵攻擊機距離目標只剩 ${(nearest / 1000).toFixed(0)} 公里！`, '#ff9d9d'); this.app.sound.tone(1200, .1, 'square', .06); }
      if (!live.length && !esc.length) { this.say('天眼', '全部敵機擊落，目標安全！幹得好！', '#9fd3ff'); next('成功守住目標'); } }
    else if (o.k === 'evade') { const CB = this.combat;
      if (!o.list) { o.list = CB.spawn('hostile', o.n, fm.pos.clone().addScaledVector(fm.forward, -2200), { alt: Math.max(300, fm.pos.y), type: 'heli', skill: o.skill, msl: 0 }); const rk = this.app.save.rank; for (const e of o.list) { e.hp = 260; e.dmgK = .4 + rk * .05; }
        this.say('天眼', `警告！${o.n} 架敵方武裝直升機從後方追來！你沒有武裝，立刻脫離：低空蛇行、放熱焰彈，戰機 ${Math.round(o.dur)} 秒後抵達！`, '#ff9d9d'); this.bannerMsg('遭敵直升機追擊！', '蛇行閃避・保持低空・撐到支援抵達', 2800); this.app.sound.tone(1500, .12, 'square', .08); this.app.sound.tone(1500, .12, 'square', .08, .2); }
      o.t += dt; const left = Math.max(0, o.dur - o.t); const live = o.list.filter(e => !e.dead && !e.out); const near = live.reduce((a, e) => Math.min(a, e.k.pos.distanceTo(fm.pos)), 9e9);
      o.text = `撐住！支援戰機 ${left.toFixed(0)} 秒後抵達${live.length ? `・追兵距離 ${(near / 1000).toFixed(1)} km` : ''}`;
      if (left < 20 && !o.said) { o.said = true; this.say('友軍戰機', '撐住！我們 20 秒內抵達，馬上把牠們打下來！', '#9fe7ff'); }
      if (left <= 0) { for (const e of live) { e.dead = true; e.alive = false; e.fallV = e.k.vel.clone(); CB.boom(e.k.pos, 1.2); } this.say('友軍戰機', '目標擊落！追兵全滅，你安全了。返航吧！', '#9fe7ff'); next('成功脫離追擊'); } }
    else if (o.k === 'findwing') { const w = o.w; bp = w.k.pos; const d = w.k.pos.distanceTo(fm.pos); o.text = `尋找失聯隊友 ${w.d.call}（${(d / 1000).toFixed(1)} 公里）`;
      if (w.landed || w.dmg >= 100) { w.lost = null; next('隊友狀況已回報'); }
      else if (d < 2000) { w.lost = null; this.say(w.d.call, `看到你了！${w.d.call}無線電故障，現在恢復了。謝謝隊長回來找我！`, w.d.color); const sv = this.app.save.npcs[w.id]; if (sv) sv.bond = Math.min(100, sv.bond + 4); this.wingSaved = (this.wingSaved || 0) + 1; next('找到隊友'); } }
    else if (o.k === 'support') { const reds = o.list.filter(e => !e.dead && !e.out), al = o.allies.filter(a => !a.dead); const near = reds.reduce((a, e) => !a || e.k.pos.distanceTo(fm.pos) < a.k.pos.distanceTo(fm.pos) ? e : a, null); if (near) bp = near.k.pos;
      o.text = `支援友軍${o.name}：擊退敵機（剩 ${reds.length}）・友軍存活 ${al.length}/${o.allies.length}`;
      if (!reds.length) { this.say(o.allies[0].d.call, al.length === o.allies.length ? `${o.name}編隊全員平安，謝謝支援！欠你一次！` : '雖然損失了僚機……謝謝你趕來。', '#7fd8ff'); this.alliesSaved = (this.alliesSaved || 0) + al.length; next('友軍支援完成'); } }
    else if (o.k === 'photo') { bp = o.p; const agl = fm.pos.y - Math.max(0, W.heightAt(fm.pos.x, fm.pos.z)); const d = hd(o.p);
      if (d < o.r && agl < o.maxAgl && !fm.onGround) { this.app.sound.tone(1900, .05, 'square', .05); this.say('偵照', `${o.text.split('：').pop().replace(/（.*）/, '')} 拍攝完成。`, '#ffe08a'); next('偵照完成'); }
      else if (d < o.r * 2 && agl >= o.maxAgl && this.t - (o.hiT || -9) > 4) { o.hiT = this.t; this.bannerMsg('高度太高', '離地 900 公尺以下才拍得清楚', 1200); } }
    else if (o.k === 'hoist') { bp = o.p.clone().setY(30); const d = hd(o.p), agl = fm.pos.y - Math.max(0, W.heightAt(fm.pos.x, fm.pos.z)) - GEAR_H; const hs = Math.hypot(fm.vel.x, fm.vel.z);
      const ok = d < 35 && agl < 45 && agl > 4 && hs < 6 && !fm.onGround; if (ok) o.t += dt; else o.t = Math.max(0, o.t - dt * .5);
      o.text = d > 300 ? `飛到救生筏上方（${d < 2000 ? d.toFixed(0) + ' 公尺' : (d / 1000).toFixed(1) + ' 公里'}）` : `懸停吊掛 ${o.t.toFixed(0)}/10 秒（距離 ${d.toFixed(0)} m・離水 ${agl.toFixed(0)} m${hs > 6 ? '・減速' : ''}）`;
      if (d < 600 && !o.said) { o.said = true; this.say('救援協調', '看到救生筏了！減速，下降到離水 45 公尺以下懸停，放下吊掛。', '#ffb38a'); }
      if (o.t >= 10) { this.say('救援協調', '人員已吊掛上機，狀況穩定。返回基地！', '#ffb38a'); this.rescue = null; next('吊掛救援完成'); } }
    else if (o.k === 'lz') { bp = o.p; const d = hd(o.p); if (d < 1500 && !o.said) { o.said = true; this.say('地面', '降落場已看見，煙霧標示風向。在黃色圓圈內降落。', '#ffb38a'); }
      if (fm.onGround && d < 30 && fm.speed < 1) { o.t += dt; o.text = `傷患登機中 ${o.t.toFixed(0)}/8 秒`; if (o.t >= 8) { this.say('地面', '傷患已上機，可以起飛！按 W 垂直起飛。', '#ffb38a'); this.airOnce = false; if (this.lzMark) this.lzMark.visible = false; this.lzSmoke = null; next('傷患登機完成'); } }
      else o.text = fm.onGround && d >= 30 ? `請在黃色圓圈內降落（偏離 ${d.toFixed(0)} m）` : `在降落場標記內降落（${d < 2000 ? d.toFixed(0) + ' 公尺' : (d / 1000).toFixed(1) + ' 公里'}）`; }
    else if (o.k === 'mirror') { bp = this.mpMirror(o, next); }
    else if (o.k === 'land') { const b = this.touch && this.touch.base ? this.touch.base : this.base; if (this.heli) { const pp = this.padPos(b, 0); bp = fm.onGround ? null : V(pp.x, b.elev + 150, pp.z); } else bp = fm.onGround ? null : V(b.x - b.fx * 9000, b.elev + 500, b.z - b.fz * 9000);
    }
    this.bp = bp; const bc = this.beacon; bc.visible = !!bp && !['land', 'combat', 'intercept', 'drill', 'hoist', 'lz', 'strike', 'evade'].includes(o.k); if (bp) { bc.position.set(bp.x, Math.max(0, bp.y), bp.z); bc.userData.beam.position.y = -Math.max(0, bp.y) + 3000; bc.userData.ring.scale.setScalar(o.r ? o.r / 400 * .35 : 1); }
    if (fm.fuel <= 0 && fm.onGround && fm.speed < 1 && !this.over) this.finish(false, '燃油耗盡');
  }
  updateActors(dt) {
    const fm = this.fm, W = this.world, easy = this.app.save.settings.easy;
    for (const o of this.obj) if (o.ships) for (const s of o.ships) { s.g.translateZ(-s.spd * dt); }
    if (this.lzSmoke && this.t % .3 < dt) this.smoke.emit(V(this.lzSmoke.x + 30, this.lzSmoke.y + 2, this.lzSmoke.z), V(3, 7, 1), 10, 12, 5);
    if (this.rescue && this.t % .25 < dt) this.smoke.emit(V(this.rescue.x + (Math.random() - .5) * 4, 3, this.rescue.z), V(4 + Math.random() * 3, 9, 1), 14, 14, 6);
    if (this.transport && !this.transport.done) { const T = this.transport; const tgt = V(T.dest.x, 1800, T.dest.z); T.k.steer(tgt, T.joined || !this.started ? 140 : 110, dt, 1.6, W); }
    else if (this.transport) { const T = this.transport; T.k.steer(V(T.dest.x, T.dest.elev + 200, T.dest.z), 90, dt, 1.5, W); }
    this.combat.update(dt, this.inp || {});
    if (this.combat.hp < 50 && !this.fm.crashed && this.t % .12 < dt) this.grey.emit(this.fm.pos.clone(), V(0, 2, 0), 4, 2.5, 2);
  }
  // ---------------- 結束 ----------------
  finish(ok, reason) {
    if (this.over) return; this.over = true; const fm = this.fm, S = this.app.save; this.kills = this.combat ? this.combat.kills : this.kills;
    const done = this.obj.filter(o => o.done).length, total = this.obj.length;
    const form = this.formS.length ? Math.round(100 * this.formS.reduce((a, b) => a + b, 0) / this.formS.length) : (this.wing.length ? 70 : 60);
    let land = 0; if (this.touch && !fm.crashed) { land = 100 - Math.max(0, this.touch.vs - 1.5) * 12 - Math.max(0, Math.abs(this.touch.off) - 4) * 1.5 - (this.touch.surface !== 'runway' && !this.heli ? 40 : 0); if (!this.touch.zone && !this.heli) land -= 10; if (this.heli) land = 100 - Math.max(0, this.touch.vs - 1) * 15; land = Math.round(Math.max(0, Math.min(100, land))); }
    const fought = this.combat.enemies.some(e => e.kind === 'hostile' || e.kind === 'drill'); let formF = form;
    if (fought) { const wk = this.wing.reduce((a, w) => a + (w.kills || 0), 0), ak = this.combat.brain.allies.reduce((a, x) => a + (x.kills || 0), 0); const team = Math.max(0, Math.min(100, 55 + wk * 12 + ak * 6 + (this.alliesSaved || 0) * 8 + (this.wingSaved || 0) * 10 + this.combat.kills * 5 - this.wing.filter(w => w.shot).length * 20 - (this.alliesLost || 0) * 10 + (this.wing.length ? 0 : 10))); formF = Math.round(form * .3 + team * .7); }
    const safety = Math.round(fm.crashed ? 0 : this.safety); const obj = Math.round(100 * done / total);
    const total100 = Math.round(obj * .35 + safety * .3 + formF * .2 + land * .15);
    const hours = this.flyT * 12 / 3600;
    this.report = { m: this.m, ok, reason, obj, safety, form: formF, land, total: total100, hours, timeS: this.flyT, kills: this.kills, pen: Object.values(this.pen), wing: this.wing.map(w => ({ id: w.d.id, kills: w.kills, landed: w.landed })), maxG: fm.maxGseen, vs: this.touch ? this.touch.vs : null, crashed: !!fm.crashed, roe: this.combat.roe, msl: this.combat.mslFired, wingShot: this.wing.filter(w => w.shot).length,
      team: { wingKills: this.wing.reduce((a, w) => a + (w.kills || 0), 0), allyKills: this.combat.brain.allies.reduce((a, x) => a + (x.kills || 0), 0), alliesLost: this.alliesLost || 0, alliesSaved: this.alliesSaved || 0, withdrawn: this.combat.enemies.filter(e => e.out && !e.dead && e.kind === 'hostile').length, wingSaved: this.wingSaved || 0, events: this.events.slice(), emergency: this.emergency || null, perfect: !!this.perfect, heli: this.heli, ambush: !!this.obj.find(o => o.ambush && o.done), type: this.m.type, streak: this.combat.bestStreak || 0, dodged: this.combat.dodged || 0, aceKills: this.combat.aceKills || 0, waves: (() => { const o = this.obj.find(x => x.gauntlet); return o ? [o.wave + (o.done ? 1 : 0), o.waves.length] : null; })() } };
    if (ok && this.emergency) this.report.reason = `緊急狀況（${this.caution}）下安全返航`;
    this.bannerMsg(ok ? '任務完成' : '任務失敗', reason, 3200); this.endT = ok ? 3.5 : 3.8; if (this.mpHost) this.mpSendObj();
    if (ok) for (const w of this.wing) if (!w.landed && Math.random() < .7) { this.say(w.d.call, w.d.lines.good, w.d.color); break; }
  }
  // ---------------- 攝影機 ----------------
  lookTargetPos() { if (this.target && !this.target.out) return this.target.k.pos; if (this.transport && !this.transport.done) return this.transport.k.pos; if (this.leader && !this.formDone) return this.leader.k.pos; return this.bp || null; }
  updateCamera(dt) {
    const fm = this.fm, cam = this.cam, inp = this.inp, S = this.app.save.settings; const p = this.over && this.wreck ? this.wreck : fm.pos;
    const baseFov = S.fov || 70, shakeOn = S.shake !== false, tgt = this.lookTargetPos(), sm = (r) => 1 - Math.exp(-dt * r);
    let lx = inp.lookX, ly = inp.lookY; this.lookingTgt = false;
    if (inp.lookBack) { lx = Math.PI * .98; ly = .12; }
    else if (inp.lookTarget && tgt && this.mode !== 'cine') { const d = tgt.clone().sub(p).applyQuaternion(fm.q.clone().invert()); lx = Math.atan2(-d.x, -d.z); ly = Math.max(-.7, Math.min(1.5, Math.atan2(d.y, Math.hypot(d.x, d.z)))); this.lookingTgt = true; }
    const lk = this.lk || (this.lk = { x: 0, y: 0 }); let dx = lx - lk.x; while (dx > Math.PI) dx -= Math.PI * 2; while (dx < -Math.PI) dx += Math.PI * 2; lk.x += dx * sm(9); lk.x = Math.atan2(Math.sin(lk.x), Math.cos(lk.x)); lk.y += (ly - lk.y) * sm(9); this.lookEff = lk;
    let fovT = baseFov;
    if (this.mode === 'cockpit' && !fm.crashed) {
      cam.position.copy(V(...this.jet.eye).applyQuaternion(fm.q).add(fm.pos)); cam.up.set(0, 1, 0);
      cam.quaternion.copy(fm.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(lk.y, lk.x, 0, 'YXZ')));
      if (shakeOn) { const sh = (fm.onGround ? Math.min(1, fm.speed / 80) * .004 : 0) + this.turb * .004 + (fm.g > 6 ? .002 : 0) + (this.shk || 0) * .05; cam.position.add(V((Math.random() - .5) * sh, (Math.random() - .5) * sh, 0)); }
      fovT = baseFov * this.fovZ;
    } else if (this.mode === 'chase' || this.mode === 'far' || fm.crashed) {
      const far = this.mode === 'far', hk = this.heli ? 1.35 : 1, dist = (far ? 50 : 21) * hk * this.zoom, h = (far ? 10 : 4.4) * hk * (.6 + .4 * this.zoom);
      this.camQ.slerp(fm.q, Math.min(1, dt * (fm.onGround ? 8 : far ? 2.6 : 4.5)));
      if (fm.crashed) { const o = V(Math.sin(this.t * .3) * 120, 60, Math.cos(this.t * .3) * 120); cam.position.copy(p).add(o); cam.up.set(0, 1, 0); cam.lookAt(p); }
      else if (this.lookingTgt) { const dir = tgt.clone().sub(p).normalize(); const want = p.clone().addScaledVector(dir, -dist).add(V(0, h, 0));
        if (!this.ccOn) { this.ccOn = true; cam.position.copy(want); } else cam.position.lerp(want, sm(6)); cam.up.set(0, 1, 0); cam.lookAt(p.clone().lerp(tgt, .3)); }
      else { this.ccOn = false; const off = V(0, h, dist).applyEuler(new THREE.Euler(-lk.y * .8, lk.x, 0, 'YXZ')).applyQuaternion(this.camQ); cam.position.copy(p).add(off);
        cam.up.set(0, 1, 0).applyQuaternion(this.camQ).lerp(V(0, 1, 0), far ? .75 : .55).normalize();
        const ahead = V(0, far ? 2 : 1.6, -30).applyQuaternion(this.camQ).add(p); cam.lookAt(ahead.lerp(p, Math.min(1, (Math.abs(lk.x) + Math.abs(lk.y)) * 1.5))); }
      if (!fm.crashed) { const gy = this.world.groundAt(cam.position.x, cam.position.z).h; if (cam.position.y < gy + 2) cam.position.y = gy + 2; }
      fovT = baseFov - 6 + Math.min(10, fm.speed / 60);
    } else {
      this.cineT = (this.cineT || 0) - dt; const slow = fm.onGround && fm.speed < 30;
      if (!this.cine || this.cineT <= 0 || (this.shot === 'flyby' && this.cine.distanceTo(p) > 1100)) {
        this.shotN = (this.shotN || 0) + 1; this.shot = slow ? 'orbit' : ['flyby', 'track', 'flyby', 'orbit', 'track'][this.shotN % 5]; this.cineT = this.shot === 'flyby' ? 9 : 7;
        const sd = Math.random() < .5 ? -1 : 1; this.shotSide = sd;
        if (this.shot === 'flyby') { this.cine = p.clone().addScaledVector(fm.vel, 5).add(V(sd * (50 + Math.random() * 80), 6 + Math.random() * 40, (Math.random() - .5) * 60)); const g = this.world.groundAt(this.cine.x, this.cine.z).h; this.cine.y = Math.max(this.cine.y, g + 3); }
        else this.cine = p.clone(); this.orbA = Math.random() * 6.28;
      }
      const hd = fm.attitude().hdg * D2R, fh = V(Math.sin(hd), 0, -Math.cos(hd)), rh = V(Math.cos(hd), 0, Math.sin(hd));
      if (this.shot === 'track') { cam.position.copy(p).addScaledVector(rh, this.shotSide * 28).addScaledVector(fh, 22).add(V(0, 3, 0)); fovT = 48; }
      else if (this.shot === 'orbit') { this.orbA += dt * .25; cam.position.copy(p).add(V(Math.cos(this.orbA) * 38, 7, Math.sin(this.orbA) * 38)); fovT = 50; }
      else { cam.position.copy(this.cine); const d = this.cine.distanceTo(p); fovT = Math.max(6, Math.min(55, 2 * Math.atan(16 / d) / D2R)); }
      const gy = this.world.groundAt(cam.position.x, cam.position.z).h; if (cam.position.y < gy + 2) cam.position.y = gy + 2;
      cam.up.set(0, 1, 0); cam.lookAt(p);
    }
    if (shakeOn && this.mode !== 'cockpit' && (this.shk || 0) > .02) { const sh = this.shk * .9; cam.position.add(V((Math.random() - .5) * sh, (Math.random() - .5) * sh, (Math.random() - .5) * sh)); }
    cam.fov += (fovT - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix();
  }
  // ---------------- HUD ----------------
  sp(v) { const p = v.clone().project(this.cam); const c = this.app.hudCv; return { x: (p.x + 1) / 2 * c.width, y: (1 - p.y) / 2 * c.height, vis: p.z < 1 && p.z > -1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05, z: p.z, nx: p.x, ny: p.y }; }
  drawHUD() {
    const cv = this.app.hudCv, c = this.app.hudCtx, W = cv.width, H = cv.height; c.clearRect(0, 0, W, H); const fm = this.fm; if (fm.crashed) return;
    const s = H / 900, cx = W / 2, cy = H * .47, R = H * .26; const ck = this.mode === 'cockpit', le = this.lookEff || { x: 0, y: 0 }, looking = Math.abs(le.x) < .2 && Math.abs(le.y) < .2;
    const col = this.m.time === 'night' ? 'rgba(120,255,170,.95)' : '#46ff8c'; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = Math.max(1.5, 1.8 * s); c.shadowColor = 'rgba(0,18,6,1)'; c.shadowBlur = 5 * s;
    c.font = `700 ${Math.round(16 * s)}px Rajdhani, "Noto Sans TC", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (this.remotes && this.remotes.size) { c.save(); c.shadowBlur = 3; c.fillStyle = '#9dffb0'; c.font = `700 ${Math.round(13 * s)}px "Noto Sans TC", sans-serif`; for (const rp of this.remotes.values()) { if (rp.crashed) continue; const p = rp.pos.clone().add(V(0, 6, 0)).project(this.cam); if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) continue; const d = rp.pos.distanceTo(this.fm.pos); c.fillText(`▼ ${rp.call}${d > 400 ? ` ${(d / 1000).toFixed(1)}km` : ''}`, (p.x + 1) / 2 * W, (1 - p.y) / 2 * H); } c.restore(); }
    if (this.inCloudNow) { c.save(); c.shadowBlur = 0; c.fillStyle = `rgba(225,232,240,${.18 + this.turb * .12})`; c.fillRect(0, 0, W, H); c.restore(); }
    if ((this.caution || this.locked) && Math.floor(this.t * 2.5) % 2 === 0) { c.save(); c.shadowBlur = 0; c.fillStyle = 'rgba(255,60,50,.9)'; c.font = `800 ${Math.round(17 * s)}px Rajdhani, "Noto Sans TC", sans-serif`;
      if (this.caution) c.fillText(`MASTER CAUTION・${this.caution}`, cx, H * .13); if (this.locked) c.fillText('LOCK・雷達鎖定', cx, H * .13 + (this.caution ? 24 * s : 0)); c.restore(); }
    const att = fm.attitude(); const P = fm.pos, cam = this.cam.position;
    if (ck && looking) { // 俯仰梯
      c.save(); c.beginPath(); c.rect(cx - R * 1.05, cy - R * 1.05, R * 2.1, R * 2.1); c.clip(); const h = att.hdg * D2R;
      const dirAt = (dh, p) => V(Math.sin(h + dh) * Math.cos(p), Math.sin(p), -Math.cos(h + dh) * Math.cos(p)).multiplyScalar(5000).add(cam);
      for (let pd = -85; pd <= 85; pd += 5) { const p = pd * D2R; const a = this.sp(dirAt(-.05, p)), b = this.sp(dirAt(.05, p)), m = this.sp(dirAt(0, p)); if (m.z > 1 || m.z < -1) continue; if (Math.abs(m.y - cy) > R * 1.4) continue;
        const ang = att.roll; c.save(); c.translate(m.x, m.y); c.rotate(ang); const w = (pd === 0 ? 2.2 : pd % 10 ? .55 : 1) * R * .42, gap = R * .14; if (pd < 0) c.setLineDash([8 * s, 6 * s]);
        c.beginPath(); c.moveTo(-w, pd < 0 ? -6 * s : 6 * s); c.lineTo(-w, 0); c.lineTo(-gap, 0); c.moveTo(gap, 0); c.lineTo(w, 0); c.lineTo(w, pd < 0 ? -6 * s : 6 * s); if (pd === 0) { c.moveTo(-w * 2, 0); c.lineTo(w * 2, 0); } c.stroke(); c.setLineDash([]);
        if (pd && !(pd % 10)) { c.fillText(Math.abs(pd), -w - 16 * s, 0); c.fillText(Math.abs(pd), w + 16 * s, 0); } c.restore(); }
      c.restore();
      const bs = this.sp(fm.forward.clone().multiplyScalar(3000).add(cam)); c.beginPath(); c.moveTo(bs.x - 14 * s, bs.y); c.lineTo(bs.x - 6 * s, bs.y + 6 * s); c.lineTo(bs.x, bs.y); c.lineTo(bs.x + 6 * s, bs.y + 6 * s); c.lineTo(bs.x + 14 * s, bs.y); c.stroke();
    }
    if (fm.speed > 20 && (ck ? looking : true)) { const fp = this.sp(fm.vel.clone().normalize().multiplyScalar(3000).add(cam)); if (fp.vis) { c.beginPath(); c.arc(fp.x, fp.y, 7 * s, 0, 7); c.moveTo(fp.x - 7 * s, fp.y); c.lineTo(fp.x - 18 * s, fp.y); c.moveTo(fp.x + 7 * s, fp.y); c.lineTo(fp.x + 18 * s, fp.y); c.moveTo(fp.x, fp.y - 7 * s); c.lineTo(fp.x, fp.y - 14 * s); c.stroke(); } }
    // 航向帶
    const ty = cy - R - 34 * s; c.save(); c.beginPath(); c.rect(cx - R * .9, ty - 22 * s, R * 1.8, 40 * s); c.clip();
    for (let d = Math.floor(att.hdg / 5) * 5 - 40; d <= att.hdg + 40; d += 5) { const x = cx + (d - att.hdg) * R * .9 / 30; c.beginPath(); c.moveTo(x, ty + 8 * s); c.lineTo(x, ty + (d % 10 ? 13 : 17) * s); c.stroke(); if (!(d % 10)) c.fillText(String(((d % 360) + 360) % 360 / 10 | 0).padStart(2, '0'), x, ty - 4 * s); }
    c.restore(); c.beginPath(); c.moveTo(cx, ty + 20 * s); c.lineTo(cx - 6 * s, ty + 28 * s); c.lineTo(cx + 6 * s, ty + 28 * s); c.closePath(); c.stroke();
    // 空速與高度
    const box = (x, y, txt, label) => { c.strokeRect(x - 42 * s, y - 15 * s, 84 * s, 30 * s); c.font = `700 ${Math.round(21 * s)}px Rajdhani, sans-serif`; c.fillText(txt, x, y + 1); c.font = `600 ${Math.round(13 * s)}px Rajdhani, "Noto Sans TC", sans-serif`; c.fillText(label, x, y - 26 * s); };
    const agl = P.y - Math.max(0, this.world.groundAt(P.x, P.z).h) - (fm.gear ? GEAR_H : .9);
    box(cx - R - 50 * s, cy, Math.round(fm.speed * KT), 'KT'); box(cx + R + 50 * s, cy, Math.round(P.y * FT).toLocaleString(), 'FT');
    c.font = `600 ${Math.round(14 * s)}px Rajdhani, "Noto Sans TC", sans-serif`; const mach = fm.speed / (340 - Math.min(45, P.y * .004));
    c.textAlign = 'left'; c.fillText(`G ${fm.g.toFixed(1)}`, cx - R - 88 * s, cy + 42 * s); c.fillText(`M ${mach.toFixed(2)}`, cx - R - 88 * s, cy + 62 * s); c.fillText(`α ${(fm.alpha / D2R).toFixed(0)}°`, cx - R - 88 * s, cy + 82 * s);
    if (agl < 1500 && !fm.onGround) c.fillText(`R ${Math.round(agl * FT)}`, cx + R + 10 * s, cy + 42 * s);
    const vsp = fm.vel.y * 196.85; c.fillText(`VS ${vsp > 0 ? '+' : ''}${Math.round(vsp / 10) * 10}`, cx + R + 10 * s, cy + 62 * s);
    const thrP = Math.round(fm.throttle * 100); c.fillText(`THR ${thrP}%${fm.throttle > .9 ? ' AB' : ''}`, cx + R + 10 * s, cy + 82 * s);
    c.textAlign = 'center'; const st = []; if (fm.gear) st.push('GEAR'); if (this.inp.brake) st.push('BRK'); if (this.inp.airbrake) st.push('SPDBRK'); st.push(`FUEL ${Math.round(100 * fm.fuel / this.jet.fm.fuel)}%`); c.fillText(st.join('   '), cx, cy + R + 30 * s);
    // 航點標記
    if (this.bp) { const bp = this.bp; const d = Math.hypot(bp.x - P.x, bp.z - P.z); const m = this.sp(bp); const lab = d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${d.toFixed(0)} m`;
      if (m.vis) { c.beginPath(); c.moveTo(m.x, m.y - 10 * s); c.lineTo(m.x + 10 * s, m.y); c.lineTo(m.x, m.y + 10 * s); c.lineTo(m.x - 10 * s, m.y); c.closePath(); c.stroke(); c.fillText(lab, m.x, m.y + 22 * s); }
      else { let a = Math.atan2(-m.ny, m.nx); if (m.z > 1) a += Math.PI; const ex = cx + Math.cos(a) * R * 1.25, ey = cy + Math.sin(a) * R * 1.25; c.save(); c.translate(ex, ey); c.rotate(a); c.beginPath(); c.moveTo(14 * s, 0); c.lineTo(-6 * s, -9 * s); c.lineTo(-6 * s, 9 * s); c.closePath(); c.fill(); c.restore(); c.fillText(lab, ex, ey + 20 * s); } }
    // 隊友與目標
    c.font = `600 ${Math.round(12 * s)}px "Noto Sans TC", sans-serif`;
    for (const w of this.wing) { if (w.landed || !w.model.visible) continue; const m = this.sp(w.k.pos); const d = w.k.pos.distanceTo(P); if (m.vis && d > 60 && d < 15000) { c.fillStyle = w.d.color; c.fillText(`${w.d.call} ${d > 1000 ? (d / 1000).toFixed(1) + 'km' : d.toFixed(0) + 'm'}`, m.x, m.y - 16 * s); } }
    c.fillStyle = col;
    if (this.transport) { const m = this.sp(this.transport.k.pos); if (m.vis) { c.fillStyle = '#8fe9ff'; c.fillText('運輸機', m.x, m.y - 18 * s); c.fillStyle = col; } }
    const CB = this.combat; const wcol = { unknown: '#ffd84a', hostile: '#ff5a4f', drill: '#ff7b6b' }, wname = { unknown: '不明機', hostile: '敵機', drill: '假想敵' };
    for (const e of CB.enemies) { if (!e.alive || e.dead || e.out || !e.m.visible) continue; const m = this.sp(e.k.pos); const tg = e === CB.target; const ec = wcol[e.kind]; c.strokeStyle = ec; c.fillStyle = ec; const dist = e.k.pos.distanceTo(P);
      if (m.vis) { const sz = (tg ? 20 : 13) * s; if (tg) { c.lineWidth = 2.5 * s; c.beginPath(); c.moveTo(m.x, m.y - sz * 1.3); c.lineTo(m.x + sz * 1.3, m.y); c.lineTo(m.x, m.y + sz * 1.3); c.lineTo(m.x - sz * 1.3, m.y); c.closePath(); c.stroke(); } else c.strokeRect(m.x - sz, m.y - sz, sz * 2, sz * 2);
        if (tg && CB.weapon === 'msl' && CB.lockT > 0) { c.beginPath(); c.arc(m.x, m.y, sz * 1.8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, CB.lockT / 1.2)); c.stroke(); if (CB.locked) { c.font = `800 ${Math.round(15 * s)}px Rajdhani, sans-serif`; c.fillText('LOCK', m.x, m.y - sz * 2.2); } }
        c.font = `600 ${Math.round(12 * s)}px "Noto Sans TC", sans-serif`; c.fillText(`${tg ? '目標 ' : ''}${e.ace ? `王牌「${e.ace.name}」` : e.type === 'drone' ? (e.kind === 'unknown' ? '無人機' : '敵對無人機') : e.type === 'heli' ? '敵直升機' : wname[e.kind]} ${(dist / 1000).toFixed(1)}km${e.kind === 'unknown' && e.shadow > 0 ? `・伴飛 ${Math.min(15, e.shadow).toFixed(0)}/15 秒` : ''}`, m.x, m.y + sz * 1.3 + 14 * s); c.lineWidth = Math.max(1.5, 1.8 * s);
        if (tg && CB.weapon === 'gun' && dist < 1600 && e.kind !== 'unknown') { const lead = CB.leadPoint(P.clone().addScaledVector(fm.forward, 6), fm.vel, e.k.pos, e.k.vel) || e.k.pos; const lp = this.sp(lead); if (lp.vis) { c.beginPath(); c.arc(lp.x, lp.y, 12 * s, 0, 7); c.moveTo(lp.x - 4 * s, lp.y); c.lineTo(lp.x + 4 * s, lp.y); c.stroke(); } } }
      else if (tg) { let an = Math.atan2(-m.ny, m.nx); if (m.z > 1) an += Math.PI; const ex = cx + Math.cos(an) * R * 1.5, ey = cy + Math.sin(an) * R * 1.5; c.save(); c.translate(ex, ey); c.rotate(an); c.beginPath(); c.moveTo(18 * s, 0); c.lineTo(-8 * s, -12 * s); c.lineTo(-8 * s, 12 * s); c.closePath(); c.fill(); c.restore();
        c.font = `700 ${Math.round(13 * s)}px "Noto Sans TC", sans-serif`; c.fillText(`${e.ace ? `王牌「${e.ace.name}」` : e.type === 'drone' ? (e.kind === 'unknown' ? '無人機' : '敵對無人機') : e.type === 'heli' ? '敵直升機' : wname[e.kind]} ${(dist / 1000).toFixed(1)}km`, ex, ey + 24 * s); }
      c.strokeStyle = col; c.fillStyle = col; }
    for (const ms of CB.missiles) { if (ms.target !== 'player' || ms.decoy) continue; const d = ms.pos.distanceTo(P); if (d > 12000) continue; const m = this.sp(ms.pos); c.save(); c.strokeStyle = c.fillStyle = '#ff3b30'; c.lineWidth = 2.5 * s; c.font = `800 ${Math.round(14 * s)}px "Noto Sans TC", Rajdhani, sans-serif`; const lab = `飛彈 ${(d / 1000).toFixed(1)}km`;
      if (m.vis) { c.beginPath(); c.arc(m.x, m.y, 15 * s, 0, 7); c.moveTo(m.x - 24 * s, m.y); c.lineTo(m.x + 24 * s, m.y); c.moveTo(m.x, m.y - 24 * s); c.lineTo(m.x, m.y + 24 * s); c.stroke(); c.fillText(lab, m.x, m.y + 34 * s); }
      else { let an = Math.atan2(-m.ny, m.nx); if (m.z > 1) an += Math.PI; const ex = cx + Math.cos(an) * R * .78, ey = cy + Math.sin(an) * R * .78; c.translate(ex, ey); c.rotate(an); c.beginPath(); c.moveTo(22 * s, 0); c.lineTo(-10 * s, -14 * s); c.lineTo(-4 * s, 0); c.lineTo(-10 * s, 14 * s); c.closePath(); c.fill(); c.rotate(-an); c.fillText(lab, 0, 28 * s); }
      c.restore(); }
    { const im = CB.missiles.filter(x => x.target === 'player' && !x.decoy).sort((a, b) => a.pos.distanceTo(P) - b.pos.distanceTo(P))[0]; if (im && !fm.onGround) { const rel = im.pos.clone().sub(P), up = V(0, 1, 0).applyQuaternion(fm.q), rt = fm.forward.clone().cross(up).normalize(); const ang = Math.atan2(rel.dot(rt), rel.dot(fm.forward)); const clk = ((Math.round(ang / (Math.PI / 6)) % 12) + 12) % 12 || 12;
      c.save(); c.fillStyle = '#ff6b60'; c.font = `800 ${Math.round(16 * s)}px "Noto Sans TC", sans-serif`; c.fillText(`飛彈來自 ${clk} 點鐘・${(im.pos.distanceTo(P) / 1000).toFixed(1)} 公里${im.notch > .3 ? `・側飛 ${Math.min(100, im.notch / (this.simple ? 1.3 : this.app.save.settings.easy ? 1.8 : 2.4) * 100).toFixed(0)}%` : ''}`, cx, cy + R + 78 * s);
      c.font = `600 ${Math.round(13 * s)}px "Noto Sans TC", sans-serif`; c.fillStyle = '#ffc2bd'; c.fillText('轉向讓飛彈在 3 或 9 點鐘（側飛）・接近時大 G 急轉・熱焰彈自動施放', cx, cy + R + 98 * s); c.restore(); } }
    if (CB.gunWarnT !== undefined && this.t - CB.gunWarnT < .7 && !fm.onGround) { const ge = CB.gunWarnE; c.save(); c.fillStyle = c.strokeStyle = '#ff3b30'; c.globalAlpha = .55 + .45 * Math.sin(this.t * 22); c.font = `900 ${Math.round(22 * s)}px "Noto Sans TC", sans-serif`; c.fillText('⚠ 敵機機槍射擊中！', cx, cy + R * .6);
      if (ge && !ge.dead) { const m = this.sp(ge.k.pos); if (m.vis) { c.lineWidth = 3 * s; c.beginPath(); c.arc(m.x, m.y, 28 * s, 0, 7); c.stroke(); } } c.restore(); }
    { const ace = CB.enemies.find(e => e.ace && !e.dead && !e.out); if (ace) { const bw = R * 1.6, bx = cx - bw / 2, by = H * .075, bh = 10 * s; c.save(); c.shadowBlur = 0; c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(bx, by, bw, bh); c.fillStyle = '#ff3b30'; c.fillRect(bx, by, bw * Math.max(0, ace.hp) / ace.hpMax, bh); c.strokeStyle = '#ff8a80'; c.lineWidth = 1.5; c.strokeRect(bx, by, bw, bh);
      c.fillStyle = '#ffffff'; c.shadowColor = 'rgba(90,0,0,1)'; c.shadowBlur = 6 * s; c.font = `800 ${Math.round(16 * s)}px "Noto Sans TC", sans-serif`; c.fillText(`☠ 敵方王牌「${ace.ace.name}」・${(ace.k.pos.distanceTo(P) / 1000).toFixed(1)} 公里`, cx, by - 12 * s); c.restore(); } }
    if (CB.target && ck && looking) { const cone = CB.weapon === 'msl' ? (this.simple ? 35 : this.app.save.settings.easy ? 25 : 18) : (this.simple ? 25 : this.app.save.settings.easy ? 14 : 9); const rr = Math.tan(Math.min(cone, 34) * D2R) / Math.tan(this.cam.fov * D2R / 2) * H / 2; c.beginPath(); c.arc(cx, cy, rr, 0, 7); c.setLineDash([4, 6]); c.stroke(); c.setLineDash([]); }
    // 武器面板
    { const wx = cx + R + 10 * s, wy = cy + 108 * s; c.textAlign = 'left'; c.font = `700 ${Math.round(15 * s)}px Rajdhani, "Noto Sans TC", sans-serif`;
      c.fillStyle = CB.weapon === 'gun' ? '#ffffff' : col; c.fillText(`${CB.weapon === 'gun' ? '▶ ' : '   '}機槍 ${CB.ammo}`, wx, wy); c.fillStyle = CB.weapon === 'msl' ? '#ffffff' : col; c.fillText(`${CB.weapon === 'msl' ? '▶ ' : '   '}飛彈 ${CB.msl}/${CB.mslMax}`, wx, wy + 20 * s);
      c.fillStyle = col; c.fillText(`   熱焰彈 ${CB.flares}`, wx, wy + 40 * s); c.fillStyle = CB.hp > 60 ? col : CB.hp > 30 ? '#ffd27a' : '#ff5a4f'; c.fillText(`   機體 ${Math.round(CB.hp)}%`, wx, wy + 60 * s); c.textAlign = 'center'; c.fillStyle = col; }
    if (CB.hitFlash > 0) { CB.hitFlash = Math.max(0, CB.hitFlash - .05); c.save(); c.shadowBlur = 0; c.fillStyle = `rgba(255,40,30,${CB.hitFlash * .22})`; c.fillRect(0, 0, W, H); c.restore(); }
    // 自動化狀態
    const auto = this.taxi ? (this.taxi.parked ? '已停妥' : this.taxi.mode === 'park' ? '自動滑行回停機坪' : '自動滑行到跑道') : this.gcas ? '自動防撞拉起' : this.autoTO ? '自動起飛' : this.shadowing ? '自動伴飛不明機' : this.chasing ? '自動追擊敵機' : this.autoLand ? (this.autoLand.lz ? `自動降落・臨時降落場・${{ cruise: '飛往降落場', join: '進場減速', final: '懸停降落' }[this.autoLand.phase] || ''}` : `自動返航降落・${this.autoLand.b.name.replace('基地', '')}・${(this.autoLand.heli ? { cruise: '飛回基地', join: '進場減速', final: '懸停降落' } : { cruise: '飛回基地', join: '飛往五邊進場點', down: '繞場：飛順風邊', turn: '迴轉對正跑道', orbit: '盤旋下降高度', final: '五邊下滑道' })[this.autoLand.phase] || '落地滑行'}${!this.fm.onGround && this.autoLand.dist ? `・${(this.autoLand.dist / 1000).toFixed(1)} km` : ''}`) : this.autoNav ? '自動飛往航點' : '';
    if (auto) { c.fillStyle = '#7fe3ff'; c.font = `800 ${Math.round(17 * s)}px "Noto Sans TC", sans-serif`; c.fillText(`◆ ${auto}`, cx, cy - R - 62 * s); c.fillStyle = col; }
    if (this.target && !this.chasing && this.simple && Math.floor(this.t * 2) % 2) { c.fillStyle = '#ffb3b3'; c.font = `700 ${Math.round(15 * s)}px "Noto Sans TC", sans-serif`; c.fillText('按住 E 自動追擊・空白鍵開火・R 切換機槍／飛彈', cx, cy + R + 56 * s); c.fillStyle = col; }
    c.font = `600 ${Math.round(14 * s)}px Rajdhani, "Noto Sans TC", sans-serif`;
    // 降落輔助（ILS）
    if (!fm.onGround && fm.gear && !this.heli) { let best = null, bd = 16000; for (const b of Object.values(BASES)) { for (const sg of [1, -1]) { const tx = b.x - b.fx * 1250 * sg, tz = b.z - b.fz * 1250 * sg; const d = Math.hypot(P.x - tx, P.z - tz); const along = -((P.x - tx) * b.fx + (P.z - tz) * b.fz) * sg; if (d < bd && along > 300) { bd = d; best = { b, sg, tx, tz, along, lat: ((P.x - tx) * b.rx + (P.z - tz) * b.rz) * sg }; } } }
      if (best) { const gs = best.b.elev + best.along * Math.tan(3 * D2R) + GEAR_H; const gdev = Math.max(-1, Math.min(1, (P.y - gs) / 60)), ldev = Math.max(-1, Math.min(1, best.lat / 150)); const bx = cx + R * .55, by = cy + R * .55, L = 40 * s;
        c.strokeRect(bx - L, by - L, L * 2, L * 2); c.beginPath(); c.moveTo(bx - L, by + gdev * L); c.lineTo(bx + L, by + gdev * L); c.moveTo(bx - ldev * L, by - L); c.lineTo(bx - ldev * L, by + L); c.stroke(); c.fillText(`ILS ${best.b.name.replace('基地', '')} ${(best.along / 1000).toFixed(1)}km`, bx, by + L + 14 * s); } }
    // 警告
    c.font = `800 ${Math.round(26 * s)}px "Noto Sans TC", Rajdhani, sans-serif`; const blink = (this.t * 3 | 0) % 2; const warn = [];
    if (fm.stall && !fm.onGround) warn.push('失速 STALL'); const tti = fm.vel.y < -15 ? agl / -fm.vel.y : 99; if (tti < 6 && agl < 1500 && !fm.onGround) warn.push('拉起 PULL UP');
    if (this.combat.warn > 0) warn.push('飛彈警告 MISSILE'); if (this.combat.hp < 35) warn.push(`機體受損 ${Math.round(this.combat.hp)}%`); if (fm.fuel / this.jet.fm.fuel < .15) warn.push('低油量 BINGO');
    if (warn.length && blink) { c.fillStyle = '#ff5a4f'; warn.forEach((w, i) => c.fillText(w, cx, cy - R * .55 + i * 32 * s)); }
    if (warn.length && blink && (warn[0].includes('STALL') || warn.some(w => w.includes('PULL'))) && this.t % .4 < .02) this.app.sound.tone(warn[0].includes('STALL') ? 520 : 760, .15, 'square', .05);
    if (fm.onGround && !this.over && fm.speed < 2 && this.t < 30) { c.fillStyle = '#fff'; c.font = `600 ${Math.round(16 * s)}px "Noto Sans TC", sans-serif`; c.fillText(this.heli ? (this.parkedMid ? '按 W 重新垂直起飛' : '按 W（或 ↑、手把左搖桿上推）垂直起飛，旋翼轉速到達後自動離地') : this.simple ? '按 W（或 ↑、Shift、手把 RT）自動起飛，飛機會自己加速並拉起' : '推油門（R / Shift / 手把 RT）開始滑跑，速度約 140 節時輕拉（S / 搖桿後拉）離地', cx, H * .8); }
  }
  ui(dt) {
    this.uiT = (this.uiT || 0) - dt; if (this.uiT > 0) return; this.uiT = .1; const $ = this.app.$; const fm = this.fm;
    $('#mTitle').textContent = this.m.title; $('#mObj').innerHTML = this.obj.map((o, i) => `<li class="${o.done ? 'done' : i === this.oi ? 'cur' : ''}">${esc(o.text)}</li>`).join('');
    $('#radioLog').innerHTML = this.radioLog.filter(r => this.t - r.t < 14).map(r => `<div><b style="color:${r.color}">${esc(r.who)}</b>${esc(r.text)}</div>`).join('');
    $('#wingList').innerHTML = this.wing.map(w => `<div><i style="background:${w.d.color}"></i><b>${esc(w.d.call)}</b><span>${esc(w.status)}</span><small>${COMMANDS[w.cmd]}</small></div>`).join('') + [...this.remotes.values()].map(r => `<div><i style="background:#9dffb0"></i><b>${esc(r.call || '隊員')}</b><span>${r.crashed ? '已彈射' : r.onGround ? '地面' : `${Math.round(r.pos.distanceTo(this.fm.pos) / 100) / 10} km`}</span><small>玩家</small></div>`).join('') || '<div class="muted">單機任務</div>';
    const cb = (this.wing.length ? COMMANDS.map((c, i) => `<span data-i="${i}" class="${i === this.cmd || (i === 4 && this.autoLand) ? 'on' : ''}">${i + 1} ${i === 4 ? '返回基地（全隊）' : c}</span>`).join('') : `<span data-i="rtb" class="${this.autoLand ? 'on' : ''}">L 自動返回基地</span>`); if (cb !== this.cbHTML) { this.cbHTML = cb; $('#cmdBar').innerHTML = cb; }
    $('#flightHint').style.opacity = this.helpT > 0 ? 1 : 0;
    $('#viewTag').textContent = VIEWN[this.mode] + '・C 切換・滾輪縮放';
    this.drawRadar();
    const cp = this.cockpit.userData; if (this.mode === 'cockpit') { cp.rt.needsUpdate = true; const g = cp.pc.getContext('2d'); g.fillStyle = '#031208'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#7dffb0'; g.font = 'bold 20px Rajdhani, sans-serif';
      [['ENG', `${Math.round(fm.throttle * 100)}%${fm.throttle > .9 ? ' AB' : ''}`], ['FUEL', `${Math.round(fm.fuel)}`], ['GEAR', fm.gear ? 'DOWN' : 'UP'], ['G', fm.g.toFixed(1)], ['ALT', `${Math.round(fm.pos.y * FT)}`], ['TIME', `${(this.flyT / 60 | 0)}:${String(this.flyT % 60 | 0).padStart(2, '0')}`]].forEach(([k, v], i) => { g.fillText(k, 20, 40 + i * 36); g.fillText(v, 120, 40 + i * 36); }); cp.pt.needsUpdate = true; }
  }
  drawRadar() {
    const cv = this.app.radar, g = cv.getContext('2d'), N = cv.width, c = N / 2, fm = this.fm; const range = this.app.radarRange || 40000, k = (N * .46) / range; const att = fm.attitude(), h = att.hdg * D2R;
    const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h); const tr = (x, z) => { const dx = x - fm.pos.x, dz = z - fm.pos.z; return [c + (dx * rx + dz * rz) * k, c - (dx * fx + dz * fz) * k]; };
    g.fillStyle = 'rgba(3,14,10,.92)'; g.fillRect(0, 0, N, N); g.save(); g.beginPath(); g.arc(c, c, N * .48, 0, 7); g.clip();
    g.strokeStyle = 'rgba(90,255,160,.18)'; g.lineWidth = 1; for (let r = 1; r <= 3; r++) { g.beginPath(); g.arc(c, c, N * .46 * r / 3, 0, 7); g.stroke(); }
    g.strokeStyle = 'rgba(160,220,190,.55)'; g.lineWidth = 1.4; for (const P of this.world.coast) { g.beginPath(); for (let i = 0; i < P.length; i += 2) { const [x, y] = tr(P[i], P[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke(); }
    g.fillStyle = '#9fd3ff'; g.font = `${N * .05}px "Noto Sans TC"`; g.textAlign = 'center';
    for (const b of Object.values(BASES)) { const [x, y] = tr(b.x, b.z); g.fillRect(x - 3, y - 3, 6, 6); if (range <= 40000) g.fillText(b.name.replace('基地', ''), x, y - 8); }
    if (this.bp) { const [x, y] = tr(this.bp.x, this.bp.z); g.strokeStyle = '#5dd6ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 7, y); g.lineTo(x, y + 7); g.lineTo(x - 7, y); g.closePath(); g.stroke(); }
    const dot = (p, col, r = 4) => { const [x, y] = tr(p.x, p.z); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    for (const o of this.obj) if (o.ships && !o.done) for (const s of o.ships) dot(s.g.position, s.id ? '#6b7d6f' : '#ffe08a', 3.5);
    if (this.rescue) { const o = this.obj.find(q => q.k === 'search'); if (o && o.found) dot(this.rescue, '#ff9a4a', 5); }
    for (const w of this.wing) if (!w.landed) dot(w.k.pos, w.d.color, 3.5);
    if (this.transport) dot(this.transport.k.pos, '#8fe9ff', 5); for (const e of this.combat.enemies) if (e.alive && !e.out && !e.dead && e.m.visible) dot(e.k.pos, e.kind === 'unknown' ? '#ffd84a' : '#ff5a5a', 4.5); for (const al of this.combat.brain.allies) if (!al.dead && !al.out) dot(al.k.pos, '#7fd8ff', 4); for (const rp of this.remotes.values()) if (!rp.crashed) dot(rp.pos, '#9dffb0', 5); for (const mm of this.combat.missiles) dot(mm.pos, mm.owner === 'enemy' ? '#ff9d9d' : '#ffffff', 2.2);
    g.restore(); g.fillStyle = '#7dffb0'; g.beginPath(); g.moveTo(c, c - 8); g.lineTo(c - 6, c + 6); g.lineTo(c + 6, c + 6); g.closePath(); g.fill();
    g.font = `bold ${N * .055}px Rajdhani`; g.textAlign = 'left'; g.fillText(`${range / 1000} km`, 8, N - 8); g.textAlign = 'right'; g.fillText(`HDG ${String(Math.round(att.hdg)).padStart(3, '0')}`, N - 8, 16);
  }
}
installMP(Flight);
export function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
