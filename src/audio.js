// All sound in this game is synthesized with the Web Audio API - no audio
// files to load, so it works offline and starts instantly.
export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.heartbeatTimer = 0;
    this.heartbeatInterval = 1.1;
    this.footstepTimer = 0;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) return;

    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    this._buildNoiseBuffer();
    this._startAmbientDrone();
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  _buildNoiseBuffer() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  _startAmbientDrone() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    for (const [freq, det] of [
      [54, 0],
      [57, 3],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.detune.value = det;

      const gain = ctx.createGain();
      gain.gain.value = 0.05;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07 + Math.random() * 0.05;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      lfo.start(now);
    }
  }

  // Short filtered noise burst - footsteps, page pickups, etc.
  _noiseBurst({ duration = 0.08, filterFreq = 800, gain = 0.25, type = "bandpass" } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    filter.Q.value = 1;

    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  footstep() {
    if (!this.ctx) return;
    this._noiseBurst({
      duration: 0.09,
      filterFreq: 220 + Math.random() * 80,
      gain: 0.12,
      type: "lowpass",
    });
  }

  pickup() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    const gain = ctx.createGain();

    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.25);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.25, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  // One low "thump-thump" heartbeat pulse.
  _heartbeatPulse(volume) {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    for (const offset of [0, 0.18]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 60;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(volume, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    }
  }

  // dangerLevel: 0 (safe) .. 1 (monster right on top of you)
  update(delta, dangerLevel) {
    if (!this.ctx) return;

    this.heartbeatInterval = 1.1 - dangerLevel * 0.75;
    this.heartbeatTimer -= delta;
    if (this.heartbeatTimer <= 0 && dangerLevel > 0.05) {
      this.heartbeatTimer = this.heartbeatInterval;
      this._heartbeatPulse(0.15 + dangerLevel * 0.45);
    }
  }

  // Gunshot: a sharp noise crack plus a low-frequency thump for weight.
  gunshot() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this._noiseBurst({ duration: 0.15, filterFreq: 2200, gain: 0.5, type: "highpass" });

    const osc = ctx.createOscillator();
    osc.type = "square";
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.12);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  // Wall shattering: a longer, lower rumble of noise.
  wallBreak() {
    if (!this.ctx) return;
    this._noiseBurst({ duration: 0.35, filterFreq: 350, gain: 0.4, type: "lowpass" });
    this._noiseBurst({ duration: 0.5, filterFreq: 900, gain: 0.2, type: "bandpass" });
  }

  stinger() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this._noiseBurst({ duration: 0.6, filterFreq: 1800, gain: 0.5, type: "highpass" });

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.9);
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.05);
  }
}
