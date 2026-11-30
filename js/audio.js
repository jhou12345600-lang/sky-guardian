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
}
