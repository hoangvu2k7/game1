import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaClient, interpolateState, selectArenaSpectator } from '../arena-client.js';
import { formatRaceTime } from '../arena-ui.js';

test('the race clock counts up through the old time limit, minutes and hours', () => {
  assert.equal(formatRaceTime(0), '00:00');
  assert.equal(formatRaceTime(59.99), '00:59');
  assert.equal(formatRaceTime(90), '01:30');
  assert.equal(formatRaceTime(3599.99), '59:59');
  assert.equal(formatRaceTime(3661.5), '1:01:01');
});

const racer = (id, distance = 0, status = 'racing', extras = {}) => ({
  id, distance, status, connected: true, state: { x: distance + 12, y: 2, distance }, ...extras,
});

test('vehicle and wheel interpolation follows fractional positions without changing snapshots', () => {
  const previous = { x: 10, y: 2, angle: 0.2, onGround: false, wheels: [{ x: 9, y: 1, angle: 2, onGround: false }] };
  const current = { x: 18, y: 6, angle: 0.6, onGround: true, landingId: 1, wheels: [{ x: 17, y: 5, angle: 6, onGround: true }] };
  const original = structuredClone({ previous, current });
  const first = interpolateState(previous, current, 0.25);
  const second = interpolateState(previous, current, 0.75);
  assert.equal(first.x, 12);
  assert.equal(first.y, 3);
  assert.ok(Math.abs(first.angle - 0.3) < 1e-12);
  assert.equal(first.onGround, true, 'discrete values should follow the current simulation state');
  assert.equal(first.landingId, 1);
  assert.deepEqual(first.wheels[0], { x: 11, y: 2, angle: 3, onGround: true });
  assert.equal(second.x, 16);
  assert.notStrictEqual(first, second);
  assert.notStrictEqual(first.wheels, second.wheels);
  assert.notStrictEqual(first.wheels[0], second.wheels[0]);
  assert.deepEqual({ previous, current }, original);
});

test('an independent interpolation buffer keeps stable references and current discrete state', () => {
  const previous = { x: 4, crashed: false, wheels: [{ x: 3, angle: 1 }, { x: 5, angle: 2 }] };
  const current = { x: 8, crashed: true, wheels: [{ x: 7, angle: 5 }, { x: 9, angle: 6 }] };
  const output = { retiredFlag: true, wheels: [{ retiredFlag: true }, {}] };
  const wheels = output.wheels, rear = wheels[0], front = wheels[1];
  assert.strictEqual(interpolateState(previous, current, 0.5, output), output);
  assert.strictEqual(output.wheels, wheels);
  assert.strictEqual(output.wheels[0], rear);
  assert.strictEqual(output.wheels[1], front);
  assert.equal(output.x, 6);
  assert.equal(output.crashed, true);
  assert.deepEqual(rear, { x: 5, angle: 3 });
  assert.equal('retiredFlag' in output, false, 'removed properties must not survive in a recycled state');
  interpolateState(previous, current, 0.75, output);
  assert.strictEqual(output.wheels[0], rear);
  assert.strictEqual(output.wheels[1], front);
  assert.equal(output.x, 7);
  assert.equal(rear.x, 6);
  assert.equal(front.angle, 5);
  assert.equal(previous.x, 4);
  assert.equal(current.wheels[0].x, 7);
});

test('interpolation can capture a first state and protects aliased output wheels', () => {
  const current = { x: 8, wheels: [{ x: 7, angle: 5 }] };
  const captured = interpolateState(null, current, 1, {});
  assert.deepEqual(captured, current);
  assert.notStrictEqual(captured, current);
  assert.notStrictEqual(captured.wheels, current.wheels);
  assert.notStrictEqual(captured.wheels[0], current.wheels[0]);
  const original = structuredClone(current);
  const previous = { x: 4, wheels: [{ x: 3, angle: 1 }] };
  for (const output of [current, previous, { ...current }, { wheels: [...current.wheels] }]) {
    const interpolated = interpolateState(previous, current, 0.5, output);
    assert.equal(interpolated.x, 6);
    assert.equal(interpolated.wheels[0].x, 5);
    assert.notStrictEqual(interpolated.wheels, current.wheels);
    assert.notStrictEqual(interpolated.wheels[0], current.wheels[0]);
  }
  assert.deepEqual(current, original);
  assert.equal(previous.x, 4);
  assert.equal(previous.wheels[0].x, 3);
  assert.strictEqual(interpolateState(null, current, 1), current, 'the existing missing-snapshot API should keep its behavior');
});

test('stopped racers automatically watch the leading live opponent', () => {
  for (const status of ['crashed', 'fuel', 'finished', 'timeout', 'disconnected', 'left', 'dnf']) {
    const players = [racer('self', 100, status), racer('behind', 40), racer('leader', 80), racer('done', 300, 'finished')];
    assert.equal(selectArenaSpectator(players, 'self')?.id, 'leader', status);
    assert.deepEqual(players.map(player => player.id), ['self', 'behind', 'leader', 'done'], 'selection must preserve room order');
  }
});

test('spectator selection stays with a chosen racer and cycles in room order with wraparound', () => {
  const players = [racer('self', 10, 'crashed'), racer('a', 20), racer('b', 60), racer('c', 40)];
  assert.equal(selectArenaSpectator(players, 'self', 'a')?.id, 'a', 'a new leader must not steal the selected camera');
  assert.equal(selectArenaSpectator(players, 'self', 'a', 1)?.id, 'b');
  assert.equal(selectArenaSpectator(players, 'self', 'c', 1)?.id, 'a');
  assert.equal(selectArenaSpectator(players, 'self', 'a', -1)?.id, 'c');
  assert.equal(selectArenaSpectator(players, 'self', 'b', -1)?.id, 'a');
});

test('a spectator switches to another live racer when the watched racer stops or leaves', () => {
  for (const replacement of [racer('chosen', 90, 'crashed'), racer('chosen', 90, 'finished'), racer('chosen', 90, 'racing', { connected: false })]) {
    const players = [racer('self', 10, 'fuel'), replacement, racer('next', 50)];
    assert.equal(selectArenaSpectator(players, 'self', 'chosen')?.id, 'next');
  }
  const remaining = [racer('self', 10, 'fuel'), racer('next', 50)];
  assert.equal(selectArenaSpectator(remaining, 'self', 'chosen')?.id, 'next');
  assert.equal(selectArenaSpectator(remaining, 'self', 'next', -1)?.id, 'next');
  assert.equal(selectArenaSpectator(remaining, 'self', 'next', 1)?.id, 'next');
});

test('active racers and rematches never enter spectator mode', () => {
  for (const status of ['racing', 'waiting']) {
    assert.equal(selectArenaSpectator([racer('self', 0, status), racer('rival', 80)], 'self', 'rival'), null);
  }
  assert.equal(selectArenaSpectator([racer('rival', 80)], 'missing'), null);
  assert.equal(selectArenaSpectator(null, 'self'), null);
  assert.equal(selectArenaSpectator([], 'self'), null);
});

test('spectators ignore missing or invalid states and stop watching when no live racers remain', () => {
  const self = racer('self', 20, 'crashed');
  const invalid = [racer('missing', 100, 'racing', { state: null }), racer('bad', 200, 'racing', { state: { x: NaN, y: 1 } })];
  assert.equal(selectArenaSpectator([self, ...invalid, racer('valid', 40)], 'self')?.id, 'valid');
  assert.equal(selectArenaSpectator([self, ...invalid, racer('done', 300, 'finished')], 'self', 'done'), null);
  const tied = [self, racer('first', 30), racer('second', 30)];
  assert.equal(selectArenaSpectator(tied, 'self')?.id, 'first', 'ties follow the stable room order');
});

test('arena rendering reuses only its own buffers across snapshots and roster changes', () => {
  const client = new ArenaClient(() => {});
  const frame = (time, x) => ({ receivedAt: time, players: [
    { id: 'driver', status: 'racing', state: { x, wheels: [{ x: x - 1 }, { x: x + 1 }] } },
    { id: 'rival', status: 'finished', state: { x: 123, wheels: [] } },
  ] });
  client.snapshots = [frame(100, 10), frame(200, 20)];
  const before = structuredClone(client.snapshots);
  const buffer = client.sample(230, [...client.snapshots[1].players]);
  const driver = buffer[0], state = driver.state, wheel = state.wheels[0];
  assert.equal(state.x, 14);
  assert.notEqual(driver, client.snapshots[1].players[0]);
  const independent = client.sample(230);
  assert.equal(client.sample(250, buffer), buffer);
  assert.equal(buffer[0], driver);
  assert.equal(driver.state, state);
  assert.equal(state.wheels[0], wheel);
  assert.equal(wheel.x, 15);
  assert.equal(independent[0].state.x, 14);
  assert.deepEqual(client.snapshots, before);
  client.snapshots[1].players.shift();
  client.sample(275, buffer);
  assert.equal(buffer.length, 1);
  assert.equal(buffer[0].id, 'rival');
  assert.equal(buffer[0].state.x, 123);
  client.snapshots = [];
  assert.equal(client.sample(280, buffer).length, 0);
});
