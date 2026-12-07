// 自動返航導引律（純數學、無 three 依賴，可離線測試）
// 直接控制航跡：轉彎率、垂直速度、空速都有平滑限制，保證準確對正跑道中心線與 3° 下滑道。
const D2R = Math.PI / 180, TG = Math.tan(3 * D2R), G = 9.81;
const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// S：可變狀態 {x,y,z,chi,spd,vs,w,m,side,flare,ga}
// E：環境 {tdx,tdz,dx,dz,gy,vApp,hAt(x,z)}；(tdx,tdz) 為觸地點，(dx,dz) 為降落方向單位向量
export function apGuide(S, E, dt) {
  const rx = -E.dz, rz = E.dx; const relx = S.x - E.tdx, relz = S.z - E.tdz;
  const along = -(relx * E.dx + relz * E.dz), lat = relx * rx + relz * rz, alat = Math.abs(lat);
  const chiL = Math.atan2(E.dx, -E.dz); const cErr = wrap(S.chi - chiL);
  const prof = a => E.gy + Math.max(0, a - 270) * TG; // 下滑道在觸地點前 270 m 接地，加上拉平漂浮剛好落在觸地區
  const gam = Math.asin(clamp(S.vs / Math.max(1, S.spd), -.9, .9)), hs = S.spd * Math.cos(gam);
  const hiErr = S.y - prof(along + Math.max(0, alat - 200));
  const direct = Math.hypot(relx, relz); // 到觸地點的直線距離
  if (!S.Dg) { let hi = -1e9; for (let a = 4000; a <= 16000; a += 1000) for (const o of [-2500, 0, 2500]) hi = Math.max(hi, E.hAt(E.tdx - E.dx * a + rx * o, E.tdz - E.dz * a + rz * o)); S.Dg = direct < 15000 && hi < E.gy + 250 ? 6500 : 12000; } // 在基地附近按 L：走緊湊的起落航線（短五邊）
  const Dg = S.Dg, R = 140 * 140 / (G * Math.tan(38 * D2R)); // 以進場速度 140 m/s、坡度 38° 規劃繞場半徑，近距離返航更緊湊
  if (S.side === undefined) S.side = lat >= 0 ? 1 : -1;
  const vfOk = () => (along > Dg - 3000 && alat < Math.min(4500, along * .4) && (Math.abs(cErr) < 1.6 || alat > 1.9 * R)) || (along > 3000 && Math.abs(cErr) < .5 && alat < 250 + along * .05 && hiErr > -200 && hiErr < 250);
  if (!S.m) S.m = vfOk() ? 'vf' : 'gate';
  // ---- 模式切換 ----
  if (S.m === 'vf') {
    if (along < -600 || (along < 6000 && Math.abs(cErr) > 1.75) || (along < Math.min(5000, Dg - 2500) && alat > 300) || (along < 1800 && alat > 45 && !S.flare)) { S.m = 'gate'; S.side = lat >= 0 ? 1 : -1; S.ga = (S.ga || 0) + 1; S.flare = false; S.Dg = 12000; }
    else if (hiErr > 320 && along < 15000 && alat < 3000 && !S.terr && !S.flare) { S.m = 'orbit'; S.ot = 0; S.side = lat >= 0 ? 1 : -1; S.Dg = 12000; } // 太高（多半是地形）→ 改用長五邊再進場
  }
  if (S.m === 'orbit' && (hiErr < 60 || S.terr || (S.ot = (S.ot || 0) + dt) > 150)) S.m = 'gate';
  // 繞場：需要回頭時先飛到「順風邊」（中心線外側 2R），再做一個固定半徑 180° 迴轉，剛好切上中心線
  if (S.m !== 'gate') S.gType = null;
  else if (!S.gType) { S.gType = along < Dg + R || Math.abs(cErr) > Math.PI / 2 ? 'down' : 'far'; if (alat > 150 || S.side === undefined) S.side = lat >= 0 ? 1 : -1; }
  let gx, gz;
  if (S.gType === 'down') { gx = E.tdx - E.dx * (Dg + R) + rx * S.side * 2 * R; gz = E.tdz - E.dz * (Dg + R) + rz * S.side * 2 * R; }
  else { const lo = Math.sign(lat || 1) * Math.min(alat, 3000); gx = E.tdx - E.dx * (Dg + 1.5 * R) + rx * lo; gz = E.tdz - E.dz * (Dg + 1.5 * R) + rz * lo; }
  const dG = Math.hypot(gx - S.x, gz - S.z);
  if (S.m === 'gate' && S.gType === 'down' && (dG < 1200 || (along > Dg + .4 * R && Math.abs(alat - 2 * R) < .9 * R && Math.sign(lat) === S.side && Math.abs(cErr) > 2.3))) { S.m = 'turn'; }
  else if (S.m === 'gate' && S.gType === 'far' && (dG < 2000 || vfOk())) S.m = 'vf';
  if (S.m === 'turn' && Math.abs(cErr) < .4) S.m = 'vf';
  // ---- 水平導引 ----
  let chiD;
  if (S.m === 'gate') chiD = Math.atan2(gx - S.x, -(gz - S.z));
  else if (S.m === 'vf') chiD = chiL - Math.atan(lat / (along > 6000 ? Math.max(1200, R * 1.2) : 700));
  else if (S.m === 'turn') chiD = S.chi + S.side * 1.5;
  else chiD = S.chi + S.side * 1.5;
  // ---- 垂直剖面 ----
  let altT, fine = false;
  if (S.m === 'vf') { altT = prof(along + Math.max(0, alat - 200)); fine = along < 12000 && alat < 800; }
  else if (S.m === 'orbit') altT = prof(Math.max(along, 12000));
  else if (S.m === 'turn') altT = Math.max(E.gy + 600, Math.min(S.y, prof(along + 1500)));
  else altT = Math.max(E.gy + 600, Math.min(S.y, prof(dG + Dg)));
  // 地形淨空（最終進場只要求 60 m，其餘 300 m）
  let tMin = -1e9; const cl = fine ? 60 : 300;
  if (!(fine && along < 3000)) {
    for (const t of fine ? [2, 4, 7, 10] : [2, 4, 7, 11, 16, 22, 30]) for (const c of [S.chi, chiD]) { const h = Math.max(0, E.hAt(S.x + Math.sin(c) * hs * t, S.z - Math.cos(c) * hs * t)); if (!fine || h > E.gy + 40) tMin = Math.max(tMin, h + cl); }
    const h0 = Math.max(0, E.hAt(S.x, S.z)); if (!fine || h0 > E.gy + 40) tMin = Math.max(tMin, h0 + cl * .7); }
  const terrain = tMin > altT; if (terrain) altT = tMin; S.terr = tMin > altT - 150 && tMin > E.gy + 400;
  let ff = 0; if (S.m === 'vf' && !terrain) ff = -hs * TG * Math.cos(cErr);
  let vsC = clamp((altT - S.y) * .2 + ff, S.m === 'vf' ? -24 : -42, terrain ? 60 : 40);
  const h = S.y - E.gy;
  if (S.m === 'vf' && along < 2600 && h < 10) { S.flare = true; vsC = -Math.max(1.3, h * .3); }
  S.vs += clamp(vsC - S.vs, -(S.flare ? 6 : 4) * dt, (terrain ? 9 : 4) * dt);
  // ---- 速度 ----
  const dTot = S.m === 'vf' ? along : dG + Dg;
  let spdT = direct > 32000 ? 245 : direct > 14000 && S.m === 'vf' ? 150 : S.m !== 'vf' ? (direct > 22000 ? 200 : 140) : E.vApp + (150 - E.vApp) * clamp((along - 3500) / 9000, 0, 1);
  if (S.m === 'orbit') spdT = 150; if (S.flare) spdT = E.vApp - 6;
  S.spd += clamp(spdT - S.spd, -5 * dt, 5 * dt);
  // ---- 轉彎率（坡度限制＋滾轉率限制）----
  const bankMax = (S.m === 'vf' ? (along < 7000 && Math.abs(cErr) < .35 ? 18 : Math.abs(cErr) > .5 ? 38 : 30) : 38) * D2R; const wMax = G * Math.tan(bankMax) / Math.max(40, hs);
  const e = wrap(chiD - S.chi); const wC = S.m === 'orbit' ? S.side * wMax : S.m === 'turn' ? S.side * wMax : clamp(e * .45, -wMax, wMax);
  S.w += clamp(wC - S.w, -wMax * .7 * dt, wMax * .7 * dt); if (S.flare) S.w *= Math.max(0, 1 - dt * 2);
  S.chi = wrap(S.chi + S.w * dt);
  const g2 = Math.asin(clamp(S.vs / S.spd, -.9, .9)), hs2 = S.spd * Math.cos(g2);
  S.x += Math.sin(S.chi) * hs2 * dt; S.z -= Math.cos(S.chi) * hs2 * dt; S.y += S.vs * dt;
  const phase = S.m === 'vf' ? (along < 12500 && alat < 600 ? 'final' : 'join') : S.m === 'turn' ? 'turn' : S.m === 'orbit' ? 'orbit' : S.gType === 'down' ? 'down' : direct > 32000 ? 'cruise' : 'join';
  return { along, lat, phase, direct, bank: Math.atan(S.w * hs2 / G), gamma: g2, gear: S.m === 'vf' && along < 10500 };
}
