import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
const require = createRequire(import.meta.url);
const { WebSocket } = require('ws');
const { createGameServer } = require('../server.cjs');

function listen(server) { return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port))); }
function nextMessage(socket, predicate = () => true, timeout = 2000) {
  socket.__messages ??= [];
  const queued = socket.__messages.findIndex(predicate);
  if (queued >= 0) return Promise.resolve(socket.__messages.splice(queued, 1)[0]);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', onMessage); reject(new Error('message timeout')); }, timeout);
    const onMessage = data => { let message; try { message = JSON.parse(data.toString()); } catch { return; } if (!predicate(message)) { socket.__messages.push(message); return; } clearTimeout(timer); socket.off('message', onMessage); resolve(message); };
    socket.on('message', onMessage);
  });
}
async function connect(url) {
  const socket = new WebSocket(url);
  socket.__messages = [];
  socket.on('message', data => { try { socket.__messages.push(JSON.parse(data.toString())); } catch {} });
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  const welcome = await nextMessage(socket, message => message.type === 'welcome');
  return { socket, welcome };
}
function send(socket, type, data = {}) { socket.send(JSON.stringify({ type, ...data })); }

test('arena serves health safely and blocks private source files', async () => {
  const app = await createGameServer({ arena: { maxRooms: 2 } });
  const port = await listen(app.server);
  const get = path => new Promise(resolve => http.get({ hostname: '127.0.0.1', port, path }, response => { let body = ''; response.on('data', chunk => { body += chunk; }); response.on('end', () => resolve({ status: response.statusCode, body })); }));
  const health = await get('/healthz');
  assert.equal(health.status, 200); assert.equal(JSON.parse(health.body).status, 'ok');
  assert.equal((await get('/arena-server.cjs')).status, 404);
  await app.close();
});

test('two clients create, join, ready and start a server-authoritative room', async () => {
  const app = await createGameServer({ arena: { countdownMs: 100, inputTimeoutMs: 100 } });
  const port = await listen(app.server);
  const url = `ws://127.0.0.1:${port}/arena`;
  const one = await connect(url); const two = await connect(url);
  send(one.socket, 'create', { name: 'Host', map: 'desert', difficulty: 'extreme' });
  const hostRoom = await nextMessage(one.socket, message => message.type === 'room' && message.room?.code);
  assert.equal(hostRoom.room.players.length, 1); assert.equal(hostRoom.room.map, 'desert');
  send(two.socket, 'join', { code: hostRoom.room.code, name: 'Rival' });
  await nextMessage(one.socket, message => message.type === 'room' && message.room?.players.length === 2);
  await nextMessage(two.socket, message => message.type === 'room' && message.room?.players.length === 2);
  send(two.socket, 'ready', { ready: true });
  await nextMessage(one.socket, message => message.type === 'room' && message.room?.players.every(player => player.ready));
  send(one.socket, 'start');
  const countdown = await nextMessage(one.socket, message => message.type === 'snapshot' && message.status === 'countdown');
  assert.equal(countdown.players.length, 2); assert.ok(countdown.players.every(player => player.state?.wheels?.length === 2));
  const racing = await nextMessage(one.socket, message => (message.type === 'room' && message.room?.status === 'racing') || (message.type === 'snapshot' && message.status === 'racing'), 1500);
  assert.equal(racing.type === 'room' ? racing.room.distance : 300, 300);
  send(one.socket, 'input', { gas: 1, brake: 0, boost: 1 });
  const snapshot = await nextMessage(one.socket, message => message.type === 'snapshot' && message.status === 'racing', 1500);
  assert.ok(snapshot.players[0].state.x >= 6); assert.ok(snapshot.serverTime > 0);
  one.socket.close(); two.socket.close(); await app.close();
});
