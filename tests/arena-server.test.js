import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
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
  const finished = await nextMessage(host.socket, message => message.type === 'room' && message.room?.status === 'finished', 9000);
  clearInterval(inputTimer);
  assert.equal(finished.room.distance, 50);
  assert.ok(finished.room.players.every(player => player.status === 'finished' && player.distance >= 50 && player.distance < 55));
  assert.ok(finished.room.players.every(player => player.finishTime > 0 && player.finishTime < 10));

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
