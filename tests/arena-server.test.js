import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import { arenaVehicles, arenaLoadout } from '../catalog.js';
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
  const tampered = { upgrades: { engine: 0, suspension: 0, tires: 0, cooling: 0 }, parts: { engine: 'racing', boost: 'none' } };
  send(host.socket, 'create', { vehicle: host.vehicle, map: 'coast', distance: 10000, ...tampered });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  for (const client of clients.slice(1)) {
    send(client.socket, 'join', { code: room.code, vehicle: client.vehicle, ...tampered });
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

test('arena validates model choices, resets readiness on change and preserves choices across resume and rematch', async t => {
  const app = await createGameServer({ arena: { countdownMs: 100, duration: 0.25 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url);
  let rival = await connect(url);
  for (const vehicle of ['monster', '', null, {}, ['jeep']]) {
    send(host.socket, 'create', { vehicle });
    assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'BAD_VEHICLE');
  }
  send(host.socket, 'create');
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
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'racing');
  send(rival.socket, 'vehicle', { vehicle: 'jeep' });
  assert.equal((await nextMessage(rival.socket, message => message.type === 'error')).code, 'NOT_LOBBY');
  await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'finished');
  send(host.socket, 'vehicle', { vehicle: 'jeep' });
  assert.equal((await nextMessage(host.socket, message => message.type === 'error')).code, 'NOT_LOBBY');
  send(host.socket, 'rematch');
  const rematch = await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'lobby');
  assert.equal(rematch.room.players.find(player => player.id === host.welcome.id).vehicle, 'rally');
  assert.equal(rematch.room.players.find(player => player.id === rivalId).vehicle, 'hotrod');
  assert.equal(rematch.room.players.find(player => player.id === rivalId).ready, false);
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
  const app = await createGameServer({ arena: { countdownMs: 30, duration: 10, inputTimeoutMs: 500 } });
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
  const app = await createGameServer({ arena: { countdownMs: 30, duration: 9, inputTimeoutMs: 500 } });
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

test('the deadline stops racers while a recent finisher completes its short rollout', async t => {
  const duration = 3.5;
  const app = await createGameServer({ arena: { countdownMs: 30, duration, inputTimeoutMs: 500 } });
  t.after(() => app.close());
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const host = await connect(url), rival = await connect(url);
  send(host.socket, 'create', { distance: 50 });
  const { room } = await nextMessage(host.socket, message => message.type === 'room' && message.room?.code);
  send(rival.socket, 'join', { code: room.code });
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
  const crossing = await nextMessage(host.socket, message => message.type === 'snapshot' && own(message)?.status === 'finished', 6500);
  clearInterval(inputTimer);
  const expired = await nextMessage(host.socket, message => message.type === 'snapshot' && message.remaining === 0 && message.status === 'racing', 1500);
  const timedOut = expired.players.find(player => player.id === rival.welcome.id);
  assert.equal(timedOut.status, 'timeout');
  assert.equal(timedOut.finishTime, null);
  assert.ok(own(expired).state.x > own(crossing).state.x);
  assert.equal(own(expired).finishTime, own(crossing).finishTime);
  assert.ok(own(expired).finishTime <= duration, 'crossing times must be recorded before the race deadline');
  send(rival.socket, 'input', { gas: 1, brake: 0, boost: 1 });
  const finished = await nextMessage(host.socket, message => message.type === 'snapshot' && message.status === 'finished', 2500);
  const rivalResult = finished.players.find(player => player.id === rival.welcome.id);
  assert.equal(rivalResult.status, 'timeout');
  assert.equal(rivalResult.finishTime, null);
  assert.equal(rivalResult.state.time, timedOut.state.time, 'late input cannot move a timed-out racer or earn a finish');
  assert.equal(own(finished).finishTime, own(crossing).finishTime);
  assert.ok(own(finished).state.time <= own(crossing).state.time + 2.1, 'the finish animation must remain bounded after the deadline');
});
