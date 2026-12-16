import test from 'node:test';
import assert from 'node:assert/strict';
import { GamePhysics, terrainHeight, terrainSlope, VEHICLE_TUNING, VEHICLE_HULLS, DEFAULT_PARTS, STREET_STRAIGHT } from '../physics.js';
import { maps, vehicles, defaultParts, defaultUpgrades, arenaLoadout, upgrades, MAX_UPGRADE_LEVEL } from '../catalog.js';

/** Simulate wall-clock time with the same public API used by the game. */
function simulate(game, seconds, input = {}, fps = 120) {
  for (let frame = 0; frame < Math.round(seconds * fps); frame++) {
    game.update(1 / fps, typeof input === 'function' ? input(game.state) : input);
  }
  return game.state;
}

/** Hold a road-contact fixture so recovery cannot mask the continuous stuck delay. */
function holdRoadContact(game, seconds, pose = {}) {
  for (let step = 0; step < Math.round(seconds * 240); step++) {
    Object.assign(game.state, { x: 6, y: 0.7, angle: Math.PI, vx: 0, vy: 0, angularVelocity: 0, ...pose });
    game.update(1 / 240);
  }
  return game.state;
}

function assertFiniteState(state, context) {
  for (const key of ['x', 'y', 'vx', 'vy', 'angle', 'angularVelocity', 'speed', 'distance', 'airtime', 'totalAirtime', 'airHeight', 'landingImpact', 'landingAirTime']) {
    assert.ok(Number.isFinite(state[key]), `${context}: ${key} must remain finite`);
  }
  assert.equal(state.wheels.length, 2, `${context}: both wheels must be renderable`);
  for (const wheel of state.wheels) {
    for (const key of ['x', 'y', 'radius', 'angle', 'compression', 'mountX', 'mountY', 'load', 'compressionRatio', 'normalX', 'normalY', 'contactX', 'contactY']) {
      assert.ok(Number.isFinite(wheel[key]), `${context}: wheel ${key} must remain finite`);
    }
    assert.ok(wheel.radius > 0, `${context}: wheel radius must remain positive`);
    assert.ok(wheel.compression >= 0, `${context}: suspension cannot have negative compression`);
    assert.ok(wheel.compressionRatio >= 0 && wheel.compressionRatio <= 1, `${context}: visible shock travel must respect its stops`);
    assert.ok(wheel.load >= 0, `${context}: a tyre cannot pull the road`);
  }
  assert.ok(state.suspensions.every(Number.isFinite), `${context}: suspension lengths must remain finite`);
}

test('an idle vehicle settles without drifting or falling through the road', () => {
  const game = new GamePhysics();
  const initial = { x: game.state.x, y: game.state.y };
  const state = simulate(game, 10);
  assert.ok(Math.abs(state.x - initial.x) < 0.02, 'idle vehicle should not move sideways');
  assert.ok(Math.abs(state.y - initial.y) < 0.05, 'resting suspension should support the vehicle');
  assert.ok(Math.abs(state.angle) < 0.02, 'vehicle should remain upright');
  assert.ok(state.speed < 0.05, 'idle suspension should settle');
  assert.equal(state.onGround, true);
  assert.equal(state.crashed, false);
  for (const wheel of state.wheels) {
    assert.ok(Math.abs(wheel.y - wheel.radius - terrainHeight(wheel.x)) < 0.05, 'resting tyre must meet the road');
  }
});

test('hard terrain keeps reckless full-throttle runs bounded and consistent at 30, 60, and 120 FPS', () => {
  const distances = [30, 60, 120].map(fps => {
    const game = new GamePhysics();
    while (!game.state.crashed && game.state.time < 30) game.update(1 / fps, { gas: 1 });
    assert.ok(game.state.distance > 100 && game.state.distance < 320, `${fps} FPS should make progress without tunnelling or freezing`);
    return game.state.distance;
  });
  const spread = Math.max(...distances) - Math.min(...distances);
  assert.ok(spread / Math.min(...distances) < 0.02, `distance spread should stay below 2%; got ${distances.join(', ')}`);
});

test('throttle moves the vehicle forward and braking reduces forward momentum', () => {
  const driven = new GamePhysics();
  const idle = new GamePhysics();
  simulate(driven, 3, { gas: 1 });
  simulate(idle, 3);
  assert.ok(driven.state.distance > idle.state.distance + 10, 'throttle must produce forward travel');
  assert.ok(driven.state.vx > 5, 'throttle must produce forward velocity');

  const coasting = new GamePhysics();
  simulate(coasting, 3, { gas: 1 });
  const beforeBraking = driven.state.vx;
  simulate(driven, 0.5, { brake: 1 });
  simulate(coasting, 0.5);
  assert.ok(driven.state.vx > 0, 'a short brake input should slow forward motion before reversing');
  assert.ok(driven.state.vx < beforeBraking * 0.7, 'braking must noticeably reduce momentum');
  assert.ok(driven.state.vx < coasting.state.vx * 0.8, 'braking must slow the vehicle more than coasting');
  assert.equal(driven.state.crashed, false);
});

test('street starts with exactly 500 level metres on both difficulties and climbs smoothly afterwards', () => {
  const start = new GamePhysics({ map: 'street' }).state.startX;
  assert.equal(STREET_STRAIGHT, 500);
  for (const difficulty of ['hard', 'extreme']) {
    for (let x = start; x <= start + 500; x += .125) {
      assert.equal(terrainHeight(x, 'street', difficulty), 0);
      assert.equal(terrainSlope(x, 'street', difficulty), 0);
    }
    assert.ok(terrainHeight(start + 501, 'street', difficulty) > 0);
    assert.ok(Math.abs(terrainSlope(start + 500.01, 'street', difficulty)) < .00001);
    assert.ok(terrainHeight(start + 520, 'street', difficulty) > 1);
  }
  const road = new GamePhysics({ map: 'street', parts: { tires: 'road' } });
  const stock = new GamePhysics({ map: 'street' });
  assert.ok(road.grip > stock.grip && road.maxSpeed > stock.maxSpeed);
});

test('every stock vehicle can complete the street sprint at full throttle without a jump', () => {
  for (const { id: vehicle } of vehicles) {
    const game = new GamePhysics({ map: 'street', vehicle, difficulty: 'extreme' });
    const s = game.state;
    while (s.distance < 500 && !s.crashed && s.time < 90) game.update(1 / 60, { gas: 1 });
    assert.ok(s.distance >= 500 && !s.crashed, vehicle);
    assert.equal(s.totalAirtime, 0, vehicle);
    assert.ok(s.vx > 0, vehicle);
  }
});

test('the exhaust speed reference matches attainable speed on flat ground after tuning', () => {
  const car = new GamePhysics({ map: 'straight', vehicle: 'jeep' });
  for (const options of [{}, { vehicle: 'supercar', parts: { gearbox: 'long', engine: 'racing' }, upgrades: { engine: 5 } }]) {
    car.reset(options);
    const s = simulate(car, 30, { gas: 1 });
    assert.ok(s.flatSpeed < s.maxSpeed);
    assert.ok(Math.abs(s.vx - s.flatSpeed) / s.flatSpeed < .01);
  }
  car.reset({ vehicle: 'scuderia' });
  assert.equal(car.state.flatSpeed, car.state.maxSpeed);
});

test('stock track cars reach their advertised acceleration and top speeds on the straight', () => {
  const references = { tecnica:[3.2,325,7], sto:[3,310,7], revuelto:[2.5,350,8], urus:[3.4,312,8], aventador:[2.8,355,7], countach:[2.8,355,7], scuderia:[2.2,400,8] };
  for (const [vehicle, [seconds, kmh, gears]] of Object.entries(references)) {
    const { stock } = vehicles.find(car => car.id === vehicle);
    assert.deepEqual([stock.zeroTo100, stock.topKmh, stock.gears], [seconds, kmh, gears]);
    for (const difficulty of ['hard', 'extreme']) {
      const car = new GamePhysics({ map: 'straight', difficulty, vehicle });
      const s = car.state;
      assert.equal(s.gearCount, gears);
      while (s.vx * 3.6 < 100 && s.time < 6) car.update(1 / 120, { gas: 1 });
      assert.ok(Math.abs(s.time - seconds) < .025, vehicle + ' 0–100 in ' + s.time);
      simulate(car, 20, { gas: 1 }, 60);
      assert.ok(Math.abs(s.vx * 3.6 - kmh) < .1, vehicle + ' top speed ' + s.vx * 3.6);
      assert.equal(s.totalAirtime, 0);
      assert.equal(s.groundedWheels, 2);
      const beforeBrake = s.distance;
      while (s.vx > .9 && s.time < 32) car.update(1 / 60, { brake: 1 });
      assert.ok(s.vx <= .9 && s.distance - beforeBrake < 260, vehicle + ' must brake from top speed');
      assert.equal(s.crashed, false);
    }
  }
});

test('Formula Rossa leads the track cars at 400 km/h stock and stays fastest with equal upgrades', () => {
  const maxLevels = Object.fromEntries(upgrades.map(({ id }) => [id, MAX_UPGRADE_LEVEL]));
  for (const levels of [{}, maxLevels]) {
    const run = vehicle => {
      const car = new GamePhysics({ map: 'straight', vehicle, upgrades: levels });
      return simulate(car, 25, { gas: 1 }, 60).vx * 3.6;
    };
    const rossa = run('scuderia');
    if (levels === maxLevels) assert.ok(rossa > 400);
    else assert.equal(Math.round(rossa), 400);
    for (const { id } of vehicles.filter(car => car.stock)) {
      if (id !== 'scuderia') assert.ok(rossa > run(id), id);
    }
  }
});

test('Expedition 1000 uses normal physics while keeping its 1000 km/h stock design speed', () => {
  const tuning = VEHICLE_TUNING.expedition;
  assert.equal(tuning.roadGrip, undefined);
  assert.equal(tuning.speedCap, undefined);
  assert.equal(tuning.stabilizer, undefined);
  assert.deepEqual([tuning.engine, tuning.speed * 3.6, tuning.grip, tuning.air, tuning.gears], [8.1, 1000, 1.95, 1.08, 8]);
  for (const fps of [30, 60, 120]) {
    for (const map of ['straight', 'street']) {
      for (const difficulty of ['hard', 'extreme']) {
        const game = new GamePhysics({ vehicle: 'expedition', map, difficulty });
        assert.equal(game.state.speed, 0);
        assert.equal(game.state.maxSpeed * 3.6, 1000);
        assert.equal(game.state.gearCount, 8);
        assert.equal(game.config.parts.boost, 'none');
        assert.ok(game.grip < 3, `${map}: Expedition must use normal grip`);
        let t100 = null;
        while (game.state.distance < 500 && game.state.time < 20) {
          const s = game.update(1 / fps, { gas: 1 });
          if (t100 === null && s.vx * 3.6 >= 100) t100 = s.time;
          assert.ok(Math.abs(s.angle) < .03, `${map} ${fps} FPS: stock launch must stay planted`);
          assert.equal(s.groundedWheels, 2);
          assert.equal(s.boosting, false);
          assert.equal(s.crashed, false);
        }
        assert.ok(t100 !== null && Math.abs(t100 - 3.7) < .1, `${map} ${fps} FPS: measured ${t100} s for 0–100 km/h`);
        assert.ok(game.state.distance >= 500);
        assert.equal(game.state.totalAirtime, 0);
      }
    }
    const game = new GamePhysics({ vehicle: 'expedition', map: 'straight' });
    simulate(game, 45, { gas: 1 }, fps);
    assert.ok(game.state.speed * 3.6 > 400 && game.state.speed * 3.6 < 430);
    assert.equal(game.state.totalAirtime, 0);
    assert.equal(game.state.crashed, false);
    assert.equal(game.state.groundedWheels, 2);
    simulate(game, 2, { brake: 1 }, fps);
    assert.ok(game.state.vx < 400 / 3.6 * .75, 'braking must slow Expedition safely');
    assert.ok(Math.abs(game.state.angle) < .05);
  }
});

test('Expedition 1000 upgrades, parts and Nitro raise design speed and attainable speed without flipping', () => {
  const max = Object.fromEntries(upgrades.map(({ id }) => [id, MAX_UPGRADE_LEVEL]));
  const stock = new GamePhysics({ vehicle: 'expedition', map: 'straight' });
  const upgraded = new GamePhysics({ vehicle: 'expedition', map: 'straight', upgrades: max });
  assert.ok(upgraded.maxSpeed > stock.maxSpeed, 'upgrades must raise design speed past 1000 km/h');
  assert.ok(upgraded.grip < 4, 'maxed tires must stay within normal grip range');
  for (const parts of [{ boost: 'nitro' }, { engine: 'racing', gearbox: 'long', tires: 'road', boost: 'nitro' }]) {
    const plain = new GamePhysics({ vehicle: 'expedition', map: 'straight', upgrades: max, parts: { ...parts, boost: 'none' } });
    assert.ok(plain.maxSpeed >= upgraded.maxSpeed);
    simulate(plain, 30, { gas: 1 });
    assert.ok(plain.state.speed * 3.6 > 850 && plain.state.crashed === false);
    const boosted = new GamePhysics({ vehicle: 'expedition', map: 'straight', upgrades: max, parts });
    for (let frame = 0; frame < 30 * 60; frame++) {
      const s = boosted.update(1 / 60, { gas: 1, boost: 1 });
      assert.ok(Math.abs(s.angle) < .1, 'maxed Nitro launch must stay stable');
      assert.equal(s.crashed, false);
    }
    assert.ok(boosted.state.speed > plain.state.speed * 1.15);
    assert.ok(boosted.state.speed * 3.6 > 1000);
    assert.equal(boosted.state.boosting, true);
    const peak = boosted.state.speed;
    boosted.update(1 / 60, { gas: 1 });
    assert.equal(boosted.state.boosting, false);
    assert.ok(boosted.state.speed < peak && boosted.state.speed > peak * .99, 'release must coast rather than clamp velocity');
  }
});

test('Expedition 1000 gains no free speed from a Nitro input without a kit', () => {
  const game = new GamePhysics({ vehicle: 'expedition', map: 'straight' });
  const normal = new GamePhysics({ vehicle: 'expedition', map: 'straight' });
  assert.deepEqual(simulate(game, 16, { gas: 1, boost: 1 }), simulate(normal, 16, { gas: 1 }));
  assert.equal(game.state.boosting, false);
});

test('Expedition 1000 cannot accelerate with Nitro while the throttle is released', () => {
  const boostedInput = new GamePhysics({ vehicle: 'expedition', map: 'straight', parts: { boost: 'nitro' } });
  const coasting = new GamePhysics({ vehicle: 'expedition', map: 'straight', parts: { boost: 'nitro' } });
  simulate(boostedInput, 16, { gas: 1, boost: 1 });
  simulate(coasting, 16, { gas: 1, boost: 1 });
  const initial = boostedInput.state.speed;
  assert.deepEqual(simulate(boostedInput, 1, { boost: 1 }), simulate(coasting, 1));
  assert.ok(boostedInput.state.speed < initial);
  assert.equal(boostedInput.state.boosting, false);
});

test('Expedition 1000 uses normal airborne pitch control and survives rough terrain', () => {
  const samples = [{}, { gas: 1 }, { brake: 1 }].map(input => {
    const game = new GamePhysics({ vehicle: 'expedition' });
    game.state.y += 12;
    game.state.vx = 4;
    simulate(game, 0.5, input, 120);
    assert.equal(game.state.onGround, false);
    return game.state;
  });
  assert.ok(samples[1].angle > samples[0].angle + 0.1, 'throttle should raise the nose in midair');
  assert.ok(samples[2].angle < samples[0].angle - 0.1, 'braking should lower the nose in midair');
  for (const state of samples.slice(1)) {
    assert.ok(Math.abs(state.x - samples[0].x) < 1e-9);
    assert.ok(Math.abs(state.y - samples[0].y) < 1e-9);
  }
  for (const difficulty of ['hard', 'extreme']) {
    for (const map of maps.filter(map => !['street', 'straight'].includes(map.id))) {
      const game = new GamePhysics({ vehicle: 'expedition', map: map.id, difficulty });
      simulate(game, 20, { gas: 1 }, 60);
      assertFiniteState(game.state, `${map.id} ${difficulty}`);
      assert.ok(game.state.distance > 50, `${map.id} ${difficulty}: Expedition must make progress off-road`);
      assert.ok(game.state.totalAirtime > 0);
    }
  }
});

test('track upgrades, gearing and Nitro affect real speed and reset when returning to an older car', () => {
  for (const { id: vehicle, stock } of vehicles.filter(car => car.stock)) {
    const car = new GamePhysics({ vehicle, map: 'straight' });
    const normal = simulate(car, 2, { gas: 1 }).vx;
    car.reset({ parts: { boost: 'nitro' } });
    assert.ok(simulate(car, 2, { gas: 1, boost: 1 }).vx > normal * 1.25);
    car.reset({ upgrades: { engine: 5, gearbox: 5 }, parts: { gearbox: 'long', tires: 'road' } });
    assert.equal(car.state.gearCount, 6);
    assert.ok(simulate(car, 25, { gas: 1 }).vx * 3.6 > stock.topKmh + 30, vehicle);
    assert.equal(car.state.totalAirtime, 0);
    car.reset({ vehicle: 'jeep', upgrades: { engine: 0, gearbox: 0 }, parts: defaultParts() });
    const original = new GamePhysics({ map: 'straight' });
    assert.deepEqual(simulate(car, 4, { gas: 1 }), simulate(original, 4, { gas: 1 }));
  }
});

test('straight stays level beyond the longest arena race on both difficulties', () => {
  for (const difficulty of ['hard', 'extreme']) {
    for (let x = -12; x <= 10500; x += .5) {
      assert.equal(terrainHeight(x, 'straight', difficulty), 0);
      assert.equal(terrainSlope(x, 'straight', difficulty), 0);
    }
  }
  const road = new GamePhysics({ map: 'straight', difficulty: 'extreme', parts: { tires: 'road' } });
  const stock = new GamePhysics({ map: 'straight' });
  assert.ok(road.grip > stock.grip && road.maxSpeed > stock.maxSpeed);
  const state = simulate(road, 600, { gas: 1 }, 30);
  assert.ok(state.distance > 10000 && !state.crashed);
  assert.equal(state.totalAirtime, 0);
});

for (const { id: map } of maps) {
  test(`${map}: terrain, suspension and wheel states stay finite through driving and landings`, () => {
    for (let x = -10; x <= 1000; x += 2) {
      assert.ok(Number.isFinite(terrainHeight(x, map)), 'terrain height must remain finite');
      assert.ok(Number.isFinite(terrainSlope(x, map)), 'terrain slope must remain finite');
      assert.ok(Math.abs(terrainHeight(x + 0.01, map) - terrainHeight(x, map)) < 0.1, 'terrain should be continuous');
    }
    const game = new GamePhysics({ map });
    let moved = false;
    let leftGround = false;
    // Give the stock Jeep time to reach the overpasses after the straight.
    const seconds = map === 'street' ? 40 : 20;
    for (let frame = 0; frame < seconds * 120; frame++) {
      const state = game.update(1 / 120, { gas: 1 });
      assertFiniteState(state, `${map}, frame ${frame}`);
      moved ||= state.distance > 20;
      leftGround ||= !state.onGround;
    }
    assert.ok(moved, 'vehicle should travel across the selected map');
    assert.equal(leftGround, map !== 'straight', 'only the flat circuit stays grounded throughout the run');
  });
}

test('upright landings and the first upside-down impact remain survivable', () => {
  const landing = new GamePhysics();
  const restingY = landing.state.y;
  landing.state.y += 3;
  landing.state.vy = -5;
  landing.state.time = 1;
  let airborne = false;
  for (let frame = 0; frame < 3 * 120; frame++) {
    landing.update(1 / 120);
    airborne ||= !landing.state.onGround;
    assert.equal(landing.state.crashed, false, 'an upright suspension landing should not count as a rollover');
  }
  assert.ok(airborne, 'fixture must actually leave the road');
  assert.equal(landing.state.onGround, true, 'vehicle should land again');
  assert.ok(Math.abs(landing.state.y - restingY) < 0.1, 'suspension should settle after landing');

  for (const vehicle of Object.keys(VEHICLE_TUNING)) {
    const inverted = new GamePhysics({ vehicle });
    Object.assign(inverted.state, { time: 1, angle: Math.PI, y: 0.7, vy: -5 });
    inverted.update(1 / 120);
    assert.equal(inverted.state.crashed, false, `${vehicle} must have time to recover after roof impact`);
    assert.equal(inverted.state.crashReason, '');
    assert.ok(inverted.state.y > 1, 'the roof must still collide with the road');
  }
});

test('a grounded car wedged on one wheel, either bumper or its roof has five seconds to recover', () => {
  for (const vehicle of Object.keys(VEHICLE_TUNING)) {
    for (const degrees of [70, 90, 134, 136, 224, 226, 270]) {
      const game = new GamePhysics({ vehicle });
      const pose = { angle: degrees * Math.PI / 180 };
      const state = holdRoadContact(game, 5 - 1 / 240, pose);
      assert.equal(state.crashed, false, `${vehicle} at ${degrees} degrees needs the full recovery window`);
      if (degrees === 70) assert.equal(state.groundedWheels, 1);
      assert.equal(state.airtime, 0, 'a wedge cannot count as a jump');
      assert.equal(state.totalAirtime, 0);
      holdRoadContact(game, 1 / 240, pose);
      assert.equal(state.crashed, true, `${vehicle} held at ${degrees} degrees`);
      assert.equal(state.crashReason, 'rollover');
    }
  }
});

test('rollover detection treats negative angles and completed rotations consistently', () => {
  for (const turns of [-2, -1, 0, 1, 2]) {
    for (const degrees of [0, 45, 90, 134, 136, 180, 224, 226]) {
      const game = new GamePhysics();
      holdRoadContact(game, 5, { angle: turns * Math.PI * 2 + degrees * Math.PI / 180 });
      assert.equal(game.state.crashed, degrees >= 90, `${turns} turns plus ${degrees} degrees`);
    }
  }
});

test('all chassis recognize a settled roof with consistent timing across frame rates', () => {
  for (const vehicle of Object.keys(VEHICLE_TUNING)) {
    const deathTimes = [30, 60, 120, 144].map(fps => {
      const game = new GamePhysics({ vehicle });
      Object.assign(game.state, { y: 0.7, angle: Math.PI });
      while (!game.state.crashed && game.state.time < 8) game.update(1 / fps);
      assert.equal(game.state.crashed, true, `${vehicle} at ${fps} FPS must eventually recognize a stuck roof`);
      assert.equal(game.state.crashReason, 'rollover');
      assert.ok(game.state.stuckTime >= 5 && game.state.stuckTime < 5.1, 'only continuous immobilization counts');
      return game.state.time;
    });
    assert.ok(Math.max(...deathTimes) - Math.min(...deathTimes) <= 1 / 30 + 1 / 240,
      `${vehicle} rollover timing must agree within one frame: ${deathTimes.join(', ')}`);
  }
});

test('the coast Buggy and alpine Pickup settle at a slant and end the run without earning airtime', () => {
  const buggy = new GamePhysics({ map: 'coast', ...arenaLoadout('buggy') });
  Object.assign(buggy.state, { y: 1.5, angle: -128 * Math.PI / 180 });
  const pickup = new GamePhysics({ map: 'alpine', difficulty: 'extreme', vehicle: 'pickup' });
  Object.assign(pickup.state, { x: 1042, y: pickup.height(1042) + 2, angle: 133 * Math.PI / 180 });
  for (const game of [buggy, pickup]) {
    const state = simulate(game, 1);
    const airtime = state.totalAirtime;
    assert.ok(state.bodyContact && state.stuckTime > 0, 'the chassis must settle on the terrain');
    simulate(game, 3.99);
    assert.equal(state.crashed, false);
    while (!state.crashed && state.time < 6) game.update(1 / 120);
    assert.equal(state.crashReason, 'rollover');
    assert.ok(state.stuckTime >= 5 && state.stuckTime < 5.1);
    assert.equal(state.totalAirtime, airtime);
    const tilt = Math.abs(state.angle) * 180 / Math.PI;
    assert.ok(tilt > 125 && tilt < 135, 'a slanted wreck can stay outside the old roof threshold');
  }
  assert.equal(Math.floor(pickup.state.distance), 1036);
});

test('an upside-down vehicle keeps sliding or tumbling instead of dying on contact', () => {
  const sliding = new GamePhysics();
  Object.assign(sliding.state, { time: 1, x: -4, y: 0.7, angle: Math.PI, vx: 8 });
  simulate(sliding, 1.6, {}, 120);
  assert.equal(sliding.state.crashed, false);
  assert.ok(sliding.state.x > 2 && sliding.state.speed > 0.5, 'the roof must remain free to slide along the road');

  const tumbling = new GamePhysics();
  Object.assign(tumbling.state, { time: 1, y: 3, angle: Math.PI, angularVelocity: 4.5 });
  simulate(tumbling, 2, {}, 120);
  assert.equal(tumbling.state.crashed, false);
  assert.ok(Math.abs(tumbling.state.angle - Math.PI) > Math.PI / 2, 'the chassis must be able to roll away from its roof');
  assert.ok(tumbling.state.speed > 1, 'the tumbling fixture must remain in motion');
});

test('slow sliding and rocking reset the delay as displacement accumulates', () => {
  for (const movement of ['slide', 'rock']) {
    const game = new GamePhysics();
    for (let i = 0; i < 60; i++) {
      const pose = movement === 'slide' ? { x: 6 + i * 0.01 } : { angle: Math.PI + i * 0.006 };
      holdRoadContact(game, 0.1, pose);
    }
    assert.equal(game.state.crashed, false, movement);
    assert.ok(game.state.stuckTime < 3.2, movement);
  }
});

test('recovery, leaving the road, sliding or rocking restarts the full five-second delay', () => {
  for (const [event, pose] of [
    ['recovery', { angle: 0 }],
    ['airborne', { y: 10 }],
    ['sliding', { x: 6.5 }],
    ['rocking', { angle: Math.PI + 0.25 }],
  ]) {
    const game = new GamePhysics();
    holdRoadContact(game, 4);
    holdRoadContact(game, 0.1, pose);
    assert.ok(game.state.stuckTime < 0.11, event);
    holdRoadContact(game, 5 - 1 / 240);
    assert.equal(game.state.crashed, false, `${event} must erase the earlier immobilization time`);
    holdRoadContact(game, 1 / 240);
    assert.equal(game.state.crashed, true, `${event} must allow a fresh stuck delay to finish`);
  }
});

test('pausing preserves a partial countdown and resetting clears it', () => {
  const game = new GamePhysics();
  holdRoadContact(game, 4);
  const before = game.state.stuckTime;
  assert.ok(before > 3.99);
  for (let i = 0; i < 600; i++) game.update(0);
  assert.equal(game.state.stuckTime, before);
  game.reset();
  assert.equal(game.state.stuckTime, 0);
  assert.equal(game.state.bodyContact, false);
  holdRoadContact(game, 5 - 1 / 240);
  assert.equal(game.state.crashed, false, 'a new run must receive the full recovery delay');
  holdRoadContact(game, 1 / 240);
  assert.equal(game.state.crashed, true, 'a genuinely stuck new run must still end');
});

test('a commanded two-wheel wedge ends after five seconds, while released controls stay safe', () => {
  const game = new GamePhysics();
  const holdPose = (physics, seconds, input) => {
    for (let i = 0; i < Math.round(seconds * 240); i++) {
      Object.assign(physics.state, { x: 6, y: 0.7, angle: 0, vx: 0, vy: 0, angularVelocity: 0 });
      physics.update(1 / 240, input);
    }
  };
  holdPose(game, 5 - 1 / 240, { gas: 1 });
  assert.equal(game.state.crashed, false, 'the player still gets the full five-second window');
  holdPose(game, 1 / 240, { gas: 1 });
  assert.equal(game.state.crashed, true);
  assert.equal(game.state.crashReason, 'propulsion');

  const waiting = new GamePhysics();
  holdPose(waiting, 8, {});
  assert.equal(waiting.state.crashed, false, 'parking without input must remain safe');
});

test('an inverted jump longer than five seconds earns airtime without counting as a wedge', () => {
  const game = new GamePhysics({ map: 'moon' });
  Object.assign(game.state, { y: 100, angle: Math.PI });
  const state = simulate(game, 6);
  assert.equal(state.crashed, false);
  assert.equal(state.bodyContact, false);
  assert.equal(state.stuckTime, 0);
  assert.ok(state.airtime > 5.99 && state.totalAirtime > 5.99);
});

test('an inverted vehicle in the air stays alive and retains throttle and brake control', () => {
  for (const vehicle of Object.keys(VEHICLE_TUNING)) {
    for (const input of [{ gas: 1 }, { brake: 1 }]) {
      const game = new GamePhysics({ vehicle });
      Object.assign(game.state, { time: 1, y: 10, angle: Math.PI });
      game.update(1 / 240, input);
      assert.equal(game.state.crashed, false, `${vehicle} must survive an airborne flip`);
      assert.equal(game.state.onGround, false);
      assert.ok(input.gas ? game.state.angularVelocity > 0 : game.state.angularVelocity < 0,
        `${vehicle} must retain air control while upside down`);
    }
  }
});

test('initial rollover grace period still permits inverted ground contact', () => {
  for (const vehicle of Object.keys(VEHICLE_TUNING)) {
    const game = new GamePhysics({ vehicle });
    Object.assign(game.state, { y: 0.7, angle: Math.PI });
    game.update(1 / 240);
    assert.equal(game.state.crashed, false, `${vehicle} must retain its initial grace period`);
  }
});

test('balancing the car during jumps gets farther than holding the throttle', () => {
  const game = new GamePhysics();
  while (!game.state.crashed && game.state.time < 35) {
    const s = game.state;
    const target = Math.atan(game.slope(s.x + 2));
    const error = target - s.angle - s.angularVelocity * 0.4;
    game.update(1 / 120, s.onGround
      ? { gas: s.vx < 14 ? 1 : 0, brake: s.vx > 16 ? 0.3 : 0 }
      : { gas: error > 0.04 ? 1 : 0, brake: error < -0.04 ? 1 : 0 });
  }
  assert.ok(game.state.distance > 180, 'timing the controls should make a difficult course survivable');
});

test('extreme terrain is rougher while preserving the safe starting grid', () => {
  for (const { id: map } of maps) {
    for (const difficulty of ['hard', 'extreme']) {
      assert.equal(terrainHeight(6, map, difficulty), 0, 'starting grid should stay level');
      assert.equal(terrainSlope(6, map, difficulty), 0, 'starting grid must not roll the car');
    }
    let hardVariation = 0, extremeVariation = 0;
    const offset = map === 'street' ? STREET_STRAIGHT : 0;
    for (let x = offset + 30; x < offset + 200; x += 0.5) {
      hardVariation += Math.abs(terrainSlope(x, map, 'hard'));
      extremeVariation += Math.abs(terrainSlope(x, map, 'extreme'));
    }
    if (map === 'straight') assert.equal(hardVariation + extremeVariation, 0);
    else assert.ok(extremeVariation > hardVariation * 1.15, `${map} extreme needs steeper, rougher ground`);
  }
});

test('all chassis are distinct and remain renderable through a challenging run', () => {
  assert.deepEqual(Object.keys(VEHICLE_TUNING).sort(), vehicles.map(vehicle => vehicle.id).sort());
  const chassis = new Set();
  for (const vehicle of Object.keys(VEHICLE_TUNING)) {
    const game = new GamePhysics({ vehicle });
    chassis.add([game.mass, game.wheelbase, game.wheelRadius, game.maxSpeed].join(','));
    for (let i = 0; i < 15 * 120; i++) {
      game.update(1 / 120, { gas: 1 });
      assertFiniteState(game.state, vehicle);
    }
  }
  assert.equal(chassis.size, vehicles.length, 'each vehicle must have a distinct chassis and driving profile');
});

test('installed engines, gear ratios, brake upgrades, weight reduction and nitro affect driving', () => {
  const stock = new GamePhysics();
  const torque = new GamePhysics({ parts: { engine: 'torque' } });
  const short = new GamePhysics({ parts: { gearbox: 'short' } });
  const nitro = new GamePhysics({ parts: { boost: 'nitro' } });
  const weight = new GamePhysics({ upgrades: { lightweight: 8 } });
  const turbo = new GamePhysics({ upgrades: { turbo: 8, gearbox: 8 } });
  for (const game of [stock, torque, short, nitro, weight, turbo]) simulate(game, 2, { gas: 1, boost: 1 });
  assert.ok(torque.state.distance > stock.state.distance * 1.1, 'torque engine must improve acceleration');
  assert.ok(short.state.distance > stock.state.distance * 1.1, 'short gears must improve climbing acceleration');
  assert.ok(nitro.state.distance > stock.state.distance * 1.3, 'installed nitro must provide an observable burst');
  assert.equal(stock.state.boosting, false, 'a stock car cannot boost');
  assert.equal(nitro.state.boosting, true, 'equipped nitro should report active');
  assert.ok(weight.state.distance > stock.state.distance * 1.1, 'lighter chassis should accelerate more quickly');
  assert.ok(turbo.state.distance > stock.state.distance * 1.15, 'turbo and transmission upgrades must affect acceleration');

  const weakBrakes = new GamePhysics(), strongBrakes = new GamePhysics({ upgrades: { brakes: 8 } });
  for (const game of [weakBrakes, strongBrakes]) simulate(game, 2, { gas: 1 });
  for (const game of [weakBrakes, strongBrakes]) simulate(game, 0.3, { brake: 1 });
  assert.ok(strongBrakes.state.vx < weakBrakes.state.vx * 0.9, 'brake upgrades should shorten stopping time');
});

test('terrain-specific tyres and suspension hardware change grip and travel', () => {
  const stockIce = new GamePhysics({ map: 'alpine' });
  const spikes = new GamePhysics({ map: 'alpine', parts: { tires: 'studded' } });
  assert.ok(spikes.grip > stockIce.grip * 1.2, 'studded tyres should grip the alpine course better');
  const sand = new GamePhysics({ map: 'desert', parts: { tires: 'paddle' } });
  const road = new GamePhysics({ map: 'desert', parts: { tires: 'road' } });
  assert.ok(sand.grip > road.grip * 1.2, 'paddle tyres should grip dunes better than road tyres');
  const soft = new GamePhysics({ parts: { suspension: 'longtravel' } });
  const stiff = new GamePhysics({ parts: { suspension: 'stiff' } });
  assert.ok(soft.suspensionTravel > stiff.suspensionTravel * 1.4, 'long-travel kit should offer more suspension travel');
  assert.ok(stiff.spring > soft.spring * 1.4, 'stiff kit should resist compression');
});

test('reset clears run state and applies the selected map and vehicle', () => {
  const game = new GamePhysics();
  simulate(game, 3, { gas: 1 });
  assert.ok(game.state.distance > 10);
  game.state.crashed = true;
  game.state.crashReason = 'rollover';
  game.reset({ map: 'moon', vehicle: 'truck', upgrades: { engine: 3, suspension: 2, tires: 1 } });
  assert.equal(game.state.crashed, false);
  assert.equal(game.state.crashReason, '');
  assert.equal(game.state.distance, 0);
  assert.equal(game.state.time, 0);
  assert.equal(game.state.airtime, 0);
  assert.equal(game.state.totalAirtime, 0);
  assert.equal(game.state.vx, 0);
  assert.equal(game.state.vy, 0);
  assert.equal(game.state.angularVelocity, 0);
  assert.equal(game.config.map, 'moon');
  assert.equal(game.config.vehicle, 'truck');
  assertFiniteState(game.state, 'fresh truck run');
  assert.ok(game.state.wheels.every(wheel => wheel.angle === 0), 'reset must clear wheel spin');

  const jeep = new GamePhysics();
  assert.ok(game.state.wheels[0].radius > jeep.state.wheels[0].radius, 'truck should have larger tyres');
  assert.ok(game.state.wheelbase > jeep.state.wheelbase, 'truck should have a longer wheelbase');
});

test('wheel telemetry references stay live through driving, landing and reconfiguration', () => {
  const game = new GamePhysics();
  const wheels = game.state.wheels, rear = wheels[0], front = wheels[1];
  const initialX = rear.x, initialRadius = rear.radius;
  game.state.y += 3;
  game.state.vy = -3;
  for (let frame = 0; frame < 3 * 120; frame++) {
    const state = game.update(1 / 120, { gas: 0.4 });
    assert.strictEqual(state.wheels, wheels, 'consumers must keep a live wheel array for this run');
    assert.strictEqual(state.wheels[0], rear, 'the rear telemetry reference must remain live');
    assert.strictEqual(state.wheels[1], front, 'the front telemetry reference must remain live');
    assertFiniteState(state, `retained telemetry at frame ${frame}`);
  }
  assert.ok(rear.x > initialX + 1, 'retained references must receive new positions');
  assert.equal(game.state.landingId, 1, 'the retained objects must cover an actual landing');
  game.configure({ parts: { tires: 'mud' } });
  game.update(0);
  assert.ok(rear.radius > initialRadius, 'a changed wheel size must reach retained telemetry');
  assert.equal(rear.radius, game.wheelRadius);
  assert.equal(front.radius, game.wheelRadius);
  assert.strictEqual(game.state.wheels, wheels);
  const retiredX = rear.x;
  game.reset({ vehicle: 'truck' });
  simulate(game, 1, { gas: 1 });
  assert.notStrictEqual(game.state.wheels, wheels, 'a new run must own independent telemetry');
  assert.equal(rear.x, retiredX, 'new runs must not mutate a previous run’s retained objects');
});

test('moon gravity, lighter vehicle and upgrades produce observable behavior changes', () => {
  const earth = new GamePhysics();
  const moon = new GamePhysics({ map: 'moon' });
  for (const game of [earth, moon]) game.state.y += 10;
  const earthY = earth.state.y, moonY = moon.state.y;
  simulate(earth, 0.5);
  simulate(moon, 0.5);
  assert.ok(moonY - moon.state.y < (earthY - earth.state.y) * 0.6, 'moon gravity should make falling slower');

  const base = new GamePhysics();
  const engine = new GamePhysics({ upgrades: { engine: 5 } });
  const buggy = new GamePhysics({ vehicle: 'buggy' });
  for (const game of [base, engine, buggy]) simulate(game, 6, { gas: 1 });
  assert.ok(engine.state.distance > base.state.distance * 1.1, 'engine upgrade should improve travel under throttle');
  assert.ok(buggy.state.distance > base.state.distance * 1.02, 'buggy should be observably quicker than the starter jeep');

  const soft = new GamePhysics();
  const upgraded = new GamePhysics({ upgrades: { suspension: 5 } });
  simulate(soft, 2);
  simulate(upgraded, 2);
  assert.ok(upgraded.state.wheels[0].compression < soft.state.wheels[0].compression, 'upgraded suspension should resist compression better');

  const standardTyres = new GamePhysics({ map: 'moon' });
  const betterTyres = new GamePhysics({ map: 'moon', upgrades: { tires: 5 } });
  simulate(standardTyres, 2, { gas: 1 });
  simulate(betterTyres, 2, { gas: 1 });
  assert.ok(betterTyres.state.distance > standardTyres.state.distance * 1.03, 'better tyres should improve traction when grip is limited');
});

test('a hard landing compresses progressively, settles, and emits exactly one touchdown event', () => {
  const game = new GamePhysics();
  const restingY = game.state.y;
  game.state.y += 6;
  game.state.vy = -3;
  let maxCompression = 0, minY = Infinity, maxReboundY = 0, touchdown = null;
  for (let frame = 0; frame < 4 * 240; frame++) {
    const s = game.update(1 / 240);
    maxCompression = Math.max(maxCompression, ...s.wheels.map(wheel => wheel.compression));
    minY = Math.min(minY, s.y);
    if (s.landingId) {
      touchdown ||= { impact: s.landingImpact, airtime: s.landingAirTime, time: s.landingTime };
      maxReboundY = Math.max(maxReboundY, s.y);
    }
    assert.equal(s.crashed, false, 'an upright hard touchdown must remain recoverable');
  }
  assert.ok(maxCompression > game.suspensionTravel * 0.8, 'the drop should exercise progressive bump stops');
  assert.ok(minY > game.wheelRadius, 'the chassis must not sink into the ground');
  assert.ok(maxReboundY < restingY + 0.16, 'rebound damping should prevent a second launch');
  assert.ok(Math.abs(game.state.y - restingY) < 0.02, 'the car must recover its ride height');
  assert.ok(game.state.speed < 0.04, 'the suspension must settle after the impact');
  assert.equal(game.state.landingId, 1, 'spring unloading must not generate extra landing events');
  assert.ok(touchdown.impact > 10 && touchdown.airtime > 0.5, 'landing telemetry should preserve the actual fall');
  assert.equal(game.state.landingQuality, 'hard');
  assert.equal(game.state.landingTime, touchdown.time, 'the event timestamp must persist after touchdown');
  game.reset();
  assert.equal(game.state.landingId, 0, 'a new run must clear touchdown events');
  assert.equal(game.state.landingImpact, 0);
});

test('air control tilts the chassis while the flight path remains ballistic', () => {
  const samples = [{}, { gas: 1 }, { brake: 1 }].map(input => {
    const game = new GamePhysics();
    game.state.y += 12;
    game.state.vx = 2;
    simulate(game, 0.5, input, 120);
    assert.equal(game.state.onGround, false);
    assert.ok(game.state.airHeight > 8, 'clearance telemetry should follow the airborne wheels');
    return game.state;
  });
  assert.ok(samples[1].angle > samples[0].angle + 0.1, 'throttle should raise the nose');
  assert.ok(samples[2].angle < samples[0].angle - 0.1, 'braking should lower the nose');
  for (const state of samples.slice(1)) {
    assert.ok(Math.abs(state.x - samples[0].x) < 1e-9, 'air control must not add horizontal traction');
    assert.ok(Math.abs(state.y - samples[0].y) < 1e-9, 'air control must not alter gravity');
  }
  assert.ok(Math.abs(samples[1].wheels[0].angle) > 0.5, 'driven wheels should keep rotating in flight');
});

test('a sloped touchdown moves the axle along the shock and keeps the tyre perpendicular to the road', () => {
  const game = new GamePhysics();
  game.reset({ x: 100 });
  game.state.y += 0.3;
  simulate(game, 0.24, {}, 240);
  const s = game.state;
  const contact = s.wheels.find(wheel => wheel.onGround && wheel.compression > 0.02);
  assert.ok(contact, 'fixture should put a compressed wheel on the slope');
  assert.ok(Math.abs(contact.normalX) > 0.2, 'fixture must exercise a slope');
  assert.ok(Math.abs(contact.contactY - game.height(contact.contactX)) < 0.03, 'the tyre contact patch must meet the road');
  const index = s.wheels.indexOf(contact), side = index ? 1 : -1;
  const nominalX = s.x + side * game.wheelbase * 0.5 * Math.cos(s.angle) + game.axleDrop * Math.sin(s.angle);
  assert.ok(Math.abs(contact.x - nominalX) > 0.005, 'a tilted suspension must move its wheel horizontally as it compresses');
  assert.ok(Math.abs(Math.hypot(contact.normalX, contact.normalY) - 1) < 1e-9);
});

test('takeoff and landing timing agree at 30, 60, 120, and 144 FPS', () => {
  const states = [30, 60, 120, 144].map(fps => {
    const game = new GamePhysics();
    game.state.y += 3;
    game.state.vy = -3;
    return { ...simulate(game, 3, {}, fps) };
  });
  for (const state of states.slice(1)) {
    for (const key of ['y', 'vy', 'angle', 'landingTime', 'landingImpact', 'landingAirTime']) {
      assert.ok(Math.abs(state[key] - states[0][key]) < 1e-8, `${key} should be independent of drawing frame rate`);
    }
    assert.equal(state.landingId, 1);
  }
});

function maximumSurfacePenetration(game) {
  const s = game.state, c = Math.cos(s.angle), sn = Math.sin(s.angle);
  let penetration = -Infinity;
  for (const point of game.bodyHull) {
    const x = s.x + point[0] * c - point[1] * sn;
    const y = s.y + point[0] * sn + point[1] * c;
    penetration = Math.max(penetration, terrainHeight(x, game.config.map, game.config.difficulty) - y);
  }
  for (const wheel of s.wheels) {
    penetration = Math.max(penetration, terrainHeight(wheel.x, game.config.map, game.config.difficulty) + wheel.radius - wheel.y);
  }
  return penetration;
}

test('wrecked chassis and tyres remain solid through rollover at every orientation', () => {
  assert.deepEqual(Object.keys(VEHICLE_HULLS).sort(), Object.keys(VEHICLE_TUNING).sort());
  for (const vehicle of Object.keys(VEHICLE_TUNING)) {
    for (const angle of [0, 0.8, Math.PI / 2, Math.PI, Math.PI * 1.5, Math.PI * 2 - 0.4]) {
      const game = new GamePhysics({ vehicle });
      game.reset({ x: 361 });
      game.state.y = game.height(game.state.x) + 0.7;
      game.state.angle = angle;
      game.state.time = 1;
      game.state.crashed = true;
      game.state.crashReason = 'rollover';
      for (let frame = 0; frame < 240; frame++) {
        game.update(1 / 240);
        assertFiniteState(game.state, `${vehicle} angle ${angle} frame ${frame}`);
        assert.ok(maximumSurfacePenetration(game) < 0.035, `${vehicle} angle ${angle} must not tunnel into terrain`);
      }
    }
  }
});

test('fast falls onto steep terrain stop at the actual wheel and hull surfaces', () => {
  for (const { id: map } of maps) {
    const game = new GamePhysics({ map, difficulty: 'extreme', vehicle: 'monster' });
    game.reset({ x: 361 });
    game.state.y += 18;
    game.state.vx = 20;
    game.state.vy = -26;
    game.state.angle = 0.9;
    for (let frame = 0; frame < 5 * 240; frame++) {
      game.update(1 / 240, { brake: 1 });
      assert.ok(maximumSurfacePenetration(game) < 0.04, `${map} fast fall must remain above every surface`);
      assert.ok(Number.isFinite(game.state.x) && Number.isFinite(game.state.y), `${map} fast fall must stay finite`);
    }
  }
});

test('a free flight skips the redundant contact pass, an impact still checks the corrected pose', t => {
  const game = new GamePhysics();
  const solve = t.mock.method(game, '_solveSolidContacts');
  game.state.y += 5;
  game.update(1 / 240);
  assert.equal(solve.mock.callCount(), 1);
  game.state.y = 0;
  game.state.vy = -10;
  game.update(1 / 240);
  assert.equal(solve.mock.callCount(), 3);
  assert.equal(solve.mock.calls[2].arguments[0], true);
  assert.ok(maximumSurfacePenetration(game) < 0.04);
});

test('new maps share exact collision and rendering surfaces with distinct contours', () => {
  const profiles = new Set();
  for (const { id: map } of maps) {
    profiles.add([50, 80, 120, 180, 530].map(x => terrainHeight(x, map).toFixed(5)).join(','));
    for (const difficulty of ['hard', 'extreme']) {
      for (const x of [12.2, 21, 37, 70, 180, 530]) {
        const epsilon = 0.0001;
        const derivative = (terrainHeight(x + epsilon, map, difficulty) - terrainHeight(x - epsilon, map, difficulty)) / (epsilon * 2);
        assert.ok(Math.abs(terrainSlope(x, map, difficulty) - derivative) < 0.00001, `${map} surface normals must match the visible ground`);
      }
    }
  }
  assert.equal(profiles.size, maps.length);
  assert.deepEqual(DEFAULT_PARTS, defaultParts(), 'new vehicle equipment defaults must match the save catalog');
});

test('new specialist tires, hybrid engine and handling upgrades change actual behavior', () => {
  const forestStock = new GamePhysics({ map: 'forest' });
  const forestMud = new GamePhysics({ map: 'forest', parts: { tires: 'mud' } });
  assert.ok(forestMud.grip > forestStock.grip * 1.3);
  const canyonRoad = new GamePhysics({ map: 'canyon', parts: { tires: 'road' } });
  const canyonRock = new GamePhysics({ map: 'canyon', parts: { tires: 'rock' } });
  assert.ok(canyonRock.grip > canyonRoad.grip * 1.4);
  const coastStock = new GamePhysics({ map: 'coast' });
  const coastRoad = new GamePhysics({ map: 'coast', parts: { tires: 'road' } });
  assert.ok(coastRoad.grip > coastStock.grip);
  assert.ok(coastRoad.maxSpeed > coastStock.maxSpeed);
  const stock = new GamePhysics();
  const hybrid = new GamePhysics({ parts: { engine: 'hybrid' } });
  simulate(stock, 2, { gas: 1 }); simulate(hybrid, 2, { gas: 1 });
  assert.ok(hybrid.state.distance > stock.state.distance * 1.05);
  const basic = new GamePhysics(), handling = new GamePhysics({ upgrades: { handling: 8 } });
  for (const game of [basic, handling]) { game.state.y += 12; simulate(game, 0.4, { gas: 1 }); }
  assert.ok(handling.state.angle > basic.state.angle * 1.3, 'handling should give stronger midair rotation');
  assert.equal(handling.state.x, basic.state.x, 'handling must preserve the ballistic flight path');
  assert.equal(handling.state.y, basic.state.y);
});

test('wheel contact reuse refreshes impact velocity and invalidates at a new pose or loadout', t => {
  const game = new GamePhysics({ map: 'alpine', x: 165 });
  const sample = t.mock.method(game, '_sample');
  const contact = game._wheelContact(0);
  const before = sample.mock.callCount();
  const s = game.state;
  s.vx = 4; s.vy = -3; s.angularVelocity = 7;
  assert.equal(game._wheelContact(0), contact);
  assert.equal(sample.mock.callCount(), before);
  const vx = s.vx - 7 * contact.ry, vy = s.vy + 7 * contact.rx;
  assert.equal(contact.normalVelocity, vx * contact.nx + vy * contact.ny);
  assert.equal(contact.tangentVelocity, vx * contact.ny - vy * contact.nx);
  s.angle += .03;
  game._wheelContact(0);
  const rotated = sample.mock.callCount();
  assert.ok(rotated > before);
  game.configure({ vehicle: 'monster', parts: { tires: 'mud' } });
  game._wheelContact(0);
  assert.ok(sample.mock.callCount() > rotated);
});

test('cached hull ceilings bound each track and cannot cross a map or difficulty change', () => {
  const game = new GamePhysics();
  for (const { id: map } of maps) {
    for (const difficulty of ['hard', 'extreme']) {
      game.configure({ map, difficulty });
      assert.ok(game._hullCells.every(Number.isNaN));
      for (let x = -5; x <= 900; x += 3.125) {
        game.state.x = x; game.state.y = 80;
        game._solveSolidContacts(true);
        for (let index = 0; index < game._hullCells.length; index++) {
          const cell = game._hullCells[index];
          if (!Number.isFinite(cell) || Math.abs(x - cell / 8) > 3) continue;
          const ceiling = game._hullCeilings[index];
          for (const fraction of [0, .25, .5, .75, 1]) {
            const wx = (cell + fraction) / 8;
            assert.ok(terrainHeight(wx, map, difficulty) + .008 <= ceiling);
          }
        }
      }
    }
  }
});
