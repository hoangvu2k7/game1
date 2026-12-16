import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIO_MIX, GameAudio, engineFrequency, trackGear } from '../audio.js';

// A small Web Audio control stub checks routing and silence transitions. Actual
// perceived loudness still requires a browser render/listening check.
class AudioParamStub {
  constructor(value = 0) { this.value = value; this.events = []; }
  setTargetAtTime(value) { this.value = value; this.events.push(value); }
  setValueAtTime(value) { this.value = value; this.events.push(value); }
  linearRampToValueAtTime(value) { this.value = value; this.events.push(value); }
  exponentialRampToValueAtTime(value) { this.value = value; this.events.push(value); }
}

class AudioNodeStub {
  constructor() { this.outputs = []; }
  connect(destination) { this.outputs.push(destination); }
  disconnect() { this.outputs = []; }
  start() { this.started = true; }
  stop() { this.stopped = true; }
}

class AudioContextStub {
  constructor() {
    this.currentTime = 1; this.sampleRate = 100; this.state = 'running';
    this.destination = new AudioNodeStub(); this.sources = []; this.buffers = [];
  }
  async suspend() { this.state = 'suspended'; }
  async resume() { this.state = 'running'; }
  createGain() { return Object.assign(new AudioNodeStub(), { gain: new AudioParamStub() }); }
  createBiquadFilter() { return Object.assign(new AudioNodeStub(), { frequency: new AudioParamStub(), Q: new AudioParamStub() }); }
  createDynamicsCompressor() {
    const node = new AudioNodeStub();
    for (const key of ['threshold', 'knee', 'ratio', 'attack', 'release']) node[key] = new AudioParamStub();
    return node;
  }
  createOscillator() {
    const node = Object.assign(new AudioNodeStub(), { frequency: new AudioParamStub() });
    this.sources.push(node); return node;
  }
  createBufferSource() {
    const node = Object.assign(new AudioNodeStub(), { playbackRate: new AudioParamStub(1) });
    this.sources.push(node); return node;
  }
  createBuffer(channels, samples, sampleRate) {
    const data = new Float32Array(samples);
    const buffer = { length: samples, sampleRate, getChannelData: () => data };
    this.buffers.push(buffer); return buffer;
  }
}

async function withAudio(action) {
  const original = globalThis.AudioContext;
  globalThis.AudioContext = AudioContextStub;
  try {
    const audio = new GameAudio(); audio.enabled = true;
    assert.equal(await audio.unlock(), true);
    await action(audio);
  } finally {
    if (original === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = original;
  }
}

test('driving exhaust has mix priority over pickup chimes and retains peak protection', async () => {
  await withAudio(audio => {
    audio.update({ speed: 0, gas: 1 });
    const engineGain = audio.engine.gain.gain.value;
    assert.ok(engineGain >= (AUDIO_MIX.coin + AUDIO_MIX.coinOvertone) * 12, 'throttle at a standstill must already dominate even overlapping coin harmonics');
    assert.ok(audio.engine.filter.frequency.value >= 1000, 'exhaust harmonics must remain audible on small speakers');
    audio.coin();
    const samples = audio._coinBuffer.getChannelData(0);
    const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    assert.ok(peak > 0 && peak < engineGain / 12, 'generated pickup audio must keep the requested engine priority');
    assert.deepEqual(audio.master.outputs, [audio.compressor], 'all sound must pass through the peak protection bus');
    assert.deepEqual(audio.compressor.outputs, [audio.context.destination]);
    assert.ok(audio.compressor.threshold.value < 0);
    assert.ok(audio.compressor.ratio.value >= 4);
  });
});

test('coin bursts reuse one short buffer, bound simultaneous sources, and release ended voices', async () => {
  await withAudio(audio => {
    const ctx = audio.context, buffersBefore = ctx.buffers.length, sourcesBefore = ctx.sources.length;
    audio.coin();
    const buffer = audio._coinBuffer, first = ctx.sources.at(-1);
    assert.equal(ctx.sources.length, sourcesBefore + 1, 'one PCM source replaces four pickup nodes');
    audio.coin();
    assert.equal(ctx.sources.length, sourcesBefore + 1, 'same-frame pickups coalesce');
    for (let i = 0; i < 20; i++) { ctx.currentTime += AUDIO_MIX.coinInterval + 0.001; audio.coin(); }
    assert.equal(audio._coinSources.size, AUDIO_MIX.coinVoices, 'even delayed ended callbacks cannot grow active voices forever');
    assert.equal(ctx.buffers.length, buffersBefore + 1, 'the pickup waveform is built only once');
    assert.equal(buffer.sampleRate, 22050);
    assert.ok(buffer.length * 4 < 18000, 'cached mono pickup uses less than 18 KB');
    first.onended();
    assert.equal(first.outputs.length, 0);
    ctx.currentTime += 0.1; audio.coin();
    assert.equal(audio._coinSources.size, AUDIO_MIX.coinVoices, 'released voices can be reused');
    assert.equal(ctx.sources.at(-1).buffer, buffer);
    audio.setEnabled(false);
    const mutedCount = ctx.sources.length;
    ctx.currentTime += 1; audio.coin();
    assert.equal(ctx.sources.length, mutedCount, 'mute cannot allocate pickup voices');
  });
});

test('exhaust pops play immediately, scale with strength and reuse one short decaying waveform', async () => {
  await withAudio(audio => {
    const ctx = audio.context, before = ctx.buffers.length;
    // A fixed impulse makes the attack and resonant tail checks repeatable.
    audio.noise.getChannelData(0).fill(0)[16] = 1;
    audio.backfire(0.4);
    const first = ctx.sources.at(-1), gain = first.outputs[0];
    assert.ok(first.started);
    assert.equal(gain.outputs[0], audio.master);
    assert.equal(gain.gain.value, AUDIO_MIX.backfire * 0.4);
    const samples = first.buffer.getChannelData(0);
    const peak = data => data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    assert.ok(samples.length / first.buffer.sampleRate < 0.2);
    assert.ok(peak(samples.subarray(0, 220)) > 0.6, 'strong attack within the first 10 ms');
    assert.ok(peak(samples.subarray(440, 880)) > 0.2, 'the low pulse outlasts the initial crack');
    assert.ok(peak(samples.subarray(-220)) < 0.02, 'tail has faded before playback ends');
    audio.backfire();
    const second = ctx.sources.at(-1);
    assert.ok(first.stopped, 'a second pop replaces the previous voice');
    assert.equal(second.buffer, first.buffer);
    assert.equal(ctx.buffers.length, before + 1);
    assert.equal(second.outputs[0].gain.value, AUDIO_MIX.backfire);
    assert.ok(second.outputs[0].gain.value > 1, 'a full bang has a stronger output than the previous exhaust mix');
    assert.ok(second.outputs[0].gain.value > gain.gain.value * 2, 'full-load bangs must be clearly louder than moderate overrun pops');
    assert.ok(second.playbackRate.value < first.playbackRate.value, 'full-load bangs have a deeper and longer body than moderate pops');
    first.onended();
    assert.equal(first.outputs.length + gain.outputs.length, 0);
    audio.update({ paused: true });
    assert.ok(second.stopped, 'a late callback cannot prevent pause stopping the latest pop');
  });
});

test('exhaust strength rejects invalid values and clamps oversized bangs before playback', async () => {
  await withAudio(audio => {
    const ctx = audio.context, sourcesBefore = ctx.sources.length, buffersBefore = ctx.buffers.length;
    for (const strength of [0, -1, NaN, Infinity, -Infinity, '1', null]) audio.backfire(strength);
    assert.equal(ctx.sources.length, sourcesBefore, 'invalid strengths must not allocate audio voices');
    assert.equal(ctx.buffers.length, buffersBefore, 'invalid strengths must not generate a waveform');

    audio.backfire(Number.MAX_VALUE);
    const source = ctx.sources.at(-1);
    assert.ok(source.started);
    assert.equal(source.outputs[0].gain.value, AUDIO_MIX.backfire, 'oversized strengths use the full-bang gain');
    assert.ok(source.playbackRate.value >= .9 - 1e-12 && source.playbackRate.value <= 1.02, 'oversized strengths retain the full-bang pitch range');
    assert.equal(ctx.sources.length, sourcesBefore + 1);
    assert.equal(ctx.buffers.length, buffersBefore + 1);
  });
});

test('exhaust pops stop on mute and never start while suspended or disabled', async () => {
  await withAudio(async audio => {
    const ctx = audio.context, before = ctx.sources.length;
    await ctx.suspend();
    audio.backfire();
    assert.equal(ctx.sources.length, before);
    await ctx.resume();
    audio.backfire();
    const source = ctx.sources.at(-1);
    audio.setEnabled(false);
    assert.ok(source.stopped);
    await ctx.resume();
    audio.backfire();
    assert.equal(ctx.sources.length, before + 1);
  });
});

test('audio automation runs at 30 Hz on a 144 Hz display while pedal changes remain immediate', async () => {
  await withAudio(audio => {
    const gain = audio.engine.gain.gain;
    for (let i = 0; i < 144; i++) {
      audio.context.currentTime = 1 + i / 144;
      audio.update({ speed: 12, gas: 1 });
    }
    assert.ok(gain.events.length >= 24 && gain.events.length <= 31, 'interpolated audio should submit no more than 30 controls per second');
    const before = gain.events.length;
    audio.context.currentTime += 0.001;
    audio.update({ speed: 12, gas: 0 });
    assert.equal(gain.events.length, before + 1, 'releasing the pedal bypasses the control rate limit');
    const lower = gain.value;
    audio.update({ speed: 12, gas: 1 });
    assert.ok(gain.value > lower);
  });
});

test('muting suspends the audio thread and rapid unmute resumes it after suspension', async () => {
  await withAudio(async audio => {
    audio.update({ gas: 1 });
    audio.setEnabled(false);
    assert.equal(audio.context.state, 'suspended');
    audio.setEnabled(true);
    assert.equal(await audio.unlock(), true);
    assert.equal(audio.context.state, 'running');
    audio.update({ gas: 1 });
    assert.ok(audio.engine.gain.gain.value > 0);
    assert.equal(audio.context.buffers.length, 1, 'mute/unmute reuses noise and its graph');
  });
});

test('pause, stop, and mute silence every continuous layer without rescheduling idle audio', async () => {
  await withAudio(audio => {
    const gains = [audio.engine.gain.gain, ...Object.values(audio.ambience).map(layer => layer.gain.gain)];
    audio.update({ speed: 24, gas: 1 });
    assert.ok(gains.every(gain => gain.value > 0));
    const continuousSources = audio.context.sources.length;
    audio.update({ paused: true });
    assert.ok(gains.every(gain => gain.value === 0));
    const eventCounts = gains.map(gain => gain.events.length);
    for (let i = 0; i < 60; i++) audio.update({ paused: true });
    assert.deepEqual(gains.map(gain => gain.events.length), eventCounts, 'paused frames should not keep submitting gain automation');
    audio.update({ speed: 24, gas: 1 });
    assert.ok(gains.every(gain => gain.value > 0), 'resume restores engine, road, and wind');
    assert.equal(audio.context.sources.length, continuousSources, 'driving updates reuse existing sources');
    audio.stop();
    assert.ok(gains.every(gain => gain.value === 0), 'ending a race mutes all continuous layers');
    audio.update({ speed: 24, gas: 1 });
    audio.setEnabled(false);
    assert.equal(audio.master.gain.value, 0);
    assert.ok(gains.every(gain => gain.value === 0));
    audio.update({ speed: 24, gas: 1 });
    assert.ok(gains.every(gain => gain.value === 0), 'muted driving cannot restart continuous sounds');
  });
});

test('engine pitch shared by the tachometer stays in range at idle, in reverse and in the air', () => {
  assert.equal(engineFrequency(0, 0, true), 35);
  assert.equal(engineFrequency(-18, 1, true), engineFrequency(18, 1, true));
  assert.ok(engineFrequency(12, 1, false) > engineFrequency(12, 1, true));
  assert.ok(engineFrequency(120, 1, false) * 30 < 4800);
});

test('track gear changes lower RPM and the tachometer stays live above 300 km/h', () => {
  for (const count of [5, 6, 7, 8]) {
    const max = 355 / 3.6;
    const pitch = speed => engineFrequency(speed, 1, true, max, count);
    for (let gear = 2; gear <= count; gear++) {
      const shift = max * gear / (count + 1);
      assert.equal(trackGear(shift - .01, max, count), gear - 1);
      assert.equal(trackGear(shift + .01, max, count), gear);
      assert.ok(pitch(shift - .01) > pitch(shift + .01));
    }
    assert.ok(pitch(max - 1) < pitch(max));
    assert.equal(trackGear(max * 1.2, max, count), count);
    assert.ok(pitch(max * 1.2) * 30 < 9000);
  }
});
