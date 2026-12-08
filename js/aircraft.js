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
  f16: ['#7f8890', '#727c85', '#8a939a'], f16b70: ['#6c757c', '#626a71', '#788188'], f5: ['#8f9aa3', '#7e8a94', '#9aa5ad'], t5: ['#bfc5ca', '#b1b8be', '#cbd0d4'], m2000: ['#8d99a6', '#7d8b9b', '#96a2ae'], idf: ['#8a9095', '#7a8187', '#6f7880'],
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
  f5: { fus: [[0, -7.9], [.14, -7.4], [.3, -6.5], [.44, -5.4], [.56, -4.2], [.66, -2.9], [.74, -1.2], [.76, 1.5], [.72, 4], [.66, 5.8], [.6, 6.6]], fsx: 1.05,
    canopy: [0, .6, -3.5, .48, 1, .75, 2.2, 0x3a4048], wing: mirror([[.7, -.5], [4.05, 1.6], [4.05, 2.15], [.7, 3.1]]), wy: -.12, lerx: mirror([[.55, -3.6], [.95, -.6]]),
    stab: mirror([[.6, 4.7], [2.5, 5.8], [2.5, 6.3], [.6, 6.5]]), sy: -.05, vfin: [[3.1, .6], [5.3, 3.1], [6, 3.1], [6.4, .6]], noz: [[-.36, 6.8, .33], [.36, 6.8, .33]], tips: 4.15, tipZ: [.6, 2.6],
    sideIntake: [.82, .02, -1.2, .36, 2.6], gear: { nose: -4.6, main: 1.3, track: 1.25 } },
  t5: { fus: [[0, -6.9], [.2, -6.5], [.4, -5.8], [.58, -4.9], [.7, -3.8], [.8, -2.6], [.92, -1], [1, 1.5], [.95, 4.3], [.9, 6], [.85, 6.7]], fsx: 1.12,
    canopy: [0, .72, -2.7, .5, 1, .85, 3.4, 0x3a4048], wing: mirror([[1, -.6], [4.4, 1.9], [4.4, 2.8], [1, 3.3]]), wy: 0, lerx: mirror([[.7, -3.5], [1.4, -.6]]),
    stab: mirror([[.9, 4.2], [2.9, 5.7], [2.9, 6.3], [.9, 6.5]]), sy: -.1, vfin: [[2.9, .8], [5.6, 3.4], [6.4, 3.4], [6.7, .8]], noz: [[-.48, 7, .37], [.48, 7, .37]], tips: 4.5, tipZ: [1, 2.8],
    boxIntake: [1.15, -.3, -.6, .55, .8, 3.2], gear: { nose: -4.1, main: 1.2, track: 1.35 } },
};
export const GEAR_H = 1.95;

export function buildJet(type, opt = {}) {
  const S = shared(); const G = GEOM[type === 'aggr' || type === 'f16b70' ? 'f16' : type === 'enemy' ? 'idf' : type]; const L = LIVERY[type] || LIVERY.f16;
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
  if (type === 'f16' || type === 'aggr' || type === 'f16b70') { add(fin([[4, -.5], [5, -1.05], [5.6, -1.05], [5.6, -.5]], .08, .55)); add(fin([[4, -.5], [5, -1.05], [5.6, -1.05], [5.6, -.5]], .08, -.55)); }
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
  const wingY = G.wy + .17; const spanR = Math.min(type === 'm2000' ? 2.9 : 3.1, G.wing[1][0] * .72);
  if (!opt.noRoundel) for (const s of [-1, 1]) { const r = add(new THREE.PlaneGeometry(1.1, 1.1), S.roundel, false); r.rotation.x = -Math.PI / 2; r.position.set(s * spanR, wingY, type === 'm2000' ? 3.6 : (G.wing[1][1] + G.wing[2][1]) / 2 + .3); }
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
  thrust(t) { const s = this.s; let a = t <= .9 ? s.thrustMil * t / .9 : s.thrustMil + (s.thrustAB - s.thrustMil) * (t - .9) / .1; return this.fuel > 0 ? a * (this.thrK ?? 1) : 0; } // thrK：引擎故障時推力下降
  step(dt, inp, world, turb = 0) {
    const s = this.s; const spd = this.vel.length(); const rho = Math.exp(-Math.max(0, this.pos.y) / 9000);
    const f = _f.copy(AZ).applyQuaternion(this.q), u = _u.set(0, 1, 0).applyQuaternion(this.q), r = _r.set(1, 0, 0).applyQuaternion(this.q);
    // 機體座標速度
    const vb = _v.copy(this.vel).applyQuaternion(_q.copy(this.q).invert());
    const alpha = spd > 5 ? Math.atan2(-vb.y, -vb.z) : 0, beta = spd > 5 ? Math.atan2(vb.x, -vb.z) : 0; this.alpha = alpha;
    const aS = .3; const eff = Math.min(1, Math.max(.06, (spd * Math.sqrt(rho) - 20) / 95)) * (1 - .25 * Math.min(1, Math.max(0, (spd - 380) / 250))) * (this.ctrlK ?? 1); // ctrlK：液壓故障時操控變鈍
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
  constructor(model, speed = 200) { this.minSpd = 70; this.m = model; this.pos = model.position; this.vel = new THREE.Vector3(0, 0, -speed); this.up = new THREE.Vector3(0, 1, 0); this.q = model.quaternion; this.thr = .7; this.ground = false; this.alive = true; }
  steer(target, tSpeed, dt, maxG = 6, world) {
    const d = target.clone().sub(this.pos); const L = d.length(); if (L < 1) return; this.steerVel(d.multiplyScalar(tSpeed / L), dt, maxG, world);
  }
  steerVel(dv, dt, maxG = 6, world) {
    const spd = Math.max(Math.min(40, this.minSpd), this.vel.length()); const tSpeed = Math.min(430, Math.max(this.minSpd, dv.length())); const ns = spd + Math.max(-10, Math.min(8, tSpeed - spd)) * dt;
    this.thr = tSpeed > spd + 5 ? 1 : tSpeed < spd - 5 ? .35 : .72;
    const want = dv.clone(); if (want.lengthSq() < 1e-6) want.copy(this.vel); want.normalize();
    if (world) { const ahead = this.pos.clone().addScaledVector(this.vel, 8); const gh = Math.max(world.heightAt(ahead.x, ahead.z), world.heightAt(this.pos.x, this.pos.z), 0);
      if (this.pos.y < gh + 220) { want.y = Math.max(want.y, .35); want.normalize(); } }
    { const vd = this.vel.clone().normalize(); if (vd.dot(want) < -.9) { if (!this.revSide) this.revSide = Math.random() < .5 ? -1 : 1; const side = new THREE.Vector3(-vd.z, 0, vd.x); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); want.copy(side.normalize().multiplyScalar(this.revSide)).add(new THREE.Vector3(0, want.y, 0)).normalize(); } else this.revSide = 0; } // 目標正後方時選一邊迴轉，避免卡死直飛
    const vdir = this.vel.clone().normalize(); const ang = Math.acos(Math.max(-1, Math.min(1, vdir.dot(want)))); const wmax = maxG * 9.81 / ns; const k = ang > 1e-4 ? Math.min(1, wmax * dt / ang) : 1;
    const ax = vdir.clone().cross(want); const nd = k >= 1 || ax.lengthSq() < 1e-10 ? (k >= 1 ? want.clone() : vdir.clone().lerp(want, k).normalize()) : vdir.clone().applyAxisAngle(ax.normalize(), Math.min(ang, wmax * dt)); // 以固定角速度旋轉（大角度也能全力轉彎） if (nd.y > .75) { nd.y = .75; nd.normalize(); } if (nd.y < -.65) { nd.y = -.65; nd.normalize(); }
    const acc = nd.clone().multiplyScalar(ns).sub(this.vel).divideScalar(Math.max(dt, 1e-3));
    this.vel.copy(nd).multiplyScalar(ns); this.pos.addScaledVector(this.vel, dt); this.orient(acc, dt);
  }
  orient(acc, dt) {
    const f = this.vel.clone().normalize(); const lift = acc.clone().add(new THREE.Vector3(0, 9.81, 0)); lift.addScaledVector(f, -lift.dot(f));
    if (lift.lengthSq() < 1e-3) lift.set(0, 1, 0); lift.normalize(); this.up.lerp(lift, Math.min(1, dt * 3)).normalize();
    const z = f.clone().negate(), x = this.up.clone().cross(z).normalize(), y = z.clone().cross(x); const m = new THREE.Matrix4().makeBasis(x, y, z); this.q.setFromRotationMatrix(m);
  }
}

// ---------- 直升機（陸軍航特部、海軍、空軍救護隊）----------
// L 機身長、w 半寬、h 半高、R 旋翼半徑、nb 葉片數、gear 起落架（skid/wheel）、stub 短翼、sight 桅頂瞄準器、tandem 縱列座艙、tr 尾旋翼葉片
export const HGEOM = {
  ah64: { L: 14.6, w: .62, h: .95, R: 7.3, nb: 4, gear: 'wheel', stub: 2.5, sight: 'dome', tandem: true, tr: 4, col: ['#4a5638', '#3f4a30', '#56613f'] },
  ah1w: { L: 13.4, w: .5, h: .9, R: 7.3, nb: 2, gear: 'skid', stub: 2.2, tandem: true, tr: 2, col: ['#4b5739', '#414c31', '#58633f'] },
  oh58: { L: 9.8, w: .8, h: 1.0, R: 5.3, nb: 4, gear: 'skid', sight: 'ball', tr: 2, col: ['#4c5a3b', '#425033', '#5a6745'] },
  th67: { L: 9.4, w: .75, h: .95, R: 5.1, nb: 2, gear: 'skid', tr: 2, col: ['#e9ecee', '#dfe3e6', '#f2f4f5'], trim: 0xe8641e },
  md500: { L: 7.4, w: .82, h: .95, R: 4.0, nb: 5, gear: 'skid', egg: true, tr: 2, col: ['#7c8790', '#717c85', '#88939b'] },
  uh60: { L: 15.2, w: 1.1, h: 1.15, R: 8.2, nb: 4, gear: 'wheel', tr: 4, col: ['#4b5739', '#424d32', '#57623f'] },
  s70c: { L: 15.2, w: 1.1, h: 1.15, R: 8.2, nb: 4, gear: 'wheel', tr: 4, radar: true, col: ['#7a858e', '#6f7a83', '#86919a'] },
  ec225: { L: 16.4, w: 1.2, h: 1.2, R: 8.1, nb: 5, gear: 'wheel', tr: 4, col: ['#8a949c', '#7f8a92', '#959fa6'], trim: 0xf2c230 },
  ch47: { L: 15.6, w: 1.35, h: 1.5, R: 9.1, nb: 3, gear: 'wheel4', tandemRotor: true, col: ['#4a5638', '#404b31', '#56613e'] },
  hostile: { L: 13.5, w: .55, h: .9, R: 7, nb: 4, gear: 'wheel', stub: 2.3, tandem: true, tr: 3, col: ['#4b5258', '#40464c', '#575e64'] },
};
export function buildAircraft(type, opt = {}) { return HGEOM[type] ? buildHeli(type, opt) : buildJet(type, opt); }
export function buildHeli(type, opt = {}) {
  const S = shared(), G = HGEOM[type]; const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshStandardMaterial({ map: camoTex(...G.col, type.length * 5 + (opt.seed || 1)), roughness: .65, metalness: .2 });
  const add = (geo, mat = paint, par = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; par.add(m); return m; };
  const L = G.L, w = G.w, h = G.h, z0 = -L * .5; const cabEnd = G.tandemRotor ? L * .5 : G.egg ? L * .12 : L * .08;
  // 機身
  let prof;
  if (G.tandemRotor) prof = [[0, z0], [.7, z0 + .2], [1.15, z0 + .9], [1.35, z0 + 2], [1.35, L * .38], [1.2, L * .48], [.5, L * .5]];
  else if (G.egg) prof = [[0, z0], [.5, z0 + .35], [.8, z0 + 1.1], [.85, z0 + 2.2], [.7, z0 + 3.6], [.35, z0 + 4.6], [.2, z0 + 5]];
  else if (G.tandem) prof = [[0, z0], [.25, z0 + .4], [.45, z0 + 1.2], [.58, z0 + 2.6], [.62, z0 + 4.4], [.6, z0 + 6.6], [.45, z0 + 7.8], [.3, z0 + 8.6], [.2, L * .45], [.14, L * .5]];
  else prof = [[0, z0], [.45 * w, z0 + .3], [.8 * w, z0 + 1.1], [w, z0 + 2.4], [w, cabEnd - .6], [.7 * w, cabEnd + .6], [.32, cabEnd + 1.8], [.22, L * .45], [.16, L * .5]];
  if (!G.tandemRotor) { const fus = add(lathe(prof, 1, h / Math.max(w, .62), 22)); fus.position.y = G.tandem ? .1 : .3; }
  if (G.tandemRotor) { const box = add(new THREE.BoxGeometry(2.5, 2.5, L * .84)); box.position.set(0, .4, z0 + 1.3 + L * .42); // 契努克方形機身、圓機鼻與後塔
    const nose = add(new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2)); nose.rotation.x = -Math.PI / 2; nose.scale.set(1.25, 1.25, 1.3); nose.position.set(0, .4, z0 + 1.32);
    const pyl = add(new THREE.BoxGeometry(.9, 1.6, 3.4)); pyl.position.set(0, 2.35, L * .36); const ramp = add(new THREE.BoxGeometry(2.4, .25, 2.2)); ramp.position.set(0, -.7, L * .48); ramp.rotation.x = .35; const fwdP = add(new THREE.BoxGeometry(1.0, .7, 2.2)); fwdP.position.set(0, 1.85, z0 + 2.6);
    for (const s of [-1, 1]) { const pod = add(new THREE.BoxGeometry(.5, .7, L * .6)); pod.position.set(s * 1.4, -.5, .5); } }
  // 座艙玻璃
  const glass = new THREE.MeshStandardMaterial({ color: 0x2a3a46, roughness: .05, metalness: .85, transparent: true, opacity: .7 });
  const can = add(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass); can.castShadow = false;
  if (G.tandem) { can.scale.set(.5, .75, 2.4); can.position.set(0, .55, z0 + 3.4); }
  else if (G.tandemRotor) { can.scale.set(1.2, .8, 1.3); can.position.set(0, .9, z0 + 1.4); can.rotation.x = -.5; }
  else { can.scale.set(w * .95, h * .85, G.egg ? 1.7 : 1.6); can.position.set(0, .35 + h * .25, z0 + (G.egg ? 1.4 : 1.6)); can.rotation.x = -.35; }
  const pilot = new THREE.Group(); const hel = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), S.helmet); hel.position.y = .42; const tor = new THREE.Mesh(new THREE.BoxGeometry(.42, .5, .3), S.pilot); tor.position.y = .05; pilot.add(hel, tor); pilot.position.set(G.tandem ? 0 : .45, .15, z0 + (G.tandem ? 4.2 : G.tandemRotor ? 1.6 : 2.0)); body.add(pilot);
  if (G.trim) { const tm = new THREE.MeshStandardMaterial({ color: G.trim, roughness: .6 }); const b = add(new THREE.BoxGeometry(w * 2.02, .22, L * .32), tm); b.position.set(0, .05, z0 + L * .3); }
  // 引擎罩與尾桁
  if (!G.tandemRotor) { const eng = add(new THREE.BoxGeometry(Math.max(.7, w * 1.1), .55, L * .24)); eng.position.set(0, .3 + h * .9, z0 + L * .46);
    const ty = G.egg ? .55 : .5, tz0 = cabEnd + .4, tz1 = L * .5; const boom = add(new THREE.CylinderGeometry(.13, G.egg ? .2 : .3, tz1 - tz0, 10)); boom.rotation.x = Math.PI / 2; boom.position.set(0, ty, (tz0 + tz1) / 2);
    add(fin([[0, 0], [.4, 1.5 + G.R * .08], [1.3, 1.6 + G.R * .08], [1.4, 0]], .12, 0)).position.set(0, ty, tz1 - 1.3);
    const hs = add(planform(mirror([[0, 0], [G.egg ? 1.1 : 1.6, .2], [G.egg ? 1.1 : 1.6, .8], [0, .9]]), .07, 0)); hs.position.set(0, G.egg ? ty + 1.7 : ty, tz1 - (G.egg ? 1.2 : 3)); }
  // 短翼與外掛
  if (G.stub) for (const s of [-1, 1]) { const st = add(planform([[0, -.5], [G.stub * s, -.3], [G.stub * s, .5], [0, .7]], .12, 0)); st.position.set(0, .15, z0 + L * .43);
    for (const k of [.55, .95]) { const pod = add(new THREE.CylinderGeometry(.17, .17, 1.6, 10), S.dark); pod.rotation.x = Math.PI / 2; pod.position.set(s * G.stub * k, -.15, z0 + L * .43 + .1); } }
  if (G.tandem) { const gun = add(new THREE.CylinderGeometry(.05, .06, 1.6, 6), S.dark); gun.rotation.x = Math.PI / 2; gun.position.set(0, -.45, z0 + 1.6); const tur = add(new THREE.SphereGeometry(.28, 10, 8), S.dark); tur.position.set(0, -.35, z0 + 2.3); }
  if (G.radar) { const rd = add(new THREE.CylinderGeometry(.55, .55, .3, 14), S.dark); rd.position.set(0, -.75, z0 + 3.6); }
  // 旋翼
  const rotors = []; const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: .6 }); const discMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: .0, depthWrite: false, side: THREE.DoubleSide });
  const rotor = (x, y, z, R, nb, dir) => { const g = new THREE.Group(); g.position.set(x, y, z); body.add(g); const hub = new THREE.Mesh(new THREE.CylinderGeometry(.22, .3, .35, 10), S.dark); g.add(hub);
    for (let i = 0; i < nb; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.38, .05, R), bladeMat); b.position.set(0, .1, -R / 2); const arm = new THREE.Group(); arm.rotation.y = i / nb * Math.PI * 2; arm.add(b); g.add(arm); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 40), discMat.clone()); disc.rotation.x = -Math.PI / 2; disc.position.y = .1; body.add(disc); disc.position.set(x, y + .1, z);
    rotors.push({ obj: g, ax: 'y', spd: 26 * dir, disc }); return g; };
  const mastY = G.tandemRotor ? 3.05 : .45 + h * 1.45 + (G.sight ? .35 : 0), mastZ = G.tandemRotor ? z0 + 2.6 : z0 + L * .42;
  const mast = add(new THREE.CylinderGeometry(.14, .16, mastY - h * .9, 8), S.dark); mast.position.set(0, (mastY + h * .9) / 2, mastZ);
  rotor(0, mastY, mastZ, G.R, G.nb, 1);
  if (G.tandemRotor) rotor(0, 3.75, L * .38, G.R, G.nb, -1);
  if (G.sight === 'dome') { const d = add(new THREE.SphereGeometry(.5, 14, 10), S.dark); d.scale.set(1, .55, 1); d.position.set(0, mastY + .45, mastZ); }
  if (G.sight === 'ball') { const d = add(new THREE.SphereGeometry(.38, 14, 10), S.dark); d.position.set(0, mastY + .55, mastZ); }
  if (G.tr) { const tr = new THREE.Group(); tr.position.set(.32, G.egg ? 1.5 : 1.4 + G.R * .06, L * .5 - .5); body.add(tr); const r2 = G.R * .2;
    for (let i = 0; i < G.tr; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.04, .2, r2), bladeMat); b.position.set(0, 0, -r2 / 2); const arm = new THREE.Group(); arm.rotation.x = i / G.tr * Math.PI * 2; arm.add(b); tr.add(arm); }
    rotors.push({ obj: tr, ax: 'x', spd: 90 }); }
  // 起落架（底部與噴射機相同：-GEAR_H）
  const gear = new THREE.Group(); body.add(gear); const gy = -GEAR_H;
  if (G.gear === 'skid') for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, L * .42, 8), S.strut); sk.rotation.x = Math.PI / 2; sk.position.set(s * (w + .35), gy + .06, z0 + L * .32); gear.add(sk);
    for (const dz of [-.9, 1.1]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, GEAR_H - .4, 6), S.strut); lg.position.set(s * (w + .15), gy + (GEAR_H - .4) / 2 + .06, z0 + L * .32 + dz); lg.rotation.z = s * .35; gear.add(lg); } }
  else { const pts = G.gear === 'wheel4' ? [[-1.3, z0 + 3], [1.3, z0 + 3], [-1.3, L * .3], [1.3, L * .3]] : [[-(w + .45), z0 + L * .3], [w + .45, z0 + L * .3], [0, L * .42]];
    for (const [x, z] of pts) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, GEAR_H - .5, 8), S.strut); st.position.set(x, gy + (GEAR_H - .5) / 2 + .3, z); gear.add(st);
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .22, 14), S.tire); wh.rotation.z = Math.PI / 2; wh.position.set(x, gy + .32, z); gear.add(wh); } }
  // 徽章、機號、燈
  if (!opt.noRoundel) for (const s of [-1, 1]) { const r = add(new THREE.PlaneGeometry(.9, .9), S.roundel); r.castShadow = false; r.position.set(s * (w * 1.01 + .01), .3, z0 + L * .38); r.rotation.y = s * Math.PI / 2; }
  const numMat = new THREE.MeshStandardMaterial({ map: textTex(opt.serial || ''), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
  if (!G.tandemRotor) for (const s of [-1, 1]) { const t = add(new THREE.PlaneGeometry(1.2, .6), numMat); t.castShadow = false; t.position.set(s * .2, .55, L * .36); t.rotation.y = s * Math.PI / 2; }
  const nav = []; for (const [x, m] of [[-(w + .2), S.navR], [w + .2, S.navG]]) { const l = new THREE.Mesh(new THREE.SphereGeometry(.08, 8, 6), m); l.position.set(x, .2, z0 + L * .38); body.add(l); nav.push(l); }
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), S.navW); strobe.position.set(0, h + .2, z0 + L * .55); body.add(strobe);
  root.userData = { gear, flames: [], canopy: can, pilot, nav, strobe, type, heli: true, rotors, rpm: opt.rpm ?? 0 };
  return root;
}
// 旋翼轉動（rpm 0~1）與高速時的模糊盤
export function spinRotors(m, dt) { const u = m.userData; if (!u || !u.rotors) return; const r = u.rpm || 0; for (const x of u.rotors) { x.obj.rotation[x.ax] += dt * x.spd * r; if (x.disc) { x.disc.material.opacity = r * .16; x.obj.visible = true; } } }

// ---------- 直升機飛行模型（簡化：前進速度、垂直速度、轉彎率三軸）----------
export class HeliModel {
  constructor(spec, easy = true) {
    this.s = spec; this.easy = easy; this.heli = true; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.q = new THREE.Quaternion();
    this.throttle = 0; this.gear = true; this.brake = false; this.fuel = spec.fuel; this.onGround = true; this.crashed = null; this.g = 1; this.alpha = 0; this.stall = false; this.maxGseen = 1; this.events = [];
    this.hdg = 0; this.u = 0; this.vs = 0; this.spdT = 0; this.yr = 0; this.pv = 0; this.rv = 0; this.rpm = 0;
  }
  place(x, y, z, hdgDeg, speed = 0) { this.pos.set(x, y, z); this.hdg = hdgDeg * Math.PI / 180; this.u = this.spdT = speed; this.vs = 0; this.vel.set(Math.sin(this.hdg) * speed, 0, -Math.cos(this.hdg) * speed); this.onGround = speed < 1; this.rpm = this.onGround ? 0 : 1; this.orient(0, 0); }
  get speed() { return this.vel.length(); }
  get forward() { return _f.copy(AZ).applyQuaternion(this.q); }
  attitude() { _e.setFromQuaternion(this.q, 'YXZ'); return { pitch: _e.x, roll: _e.z, hdg: ((-_e.y * 180 / Math.PI) % 360 + 360) % 360 }; }
  orient(p, r) { _e.set(p, -this.hdg, -r, 'YXZ'); this.q.setFromEuler(_e); }
  step(dt, inp, world, turb = 0) {
    const s = this.s; const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    if (inp.spdT !== undefined) this.spdT = inp.spdT;
    else if (this.simple) { if (inp.boost) this.spdT = Math.min(s.vmax, Math.max(this.spdT, this.u) + 16 * dt); if (inp.slow) this.spdT = Math.max(-10, Math.min(this.spdT, this.u) - 16 * dt); }
    else this.spdT = (inp.throttle || 0) * s.vmax;
    const vsT = inp.vsT !== undefined ? inp.vsT : inp.pitch * s.climb;
    const turnT = inp.turn !== undefined ? inp.turn : (inp.roll * s.turn * (1 - .3 * Math.min(1, Math.abs(this.u) / s.vmax)) + (inp.yaw || 0) * s.turn * .6);
    const fuelOk = this.fuel > 0; this.rpm += clamp((fuelOk ? 1 : .75) - this.rpm, -dt * .3, dt * .35);
    if (this.onGround) {
      this.yr = 0; if (Math.abs(turnT) > .05 && this.rpm > .8) this.hdg += turnT * .4 * dt; this.u = 0; this.vs = 0; this.vel.set(0, 0, 0); this.throttle = .1 + .2 * this.rpm; this.orient(0, 0);
      if (vsT > .8 && fuelOk && this.rpm > .9) { this.onGround = false; this.vs = 1.5; this.pos.y += .3; this.events.push({ t: 'liftoff' }); }
      const g = world.groundAt(this.pos.x, this.pos.z); if (g.surface === 'water') this.crash('落海'); return;
    }
    const perf = clamp(1.15 - Math.max(0, this.pos.y) / (s.ceil || 6000), .15, 1); const acc = s.accel;
    this.u += clamp(Math.min(this.spdT, s.vmax * (this.thrK ?? 1)) - this.u, -acc * 1.25 * dt, acc * dt);
    let vt = vsT * (vsT > 0 ? perf * (this.thrK ?? 1) : 1); if (!fuelOk) { vt = -9; this.spdT = Math.max(25, this.spdT * .99); }
    this.vs += clamp(vt - this.vs, -5 * dt, 4 * dt); if (turb) this.vs += (Math.random() - .5) * turb * 6 * dt;
    this.yr += clamp(turnT * (this.ctrlK ?? 1) - this.yr, -1.4 * dt, 1.4 * dt); this.hdg += this.yr * dt;
    const fx = Math.sin(this.hdg), fz = -Math.cos(this.hdg); this.vel.set(fx * this.u, this.vs, fz * this.u);
    if (turb) { this.vel.x += (Math.random() - .5) * turb * 2; this.vel.z += (Math.random() - .5) * turb * 2; }
    this.pos.addScaledVector(this.vel, dt);
    const pT = clamp(-(this.spdT - this.u) * .025 - this.u / s.vmax * .1 + (this.u < 0 ? .06 : 0), -.32, .2), rT = clamp(Math.atan(this.yr * this.u / 9.81) + (Math.abs(this.u) < 15 ? turnT * .12 : 0), -.6, .6);
    this.pv += (pT - this.pv) * Math.min(1, dt * 2.5); this.rv += (rT - this.rv) * Math.min(1, dt * 3); if (turb) { this.pv += (Math.random() - .5) * turb * .02; this.rv += (Math.random() - .5) * turb * .03; }
    this.orient(this.pv, this.rv); this.g = 1 / Math.cos(this.rv); this.maxGseen = Math.max(this.maxGseen, this.g);
    this.throttle = clamp(.45 + this.vs / s.climb * .35 + Math.abs(this.u) / s.vmax * .25, .15, 1);
    this.fuel = Math.max(0, this.fuel - dt * s.burnMil * (.55 + .45 * this.throttle));
    const g2 = world.groundAt(this.pos.x, this.pos.z); if (this.pos.y < g2.h + GEAR_H) this.touchdown(g2, GEAR_H, world);
  }
  touchdown(g, contact, world) {
    const vs = -this.vs, sp = Math.hypot(this.vel.x, this.vel.z); const lim = this.easy ? 5 : 3.2;
    let slope = 0; if (world && !g.base) { const d = 6, h0 = world.heightAt(this.pos.x, this.pos.z); slope = Math.max(Math.abs(world.heightAt(this.pos.x + d, this.pos.z) - h0), Math.abs(world.heightAt(this.pos.x, this.pos.z + d) - h0)) / d; }
    const ok = g.surface !== 'water' && vs < lim && sp < (this.easy ? 22 : 14) && slope < .35 && Math.abs(this.rv) < .3;
    if (!ok) { this.crash(g.surface === 'water' ? '墜海' : vs >= lim ? '重落地' : sp >= 14 ? '高速觸地' : slope >= .35 ? '坡度過陡' : '姿態異常觸地'); this.pos.y = g.h + .5; return; }
    this.onGround = true; this.pos.y = g.h + contact; this.vs = 0; this.u = 0; this.spdT = 0; this.vel.set(0, 0, 0); this.pv = this.rv = 0; this.orient(0, 0);
    this.events.push({ t: 'touchdown', vs, surface: g.surface, base: g.base, off: g.v || 0, u: g.u || 0, heli: true });
  }
  crash(why) { if (!this.crashed) { this.crashed = why; this.vel.multiplyScalar(0); this.events.push({ t: 'crash', why }); } }
}
// ---------- 無人機（長翼、V 尾、推進式螺旋槳）----------
export function buildDrone(opt = {}) {
  const S = shared(); const root = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: opt.color || 0xb9bec3, roughness: .55, metalness: .25 });
  const add = (g, m = mat) => { const x = new THREE.Mesh(g, m); x.castShadow = true; root.add(x); return x; }; const k = opt.scale || 1;
  add(lathe([[0, -4.2], [.35, -3.8], [.55, -2.8], [.6, -1], [.55, 1.5], [.3, 3.6], [.15, 4]].map(([r, z]) => [r * k, z * k]), 1, 1, 16));
  add(planform(mirror([[.3, -.6], [8.5, -.2], [8.5, .5], [.3, .9]].map(([x, z]) => [x * k, z * k])), .1 * k, .25 * k));
  for (const s of [-1, 1]) { const v = add(planform([[0, 0], [1.9 * k, .5 * k], [1.9 * k, 1.1 * k], [0, 1.2 * k]], .06 * k, 0)); v.position.set(0, .2 * k, 2.6 * k); v.rotation.z = s * .65 + (s > 0 ? 0 : Math.PI); }
  const prop = new THREE.Mesh(new THREE.BoxGeometry(2.2 * k, .12 * k, .06 * k), S.dark); prop.position.set(0, 0, 4.1 * k); root.add(prop);
  const ball = add(new THREE.SphereGeometry(.3 * k, 10, 8), S.dark); ball.position.set(0, -.5 * k, -2.6 * k);
  root.userData = { gear: new THREE.Group(), flames: [], nav: [], rotors: [{ obj: prop, ax: 'z', spd: 60 }], rpm: 1, drone: true };
  return root;
}
