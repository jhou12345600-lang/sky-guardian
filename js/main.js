import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { World } from './world.js';
import { buildJet, buildAircraft, spinRotors, GEAR_H } from './aircraft.js';
import { Flight, esc } from './flight.js';
import { Input, AXIS_FUNCS, BTN_FUNCS, defaultPadMap } from './input.js';
import { Net } from './net.js';
import { Sound } from './audio.js';
import { JETS, BASES, RANKS, NPCS, MISSION_TYPES, INTL, STAGE_POOLS, HELI_POOLS, ENEMY_TYPES, COMBAT_TYPES, CATS, isHeli, armed, MEDALS, npcRank } from './data.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const D2R = Math.PI / 180, KEY = 'skyguardian_tw_v1';
const TIME = { dawn: '日出', day: '白天', dusk: '日落', night: '夜間' }, WX = { clear: '晴天', cloudy: '陰天', storm: '暴雨' };
// ---------- 存檔 ----------
function defSave() { return { v: 1, pilot: null, jet: 'f16', rank: 0, rankMissions: 0, missions: 0, success: 0, hours: 0, safetySum: 0, formSum: 0, day: 1, history: [],
  npcs: Object.fromEntries(NPCS.map(n => [n.id, { skill: n.skill, form: n.form, bond: 20, sorties: 0 }])), settings: { quality: 'high', easy: true, simple: true, invert: false, vol: .7, view: 'chase', fov: 70, shake: true, pads: {} } }; }
function loadSave() { const d = defSave(); try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1) { Object.assign(d, s); d.settings = Object.assign(defSave().settings, s.settings); for (const n of NPCS) d.npcs[n.id] = Object.assign({ skill: n.skill, form: n.form, bond: 20, sorties: 0 }, s.npcs && s.npcs[n.id]); } } catch (e) { } return d; }
function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } }
const save = loadSave();
const avg = (k) => save.missions ? save[k] / save.missions : 0;
function reqs() { const R = RANKS[save.rank]; if (save.rank >= 9) return null; const rate = save.missions ? save.success / save.missions : 0;
  return [['本階成功任務', `${save.rankMissions} / ${R.need}`, save.rankMissions >= R.need, save.rankMissions / R.need], ['累積飛行時數', `${save.hours.toFixed(1)} / ${R.hours} 小時`, save.hours >= R.hours, save.hours / R.hours],
    ['任務成功率', `${Math.round(rate * 100)}% / ${Math.round(R.rate * 100)}%`, rate >= R.rate, rate / R.rate], ['飛行安全平均', `${Math.round(avg('safetySum'))} / ${R.safety}`, avg('safetySum') >= R.safety, avg('safetySum') / R.safety],
    ['編隊合作平均', `${Math.round(avg('formSum'))} / ${R.form}`, avg('formSum') >= R.form, R.form ? avg('formSum') / R.form : 1]]; }
const checkReady = () => { const r = reqs(); return !!r && r.every(x => x[2]); };

// ---------- 渲染 ----------
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(62, 1, .05, 200000);
let composer, bloom;
function setQuality() { const q = save.settings.quality; renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 1.5 : q === 'mid' ? 1 : .75)); renderer.shadowMap.enabled = q !== 'low';
  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .25, .4, 3.5); if (q === 'high') composer.addPass(bloom); composer.addPass(new OutputPass()); resize(); }
const hudCv = $('#hud'), hudCtx = hudCv.getContext('2d');
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) composer.setSize(w, h);
  const d = Math.min(2, devicePixelRatio); hudCv.width = w * d; hudCv.height = h * d; if (gCam) { gCam.aspect = w / h; gCam.updateProjectionMatrix(); } }
addEventListener('resize', resize);

const world = new World(renderer, scene);
const input = new Input(canvas, save.settings); const sound = new Sound(); sound.setVol(save.settings.vol);
const app = { $, save, input, sound, scene, camera, world, hudCv, hudCtx, radar: $('#radar'), radarRange: 40000, banner, debrief, pauseFlight }; const net = app.net = new Net(app);
let state = 'loading', flight = null, paused = false, curMission = null, hist = [];
addEventListener('pointerdown', () => sound.init(), { once: true }); addEventListener('keydown', () => sound.init(), { once: true });

// ---------- 畫面切換 ----------
function show(id, push = true) { if (push && state !== id && !['loading', 'flight', 'debrief'].includes(state) && id !== 'flight') hist.push(state); state = id; $$('.screen').forEach(s => s.classList.toggle('on', s.id === id || (id === 'pause' && s.id === 'flightUI')));
  input.active = id === 'flight' || id === 'select'; if (id === 'flight') $('#flightUI').classList.add('on'); if (id !== 'flight' && id !== 'pause') hudCtx.clearRect(0, 0, hudCv.width, hudCv.height);
  const f = { saves: renderSaves, menu: renderMenu, select: renderSelect, map: renderMap, career: renderCareer, settings: renderSettings, controls: renderControls, profile: renderProfile, room: renderRoom }[id]; f && f(); focusFirst(); }
function back() { if (state === 'pause') return resume(); const p = hist.pop() || 'menu'; if (p === 'pause' && flight) { state = 'pause'; $$('.screen').forEach(s => s.classList.toggle('on', s.id === 'pause' || s.id === 'flightUI')); return; } show(p === 'flight' || p === 'pause' ? 'menu' : p, false); }
$$('[data-back]').forEach(b => b.onclick = back);
let bannerT; function banner(t, sub = '', ms = 2500) { const b = $('#banner'); b.querySelector('b').textContent = t; b.querySelector('span').textContent = sub; b.style.opacity = 1; clearTimeout(bannerT); bannerT = setTimeout(() => b.style.opacity = 0, ms); }

// ---------- 主選單與展示 ----------
const show3 = {};
function setupShowroom() {
  for (const k in show3) if (show3[k] && show3[k].isObject3D) scene.remove(show3[k]); for (const k in show3) delete show3[k];
  if (!JETS[save.jet]) save.jet = 'f16';
  const id = save.jet, b = BASES[JETS[id].home]; world.setEnvironment('day', 'clear');
  const m = show3[id] = buildAircraft(id, { serial: JETS[id].serial }); const lx = 300, lz = 0;
  m.position.set(b.x + b.rx * lx - b.fx * lz, b.elev + GEAR_H, b.z + b.rz * lx - b.fz * lz); m.rotation.y = -b.hdg * D2R + Math.PI / 2 + .5; scene.add(m);
  show3.base = b; const bs = new THREE.Box3().setFromObject(m).getBoundingSphere(new THREE.Sphere()); show3.rad = bs.radius;
}
let orbit = 0, selRot = 0;
function updateShowroom(dt) {
  if (!show3[save.jet] && JETS[save.jet]) setupShowroom(); const m = show3[save.jet]; if (!m) return; orbit += dt * .07; const t = m.position; if (m.userData.heli) { m.userData.rpm = state === 'select' ? .35 : 0; spinRotors(m, dt); } const big = Math.max(1, (show3.rad || 9) / 9.5);
  if (state === 'select') { if (!input.drag) selRot += dt * .15; const a = selRot - input.lookX; camera.position.set(t.x + Math.cos(a) * 19 * big, t.y + 3.2 - input.lookY * 4, t.z + Math.sin(a) * 19 * big); camera.up.set(0, 1, 0); camera.lookAt(t.x, t.y + .4, t.z); camera.fov = 45; }
  else { const a = orbit; camera.position.set(t.x + Math.cos(a) * 26 * big, t.y + 4 + Math.sin(a * .7) * 1.5, t.z + Math.sin(a) * 26 * big); camera.up.set(0, 1, 0); camera.lookAt(t.x - Math.cos(a) * 2, t.y + 1.5, t.z - Math.sin(a) * 2); camera.fov = 50; }
  camera.updateProjectionMatrix(); world.update(dt, camera, t);
}
function renderMenu() { $('#startLabel').textContent = save.pilot ? '生涯模式・任務中心' : '開始生涯'; renderPilotCard(); }
function renderPilotCard() { const p = save.pilot; const R = RANKS[save.rank]; const pct = save.rank >= 9 ? 100 : Math.min(100, save.rankMissions / R.need * 100);
  $('#pilotCard').innerHTML = `<svg width="46" height="46"><use href="#emblem"/></svg><div><b>${p ? esc(p.name) + '「' + esc(p.call) + '」' : '尚未建立飛行員'}</b><div class="rk">${R.name}・Lv.${save.rank + 1}</div><div class="pbar"><i style="width:${pct}%"></i></div><div class="muted num" style="font-size:12px">${save.rank >= 9 ? '最高階' : `本階任務 ${save.rankMissions}/${R.need}`}・${JETS[save.jet].short}</div></div>`; }
$('#mainnav').onclick = e => { const b = e.target.closest('button'); if (!b) return; sound.init(); sound.click(); const g = b.dataset.go;
  if (g === 'career-start') show(save.pilot ? 'map' : 'profile'); else if (g === 'quit') banner('進度已自動儲存', '可以直接關閉這個視窗', 3000); else show(g); };

// ---------- 飛行員資料 ----------
function ladderHTML() { return RANKS.map((r, i) => `<div class="${i === save.rank ? 'cur' : i < save.rank ? 'past' : ''}"><span class="n">${i + 1}</span><div><b>${r.name}</b><div class="muted" style="font-size:13px">${r.desc}</div></div><span class="muted" style="font-size:13px">${i < 9 ? `${r.need} 任務＋考核` : '最高榮譽'}</span></div>`).join(''); }
function renderProfile() { $('#pLadder').innerHTML = ladderHTML(); if (save.pilot) { $('#pName').value = save.pilot.name; $('#pCall').value = save.pilot.call; } $('#pDiff').value = save.settings.easy ? 'easy' : 'sim'; $('#pMode').value = save.settings.simple !== false ? 'simple' : 'pro'; }
$('#pSave').onclick = () => { const n = $('#pName').value.trim() || '周昱廷', c = $('#pCall').value.trim() || '雷霆'; save.pilot = { name: n, call: c, since: new Date().toISOString().slice(0, 10) }; save.settings.easy = $('#pDiff').value === 'easy'; save.settings.simple = $('#pMode').value === 'simple'; persist(); hist = ['menu']; show('select'); selFromProfile = true; };
let selFromProfile = false;

// ---------- 選機 ----------
let selCat = null;
function renderSelect() {
  if (!JETS[save.jet]) save.jet = 'f16'; const j = JETS[save.jet]; if (!selCat) selCat = j.cat;
  $('#jetTabs').innerHTML = Object.entries(CATS).map(([k, n]) => `<button data-c="${k}" class="${k === selCat ? 'sel' : ''}">${n}（${Object.values(JETS).filter(x => x.cat === k).length}）</button>`).join('');
  $('#jetCards').innerHTML = Object.values(JETS).filter(x => x.cat === selCat).map(x => `<button data-j="${x.id}" class="${x.id === save.jet ? 'sel' : ''}"><b>${x.short}</b><small>${x.tag}</small><div class="muted" style="font-size:12px">駐地：${BASES[x.home].name}</div></button>`).join('');
  const H = j.cat === 'heli', f = j.fm; const wpn = `${f.gun === false ? '無機槍' : H ? '機砲／艙門機槍' : '機砲'}・${f.missiles ? `飛彈 ${f.missiles} 枚` : '無飛彈'}`;
  $('#jetInfo').innerHTML = `<h2 style="font-size:24px">${j.name}</h2><div class="muted" style="margin-bottom:10px">${CATS[j.cat]}・${j.tag}・機號 <span class="num">${j.serial}</span></div><p style="margin:0 0 12px;font-size:15px">${j.desc}</p>
  ${Object.entries(j.stats).map(([k, v]) => `<div class="stat"><span>${k}</span><div class="pbar"><i style="width:${v}%"></i></div><span class="num">${v}</span></div>`).join('')}
  <dl class="kv" style="margin-top:12px;font-size:14px">${H ? `<dt>最大速度</dt><dd class="num">${Math.round(f.vmax * 3.6)} km/h</dd><dt>爬升率</dt><dd class="num">${f.climb} m/s</dd>` : `<dt>最大 G</dt><dd class="num">${f.maxG} G</dd><dt>失速速度</dt><dd class="num">${Math.round(f.stall * 1.944)} kt</dd>`}<dt>武裝</dt><dd>${wpn}</dd><dt>駐防基地</dt><dd>${BASES[j.home].name}（${BASES[j.home].wing}）</dd></dl>`;
}
$('#jetTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; selCat = b.dataset.c; sound.click(); renderSelect(); };
$('#jetCards').onclick = e => { const b = e.target.closest('button'); if (!b) return; save.jet = b.dataset.j; sound.click(); setupShowroom(); renderSelect(); };
$('#jetOk').onclick = () => { persist(); setupShowroom(); net.updateMe(); if (net.active) { show('room'); return; } if (selFromProfile || hist.at(-1) === 'menu' && save.pilot && !save.missions) { selFromProfile = false; show('map'); } else back(); };

// ---------- 地球 ----------
let gScene, gCam, globe, gData = [], gMarkers = [], gDrag = null, gZoom = 230, missions = [], selM = 0;
async function buildGlobe() {
  gData = await fetch('data/world.json').then(r => r.json()).catch(() => []);
  gScene = new THREE.Scene(); gCam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 5000); gCam.position.set(0, 0, gZoom);
  const W = 4096, H = 2048, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0b2742'); gr.addColorStop(.5, '#0f3d66'); gr.addColorStop(1, '#0b2742'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const X = lon => (lon + 180) / 360 * W, Y = lat => (90 - lat) / 180 * H;
  const dn = (cn) => { try { return new Intl.DisplayNames(['zh-Hant-TW'], { type: 'region' }).of(cn); } catch (e) { return null; } };
  for (const c of gData) { c.zh = c.c === 'TW' ? '台灣' : (c.c && dn(c.c)) || c.n; let bb = [999, 999, -999, -999];
    const lat0 = c.r[0] ? c.r[0][1] : 0, lon0 = c.r[0] ? c.r[0][0] : 0; const desert = (lat0 > 12 && lat0 < 36 && lon0 > -18 && lon0 < 75) || (lat0 < -18 && lat0 > -32 && lon0 > 115 && lon0 < 145) || (lat0 > 25 && lat0 < 45 && lon0 > -120 && lon0 < -100);
    const h = (c.n.length * 37) % 20;
    g.fillStyle = c.c === 'TW' ? '#e8c16a' : Math.abs(lat0) > 62 || c.n === 'Antarctica' ? '#e6edf2' : desert ? `hsl(${34 + h * .3},38%,${52 + h * .4}%)` : `hsl(${95 + h},${28 + h}%,${30 + h * .5}%)`;
    g.strokeStyle = c.c === 'TW' ? '#fff' : 'rgba(235,245,255,.45)'; g.lineWidth = c.c === 'TW' ? 4 : 1.6;
    for (const r of c.r) { for (let i = 0; i < r.length; i += 2) { bb[0] = Math.min(bb[0], r[i]); bb[2] = Math.max(bb[2], r[i]); bb[1] = Math.min(bb[1], r[i + 1]); bb[3] = Math.max(bb[3], r[i + 1]); }
      for (const off of [0, -360, 360]) { g.beginPath(); let pl = r[0]; for (let i = 0; i < r.length; i += 2) { let lo = r[i]; while (lo - pl > 180) lo -= 360; while (pl - lo > 180) lo += 360; pl = lo; const x = X(lo + off), y = Y(r[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill(); g.stroke(); } }
    c.bb = bb; }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  globe = new THREE.Group(); gScene.add(globe);
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(100, 96, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: .85, metalness: 0 })));
  const atm = new THREE.Mesh(new THREE.SphereGeometry(106, 64, 48), new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); v=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 n; varying vec3 v; void main(){ float f=pow(1.0-abs(dot(n,v)),2.2); gl_FragColor=vec4(0.35,0.65,1.0,1.0)*f*1.4; }' })); gScene.add(atm);
  gScene.add(new THREE.AmbientLight(0x8899bb, 1.1)); const sl = new THREE.DirectionalLight(0xffffff, 2.2); sl.position.set(-200, 120, 260); gScene.add(sl);
  const sp = new Float32Array(3000 * 3); for (let i = 0; i < sp.length; i++) sp[i] = (Math.random() - .5) * 3000; const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); gScene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false })));
  // 標記
  const lab = $('#gLabels'); const mk = (lon, lat, text, cls, info) => { const el = document.createElement('div'); el.className = 'glabel ' + cls; el.textContent = text; lab.appendChild(el);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(cls === 'tw' ? 1.3 : 1, 12, 8), new THREE.MeshBasicMaterial({ color: cls === 'lock' ? 0x8899aa : cls === 'tw' ? 0xffd36b : 0x5dd6ff })); dot.position.copy(ll3(lon, lat, 100.6)); globe.add(dot); gMarkers.push({ el, dot, info }); };
  mk(121, 23.7, '台灣空軍基地群（可飛行）', 'tw');
  for (const b of INTL) mk(b.lon, b.lat, `${b.name}・${b.region}`, 'lock', b);
  focusGlobe(121, 23.7);
  const cvs = canvas; cvs.addEventListener('pointerdown', e => { if (state === 'map') gDrag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => gDrag = null);
  addEventListener('pointermove', e => { if (state !== 'map') return; if (gDrag) { globe.rotation.y += (e.clientX - gDrag.x) * .004 * gZoom / 230; globe.rotation.x = Math.max(-1.3, Math.min(1.3, globe.rotation.x + (e.clientY - gDrag.y) * .004 * gZoom / 230)); gDrag = { x: e.clientX, y: e.clientY }; } hover(e); });
  cvs.addEventListener('wheel', e => { if (state !== 'map') return; gZoom = Math.max(125, Math.min(420, gZoom * (1 + Math.sign(e.deltaY) * .08))); e.preventDefault(); }, { passive: false });
}
function ll3(lon, lat, r = 100) { const ph = (lon + 180) * D2R, th = (90 - lat) * D2R; return new THREE.Vector3(-r * Math.cos(ph) * Math.sin(th), r * Math.cos(th), r * Math.sin(ph) * Math.sin(th)); }
function focusGlobe(lon, lat) { const p = ll3(lon, lat); globe.rotation.set(lat * D2R, -Math.atan2(p.x, p.z), 0, 'XYZ'); }
const ray = new THREE.Raycaster();
function hover(e) { const tip = $('#countryTip'); if (!globe) return; ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1), gCam);
  const h = ray.intersectObject(globe.children[0])[0]; if (!h) { tip.style.display = 'none'; return; } const lon = h.uv.x * 360 - 180, lat = h.uv.y * 180 - 90;
  const c = gData.find(c => lon >= c.bb[0] && lon <= c.bb[2] && lat >= c.bb[1] && lat <= c.bb[3] && c.r.some(r => pip(lon, lat, r)));
  if (c) { tip.style.display = 'block'; tip.textContent = c.zh + (c.c === 'TW' ? '・本階段可飛行' : ''); tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 10 + 'px'; } else tip.style.display = 'none'; }
function pip(x, y, r) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function updateGlobe(dt) { if (!globe) return; gCam.position.set(0, 0, gZoom); gCam.lookAt(0, 0, 0); if (!gDrag) globe.rotation.y += dt * .004;
  const cp = gCam.position.clone().normalize(); for (const m of gMarkers) { const w = m.dot.getWorldPosition(new THREE.Vector3()); const vis = w.clone().normalize().dot(cp) > .15; const p = w.project(gCam);
    m.el.style.display = vis ? 'block' : 'none'; m.el.style.left = (p.x + 1) / 2 * innerWidth + 'px'; m.el.style.top = (1 - p.y) / 2 * innerHeight + 'px'; } }

// ---------- 任務中心 ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const TEMP_ENEMY = ['patrol', 'sea', 'night', 'weather', 'escort', 'recon', 'sar', 'medevac', 'rescue', 'pattern'];
function genMissions() {
  const R = rng(save.day * 7919 + save.missions * 31 + 7); const pick = a => a[(R() * a.length) | 0]; const home = JETS[save.jet].home; const H = isHeli(save.jet), A = armed(save.jet);
  const ok = t => { const T = MISSION_TYPES[t]; return T && !(T.heli && !H) && !(T.jet && H) && !(T.armed && !A) && !(T.unarmed && A); };
  const pool = (H ? HELI_POOLS : STAGE_POOLS)[save.rank].filter(ok);
  let types = [...new Set(pool.slice().sort(() => R() - .5))].slice(0, 5);
  if (save.rank === 0 && !types.includes('pattern')) types[0] = 'pattern';
  if (!types.some(t => ENEMY_TYPES.includes(t))) { const en = pool.filter(t => ENEMY_TYPES.includes(t)); if (en.length) types[types.length - 1] = pick(en); } // 每一階段都可能有敵機任務
  if (!types.some(t => COMBAT_TYPES.includes(t))) { const cb = pool.filter(t => COMBAT_TYPES.includes(t)); if (cb.length) types[types.length - (types.length > 2 ? 2 : 1)] = pick(cb); } // 每一階段每天都有真正的空戰任務
  const nt = save.rank >= 2 ? ['day', 'dusk', 'night', 'dawn'] : ['day', 'dawn', 'dusk'];
  const conf = { pattern: [['dawn', 'day', 'dusk'], ['clear', 'clear', 'cloudy'], 1], patrol: [nt, ['clear', 'cloudy'], 2], sea: [['day', 'dusk', 'dawn'], ['clear', 'cloudy'], 1],
    weather: [['day', 'dusk'], save.rank >= 2 ? ['cloudy', 'storm'] : ['cloudy'], 1], night: [['night'], ['clear', 'cloudy'], 1], rescue: [['day', 'dawn'], ['clear', 'cloudy'], 3], formation: [['day', 'dawn'], ['clear'], 2], drill: [['day', 'dusk'], ['clear', 'cloudy'], 2], escort: [['day', 'dusk'], ['clear', 'cloudy'], 2], intercept: [save.rank >= 4 ? ['day', 'dusk', 'night', 'dawn'] : ['day', 'dawn', 'dusk'], ['clear', 'cloudy'], 2], cap: [['day', 'dusk', 'dawn'], ['clear', 'cloudy'], 3],
    uav: [nt, ['clear', 'cloudy'], 2], scramble: [nt, ['clear', 'cloudy'], 1], recon: [['day', 'dawn', 'dusk'], ['clear', 'cloudy'], 1], sar: [['day', 'dawn', 'dusk'], ['clear', 'cloudy'], 1], medevac: [['day', 'dusk', 'dawn'], ['clear', 'cloudy'], 1], hinf: [['day', 'dusk', 'dawn'], ['clear', 'cloudy'], 2], dogfight: [nt, ['clear', 'cloudy'], 2], defend: [nt, ['clear', 'cloudy'], 2], evade: [['day', 'dusk', 'dawn'], ['clear', 'cloudy'], 1] };
  const out = types.map((t, i) => { const [ts, ws, mw] = conf[t]; const base = R() < .6 ? home : pick(Object.keys(BASES)); const T = MISSION_TYPES[t];
    return { id: `${save.day}-${i}`, type: t, base, time: pick(ts), weather: pick(ws), maxWing: mw, title: `${T.name}・${BASES[base].name}`, desc: T.desc + (TEMP_ENEMY.includes(t) ? (A ? '（任務中可能遭遇敵機伏擊或不明機）' : '（任務中可能出現不明機或無人機）') : ''), xp: 60 + save.rank * 15 + i * 10 + (T.enemy ? 20 : 0) + (T.combat ? 25 : 0) }; });
  if (A) ['gauntlet', 'ace'].forEach((t, j) => { const T = MISSION_TYPES[t]; out.push({ id: `${save.day}-c${j}`, type: t, base: home, time: pick(['day', 'dusk', 'dawn']), weather: pick(['clear', 'cloudy']), maxWing: t === 'ace' ? 1 : 2, title: `⚔ 空戰挑戰・${T.name}`, desc: T.desc, xp: 130 + save.rank * 20 + j * 30, challenge: true }); }); // 每天固定的刺激空戰挑戰
  if (checkReady()) { const nx = RANKS[save.rank + 1]; out.unshift({ id: 'chk' + save.day, type: 'check', checkType: save.rank >= 2 ? 'patrol' : 'pattern', check: true, base: home, time: 'day', weather: save.rank >= 4 ? 'cloudy' : 'clear', maxWing: save.rank >= 3 ? 2 : 1,
    title: `升階考核：${nx.name}`, desc: `通過本次考核飛行（總評 80 分以上且安全落地），即可晉升為「${nx.name}」。`, xp: 300 }); }
  return out;
}
function renderMap() { missions = genMissions(); selM = Math.min(selM, missions.length - 1); $('#dayLbl').textContent = `第 ${save.day} 天・${RANKS[save.rank].name}・${JETS[save.jet].short}`;
  $('#mapLegend').innerHTML = `<div style="margin-bottom:6px"><span class="tag" style="background:#e8c16a;color:#1b1300">台灣</span> 本階段飛行區域：6 座空軍基地</div>` + INTL.map(b => `<div class="muted" style="font-size:13px">🔒 ${b.name}（${b.region}）— 國際交流，需「${RANKS[b.open].name}」並於後續階段開放</div>`).join('');
  drawMList(); }
function drawMList() { $('#mList').innerHTML = missions.map((m, i) => { const T = m.check ? { name: '考核' } : MISSION_TYPES[m.type];
  return `<button data-i="${i}" class="${i === selM ? 'sel' : ''}"><div class="tt"><span>${m.check ? '<span class="tag chk">考核</span>' : ''}${m.challenge ? '<span class="tag chk" style="background:#c0392b;color:#fff">刺激空戰</span>' : ''}${esc(m.title)}</span></div><div class="meta">${TIME[m.time]}・${WX[m.weather]}・隊友上限 ${m.maxWing}・經驗 +${m.xp}</div></button>`; }).join('');
  const m = missions[selM]; if (!m) return; $('#mDetail').innerHTML = `<p style="margin:0;font-size:14px">${esc(m.desc)}</p>`; }
$('#mList').onclick = e => { const b = e.target.closest('button'); if (!b) return; selM = +b.dataset.i; sound.click(); drawMList(); };
$('#mAccept').onclick = () => { curMission = missions[selM]; openBrief(curMission); };
// ---------- 簡報 ----------
let wingSel = [];
function openBrief(m) { show('brief'); const B = BASES[m.base]; $('#bTitle').textContent = m.title; $('#bSub').textContent = `${B.name}（${B.wing}）・${TIME[m.time]}・${WX[m.weather]}`; $('#bDesc').textContent = m.desc;
  const T = m.check ? m.checkType : m.type; const objs = { pattern: ['起飛', '離場邊、側風邊、順風邊、五邊航線', '降落'], patrol: ['起飛', '依序通過 3 個巡邏航點', '返場降落'], sea: ['起飛', '飛往巡邏海域', '低空識別 3 艘船隻', '返場降落'], weather: ['起飛', '在惡劣天候中通過 2 個航點', '返場降落'],
    night: ['起飛', '夜間通過 2 個航點', '夜間降落'], rescue: ['起飛', '飛往最後已知位置', '找到信號煙並盤旋 20 秒', '返場降落'], formation: ['起飛', '到領隊右後方僚機位置', '保持隊形 75 秒', '返場降落'], drill: ['起飛', '進入海上訓練空域', '用機槍或飛彈（訓練彈）判定擊落假想敵', '返場降落'], escort: ['起飛', '與運輸機會合', '護送至目的地基地' + (save.rank >= 5 ? '（可能遭敵機攔截）' : ''), '返場降落'], intercept: ['起飛', '飛往攔截空域', '靠近不明機 2 公里內伴飛 15 秒驅離（不可對不明機開火）', '若對方轉為敵對：允許開火擊落', '返場降落'], cap: ['起飛', '進入空中戰鬥巡邏空域', '與隊友擊落全部敵機', '返場降落'],
    uav: ['起飛', '飛往無人機出沒海域', '靠近無人機伴飛 15 秒驅離（不可先開火）', '若對方轉為敵對：允許擊落', '返場降落'], scramble: ['緊急起飛', '高速飛往攔截點', '伴飛驅離不明機；轉為敵對則允許開火', '返場降落'],
    recon: ['起飛', '低空（離地 900 公尺以下）飛越 2 個偵照目標', '返場降落'], sar: ['起飛', '飛往救生筏位置', '低空懸停在救生筏正上方 10 秒完成吊掛', '把人員送回基地降落'],
    medevac: ['起飛', '飛往臨時降落場', '在降落場標記內降落，等待傷患登機', '起飛把傷患送回基地降落'], hinf: ['起飛', '前往海岸防區', '以機砲或飛彈擊落全部敵方直升機（可能有增援）', '返場降落'], dogfight: ['起飛', '前往交戰空域', '迎戰並擊落全部敵機', '注意後續增援波次', '返場降落'], evade: ['起飛', '前往任務區域', '遭敵直升機追擊：低空閃避、放熱焰彈，撐到支援抵達', '安全返回基地降落'], defend: ['緊急起飛', '全速攔截低空突襲的敵攻擊機', '在敵機抵達目標前全部擊落（突破即任務失敗）', '返場降落'] }[T] || ['起飛', '完成任務目標', '返場降落'];
  $('#bObj').innerHTML = objs.map(o => `<li>${o}</li>`).join(''); $('#bKV').innerHTML = `<dt>機型</dt><dd>${JETS[save.jet].name}</dd><dt>出發基地</dt><dd>${B.name}</dd><dt>天候</dt><dd>${TIME[m.time]}・${WX[m.weather]}</dd><dt>武裝</dt><dd>${JETS[save.jet].fm.gun === false ? '無機槍' : `機槍 ${save.settings.simple !== false ? 1020 : 510} 發`}・${JETS[save.jet].fm.missiles ? `飛彈 ${Math.round(JETS[save.jet].fm.missiles * (save.settings.simple !== false ? 1.5 : 1))} 枚` : '無飛彈'}・熱焰彈 30</dd><dt>任務階段</dt><dd>第 ${save.rank + 1} 階・${RANKS[save.rank].name}</dd><dt>操作</dt><dd>${save.settings.simple !== false ? '簡易操作（自動油門・自動瞄準）' : '專業操作'}・${save.settings.easy ? '一般' : '擬真'}</dd>${m.check ? '<dt>合格標準</dt><dd>總評 80 分以上且安全落地</dd>' : ''}`;
  const sorted = NPCS.slice().sort((a, b) => save.npcs[b.id].bond - save.npcs[a.id].bond); wingSel = sorted.slice(0, m.maxWing).map(n => n.id); if (T === 'formation' && !wingSel.length) wingSel = [NPCS[0].id]; drawWing(m); $('#bKeys').innerHTML = isHeli(save.jet) ? '直升機操作：W/S 上升／下降、A/D 左右轉向、Shift 加速前進、F 減速（可懸停、倒飛）、空白鍵 開火、R 切換武器、按住 E 自動追擊、N 自動航點、<b>L 自動返航並降落在停機坪</b>、C 或 F1–F4 視角、1–6 隊友指令、P 暫停。按 W 即可垂直起飛。' : save.settings.simple !== false ? '簡易操作：W/S 爬升俯衝、A/D 轉彎、Shift 加速、F 減速、<b>空白鍵 開火、R 切換機槍／飛彈、按住 E 自動追擊瞄準敵機</b>、N 自動航點、L 自動返航降落、C 或 F1–F4 切換視角、滾輪縮放、按住 Q 看目標、X 回頭看、1–6 隊友指令、P 暫停。起飛與起落架全自動。' : '專業操作：W/S 俯仰、A/D 滾轉、Q/E 方向舵、R/F 油門（T 後燃器）、G 起落架、B 煞車、Z 減速板、空白鍵 開火、Y 切換武器、C 視角、按住 V 自動追擊、N 自動航點、L 自動返航降落、1–6 隊友指令、P 暫停。'; }
function drawWing(m) { $('#bWingHint').textContent = `（最多 ${m.maxWing} 名，已選 ${wingSel.length}）${(m.check ? m.checkType : m.type) === 'formation' ? '・第一位擔任領隊' : ''}`;
  $('#bWing').innerHTML = NPCS.map(n => { const s = save.npcs[n.id]; return `<button data-n="${n.id}" class="${wingSel.includes(n.id) ? 'sel' : ''}"><div class="nm"><i style="background:${n.color}"></i>${n.call}・${n.name}</div><div class="muted" style="font-size:13px">${n.role}</div>
  <div class="stat"><span>技術</span><div class="pbar"><i style="width:${s.skill * 100}%"></i></div><span class="num">${Math.round(s.skill * 100)}</span></div><div class="stat"><span>默契</span><div class="pbar"><i style="width:${s.bond}%;background:var(--gold)"></i></div><span class="num">${Math.round(s.bond)}</span></div><div class="muted" style="font-size:12px">同飛 ${s.sorties} 次</div></button>`; }).join(''); }
$('#bWing').onclick = e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.n, m = curMission; if (wingSel.includes(id)) wingSel = wingSel.filter(x => x !== id); else if (wingSel.length < m.maxWing) wingSel.push(id); else { wingSel.shift(); wingSel.push(id); } sound.click(); drawWing(m); };
$('#bBack').onclick = () => show('map');
$('#bGo').onclick = () => startFlight();
function startFlight(mpM) { if (net.active && !net.host && !mpM) { banner('房主才能選任務', '請等房主出發', 1800); return; }
  if (mpM) curMission = mpM; if (net.active && net.host) { const order = [...net.players.keys()]; net.inFlight = true; net.emitLobby(); const base = Object.assign({}, curMission, { wingmen: [], check: false, title: `連線任務・${curMission.title.replace(/^升階考核：/, '')}` }); order.forEach((id, i) => { if (id !== net.myId) net.sendTo(id, { t: 'start', m: Object.assign({}, base, { mp: { slot: i } }) }); }); curMission = Object.assign({}, curMission, { mp: { slot: 0 } }); }
  const m = Object.assign({}, curMission, { wingmen: mpM ? [] : wingSel.slice() }); if ((m.check ? m.checkType : m.type) === 'formation' && !m.wingmen.length) m.wingmen = [NPCS[0].id];
  for (const k in show3) if (show3[k].isObject3D) show3[k].visible = false; if (flight) flight.dispose(); flight = new Flight(app); flight.start(m); paused = false; hist = ['menu', 'map']; show('flight'); }
function pauseFlight() { paused = true; $('#pauseInfo').textContent = curMission.title; show('pause'); }
function resume() { paused = false; input.events.length = 0; hist = hist.filter(h => h !== 'pause'); show('flight'); }
$('#pResume').onclick = resume; $('#pSaves').onclick = () => show('saves'); $('#pRestart').onclick = () => { if (net.active) { banner('連線任務無法重新開始', '可以放棄任務後回到房間', 1800); return; } startFlight(); }; $('#pSet').onclick = () => { show('settings'); };
$('#pAbort').onclick = () => { paused = false; show('flight'); flight.finish(false, '放棄任務'); flight.endT = .01; };

// ---------- 結算與升階 ----------
function debrief(r) {
  const S = save, m = r.m; let promoted = false, checkFail = false;
  S.missions++; if (r.ok) S.success++; S.kills = (S.kills || 0) + (m.type === 'drill' ? 0 : r.kills); S.hours += r.hours; S.safetySum += r.safety; S.formSum += r.form;
  if (m.check) { if (r.ok && r.total >= 80) { S.rank = Math.min(9, S.rank + 1); S.rankMissions = 0; promoted = true; } else checkFail = true; } else if (r.ok) S.rankMissions++;
  for (const w of r.wing) { const sv = S.npcs[w.id], d = NPCS.find(n => n.id === w.id); sv.sorties++; sv.bond = Math.max(0, Math.min(100, sv.bond + (r.ok ? 3 + (r.form > 80 ? 2 : 0) : -2) - (r.crashed ? 5 : 0))); sv.skill = Math.min(.98, sv.skill + d.growth * (r.ok ? 1 : .4)); sv.form = Math.min(.98, sv.form + d.growth * .6); }
  const T = r.team || {}, st = S.stats = S.stats || {}; st.byType = st.byType || {}; st.jets = st.jets || []; S.medals = S.medals || {};
  if (r.ok) { st.byType[m.type] = (st.byType[m.type] || 0) + 1; if (!st.jets.includes(S.jet)) st.jets.push(S.jet); if (T.heli) st.heli = (st.heli || 0) + 1; if (['sar', 'rescue', 'medevac'].includes(m.type)) st.rescue = (st.rescue || 0) + 1; if (m.time === 'night') st.night = (st.night || 0) + 1; if (m.weather === 'storm') st.storm = (st.storm || 0) + 1; if (T.emergency) st.emergency = (st.emergency || 0) + 1; }
  st.streak = r.ok && !r.crashed && r.safety >= 90 ? (st.streak || 0) + 1 : 0; st.bestStreak = Math.max(st.bestStreak || 0, st.streak); if (T.perfect) st.perfect = (st.perfect || 0) + 1; st.maxKills = Math.max(st.maxKills || 0, m.type === 'drill' ? 0 : r.kills);
  st.wingSaved = (st.wingSaved || 0) + (T.wingSaved || 0); st.alliesSaved = (st.alliesSaved || 0) + (T.alliesSaved || 0); st.events = (st.events || 0) + (T.events || []).length; st.withdrawn = (st.withdrawn || 0) + (T.withdrawn || 0); st.aceKills = (st.aceKills || 0) + (T.aceKills || 0); st.dodged = (st.dodged || 0) + (T.dodged || 0); st.killStreak = Math.max(st.killStreak || 0, T.streak || 0);
  for (const w of r.wing) { const sv = S.npcs[w.id]; if (sv) sv.kills = (sv.kills || 0) + (w.kills || 0); }
  const newMedals = MEDALS.filter(x => !S.medals[x.id] && x.test(S)); for (const x of newMedals) S.medals[x.id] = S.day;
  S.history.unshift({ d: S.day, t: m.title, ok: r.ok, total: r.total, h: +r.hours.toFixed(1), k: r.kills || 0, ev: (T.events || []).length }); S.history = S.history.slice(0, 30); S.day++; persist();
  if (save.settings.voice !== false) sound.speak(promoted ? `恭喜晉升${RANKS[S.rank].name}！` : r.ok ? `任務完成。${r.reason}。` : `任務失敗。${r.reason}。`, 'tower');
  show('debrief'); $('#dTitle').textContent = promoted ? `晉升！${RANKS[S.rank].name}` : r.ok ? '任務完成' : '任務失敗'; $('#dTitle').style.color = promoted ? 'var(--gold)' : r.ok ? 'var(--hud)' : 'var(--red)';
  $('#dSub').textContent = `${m.title}・${r.reason}`; $('#dTotal').textContent = r.total;
  const sc = [['任務完成度', r.obj], ['飛行安全', r.safety], [r.team && r.team.events && (r.kills || (r.team.wingKills || 0)) ? '團隊合作' : '編隊合作', r.form], ['降落評分', r.land]];
  $('#dScores').innerHTML = sc.map(([k, v]) => `<div><small>${k}</small><div class="v num" style="color:${v >= 80 ? 'var(--hud)' : v >= 60 ? '#ffd27a' : '#ff9b8f'}">${v}</div></div>`).join('');
  const notes = []; notes.push(`飛行時間 ${Math.floor(r.timeS / 60)} 分 ${Math.round(r.timeS % 60)} 秒（計入飛行時數 ${r.hours.toFixed(1)} 小時）・最大 G ${r.maxG.toFixed(1)}`);
  if (r.vs !== null) notes.push(`著陸下降率 ${r.vs.toFixed(1)} m/s`); if (r.kills) notes.push(`${m.type === 'drill' ? '判定擊落' : '擊落'} ${r.kills} 架${r.msl ? `・發射飛彈 ${r.msl} 枚` : ''}`); if (r.roe) notes.push('<b style="color:#ffb4a8">違反交戰規則：不可對未表明敵意的不明機開火。</b>'); if (r.wingShot) notes.push(`隊友被擊落 ${r.wingShot} 架（已彈射逃生）`);
  const EVN = { weather: '天候突變', failure: '飛行設備異常', retask: '任務臨時變更', lostWing: '隊友失去聯絡', encounter: '空中相遇', allyHelp: '友軍需要協助', nightEnc: '夜間遭遇' };
  if (T.events && T.events.length) notes.push(`突發事件：${T.events.map(e => EVN[e] || e).join('、')}`);
  const tm = []; if (T.wingKills) tm.push(`隊友擊落 ${T.wingKills}`); if (T.allyKills) tm.push(`友軍支援機擊落 ${T.allyKills}`); if (T.withdrawn) tm.push(`逼退敵機 ${T.withdrawn}`); if (T.alliesSaved) tm.push(`救下友軍 ${T.alliesSaved}`); if (T.alliesLost) tm.push(`友軍損失 ${T.alliesLost}`); if (T.wingSaved) tm.push('找回失聯隊友'); if (tm.length) notes.push(`團隊戰果：${tm.join('・')}`); const cx = []; if (T.waves) cx.push(`死守波次 ${T.waves[0]}/${T.waves[1]}`); if (T.aceKills) cx.push('擊落敵方王牌'); if (T.streak >= 2) cx.push(`最高連續擊落 ${T.streak}`); if (T.dodged) cx.push(`閃避敵方飛彈 ${T.dodged} 枚`); if (cx.length) notes.push(`<b style="color:#ff9d8f">空戰亮點：${cx.join('・')}</b>`);
  for (const x of newMedals) notes.push(`<b style="color:var(--gold)">獲頒勳章 ${x.icon} ${x.name}</b>：${x.desc}`);
  for (const p of r.pen) notes.push(`扣分：${p.why}${p.c > 1 ? ` ×${p.c}` : ''}`);
  for (const w of r.wing) { const d = NPCS.find(n => n.id === w.id); notes.push(`<span style="color:${d.color}">${d.call}</span>：默契 ${Math.round(save.npcs[w.id].bond)}${w.kills ? `・命中 ${w.kills}` : ''}${r.ok ? `・「${d.lines.good}」` : ''}`); }
  if (checkFail) notes.push('<b style="color:#ffb4a8">考核未通過：總評需 80 分以上並安全落地，可在任務中心再次挑戰。</b>');
  $('#dNotes').innerHTML = notes.map(n => `<div style="margin:4px 0">${n}</div>`).join('');
  $('#dCareer').innerHTML = careerReqHTML(); if (promoted) { sound.tone(660, .2, 'sine', .08); sound.tone(880, .2, 'sine', .08, .2); sound.tone(1320, .5, 'sine', .08, .4); banner('晉升典禮', `恭喜晉升為「${RANKS[S.rank].name}」`, 4000); }
  flight.dispose(); flight = null; setupShowroom();
}
function careerReqHTML() { const r = reqs(); if (!r) return `<p>你已是<b style="color:var(--gold)">空軍王牌飛行員</b>，職涯最高榮譽。</p>`; const nx = RANKS[save.rank + 1];
  return `<p style="margin-top:0">目前：<b style="color:var(--gold)">${RANKS[save.rank].name}</b>　下一階：<b>${nx.name}</b></p><div class="req">${r.map(([k, v, ok, p]) => `<span>${k}<div class="pbar"><i style="width:${Math.min(100, p * 100)}%;background:${ok ? 'var(--hud)' : 'var(--sky)'}"></i></div></span><span class="num ${ok ? 'ok' : 'no'}">${v} ${ok ? '✓' : ''}</span>`).join('')}</div>
  <p style="font-size:14px;margin-bottom:0">${checkReady() ? '<b style="color:var(--gold)">升階考核已開放！</b>到任務中心挑戰考核飛行。' : '條件全部達成後，任務中心會出現升階考核。'}</p>`; }
$('#dNext').onclick = () => { if (net.active) { net.inFlight = false; if (net.host) net.emitLobby(); show('room'); } else show('map'); }; $('#dRetry').onclick = () => { if (net.active) { show('room'); return; } if (curMission) openBrief(curMission); };
function renderCareer() { const p = save.pilot; $('#cSub').textContent = p ? `${p.name}「${p.call}」・總任務 ${save.missions}・成功 ${save.success}・擊落 ${save.kills || 0} 架・飛行時數 ${save.hours.toFixed(1)} 小時` : '尚未建立飛行員';
  $('#cReq').innerHTML = careerReqHTML(); $('#cLadder').innerHTML = ladderHTML();
  $('#cNpc').innerHTML = NPCS.map(n => { const s = save.npcs[n.id]; return `<div class="stat" style="grid-template-columns:120px minmax(0,1fr) 40px"><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${n.color};margin-right:6px"></i>${n.call}・${n.name}</span><div class="pbar"><i style="width:${s.bond}%;background:var(--gold)"></i></div><span class="num">${Math.round(s.bond)}</span></div><div class="muted" style="font-size:12px;margin:-4px 0 8px 18px">${npcRank(s.sorties)}・${n.role}・出勤 ${s.sorties || 0}・擊落 ${s.kills || 0}・技術 ${Math.round(s.skill * 100)}</div>`; }).join('');
  const st = save.stats || {}, md = save.medals || {}; const honors = []; if ((save.kills || 0) >= 5) honors.push('♠ 王牌飛行員'); if (md.teach) honors.push('📘 資深教官'); if (md.legend) honors.push('👑 王牌傳奇');
  $('#cMedals').innerHTML = (honors.length ? `<div class="honor">${honors.join('　')}</div>` : '') + MEDALS.map(x => `<div class="medal ${md[x.id] ? 'got' : ''}" title="${x.desc}"><span>${x.icon}</span><b>${x.name}</b><small>${md[x.id] ? `第 ${md[x.id]} 天獲頒` : x.desc}</small></div>`).join('');
  const safeAvg = save.missions ? Math.round(save.safetySum / save.missions) : 0, formAvg = save.missions ? Math.round(save.formSum / save.missions) : 0;
  $('#cRecord').innerHTML = [['服役天數', save.day - 1], ['總出勤', save.missions], ['成功任務', save.success], ['成功率', save.missions ? Math.round(save.success / save.missions * 100) + '%' : '—'], ['累積飛行時數', save.hours.toFixed(1) + ' 小時'], ['平均飛安評分', safeAvg], ['平均編隊合作', formAvg], ['擊落', save.kills || 0], ['單場最多擊落', st.maxKills || 0], ['逼退敵機', st.withdrawn || 0], ['完美降落', st.perfect || 0], ['連續安全任務', `${st.streak || 0}（最佳 ${st.bestStreak || 0}）`], ['救援任務', st.rescue || 0], ['突發事件', st.events || 0], ['駕駛過的機型', (st.jets || []).length], ['勳章', `${Object.keys(md).length} / ${MEDALS.length}`]].map(([k, v]) => `<div><small>${k}</small><b class="num">${v}</b></div>`).join('');
  $('#cHist').innerHTML = '<tr><th>天</th><th>任務</th><th>結果</th><th class="r">總評</th><th class="r">時數</th></tr>' + (save.history.map(h => `<tr><td class="num">${h.d}</td><td>${esc(h.t)}</td><td style="color:${h.ok ? 'var(--hud)' : '#ff9b8f'}">${h.ok ? '成功' : '失敗'}</td><td class="r num">${h.total}</td><td class="r num">${h.h}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">尚無紀錄，到任務中心接下第一個任務吧。</td></tr>'); }

// ---------- 設定 ----------
function renderSettings() { const s = save.settings; $('#sMode').value = s.simple !== false ? 'simple' : 'pro'; $('#sQ').value = s.quality; $('#sDiff').value = s.easy ? 'easy' : 'sim'; $('#sInv').value = s.invert ? '1' : '0'; $('#sVol').value = s.vol; $('#sView').value = ['cockpit', 'chase', 'far', 'cine'].includes(s.view) ? s.view : 'chase'; $('#sFov').value = s.fov || 70; $('#sFovV').textContent = (s.fov || 70) + '°'; $('#sShake').value = s.shake !== false ? '1' : '0'; $('#sVoice').value = s.voice !== false ? '1' : '0'; $('#sVolV').textContent = Math.round(s.vol * 100) + '%'; }
$('#sVoice').onchange = e => { save.settings.voice = e.target.value === '1'; persist(); if (!save.settings.voice) sound.hush(); else sound.speak('無線電語音已開啟', 'tower'); };
$('#sQ').onchange = e => { save.settings.quality = e.target.value; persist(); setQuality(); };
$('#sDiff').onchange = e => { save.settings.easy = e.target.value === 'easy'; persist(); if (flight) flight.fm.easy = save.settings.easy; };
$('#sView').onchange = e => { save.settings.view = e.target.value; persist(); };
$('#sFov').oninput = e => { save.settings.fov = +e.target.value; $('#sFovV').textContent = e.target.value + '°'; persist(); };
$('#sShake').onchange = e => { save.settings.shake = e.target.value === '1'; persist(); };
$('#sMode').onchange = e => { save.settings.simple = e.target.value === 'simple'; persist(); };
$('#sInv').onchange = e => { save.settings.invert = e.target.value === '1'; persist(); };
$('#sVol').oninput = e => { save.settings.vol = +e.target.value; sound.setVol(save.settings.vol); $('#sVolV').textContent = Math.round(save.settings.vol * 100) + '%'; persist(); };
$('#sExport').onclick = async () => { const code = btoa(unescape(encodeURIComponent(JSON.stringify(save)))); const t = $('#sCode'); t.style.display = 'block'; t.value = code; try { await navigator.clipboard.writeText(code); $('#sMsg').textContent = '已複製存檔代碼，請貼到記事本保存。'; } catch (e) { t.select(); $('#sMsg').textContent = '請手動複製上方代碼。'; } };
$('#sImport').onclick = () => { const t = $('#sCode'); if (t.style.display !== 'block' || !t.value.trim()) { t.style.display = 'block'; t.value = ''; $('#sMsg').textContent = '把存檔代碼貼進上方框框，再按一次「貼上存檔代碼」。'; t.focus(); return; }
  try { const d = JSON.parse(decodeURIComponent(escape(atob(t.value.trim())))); if (d.v !== 1) throw 0; localStorage.setItem(KEY, JSON.stringify(d)); $('#sMsg').textContent = '匯入成功，重新整理頁面後生效。'; } catch (e) { $('#sMsg').textContent = '代碼格式不正確。'; } };
let resetArm = 0; $('#sReset').onclick = () => { if (Date.now() - resetArm > 3000) { resetArm = Date.now(); $('#sMsg').textContent = '再按一次確認刪除全部進度。'; return; } try { localStorage.removeItem(KEY); } catch (e) { } $('#sMsg').textContent = '存檔已刪除，重新整理頁面即可重新開始。'; };

// ---------- 存檔／讀檔 ----------
const SLOTS = [1, 2, 3]; const slotKey = n => KEY + '_slot' + n;
function readSlot(n) { try { return JSON.parse(localStorage.getItem(slotKey(n)) || 'null'); } catch (e) { return null; } }
function sumLine(d) { if (!d || !d.pilot) return '空白欄位'; return `${esc(d.pilot.name)}「${esc(d.pilot.call)}」・${RANKS[d.rank || 0].name}・任務 ${d.missions || 0} 次・飛行 ${(d.hours || 0).toFixed(1)} 小時・${JETS[d.jet] ? JETS[d.jet].short : ''}`; }
function renderSaves(msg) { $('#slotList').innerHTML = SLOTS.map(n => { const d = readSlot(n); return `<div class="slot"><div><b>欄位 ${n}</b><div class="muted" style="font-size:13px">${sumLine(d)}${d && d.savedAt ? '・' + esc(d.savedAt) : ''}</div></div>
  <div class="acts"><button class="btn" data-save="${n}">存檔</button><button class="btn ghost" data-load="${n}" ${d ? '' : 'disabled style="opacity:.4"'}>讀檔</button><button class="btn ghost" data-del="${n}" ${d ? '' : 'disabled style="opacity:.4"'}>刪除</button></div></div>`; }).join('')
  + `<div class="slot"><div><b>目前進度（自動存檔）</b><div class="muted" style="font-size:13px">${sumLine(save)}</div></div></div>`; if (typeof msg === 'string') slotMsg(msg); }
function slotMsg(t, ok = true) { const el = $('#slotMsg'); el.textContent = t; el.style.color = ok ? 'var(--hud)' : '#ffb4a8'; }
function stamp() { const d = new Date(); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function applySave(d) { if (!d || d.v !== 1) throw new Error('格式不符'); const fresh = defSave(); for (const k of Object.keys(save)) delete save[k]; Object.assign(save, fresh, d); save.settings = Object.assign(fresh.settings, d.settings);
  for (const n of NPCS) save.npcs[n.id] = Object.assign({ skill: n.skill, form: n.form, bond: 20, sorties: 0 }, d.npcs && d.npcs[n.id]); delete save.savedAt; input.s = save.settings; sound.setVol(save.settings.vol); persist(); setQuality(); if (!flight) setupShowroom(); }
let delArm = {};
function discardFlight() { if (!flight) return; flight.dispose(); flight = null; paused = false; hist = ['menu']; $('#flightUI').classList.remove('on'); hudCtx.clearRect(0, 0, hudCv.width, hudCv.height); setupShowroom(); }
$('#slotList').onclick = e => { const b = e.target.closest('button'); if (!b) return; sound.click();
  if (b.dataset.save) { const n = +b.dataset.save; if (!save.pilot) return slotMsg('請先建立飛行員再存檔', false); const old = readSlot(n);
    if (old && delArm['s' + n] !== true) { delArm['s' + n] = true; setTimeout(() => delArm['s' + n] = false, 6000); return slotMsg(`欄位 ${n} 已有存檔，再按一次「存檔」覆蓋。`, false); }
    try { localStorage.setItem(slotKey(n), JSON.stringify(Object.assign({}, save, { savedAt: stamp() }))); delArm['s' + n] = false; renderSaves(`已存到欄位 ${n}`); } catch (err) { slotMsg('存檔失敗：瀏覽器不允許儲存', false); } }
  if (b.dataset.load) { const n = +b.dataset.load; const d = readSlot(n); if (!d) return slotMsg(`欄位 ${n} 是空的`, false);
    if (flight) { if (!delArm['l' + n]) { delArm['l' + n] = true; setTimeout(() => delArm['l' + n] = false, 6000); return slotMsg(`目前正在任務中。再按一次「讀檔」會結束這次任務（不計入紀錄）並讀取欄位 ${n}。`, false); } delArm['l' + n] = false; discardFlight(); }
    try { applySave(d); renderSaves(`已讀取欄位 ${n}：${d.pilot ? d.pilot.name : ''}`); banner('讀檔完成', `${d.pilot ? d.pilot.name : ''}・${RANKS[save.rank].name}`, 1800); } catch (err) { slotMsg('讀檔失敗：' + err.message, false); } }
  if (b.dataset.del) { const n = +b.dataset.del; if (!delArm['d' + n]) { delArm['d' + n] = true; setTimeout(() => delArm['d' + n] = false, 6000); return slotMsg(`再按一次「刪除」確認刪除欄位 ${n}。`, false); }
    try { localStorage.removeItem(slotKey(n)); } catch (err) { } delArm['d' + n] = false; renderSaves(`已刪除欄位 ${n}`); } };
$('#fileSave').onclick = () => { if (!save.pilot) return slotMsg('請先建立飛行員再存檔', false); const data = JSON.stringify(Object.assign({}, save, { savedAt: stamp() }), null, 1);
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = `蒼穹守望存檔_${save.pilot.name}_${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); slotMsg('已下載存檔檔案，若沒看到下載，請到「遊戲設定 → 複製存檔代碼」備份。'); }
  catch (err) { slotMsg('此環境不允許下載，請改用「遊戲設定 → 複製存檔代碼」。', false); } };
$('#fileLoad').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (flight) discardFlight();
  try { const d = JSON.parse(await f.text()); applySave(d); renderSaves(`已讀取存檔檔案：${d.pilot ? d.pilot.name : ''}`); banner('讀檔完成', RANKS[save.rank].name, 1800); } catch (err) { slotMsg('檔案格式不正確，請選擇蒼穹守望的存檔檔案。', false); } };

// ---------- 控制設定 ----------
let capBtn = null;
function curPad() { return input.pad(); }
function renderControls() { const gp = curPad(); $('#padName').textContent = gp ? `已偵測：${gp.id.slice(0, 60)}` : '尚未偵測到手把或搖桿（插上後按任一按鈕）';
  if (!gp) { $('#axMap').innerHTML = ''; $('#btMap').innerHTML = ''; return; } const m = input.padMap(gp); const opts = (sel) => ['<option value="-1">未使用</option>', ...gp.axes.map((_, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>軸 ${i}</option>`)].join('');
  $('#axMap').innerHTML = `<div class="muted" style="font-size:13px;margin-bottom:6px">類型：${m.kind === 'stick' ? '飛行搖桿' : '手把'}・移動搖桿可看到即時數值</div>` + AXIS_FUNCS.map(([k, n]) => `<div class="axrow"><span>${n}</span><select data-ax="${k}">${opts(m.axes[k].i)}</select><label><input type="checkbox" data-inv="${k}" ${m.axes[k].inv ? 'checked' : ''}> 反向</label><div class="pbar"><i id="axv-${k}"></i></div><span class="num" id="axn-${k}"></span></div>`).join('');
  $('#btMap').innerHTML = '<h3>按鈕</h3>' + BTN_FUNCS.map(([k, n]) => `<div class="btrow"><span>${n}</span><span class="num">${m.buttons[k] >= 0 ? '按鈕 ' + m.buttons[k] : '—'}</span><button class="btn ghost" style="min-height:34px;padding:0 10px" data-bind="${k}">${capBtn === k ? '請按下…' : '設定'}</button></div>`).join(''); }
function editPad(fn) { const gp = curPad(); if (!gp) return; const m = JSON.parse(JSON.stringify(input.padMap(gp))); fn(m); save.settings.pads[gp.id] = m; persist(); renderControls(); }
$('#axMap').onchange = e => { const t = e.target; if (t.dataset.ax) editPad(m => m.axes[t.dataset.ax].i = +t.value); if (t.dataset.inv) editPad(m => m.axes[t.dataset.inv].inv = t.checked); };
$('#btMap').onclick = e => { const b = e.target.closest('[data-bind]'); if (!b) return; capBtn = b.dataset.bind; renderControls(); };
$('#padReset').onclick = () => { const gp = curPad(); if (!gp) return; delete save.settings.pads[gp.id]; persist(); renderControls(); };
addEventListener('gamepadconnected', () => { if (state === 'controls') renderControls(); banner('偵測到控制器', '可在「控制設定」調整按鍵對應', 2200); });
function updateControls() { const gp = curPad(); if (!gp) { if ($('#axMap').innerHTML) renderControls(); return; } if (!$('#axMap').innerHTML) renderControls(); const m = input.padMap(gp);
  for (const [k] of AXIS_FUNCS) { const a = m.axes[k]; const v = a.i >= 0 && a.i < gp.axes.length ? gp.axes[a.i] * (a.inv ? -1 : 1) : 0; const el = $('#axv-' + k); if (el) { el.style.left = (v < 0 ? 50 + v * 50 : 50) + '%'; el.style.width = Math.abs(v) * 50 + '%'; $('#axn-' + k).textContent = v.toFixed(2); } }
  if (capBtn) { const i = gp.buttons.findIndex(b => b.pressed); if (i >= 0) { const k = capBtn; capBtn = null; editPad(m => m.buttons[k] = i); } } }

// ---------- 選單手把／鍵盤導覽 ----------
let navPrev = {}, navT = 0;
function focusables() { const s = $('.screen.on:not(#flightUI)'); return s ? [...s.querySelectorAll('button,select,input')].filter(b => b.offsetParent !== null) : []; }
function focusFirst() { if (state === 'menu') setTimeout(() => { const b = $('#mainnav button'); b && b.focus(); }, 30); }
function moveFocus(d) { const f = focusables(); if (!f.length) return; let i = f.indexOf(document.activeElement); i = i < 0 ? 0 : (i + d + f.length) % f.length; f[i].focus(); }
addEventListener('keydown', e => { if (state === 'flight') return; if (e.code === 'Escape') { if (state === 'pause') resume(); else if (!['menu', 'loading', 'debrief'].includes(state)) back(); }
  if (['menu', 'pause'].includes(state) && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) { e.preventDefault(); moveFocus(e.code === 'ArrowDown' ? 1 : -1); } });
function menuPad(dt) { if (state === 'flight' || state === 'loading' || capBtn) return; const gp = curPad(); if (!gp) return; navT -= dt; const b = i => gp.buttons[i] && gp.buttons[i].pressed; const ay = gp.axes[1] || 0, ax = gp.axes[0] || 0;
  const dir = b(12) || ay < -.6 || b(14) || ax < -.6 ? -1 : b(13) || ay > .6 || b(15) || ax > .6 ? 1 : 0; if (dir && navT <= 0) { moveFocus(dir); navT = .22; } if (!dir) navT = 0;
  if (b(0) && !navPrev[0]) { const a = document.activeElement; if (a && a.click) { sound.init(); a.click(); } } if (b(1) && !navPrev[1]) { if (state === 'pause') resume(); else if (state !== 'menu') back(); }
  if (b(9) && !navPrev[9] && state === 'pause') resume(); navPrev = { 0: b(0), 1: b(1), 9: b(9) }; }

// ---------- 主迴圈 ----------
let last = performance.now();
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000); last = t;
  if (state === 'loading') return;
  menuPad(dt);
  if (state === 'map') { updateGlobe(dt); renderer.render(gScene, gCam); return; }
  if (state === 'controls') updateControls();
  if ((state === 'flight') && flight && !paused) { const sk = flight.slowmo > 0 && !net.inFlight ? .3 : 1; if (flight.slowmo > 0) flight.slowmo -= dt; flight.update(dt * sk); } // 擊落瞬間短暫慢動作
  else if (!flight) updateShowroom(dt);
  if (flight && paused) world.update(0, camera, flight.fm.pos);
  composer.render();
}
$('#cmdBar').addEventListener('pointerdown', e => { const b = e.target.closest('span[data-i]'); if (!b || !flight || flight.over) return; e.preventDefault(); e.stopPropagation(); sound.click();
  if (b.dataset.i === 'rtb') flight.toggleAutoLand(); else flight.command(+b.dataset.i); });
// ---------- 多人連線房間 ----------
function chatLine(html) { const b = $('#rChat'); b.insertAdjacentHTML('beforeend', `<div>${html}</div>`); b.scrollTop = 1e9; }
function renderRoom() { const on = net.active; if (!on && !/github\.io|localhost|127\.0\.0\.1/.test(location.hostname) && !$('#rMsg').textContent) $('#rMsg').textContent = '提醒：多人連線請用 GitHub 網址開啟遊戲（jhou12345600-lang.github.io/sky-guardian），在其他預覽環境可能連不上。'; $('#rIdle').hidden = on; $('#rIn').hidden = !on; $('#rLeave').hidden = !on;
  if (!on) return; $('#rNum').textContent = net.code; $('#rLink').value = location.origin + location.pathname + '?room=' + net.code; const L = net.host ? { players: [...net.players.values()] } : net.lobby || { players: [] };
  $('#rCount').textContent = `${L.players.length} / 6`; $('#rPlayers').innerHTML = L.players.map((p, i) => `<div><span class="num">${i + 1}</span><span><b>${esc(p.call)}</b>・${esc(p.name)} <span class="muted" style="font-size:12px">${RANKS[p.rank] ? RANKS[p.rank].name : ''}</span><br><span class="muted" style="font-size:13px">${JETS[p.jet] ? JETS[p.jet].short : p.jet}</span></span><span class="host">${p.host ? '房主' : p.id === net.myId ? '你' : ''}</span></div>`).join('');
  $('#rGo').hidden = !net.host; $('#rWait').textContent = net.host ? '人到齊後按「選擇任務出發」。' : (net.lobby && net.lobby.inFlight ? '房主正在任務中，等他們回來…' : '等待房主選擇任務出發…'); }
function ensurePilot() { if (!save.pilot) { save.pilot = { name: '訪客飛行員', call: '訪客' + (10 + Math.floor(Math.random() * 89)) }; persist(); } }
$('#rCreate').onclick = async () => { ensurePilot(); $('#rMsg').textContent = '建立房間中…'; try { const code = await net.create(); $('#rMsg').textContent = ''; $('#rChat').innerHTML = ''; chatLine(`<i>房間 ${code} 已建立，把邀請連結傳給朋友吧！</i>`); renderRoom(); } catch (e) { $('#rMsg').textContent = e.message; } };
async function joinRoom(code) { ensurePilot(); code = String(code || '').replace(/\D/g, ''); if (code.length !== 6) { $('#rMsg').textContent = '房號是 6 位數字'; return; } $('#rMsg').textContent = '連線中…'; try { await net.join(code); $('#rMsg').textContent = ''; $('#rChat').innerHTML = ''; chatLine(`<i>已加入房間 ${code}</i>`); renderRoom(); } catch (e) { $('#rMsg').textContent = e.message; renderRoom(); } }
$('#rJoin').onclick = () => joinRoom($('#rCode').value); $('#rCode').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') joinRoom($('#rCode').value); };
$('#rLeave').onclick = () => { net.leave(); chatLine('<i>已離開房間</i>'); renderRoom(); };
$('#rCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#rLink').value); $('#rMsg').textContent = '邀請連結已複製，貼給朋友就能加入！'; } catch (e) { $('#rLink').select(); $('#rMsg').textContent = '請手動複製上面的連結'; } };
$('#rJet').onclick = () => { selFromProfile = false; show('select'); }; $('#rGo').onclick = () => show('map');
const sendChat = () => { const t = $('#rSay').value.trim(); if (!t || !net.active) return; $('#rSay').value = ''; const call = save.pilot ? save.pilot.call : '我'; net.send({ t: 'chat', text: t, call }); chatLine(`<b>${esc(call)}</b>：${esc(t)}`); };
$('#rSend').onclick = sendChat; $('#rSay').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') sendChat(); };
net.listen('lobby', () => { if (state === 'room') renderRoom(); }); net.listen('chat', d => chatLine(`<b>${esc(d.call || net.call(d.id))}</b>：${esc(d.text)}`)); net.listen('sys', d => { chatLine(`<i>${esc(d.text)}</i>`); if (state === 'room') renderRoom(); });
net.listen('closed', why => { chatLine(`<i>${esc(why || '與房間的連線中斷了')}</i>`); if (state === 'room') renderRoom(); if (!flight) banner('連線中斷', why || '房間已關閉', 2500); });
net.listen('start', d => { if (flight && state !== 'debrief') return; if (flight) discardFlight(); chatLine('<i>房主出發了！</i>'); net.inFlight = true; startFlight(d.m); });
net.listen('neterr', e => chatLine(`<i>連線錯誤：${esc(e.type || e.message)}</i>`));
async function boot() {
  setQuality();
  try { await world.build((p, s) => { $('#loadBar').style.width = (p * 85) + '%'; $('#loadTxt').textContent = s; }); $('#loadTxt').textContent = '繪製世界地圖…'; await buildGlobe(); $('#loadBar').style.width = '100%'; setupShowroom(); }
  catch (e) { $('#loadTxt').textContent = '載入失敗：' + e.message; console.error(e); return; }
  state = 'menu'; show('menu', false); requestAnimationFrame(loop); const rq = new URLSearchParams(location.search).get('room'); if (rq) { show('room'); $('#rCode').value = rq; joinRoom(rq); } window.__app = app; window.__ctl = { show, startFlight, missions: () => missions, gen: () => genMissions(), setMission: (m) => curMission = m, wing: (w) => wingSel = w, get flight() { return flight; }, clear() { if (flight) { flight.dispose(); flight = null; paused = false; setupShowroom(); } } };
}
boot();
