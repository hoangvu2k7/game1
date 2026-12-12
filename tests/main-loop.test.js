import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { interpolateState } from '../arena-client.js';

// Run the actual loop against a deterministic display clock. The page setup
// stays in main.js; these tests need no browser, timers or graphics driver.
const mainSource = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
function mainFunction(name) {
  const source = mainSource.match(new RegExp(`^function ${name}\\([^]*?^}`, 'm'))?.[0];
  assert.ok(source, `main.js must define ${name}`);
  return source;
}

function loopHarness({ quality = 'high', mode = 'playing' } = {}) {
  const callbacks = new Map(), draws = [], steps = [], cancelled = [];
  let nextId = 0, now = 1000;
  const state = {
    x: 12, y: 2, vx: 12, vy: 0, angle: 0, speed: 12, time: 0,
    distance: 0, airHeight: 0, onGround: true,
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
    audio: { update() {}, stop() {} },
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    interpolateState,
    isArena: () => false,
    vehicleStyle: () => ({}),
    raceState: () => state,
    updateHUD() {}, updateArenaView() {}, updateArenaRaceUI() {}, clearInput() {},
    requestAnimationFrame(callback) { const id = ++nextId; callbacks.set(id, callback); return id; },
    cancelAnimationFrame(id) { cancelled.push(id); callbacks.delete(id); },
    pause() { context.mode = 'paused'; },
    step(dt) {
      steps.push(dt);
      state.time += dt;
      state.x += state.vx * dt;
      state.distance = state.x - 12;
      for (const wheel of state.wheels) { wheel.x += state.vx * dt; wheel.angle += dt * 10; }
    },
  };
  vm.createContext(context);
  vm.runInContext(['requestFrame', 'invalidateScene', 'resetVisualState', 'handleVisibilityChange', 'frame'].map(mainFunction).join('\n'), context, { filename: 'main.js' });
  return {
    context, state, draws, steps, callbacks, cancelled,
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

test('low and balanced graphics present evenly spaced 30 FPS frames on a 60 Hz display', () => {
  for (const quality of ['low', 'medium']) {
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
