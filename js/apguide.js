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
  const Dg = 16000, R = hs * hs / (G * Math.tan(30 * D2R));
  if (S.side === undefined) S.side = lat >= 0 ? 1 : -1;
  const vfOk = () => (along > 11500 && alat < Math.min(9000, along * .8) && (Math.abs(cErr) < 1.6 || alat > 1.9 * R)) || (along > 3000 && Math.abs(cErr) < .5 && alat < 250 + along * .05 && hiErr > -200 && hiErr < 250);
  if (!S.m) S.m = vfOk() ? 'vf' : 'gate';
  // ---- 模式切換 ----
  if (S.m === 'vf') {
    if (along < -600 || (along < 9000 && Math.abs(cErr) > 1.75) || (along < 5000 && alat > 300) || (along < 1800 && alat > 45 && !S.flare)) { S.m = 'gate'; S.side = lat >= 0 ? 1 : -1; S.ga = (S.ga || 0) + 1; S.flare = false; }
    else if (hiErr > 320 && along < 15000 && alat < 3000 && !S.terr && !S.flare) { S.m = 'orbit'; S.ot = 0; S.side = lat >= 0 ? 1 : -1; }
  }
  if (S.m === 'orbit' && (hiErr < 60 || S.terr || (S.ot = (S.ot || 0) + dt) > 150)) S.m = 'gate';
  // 進場點：在跑道這一側時先飛到「順風邊」外側（2.3 倍轉彎半徑），回轉後剛好切上中心線
  const ofs = along < Dg ? 2.3 * R : 0, ext = along < Dg ? .3 * R : 0;
  const gx = E.tdx - E.dx * (Dg + ext) + rx * S.side * ofs, gz = E.tdz - E.dz * (Dg + ext) + rz * S.side * ofs; const dG = Math.hypot(gx - S.x, gz - S.z);
  if (S.m === 'gate' && (dG < 2500 || vfOk())) S.m = 'vf';
  // ---- 水平導引 ----
  let chiD;
  if (S.m === 'gate') chiD = Math.atan2(gx - S.x, -(gz - S.z));
  else if (S.m === 'vf') chiD = chiL - Math.atan(lat / (along > 6000 ? Math.max(1200, R * 1.2) : 700));
  else chiD = S.chi + S.side * 1.5;
  // ---- 垂直剖面 ----
  let altT, fine = false;
  if (S.m === 'vf') { altT = prof(along + Math.max(0, alat - 200)); fine = along < 12000 && alat < 800; }
  else if (S.m === 'orbit') altT = prof(Math.max(along, 12000));
  else altT = Math.max(E.gy + 750, Math.min(S.y, prof(dG + Dg)));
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
  let spdT = dTot > 32000 ? 245 : dTot > 14000 ? 150 : E.vApp + (150 - E.vApp) * clamp((along - 3500) / 9000, 0, 1);
  if (S.m === 'orbit') spdT = 150; if (S.flare) spdT = E.vApp - 6;
  S.spd += clamp(spdT - S.spd, -5 * dt, 5 * dt);
  // ---- 轉彎率（坡度限制＋滾轉率限制）----
  const bankMax = (S.m === 'vf' && along < 7000 ? 18 : 30) * D2R; const wMax = G * Math.tan(bankMax) / Math.max(40, hs);
  const e = wrap(chiD - S.chi); const wC = S.m === 'orbit' ? S.side * wMax : clamp(e * .45, -wMax, wMax);
  S.w += clamp(wC - S.w, -wMax * .7 * dt, wMax * .7 * dt); if (S.flare) S.w *= Math.max(0, 1 - dt * 2);
  S.chi = wrap(S.chi + S.w * dt);
  const g2 = Math.asin(clamp(S.vs / S.spd, -.9, .9)), hs2 = S.spd * Math.cos(g2);
  S.x += Math.sin(S.chi) * hs2 * dt; S.z -= Math.cos(S.chi) * hs2 * dt; S.y += S.vs * dt;
  const phase = S.m === 'vf' ? (along < 12500 && alat < 600 ? 'final' : 'join') : dTot > 32000 ? 'cruise' : 'join';
  return { along, lat, phase, bank: Math.atan(S.w * hs2 / G), gamma: g2, gear: S.m === 'vf' && along < 10500 };
}
