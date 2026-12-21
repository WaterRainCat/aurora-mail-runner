// Synthesised sound: a puttering engine whose note follows the throttle,
// wind rush with speed, and little chimes for rings, parcels and warnings.
// Everything is WebAudio oscillators and filtered noise — no audio files.

export class SoundDeck {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  // Browsers only start audio after a gesture; call this on first input.
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    // Engine: two detuned saws through a low-pass, pitch set by throttle.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'square';
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    this.engineSub.connect(engineFilter);
    engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();

    // Wind: looped noise through a band-pass, loudness set by airspeed.
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(windFilter).connect(this.windGain).connect(this.master);
    noise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // Called every frame while flying; silent on menus.
  updateFlight(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 55 + throttle * 95 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.14, speed / 700) : 0, t, 0.15);
  }

  blip(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  ringChime(combo) {
    const lift = Math.pow(2, Math.min(combo || 1, 8) / 12); // chain climbs in pitch
    this.blip(880 * lift, 0.35, 'sine', 0.18);
    this.blip(1318 * lift, 0.5, 'sine', 0.12);
  }
  perfectChime(combo) {
    const lift = Math.pow(2, Math.min(combo || 1, 8) / 12);
    [880, 1108, 1318, 1760].forEach((f, i) =>
      setTimeout(() => this.blip(f * lift, 0.5, 'sine', 0.15), i * 75));
  }
  gateChime() {
    // A rising whoosh-arpeggio: the wind itself applauding.
    this.blip(520, 0.42, 'sine', 0.14, 1560);
    [784, 1046, 1568].forEach((f, i) =>
      setTimeout(() => this.blip(f, 0.4, 'triangle', 0.13), i * 70));
  }
  skimSound() {
    this.blip(1900, 0.34, 'sine', 0.06, 900);   // spray hissing off the skis
    this.blip(660, 0.22, 'triangle', 0.09, 880);
  }
  stampChime() {
    this.blip(1568, 0.3, 'triangle', 0.16);
    setTimeout(() => this.blip(2093, 0.45, 'triangle', 0.13), 90);
  }
  touchdown() {
    this.blip(110, 0.5, 'triangle', 0.26, 55);       // skis kiss the ice
    this.blip(2400, 0.18, 'sine', 0.05, 1400);       // hiss of snow spray
  }
  surgeChime() {
    // The sky itself igniting: a rising aurora arpeggio with a shimmer tail.
    [659, 880, 1108, 1318, 1760].forEach((f, i) =>
      setTimeout(() => this.blip(f, 0.65, 'sine', 0.15), i * 85));
    this.blip(330, 1.1, 'triangle', 0.1, 990);
  }
  surgeEndChime() {
    [1318, 880].forEach((f, i) =>
      setTimeout(() => this.blip(f, 0.5, 'sine', 0.1), i * 160));
  }
  nearMissSound() {
    // Air whistling off the rim she just clipped past.
    this.blip(1500, 0.32, 'sine', 0.09, 620);
  }
  parcelThud() { this.blip(140, 0.25, 'triangle', 0.22, 70); }
  warning() {
    this.blip(392, 0.16, 'square', 0.07);
    setTimeout(() => this.blip(392, 0.16, 'square', 0.07), 210);
  }
  scrape() { this.blip(90, 0.4, 'sawtooth', 0.2, 45); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.blip(f, 0.55, 'triangle', 0.16), i * 130));
  }
}
