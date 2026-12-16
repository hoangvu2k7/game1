import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { gameModes } from '../catalog.js';
import { GamePhysics, STREET_STRAIGHT, isPavedTrack } from '../physics.js';
import { loadoutEffects, advanceNitro, challengeProgress, recoverRollover, populatePickups, nextFuelDistance } from '../gameplay.js';

// Exercise the actual transaction and driving functions without page startup.
const mainSource = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
function mainFunction(name) {
  const source = mainSource.match(new RegExp(`^function ${name}\\([^]*?^}`, 'm'))?.[0];
  assert.ok(source, `main.js must define ${name}`);
  return source;
}

function raceHarness({ gameMode = 'endless', parts = {}, upgrades = {} } = {}) {
  const events = [];
  const state = { x: 6, y: 1.5, angle: 0, speed: 0, vx: 0, time: 0, distance: 0,
    airtime: 0, onGround: true, crashed: false, landingId: 0, landingImpact: 0,
    landingAirTime: 0, landingAngle: 0, landingQuality: 'soft' };
  const context = {
    mode: 'playing', toastTimeout: 0,
    run: { gameMode, map: 'meadow', difficulty: 'hard', parts, upgrades,
      effects: loadoutEffects(parts, upgrades), recoveries: loadoutEffects(parts, upgrades).recoveries,
      fuel: 100, nitro: 100, coins: 0, gems: 0, peakSpeed: 0, coinsPicked: 0, gifts: 0, pickups: [], pickupCursor: 0, controls: {}, milestone: 0,
      airborne: false, takeoffAngle: 0, lastFlip: 0, airBonus: 0, pendingStunt: 0,
      stuntScore: 0, lastLandingId: 0, emptyTime: 0, saveTimer: 0, challengeReward: 0 },
    input: { gas: 0, brake: 0, boost: 0 }, save: { coins: 200, events: { gems: 0 } },
    physics: { state, update(dt) { state.time += dt; return state; } },
    gameModes, advanceNitro, challengeProgress, recoverRollover, STREET_STRAIGHT, isPavedTrack,
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    clearTimeout() {}, $: () => ({}), show() {}, clearInput() {}, recordBest() {},
    persist() {}, updateProfile() {}, updateMode() {}, updateWallet() {}, updateHUD() { events.push(['hud']); },
    resetVisualState() {}, spawnPickups() {}, toast(message) { events.push(['toast', message]); },
    audio: Object.fromEntries(['coin', 'fuel', 'jump', 'crash', 'stop', 'land'].map(name => [name, (...args) => events.push([name, ...args])])),
    renderer: { shake: 0, burst() {}, floating(...args) { events.push(['floating', ...args]); } },
  };
  vm.createContext(context);
  vm.runInContext(['earn', 'endRun', 'step'].map(mainFunction).join('\n'), context, { filename: 'main.js' });
  return { context, state, run: context.run, events, step: dt => context.step(dt) };
}

function expeditionRace({ map = 'straight', ...options } = {}) {
  const race = raceHarness(options);
  const physics = new GamePhysics({ vehicle: 'expedition', map, parts: options.parts, upgrades: options.upgrades });
  race.context.physics = physics;
  race.run.map = map;
  return { ...race, physics, state: physics.state };
}

test('endurance equipment extends a real fuel budget and engine choice keeps its tradeoffs', () => {
  const stock = raceHarness(), endurance = raceHarness({ parts: { tank: 'endurance' } });
  const economy = raceHarness({ parts: { tank: 'economy' } });
  const hybrid = raceHarness({ parts: { engine: 'hybrid', tank: 'endurance' }, upgrades: { fuel: 4 } });
  const racing = raceHarness({ parts: { engine: 'racing' } });
  const electric = raceHarness({ parts: { engine: 'electric' } });
  for (const race of [stock, endurance, economy, hybrid, racing, electric]) {
    race.context.input.gas = 1; race.state.speed = 12; race.state.vx = 12;
    for (let frame = 0; frame < 120; frame++) race.step(1 / 120);
  }
  const used = race => 100 - race.run.fuel;
  assert.ok(Math.abs(used(endurance) / used(stock) - 0.7) < 1e-10, 'the advertised 30% saving must reach the race');
  assert.ok(Math.abs(used(economy) / used(stock) - 0.82) < 1e-10);
  assert.ok(used(hybrid) < used(endurance) * 0.6, 'fuel upgrades and efficient motors should stack with the tank');
  assert.ok(used(racing) > used(stock));
  assert.ok(used(electric) < used(stock));
  assert.equal(loadoutEffects({ tank: 'unknown', engine: 'unknown' }).fuelDrain, loadoutEffects().fuelDrain);
});

test('cooling gives a longer usable nitro burst and faster refill while respecting the tank limits', () => {
  const basic = raceHarness({ parts: { boost: 'nitro' } });
  const cooled = raceHarness({ parts: { boost: 'nitro' }, upgrades: { cooling: 8 } });
  for (const race of [basic, cooled]) {
    Object.assign(race.context.input, { gas: 1, boost: 1 });
    for (let frame = 0; frame < 120; frame++) race.step(1 / 120);
  }
  assert.ok(cooled.run.nitro > basic.run.nitro + 8, 'cooling must change actual nitro consumption');
  for (const race of [basic, cooled]) { race.run.nitro = 0; race.context.input.boost = 0; race.step(1); }
  assert.ok(cooled.run.nitro > basic.run.nitro * 1.5);
  cooled.run.nitro = 99.9; cooled.step(1);
  assert.equal(cooled.run.nitro, 100, 'refilling must not overfill nitro');
  cooled.run.nitro = 0.001; cooled.context.input.boost = 1; cooled.step(1);
  assert.equal(cooled.run.nitro, 0, 'a last short boost must not make nitro negative');
  assert.deepEqual(loadoutEffects({}, { cooling: 800 }), loadoutEffects({}, { cooling: 8 }));
  assert.deepEqual(loadoutEffects({}, { cooling: -3, fuel: -2 }), loadoutEffects());
});

test('the three Nitro kits expose distinct boost profiles and cooling scales each one', () => {
  const nitro = loadoutEffects({ boost: 'nitro' });
  const burst = loadoutEffects({ boost: 'burst' });
  const pulse = loadoutEffects({ boost: 'pulse' }, { cooling: 4 });
  assert.equal(nitro.hasNitro, true);
  assert.equal(burst.hasNitro, true);
  assert.equal(nitro.nitroDrain, 26);
  assert.equal(burst.nitroDrain, 40);
  assert.ok(pulse.nitroDrain < 17 && pulse.nitroDrain > 0);
  assert.ok(burst.nitroDrain > nitro.nitroDrain);
  assert.equal(loadoutEffects({ boost: 'none' }).hasNitro, false);
});

test('magnet reaches distant coins and collector pays its advertised 50% bonus exactly once', () => {
  const stock = raceHarness(), magnet = raceHarness({ parts: { utility: 'magnet' } });
  for (const race of [stock, magnet]) {
    race.run.pickups = [{ type: 'coin', x: 10, y: 1.72, value: 10, collected: false }];
    race.step(1 / 120);
  }
  assert.equal(stock.run.coins, 0, 'stock pickup range must not reach four metres');
  assert.equal(magnet.run.coins, 10, 'the equipped magnet must reach the same coin');
  magnet.step(1 / 120);
  assert.equal(magnet.run.coins, 10, 'a collected coin cannot pay again');

  const collector = raceHarness({ parts: { utility: 'collector' } });
  collector.run.pickups = [{ type: 'coin', x: 6, y: 1.72, value: 10, collected: false }];
  collector.step(1 / 120); collector.step(1 / 120);
  assert.equal(collector.run.coins, 15);
  assert.equal(collector.context.save.coins, 215, 'the wallet and run total must receive the same reward');
  assert.equal(loadoutEffects({ utility: 'collector' }).coinMultiplier, 1.5);
});

test('coin magnets do not collect distant fuel and nearby fuel resets depletion', () => {
  const race = raceHarness({ parts: { utility: 'magnet' } });
  race.run.fuel = 40; race.run.emptyTime = 0.5;
  const fuel = { type: 'fuel', x: 10, y: 1.72, collected: false };
  race.run.pickups = [fuel]; race.step(1 / 120);
  assert.equal(fuel.collected, false);
  assert.ok(race.run.fuel < 40);
  fuel.x = 6; race.step(1 / 120);
  assert.equal(fuel.collected, true);
  assert.equal(race.run.fuel, 100);
  assert.equal(race.run.emptyTime, 0);
});

test('reserve fuel restores one empty tank and radar reaches gems without changing coin rules', () => {
  const reserve = raceHarness({ parts: { tank: 'reserve' } });
  reserve.run.reserveFuel = reserve.run.effects.reserveFuel;
  reserve.run.fuel = 0;
  reserve.step(1 / 120);
  assert.equal(reserve.run.fuel, 35);
  assert.equal(reserve.run.reserveFuel, 0);

  const stock = raceHarness();
  const radar = raceHarness({ parts: { utility: 'radar' } });
  for (const race of [stock, radar]) {
    race.run.pickups = [{ type: 'gem', x: 10, y: 1.72, collected: false }];
    race.step(1 / 120);
  }
  assert.equal(stock.run.gems, 0);
  assert.equal(radar.run.gems, 1);
  assert.equal(radar.run.coins, 0);
});

test('pickup and siphon upgrades extend the corresponding collection radii only', () => {
  const base = loadoutEffects();
  const tuned = loadoutEffects({}, { pickup: 8, siphon: 8 });
  assert.equal(tuned.coinRadius, base.coinRadius + 1.6);
  assert.equal(tuned.fuelRadius, base.fuelRadius + 2);
  assert.equal(tuned.gemRadius, base.gemRadius);
  assert.ok(loadoutEffects({ utility: 'magnet' }).coinRadius > tuned.coinRadius);
});

test('the gyro protection module gently aligns an airborne chassis when controls are released', () => {
  const free = new GamePhysics({ parts: { protection: 'none' } });
  const gyro = new GamePhysics({ parts: { protection: 'gyro' } });
  Object.assign(free.state, { y: 5, angle: 1.2, angularVelocity: 0 });
  Object.assign(gyro.state, { y: 5, angle: 1.2, angularVelocity: 0 });
  for (let frame = 0; frame < 120; frame++) {
    free.update(1 / 120);
    gyro.update(1 / 120);
  }
  assert.ok(Math.abs(gyro.state.angle) < 0.5, 'gyro should reduce a large airborne pitch error');
  assert.ok(Math.abs(free.state.angle) > 0.8, 'without gyro the same released chassis keeps its pitch longer');
});

test('endless driving has no deadline and challenge success respects the exact deadline', () => {
  const endless = challengeProgress({ gameMode: 'endless' }, { time: 100000, distance: 10000 });
  assert.equal(endless.remaining, null);
  assert.equal(endless.complete, false);
  assert.equal(endless.expired, false);
  for (const mode of gameModes.filter(mode => mode.timeLimit > 0)) {
    const run = { gameMode: mode.id, stuntScore: mode.target };
    const state = { time: mode.timeLimit, distance: mode.target };
    assert.equal(challengeProgress(run, state).complete, true, 'an on-time finish must count');
    assert.equal(challengeProgress(run, { ...state, time: mode.timeLimit + 0.01 }).complete, false, 'late progress must not win');
    assert.equal(challengeProgress(run, { ...state, time: mode.timeLimit + 0.01 }).expired, true);
    assert.equal(challengeProgress(run, { ...state, crashed: true }).complete, false, 'a crashed car must not win');
    const incomplete = challengeProgress({ ...run, stuntScore: 0 }, { ...state, distance: 0 });
    assert.equal(incomplete.complete, false); assert.equal(incomplete.expired, true);
    assert.equal(incomplete.remaining, 0);
  }
  const before = challengeProgress({ gameMode: 'sprint' }, { time: 89, distance: 499 });
  assert.equal(before.expired, false); assert.equal(before.complete, false);
  assert.ok(before.fraction < 1 && before.fraction > 0);
});

test('roll cage rescues one actual chassis without resetting race progress or replaying a landing', () => {
  const physics = new GamePhysics({ map: 'canyon', vehicle: 'pickup', upgrades: { engine: 3 } });
  physics.reset({ x: 180 });
  Object.assign(physics.state, { crashed: true, crashReason: 'rollover', angle: Math.PI, time: 72,
    startX: 6, distance: 174, totalAirtime: 12, landingId: 4, vx: 0, vy: 0 });
  const run = { recoveries: loadoutEffects({ protection: 'rollcage' }).recoveries, airborne: true, lastLandingId: 3 };
  assert.equal(recoverRollover(physics, run), true);
  assert.equal(physics.state.crashed, false);
  assert.equal(physics.state.x, 180); assert.equal(physics.state.time, 72);
  assert.equal(physics.state.startX, 6); assert.equal(physics.state.distance, 174);
  assert.equal(physics.state.totalAirtime, 12); assert.equal(physics.state.landingId, 4);
  assert.equal(run.lastLandingId, 4, 'the old landing must not score again');
  assert.equal(run.airborne, false); assert.equal(run.recoveries, 0);
  assert.ok(Math.abs(physics.state.angle - Math.atan(physics.slope(180))) < 1e-10);
  assert.equal(physics.config.vehicle, 'pickup');
  physics.update(1 / 120, { gas: 1 });
  assert.ok(physics.state.time > 72 && physics.state.distance > 173.9, 'the next physics tick must continue the rescued run');
  Object.assign(physics.state, { crashed: true, crashReason: 'rollover' });
  assert.equal(recoverRollover(physics, run), false, 'the second rollover must end the run');
});

test('roll cage cannot rescue a fall or consume its charge before a crash', () => {
  const physics = new GamePhysics();
  const run = { recoveries: 1 };
  assert.equal(recoverRollover(physics, run), false);
  Object.assign(physics.state, { crashed: true, crashReason: 'fall' });
  const state = physics.state;
  assert.equal(recoverRollover(physics, run), false);
  assert.strictEqual(physics.state, state);
  assert.equal(run.recoveries, 1);
});

test('ending a successful challenge pays once and snapshots the finish before coasting', () => {
  for (const gameMode of ['sprint', 'stunt']) {
    const race = raceHarness({ gameMode });
    Object.assign(race.state, { time: 80, distance: 500 });
    const reward = gameModes.find(mode => mode.id === gameMode).reward;
    race.context.endRun('complete');
    race.state.time += 2; race.state.distance += 15;
    race.context.endRun('complete'); race.context.endRun('timeout');
    assert.equal(race.context.mode, 'ending');
    assert.equal(race.run.reason, 'complete');
    assert.equal(race.run.challengeReward, reward);
    assert.equal(race.run.coins, reward);
    assert.equal(race.context.save.coins, 200 + reward);
    assert.equal(race.run.elapsed, 80); assert.equal(race.run.distance, 500);
    assert.equal(race.events.filter(([event]) => event === 'jump').length, 1);
  }
  const failed = raceHarness({ gameMode: 'sprint' });
  failed.context.endRun('timeout');
  assert.equal(failed.run.challengeReward, 0);
  assert.equal(failed.context.save.coins, 200);
});

function flyAndLand(race, { crashed = false } = {}) {
  Object.assign(race.state, { onGround: false, airtime: 0.01, angle: 0 }); race.step(1 / 120);
  Object.assign(race.state, { airtime: 1.8, angle: Math.PI * 2 + 0.01 }); race.step(1 / 120);
  assert.ok(race.run.pendingStunt >= 200);
  assert.equal(race.run.stuntScore, 0, 'airborne tricks must wait for a safe landing');
  Object.assign(race.state, { onGround: true, crashed, landingId: 1, landingAirTime: 1.8,
    landingAngle: 0.05, landingQuality: 'soft', landingImpact: 4 });
  race.step(1 / 120);
}

test('stunt points require a safe landing and the same touchdown cannot score twice', () => {
  const race = raceHarness({ gameMode: 'stunt' });
  flyAndLand(race);
  const score = race.run.stuntScore;
  assert.ok(score >= 230, 'one flip, long airtime and a smooth landing should all contribute');
  assert.equal(race.run.pendingStunt, 0);
  race.step(1 / 120);
  assert.equal(race.run.stuntScore, score);
  assert.equal(race.events.filter(([event]) => event === 'land').length, 1);
  const wreck = raceHarness({ gameMode: 'stunt' });
  flyAndLand(wreck, { crashed: true });
  assert.equal(wreck.run.stuntScore, 0, 'crashed landings forfeit pending trick points');
  assert.equal(wreck.run.reason, 'crash');
});

test('the last winter pickup finishes the run, refreshes the HUD and never pays a standard challenge twice', () => {
  const race = raceHarness({ gameMode: 'event' });
  race.run.event = { id: 'gifts', name: 'Săn quà tuyết', target: 60, timeLimit: 90 };
  race.run.gifts = 5;
  race.run.pickups.push({ type: 'gift', x: race.state.x, y: race.state.y });
  race.step(1 / 120);
  assert.equal(race.run.reason, 'complete');
  assert.equal(race.run.gifts, 6);
  assert.equal(race.run.coinsPicked, 0);
  assert.equal(race.run.challengeReward, 0);
  race.context.endRun('complete');
  assert.equal(race.events.filter(([event]) => event === 'hud').length, 1);
  assert.equal(race.context.save.coins, 200);
});

test('street timing measures a crossing between simulation steps at the 500 m line', () => {
  const { state, context, run, step } = raceHarness();
  run.map = 'street';
  run.test500 = { start: 2, elapsed: null, speed: null };
  Object.assign(state, { time: 14, distance: 499.875, vx: 29 });
  context.physics.update = dt => Object.assign(state, { time: state.time + dt, distance: 500.125, vx: 31 });
  step(1 / 120);
  assert.ok(Math.abs(run.test500.elapsed - (12 + 1 / 240)) < 1e-10);
  assert.equal(run.test500.speed, 108);
});

test('street free driving measures the first 500 m from throttle, freezes the result and continues', () => {
  const { state, context, run, step } = raceHarness();
  run.map = 'street';
  run.test500 = { start: null, elapsed: null, speed: null };
  state.time = 3.75;
  step(.25);
  assert.equal(run.test500.start, null);
  context.input.gas = 1;
  step(.25);
  assert.equal(run.test500.start, 4);
  Object.assign(state, { time: 19.5, distance: 499.9, vx: 29 });
  step(.25);
  assert.equal(run.test500.elapsed, null);
  Object.assign(state, { distance: 500, vx: 30 });
  step(.25);
  assert.deepEqual(run.test500, { start: 4, elapsed: 16, speed: 108 });
  Object.assign(state, { distance: 670, vx: 20 });
  step(.25);
  assert.equal(context.mode, 'playing');
  assert.equal(run.challengeReward, 0);
  assert.deepEqual(run.test500, { start: 4, elapsed: 16, speed: 108 });
});

test('Expedition completes the actual 500 m sprint from rest within three seconds without Nitro on either paved map', () => {
  const reward = gameModes.find(mode => mode.id === 'sprint').reward;
  for (const map of ['street', 'straight']) {
    const race = expeditionRace({ map, gameMode: 'sprint' });
    assert.equal(race.state.vx, 0);
    assert.equal(race.state.distance, 0);
    race.context.input.gas = 1;
    for (let frame = 0; frame < 360 && race.context.mode === 'playing'; frame++) race.step(1 / 120);
    assert.equal(race.context.mode, 'ending', `${map}: crossing 500 m must finish the real sprint`);
    assert.equal(race.run.reason, 'complete');
    assert.ok(race.run.elapsed > 0 && race.run.elapsed <= 3, `${map}: ${race.run.elapsed} s`);
    assert.ok(race.run.distance >= 500);
    assert.equal(race.run.challengeReward, reward);
    assert.equal(race.run.nitro, 100, 'the advertised sprint cannot depend on a Nitro tank');
    assert.equal(race.run.controls.boost, 0);
    assert.equal(race.state.boosting, false);
    assert.ok(race.run.fuel > 0 && race.run.fuel < 100, 'the actual fuel budget must still be charged');
    assert.ok(race.run.peakSpeed > 0);
    assert.equal(race.state.crashed, false);
    assert.equal(race.run.stuntScore, 0, 'ordinary acceleration cannot award airborne stunts');
    assert.equal(race.run.airborne, false);
    const paid = race.context.save.coins;
    race.context.endRun('complete');
    assert.equal(race.context.save.coins, paid, 'finishing cannot pay twice');
  }
});

test('Expedition street timing starts on throttle after idling and freezes its real sub-three-second crossing', () => {
  const race = expeditionRace({ map: 'street' });
  race.run.test500 = { start: null, elapsed: null, speed: null };
  for (let frame = 0; frame < 120; frame++) race.step(1 / 120);
  assert.equal(race.run.test500.start, null);
  assert.equal(race.state.distance, 0);
  assert.ok(Math.abs(race.state.time - 1) < 1e-9);
  const fuelAtLaunch = race.run.fuel;
  race.context.input.gas = 1;
  for (let frame = 0; frame < 360 && race.run.test500.elapsed === null; frame++) race.step(1 / 120);
  assert.ok(Math.abs(race.run.test500.start - 1) < 1e-9);
  assert.ok(race.run.test500.elapsed > 0 && race.run.test500.elapsed <= 3);
  assert.ok(race.state.time > 3, 'time spent idle belongs to simulation time, outside the throttle-to-line timer');
  assert.equal(race.context.mode, 'playing', 'free driving must continue beyond the timed line');
  assert.equal(race.run.challengeReward, 0);
  assert.ok(race.run.fuel < fuelAtLaunch);
  assert.equal(race.run.nitro, 100);
  const result = { ...race.run.test500 };
  for (let frame = 0; frame < 12; frame++) race.step(1 / 120);
  assert.deepEqual(race.run.test500, result, 'later driving cannot overwrite the first crossing');
});

test('Expedition gameplay passes Nitro above normal maximum, consumes charge and releases without a speed snap', () => {
  const race = expeditionRace({ parts: { boost: 'nitro' } });
  race.context.input.gas = 1;
  for (let frame = 0; frame < 720 && race.state.vx < race.physics.maxSpeed - .1; frame++) race.step(1 / 120);
  assert.ok(race.state.vx > race.physics.maxSpeed - .2, 'the real loop must reach its ordinary maximum first');
  const normalMaximum = race.physics.maxSpeed;
  const fuelBeforeBoost = race.run.fuel;
  race.context.input.boost = 1;
  for (let frame = 0; frame < 120; frame++) race.step(1 / 120);
  assert.equal(race.run.controls.boost, 1);
  assert.equal(race.state.boosting, true);
  assert.ok(race.state.vx > normalMaximum + 5, 'an installed kit must push through the ordinary speed limit');
  assert.ok(Math.abs(race.run.nitro - 74) < 1e-8, 'one real second consumes the kit’s 26% charge');
  assert.ok(race.run.fuel < fuelBeforeBoost);
  const boostedSpeed = race.state.vx;
  race.context.input.boost = 0;
  race.step(1 / 120);
  assert.equal(race.run.controls.boost, 0);
  assert.equal(race.state.boosting, false);
  assert.ok(race.state.vx > normalMaximum + 5, 'release must retain the existing momentum');
  assert.ok(Math.abs(race.state.vx - boostedSpeed) < 1, 'release must decelerate continuously');
  assert.ok(race.run.nitro > 74, 'release restarts tank recovery');

  race.run.nitro = 0;
  race.context.input.boost = 1;
  for (let frame = 0; frame < 30; frame++) {
    race.step(1 / 120);
    assert.equal(race.run.controls.boost, 0);
    assert.equal(race.state.boosting, false);
    assert.equal(race.run.nitro, 0, 'holding an empty tank must not alternate boosts and refills');
  }
  race.context.input.boost = 0;
  race.step(1 / 120);
  assert.ok(race.run.nitro > 0);
  race.run.fuel = 0;
  race.run.nitro = 50;
  race.context.input.boost = 1;
  race.step(1 / 120);
  assert.equal(race.run.controls.gas, 0);
  assert.equal(race.run.controls.boost, 0, 'fuel depletion must also gate Nitro sent to physics');
  assert.equal(race.state.boosting, false);
});

test('pressing Nitro without an installed kit cannot accelerate the actual Expedition gameplay loop', () => {
  const plain = expeditionRace(), pressed = expeditionRace();
  plain.context.input.gas = pressed.context.input.gas = 1;
  pressed.context.input.boost = 1;
  for (let frame = 0; frame < 480; frame++) { plain.step(1 / 120); pressed.step(1 / 120); }
  assert.equal(pressed.run.controls.boost, 0);
  assert.equal(pressed.state.boosting, false);
  assert.equal(pressed.state.vx, plain.state.vx);
  assert.equal(pressed.state.distance, plain.state.distance);
  assert.equal(pressed.run.fuel, plain.run.fuel);
  assert.equal(pressed.run.nitro, 100);
});

test('the actual race resolves a goal, deadline or crash in the correct order', () => {
  const sprint = raceHarness({ gameMode: 'sprint' });
  Object.assign(sprint.state, { time: 89.5, distance: 500 }); sprint.step(0.5);
  assert.equal(sprint.run.reason, 'complete');
  const timeout = raceHarness({ gameMode: 'sprint' });
  Object.assign(timeout.state, { time: 89.5, distance: 499 }); timeout.step(0.5);
  assert.equal(timeout.run.reason, 'timeout');
  assert.equal(timeout.run.challengeReward, 0);
  const wreck = raceHarness({ gameMode: 'sprint' });
  Object.assign(wreck.state, { time: 89.5, distance: 500, crashed: true }); wreck.step(0.5);
  assert.equal(wreck.run.reason, 'crash');
  assert.equal(wreck.run.challengeReward, 0);
  const stunt = raceHarness({ gameMode: 'stunt' });
  stunt.run.stuntScore = 499; stunt.run.airborne = true; stunt.run.pendingStunt = 25;
  stunt.step(1 / 120);
  assert.equal(stunt.run.reason, 'complete', 'landing secured points must resolve the challenge in the same tick');
});

test('nitro stays off at zero until one of the controls is released', () => {
  const { run, context, step } = raceHarness({ parts: { boost: 'nitro' } });
  Object.assign(context.input, { boost: 1, gas: 1 });
  run.nitro = .01;
  step(1 / 120);
  assert.equal(run.controls.boost, 1);
  for (let frame = 0; frame < 120; frame++) {
    step(1 / 120);
    assert.equal(run.controls.boost, 0);
    assert.equal(run.nitro, 0);
  }
  context.input.gas = 0;
  step(.1);
  assert.ok(run.nitro > 0);
  context.input.gas = 1;
  step(1 / 120);
  assert.equal(run.controls.boost, 1);
});

test('ten kilometres of pickup sections stay ordered, bounded and leave fuel cans visible', () => {
  const run = { map: 'volcano', difficulty: 'extreme', pickups: [], group: 0, nextFuel: 80, fuelIndex: 0, spawnX: 21 };
  const gems = new Set(), fuel = new Set();
  for (let x = 6; x < 10000; x += 9) {
    populatePickups(run, x);
    const items = run.pickups;
    assert.ok(items.length < 70);
    for (const [i, item] of items.entries()) {
      if (item.type === 'gem') gems.add(item.x);
      if (item.type === 'fuel') fuel.add(item.x);
      assert.ok(Number.isFinite(item.y));
      if (i) {
        const gap = item.x - items[i - 1].x;
        assert.ok(gap >= (item.type === 'coin' && items[i - 1].type === 'coin' ? 1.25 : 2));
      }
    }
  }
  assert.deepEqual([...fuel].slice(0, 4), [80, 185, 300, 425]);
  assert.equal(gems.size, Math.floor((run.group + 6) / 14));
  assert.equal([...gems][0], 158);
});

test('reversing collects a missed gem once and never multiplies the gem reward', () => {
  const { state, run, context, step } = raceHarness({ parts: { utility: 'collector' } });
  run.pickups = [{ type: 'gem', x: 20, y: 1.72 }, { type: 'fuel', x: 26, y: 1.72 }];
  run.nextFuel = 131;
  state.x = 24; step(1 / 120);
  assert.equal(run.pickupCursor, 1);
  assert.equal(nextFuelDistance(run, state.x), 2);
  state.x = 20; step(1 / 120);
  state.x = 26; step(1 / 120);
  state.x = 20; step(1 / 120);
  assert.equal(run.gems, 1);
  assert.equal(context.save.events.gems, 1);
  assert.equal(run.coinsPicked, 0);
  assert.equal(run.coins, 0);
  assert.equal(nextFuelDistance(run, state.x), 111);
});
