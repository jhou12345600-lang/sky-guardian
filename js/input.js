// 鍵盤、滑鼠、手把與飛行搖桿輸入
export const AXIS_FUNCS = [['roll', '橫滾（左右壓桿）'], ['pitch', '俯仰（前推後拉）'], ['yaw', '方向舵'], ['throttle', '油門'], ['lookX', '視角左右'], ['lookY', '視角上下']];
export const BTN_FUNCS = [['gear', '起落架'], ['camera', '切換視角'], ['brake', '煞車（按住）'], ['airbrake', '減速板（按住）'], ['thrUp', '油門加'], ['thrDown', '油門減'], ['yawL', '左舵'], ['yawR', '右舵'], ['cmdPrev', '隊友指令上一個'], ['cmdNext', '隊友指令下一個'], ['cmdSend', '送出隊友指令'], ['pause', '暫停選單'], ['look0', '視角回正'], ['lookTarget', '看向目標（按住）'], ['lookBack', '回頭看（按住）'], ['fire', '開火（按住）'], ['weapon', '切換機槍／飛彈'], ['chase', '自動追擊敵機（按住）'], ['autoNav', '自動飛往航點'], ['autoLand', '自動返航降落']];
export function defaultPadMap(gp) {
  if (!gp || gp.mapping === 'standard') return { kind: 'gamepad', axes: { roll: { i: 0, inv: false }, pitch: { i: 1, inv: false }, yaw: { i: -1, inv: false }, throttle: { i: -1, inv: false }, lookX: { i: 2, inv: false }, lookY: { i: 3, inv: false } },
    buttons: { gear: 10, camera: 3, brake: 1, airbrake: -1, thrUp: 7, thrDown: 6, yawL: -1, yawR: -1, cmdPrev: 14, cmdNext: 15, cmdSend: 12, pause: 9, look0: -1, lookTarget: 11, lookBack: -1, fire: 5, weapon: 4, chase: 0, autoNav: 2, autoLand: 13 } };
  const n = gp.axes.length;
  return { kind: 'stick', axes: { roll: { i: 0, inv: false }, pitch: { i: 1, inv: false }, yaw: { i: n > 5 ? 5 : n > 3 ? 3 : -1, inv: false }, throttle: { i: n > 2 ? 2 : -1, inv: true }, lookX: { i: -1, inv: false }, lookY: { i: -1, inv: false } },
    buttons: { gear: 4, camera: 2, brake: -1, airbrake: -1, thrUp: -1, thrDown: -1, yawL: -1, yawR: -1, cmdPrev: -1, cmdNext: -1, cmdSend: 6, pause: 9, look0: -1, lookTarget: -1, lookBack: -1, fire: 0, weapon: 3, chase: 1, autoNav: 5, autoLand: 7 } };
}
export class Input {
  constructor(el, settings) {
    this.s = settings; this.keys = new Set(); this.kp = 0; this.kr = 0; this.lookX = 0; this.lookY = 0; this.prevBtn = []; this.events = []; this.drag = null; this.throttle = 0; this.wheel = 0; this.lastLook = 0;
    addEventListener('keydown', e => { if (e.repeat) return; this.keys.add(e.code); this.events.push(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'Tab', 'F1', 'F2', 'F3', 'F4'].includes(e.code) && this.active) e.preventDefault(); });
    el.addEventListener('wheel', e => { if (!this.active) return; this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    el.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, y: e.clientY }; });
    addEventListener('pointerup', () => this.drag = null);
    addEventListener('pointermove', e => { if (!this.drag || !this.active) return; this.lookX = Math.max(-2.6, Math.min(2.6, this.lookX - (e.clientX - this.drag.x) * .005)); this.lookY = Math.max(-.6, Math.min(1.3, this.lookY - (e.clientY - this.drag.y) * .005)); this.drag = { x: e.clientX, y: e.clientY }; this.lastLook = performance.now(); });
    el.addEventListener('dblclick', () => { this.lookX = 0; this.lookY = 0; });
  }
  pad() { const gps = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; return gps[0] || null; }
  padMap(gp) { const m = this.s.pads && this.s.pads[gp.id]; return m || defaultPadMap(gp); }
  // 回傳飛行輸入
  poll(dt) {
    const k = this.keys, inv = this.s.invert ? -1 : 1, simple = this.s.simple !== false, out = { pitch: 0, roll: 0, yaw: 0, brake: false, airbrake: false, boost: false, slow: false, chase: false, press: [] };
    const up = (k.has('KeyW') || k.has('ArrowUp')) ? 1 : 0, dn = (k.has('KeyS') || k.has('ArrowDown')) ? 1 : 0;
    const tp = simple ? up - dn : dn - up, tr = ((k.has('KeyD') || k.has('ArrowRight')) ? 1 : 0) - ((k.has('KeyA') || k.has('ArrowLeft')) ? 1 : 0);
    const ramp = (v, t) => v + Math.max(-dt * 3.5, Math.min(dt * 3.5, t - v)); this.kp = ramp(this.kp, tp * inv); this.kr = ramp(this.kr, tr * (simple ? 1 : .6));
    out.pitch = this.kp; out.roll = this.kr; out.yaw = simple ? 0 : (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    if (simple) { out.boost = k.has('ShiftLeft') || k.has('ShiftRight'); out.slow = k.has('KeyF'); }
    else { if (k.has('KeyR') || k.has('ShiftLeft') || k.has('Equal')) this.throttle = Math.min(1, this.throttle + dt * .45);
      if (k.has('KeyF') || k.has('Minus')) this.throttle = Math.max(0, this.throttle - dt * .45); out.airbrake = k.has('KeyZ'); }
    out.fire = k.has('Space');
    out.brake = k.has('KeyB'); out.chase = k.has('KeyV') || (simple && k.has('KeyE')); out.lookTarget = k.has('Tab') || (simple && k.has('KeyQ')); out.lookBack = k.has('KeyX');
    for (const c of this.events) { const map = { KeyG: 'gear', KeyC: 'camera', KeyP: 'pause', Escape: 'pause', Digit1: 'cmd0', Digit2: 'cmd1', Digit3: 'cmd2', Digit4: 'cmd3', Digit5: 'cmd4', Digit6: 'cmd5', KeyT: 'ab', KeyH: 'help', F1: 'view0', F2: 'view1', F3: 'view2', F4: 'view3', KeyM: 'radar', KeyN: 'autoNav', KeyL: 'autoLand', KeyY: 'weapon', KeyR: simple ? 'weapon' : null }; if (map[c]) out.press.push(map[c]); }
    this.events.length = 0;
    const gp = this.pad(); this.padName = gp ? gp.id : null;
    if (gp) {
      const m = this.padMap(gp); const ax = (f) => { const a = m.axes[f]; if (!a || a.i < 0 || a.i >= gp.axes.length) return null; let v = gp.axes[a.i] * (a.inv ? -1 : 1); return v; };
      const dz = (v) => v === null ? 0 : Math.abs(v) < .08 ? 0 : Math.sign(v) * (Math.abs(v) - .08) / .92;
      const curve = v => Math.sign(v) * (v * v * .55 + Math.abs(v) * .45);
      const p = dz(ax('pitch')), r = dz(ax('roll')), y = dz(ax('yaw'));
      if (Math.abs(p) > .01) out.pitch = curve(p) * inv; if (Math.abs(r) > .01) out.roll = curve(r); if (Math.abs(y) > .01) out.yaw = y;
      const th = ax('throttle'); if (th !== null && m.axes.throttle.i >= 0) { const t = (th + 1) / 2; if (Math.abs(t - (this.lastAbs ?? t)) > .01 || this.absMode) { this.absMode = true; this.throttle = Math.max(0, Math.min(1, t)); } this.lastAbs = t; }
      const lx = dz(ax('lookX')), ly = dz(ax('lookY')); if (lx || ly) { this.lookX = -lx * 2.4; this.lookY = -ly * 1.1; this.padLook = true; } else if (this.padLook) { this.lookX *= .85; this.lookY *= .85; if (Math.abs(this.lookX) < .01) this.padLook = false; }
      const B = (f) => { const i = m.buttons[f]; return i >= 0 && gp.buttons[i] ? gp.buttons[i].value > .4 : false; };
      if (simple) { if (B('thrUp')) out.boost = true; if (B('thrDown')) out.slow = true; }
      else { if (B('thrUp')) { this.throttle = Math.min(1, this.throttle + dt * .5); this.absMode = false; } if (B('thrDown')) { this.throttle = Math.max(0, this.throttle - dt * .5); this.absMode = false; } }
      if (B('chase')) out.chase = true; if (B('fire')) out.fire = true; if (B('lookTarget')) out.lookTarget = true; if (B('lookBack')) out.lookBack = true;
      if (B('yawL')) out.yaw = -1; if (B('yawR')) out.yaw = 1; if (B('brake')) out.brake = true; if (B('airbrake')) out.airbrake = true;
      for (const f of ['gear', 'camera', 'cmdPrev', 'cmdNext', 'cmdSend', 'pause', 'look0', 'autoNav', 'autoLand', 'weapon']) { const i = m.buttons[f]; const now = i >= 0 && gp.buttons[i] && gp.buttons[i].pressed; if (now && !this.prevBtn[i]) out.press.push(f); }
      this.prevBtn = gp.buttons.map(b => b.pressed);
    }
    if (out.press.includes('look0')) { this.lookX = 0; this.lookY = 0; }
    if (!this.drag && !this.padLook && performance.now() - this.lastLook > 1500) { const k2 = Math.max(0, 1 - dt * 3); this.lookX *= k2; this.lookY *= k2; }
    out.wheel = this.wheel; this.wheel = 0; out.weaponSwitch = out.press.includes('weapon');
    out.throttle = this.throttle; out.lookX = this.lookX; out.lookY = this.lookY; return out;
  }
  rumble(strong, weak, ms) { const gp = this.pad(); try { gp && gp.vibrationActuator && gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch (e) { } }
}
