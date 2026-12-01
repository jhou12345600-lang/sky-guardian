import * as THREE from 'three';
import { roundelTex } from './world.js';

// ---------- 幾何小工具 ----------
function lathe(profile, sx = 1, sy = 1, seg = 28) { const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, -z)), seg); g.rotateX(-Math.PI / 2); g.scale(sx, sy, 1); return g; }
function planform(pts, th, y = 0) { const s = new THREE.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, z) : s.moveTo(x, z));
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: th * .45, bevelSize: Math.min(th * .45, .06), bevelSegments: 1 }); g.rotateX(Math.PI / 2); g.translate(0, th / 2 + y, 0); return g; }
const mirror = pts => pts.concat(pts.slice().reverse().map(([x, z]) => [-x, z]));
function fin(pts, th, x = 0) { const s = new THREE.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(-z, y) : s.moveTo(-z, y));
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: th * .4, bevelSize: .04, bevelSegments: 1 }); g.rotateY(Math.PI / 2); g.translate(x - th / 2, 0, 0); return g; }
function camoTex(c1, c2, c3, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = c1; g.fillRect(0, 0, 512, 512);
  let s = seed * 9301; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) { g.fillStyle = i % 3 ? c2 : c3; g.beginPath(); const x = rnd() * 512, y = rnd() * 512; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, r = 40 + rnd() * 70; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }
  g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1; for (let i = 0; i < 40; i++) { g.beginPath(); const y = rnd() * 512; g.moveTo(0, y); g.lineTo(512, y + (rnd() - .5) * 8); g.stroke(); const x = rnd() * 512; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  const img = g.getImageData(0, 0, 512, 512); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - .5) * 10; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function textTex(txt, color = '#1b2530') { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = color; g.font = 'bold 84px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 68); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

const SHARED = {};
function shared() {
  if (SHARED.ok) return SHARED; SHARED.ok = true;
  SHARED.dark = new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: .5, metalness: .7 });
  SHARED.black = new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: .9 });
  SHARED.tire = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: .95 });
  SHARED.strut = new THREE.MeshStandardMaterial({ color: 0xcfd3d6, roughness: .4, metalness: .8 });
  SHARED.roundel = new THREE.MeshStandardMaterial({ map: roundelTex(), transparent: true, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 });
  SHARED.flameO = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  SHARED.flameI = new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false });
  SHARED.navR = new THREE.MeshBasicMaterial({ color: 0xff2020 }); SHARED.navG = new THREE.MeshBasicMaterial({ color: 0x20ff40 }); SHARED.navW = new THREE.MeshBasicMaterial({ color: 0xffffff });
  SHARED.pilot = new THREE.MeshStandardMaterial({ color: 0x3d4a35, roughness: .8 }); SHARED.helmet = new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: .4 });
  return SHARED;
}
const LIVERY = {
  f16: ['#7f8890', '#727c85', '#8a939a'], m2000: ['#8d99a6', '#7d8b9b', '#96a2ae'], idf: ['#8a9095', '#7a8187', '#6f7880'],
  aggr: ['#b9a27c', '#7a6a4c', '#5c6b4a'], enemy: ['#4d5258', '#3c4147', '#5b6168'], trans: ['#7f878c', '#757d82', '#8a9296']
};
const GEOM = {
  f16: { fus: [[0, -7.6], [.18, -7.2], [.38, -6.4], [.55, -5.3], [.68, -4.2], [.78, -3], [.85, -1.5], [.85, 1.5], [.78, 3.5], [.66, 5.6], [.55, 6.9], [.5, 7.3]], fsx: .95,
    canopy: [0, .62, -3.6, .55, 1, .75, 2.6, 0x6b5a2e], wing: mirror([[.8, -1], [4.6, 2.2], [4.6, 3], [.8, 3.6]]), wy: 0, lerx: mirror([[.55, -4.6], [1.1, -1.2]]),
    stab: mirror([[.6, 4.8], [2.9, 6.4], [2.9, 7.1], [.6, 7.2]]), sy: -.1, vfin: [[3.4, .6], [6.2, 3.6], [7, 3.6], [7.3, .6]], noz: [[0, 7.6, .5]], tips: 4.75, tipZ: [1.4, 3.6],
    intake: [0, -.72, -1.2, 1.25, .7, 3.6], gear: { nose: -4.6, main: .9, track: 1.2 } },
  m2000: { fus: [[0, -7.6], [.2, -7], [.42, -6.1], [.6, -5], [.72, -3.8], [.8, -2.2], [.85, 0], [.82, 3], [.7, 5.6], [.6, 6.6]], fsx: .9,
    canopy: [0, .6, -3.2, .5, 1, .8, 2.4, 0x3a4a55], wing: mirror([[.8, -2.2], [4.55, 4.9], [4.55, 5.4], [.8, 6]]), wy: -.25, lerx: null,
    canard: [[1.2, -2.3], [1.75, -1.1], [1.25, -.8]], stab: null, vfin: [[2.6, .6], [5.6, 4.1], [6.4, 4.1], [6.7, .6]], noz: [[0, 6.9, .48]], tips: 0,
    sideIntake: [.95, .05, -.8, .45, 3.8], probe: true, gear: { nose: -4.3, main: 1.6, track: 1.5 } },
  idf: { fus: [[0, -7.1], [.2, -6.7], [.4, -5.9], [.58, -4.9], [.7, -3.8], [.8, -2.6], [.95, -1], [1.05, 1.5], [1, 4.5], [.95, 6.2], [.9, 6.9]], fsx: 1.18,
    canopy: [0, .68, -3.4, .5, 1, .8, 2.5, 0x3a4048], wing: mirror([[1, -.8], [4.3, 1.8], [4.3, 2.8], [1, 3.4]]), wy: 0, lerx: mirror([[.7, -3.8], [1.45, -.8]]),
    stab: mirror([[.9, 4.3], [3, 5.9], [3, 6.6], [.9, 6.8]]), sy: -.1, vfin: [[3, .8], [5.8, 3.5], [6.6, 3.5], [6.9, .8]], noz: [[-.5, 7.2, .4], [.5, 7.2, .4]], tips: 4.45, tipZ: [.9, 2.9],
    boxIntake: [1.2, -.3, -.4, .62, .9, 3.6], gear: { nose: -4.3, main: 1.2, track: 1.4 } },
};
export const GEAR_H = 1.95;

export function buildJet(type, opt = {}) {
  const S = shared(); const G = GEOM[type === 'aggr' ? 'f16' : type === 'enemy' ? 'idf' : type]; const L = LIVERY[type] || LIVERY.f16;
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshStandardMaterial({ map: camoTex(...L, type.length * 7 + (opt.seed || 1)), roughness: .55, metalness: .35 });
  const add = (geo, mat = paint, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; body.add(m); return m; };
  add(lathe(G.fus, G.fsx, 1));
  const [cx, cy, cz, cr, ax, ay, az, ccol] = G.canopy;
  const canMat = new THREE.MeshStandardMaterial({ color: ccol, roughness: .05, metalness: .9, transparent: true, opacity: .72 });
  const can = add(new THREE.SphereGeometry(cr, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), canMat, false); can.scale.set(ax, ay, az); can.position.set(cx, cy - .1, cz);
  const pilot = new THREE.Group(); const hel = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), S.helmet); hel.position.y = .42; const tor = new THREE.Mesh(new THREE.BoxGeometry(.42, .5, .3), S.pilot); tor.position.y = .05; pilot.add(hel, tor); pilot.position.set(0, cy - .2, cz + .35); body.add(pilot);
  add(planform(G.wing, .16, G.wy));
  if (G.lerx) add(planform(G.lerx, .08, .05));
  if (G.stab) add(planform(G.stab, .1, G.sy));
  if (G.canard) { add(planform(G.canard, .06, .3)); add(planform(G.canard.map(([x, z]) => [-x, z]), .06, .3)); }
  add(fin(G.vfin, .16, 0));
  if (type === 'f16' || type === 'aggr') { add(fin([[4, -.5], [5, -1.05], [5.6, -1.05], [5.6, -.5]], .08, .55)); add(fin([[4, -.5], [5, -1.05], [5.6, -1.05], [5.6, -.5]], .08, -.55)); }
  if (G.intake) { const [x, y, z, w, h, l] = G.intake; const b = add(new THREE.BoxGeometry(w, h, l)); b.position.set(x, y, z); const m = add(new THREE.PlaneGeometry(w * .86, h * .8), S.black, false); m.position.set(x, y, z - l / 2 - .01); m.rotation.y = Math.PI; }
  if (G.sideIntake) { const [x, y, z, r, l] = G.sideIntake; for (const s of [-1, 1]) { const c = add(new THREE.CylinderGeometry(r, r * 1.1, l, 14, 1, false, 0, Math.PI)); c.rotation.x = Math.PI / 2; c.rotation.y = s * Math.PI / 2; c.position.set(s * x * .82, y, z); } }
  if (G.boxIntake) { const [x, y, z, w, h, l] = G.boxIntake; for (const s of [-1, 1]) { const b = add(new THREE.BoxGeometry(w, h, l)); b.position.set(s * x, y, z); const m = add(new THREE.PlaneGeometry(w * .8, h * .8), S.black, false); m.position.set(s * x, y, z - l / 2 - .01); m.rotation.y = Math.PI; } }
  if (G.probe) { const p = add(new THREE.CylinderGeometry(.05, .06, 1.6, 6), S.strut); p.rotation.x = Math.PI / 2 - .12; p.position.set(.32, .45, -5.9); }
  if (G.tips) for (const s of [-1, 1]) { const r = add(new THREE.CylinderGeometry(.08, .08, G.tipZ[1] - G.tipZ[0], 8), S.strut); r.rotation.x = Math.PI / 2; r.position.set(s * G.tips, .02, (G.tipZ[0] + G.tipZ[1]) / 2);
    const pod = add(new THREE.CylinderGeometry(.1, .1, 2.6, 10), S.strut); pod.rotation.x = Math.PI / 2; pod.position.set(s * (G.tips + .12), -.08, (G.tipZ[0] + G.tipZ[1]) / 2 - .4);
    const nc = add(new THREE.ConeGeometry(.1, .4, 10), S.strut); nc.rotation.x = -Math.PI / 2; nc.position.set(s * (G.tips + .12), -.08, (G.tipZ[0] + G.tipZ[1]) / 2 - 1.9); }
  const flames = [];
  for (const [nx, nz, nr] of G.noz) {
    const n = add(new THREE.CylinderGeometry(nr * .92, nr, 1.1, 18, 1, true), S.dark); n.rotation.x = Math.PI / 2; n.position.set(nx, 0, nz - .3);
    const inner = add(new THREE.CircleGeometry(nr * .85, 16), S.black, false); inner.position.set(nx, 0, nz - .6); inner.rotation.y = Math.PI;
    const fo = new THREE.Mesh(new THREE.ConeGeometry(nr * .8, 4.5, 16, 1, true), S.flameO.clone()); fo.rotation.x = Math.PI / 2; fo.position.set(nx, 0, nz + 2.1);
    const fi = new THREE.Mesh(new THREE.ConeGeometry(nr * .5, 2.4, 12), S.flameI.clone()); fi.rotation.x = Math.PI / 2; fi.position.set(nx, 0, nz + 1.1);
    fo.visible = fi.visible = false; body.add(fo, fi); flames.push(fo, fi);
  }
  // 徽章與機號
  const wingY = G.wy + .17; const spanR = type === 'm2000' ? 2.9 : 3.1;
  if (!opt.noRoundel) for (const s of [-1, 1]) { const r = add(new THREE.PlaneGeometry(1.1, 1.1), S.roundel, false); r.rotation.x = -Math.PI / 2; r.position.set(s * spanR, wingY, type === 'm2000' ? 3.6 : 2.4); }
  const numMat = new THREE.MeshStandardMaterial({ map: textTex(opt.serial || ''), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
  const fz = (G.vfin[1][0] + G.vfin[2][0]) / 2 + .1, fy = G.vfin[1][1] * .62;
  for (const s of [-1, 1]) { const t = add(new THREE.PlaneGeometry(1.4, .7), numMat, false); t.position.set(s * .11, fy, fz); t.rotation.y = s * Math.PI / 2; if (!opt.noRoundel) { const r = add(new THREE.PlaneGeometry(.8, .8), S.roundel, false); r.position.set(s * (G.fsx * .62), .1, -1.5); r.rotation.y = s * Math.PI / 2; } }
  // 導航燈
  const nav = []; const wt = G.tips || 4.5, wz = G.wing[1][1] + .3;
  for (const [x, m] of [[-wt, S.navR], [wt, S.navG]]) { const l = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), m); l.position.set(x, G.wy + .05, wz); body.add(l); nav.push(l); }
  const st = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), S.navW); st.position.set(0, G.vfin[1][1] + .05, G.vfin[2][0]); body.add(st);
  // 起落架
  const gear = new THREE.Group(); body.add(gear);
  const leg = (x, z, h) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, h, 8), S.strut); s.position.set(x, -h / 2 - .3, z); gear.add(s);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .25, 16), S.tire); w.rotation.z = Math.PI / 2; w.position.set(x, -GEAR_H + .34, z); w.castShadow = true; gear.add(w); };
  leg(0, G.gear.nose, GEAR_H - .6); leg(-G.gear.track, G.gear.main, GEAR_H - .6); leg(G.gear.track, G.gear.main, GEAR_H - .6);
  // 雷達罩深色
  const nose = add(lathe([[0, -7.62], [.18, -7.22], [.36, -6.5], [.4, -6.2]].map(([r, z]) => [r * 1.01, z + (G.fus[0][1] + 7.6)]), G.fsx * 1.01, 1.01, 20), new THREE.MeshStandardMaterial({ color: 0x5c646b, roughness: .5, metalness: .2 }), false);
  root.userData = { gear, flames, canopy: can, pilot, nav, strobe: st, type };
  return root;
}
export function buildTransport() {
  const S = shared(); const root = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ map: camoTex(...LIVERY.trans, 5), roughness: .6, metalness: .25 });
  const add = (g, mat = m) => { const x = new THREE.Mesh(g, mat); x.castShadow = true; root.add(x); return x; };
  add(lathe([[0, -15], [1.2, -14], [2, -12], [2.1, -8], [2.1, 6], [1.6, 11], [.6, 14.5], [.3, 15]], 1, 1.05));
  add(planform(mirror([[1, -2], [20, -.6], [20, 1.4], [1, 2.5]]), .4, 1.9));
  add(planform(mirror([[.5, 10.5], [7, 12.5], [7, 13.8], [.5, 14.5]]), .2, 1.3));
  add(fin([[8.5, 1.8], [12.5, 8.5], [14.3, 8.5], [14.8, 1.8]], .3));
  for (const x of [-11, -5.5, 5.5, 11]) { const n = add(new THREE.CylinderGeometry(.6, .5, 4.2, 12)); n.rotation.x = Math.PI / 2; n.position.set(x, 1.7, -2.2);
    const p = new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), new THREE.MeshBasicMaterial({ color: 0x222, transparent: true, opacity: .25, side: THREE.DoubleSide })); p.position.set(x, 1.7, -4.4); root.add(p); }
  root.userData = { gear: new THREE.Group(), flames: [], nav: [] }; root.scale.setScalar(1); return root;
}

// ---------- 飛行物理（玩家）----------
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, -1);
export class FlightModel {
  constructor(spec, easy = true) {
    this.s = spec; this.easy = easy; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.q = new THREE.Quaternion();
    this.throttle = 0; this.gear = true; this.brake = false; this.fuel = spec.fuel; this.onGround = true; this.crashed = null; this.g = 1; this.alpha = 0; this.stall = false;
    this.K = 9.81 / (spec.stall * spec.stall * .3 * .85); this.cd0 = spec.thrustAB / (spec.vmax * spec.vmax); this.maxGseen = 1; this.events = [];
  }
  place(x, y, z, hdgDeg, speed = 0) { this.pos.set(x, y, z); _e.set(0, -hdgDeg * Math.PI / 180, 0, 'YXZ'); this.q.setFromEuler(_e); this.vel.set(0, 0, -speed).applyQuaternion(this.q); this.onGround = speed < 1; }
  get speed() { return this.vel.length(); }
  get forward() { return _f.copy(AZ).applyQuaternion(this.q); }
  attitude() { _e.setFromQuaternion(this.q, 'YXZ'); return { pitch: _e.x, roll: _e.z, hdg: ((-_e.y * 180 / Math.PI) % 360 + 360) % 360 }; }
  thrust(t) { const s = this.s; let a = t <= .9 ? s.thrustMil * t / .9 : s.thrustMil + (s.thrustAB - s.thrustMil) * (t - .9) / .1; return this.fuel > 0 ? a : 0; }
  step(dt, inp, world, turb = 0) {
    const s = this.s; const spd = this.vel.length(); const rho = Math.exp(-Math.max(0, this.pos.y) / 9000);
    const f = _f.copy(AZ).applyQuaternion(this.q), u = _u.set(0, 1, 0).applyQuaternion(this.q), r = _r.set(1, 0, 0).applyQuaternion(this.q);
    // 機體座標速度
    const vb = _v.copy(this.vel).applyQuaternion(_q.copy(this.q).invert());
    const alpha = spd > 5 ? Math.atan2(-vb.y, -vb.z) : 0, beta = spd > 5 ? Math.atan2(vb.x, -vb.z) : 0; this.alpha = alpha;
    const aS = .3; const eff = Math.min(1, Math.max(.06, (spd * Math.sqrt(rho) - 20) / 95)) * (1 - .25 * Math.min(1, Math.max(0, (spd - 380) / 250)));
    // 操縱
    let pitchIn = inp.pitch, rollIn = inp.roll, yawIn = inp.yaw;
    if (this.easy && !this.onGround && alpha > aS * .85 && pitchIn > 0) pitchIn *= Math.max(0, 1 - (alpha - aS * .85) / (aS * .15));
    const gLim = s.maxG * 9.81 / Math.max(spd, 25);
    let pr = pitchIn * Math.min(s.pitch * (.35 + .65 * eff), gLim * (this.easy ? 1 : 1.25));
    if (this.simple && !this.onGround) { const pa = this.attitude().pitch; if ((pa > 1.15 && pitchIn > 0) || (pa < -1.15 && pitchIn < 0)) pitchIn = 0; pr = pitchIn * Math.min(s.pitch * (.35 + .65 * eff), gLim); }
    let rr = rollIn * s.roll * eff, yr = -yawIn * s.yaw * eff;
    if (this.simple && !this.onGround) { const bank = this.attitude().roll; rr = s.roll * eff * Math.max(-1, Math.min(1, (bank + rollIn * 1.22) * 2.2)); } // 簡易：搖桿＝目標坡度
    if (!this.onGround) {
      yr += -beta * 2.2 * eff * (this.easy ? 2 : 1);
      if (Math.abs(inp.pitch) < .05) { // 線傳飛控：桿置中時維持航跡（約 1G）
        const gam = Math.asin(Math.max(-1, Math.min(1, this.vel.y / Math.max(spd, 1)))); const bank = this.attitude().roll;
        const n = Math.cos(gam) / Math.max(this.simple ? .3 : .5, Math.cos(bank)); const aReq = n * 9.81 / Math.max(1, this.K * rho * spd * spd);
        pr += Math.max(-.5, Math.min(.5, (Math.min(aReq, aS * .95) - alpha) * 3)) * eff;
      } else pr += -(alpha - .04) * .3 * eff;
      this.stall = alpha > aS || (spd < s.stall * .92 && !this.onGround);
      if (alpha > aS) pr -= 1.1 * (alpha - aS + .05) * 4;
      if (this.easy && !this.simple && Math.abs(rollIn) < .05) { const roll = this.attitude().roll; if (Math.abs(roll) < .6) rr += -roll * .9; }
      if (turb) { pr += (Math.random() - .5) * turb * .6; rr += (Math.random() - .5) * turb * 1.2; }
    } else this.stall = false;
    _q.setFromAxisAngle(AX, pr * dt); this.q.multiply(_q); _q.setFromAxisAngle(AZ, rr * dt); this.q.multiply(_q); _q.setFromAxisAngle(AY, yr * dt); this.q.multiply(_q); this.q.normalize();
    // 氣動力
    const vdir = spd > 1 ? this.vel.clone().divideScalar(spd) : f.clone();
    let CL = Math.abs(alpha) < aS ? alpha : Math.sign(alpha) * aS * Math.max(.25, 1 - (Math.abs(alpha) - aS) * 3);
    let lift = this.K * rho * spd * spd * CL; const lCap = s.maxG * 9.81 * (this.easy ? 1 : 1.3); lift = Math.max(-lCap * .5, Math.min(lCap, lift));
    const ldir = u.clone().addScaledVector(vdir, -u.dot(vdir)); if (ldir.lengthSq() > 1e-6) ldir.normalize();
    const T = this.thrust(this.throttle) * Math.pow(rho, 1.1 - s.altPerf * .5);
    let drag = rho * spd * spd * this.cd0 + Math.abs(lift * alpha) * .85 * (s.deltaBleed || 1) + (this.gear ? spd * spd * 1.2e-4 : 0) + (inp.airbrake ? spd * spd * 3e-4 : 0);
    const acc = new THREE.Vector3().addScaledVector(f, T).addScaledVector(ldir, lift).addScaledVector(vdir, -drag).addScaledVector(r, -beta * spd * spd * 4e-4);
    acc.y -= 9.81;
    if (turb) acc.add(new THREE.Vector3((Math.random() - .5) * turb * 6, (Math.random() - .5) * turb * 9, (Math.random() - .5) * turb * 6));
    this.g = this.onGround ? 1 : (lift * ldir.dot(u)) / 9.81 + u.y * 0; this.maxGseen = Math.max(this.maxGseen, this.g);
    // 燃油
    this.fuel = Math.max(0, this.fuel - dt * (this.throttle > .9 ? s.burnAB : s.burnMil * (.25 + this.throttle * .75)));
    this.vel.addScaledVector(acc, dt);
    // 地面
    const gnd = world.groundAt(this.pos.x, this.pos.z); const contact = this.gear ? GEAR_H : .9;
    if (this.onGround) {
      const fwd = new THREE.Vector3(f.x, 0, f.z).normalize(); let v = this.vel.dot(fwd);
      const fr = (gnd.surface === 'grass' || gnd.surface === 'ground' ? 1.6 : .35) + (inp.brake ? 7 : 0); v = v > 0 ? Math.max(0, v - fr * dt) : Math.min(0, v + fr * dt);
      const vy = Math.max(0, this.vel.y); this.vel.copy(fwd).multiplyScalar(v); this.vel.y = vy;
      _e.setFromQuaternion(this.q, 'YXZ'); _e.z = 0; _e.y += -(inp.yaw || inp.roll * .8) * .55 * Math.max(.12, 1 - v / 90) * dt * (v > 1 ? 1 : 0);
      const rot = v > s.stall * .78; _e.x = Math.max(0, Math.min(rot ? .26 : 0, _e.x)); if (!rot) _e.x = Math.max(0, _e.x - dt * .4); this.q.setFromEuler(_e);
      if (gnd.surface === 'water') this.crash('落海');
    }
    this.pos.addScaledVector(this.vel, dt);
    const g2 = world.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y < g2.h + contact) {
      if (!this.onGround) this.touchdown(g2, contact); else this.pos.y = g2.h + contact;
    } else if (this.onGround && this.pos.y > g2.h + contact + .3) { this.onGround = false; this.events.push({ t: 'liftoff' }); }
    if (this.onGround && g2.surface === 'ground' && this.speed > 15) this.crash('衝出跑道');
  }
  touchdown(g, contact) {
    const vs = -this.vel.y, a = this.attitude(); const lim = this.easy ? 6.5 : 4;
    const ok = this.gear && g.surface !== 'water' && vs < lim && Math.abs(a.roll) < .25 && a.pitch > -.06 && a.pitch < .3;
    if (!ok || g.surface === 'ground' && this.speed > 20) { this.crash(g.surface === 'water' ? '墜海' : !this.gear ? '未放起落架' : vs >= lim ? '重落地' : '姿態異常觸地'); this.pos.y = g.h + .5; return; }
    this.onGround = true; this.pos.y = g.h + contact; this.vel.y = 0;
    this.events.push({ t: 'touchdown', vs, surface: g.surface, base: g.base, off: g.v || 0, u: g.u || 0 });
  }
  crash(why) { if (!this.crashed) { this.crashed = why; this.vel.multiplyScalar(0); this.events.push({ t: 'crash', why }); } }
}

// ---------- AI 機（運動學）----------
export class KinAircraft {
  constructor(model, speed = 200) { this.m = model; this.pos = model.position; this.vel = new THREE.Vector3(0, 0, -speed); this.up = new THREE.Vector3(0, 1, 0); this.q = model.quaternion; this.thr = .7; this.ground = false; this.alive = true; }
  steer(target, tSpeed, dt, maxG = 6, world) {
    const d = target.clone().sub(this.pos); const L = d.length(); if (L < 1) return; this.steerVel(d.multiplyScalar(tSpeed / L), dt, maxG, world);
  }
  steerVel(dv, dt, maxG = 6, world) {
    const spd = Math.max(40, this.vel.length()); const tSpeed = Math.min(430, Math.max(70, dv.length())); const ns = spd + Math.max(-10, Math.min(8, tSpeed - spd)) * dt;
    this.thr = tSpeed > spd + 5 ? 1 : tSpeed < spd - 5 ? .35 : .72;
    const want = dv.clone(); if (want.lengthSq() < 1e-6) want.copy(this.vel); want.normalize();
    if (world) { const ahead = this.pos.clone().addScaledVector(this.vel, 8); const gh = Math.max(world.heightAt(ahead.x, ahead.z), world.heightAt(this.pos.x, this.pos.z), 0);
      if (this.pos.y < gh + 220) { want.y = Math.max(want.y, .35); want.normalize(); } }
    const vdir = this.vel.clone().normalize(); const ang = Math.acos(Math.max(-1, Math.min(1, vdir.dot(want)))); const wmax = maxG * 9.81 / ns; const k = ang > 1e-4 ? Math.min(1, wmax * dt / ang) : 1;
    const nd = vdir.clone().lerp(want, k).normalize(); if (nd.y > .75) { nd.y = .75; nd.normalize(); } if (nd.y < -.65) { nd.y = -.65; nd.normalize(); }
    const acc = nd.clone().multiplyScalar(ns).sub(this.vel).divideScalar(Math.max(dt, 1e-3));
    this.vel.copy(nd).multiplyScalar(ns); this.pos.addScaledVector(this.vel, dt); this.orient(acc, dt);
  }
  orient(acc, dt) {
    const f = this.vel.clone().normalize(); const lift = acc.clone().add(new THREE.Vector3(0, 9.81, 0)); lift.addScaledVector(f, -lift.dot(f));
    if (lift.lengthSq() < 1e-3) lift.set(0, 1, 0); lift.normalize(); this.up.lerp(lift, Math.min(1, dt * 3)).normalize();
    const z = f.clone().negate(), x = this.up.clone().cross(z).normalize(), y = z.clone().cross(x); const m = new THREE.Matrix4().makeBasis(x, y, z); this.q.setFromRotationMatrix(m);
  }
}
