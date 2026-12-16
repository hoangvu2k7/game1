import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import { arenaVehicles, arenaLoadout, garageLoadout, normalizeSave } from '../catalog.js';
import { GamePhysics } from '../physics.js';
import { loadoutEffects } from '../gameplay.js';
const require = createRequire(import.meta.url);
const { WebSocket } = require('ws');
const { createGameServer } = require('../server.cjs');

function listen(server) { return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port))); }
function nextMessage(socket, predicate = () => true, timeout = 2000) {
  const queued = socket.__messages.findIndex(predicate);
  if (queued >= 0) return Promise.resolve(socket.__messages.splice(queued, 1)[0]);
  return new Promise((resolve, reject) => {
    const waiter = { predicate, resolve: message => { clearTimeout(timer); resolve(message); } };
    const timer = setTimeout(() => {
      socket.__waiters.splice(socket.__waiters.indexOf(waiter), 1);
      reject(new Error('message timeout'));
    }, timeout);
    socket.__waiters.push(waiter);
  });
}
async function connect(url) {
  const socket = new WebSocket(url);
  socket.__messages = [];
  socket.__waiters = [];
  socket.on('message', data => {
    let message; try { message = JSON.parse(data.toString()); } catch { return; }
    const index = socket.__waiters.findIndex(waiter => waiter.predicate(message));
    if (index >= 0) socket.__waiters.splice(index, 1)[0].resolve(message);
    else socket.__messages.push(message);
  });
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  const welcome = await nextMessage(socket, message => message.type === 'welcome');
  return { socket, welcome };
}
function send(socket, type, data = {}) { socket.send(JSON.stringify({ type, ...data })); }

// Drive the actual race loop and physics in simulated time, without waiting
// minutes for long races. Leave WebSocket I/O and connection timers alone.
function raceClock(t) {
  let tick, now = 0;
  const interval = globalThis.setInterval;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(globalThis, 'setInterval', (callback, delay, ...args) => {
    if (delay !== 1000 / 60) return interval(callback, delay, ...args);
    tick = callback;
    return { unref() {} };
  });
  return async seconds => {
    for (let step = 0; step < seconds * 10; step++) {
      now += 100;
      tick();
      if (step % 10 === 9) await new Promise(resolve => setImmediate(resolve));
    }
  };
}

async function holdGas(client) {
  send(client.socket, 'input', { gas: 1, brake: 0, boost: 1 });
  // Wait until the server has processed this input before advancing time.
  send(client.socket, 'ping');
  await nextMessage(client.socket, message => message.type === 'pong');
}

test('arena serves health safely and blocks private source files', async t => {
  const app = await createGameServer({ arena: { maxRooms: 2 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const get = path => new Promise(resolve => http.get({ hostname: '127.0.0.1', port, path }, response => { let body = ''; response.on('data', chunk => { body += chunk; }); response.on('end', () => resolve({ status: response.statusCode, body })); }));
  const health = await get('/healthz');
  assert.equal(health.status, 200); assert.equal(JSON.parse(health.body).status, 'ok');
  assert.equal((await get('/arena-server.cjs')).status, 404);
});

test('two clients create, join, ready and start a server-authoritative room', async t => {
  const app = await createGameServer({ arena: { countdownMs: 100, inputTimeoutMs: 100 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const one = await connect(url); const two = await connect(url);
  send(one.socket, 'create', { name: 'Host', map: 'desert', difficulty: 'extreme' });
  const hostRoom = await nextMessage(one.socket, message => message.type === 'room' && message.room?.code);
  assert.equal(hostRoom.room.players.length, 1); assert.equal(hostRoom.room.map, 'desert'); assert.equal(hostRoom.room.distance, 300);
  send(two.socket, 'join', { code: hostRoom.room.code, name: 'Rival' });
  await nextMessage(one.socket, message => message.type === 'room' && message.room?.players.length === 2);
  await nextMessage(two.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(two.socket, 'ready', { ready: true });
  await nextMessage(one.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(one.socket, 'start');
  const countdown = await nextMessage(one.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  assert.equal(countdown.players.length, 2); assert.ok(countdown.players.every(player => player.state?.wheels?.length === 2));
  const racing = await nextMessage(one.socket, message => (message.type === 'room' && message.room?.status === 'racing') || (message.type === 'snapshot' && message.status === 'racing'), 1500);
  assert.equal(racing.type === 'room' ? racing.room.distance : racing.distance, 300);
  send(one.socket, 'input', { gas: 1, brake: 0, boost: 1 });
  const snapshot = await nextMessage(one.socket, message => message.type === 'snapshot' && message.status === 'racing', 1500);
  assert.ok(snapshot.players[0].state.x >= 6); assert.ok(snapshot.serverTime > 0);
});

test('every arena model uses its fixed maximum loadout and Nitro cooling on the server', async t => {
  const app = await createGameServer({ arena: { countdownMs: 150, inputTimeoutMs: 5000 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const clients = [];
  for (const vehicle of arenaVehicles) clients.push({ ...await connect(`ws://127.0.0.1:${port}/arena`), vehicle: vehicle.id });
  const host = clients[0];
  // A local save or injected payload cannot replace the arena's equipment.
  const tampered = { garage: garageLoadout(normalizeSave({ vehicle: 'truck', unlocked: ['truck'] })),
    upgrades: { engine: 0, suspension: 0, tires: 0, cooling: 0 }, parts: { engine: 'racing', boost: 'none' } };
  send(host.socket, 'create', { vehicle: host.vehicle, map: 'coast', distance: 10000, ...tampered });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  assert.equal(room.vehicleMode, 'max');
  assert.equal(room.loadouts, undefined);
  for (const client of clients.slice(1)) {
    send(client.socket, 'join', { code: room.code, vehicleMode: 'garage', vehicle: client.vehicle, ...tampered });
    await nextMessage(client.socket, message => message.type === 'room' && message.room?.players.some(player => player.id === client.welcome.id));
    send(client.socket, 'ready', { ready: true });
  }
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === clients.length && message.room.players.every(player => player.ready));
  send(host.socket, 'start', tampered);
  const countdown = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  for (const client of clients) {
    const player = countdown.players.find(player => player.id === client.welcome.id);
    const expected = new GamePhysics({ map: 'coast', ...arenaLoadout(client.vehicle) });
    assert.equal(player.vehicle, client.vehicle);
    assert.equal(player.state.wheelbase, expected.state.wheelbase);
    assert.equal(player.state.wheelRadius, expected.state.wheelRadius);
    assert.equal(player.state.y, expected.state.y, 'maximum suspension must determine the starting stance');
    send(client.socket, 'input', { gas: 1, brake: 0, boost: 1 });
  }
  const snapshot = await nextMessage(host.socket, message => message.type === 'snapshot' && message.players.every(player => player.state?.time >= 0.5), 2000);
  for (const client of clients) {
    const player = snapshot.players.find(player => player.id === client.welcome.id);
    const loadout = arenaLoadout(client.vehicle);
    const expected = new GamePhysics({ map: 'coast', ...loadout });
    for (let step = 0; step < Math.round(player.state.time * 240); step++) expected.update(1 / 240, { gas: 1, brake: 0, boost: 1 });
    for (const key of ['x', 'y', 'vx', 'vy', 'angle']) assert.ok(Math.abs(player.state[key] - expected.state[key]) < 1e-8, `${client.vehicle}: server ${key} must follow its maximum loadout`);
    assert.equal(player.state.boosting, true, 'Nitro remains equipped regardless of client payload');
    const effects = loadoutEffects(loadout.parts, loadout.upgrades);
    assert.ok(Math.abs(player.nitro - (100 - player.state.time * effects.nitroDrain)) < 0.15, 'maximum cooling controls Nitro consumption');
    assert.equal(snapshot.standings.find(entry => entry.id === player.id).vehicle, client.vehicle);
  }
  for (const client of clients) send(client.socket, 'input', { gas: 0, brake: 0, boost: 0 });
  const recoveryStart = await nextMessage(host.socket, message => message.type === 'snapshot' && message.players.every(player => player.state?.time >= snapshot.players.find(before => before.id === player.id).state.time + 0.1), 1500);
  const recovering = await nextMessage(host.socket, message => message.type === 'snapshot' && message.players.every(player => player.state?.time >= recoveryStart.players.find(before => before.id === player.id).state.time + 0.3), 1500);
  for (const player of recovering.players) {
    const before = recoveryStart.players.find(candidate => candidate.id === player.id);
    const afterInputTime = player.state.time - before.state.time;
    const expectedRecovery = loadoutEffects(arenaLoadout(player.vehicle).parts, arenaLoadout(player.vehicle).upgrades).nitroRecovery;
    assert.ok(Math.abs(player.nitro - Math.min(100, before.nitro + afterInputTime * expectedRecovery)) < 0.2, 'maximum cooling controls Nitro recovery');
  }
});

test('a Dune Buggy wedged on its roof on the coast crashes while the rival keeps racing', async t => {
  const reset = GamePhysics.prototype.reset;
  t.mock.method(GamePhysics.prototype, 'reset', function (options) {
    const state = reset.call(this, options);
    if (this.config.vehicle === 'buggy') {
      // Let real contacts settle the car near -132° and run through most of
      // its recovery window before handing the simulation back to the server.
      Object.assign(state, { y: 1.5, angle: -128 * Math.PI / 180 });
      for (let i = 0; i < 4.75 * 60; i++) this.update(1 / 60);
    }
    return state;
  });
  const app = await createGameServer({ arena: { countdownMs: 30 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url), rival = await connect(url);
  send(host.socket, 'create', { vehicle: 'buggy', map: 'coast' });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  send(rival.socket, 'join', { code: room.code });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'start');
  const buggy = message => message.players.find(player => player.id === host.welcome.id);
  const start = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  const tilt = Math.abs(buggy(start).state.angle) * 180 / Math.PI;
  assert.ok(tilt > 120 && tilt < 135, 'the buggy rests just outside the old rollover threshold');
  assert.equal(buggy(start).state.crashed, false, 'the initial impact must remain recoverable');
  const snapshot = await nextMessage(rival.socket, message => message.type === 'snapshot' && buggy(message).status === 'crashed');
  const { stuckTime } = buggy(snapshot).state;
  assert.ok(stuckTime >= 5 && stuckTime < 5.15, 'the server must allow five seconds for recovery, plus at most one server tick');
  assert.equal(buggy(snapshot).state.crashReason, 'rollover');
  assert.equal(buggy(snapshot).finishTime, null);
  assert.equal(snapshot.status, 'racing');
  assert.equal(snapshot.players.find(player => player.id === rival.welcome.id).status, 'racing');
});

test('arena validates model choices, resets readiness on change and preserves choices across resume and rematch', async t => {
  const advance = raceClock(t);
  const app = await createGameServer({ arena: { countdownMs: 0, inputTimeoutMs: 5000 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url);
  let rival = await connect(url);
  for (const vehicle of ['monster', 'tecnica', 'sto', 'revuelto', 'urus', 'aventador', 'countach', '', null, {}, ['jeep']]) {
    send(host.socket, 'create', { vehicle });
    assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'BAD_VEHICLE');
  }
  send(host.socket, 'create', { distance: 50 });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  assert.equal(room.players[0].vehicle, 'jeep', 'older clients keep the default model');
  send(rival.socket, 'join', { code: room.code, vehicle: 'monster' });
  assert.equal((await nextMessage(rival.socket, message => message.type === 'error')).code, 'BAD_VEHICLE');
  send(rival.socket, 'join', { code: room.code, vehicle: 'buggy' });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  await nextMessage(rival.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(rival.socket, 'vehicle', { vehicle: 'buggy' });
  assert.ok((await nextMessage(rival.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready))).room.players.every(player => player.ready), 'saving the same model preserves readiness');
  send(rival.socket, 'vehicle', { vehicle: 'hotrod' });
  const changed = await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.some(player => player.vehicle === 'hotrod'));
  assert.equal(changed.room.players.find(player => player.id === rival.welcome.id).ready, false);
  send(host.socket, 'vehicle', { vehicle: 'rally' });
  const hostChanged = await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.some(player => player.vehicle === 'rally'));
  assert.equal(hostChanged.room.players.find(player => player.id === host.welcome.id).ready, true);
  send(rival.socket, 'vehicle', { vehicle: 'monster' });
  assert.equal((await nextMessage(rival.socket, message => message.type === 'error')).code, 'BAD_VEHICLE');
  const token = rival.welcome.token, rivalId = rival.welcome.id;
  await new Promise(resolve => { rival.socket.once('close', resolve); rival.socket.close(); });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.some(player => player.id === rivalId && !player.connected));
  rival = await connect(url);
  send(rival.socket, 'resume', { token });
  const resumedWelcome = await nextMessage(rival.socket, message => message.type === 'welcome');
  assert.equal(resumedWelcome.id, rivalId);
  const resumed = await nextMessage(rival.socket, message => message.type === 'room' && message.room?.players.some(player => player.id === rivalId && player.connected));
  assert.equal(resumed.room.players.find(player => player.id === rivalId).vehicle, 'hotrod');
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready && player.connected));
  send(host.socket, 'start');
  await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  send(host.socket, 'vehicle', { vehicle: 'jeep' });
  assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'NOT_LOBBY');
  await advance(.1);
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'racing');
  send(rival.socket, 'vehicle', { vehicle: 'jeep' });
  assert.equal((await nextMessage(rival.socket, message => message.type === 'error')).code, 'NOT_LOBBY');
  await Promise.all([holdGas(host), holdGas(rival)]);
  await advance(10);
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'finished');
  send(host.socket, 'vehicle', { vehicle: 'jeep' });
  assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'NOT_LOBBY');
  send(host.socket, 'rematch');
  const rematch = await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'lobby');
  assert.equal(rematch.room.players.find(player => player.id === host.welcome.id).vehicle, 'rally');
  assert.equal(rematch.room.players.find(player => player.id === rivalId).vehicle, 'hotrod');
  assert.equal(rematch.room.players.find(player => player.id === rivalId).ready, false);
});

test('garage rules follow the host, use each real build on street, and survive reconnect and rematch', async t => {
  const advance = raceClock(t);
  const app = await createGameServer({ arena: { countdownMs: 0, inputTimeoutMs: 5000 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url);
  let guest = await connect(url);
  const hostId = host.welcome.id, guestId = guest.welcome.id;
  const formula = garageLoadout(normalizeSave({ vehicle: 'formula', unlocked: ['formula'],
    upgrades: { formula: { engine: 5, cooling: 3, turbo: 4 } },
    ownedParts: { formula: ['engine:racing', 'tires:road', 'boost:pulse', 'protection:rollcage'] },
    parts: { formula: { engine: 'racing', tires: 'road', boost: 'pulse', protection: 'rollcage' } },
    ownedStyles: { formula: ['paint:yellow', 'rims:sport'] }, styles: { formula: { paint: '#e4b33b', rims: 'sport' } } }));
  const truck = garageLoadout(normalizeSave({ vehicle: 'truck', unlocked: ['truck'], upgrades: { truck: { engine: 2 } } }));
  const jeep = garageLoadout(normalizeSave());
  const error = client => nextMessage(client.socket, message => message.type === 'error');
  const update = (client, predicate) => nextMessage(client.socket, message => message.type === 'room' && predicate(message.room));
  send(host.socket, 'create', { vehicleMode: 'other' });
  assert.equal((await error(host)).code, 'BAD_MODE');
  send(host.socket, 'create', { vehicleMode: 'garage', garage: { ...formula, upgrades: { ...formula.upgrades, engine: 9 } } });
  assert.equal((await error(host)).code, 'BAD_LOADOUT');
  send(host.socket, 'create', { vehicleMode: 'garage', garage: formula, map: 'street', distance: 500, difficulty: 'extreme' });
  const { room } = await update(host, room => room?.code);
  assert.equal(room.vehicleMode, 'garage');
  assert.equal(room.map, 'street');
  assert.deepEqual(room.loadouts[hostId], formula);
  send(guest.socket, 'join', { code: room.code, vehicleMode: 'max', vehicle: 'jeep' });
  assert.equal((await error(guest)).code, 'BAD_LOADOUT');
  send(guest.socket, 'join', { code: room.code, vehicle: 'rally', garage: jeep });
  const joined = await update(host, room => room.players.length === 2);
  assert.equal(joined.room.players[1].vehicle, 'jeep');
  send(guest.socket, 'ready', { ready: true });
  await update(host, room => room.players.length === 2 && room.players.every(p => p.ready));
  send(guest.socket, 'vehicle', { garage: { ...truck, parts: { ...truck.parts, boost: 'unknown' } } });
  assert.equal((await error(guest)).code, 'BAD_LOADOUT');
  send(guest.socket, 'vehicle', { garage: truck });
  const changed = await update(host, room => room.players[1]?.vehicle === 'truck');
  assert.equal(changed.room.players[1].ready, false);
  assert.deepEqual(changed.room.loadouts[guestId], truck);
  const token = guest.welcome.token;
  await new Promise(resolve => { guest.socket.once('close', resolve); guest.socket.close(); });
  await update(host, room => room.players[1]?.connected === false);
  guest = await connect(url);
  send(guest.socket, 'resume', { token });
  const resumed = await update(guest, room => room.players[1]?.connected);
  assert.deepEqual(resumed.room.loadouts, { [hostId]: formula, [guestId]: truck });
  await update(host, room => room.players[1]?.connected && room.players[1]?.vehicle === 'truck');
  send(guest.socket, 'ready', { ready: true });
  await update(host, room => room.players[1]?.ready);
  send(host.socket, 'start');
  const countdown = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  assert.equal(countdown.distance, 500);
  assert.equal(countdown.loadouts, undefined, 'do not resend all builds in each position update');
  const controls = { gas: 1, brake: 0, boost: 1 };
  await Promise.all([holdGas(host), holdGas(guest)]);
  send(host.socket, 'vehicle', { garage: jeep });
  assert.equal((await error(host)).code, 'NOT_LOBBY');
  await advance(.3);
  const race = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'racing' && message.players[0].state.time >= .25);
  for (const [index, build] of [formula, truck].entries()) {
    const racer = race.players[index];
    const expected = new GamePhysics({ map: 'street', difficulty: 'extreme', ...build });
    for (let i = 0; i < Math.round(racer.state.time * 240); i++) expected.update(1 / 240, controls);
    assert.equal(racer.vehicle, build.vehicle);
    assert.equal(racer.fuel, 100);
    assert.equal(racer.state.x, expected.state.x);
    assert.equal(racer.state.vx, expected.state.vx);
    assert.equal(racer.state.wheelRadius, expected.state.wheelRadius);
    assert.equal(racer.state.maxSpeed, expected.maxSpeed);
    assert.equal(racer.state.throttle, 1);
    assert.equal(racer.state.boosting, index === 0);
  }
  const effects = loadoutEffects(formula.parts, formula.upgrades);
  assert.ok(Math.abs(race.players[0].nitro - (100 - race.players[0].state.time * effects.nitroDrain)) < .15);
  assert.equal(race.players[0].recoveries, 1);
  assert.equal(race.players[1].nitro, 0);
  assert.equal(race.players[1].recoveries, 0);
  await advance(40);
  await update(host, room => room.status === 'finished');
  send(host.socket, 'rematch');
  const next = await update(host, room => room.status === 'lobby');
  assert.equal(next.room.players[1].ready, false);
  assert.equal(next.room.players[1].vehicle, 'truck');
  assert.equal(next.room.players[1].connected, true);
  assert.deepEqual(next.room.loadouts, resumed.room.loadouts);
  assert.equal(next.room.vehicleMode, 'garage');
});

test('only the host can configure a valid distance, and every race starts with five seconds to prepare', async t => {
  const app = await createGameServer();
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url), rival = await connect(url);
  for (const distance of [49, 10001, 300.5, '300', null]) {
    send(host.socket, 'create', { distance });
    assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'BAD_DISTANCE');
  }
  send(host.socket, 'create', { name: 'Chủ phòng' });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  assert.equal(room.distance, 300);
  send(rival.socket, 'join', { code: room.code, name: 'Đối thủ' });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  await nextMessage(rival.socket, message => message.type === 'room' && message.room?.players.length === 2);

  send(rival.socket, 'configure', { distance: 50 });
  assert.equal((await nextMessage(rival.socket, message => message.type === 'error')).code, 'HOST_ONLY');
  for (const distance of [49, 10001, 50.5, '500', null]) {
    send(host.socket, 'configure', { distance });
    assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'BAD_DISTANCE');
  }
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  await nextMessage(rival.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'configure', { distance: 300 });
  const unchanged = await nextMessage(host.socket, message => message.type === 'room');
  assert.ok(unchanged.room.players.every(player => player.ready), 'saving the same distance preserves readiness');

  for (const distance of [50, 10000]) {
    send(host.socket, 'configure', { distance });
    for (const client of [host, rival]) {
      const configured = await nextMessage(client.socket, message => message.type === 'room' && message.room?.distance === distance);
      assert.equal(configured.room.players.find(player => player.id === rival.welcome.id).ready, false);
      assert.equal(configured.room.players.find(player => player.id === host.welcome.id).ready, true);
    }
  }
  send(host.socket, 'start');
  assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'NOT_READY');
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.distance === 10000 && message.room.players.every(player => player.ready));
  send(host.socket, 'start');
  const countdown = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  assert.equal(countdown.distance, 10000);
  assert.ok(countdown.startAt - countdown.serverTime <= 5000);
  assert.ok(countdown.startAt - countdown.serverTime >= 4800, 'default countdown gives a full five-second preparation window');
  assert.ok(countdown.players.every(player => player.state.distance === 0 && player.status === 'waiting'));
  send(host.socket, 'configure', { distance: 500 });
  assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'NOT_LOBBY');
});

test('configured finish distance controls race results and can change for the next round', async t => {
  const app = await createGameServer({ arena: { countdownMs: 30, inputTimeoutMs: 500 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url), rival = await connect(url);
  send(host.socket, 'create', { name: 'Host', distance: 50 });
  const created = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  assert.equal(created.room.distance, 50);
  send(rival.socket, 'join', { name: 'Rival', code: created.room.code });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'start');
  await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'racing');
  send(host.socket, 'configure', { distance: 500 });
  assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'NOT_LOBBY');
  const drive = () => {
    send(host.socket, 'input', { gas: 1, brake: 0, boost: 1 });
    send(rival.socket, 'input', { gas: 1, brake: 0, boost: 1 });
  };
  drive();
  const inputTimer = setInterval(drive, 100);
  t.after(() => clearInterval(inputTimer));
  const crossing = await nextMessage(host.socket, message => message.type === 'snapshot' && message.players.every(player => player.status === 'finished'), 9000);
  assert.equal(crossing.status, 'racing', 'the last finisher must be visible driving through the finish before results open');
  assert.ok(crossing.players.every(player => player.distance >= 50 && player.distance < 55));
  const finished = await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'finished', 3000);
  clearInterval(inputTimer);
  assert.equal(finished.room.distance, 50);
  assert.ok(finished.room.players.every(player => player.status === 'finished' && player.distance > 55));
  assert.ok(finished.room.players.every(player => player.finishTime > 0 && player.finishTime < 10));
  for (const player of finished.room.players) assert.equal(player.finishTime, crossing.players.find(racer => racer.id === player.id).finishTime);

  send(host.socket, 'rematch');
  const rematch = await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'lobby');
  assert.equal(rematch.room.distance, 50);
  assert.equal(rematch.room.players.find(player => player.id === rival.welcome.id).ready, false);
  send(host.socket, 'configure', { distance: 750 });
  for (const client of [host, rival]) {
    const configured = await nextMessage(client.socket, message => message.type === 'room' && message.room?.status === 'lobby' && message.room.distance === 750);
    assert.ok(configured.room.players.every(player => player.distance === 0));
  }
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.distance === 750 && message.room.players.every(player => player.ready));
  send(host.socket, 'start');
  const nextRound = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown' && message.distance === 750);
  assert.ok(nextRound.players.every(player => player.state.distance === 0 && player.status === 'waiting'));
});

test('finished cars coast without controls while rivals race, then stop after a bounded rollout', async t => {
  const app = await createGameServer({ arena: { countdownMs: 30, inputTimeoutMs: 500 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url), rival = await connect(url);
  send(host.socket, 'create', { name: 'Host', distance: 50 });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  send(rival.socket, 'join', { name: 'Waiting rival', code: room.code });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'start');
  await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'racing');
  const drive = () => send(host.socket, 'input', { gas: 1, brake: 0, boost: 1 });
  drive();
  const inputTimer = setInterval(drive, 100);
  t.after(() => clearInterval(inputTimer));
  const own = message => message.players?.find(player => player.id === host.welcome.id);
  const crossing = await nextMessage(host.socket, message => message.type === 'snapshot' && own(message)?.status === 'finished', 7000);
  clearInterval(inputTimer);
  assert.equal(crossing.status, 'racing');
  assert.equal(crossing.players.find(player => player.id === rival.welcome.id).status, 'racing');
  const finisher = own(crossing);
  // A client that keeps sending acceleration and Nitro cannot control its finished car.
  send(host.socket, 'input', { gas: 1, brake: 1, boost: 1 });
  const rolling = await nextMessage(host.socket, message => message.type === 'snapshot' && own(message)?.state.time >= finisher.state.time + 0.7, 1500);
  assert.ok(own(rolling).state.x > finisher.state.x + 1, 'the car must continue beyond the flag instead of freezing at the crossing');
  assert.equal(own(rolling).state.boosting, false);
  assert.equal(own(rolling).nitro, finisher.nitro, 'ignored Nitro inputs must not consume fuel after finishing');
  assert.equal(own(rolling).finishTime, finisher.finishTime);
  const stopped = await nextMessage(host.socket, message => message.type === 'snapshot' && message.serverTime >= crossing.serverTime + 2200, 2500);
  const later = await nextMessage(host.socket, message => message.type === 'snapshot' && message.serverTime >= stopped.serverTime + 250, 1000);
  assert.equal(own(later).state.time, own(stopped).state.time, 'rollout must not simulate forever while waiting for another racer');
  assert.equal(own(later).status, 'finished');
  assert.equal(own(later).finishTime, finisher.finishTime);
  assert.equal(later.status, 'racing', 'a waiting rival must keep the race open');
  send(rival.socket, 'leave');
  const finished = await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'finished');
  assert.equal(finished.room.standings[0].id, host.welcome.id);
  assert.equal(finished.room.standings[0].finishTime, finisher.finishTime);
});

test('garage track cars finishing in the same server tick are ranked by the crossing instant', async t => {
  const advance = raceClock(t);
  const app = await createGameServer({ arena: { countdownMs: 0, inputTimeoutMs: 5000 } });
  t.after(() => app.close());
  const url = `ws://127.0.0.1:${await listen(app.server)}/arena`;
  const host = await connect(url), rival = await connect(url);
  const save = normalizeSave({ unlocked: ['tecnica', 'sto'] });
  send(host.socket, 'create', { map: 'straight', distance: 1600, vehicleMode: 'garage', garage: garageLoadout(save, 'tecnica') });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  send(rival.socket, 'join', { code: room.code, garage: garageLoadout(save, 'sto') });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'start');
  await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  await Promise.all([holdGas(host), holdGas(rival)]);
  await advance(27);
  const results = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'finished');
  const [first, second] = results.standings;
  assert.equal(first.vehicle, 'sto');
  assert.equal(second.vehicle, 'tecnica');
  assert.ok(first.finishTime < second.finishTime);
  assert.equal(Math.ceil(first.finishTime * 10), Math.ceil(second.finishTime * 10));
  assert.ok(results.players.every(player => player.state.gearCount === 7 && player.nitro === 0));
});

test('garage Expedition waits for countdown, crosses 500 m within three seconds and synchronizes its real result', async t => {
  let wallNow = Date.now();
  t.mock.method(Date, 'now', () => wallNow);
  const advancePhysics = raceClock(t);
  const advance = async seconds => {
    for (let step = 0; step < seconds * 10; step++) {
      wallNow += 100;
      await advancePhysics(.1);
      if (step % 10 === 9) await new Promise(resolve => setImmediate(resolve));
    }
  };
  const app = await createGameServer({ arena: { inputTimeoutMs: 60000 } });
  t.after(() => app.close());
  const url = `ws://127.0.0.1:${await listen(app.server)}/arena`;
  const host = await connect(url), rival = await connect(url);
  const save = normalizeSave({ unlocked: ['expedition', 'scuderia'] });
  const expedition = garageLoadout(save, 'expedition');
  send(host.socket, 'create', { map: 'straight', distance: 500, vehicleMode: 'garage', garage: expedition });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  assert.deepEqual(room.loadouts[host.welcome.id], expedition);
  send(rival.socket, 'join', { code: room.code, garage: garageLoadout(save, 'scuderia') });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'start');
  const countdown = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  assert.equal(countdown.startAt - countdown.serverTime, 5000);
  await Promise.all([holdGas(host), holdGas(rival)]);
  await advance(4.9);
  send(host.socket, 'resume', { token: host.welcome.token });
  const waiting = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  assert.equal(waiting.elapsed, 0);
  assert.ok(waiting.players.every(player => player.state.time === 0 && player.distance === 0));
  await advance(3.1);
  const crossed = message => message.type === 'snapshot' && message.players?.find(player => player.id === host.welcome.id)?.status === 'finished';
  const crossing = await nextMessage(host.socket, crossed);
  assert.deepEqual(await nextMessage(rival.socket, crossed), crossing, 'both racers must receive the same authoritative crossing');
  const finisher = crossing.players.find(player => player.id === host.welcome.id);
  assert.equal(finisher.vehicle, 'expedition');
  assert.ok(finisher.finishTime > 0 && finisher.finishTime < 3);
  assert.ok(finisher.distance >= 500);
  assert.equal(finisher.nitro, 0);
  assert.equal(finisher.state.boosting, false, 'a Nitro input cannot give a stock garage build free boost');
  assert.equal(finisher.state.groundedWheels, 2);
  assert.equal(finisher.state.crashed, false);
  const expected = new GamePhysics({ map: 'straight', ...expedition });
  let before;
  while (expected.state.distance < 500) {
    before = expected.state.distance;
    expected.update(.1, { gas: 1, boost: 1 });
  }
  const finishTime = expected.state.time - .1 + .1 * (500 - before) / (expected.state.distance - before);
  assert.ok(Math.abs(finisher.finishTime - finishTime) < 1e-8, 'finish time must come from the actual stock simulation');
  assert.equal(crossing.standings[0].id, host.welcome.id);
  assert.equal(crossing.standings[0].finishTime, finisher.finishTime);
  await advance(15);
  const finished = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'finished');
  assert.deepEqual(await nextMessage(rival.socket, message => message.type === 'snapshot' && message.status === 'finished'), finished);
  assert.ok(finished.players.every(player => player.status === 'finished'));
  assert.deepEqual(finished.standings.map(player => player.vehicle), ['expedition', 'scuderia']);
  assert.equal(finished.standings[0].finishTime, finisher.finishTime, 'coasting cannot overwrite the crossing time');
});

test('garage Expedition reaches 1000 km/h on the server and equipped Nitro continues toward 1200 for both clients', async t => {
  const advance = raceClock(t);
  const app = await createGameServer({ arena: { countdownMs: 0, inputTimeoutMs: 5000 } });
  t.after(() => app.close());
  const url = `ws://127.0.0.1:${await listen(app.server)}/arena`;
  const host = await connect(url), rival = await connect(url);
  const stock = garageLoadout(normalizeSave({ vehicle: 'expedition', unlocked: ['expedition'] }));
  const nitro = garageLoadout(normalizeSave({ vehicle: 'expedition', unlocked: ['expedition'],
    upgrades: { expedition: { cooling: 8 } },
    ownedParts: { expedition: ['boost:nitro'] }, parts: { expedition: { boost: 'nitro' } } }));
  send(host.socket, 'create', { map: 'straight', distance: 10000, vehicleMode: 'garage', garage: stock });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  send(rival.socket, 'join', { code: room.code, garage: nitro });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'start');
  await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  for (const client of [host, rival]) send(client.socket, 'input', { gas: 1, brake: 0, boost: 0 });
  for (const client of [host, rival]) send(client.socket, 'ping');
  await Promise.all([host, rival].map(client => nextMessage(client.socket, message => message.type === 'pong')));
  await advance(10);
  const normal = await nextMessage(host.socket, message => message.type === 'snapshot' && message.elapsed >= 9.99);
  assert.ok(normal.players.every(player => Math.abs(player.state.speed * 3.6 - 1000) < .1));
  assert.ok(normal.players.every(player => player.state.boosting === false));
  assert.equal(normal.players.find(player => player.id === rival.welcome.id).nitro, 100);
  await Promise.all([holdGas(host), holdGas(rival)]);
  await advance(6);
  const boosted = message => message.type === 'snapshot' && message.elapsed >= 15.99;
  const snapshot = await nextMessage(host.socket, boosted);
  assert.deepEqual(await nextMessage(rival.socket, boosted), snapshot);
  const plain = snapshot.players.find(player => player.id === host.welcome.id);
  const racer = snapshot.players.find(player => player.id === rival.welcome.id);
  assert.equal(snapshot.status, 'racing');
  assert.ok(Math.abs(plain.state.speed * 3.6 - 1000) < .1);
  assert.equal(plain.state.boosting, false);
  assert.equal(plain.nitro, 0);
  assert.ok(racer.state.speed * 3.6 > 1199.5 && racer.state.speed * 3.6 <= 1200.01);
  assert.equal(racer.state.boosting, true);
  const effects = loadoutEffects(nitro.parts, nitro.upgrades);
  assert.ok(Math.abs(racer.nitro - (100 - 6 * effects.nitroDrain)) < 1e-8);
  assert.ok(racer.nitro > 0 && racer.nitro < 100);
  assert.ok(racer.distance > plain.distance);
  assert.equal(snapshot.standings[0].id, rival.welcome.id);
  const expected = new GamePhysics({ map: 'straight', ...nitro });
  for (let step = 0; step < 160; step++) expected.update(.1, { gas: 1, boost: Number(step >= 100) });
  for (const key of ['x', 'y', 'vx', 'vy', 'angle']) assert.ok(Math.abs(racer.state[key] - expected.state[key]) < 1e-8, `Nitro server ${key} must follow the equipped physics`);
  assert.equal(racer.state.groundedWheels, 2);
  assert.equal(racer.state.crashed, false);
});

test('an arena race stays open for late input and finishes after 90 seconds', async t => {
  const advance = raceClock(t);
  const app = await createGameServer({ arena: { countdownMs: 0, inputTimeoutMs: 5000 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url), rival = await connect(url);
  send(host.socket, 'create', { map: 'straight', difficulty: 'extreme', distance: 50 });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  assert.equal(room.map, 'straight');
  assert.equal(room.elapsed, 0);
  assert.ok(!('duration' in room));
  send(rival.socket, 'join', { code: room.code });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(rival.socket, 'ready', { ready: true });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(host.socket, 'start');
  const start = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  assert.equal(start.elapsed, 0);
  assert.ok(start.players.every(player => player.state.throttle === 0));
  await holdGas(host);
  await advance(92);
  const late = await nextMessage(host.socket, message => message.type === 'snapshot' && message.elapsed > 91);
  assert.equal(late.status, 'racing');
  assert.ok(!('remaining' in late) && !('duration' in late));
  const [first, waiting] = late.players;
  assert.equal(first.status, 'finished');
  assert.ok(first.state.time <= first.finishTime + 2.01, 'the leader stops rolling while waiting');
  assert.equal(waiting.status, 'racing');
  assert.equal(waiting.finishTime, null);
  await new Promise(resolve => { rival.socket.once('close', resolve); rival.socket.close(); });
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.players[1]?.connected === false);
  const back = await connect(url);
  send(back.socket, 'resume', { token: rival.welcome.token });
  const resumed = await nextMessage(back.socket, message => message.type === 'room' && message.room?.status === 'racing');
  const current = await nextMessage(back.socket, message => message.type === 'snapshot');
  assert.equal(current.elapsed, resumed.room.elapsed);
  assert.ok(current.elapsed >= late.elapsed);
  assert.equal(current.players[1].state.maxSpeed, waiting.state.maxSpeed);
  await holdGas(back);
  await advance(10);
  const finished = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'finished');
  assert.equal(finished.players[0].finishTime, first.finishTime);
  assert.equal(finished.players[1].status, 'finished');
  assert.ok(finished.players[1].finishTime > 92);
  assert.deepEqual(finished.standings.map(player => player.id), [host.welcome.id, rival.welcome.id]);
  send(host.socket, 'rematch');
  const rematch = await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'lobby');
  assert.equal(rematch.room.map, 'straight');
  assert.equal(rematch.room.elapsed, 0);
  assert.ok(rematch.room.players.every(player => player.distance === 0 && player.finishTime === null));
});
