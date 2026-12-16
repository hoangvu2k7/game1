// Keep the exhaust in front of the short pickup chimes. Values are gains before
// the master bus; its compressor catches overlapping impact and pickup peaks.
export const AUDIO_MIX = Object.freeze({
  master: 0.68,
  engineIdle: 0.08,
  engineThrottle: 0.19,
  engineSpeed: 0.001,
  // More of the exhaust's harmonics reach small phone speakers.
  engineCutoff: 420,
  engineCutoffThrottle: 780,
  engineCutoffSpeed: 10,
  backfire: 1.25,
  coin: 0.012,
  coinOvertone: 0.007,
  coinInterval: 0.09,
  coinVoices: 3,
  controlInterval: 1 / 30,
  bufferSampleRate: 22050,
  compressorThreshold: -8,
  compressorKnee: 6,
  compressorRatio: 6,
});

// First gear spans twice as much road speed as each subsequent gear. Using
// the configured final drive keeps the shift points aligned after upgrades.
export function trackGear(speed, maxSpeed, count) {
  return Math.min(count, Math.max(1, Math.floor(Math.abs(speed) * (count + 1) / maxSpeed)));
}

// Two simulated ignition pulses per revolution. The instruments must also
// work before the audio context is unlocked, or while the sound is muted.
export function engineFrequency(speed, throttle, onGround, maxSpeed, gearCount) {
  if (gearCount && maxSpeed > 0) {
    const gear = trackGear(speed, maxSpeed, gearCount);
    const progress = Math.abs(speed) * (gearCount + 1) / (maxSpeed * (gear + 1));
    return Math.min(294, 35 + 223 * progress + throttle * (onGround ? 27 : 53));
  }
  return 35 + Math.min(35, Math.abs(speed) || 0) * 2 + throttle * (onGround ? 21 : 44);
}

/** Procedural game audio. Call unlock() from a pointer/key gesture. */
export class GameAudio {
  constructor() {
    this.enabled = false;
    this.context = null;
    this.master = null;
    this.compressor = null;
    this.engine = null;
    this._lastCoin = -Infinity;
    this._lastLanding = -Infinity;
    this.ambience = null;
    this._continuousActive = false;
    this._lastUpdate = -Infinity;
    this._lastThrottle = 0;
    this._lastGround = true;
    this._lastMap = '';
    this._coinBuffer = null;
    this._coinSources = new Set();
    this._backfireBuffer = null;
    this._backfireSource = null;
    this._suspending = null;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    if (this.enabled) this.unlock();
    if (this.context && this.master) {
      this.master.gain.setTargetAtTime(this.enabled ? AUDIO_MIX.master : 0, this.context.currentTime, 0.04);
    }
    if (!this.enabled) {
      this.stop();
      // A muted Web Audio graph would otherwise keep oscillators and noise
      // filters running in the audio thread throughout the race.
      if (this.context?.suspend) {
        this._suspending = Promise.resolve(this.context.suspend()).catch(() => {});
      }
    }
    return this.enabled;
  }

  async unlock() {
    if (!this.enabled) return false;
    try {
      if (!this.context) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return false;
        this.context = new Context();
        this.master = this.context.createGain();
        this.master.gain.value = this.enabled ? AUDIO_MIX.master : 0;
        this.compressor = this.context.createDynamicsCompressor();
        this.compressor.threshold.value = AUDIO_MIX.compressorThreshold;
        this.compressor.knee.value = AUDIO_MIX.compressorKnee;
        this.compressor.ratio.value = AUDIO_MIX.compressorRatio;
        this.compressor.attack.value = 0.003;
        this.compressor.release.value = 0.12;
        this.master.connect(this.compressor);
        this.compressor.connect(this.context.destination);
        this._createEngine();
        this._createAmbience();
      }
      // A rapid mute/unmute must wait for a pending suspend before resuming.
      if (this._suspending) { await this._suspending; this._suspending = null; }
      if (!this.enabled) return false;
      if (this.context.state === 'suspended') await this.context.resume();
      return this.context.state === 'running';
    } catch {
      return false;
    }
  }

  _createEngine() {
    const ctx = this.context;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = AUDIO_MIX.engineCutoff;
    filter.Q.value = 0.55;
    filter.connect(gain);
    gain.connect(this.master);
    const oscillators = [0, 0.32].map((detune) => {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = 36 + detune;
      oscillator.connect(filter);
      oscillator.start();
      return oscillator;
    });
    this.engine = {gain, filter, oscillators};
  }

  _createAmbience() {
    const ctx = this.context;
    const sampleRate = AUDIO_MIX.bufferSampleRate;
    this.noise = ctx.createBuffer(1, sampleRate / 2, sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const layer = (type, frequency) => {
      const source = ctx.createBufferSource();
      source.buffer = this.noise; source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type; filter.frequency.value = frequency; filter.Q.value = 0.55;
      const gain = ctx.createGain(); gain.gain.value = 0;
      source.connect(filter); filter.connect(gain); gain.connect(this.master);
      source.start();
      return { source, filter, gain };
    };
    this.ambience = { road: layer('lowpass', 540), wind: layer('bandpass', 850) };
  }

  update({speed = 0, gas = false, onGround = true, paused = false, load = 1, airHeight = 0, map = 'meadow', maxSpeed, gearCount} = {}) {
    if (!this.context || !this.engine) return;
    if (!this.enabled || paused) {
      if (this._continuousActive || this._backfireSource) this.stop();
      return;
    }
    const now = this.context.currentTime;
    const throttle = typeof gas === 'number' ? Math.min(1, Math.max(0, Number.isFinite(gas) ? gas : 0)) : Number(Boolean(gas));
    // Web Audio interpolates these targets on the audio thread; updating at
    // 120/144 display Hz only grows automation queues. Pedal/contact changes
    // still take effect immediately.
    const changed = Math.abs(throttle - this._lastThrottle) >= 0.05 || onGround !== this._lastGround || map !== this._lastMap;
    if (this._continuousActive && !changed && now - this._lastUpdate < AUDIO_MIX.controlInterval) return;
    this._continuousActive = true;
    this._lastUpdate = now; this._lastThrottle = throttle; this._lastGround = onGround; this._lastMap = map;
    const velocity = Math.min(35, Math.abs(Number(speed) || 0));
    const landingLoad = Math.max(0, 1 - (now - this._lastLanding) / 0.22);
    const rev = engineFrequency(gearCount ? speed : velocity, throttle, onGround, maxSpeed, gearCount) - landingLoad * 7;
    for (let i = 0; i < this.engine.oscillators.length; i++) {
      this.engine.oscillators[i].frequency.setTargetAtTime(rev * (i ? 1.012 : 1), now, 0.085);
    }
    this.engine.filter.frequency.setTargetAtTime(AUDIO_MIX.engineCutoff + velocity * AUDIO_MIX.engineCutoffSpeed + throttle * AUDIO_MIX.engineCutoffThrottle, now, 0.1);
    this.engine.gain.gain.setTargetAtTime(AUDIO_MIX.engineIdle + throttle * AUDIO_MIX.engineThrottle + velocity * AUDIO_MIX.engineSpeed, now, 0.055);
    if (this.ambience) {
      const { road, wind } = this.ambience;
      const surface = map === 'alpine' ? 0.65 : map === 'desert' ? 0.8 : 1;
      const contact = onGround ? Math.min(2, Math.max(0.2, load)) : 0;
      road.gain.gain.setTargetAtTime(Math.min(0.045, velocity * 0.0012) * contact * surface, now, 0.045);
      road.filter.frequency.setTargetAtTime(210 + velocity * 15, now, 0.08);
      const air = map === 'moon' ? 0 : Math.min(1, velocity / 32);
      wind.gain.gain.setTargetAtTime(air * air * (0.014 + Math.min(airHeight, 6) * 0.002), now, 0.18);
      wind.filter.frequency.setTargetAtTime(470 + velocity * 21, now, 0.2);
    }
  }

  _tone(frequency, duration = 0.1, volume = 0.1, type = 'sine', delay = 0, endFrequency = frequency) {
    if (!this.enabled || !this.context || this.context.state !== 'running') return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const envelope = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + Math.min(0.012, duration / 4));
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(envelope);
    envelope.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
    osc.onended = () => {osc.disconnect(); envelope.disconnect();};
  }

  coin() {
    const ctx = this.context;
    if (!this.enabled || !ctx || ctx.state !== 'running' || ctx.currentTime - this._lastCoin < AUDIO_MIX.coinInterval || this._coinSources.size >= AUDIO_MIX.coinVoices) return;
    this._lastCoin = ctx.currentTime;
    if (!this._coinBuffer) {
      // Reuse one short PCM chime: collecting a row of coins needs one source
      // per pickup instead of two oscillators plus two gain envelopes.
      const sampleRate = AUDIO_MIX.bufferSampleRate;
      this._coinBuffer = ctx.createBuffer(1, Math.ceil(sampleRate * 0.2), sampleRate);
      const samples = this._coinBuffer.getChannelData(0);
      const notes = [[1046.5, 0, 0.09, AUDIO_MIX.coin], [1568, 0.045, 0.13, AUDIO_MIX.coinOvertone]];
      for (const [frequency, delay, duration, volume] of notes) {
        const first = Math.ceil(delay * sampleRate), end = Math.min(samples.length, Math.ceil((delay + duration) * sampleRate));
        for (let i = first; i < end; i++) {
          const t = i / sampleRate - delay;
          const envelope = (t < 0.006 ? t / 0.006 : Math.exp(-(t - 0.006) * 35)) * Math.min(1, (duration - t) / 0.015);
          samples[i] += Math.sin(t * frequency * Math.PI * 2) * volume * envelope;
        }
      }
    }
    const source = ctx.createBufferSource();
    source.buffer = this._coinBuffer;
    source.connect(this.master);
    this._coinSources.add(source);
    source.onended = () => { source.disconnect(); this._coinSources.delete(source); };
    source.start();
  }

  fuel() {
    [523.25, 659.25, 783.99, 1046.5].forEach((note, index) => {
      this._tone(note, 0.18, 0.065, 'triangle', index * 0.075);
    });
  }

  backfire(strength = 1) {
    const ctx = this.context;
    if (!this.enabled || ctx?.state !== 'running' || !Number.isFinite(strength) || !(strength > 0)) return;
    const power = Math.min(1, strength);
    if (!this._backfireBuffer) {
      // A brief crack over a falling exhaust pulse and a rough, muffled tail.
      // Bake it once so even a series of pops only needs one source per hit.
      const rate = AUDIO_MIX.bufferSampleRate;
      this._backfireBuffer = ctx.createBuffer(1, Math.ceil(rate * 0.16), rate);
      const samples = this._backfireBuffer.getChannelData(0);
      const noise = this.noise.getChannelData(0);
      let low = 0, phase = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        low += 0.22 * (noise[i] - low);
        phase += 2 * Math.PI * (72 + 165 * Math.exp(-t * 85)) / rate;
        const crack = (noise[i] - low) * 1.6 * Math.exp(-t * 110);
        const body = (Math.sin(phase) * 0.85 + low * 1.8) * Math.exp(-t * 37);
        samples[i] = Math.min(1, t * 2500) * Math.tanh(crack + body);
      }
    }
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = this._backfireBuffer;
    // Full-load bangs have a deeper body than the lighter overrun crackle.
    source.playbackRate.value = 1.14 - power * 0.24 + Math.random() * 0.12;
    gain.gain.value = AUDIO_MIX.backfire * power;
    source.connect(gain); gain.connect(this.master);
    this._backfireSource?.stop();
    this._backfireSource = source;
    source.onended = () => {
      source.disconnect(); gain.disconnect();
      if (this._backfireSource === source) this._backfireSource = null;
    };
    source.start();
  }

  crash() {
    if (!this.enabled || !this.context || this.context.state !== 'running') return;
    this.stop();
    const ctx = this.context;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const envelope = ctx.createGain();
    source.buffer = this.noise;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(130, ctx.currentTime + 0.4);
    envelope.gain.setValueAtTime(0.2, ctx.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.44);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.start();
    source.stop(ctx.currentTime + 0.45);
    source.onended = () => {source.disconnect(); filter.disconnect(); envelope.disconnect();};
    this._tone(95, 0.3, 0.12, 'triangle', 0, 28);
  }

  jump() {
    this._tone(210, 0.12, 0.028, 'sine', 0, 390);
  }

  land(impact = 0, map = 'meadow') {
    if (!this.enabled || !this.context || this.context.state !== 'running') return;
    const ctx = this.context;
    const strength = Math.min(1, Math.max(0, (impact - 0.6) / 12));
    if (strength <= 0 || ctx.currentTime - this._lastLanding < 0.12) return;
    this._lastLanding = ctx.currentTime;
    // A low chassis thump and a short tyre/gravel scrape share the same impact.
    this._tone(88 + strength * 23, 0.12 + strength * 0.15, 0.025 + strength * 0.11, 'sine', 0, 31);
    if (!this.noise) return;
    const source = ctx.createBufferSource(); source.buffer = this.noise;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
    const envelope = ctx.createGain();
    const start = ctx.currentTime, duration = 0.09 + strength * 0.2;
    const surface = map === 'alpine' ? 0.6 : map === 'moon' ? 0.22 : 1;
    filter.frequency.setValueAtTime(420 + strength * 1600, start);
    filter.frequency.exponentialRampToValueAtTime(110, start + duration);
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.linearRampToValueAtTime((0.025 + strength * 0.15) * surface, start + 0.007);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter); filter.connect(envelope); envelope.connect(this.master);
    source.start(start); source.stop(start + duration + 0.01);
    source.onended = () => { source.disconnect(); filter.disconnect(); envelope.disconnect(); };
  }

  click() {
    this._tone(640, 0.045, 0.045, 'sine', 0, 480);
  }

  stop() {
    this._continuousActive = false;
    this._lastUpdate = -Infinity;
    this._backfireSource?.stop();
    this._backfireSource = null;
    if (this.context && this.engine) {
      this.engine.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.025);
      if (this.ambience) for (const layer of Object.values(this.ambience)) {
        layer.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.025);
      }
    }
  }
}
