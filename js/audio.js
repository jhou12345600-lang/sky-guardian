// WebAudio 合成音效：發動機、風切、警告、無線電
export class Sound {
  constructor() { this.ok = false; this.vol = .7; }
  init() {
    if (this.ok) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx; this.ok = true; this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    const noise = (sec, brown) => { const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + .02 * w) / 1.02; d[i] = brown ? l * 3.5 : w; } return b; };
    this.white = noise(2, false); this.brown = noise(3, true);
    const loop = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    // 發動機低頻
    this.eng = c.createGain(); this.eng.gain.value = 0; this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 300; loop(this.brown).connect(this.engF).connect(this.eng).connect(this.master);
    this.whine = c.createOscillator(); this.whine.type = 'sawtooth'; this.whine.frequency.value = 200; this.whG = c.createGain(); this.whG.gain.value = 0; const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 1200; wf.Q.value = 3; this.whine.connect(wf).connect(this.whG).connect(this.master); this.whine.start(); this.wf = wf;
    this.ab = c.createGain(); this.ab.gain.value = 0; const abf = c.createBiquadFilter(); abf.type = 'lowpass'; abf.frequency.value = 900; loop(this.white).connect(abf).connect(this.ab).connect(this.master);
    this.wind = c.createGain(); this.wind.gain.value = 0; this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 600; this.windF.Q.value = .6; loop(this.white).connect(this.windF).connect(this.wind).connect(this.master);
    this.rainG = c.createGain(); this.rainG.gain.value = 0; const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500; loop(this.white).connect(rf).connect(this.rainG).connect(this.master);
  }
  setVol(v) { this.vol = v; if (this.ok) this.master.gain.value = v; }
  engine(thr, spd, ab, cockpit, on = true, rain = false) {
    if (!this.ok) return; const t = this.ctx.currentTime, k = on ? 1 : 0, cp = cockpit ? .55 : 1;
    this.eng.gain.setTargetAtTime(k * (.25 + thr * .5) * cp, t, .2); this.engF.frequency.setTargetAtTime(160 + thr * 520, t, .3);
    this.whine.frequency.setTargetAtTime(180 + thr * 260, t, .4); this.whG.gain.setTargetAtTime(k * (.012 + thr * .02) * (cockpit ? .5 : 1), t, .3); this.wf.frequency.setTargetAtTime(900 + thr * 1500, t, .4);
    this.ab.gain.setTargetAtTime(k * (ab ? .35 : 0) * cp, t, .25);
    this.wind.gain.setTargetAtTime(k * Math.min(.35, spd / 900) * (cockpit ? 1.2 : .8), t, .3); this.windF.frequency.setTargetAtTime(300 + spd * 2.2, t, .3);
    this.rainG.gain.setTargetAtTime(k * (rain ? .08 : 0), t, .5);
  }
  tone(freq, dur, type = 'square', vol = .08, when = 0) { if (!this.ok) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = freq; const t = c.currentTime + when;
    g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + dur * .8, .02); o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + .1); }
  burst(dur = .08, vol = .15, freq = 2000) { if (!this.ok) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; s.buffer = this.white; const t = c.currentTime;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + dur + .05); }
  radio() { this.burst(.06, .12, 2400); this.tone(1400, .05, 'sine', .04, .02); }
  thump(v = .5) { if (!this.ok) return; this.burst(.25, .4 * v, 120); this.tone(55, .2, 'sine', .3 * v); }
  boom() { if (!this.ok) return; this.burst(1.6, .7, 90); this.burst(.8, .4, 400); }
  click() { this.tone(900, .03, 'square', .03); }
  // ---- 無線電語音：瀏覽器語音合成（中文），依發話者改變音調與語速 ----
  pickVoice() { if (this.voice !== undefined || !window.speechSynthesis) return this.voice; const vs = speechSynthesis.getVoices(); if (!vs.length) return null;
    this.voice = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh[-_](HK|Hant)/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null; return this.voice; }
  speak(text, who = 'tower', urgent = false) { if (!window.speechSynthesis || !this.ok && !text) return; try {
      const P = { tower: [1, 1.08], wing0: [.85, 1.05], wing1: [1.25, 1.18], wing2: [1.05, 1.1], wing3: [.95, 1], wing4: [1.15, 1.12], enemy: [.6, 1.15], warn: [1.1, 1.25], ally: [.9, 1.12], hq: [.95, 1.02] }[who] || [1, 1.1];
      const t = String(text).replace(/[「」『』]/g, '').replace(/[A-Z]{2,}/g, m => m.split('').join(' ')).slice(0, 90); if (!t.trim()) return;
      if (urgent || speechSynthesis.pending && this.qn > 2) { speechSynthesis.cancel(); this.qn = 0; }
      const u = new SpeechSynthesisUtterance(t); u.lang = 'zh-TW'; const v = this.pickVoice(); if (v) u.voice = v; u.pitch = P[0]; u.rate = P[1]; u.volume = Math.min(1, (this.vol || .7) * (who === 'enemy' ? .6 : 1) + .2);
      this.qn = (this.qn || 0) + 1; u.onend = () => { this.qn = Math.max(0, this.qn - 1); }; speechSynthesis.speak(u); } catch (e) { } }
  hush() { try { window.speechSynthesis && speechSynthesis.cancel(); this.qn = 0; } catch (e) { } }
  // 穿雲氣流聲
  cloud(on) { if (!this.ok) return; if (!this.cloudG) { const c = this.ctx; this.cloudG = c.createGain(); this.cloudG.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 450; f.Q.value = .5; const s = c.createBufferSource(); s.buffer = this.brown; s.loop = true; s.start(); s.connect(f).connect(this.cloudG).connect(this.master); }
    this.cloudG.gain.setTargetAtTime(on ? .22 : 0, this.ctx.currentTime, on ? .15 : .5); }
}
