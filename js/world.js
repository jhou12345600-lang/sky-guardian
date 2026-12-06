import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { TAIWAN, ISLETS } from './taiwan.js';
import { ll2xz, MAP_SCALE, BASES, CITIES } from './data.js';

// ---------- 雜訊工具 ----------
function hash(i, j) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 5) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * (vnoise(x * f, y * f) * 2 - 1); n += a; a *= 0.5; f *= 2.03; } return s / n; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function segD2(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az; const L = dx * dx + dz * dz; let t = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = ax + t * dx - px, z = az + t * dz - pz; return x * x + z * z; }
function inPoly(px, pz, P) { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) { const xi = P[i], zi = P[i + 1], xj = P[j], zj = P[j + 1]; if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) c = !c; } return c; }
const toXZ = pts => { const a = []; for (const [lo, la] of pts) { const p = ll2xz(lo, la); a.push(p.x, p.z); } return a; };

// ---------- 程序貼圖 ----------
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function noiseTex(size, base, amp, scale = 8) {
  return canvasTex(size, size, (g, w, h) => { const img = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0, a = 1, f = scale, t = 0; for (let o = 0; o < 4; o++) { n += a * (vnoiseWrap(x / w * f, y / h * f, f) * 2 - 1); t += a; a *= .5; f *= 2; } n /= t;
    const k = (y * w + x) * 4; for (let c = 0; c < 3; c++) img.data[k + c] = Math.max(0, Math.min(255, base[c] + n * amp + (Math.random() - .5) * amp * .5)); img.data[k + 3] = 255; }
    g.putImageData(img, 0, 0); });
}
function vnoiseWrap(x, y, p) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const m = (i) => ((i % p) + p) % p;
  const a = hash(m(xi), m(yi)), b = hash(m(xi + 1), m(yi)), c = hash(m(xi), m(yi + 1)), d = hash(m(xi + 1), m(yi + 1)); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function waterNormalTex() {
  const N = 256, H = new Float32Array(N * N); const waves = [];
  for (let i = 0; i < 26; i++) { const kx = Math.round((Math.random() * 2 - 1) * (2 + i * .6)), ky = Math.round((Math.random() * 2 - 1) * (2 + i * .6)); waves.push([kx || 1, ky, 1 / (1 + Math.hypot(kx, ky) * .55), Math.random() * 6.28]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0; for (const [kx, ky, a, p] of waves) h += a * Math.sin(2 * Math.PI * (kx * x + ky * y) / N + p); H[y * N + x] = h; }
  return canvasTex(N, N, (g) => { const img = g.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = H[y * N + (x + 1) % N] - H[y * N + (x - 1 + N) % N], hy = H[((y + 1) % N) * N + x] - H[((y - 1 + N) % N) * N + x];
    let nx = -hx * 1.2, ny = -hy * 1.2, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; const k = (y * N + x) * 4;
    img.data[k] = (nx * .5 + .5) * 255; img.data[k + 1] = (ny * .5 + .5) * 255; img.data[k + 2] = (nz * .5 + .5) * 255; img.data[k + 3] = 255; }
    g.putImageData(img, 0, 0); }, false);
}
export function roundelTex() { // 青天白日徽
  return canvasTex(256, 256, (g) => { g.fillStyle = '#1b3d8f'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 24; i++) { const r = i % 2 ? 50 : 104, a = i / 24 * Math.PI * 2 - Math.PI / 2; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill();
    g.fillStyle = '#1b3d8f'; g.beginPath(); g.arc(128, 128, 50, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 42, 0, 7); g.fill(); });
}
function flagTex() { return canvasTex(300, 200, (g) => { g.fillStyle = '#d0021b'; g.fillRect(0, 0, 300, 200); g.fillStyle = '#1b3d8f'; g.fillRect(0, 0, 150, 100);
  g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 24; i++) { const r = i % 2 ? 17 : 36, a = i / 24 * Math.PI * 2; g.lineTo(75 + Math.cos(a) * r, 50 + Math.sin(a) * r); } g.fill();
  g.fillStyle = '#1b3d8f'; g.beginPath(); g.arc(75, 50, 17, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(75, 50, 14.5, 0, 7); g.fill(); }); }
function runwayTex(hdg) {
  const n1 = String(Math.round(((hdg || 360) / 10)) || 36).padStart(2, '0'), n2 = String(Math.round((((hdg + 180) % 360) || 360) / 10)).padStart(2, '0');
  return canvasTex(256, 4096, (g, w, h) => {
    const img = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 52 + Math.random() * 16; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v + 2; img.data[i * 4 + 3] = 255; } g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(20,20,20,.35)'; for (let i = 0; i < 60; i++) { const y = (i % 2 ? h - 420 : 420) + (Math.random() - .5) * 500; g.fillRect(w / 2 - 50 + Math.random() * 100, y, 6 + Math.random() * 12, 40 + Math.random() * 140); }
    g.fillStyle = '#e8e8e4'; g.fillRect(6, 0, 4, h); g.fillRect(w - 10, 0, 4, h);
    for (let y = 300; y < h - 300; y += 82) g.fillRect(w / 2 - 2, y, 4, 50);
    const keys = (y0) => { for (let i = 0; i < 12; i++) { if (i === 5 || i === 6) continue; g.fillRect(18 + i * 19, y0, 11, 62); } };
    keys(h - 70); keys(8);
    g.font = 'bold 54px Arial'; g.textAlign = 'center'; g.fillText(n1, w / 2, h - 100);
    g.save(); g.translate(w / 2, 100); g.rotate(Math.PI); g.fillText(n2, 0, 0); g.restore();
    for (const s of [1, -1]) for (let k = 0; k < 4; k++) { const y = s > 0 ? h - 260 - k * 205 : 260 + k * 205; g.fillRect(50, y, 12, 30); g.fillRect(w - 62, y, 12, 30); if (k === 1) { g.fillRect(40, y - 40, 30, 70); g.fillRect(w - 70, y - 40, 30, 70); } }
  });
}
function windowTex(emissive) {
  return canvasTex(128, 256, (g, w, h) => { g.fillStyle = emissive ? '#000' : '#8b8f94'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 12) for (let x = 5; x < w; x += 10) { if (emissive) { g.fillStyle = Math.random() < .45 ? `hsl(${35 + Math.random() * 20},80%,${45 + Math.random() * 25}%)` : '#000'; } else g.fillStyle = Math.random() < .5 ? '#3c4a58' : '#56636f'; g.fillRect(x, y, 6, 7); } });
}
function cloudTex() {
  return canvasTex(256, 256, (g) => { g.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) { const x = 128 + (Math.random() - .5) * 120, y = 140 + (Math.random() - .5) * 70, r = 30 + Math.random() * 50;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); const top = Math.round(200 + (140 - y) * .6); gr.addColorStop(0, `rgba(255,${Math.max(120, Math.min(255, top))},255,.55)`); gr.addColorStop(1, 'rgba(255,200,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }, false);
}

// ---------- 雲（instanced billboard）----------
const cloudVS = `attribute vec3 iPos; attribute float iSize; attribute float iShade; attribute float iRot;
varying vec2 vUv; varying float vShade; varying float vDist; varying float vFade;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){ vUv=uv; vShade=iShade; vec4 mv=modelViewMatrix*vec4(iPos,1.0); float c=cos(iRot),s=sin(iRot);
 vec2 p=vec2(c*position.x-s*position.y,s*position.x+c*position.y)*iSize; mv.xy+=p; vDist=-mv.z; vFade=smoothstep(iSize*0.15,iSize*0.9,vDist);
 gl_Position=projectionMatrix*mv;
 #include <logdepthbuf_vertex>
}`;
const cloudFS = `uniform sampler2D map; uniform vec3 lit; uniform vec3 shade; uniform vec3 fogC; uniform float fogD; uniform float opacity;
varying vec2 vUv; varying float vShade; varying float vDist; varying float vFade;
#include <common>
#include <logdepthbuf_pars_fragment>
void main(){
 #include <logdepthbuf_fragment>
 vec4 t=texture2D(map,vUv); float k=clamp((t.g-0.47)*1.9+vShade*0.35,0.0,1.0); vec3 col=mix(shade,lit,k);
 float f=1.0-exp(-fogD*fogD*vDist*vDist*0.6); col=mix(col,fogC,clamp(f,0.0,0.92));
 gl_FragColor=vec4(col,t.a*vFade*opacity); if(gl_FragColor.a<0.01) discard;
 #include <colorspace_fragment>
}`;

export class World {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.t = 0; this.bases = {}; this.flash = 0;
    this.NX = 401; this.NZ = 534; this.X0 = -60000; this.Z0 = -80000; this.CELL = 300;
  }
  async build(progress = () => { }) {
    const tick = async (p, s) => { progress(p, s); await new Promise(r => setTimeout(r, 0)); };
    await tick(.05, '計算台灣地形…');
    this.buildHeights(); await tick(.35, '鋪設地景與植被…');
    this.buildTerrain(); await tick(.5, '生成海洋與天空…');
    this.buildSkyOcean(); await tick(.62, '興建空軍基地…');
    for (const b of Object.values(BASES)) this.buildBase(b);
    await tick(.75, '建造城市…'); this.buildCities(); await tick(.88, '生成雲層…');
    this.buildClouds(); this.buildRain(); this.buildStars();
    await tick(1, '完成');
  }
  // ---- 高度場 ----
  buildHeights() {
    const { NX, NZ, X0, Z0, CELL } = this;
    const main = toXZ(TAIWAN); const islets = ISLETS.filter(p => p[0][0] > 119.2 && p[0][0] < 122.3).map(toXZ);
    const polys = [main, ...islets]; this.coast = polys;
    const spine = toXZ([[121.75, 24.85], [121.42, 24.6], [121.23, 24.38], [121.15, 24.0], [121.02, 23.65], [120.96, 23.47], [120.9, 23.0], [120.85, 22.5], [120.82, 22.05]]);
    const coastal = toXZ([[121.58, 23.92], [121.46, 23.5], [121.32, 23.12], [121.25, 22.97]]); // 海岸山脈止於台東縱谷北側（志航基地進場淨空）
    const peaks = [[120.957, 23.47, 700, 9], [121.23, 24.38, 450, 9], [121.0, 23.8, 300, 14]].map(([lo, la, h, r]) => { const p = ll2xz(lo, la); return [p.x, p.z, h, r]; });
    const km = 1 / (MAP_SCALE * 1000);
    const H = this.H = new Float32Array(NX * NZ), C = this.coastD = new Float32Array(NX * NZ);
    const polyD = (x, z, P) => { let m = 1e18; for (let i = 0; i < P.length - 2; i += 2) { const d = segD2(x, z, P[i], P[i + 1], P[i + 2], P[i + 3]); if (d < m) m = d; } return m; };
    const lineD = (x, z, P) => Math.sqrt(polyD(x, z, P));
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = X0 + i * CELL, z = Z0 + j * CELL; let inside = false, d2 = 1e18;
      for (const P of polys) { if (!inside && inPoly(x, z, P)) inside = true; const d = polyD(x, z, P); if (d < d2) d2 = d; }
      const dc = Math.sqrt(d2) * km; let h;
      if (inside) {
        const ds = lineD(x, z, spine) * km, dcr = lineD(x, z, coastal) * km;
        let ridge = 3100 * Math.exp(-((ds / 15) ** 2)) + 650 * Math.exp(-((ds / 30) ** 2)) + 1050 * Math.exp(-((dcr / 5.5) ** 2));
        for (const [px, pz, ph, pr] of peaks) ridge += ph * Math.exp(-(((Math.hypot(x - px, z - pz) * km) / pr) ** 2));
        const n1 = fbm(x / 9000, z / 9000, 5), n2 = fbm(x / 2200 + 40, z / 2200, 4);
        h = ridge * (0.78 + 0.32 * n1) + n2 * (25 + 0.28 * ridge) + 6;
        const east = x > this.spineX(z, spine);
        h = 2 + Math.max(0, h) * smooth(0, east ? 1.2 : 5, dc);
        h *= 0.82;
      } else h = -12 - Math.min(dc * 55, 900);
      H[j * NX + i] = h; C[j * NX + i] = inside ? dc : -dc;
    }
    // 基地整地
    for (const b of Object.values(BASES)) {
      const p = ll2xz(b.lon, b.lat); const hr = b.hdg * Math.PI / 180; const fx = Math.sin(hr), fz = -Math.cos(hr);
      b.x = p.x; b.z = p.z; b.fx = fx; b.fz = fz; b.rx = Math.cos(hr); b.rz = Math.sin(hr);
      for (let j = 0; j < NZ; j++) { const z = Z0 + j * CELL; if (Math.abs(z - p.z) > 6000) continue; for (let i = 0; i < NX; i++) { const x = X0 + i * CELL; if (Math.abs(x - p.x) > 6000) continue;
        const dx = x - p.x, dz = z - p.z; const u = Math.abs(dx * fx + dz * fz), v = Math.abs(dx * b.rx + dz * b.rz);
        const w = 1 - smooth(0, 1800, Math.max(0, u - 2300)) * 1 - 0; const w2 = 1 - smooth(0, 1800, Math.max(0, v - 1100)); const k = Math.max(0, Math.min(w, w2));
        const id = j * NX + i; H[id] = H[id] * (1 - k) + b.elev * k; if (k > .5 && C[id] < 1) C[id] = 1; } }
    }
  }
  spineX(z, S) { for (let i = 0; i < S.length - 2; i += 2) { const z1 = S[i + 1], z2 = S[i + 3]; if ((z >= z1 && z <= z2) || (z <= z1 && z >= z2)) { const t = (z - z1) / (z2 - z1 || 1); return S[i] + (S[i + 2] - S[i]) * t; } } return S[S.length - 2]; }
  heightAt(x, z) {
    const { NX, NZ, X0, Z0, CELL, H } = this; const fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
    if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return -500;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + NX] * (1 - u) + H[k + NX + 1] * u) * v;
  }
  // 回傳地面資訊：高度、表面種類
  groundAt(x, z) {
    for (const b of Object.values(BASES)) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 3000 || Math.abs(dz) > 3000) continue;
      const u = dx * b.fx + dz * b.fz, v = dx * b.rx + dz * b.rz;
      if (Math.abs(u) < 2200 && Math.abs(v) < 1000) { const rw = Math.abs(u) < 1540 && Math.abs(v) < 32; const tw = (v > 130 && v < 175 && Math.abs(u) < 1450) || (v > 0 && v < 175 && Math.abs(Math.abs(u) - 1350) < 25) || (v > 175 && v < 560 && Math.abs(u) < 450);
        return { h: b.elev + .15, surface: rw ? 'runway' : tw ? 'taxi' : 'grass', base: b, u, v }; } }
    const h = this.heightAt(x, z); if (h < 0) return { h: 0, surface: 'water' };
    return { h, surface: 'ground' };
  }
  isLand(x, z) { return this.heightAt(x, z) > 0.5; }
  // ---- 地形網格 ----
  buildTerrain() {
    const { NX, NZ, X0, Z0, CELL, H, coastD } = this;
    const geo = new THREE.PlaneGeometry((NX - 1) * CELL, (NZ - 1) * CELL, NX - 1, NZ - 1); geo.rotateX(-Math.PI / 2);
    geo.translate(X0 + (NX - 1) * CELL / 2, 0, Z0 + (NZ - 1) * CELL / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    const cityXZ = CITIES.map(c => { const p = ll2xz(c.lon, c.lat); return [p.x, p.z, c.r]; });
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, h = H[k]; pos.setY(k, h);
      const x = X0 + i * CELL, z = Z0 + j * CELL;
      const hx = (H[k + (i < NX - 1 ? 1 : 0)] - H[k - (i > 0 ? 1 : 0)]) / (2 * CELL), hz = (H[k + (j < NZ - 1 ? NX : 0)] - H[k - (j > 0 ? NX : 0)]) / (2 * CELL); const slope = Math.hypot(hx, hz);
      const n = fbm(x / 1500, z / 1500, 3), n2 = fbm(x / 400 + 7, z / 400, 2); let c;
      if (h < 0) c = mix([.3, .32, .26], [.12, .2, .22], smooth(0, 200, -h));
      else if (h < 5 && coastD[k] < .7) c = [.74, .68, .52];
      else if (h < 160) { c = n > .15 ? [.42, .5, .22] : n < -.2 ? [.55, .52, .33] : [.3, .45, .18]; c = mix(c, [.22, .34, .14], smooth(60, 160, h)); c = mix(c, [.5, .48, .3], Math.max(0, n2) * .4);
        for (const [cx, cz, r] of cityXZ) { const d = Math.hypot(x - cx, z - cz); if (d < r * 1.3) c = mix(c, [.46, .45, .43], (1 - smooth(r * .5, r * 1.3, d)) * .85); } }
      else if (h < 1600) c = mix([.16, .3, .12], [.12, .25, .11], smooth(400, 1600, h + n * 300));
      else if (h < 2600) c = mix([.12, .24, .12], [.3, .33, .22], smooth(2000, 2600, h + n * 250));
      else c = mix([.36, .36, .3], [.5, .48, .44], smooth(2600, 3200, h));
      if (h > 50) c = mix(c, [.38, .35, .3], smooth(.55, 1.0, slope + n2 * .2) * .8);
      const v = .9 + n2 * .12; col[k * 3] = c[0] * v; col[k * 3 + 1] = c[1] * v; col[k * 3 + 2] = c[2] * v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const detail = noiseTex(256, [214, 214, 214], 24, 4); detail.repeat.set((NX - 1) * 11.3, (NZ - 1) * 11.3);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughness: .96, metalness: 0, envMapIntensity: .45 });
    this.terrain = new THREE.Mesh(geo, mat); this.terrain.receiveShadow = true; this.scene.add(this.terrain);
  }
  buildSkyOcean() {
    const sky = this.sky = new Sky(); sky.scale.setScalar(150000); this.scene.add(sky);
    this.skyScene = new THREE.Scene(); this.sky2 = new Sky(); this.sky2.scale.setScalar(1000); this.skyScene.add(this.sky2);
    this.pmrem = new THREE.PMREMGenerator(this.r);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 800; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a5a3a, 1); this.scene.add(this.hemi);
    const nTex = waterNormalTex(); nTex.repeat.set(3000, 3000);
    this.waterU = { uO1: { value: new THREE.Vector2() }, uO2: { value: new THREE.Vector2() }, uO3: { value: new THREE.Vector2() } };
    const wm = new THREE.MeshStandardMaterial({ color: 0x0c3550, roughness: .07, metalness: .05, normalMap: nTex, normalScale: new THREE.Vector2(.55, .55) });
    wm.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.waterU);
      sh.fragmentShader = 'uniform vec2 uO1; uniform vec2 uO2; uniform vec2 uO3;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        'vec3 mapN = normalize((texture2D(normalMap,vNormalMapUv+uO1).xyz*2.0-1.0)+(texture2D(normalMap,vNormalMapUv*0.29+uO2).xyz*2.0-1.0)+(texture2D(normalMap,vNormalMapUv*0.061+uO3).xyz*2.0-1.0)*0.8);')); };
    const ocean = this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(400000, 400000), wm); ocean.rotation.x = -Math.PI / 2; ocean.receiveShadow = true; this.scene.add(ocean);
  }
  buildBase(b) {
    const g = new THREE.Group(); g.position.set(b.x, b.elev, b.z); g.rotation.y = -b.hdg * Math.PI / 180; b.group = g;
    const plane = (w, l, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m; };
    if (!this._mats) { const grass = noiseTex(256, [92, 116, 60], 34, 8); grass.repeat.set(90, 190);
      const conc = noiseTex(256, [168, 166, 158], 12, 16); { const g = conc.image.getContext('2d'); g.strokeStyle = 'rgba(70,70,66,.55)'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
        g.fillStyle = 'rgba(60,55,45,.12)'; for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 18, 0, 7); g.fill(); } conc.needsUpdate = true; }
      this._concTex = conc;
      this._mats = { grass: new THREE.MeshStandardMaterial({ map: grass, roughness: 1, envMapIntensity: .4 }), conc: null,
        shelter: new THREE.MeshStandardMaterial({ color: 0x6f7563, roughness: .8, side: THREE.DoubleSide }), dark: new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: .9 }),
        wall: new THREE.MeshStandardMaterial({ color: 0xc9c6bc, roughness: .85 }), glass: new THREE.MeshStandardMaterial({ color: 0x1d3a4f, roughness: .1, metalness: .8 }),
        hangar: new THREE.MeshStandardMaterial({ color: 0x8b9291, roughness: .7, metalness: .3 }), flag: new THREE.MeshStandardMaterial({ map: flagTex(), side: THREE.DoubleSide, roughness: .8 }) }; }
    const M = this._mats; const concM = (w, l) => { const t = this._concTex.clone(); t.repeat.set(w / 30, l / 30); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, roughness: .92, envMapIntensity: .35 }); };
    plane(2200, 4600, M.grass, 0, .04, 0);
    const rw = new THREE.MeshStandardMaterial({ map: runwayTex(b.hdg), roughness: .85, envMapIntensity: .35 }); plane(45, 3000, rw, 0, .14, 0);
    plane(23, 2900, concM(23, 2900), 152, .1, 0);
    for (const s of [-1, 1]) plane(150, 23, concM(150, 23), 76, .1, s * 1350);
    
    plane(380, 900, concM(380, 900), 370, .1, 0); plane(90, 400, concM(90, 400), 600, .09, -60);
    for (let i = 0; i < 8; i++) { // 機堡
      const z = -340 + i * 95, sh = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 34, 20, 1, true, -Math.PI / 2, Math.PI), M.shelter); sh.rotation.z = Math.PI / 2; sh.rotation.y = Math.PI / 2;
      sh.position.set(620, 0, z); sh.castShadow = true; g.add(sh);
      const back = new THREE.Mesh(new THREE.CircleGeometry(13, 20, 0, Math.PI), M.shelter); back.position.set(637, 0, z); back.rotation.y = Math.PI / 2; g.add(back);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(26, 34), M.dark); fl.rotation.x = -Math.PI / 2; fl.rotation.z = Math.PI / 2; fl.position.set(620, .12, z); g.add(fl);
    }
    const tower = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 10), M.wall); tower.position.set(420, 13, 620); tower.castShadow = true; g.add(tower);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(8, 7, 6, 8), M.glass); cab.position.set(420, 29, 620); g.add(cab);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 1, 8), M.wall); roof.position.set(420, 32.5, 620); g.add(roof);
    const ops = new THREE.Mesh(new THREE.BoxGeometry(60, 14, 30), M.wall); ops.position.set(470, 7, 560); ops.castShadow = true; g.add(ops);
    for (let i = 0; i < 2; i++) { const hg = new THREE.Mesh(new THREE.BoxGeometry(70, 22, 80), M.hangar); hg.position.set(560, 11, -620 - i * 100); hg.castShadow = true; g.add(hg); }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.15, .2, 16, 6), M.wall); pole.position.set(400, 8, 560); g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3, 8, 1), M.flag); flag.position.set(402.3, 14, 560); g.add(flag); b.flag = flag;
    // 跑道燈
    const lp = [], lc = []; const add = (x, z, c) => { lp.push(x, .6, z); lc.push(...c); };
    for (let z = -1500; z <= 1500; z += 60) { add(-24, z, [1, .95, .8]); add(24, z, [1, .95, .8]); }
    for (let x = -22; x <= 22; x += 4) { add(x, 1503, [.2, 1, .3]); add(x, -1503, [1, .2, .15]); }
    for (let z = 1560; z < 2400; z += 30) { add(0, z, [1, 1, .9]); if ((z - 1560) % 300 === 0) for (let x = -15; x <= 15; x += 3) add(x, z, [1, 1, .9]); }
    for (let i = 0; i < 4; i++) add(-40 - i * 9, 1200, i < 2 ? [1, .2, .2] : [1, 1, 1]); // PAPI
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    b.lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: 3.5, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    g.add(b.lights); this.scene.add(g); this.bases[b.id] = b;
  }
  runwayStart(bid, back = 0, side = 0) {
    const b = BASES[bid]; const u = -1380 + back; // 起飛端 (航向反方向的跑道端)
    return { x: b.x + b.fx * u + b.rx * side, z: b.z + b.fz * u + b.rz * side, y: b.elev + .15, hdg: b.hdg };
  }
  buildCities() {
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
    const mat = this.cityMat = new THREE.MeshStandardMaterial({ map: windowTex(false), emissiveMap: windowTex(true), emissive: 0xffc070, emissiveIntensity: 0, roughness: .7, metalness: .2 });
    const total = CITIES.reduce((s, c) => s + c.n, 0); const im = new THREE.InstancedMesh(box, mat, total + 8); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); let n = 0;
    const col = new THREE.Color();
    for (const c of CITIES) { const o = ll2xz(c.lon, c.lat);
      for (let i = 0; i < c.n; i++) { const r = Math.sqrt(-2 * Math.log(Math.random() + 1e-6)) * c.r * .42, a = Math.random() * 6.283; const x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
        const gnd = this.groundAt(x, z); if (gnd.surface !== 'ground' || gnd.h > 220 || gnd.h < 1.5) continue;
        const tall = Math.random() < c.tall * (1 - r / (c.r * 1.2)); const h = tall ? 45 + Math.random() * 150 : 7 + Math.random() * 25; const w = tall ? 22 + Math.random() * 18 : 12 + Math.random() * 22;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.round(Math.random() * 4) * Math.PI / 2 + .3); m.compose(p.set(x, gnd.h - 1, z), q, s.set(w, h, w * (.6 + Math.random() * .8))); im.setMatrixAt(n, m);
        im.setColorAt(n, col.setHSL(.08 + Math.random() * .5, .06, .6 + Math.random() * .3)); n++; } }
    // 台北 101
    const t = ll2xz(121.5645, 25.034); const g0 = this.heightAt(t.x, t.z);
    const seg = [[62, 0, 100], [44, 100, 280], [40, 280, 330], [36, 330, 380], [33, 380, 410], [20, 410, 440], [6, 440, 508]];
    for (const [w, y0, y1] of seg) { m.compose(p.set(t.x, g0 + y0, t.z), q.identity(), s.set(w, y1 - y0, w)); im.setMatrixAt(n, m); im.setColorAt(n, col.setRGB(.55, .75, .7)); n++; }
    im.count = n; im.castShadow = false; im.receiveShadow = true; this.scene.add(im); this.cities = im;
  }
  buildClouds() {
    const plane = new THREE.PlaneGeometry(1, 1); const g = new THREE.InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.attributes.position); g.setAttribute('uv', plane.attributes.uv);
    const MAX = 4000; this.cMax = MAX;
    for (const [n, s] of [['iPos', 3], ['iSize', 1], ['iShade', 1], ['iRot', 1]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s));
    this.cloudU = { map: { value: cloudTex() }, lit: { value: new THREE.Color(1, 1, 1) }, shade: { value: new THREE.Color(.6, .65, .72) }, fogC: { value: new THREE.Color() }, fogD: { value: 1e-5 }, opacity: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.cloudU, vertexShader: cloudVS, fragmentShader: cloudFS, transparent: true, depthWrite: false });
    this.clouds = new THREE.Mesh(g, mat); this.clouds.frustumCulled = false; this.clouds.renderOrder = 2; this.scene.add(this.clouds); this.cloudGeo = g;
  }
  inCloud(p) { const L = this.cloudCl; if (!L) return false; for (const c of L) if (p.y > c.y0 && p.y < c.y1 && Math.abs(p.x - c.x) < c.r && Math.abs(p.z - c.z) < c.r && Math.hypot(p.x - c.x, p.z - c.z) < c.r) return true; return false; }
  makeClouds(weather) {
    const g = this.cloudGeo; const P = g.attributes.iPos.array, S = g.attributes.iSize.array, Sh = g.attributes.iShade.array, R = g.attributes.iRot.array;
    const clusters = weather === 'storm' ? 420 : weather === 'cloudy' ? 300 : 90; let n = 0;
    const base = weather === 'storm' ? 900 : weather === 'cloudy' ? 1500 : 1800;
    this.cloudCl = [];
    for (let c = 0; c < clusters && n < this.cMax - 20; c++) {
      const cx = (Math.random() - .5) * 170000, cz = (Math.random() - .5) * 220000, cy = base + Math.random() * (weather === 'clear' ? 1500 : 900);
      const k = weather === 'clear' ? 6 + Math.random() * 8 : 8 + Math.random() * 10, spread = weather === 'clear' ? 700 : 1300;
      this.cloudCl.push({ x: cx, z: cz, y0: cy - 150, y1: cy + spread * .35 + 250, r: spread * 1.05 });
      for (let i = 0; i < k; i++) { P[n * 3] = cx + (Math.random() - .5) * spread * 2; P[n * 3 + 1] = cy + Math.random() * spread * .35; P[n * 3 + 2] = cz + (Math.random() - .5) * spread * 2;
        S[n] = (weather === 'clear' ? 600 : 1100) + Math.random() * 900; Sh[n] = (P[n * 3 + 1] - cy) / (spread * .35); R[n] = Math.random() * 6.28; n++; }
    }
    g.instanceCount = n; for (const a of ['iPos', 'iSize', 'iShade', 'iRot']) g.attributes[a].needsUpdate = true;
  }
  buildRain() {
    const N = 2400, p = new Float32Array(N * 6); for (let i = 0; i < N; i++) { const x = (Math.random() - .5) * 160, y = (Math.random() - .5) * 120, z = (Math.random() - .5) * 160; p.set([x, y, z, x, y - 2.5, z], i * 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaab4c0, transparent: true, opacity: .35, fog: false })); this.rain.frustumCulled = false; this.rain.visible = false; this.scene.add(this.rain);
  }
  buildStars() {
    const N = 2500, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const u = Math.random(), v = Math.random() * .9 + .08; const th = u * 6.283, ph = Math.acos(1 - v); p.set([Math.sin(ph) * Math.cos(th) * 1e5, Math.cos(ph) * 1e5, Math.sin(ph) * Math.sin(th) * 1e5], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .9 })); this.stars.visible = false; this.scene.add(this.stars);
    const moon = canvasTex(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, '#fffdf0'); gr.addColorStop(.35, '#f4f0dc'); gr.addColorStop(.42, 'rgba(200,210,255,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moon, fog: false, depthWrite: false })); this.moon.scale.setScalar(9000); this.moon.visible = false; this.scene.add(this.moon);
  }
  // time: dawn|day|dusk|night ; weather: clear|cloudy|storm
  setEnvironment(time, weather) {
    this.time = time; this.weather = weather;
    const P = { dawn: [6, 92], day: [52, 160], dusk: [4, 268], night: [-25, 250] }[time];
    const el = P[0] * Math.PI / 180, az = P[1] * Math.PI / 180;
    this.sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)).normalize();
    const night = time === 'night', storm = weather === 'storm', cloudy = weather === 'cloudy';
    for (const s of [this.sky, this.sky2]) { const u = s.material.uniforms; u.turbidity.value = storm ? 18 : cloudy ? 9 : time === 'day' ? 2.2 : 3.5; u.rayleigh.value = storm ? 3.5 : cloudy ? 2.4 : time === 'day' ? 2.6 : 1.8; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .8; u.sunPosition.value.copy(this.sunDir); }
    const fogCol = { dawn: 0xd8b294, day: 0xb3c8da, dusk: 0xd29874, night: 0x0b1220 }[time];
    let fc = new THREE.Color(fogCol); if (cloudy) fc.lerp(new THREE.Color(night ? 0x0a0e14 : 0x9aa2aa), .6); if (storm) fc.set(night ? 0x07090c : 0x4c545c);
    const dens = (storm ? 9e-5 : cloudy ? 3.2e-5 : 1.4e-5) * (night ? 1.3 : 1);
    this.scene.fog = new THREE.FogExp2(fc, dens);
    const useSky = !night && !storm; this.sky.visible = useSky; this.scene.background = useSky ? null : fc.clone();
    // 環境光（反射）
    let env;
    if (useSky) env = this.pmrem.fromScene(this.skyScene, 0, 1, 2000);
    else { const s = new THREE.Scene(); s.background = fc.clone().multiplyScalar(night ? 1.5 : 1.2); env = this.pmrem.fromScene(s); }
    if (this.envRT) this.envRT.dispose(); this.envRT = env; this.scene.environment = env.texture;
    this.scene.environmentIntensity = night ? .25 : storm ? .55 : 1;
    // 光
    const sunCol = { dawn: 0xffb27a, day: 0xfff4e6, dusk: 0xff9a5a, night: 0x8ea8ff }[time];
    this.sun.color.set(sunCol); this.sun.intensity = night ? .25 : storm ? .6 : cloudy ? 1.6 : (time === 'day' ? 3.2 : 2.2);
    this.lightDir = night ? new THREE.Vector3(-.3, .7, .4).normalize() : this.sunDir.clone();
    this.hemi.color.set(night ? 0x223355 : storm ? 0x7d8792 : 0xbcd4f0); this.hemi.groundColor.set(night ? 0x0a0c10 : 0x3d4a30); this.hemi.intensity = night ? .35 : storm ? .9 : .8;
    this.r.toneMappingExposure = night ? .55 : storm ? .7 : time === 'day' ? .5 : .55;
    this.stars.visible = night && !storm; this.moon.visible = night && !storm;
    this.rain.visible = storm;
    this.cityMat.emissiveIntensity = night ? 1.2 : (time === 'dusk' || storm) ? .35 : 0;
    for (const b of Object.values(this.bases)) b.lights.material.opacity = night ? 1 : storm ? .8 : .25;
    // 雲色
    const U = this.cloudU; U.fogC.value.copy(fc); U.fogD.value = dens;
    if (night) { U.lit.value.set(0x3a4252); U.shade.value.set(0x161a22); } else if (storm) { U.lit.value.set(0x8a9198); U.shade.value.set(0x3a4046); }
    else if (time === 'day') { U.lit.value.set(cloudy ? 0xe8ecf0 : 0xffffff); U.shade.value.set(cloudy ? 0x8d96a0 : 0xa9b6c6); }
    else { U.lit.value.set(time === 'dawn' ? 0xffd2a8 : 0xffb08a); U.shade.value.set(0x7b6f80); }
    U.opacity.value = storm ? .95 : 1;
    this.makeClouds(weather);
  }
  update(dt, cam, focus) {
    this.t += dt; const t = this.t, U = this.waterU;
    U.uO1.value.set(t * .012, t * .007); U.uO2.value.set(-t * .005, t * .009); U.uO3.value.set(t * .0016, -t * .001);
    const f = focus || cam.position;
    this.sun.position.copy(f).addScaledVector(this.lightDir, 400); this.sun.target.position.copy(f);
    this.ocean.position.x = Math.round(cam.position.x / 2000) * 2000; this.ocean.position.z = Math.round(cam.position.z / 2000) * 2000;
    this.ocean.material.normalMap.offset.set(-this.ocean.position.x / 133.33, this.ocean.position.z / 133.33);
    this.stars.position.copy(cam.position); this.moon.position.copy(cam.position).addScaledVector(this.lightDir, 90000); this.sky.position.copy(cam.position);
    for (const b of Object.values(this.bases)) { const pa = b.flag.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i) + 2.25; pa.setZ(i, Math.sin(x * 1.6 - t * 6) * .25 * x / 4.5); } pa.needsUpdate = true; }
    if (this.rain.visible) { this.rain.position.copy(cam.position); const p = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < p.length; i += 6) { p[i + 1] -= 60 * dt; p[i + 4] -= 60 * dt; if (p[i + 1] < -60) { p[i + 1] += 120; p[i + 4] += 120; } } this.rain.geometry.attributes.position.needsUpdate = true;
      this.flash = Math.max(0, this.flash - dt * 3); if (Math.random() < dt * .08) this.flash = 1;
      this.hemi.intensity = .9 + this.flash * 4; }
  }
}
