import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { interpolateState, selectArenaSpectator } from '../arena-client.js';
import { arenaVehicles, arenaLoadout, garageLoadout, garageAppearance, normalizeSave } from '../catalog.js';
import { GamePhysics, nitroKit } from '../physics.js';
import { engineFrequency, trackGear } from '../audio.js';

// Run the actual loop against a deterministic display clock. The page setup
// stays in main.js; these tests need no browser, timers or graphics driver.
const mainSource = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
function mainFunction(name) {
  const source = mainSource.match(new RegExp(`^function ${name}\\([^]*?^}`, 'm'))?.[0];
  assert.ok(source, `main.js must define ${name}`);
  return source;
}

function loopHarness({ quality = 'high', mode = 'playing' } = {}) {
  const callbacks = new Map(), draws = [], steps = [], cancelled = [], pops = [];
  let nextId = 0, now = 1000;
  const state = {
    x: 12, y: 2, vx: 12, vy: 0, angle: 0, speed: 12, time: 0,
    distance: 0, airHeight: 0, onGround: true, maxSpeed: 26, flatSpeed: 21, gearCount: 0,
    wheels: [{ x: 11, y: 1, angle: 0, load: 1 }, { x: 13, y: 1, angle: 0, load: 1 }],
  };
  const context = {
    mode, run: { fuel: 100, nitro: 100, peakSpeed: 0, map: 'meadow', difficulty: 'hard', vehicle: 'jeep', style: {}, parts: {}, pickups: [] },
    modal: null, arenaUI: { isOpen: false }, arenaSpectatingId: null,
    arenaPlayers: [], arenaState: null, arenaInputTimer: 0, arenaUiTimer: 0,
    arenaColors: ['#ec7249'], arena: { room: null },
    save: { map: 'meadow', difficulty: 'hard', vehicle: 'jeep', styles: { jeep: {} }, parts: { jeep: {} } },
    input: { gas: 1, brake: 0, boost: 0 },
    lastTime: 1000, accumulator: 0, renderAccumulator: 0,
    lastRenderTime: 1000, renderTime: 0, hudTimer: 0,
    lastSceneMode: mode, lastSceneWidth: 1280, lastSceneHeight: 720,
    frameRequest: 0, sceneVersion: 0, lastSceneVersion: 0, SIMULATION_STEP: 1 / 120,
    previousState: interpolateState(null, state, 1, {}), visualState: {},
    physics: { state },
    document: { hidden: false, body: { dataset: { graphics: quality } } },
    renderer: {
      width: 1280, height: 720, quality,
      render(options) { draws.push({ ...structuredClone(options), timestamp: now, simulationX: state.x }); },
    },
    audio: { update() {}, stop() {}, backfire(strength) { pops.push({ timestamp: now, strength }); } },
    Math: Object.assign(Object.create(Math), { random: () => .5 }),
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    interpolateState, engineFrequency, trackGear,
    isArena: () => false,
    vehicleStyle: () => ({}),
    raceState: () => state,
    updateHUD() {}, updateArenaView() {}, updateArenaRaceUI() {}, clearInput() {},
    requestAnimationFrame(callback) { const id = ++nextId; callbacks.set(id, callback); return id; },
    cancelAnimationFrame(id) { cancelled.push(id); callbacks.delete(id); },
    pause() { context.mode = 'paused'; },
    step(dt) {
      steps.push(dt);
      state.throttle = context.run.fuel > 0 ? context.input.gas : 0;
      state.time += dt;
      state.x += state.vx * dt;
      state.distance = state.x - 12;
      for (const wheel of state.wheels) { wheel.x += state.vx * dt; wheel.angle += dt * 10; }
    },
  };
  vm.createContext(context);
  vm.runInContext(['requestFrame', 'invalidateScene', 'resetVisualState', 'handleVisibilityChange', 'updateBackfire', 'frame'].map(mainFunction).join('\n'), context, { filename: 'main.js' });
  return {
    context, state, draws, steps, callbacks, cancelled, pops,
    tick(timestamp) {
      now = timestamp;
      const [id, callback] = callbacks.entries().next().value || [];
      assert.ok(callback, 'the loop must have requested a display callback');
      callbacks.delete(id);
      callback(timestamp);
    },
    runFrames(refresh, count, start = 1000) {
      context.requestFrame();
      for (let index = 1; index <= count; index++) this.tick(start + index * 1000 / refresh);
    },
  };
}

test('lifting off produces immediate, repeated moderate backfires at 30 and 60 FPS', () => {
  for (const quality of ['lite', 'high']) {
    const loop = loopHarness({ quality });
    loop.runFrames(60, 30);
    assert.equal(loop.pops.length, 0);
    loop.context.input.gas = 0;
    loop.runFrames(60, 120, 1500);
    const first = loop.draws.find(draw => !draw.gas);
    assert.equal(first.backfire.progress, 0);
    assert.ok(loop.pops.length >= 3 && loop.pops.length <= 5);
    assert.ok(loop.pops.every(pop => pop.strength >= .42 && pop.strength <= .56));
    const flashes = loop.draws.filter(draw => draw.backfire?.progress === 0);
    assert.deepEqual(loop.pops, flashes.map(draw => ({ timestamp: draw.timestamp, strength: draw.backfire.strength })));
    assert.ok(loop.draws.some(draw => draw.backfire?.progress > 0), 'the flame must last beyond its first frame');
    assert.ok(loop.pops.at(-1).timestamp > 3000, 'the crackle must continue beyond the initial lift and echo');
    for (let index = 1; index < loop.pops.length; index++) {
      const gap = loop.pops[index].timestamp - loop.pops[index - 1].timestamp;
      assert.ok(gap >= 400 && gap <= 525, 'slow coasting must leave a clear gap between pops');
    }
  }
});

test('faster road speeds make coasting crackle faster at 30, 60 and 144 Hz', () => {
  const cadenceByRefresh = [];
  for (const refresh of [30, 60, 144]) {
    const gaps = [];
    for (const speed of [5, 20, 60]) {
      const loop = loopHarness();
      Object.assign(loop.state, { vx: speed, speed, maxSpeed: 140, flatSpeed: 120 });
      loop.runFrames(refresh, refresh / 2);
      assert.equal(loop.pops.length, 0);
      loop.context.input.gas = 0;
      loop.runFrames(refresh, refresh * 4, 1500);
      assert.ok(loop.pops.length >= 5, `${refresh} Hz at ${speed} m/s must keep crackling`);
      const flashes = loop.draws.filter(draw => !draw.gas && draw.backfire?.progress === 0);
      assert.deepEqual(loop.pops, flashes.map(draw => ({ timestamp: draw.timestamp, strength: draw.backfire.strength })));
      const first = loop.pops[0].timestamp, last = loop.pops.at(-1).timestamp;
      gaps.push((last - first) / (loop.pops.length - 1));
      assert.ok(loop.draws.some(draw => !draw.gas && !draw.backfire), 'even fast crackle must leave separate flashes');
    }
    assert.ok(gaps[0] > gaps[1] + 25, `slow and medium road speeds must have different cadence at ${refresh} Hz`);
    assert.ok(gaps[1] > gaps[2] * 1.25, `high speed must crackle substantially faster at ${refresh} Hz`);
    cadenceByRefresh.push(gaps);
  }
  for (let index = 0; index < 3; index++) {
    const gaps = cadenceByRefresh.map(cadence => cadence[index]);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 50, 'display refresh must not determine the exhaust cadence');
  }
});

test('coasting cadence follows road speed independently of gearing, top speed and vertical motion', () => {
  const timestamps = [];
  for (const setup of [
    { vx: 20, speed: 20, maxSpeed: 26, flatSpeed: 21, gearCount: 0 },
    { vx: 20, speed: 20, maxSpeed: 140, flatSpeed: 120, gearCount: 0 },
    { vx: 20, speed: 20, maxSpeed: 111, flatSpeed: 111, gearCount: 8 },
    { vx: 20, speed: 80, vy: 77.5, onGround: false, maxSpeed: 111, flatSpeed: 111, gearCount: 8 },
  ]) {
    const loop = loopHarness();
    Object.assign(loop.state, setup);
    loop.runFrames(60, 30);
    loop.pops.length = 0;
    loop.context.input.gas = 0;
    loop.runFrames(60, 180, 1500);
    timestamps.push(loop.pops.map(pop => pop.timestamp));
  }
  assert.ok(timestamps[0].length >= 4);
  for (const actual of timestamps.slice(1)) assert.deepEqual(actual, timestamps[0]);
});

test('coasting cadence reacts to acceleration and slowing before the old interval expires', () => {
  for (const accelerating of [true, false]) {
    const loop = loopHarness();
    const speed = accelerating ? 5 : 60;
    Object.assign(loop.state, { vx: speed, speed, maxSpeed: 140, flatSpeed: 120 });
    loop.runFrames(60, 30);
    loop.context.input.gas = 0;
    const coastFrames = accelerating ? 18 : 2;
    loop.runFrames(60, coastFrames, 1500);
    assert.equal(loop.pops.length, 1);
    const changedAt = 1500 + coastFrames * 1000 / 60;
    Object.assign(loop.state, { vx: accelerating ? 60 : 5, speed: accelerating ? 60 : 5 });
    if (accelerating) {
      loop.runFrames(60, 6, changedAt);
      assert.equal(loop.pops.length, 2, 'accelerating must shorten the current wait for a pop');
      assert.ok(loop.pops[1].timestamp - changedAt < 50);
    } else {
      loop.runFrames(60, 24, changedAt);
      assert.equal(loop.pops.length, 1, 'slowing must extend the current wait for a pop');
      loop.runFrames(60, 24, changedAt + 400);
      assert.equal(loop.pops.length, 2);
      assert.ok(loop.pops[1].timestamp - loop.pops[0].timestamp >= 500);
    }
  }
});

test('holding or reapplying throttle below near-full output stays quiet without an upshift', () => {
  for (const setup of [
    { vx: 5, speed: 5 },
    { vx: 18, speed: 18 },
    { vx: 20, speed: 20, maxSpeed: 111, flatSpeed: 111, gearCount: 8 },
    { vx: 26, speed: 26, maxSpeed: 111, flatSpeed: 111, gearCount: 8 },
  ]) {
    const loop = loopHarness();
    Object.assign(loop.state, setup);
    loop.runFrames(60, 120);
    assert.equal(loop.pops.length, 0, 'steady driving below near-full output must stay quiet');
    loop.context.input.gas = 0;
    loop.runFrames(60, 120, 3000);
    const before = loop.pops.length;
    assert.ok(before >= 3);
    loop.context.input.gas = 1;
    loop.runFrames(60, 120, 5000);
    assert.equal(loop.pops.length, before, 'reapplying throttle in the same gear must stop coasting crackle');
    assert.ok(!loop.draws.at(-1).backfire);
  }
});

test('Formula Rossa at redline fires intermittent bursts with one sound per flash', () => {
  const loop = loopHarness();
  loop.context.run.vehicle = 'scuderia';
  Object.assign(loop.state, { vx: 111, speed: 111, maxSpeed: 111, flatSpeed: 111, gearCount: 8 });
  loop.runFrames(144, 576);
  const flashes = loop.draws.filter(draw => draw.backfire?.progress === 0);
  assert.ok(flashes.length >= 8 && flashes.length <= 13, 'sustained high RPM must keep producing distinct bangs');
  assert.ok(loop.pops.every(pop => pop.strength >= .96 && pop.strength <= 1));
  assert.deepEqual(loop.pops, flashes.map(draw => ({ timestamp: draw.timestamp, strength: draw.backfire.strength })));
  assert.ok(loop.draws.some(draw => !draw.backfire), 'high-load flames must remain separate bursts');
});

test('near full output fires large backfires before the car reaches top speed', () => {
  for (const track of [false, true]) {
    const loop = loopHarness();
    Object.assign(loop.state, track
      ? { vx: 23, speed: 23, maxSpeed: 111, flatSpeed: 111, gearCount: 8 }
      : { vx: 19.2, speed: 19.2 });
    loop.runFrames(60, 6);
    assert.equal(loop.pops.length, 1);
    assert.ok(loop.pops[0].strength >= .96);
    assert.equal(loop.draws.find(draw => draw.backfire).backfire.progress, 0);
  }
});

test('upshifts make one full backfire even after RPM drops, for every gearbox type', () => {
  for (const quality of ['lite', 'high']) {
    for (const gearbox of ['balanced', 'long', 'close', 'track']) {
      const loop = loopHarness({ quality });
      loop.context.run.parts.gearbox = gearbox;
      const track = gearbox === 'track';
      if (track) Object.assign(loop.state, { vx: 20, speed: 20, maxSpeed: 111, flatSpeed: 111, gearCount: 8 });
      loop.runFrames(60, 30);
      assert.equal(loop.pops.length, 0, 'starting in a gear must not fabricate a shift');
      Object.assign(loop.state, { vx: track ? 26 : 14, speed: track ? 26 : 14 });
      const before = loop.draws.length;
      loop.runFrames(60, 2, 1500);
      assert.equal(loop.pops.length, 1, `${quality}/${gearbox}`);
      assert.equal(loop.pops[0].strength, 1);
      const first = loop.draws[before];
      assert.equal(first.backfire.progress, 0);
      assert.equal(first.timestamp, loop.pops[0].timestamp);
      loop.runFrames(60, 6, 1500 + 2000 / 60);
      assert.equal(loop.pops.length, 1, 'holding a gear must not repeat the shift burst');
      Object.assign(loop.state, { vx: track ? 20 : 12, speed: track ? 20 : 12 });
      loop.runFrames(60, 6, 1500 + 8000 / 60);
      assert.equal(loop.pops.length, 1, 'downshifting must not trigger an upshift bang');
    }
  }
});

test('an upshift bypasses the cooldown from a preceding high-RPM burst', () => {
  const loop = loopHarness();
  Object.assign(loop.state, { vx: 24, speed: 24, maxSpeed: 111, flatSpeed: 111, gearCount: 8 });
  loop.runFrames(60, 2);
  assert.equal(loop.pops.length, 1);
  Object.assign(loop.state, { vx: 26, speed: 26 });
  loop.runFrames(60, 2, 1000 + 2000 / 60);
  assert.equal(loop.pops.length, 2);
  assert.equal(loop.pops[1].strength, 1);
  assert.ok(loop.pops[1].timestamp - loop.pops[0].timestamp < 100);
});

test('lifting off after a full-load bang starts moderate crackle immediately', () => {
  for (const quality of ['lite', 'high']) {
    const loop = loopHarness({ quality });
    Object.assign(loop.state, { vx: 111, speed: 111, maxSpeed: 111, flatSpeed: 111, gearCount: 8 });
    loop.runFrames(60, 30);
    const previous = loop.pops.at(-1), count = loop.pops.length;
    assert.ok(previous.strength >= .96);
    loop.context.input.gas = 0;
    loop.runFrames(60, 2, 1500);
    assert.equal(loop.pops.length, count + 1);
    const pop = loop.pops.at(-1), flash = loop.draws.find(draw => !draw.gas);
    assert.ok(pop.timestamp - previous.timestamp < 200, 'lift-off must bypass the preceding full-load cooldown');
    assert.ok(pop.strength >= .42 && pop.strength <= .56);
    assert.equal(flash.backfire.progress, 0);
    assert.equal(flash.timestamp, pop.timestamp);
  }
});

test('overrun crackle stops on throttle, near standstill, crash, empty fuel or an electric swap', () => {
  for (const stop of ['throttle', 'standstill', 'crash', 'fuel', 'electric']) {
    const loop = loopHarness();
    loop.runFrames(60, 30);
    loop.context.input.gas = 0;
    loop.runFrames(60, 60, 1500);
    const before = loop.pops.length;
    assert.ok(before >= 2);
    if (stop === 'throttle') loop.context.input.gas = 1;
    if (stop === 'standstill') Object.assign(loop.state, { vx: .5, speed: .5 });
    if (stop === 'crash') loop.state.crashed = true;
    if (stop === 'fuel') loop.context.run.fuel = 0;
    if (stop === 'electric') loop.context.run.parts.engine = 'electric';
    loop.runFrames(60, 60, 2500);
    assert.equal(loop.pops.length, before, stop);
    assert.ok(!loop.draws.at(-1).backfire, stop);
  }
});

test('coasting without an earlier throttle pull, or after a very brief tap, stays quiet', () => {
  for (const tap of [false, true]) {
    const loop = loopHarness();
    if (tap) loop.runFrames(60, 2);
    loop.context.input.gas = 0;
    loop.runFrames(60, 60, tap ? 1000 + 2000 / 60 : 1000);
    assert.equal(loop.pops.length, 0);
    assert.ok(loop.draws.every(draw => !draw.backfire));
  }
});

test('electric propulsion and fuel exhaustion cannot trigger exhaust flames or sound', () => {
  for (const setup of [{ vehicle: 'ev', parts: { engine: 'stock' } }, { parts: { engine: 'electric' } }, { fuel: 0 }]) {
    const loop = loopHarness();
    Object.assign(loop.context.run, setup);
    loop.runFrames(60, 30);
    Object.assign(loop.state, { vx: 21, speed: 21 });
    loop.runFrames(60, 30, 1500);
    loop.context.input.gas = 0;
    loop.runFrames(60, 30, 2000);
    assert.equal(loop.pops.length, 0);
    assert.ok(loop.draws.every(draw => !draw.backfire));
  }
});

test('low and balanced graphics present evenly spaced 30 FPS frames on a 60 Hz display', () => {
  for (const quality of ['lite', 'low', 'medium']) {
    const loop = loopHarness({ quality });
    loop.runFrames(60, 120);
    const frames = loop.draws.filter(draw => draw.timestamp > 2000);
    assert.equal(frames.length, 30);
    for (let index = 1; index < frames.length; index++) {
      assert.ok(Math.abs(frames[index].timestamp - frames[index - 1].timestamp - 1000 / 30) < 1e-7,
        'a 60 Hz screen should not alternate short and long frame intervals');
    }
  }
});

test('rounded display timestamps do not produce dropped or back-to-back frames', () => {
  for (const quality of ['lite', 'low', 'medium', 'high']) {
    const loop = loopHarness({ quality });
    loop.context.requestFrame();
    for (let n = 1; n <= 600; n++) loop.tick(1000 + Math.round(n * 10000 / 60) / 10);
    const expected = quality === 'high' ? 60 : 30;
    assert.equal(loop.draws.length, expected * 10, quality);
    for (let n = 1; n < loop.draws.length; n++) {
      assert.ok(Math.abs(loop.draws[n].timestamp - loop.draws[n - 1].timestamp - 1000 / expected) <= .101);
    }
    assert.equal(loop.steps.length, 1200);
  }
});

test('a fast display keeps physics fixed and gives rendering separate motion and display times', () => {
  const loop = loopHarness();
  loop.runFrames(144, 288);
  assert.ok(loop.steps.length >= 239 && loop.steps.length <= 240);
  assert.ok(loop.steps.every(dt => dt === 1 / 120), 'drawing frequency cannot change the simulation step');
  const frames = loop.draws.filter(draw => draw.timestamp > 2000);
  assert.equal(frames.length, 60);
  for (let index = 1; index < frames.length; index++) {
    const draw = frames[index];
    assert.ok(Math.abs(draw.displayDt - 1 / 144) < 1e-10,
      'adaptive quality must observe display callbacks instead of the chosen render cap');
    assert.ok(Math.abs(draw.dt - (draw.timestamp - frames[index - 1].timestamp) / 1000) < 1e-10,
      'camera and effects must advance by the actual time between rendered frames');
  }
  assert.ok(frames.some(draw => draw.state.x < draw.simulationX - 1e-4),
    'visual interpolation must run between physics snapshots');
  assert.ok(frames.every(draw => draw.state.x <= draw.simulationX && draw.simulationX - draw.state.x <= 0.10000001),
    'interpolation must stay within the previous physics step and must not predict collisions');
});

test('idle scenes stop requesting callbacks and redraw once after invalidation', () => {
  const loop = loopHarness({ mode: 'home' });
  loop.context.invalidateScene();
  loop.tick(1000 + 1000 / 60);
  assert.equal(loop.draws.length, 1);
  assert.equal(loop.callbacks.size, 0, 'a static menu cannot keep waking the game loop');
  assert.equal(loop.steps.length, 0);
  loop.context.invalidateScene();
  loop.context.invalidateScene();
  assert.equal(loop.callbacks.size, 1, 'several changes should share one redraw');
  loop.tick(2000);
  assert.equal(loop.draws.length, 2);
  assert.equal(loop.callbacks.size, 0);
});

test('hidden pages cannot schedule animation work', () => {
  const loop = loopHarness();
  loop.context.document.hidden = true;
  loop.context.requestFrame();
  loop.context.invalidateScene();
  assert.equal(loop.callbacks.size, 0);
  assert.equal(loop.steps.length, 0);
});

test('hiding an active race cancels its callback and returning shows a paused scene without catching up', () => {
  const loop = loopHarness();
  loop.context.requestFrame();
  assert.equal(loop.callbacks.size, 1);
  loop.context.document.hidden = true;
  loop.context.handleVisibilityChange();
  assert.equal(loop.context.mode, 'paused', 'an offline race must pause while the page is hidden');
  assert.equal(loop.callbacks.size, 0);
  assert.equal(loop.cancelled.length, 1);
  loop.context.accumulator = 0.004;
  loop.context.previousState.x = -100;
  loop.context.document.hidden = false;
  loop.context.handleVisibilityChange();
  assert.equal(loop.context.accumulator, 0);
  assert.equal(loop.context.previousState.x, loop.state.x, 'an old visual snapshot cannot survive returning to the page');
  assert.equal(loop.callbacks.size, 1);
  loop.tick(301000);
  assert.equal(loop.steps.length, 0, 'several hidden minutes cannot advance the paused race');
  assert.equal(loop.draws.length, 1);
  assert.equal(loop.draws[0].state.x, loop.state.x);
  assert.equal(loop.callbacks.size, 0);

  loop.context.mode = 'playing';
  loop.context.resetVisualState();
  loop.context.invalidateScene();
  loop.tick(302000);
  assert.equal(loop.steps.length, 2, 'resuming starts with a fresh frame instead of the time spent paused');
  assert.equal(loop.callbacks.size, 1);
});

test('an invalidation during drawing is retained for the next idle redraw', () => {
  const loop = loopHarness({ mode: 'home' });
  const render = loop.context.renderer.render;
  let resized = false;
  loop.context.renderer.render = options => {
    render(options);
    if (!resized) {
      resized = true;
      loop.context.renderer.width = 1024;
      loop.context.invalidateScene();
    }
  };
  loop.context.invalidateScene();
  loop.tick(1016);
  assert.equal(loop.callbacks.size, 1, 'a drawing-time resize must not be lost when the current frame finishes');
  loop.tick(1032);
  assert.equal(loop.draws.length, 2);
  assert.equal(loop.callbacks.size, 0);
});

test('the arena dashboard follows the visible car, including its gearbox, throttle and Nitro', () => {
  const elements = {};
  const $ = id => elements[id] ??= {
    getAttribute(key) { return this[key]; },
    setAttribute(key, value) { this[key] = value; },
    parentElement: { classList: { toggle(key, active) { this[key] = active; } } },
  };
  const c = vm.createContext({
    $, nitroKit, engineFrequency, trackGear, isArena: () => true, arenaSpectatingId: null, arenaViewPlayer: null,
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    physics: { maxSpeed: 20 }, run: { parts: { boost: 'none' }, nitro: 0 },
    arena: { room: { loadouts: { fast: { parts: { boost: 'pulse', gearbox: 'long' } }, stock: { parts: { boost: 'none' } } } } },
  });
  vm.runInContext(['setHUDText', 'setGauge', 'updateSpeedometer'].map(mainFunction).join('\n'), c);
  const draw = (vx, throttle = 0) => c.updateSpeedometer({ vx, speed: Math.abs(vx), throttle, onGround: true, maxSpeed: 50 });
  draw(0);
  assert.equal($('gearValue').textContent, 'N');
  assert.equal($('speedValue').textContent, '0');
  draw(-5);
  assert.equal($('gearValue').textContent, 'R');
  assert.equal($('speedValue').textContent, '18');
  draw(40, 1);
  assert.equal($('gearValue').textContent, '5');
  assert.equal($('dialLabel').textContent, 'KM/H');
  const revs = $('rpmNeedle').transform;
  c.arenaSpectatingId = 'fast'; c.arenaViewPlayer = { id: 'fast', nitro: 10 };
  draw(40);
  assert.equal($('gearValue').textContent, '6');
  assert.equal($('dialLabel').textContent, 'NITRO');
  assert.equal($('speedNeedle').transform, 'rotate(-96 64 64)');
  assert.equal($('speedNeedle').parentElement.classList.depleted, true);
  assert.notEqual($('rpmNeedle').transform, revs);
  assert.equal($('speedometer')['aria-label'], '144 km/h · 3150 vòng/phút · Nitro 10%');
  c.arenaSpectatingId = 'stock'; c.arenaViewPlayer = { id: 'stock', nitro: 0 };
  draw(25);
  assert.equal($('speedNeedle').transform, 'rotate(-12 64 64)', 'use the watched car’s 200 km/h scale');
  assert.equal($('speedNeedle').parentElement.classList.depleted, false);
  assert.equal($('dialLabel').textContent, 'KM/H');
  assert.equal($('speedometer')['aria-label'], '90 km/h · 2550 vòng/phút');
  for (const [gearCount, kmh] of [[7, 355], [8, 350], [8, 1000], [8, 1200]]) {
    const speed = kmh / 3.6;
    c.updateSpeedometer({ vx: speed, speed, throttle: 1, onGround: true, maxSpeed: speed, gearCount });
    assert.equal($('gearValue').textContent, String(gearCount));
    assert.equal($('speedValue').textContent, String(kmh));
    assert.equal($('rpmNeedle').transform, 'rotate(108 64 64)');
    assert.equal($('speedometer')['aria-label'], kmh + ' km/h · 8550 vòng/phút');
  }
});

test('preparing an arena race uses the local selected maxed car without altering solo progress', () => {
  for (const vehicle of arenaVehicles) {
    const save = normalizeSave({ coins: 4200, vehicle: 'truck', unlocked: ['truck'],
      upgrades: { truck: { engine: 3 } }, parts: { truck: { tires: 'mud' } }, ownedParts: { truck: ['tires:mud'] } });
    const before = structuredClone(save);
    const physics = new GamePhysics({ vehicle: save.vehicle, upgrades: save.upgrades.truck, parts: save.parts.truck });
    const stage = { dataset: {}, classList: { toggle() {} } };
    const context = {
      arenaLoadout, physics, save, arena: { id: 'self' }, arenaColors: ['#ec7249', '#65b9d2'],
      arenaState: null, arenaPlayers: [], arenaSpectatingId: 'old', arenaViewPlayer: {},
      run: null, mode: 'home', accumulator: 1, arenaInputTimer: 1, arenaUiTimer: 1,
      recordBest() {}, persist() {}, clearInput() {}, updateMode() {}, updateHUD() {},
      renderer: { reset() {} }, arenaUI: { close() {} }, audio: { setEnabled() {}, unlock() {} },
      $: () => stage,
    };
    vm.createContext(context);
    vm.runInContext(mainFunction('prepareArena'), context);
    context.prepareArena({ map: 'desert', difficulty: 'extreme',
      players: [{ id: 'rival', vehicle: 'jeep' }, { id: 'self', vehicle: vehicle.id }] });

    const expected = arenaLoadout(vehicle.id);
    assert.equal(physics.config.vehicle, vehicle.id);
    assert.equal(physics.config.map, 'desert');
    assert.equal(physics.config.difficulty, 'extreme');
    assert.deepEqual(physics.config.upgrades, expected.upgrades);
    assert.deepEqual(physics.config.parts, expected.parts);
    assert.equal(context.run.vehicle, vehicle.id);
    assert.deepEqual(context.run.upgrades, expected.upgrades);
    assert.equal(context.run.style.paint, '#65b9d2');
    assert.equal(context.mode, 'arena');
    assert.equal(context.arenaSpectatingId, null);
    assert.equal(context.arenaViewPlayer, null);
    assert.deepEqual(save, before, `${vehicle.name} must be usable without changing solo ownership or upgrades`);
  }
});

test('garage racing and spectating keep each player’s tuning and appearance even on the same model', () => {
  const loop = loopHarness({ mode: 'arena' });
  const c = loop.context;
  const save = normalizeSave({ vehicle: 'jeep', unlocked: ['truck'], upgrades: { truck: { engine: 4 } },
    ownedParts: { truck: ['tires:road'] }, parts: { truck: { tires: 'road' } } });
  const before = structuredClone(save);
  const self = garageLoadout(save, 'truck');
  const rival = garageLoadout(normalizeSave({ vehicle: 'truck', unlocked: ['truck'],
    ownedParts: { truck: ['tires:mud', 'boost:pulse'] }, parts: { truck: { tires: 'mud', boost: 'pulse' } },
    ownedStyles: { truck: ['paint:yellow'] }, styles: { truck: { paint: '#e4b33b' } },
    unlockedCharacters: ['dj'], character: 'dj' }));
  const room = { map: 'street', difficulty: 'hard', status: 'racing', distance: 500,
    vehicleMode: 'garage', loadouts: { self, rival }, players: [
      { id: 'self', vehicle: 'truck', status: 'racing' }, { id: 'rival', vehicle: 'truck', status: 'racing' },
    ] };
  const snapshot = room.players.map(player => ({ ...player, state: { ...loop.state }, fuel: 100, nitro: 0, distance: 0 }));
  Object.assign(c, { save, arenaLoadout, garageAppearance, selectArenaSpectator, physics: new GamePhysics(),
    arena: { id: 'self', room, sample: () => snapshot, send() {} }, arenaViewPlayer: null,
    isArena: () => true, canDriveArena: () => false, recordBest() {}, persist() {}, updateMode() {},
    raceState: () => c.arenaViewPlayer?.state || c.arenaState, $: () => ({ dataset: {}, classList: { toggle() {} } }),
  });
  c.renderer.reset = c.arenaUI.close = c.audio.setEnabled = c.audio.unlock = () => {};
  vm.runInContext(['prepareArena', 'updateArenaView'].map(mainFunction).join('\n'), c);
  c.prepareArena(room);
  assert.equal(c.physics.config.vehicle, 'truck');
  assert.equal(c.physics.config.upgrades.engine, 4);
  assert.equal(c.run.nitro, 0);
  loop.runFrames(60, 1);
  const driving = loop.draws.at(-1);
  assert.equal(driving.finishDistance, 500);
  assert.equal(driving.parts.tires, 'road');
  assert.equal(driving.opponents[0].parts.tires, 'mud');
  assert.equal(driving.opponents[0].style.paint, '#e4b33b');
  room.players[0].status = 'finished';
  loop.tick(1000 + 2000 / 60);
  const watching = loop.draws.at(-1);
  assert.equal(watching.cameraTargetId, 'rival');
  assert.equal(watching.style.driver.id, 'dj');
  assert.equal(watching.parts.boost, 'pulse');
  assert.equal(watching.parts.tires, 'mud');
  assert.equal(watching.opponents[0].style.paint, self.style.paint);
  assert.equal(watching.opponents[0].parts.tires, 'road');
  assert.deepEqual(save, before);
});

test('arena frames render selected models for the driver, spectators and visible opponents', () => {
  const loop = loopHarness({ mode: 'arena' });
  const context = loop.context;
  const snapshot = [
    { id: 'self', vehicle: 'jeep', state: { ...loop.state }, fuel: 100, nitro: 100, distance: 0 },
    { id: 'fast', vehicle: 'jeep', state: { ...loop.state, x: 60 }, fuel: 100, nitro: 80, distance: 48 },
    { id: 'next', vehicle: 'jeep', state: { ...loop.state, x: 40 }, fuel: 100, nitro: 90, distance: 28 },
  ];
  context.isArena = () => true;
  context.run = { ...context.run, ...arenaLoadout('buggy'), arena: true };
  context.arenaViewPlayer = null;
  context.arenaColors = ['#ec7249', '#65b9d2', '#b6d65c'];
  context.arena = { id: 'self', connected: true, sample: () => snapshot, send() {}, room: { status: 'racing', distance: 300, players: [
    { id: 'self', name: 'Bạn', vehicle: 'buggy', status: 'racing' },
    { id: 'fast', name: 'Dẫn đầu', vehicle: 'hotrod', status: 'racing' },
    { id: 'next', name: 'Tiếp theo', vehicle: 'rally', status: 'racing' },
  ] } };
  context.selectArenaSpectator = selectArenaSpectator;
  context.canDriveArena = () => false;
  context.raceState = () => context.arenaViewPlayer?.state || context.arenaState || loop.state;
  vm.runInContext(mainFunction('updateArenaView'), context);
  const before = structuredClone(context.save);
  context.requestFrame();
  loop.tick(1000 + 1000 / 60);
  assert.equal(loop.draws.at(-1).vehicle, 'buggy');
  assert.equal(loop.draws.at(-1).cameraTargetId, 'self');
  assert.deepEqual(loop.draws.at(-1).opponents.map(player => player.vehicle), ['hotrod', 'rally']);

  context.arena.room.players[0].status = 'crashed';
  loop.tick(1000 + 2000 / 60);
  const watching = loop.draws.at(-1);
  assert.equal(watching.vehicle, 'hotrod', 'camera must use the watched car body rather than the local car body');
  assert.equal(watching.cameraTargetId, 'fast');
  assert.equal(watching.state.x, 60);
  assert.equal(watching.playerIsSelf, false);
  assert.deepEqual(watching.opponents.map(player => [player.vehicle, player.self]), [['buggy', true], ['rally', false]]);

  snapshot[1].state.throttle = 1;
  loop.runFrames(60, 30, 1000 + 2000 / 60);
  context.updateArenaView(1);
  loop.tick(1550);
  assert.equal(loop.pops.length, 0, 'switching from an accelerating car to a coasting car is not a pedal release');
  assert.ok(!loop.draws.at(-1).backfire);
  assert.equal(loop.draws.at(-1).vehicle, 'rally', 'manual spectator switching must retain the next selected model');
  assert.equal(loop.draws.at(-1).cameraTargetId, 'next');
  assert.deepEqual(context.save, before);
  assert.equal(loop.steps.length, 0, 'arena snapshots must not advance the local solo simulation');
});
