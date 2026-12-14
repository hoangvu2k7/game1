const { randomBytes, randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { WebSocketServer, WebSocket } = require('ws');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NEUTRAL = Object.freeze({ gas: 0, brake: 0, boost: 0 });
const FINISH_COAST_SECONDS = 2;
const DEFAULTS = Object.freeze({
  maxRooms: 16, maxConnections: 100, maxPlayers: 4, countdownMs: 5000,
  reconnectMs: 15000, emptyRoomMs: 15000, idleRoomMs: 30 * 60 * 1000,
  inputTimeoutMs: 350, distance: 300, duration: 90,
});
const validDistance = value => Number.isInteger(value) && value >= 50 && value <= 10000;

/** A single-process, in-memory arena. Only the server simulates race positions. */
async function attachArena(server, options = {}) {
  const { GamePhysics } = await import('./physics.js');
  const { maps, arenaVehicles, arenaLoadout, validateGarageLoadout } = await import('./catalog.js');
  const mapIds = new Set(maps.map(map => map.id));
  const { loadoutEffects, advanceNitro, recoverRollover } = await import('./gameplay.js');
  const vehicleIds = new Set(arenaVehicles.map(vehicle => vehicle.id));
  const settings = { ...DEFAULTS, ...options };
  const rooms = new Map();
  const sessions = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
  let stopped = false;
  let lastTick = performance.now();
  let snapshotAccumulator = 0;

  function send(socket, message) {
    if (socket?.readyState !== WebSocket.OPEN) return;
    // Slow receivers must not build an unbounded queue on a small free instance.
    if (socket.bufferedAmount > 256 * 1024) { socket.close(1013, 'Connection too slow'); return; }
    socket.send(JSON.stringify(message));
  }
  const error = (socket, code, message) => send(socket, { type: 'error', code, message });
  function broadcast(room, message) {
    for (const player of room.players.values()) send(player.socket, message);
  }
  function describePlayer(player) {
    return {
      id: player.id, name: player.name, vehicle: player.vehicle, ready: player.ready,
      connected: Boolean(player.socket), status: player.status,
      distance: player.physics?.state.distance || 0, finishTime: player.finishTime,
    };
  }
  function standings(room) {
    return [...room.players.values()].map((player, order) => ({ ...describePlayer(player), _order: player.joinedAt ?? order })).sort((a, b) => {
      if (room.status === 'lobby' || room.status === 'countdown') return a._order - b._order;
      if (a.status === 'finished' && b.status !== 'finished') return -1;
      if (b.status === 'finished' && a.status !== 'finished') return 1;
      if (a.status === 'finished' && b.status === 'finished') return a.finishTime - b.finishTime || a.id.localeCompare(b.id);
      return b.distance - a.distance || a.id.localeCompare(b.id);
    }).map(({ _order, ...player }, index) => ({ ...player, rank: index + 1 }));
  }
  function describeRoom(room) {
    return {
      code: room.code, hostId: room.hostId, status: room.status,
      map: room.map, difficulty: room.difficulty, distance: room.distance,
      vehicleMode: room.vehicleMode,
      // Equipment is fixed during a race. Send it with the room on changes and
      // reconnection, keeping it out of the 15 Hz position snapshots.
      loadouts: room.vehicleMode === 'garage'
        ? Object.fromEntries([...room.players].map(([id, player]) => [id, player.loadout])) : undefined,
      duration: settings.duration, startAt: room.startAt, serverTime: Date.now(),
      players: [...room.players.values()].map(describePlayer), standings: standings(room),
    };
  }
  const sendRoom = room => broadcast(room, { type: 'room', room: describeRoom(room) });
  function snapshot(room, socket) {
    const message = {
      type: 'snapshot', code: room.code, status: room.status,
      serverTime: Date.now(), startAt: room.startAt, distance: room.distance, duration: settings.duration,
      remaining: Math.max(0, settings.duration - room.elapsed),
      players: [...room.players.values()].map(player => ({
        ...describePlayer(player), fuel: 100, nitro: player.nitro, recoveries: player.recoveries,
        state: player.physics?.state || null,
      })), standings: standings(room),
    };
    if (socket) send(socket, message); else broadcast(room, message);
  }
  function welcome(socket, player) {
    send(socket, { type: 'welcome', id: player.id, token: player.token });
  }
  function newPlayer(socket) {
    const player = {
      id: randomUUID(), token: randomBytes(24).toString('hex'), name: 'Tay đua', vehicle: 'jeep',
      socket, room: null, ready: false, status: 'waiting', disconnectedAt: null,
      physics: null, finishTime: null, nitro: 100, input: NEUTRAL,
      inputAt: 0, createdAt: Date.now(),
    };
    sessions.set(player.token, player);
    socket.player = player;
    return player;
  }
  function cleanName(value) {
    if (typeof value !== 'string') return 'Tay đua';
    return value.replace(/[\p{C}<>]/gu, '').trim().slice(0, 20) || 'Tay đua';
  }
  function nextCode() {
    let code;
    do { code = Array.from(randomBytes(6), byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join(''); }
    while (rooms.has(code));
    return code;
  }
  function removeRoom(room) {
    rooms.delete(room.code);
    for (const player of room.players.values()) {
      player.room = null;
      player.physics = null;
      player.input = NEUTRAL;
      send(player.socket, { type: 'room', room: null });
      if (!player.socket) sessions.delete(player.token);
    }
  }
  function updateHost(room) {
    const host = room.players.get(room.hostId);
    if (!host?.socket) room.hostId = [...room.players.values()].find(player => player.socket)?.id || room.hostId;
  }
  function cancelCountdown(room) {
    if (room.status !== 'countdown') return;
    room.status = 'lobby'; room.startAt = null; room.elapsed = 0;
    for (const player of room.players.values()) {
      player.status = 'waiting'; player.ready = player.id === room.hostId;
      player.input = NEUTRAL;
    }
  }
  function finishRace(room) {
    if (room.status !== 'racing') return;
    room.status = 'finished';
    for (const player of room.players.values()) {
      if (player.status === 'racing') player.status = 'timeout';
      player.input = NEUTRAL;
    }
    snapshot(room); sendRoom(room);
  }
  function maybeFinish(room) {
    if (room.status === 'racing' && ![...room.players.values()].some(player =>
      player.status === 'racing' || player.status === 'finished' && room.elapsed < player.finishTime + FINISH_COAST_SECONDS
    )) finishRace(room);
  }
  function leave(player, notify = true) {
    const room = player.room;
    if (!room) { if (notify) send(player.socket, { type: 'room', room: null }); return; }
    const oldToken = player.token;
    player.input = NEUTRAL;
    player.room = null;
    if (room.status === 'racing' || room.status === 'finished') {
      player.status = player.status === 'finished' ? 'finished' : 'left';
      // Preserve results for players who explicitly leave an ongoing race.
      room.players.set(player.id, {
        ...player, socket: null, token: null, room, disconnectedAt: Date.now(),
      });
      sessions.delete(oldToken);
    } else {
      room.players.delete(player.id);
      updateHost(room);
      cancelCountdown(room);
    }
    player.physics = null;
    player.ready = false;
    player.status = 'waiting';
    if (notify) send(player.socket, { type: 'room', room: null });
    if (!room.players.size) rooms.delete(room.code);
    else { updateHost(room); maybeFinish(room); sendRoom(room); }
  }
  function readLoadout(socket, vehicleMode, message) {
    if (vehicleMode === 'garage') {
      const loadout = validateGarageLoadout(message.garage);
      if (!loadout) error(socket, 'BAD_LOADOUT', 'Phòng dùng xe gara. Hãy chọn xe và bản độ hợp lệ trong gara của bạn.');
      return loadout;
    }
    const vehicle = message.type !== 'vehicle' && message.vehicle === undefined ? 'jeep' : message.vehicle;
    if (!vehicleIds.has(vehicle)) {
      error(socket, 'BAD_VEHICLE', 'Mẫu xe đấu trường không hợp lệ.');
      return null;
    }
    return arenaLoadout(vehicle);
  }
  function attach(player, room, name, loadout) {
    player.room = room; player.name = cleanName(name); player.ready = player.id === room.hostId;
    player.loadout = loadout; player.vehicle = loadout.vehicle;
    player.joinedAt = Date.now();
    player.status = 'waiting'; player.physics = null; player.finishTime = null;
    player.input = NEUTRAL; player.nitro = 100;
    room.players.set(player.id, player); room.lastActivity = Date.now();
    sendRoom(room);
  }
  function inRoom(socket) {
    const room = socket.player?.room;
    if (!room) error(socket, 'NO_ROOM', 'Bạn chưa vào phòng đấu.');
    return room;
  }
  function command(socket, message) {
    const player = socket.player;
    if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') {
      return error(socket, 'BAD_MESSAGE', 'Yêu cầu không hợp lệ.');
    }
    switch (message.type) {
      case 'ping':
        return send(socket, { type: 'pong', at: typeof message.at === 'number' ? message.at : null, serverTime: Date.now() });
      case 'resume': {
        const previous = typeof message.token === 'string' && sessions.get(message.token);
        if (!previous || previous.socket && previous.socket !== socket || previous.disconnectedAt !== null && Date.now() - previous.disconnectedAt > settings.reconnectMs) {
          return error(socket, 'RESUME_EXPIRED', 'Phiên đấu đã hết hạn. Hãy vào lại bằng mã phòng.');
        }
        if (previous !== player) {
          if (player.room) return error(socket, 'ALREADY_IN_ROOM', 'Hãy rời phòng hiện tại trước.');
          sessions.delete(player.token);
          previous.socket = socket; previous.disconnectedAt = null; previous.input = NEUTRAL;
          socket.player = previous;
        }
        welcome(socket, previous);
        if (previous.room) { sendRoom(previous.room); snapshot(previous.room, socket); }
        else send(socket, { type: 'room', room: null });
        return;
      }
      case 'create': {
        if (player.room) return error(socket, 'ALREADY_IN_ROOM', 'Hãy rời phòng hiện tại trước.');
        const vehicleMode = message.vehicleMode === undefined ? 'max' : message.vehicleMode;
        if (!['max', 'garage'].includes(vehicleMode)) return error(socket, 'BAD_MODE', 'Chế độ xe không hợp lệ.');
        const loadout = readLoadout(socket, vehicleMode, message);
        if (!loadout) return;
        if (rooms.size >= settings.maxRooms) return error(socket, 'SERVER_FULL', 'Đấu trường đang đông. Hãy thử lại sau.');
        if (message.map !== undefined && !mapIds.has(message.map)) return error(socket, 'BAD_MAP', 'Địa hình không hợp lệ.');
        if (message.difficulty !== undefined && !['hard', 'extreme'].includes(message.difficulty)) return error(socket, 'BAD_DIFFICULTY', 'Độ khó không hợp lệ.');
        if (message.distance !== undefined && !validDistance(message.distance)) return error(socket, 'BAD_DISTANCE', 'Cự ly vạch đích phải là số nguyên từ 50 đến 10.000 mét.');
        const room = {
          code: nextCode(), hostId: player.id, status: 'lobby', vehicleMode, map: message.map || 'meadow',
          difficulty: message.difficulty || 'hard', distance: message.distance ?? settings.distance, players: new Map(),
          startAt: null, elapsed: 0, lastActivity: Date.now(),
        };
        rooms.set(room.code, room); attach(player, room, message.name, loadout); return;
      }
      case 'join': {
        if (player.room) return error(socket, 'ALREADY_IN_ROOM', 'Hãy rời phòng hiện tại trước.');
        const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
        const room = rooms.get(code);
        if (!room) return error(socket, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng. Kiểm tra lại mã phòng.');
        if (room.status !== 'lobby') return error(socket, 'RACE_STARTED', 'Phòng đã bắt đầu đua. Chờ lượt tiếp theo.');
        if (room.players.size >= settings.maxPlayers) return error(socket, 'ROOM_FULL', 'Phòng đã đủ 4 tay đua.');
        const loadout = readLoadout(socket, room.vehicleMode, message);
        if (loadout) attach(player, room, message.name, loadout);
        return;
      }
      case 'leave': leave(player); return;
      case 'vehicle': {
        const room = inRoom(socket); if (!room) return;
        if (room.status !== 'lobby') return error(socket, 'NOT_LOBBY', 'Chỉ có thể đổi xe trong phòng chờ.');
        const loadout = readLoadout(socket, room.vehicleMode, message);
        if (!loadout) return;
        if (!isDeepStrictEqual(player.loadout, loadout)) {
          player.loadout = loadout; player.vehicle = loadout.vehicle;
          player.ready = player.id === room.hostId;
        }
        room.lastActivity = Date.now(); sendRoom(room); return;
      }
      case 'configure': {
        const room = inRoom(socket); if (!room) return;
        if (room.hostId !== player.id) return error(socket, 'HOST_ONLY', 'Chỉ chủ phòng có thể đổi cự ly vạch đích.');
        if (room.status !== 'lobby') return error(socket, 'NOT_LOBBY', 'Chỉ có thể đổi cự ly trong phòng chờ.');
        if (!validDistance(message.distance)) return error(socket, 'BAD_DISTANCE', 'Cự ly vạch đích phải là số nguyên từ 50 đến 10.000 mét.');
        if (room.distance !== message.distance) {
          room.distance = message.distance;
          for (const racer of room.players.values()) racer.ready = racer.id === room.hostId;
        }
        room.lastActivity = Date.now(); sendRoom(room); return;
      }
      case 'ready': {
        const room = inRoom(socket); if (!room) return;
        if (room.status !== 'lobby') return error(socket, 'NOT_LOBBY', 'Chỉ có thể sẵn sàng trong phòng chờ.');
        if (typeof message.ready !== 'boolean') return error(socket, 'BAD_READY', 'Trạng thái sẵn sàng không hợp lệ.');
        player.ready = message.ready; room.lastActivity = Date.now(); sendRoom(room); return;
      }
      case 'start': {
        const room = inRoom(socket); if (!room) return;
        if (room.hostId !== player.id) return error(socket, 'HOST_ONLY', 'Chỉ chủ phòng có thể bắt đầu.');
        if (room.status !== 'lobby') return error(socket, 'NOT_LOBBY', 'Cuộc đua đang diễn ra.');
        const players = [...room.players.values()];
        if (players.length < 2 || players.some(racer => !racer.ready || !racer.socket)) return error(socket, 'NOT_READY', 'Cần ít nhất 2 tay đua và tất cả đều sẵn sàng, đang kết nối.');
        room.status = 'countdown'; room.startAt = Date.now() + settings.countdownMs;
        room.elapsed = 0; room.lastActivity = Date.now();
        for (const racer of players) {
          const loadout = racer.loadout;
          racer.physics = new GamePhysics({ map: room.map, difficulty: room.difficulty,
            vehicle: loadout.vehicle, parts: loadout.parts, upgrades: loadout.upgrades });
          racer.effects = loadoutEffects(loadout.parts, loadout.upgrades);
          racer.recoveries = racer.effects.recoveries;
          racer.status = 'waiting'; racer.finishTime = null; racer.nitro = racer.effects.hasNitro ? 100 : 0;
          racer.input = NEUTRAL; racer.inputAt = 0;
        }
        sendRoom(room); snapshot(room); return;
      }
      case 'input': {
        const room = player.room;
        if (!room || !['countdown', 'racing'].includes(room.status) || !['waiting', 'racing'].includes(player.status)) return;
        if (!['gas', 'brake', 'boost'].every(key => message[key] === 0 || message[key] === 1 || typeof message[key] === 'boolean')) return error(socket, 'BAD_INPUT', 'Điều khiển không hợp lệ.');
        player.input = { gas: Number(message.gas), brake: Number(message.brake), boost: Number(message.boost) };
        player.inputAt = Date.now(); return;
      }
      case 'rematch': {
        const room = inRoom(socket); if (!room) return;
        if (room.hostId !== player.id) return error(socket, 'HOST_ONLY', 'Chỉ chủ phòng có thể mở lượt đua mới.');
        if (room.status !== 'finished') return error(socket, 'NOT_FINISHED', 'Chờ cuộc đua kết thúc.');
        for (const racer of room.players.values()) {
          if (!racer.socket) {
            room.players.delete(racer.id);
            if (racer.token) { sessions.delete(racer.token); racer.room = null; }
          } else {
            racer.ready = racer.id === room.hostId; racer.status = 'waiting';
            racer.physics = null; racer.finishTime = null; racer.nitro = 100; racer.input = NEUTRAL;
          }
        }
        room.status = 'lobby'; room.startAt = null; room.elapsed = 0; room.lastActivity = Date.now();
        sendRoom(room); return;
      }
      default: error(socket, 'UNKNOWN_COMMAND', 'Lệnh không được hỗ trợ.');
    }
  }

  function upgrade(req, socket, head) {
    let pathname;
    try { pathname = new URL(req.url, 'http://localhost').pathname; } catch { socket.destroy(); return; }
    if (pathname !== '/arena') { socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'); return; }
    // Browser clients use the same service origin. Clients without Origin (tests/native) are allowed.
    if (req.headers.origin) {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host) {
          socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
        }
      } catch { socket.destroy(); return; }
    }
    if (wss.clients.size >= settings.maxConnections) { socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, client => wss.emit('connection', client, req));
  }
  server.on('upgrade', upgrade);
  wss.on('connection', socket => {
    socket.alive = true; socket.rateWindow = Date.now(); socket.messageCount = 0;
    welcome(socket, newPlayer(socket));
    socket.on('pong', () => { socket.alive = true; });
    socket.on('error', () => {});
    socket.on('message', (data, isBinary) => {
      if (Date.now() - socket.rateWindow >= 1000) { socket.rateWindow = Date.now(); socket.messageCount = 0; }
      if (++socket.messageCount > 80) { socket.close(1008, 'Too many messages'); return; }
      if (isBinary) { error(socket, 'BAD_MESSAGE', 'Chỉ hỗ trợ dữ liệu JSON.'); return; }
      let message;
      try { message = JSON.parse(data.toString()); } catch { error(socket, 'BAD_JSON', 'Dữ liệu JSON không hợp lệ.'); return; }
      command(socket, message);
    });
    socket.on('close', () => {
      const player = socket.player;
      if (player.socket !== socket) return;
      player.socket = null; player.disconnectedAt = Date.now(); player.input = NEUTRAL;
      if (player.room) {
        updateHost(player.room); cancelCountdown(player.room); sendRoom(player.room);
      }
    });
  });

  function tick() {
    const now = performance.now();
    const delta = Math.min(0.1, (now - lastTick) / 1000); lastTick = now;
    snapshotAccumulator += delta;
    const sendSnapshot = snapshotAccumulator >= 1 / 15;
    if (sendSnapshot) snapshotAccumulator %= 1 / 15;
    const wallNow = Date.now();
    for (const room of rooms.values()) {
      if (room.status === 'countdown' && wallNow >= room.startAt) {
        room.status = 'racing';
        for (const player of room.players.values()) player.status = 'racing';
        sendRoom(room);
      }
      if (room.status !== 'racing') continue;
      room.elapsed += delta;
      const racingDelta = Math.min(delta, Math.max(0, settings.duration - (room.elapsed - delta)));
      for (const player of room.players.values()) {
        if (player.status === 'finished') {
          // Preserve the crossing time while momentum carries the car through the flag.
          // This short, server-controlled rollout cannot accept gas, brake or Nitro.
          const coastRemaining = player.finishTime + FINISH_COAST_SECONDS - (room.elapsed - delta);
          if (coastRemaining > 0) player.physics.update(Math.min(delta, coastRemaining), NEUTRAL);
          continue;
        }
        if (player.status !== 'racing') continue;
        if (!racingDelta) { player.status = 'timeout'; player.input = NEUTRAL; continue; }
        const input = player.socket && wallNow - player.inputAt <= settings.inputTimeoutMs ? player.input : NEUTRAL;
        const boosting = player.effects.hasNitro && advanceNitro(player, input.gas && input.boost, racingDelta);
        const state = player.physics.update(racingDelta, { gas: input.gas, brake: input.brake, boost: Number(boosting) });
        if (state.distance >= room.distance) { player.status = 'finished'; player.finishTime = Math.min(room.elapsed, settings.duration); player.input = NEUTRAL; }
        else if (state.crashed && !recoverRollover(player.physics, player)) { player.status = 'crashed'; player.input = NEUTRAL; }
      }
      if (room.elapsed >= settings.duration) {
        for (const player of room.players.values()) {
          if (player.status === 'racing') { player.status = 'timeout'; player.input = NEUTRAL; }
        }
      }
      maybeFinish(room);
      if (sendSnapshot && room.status === 'racing') snapshot(room);
    }
  }
  const tickTimer = setInterval(tick, 1000 / 60);
  tickTimer.unref();
  const maintenanceTimer = setInterval(() => {
    const now = Date.now();
    for (const [token, player] of sessions) {
      if (!player.socket && player.disconnectedAt !== null && now - player.disconnectedAt > settings.reconnectMs) {
        const room = player.room;
        if (room) {
          if (room.status === 'racing' || room.status === 'finished') {
            if (player.status !== 'finished' && player.status !== 'crashed') player.status = 'disconnected';
            player.input = NEUTRAL; player.room = null;
            maybeFinish(room); sendRoom(room);
          } else leave(player, false);
        }
        sessions.delete(token);
      }
    }
    for (const room of rooms.values()) {
      const connected = [...room.players.values()].some(player => player.socket);
      if (!connected) room.emptySince ??= now; else room.emptySince = null;
      if (!connected && now - room.emptySince > settings.emptyRoomMs || ['lobby', 'finished'].includes(room.status) && now - room.lastActivity > settings.idleRoomMs) removeRoom(room);
    }
  }, 500);
  maintenanceTimer.unref();
  const heartbeatTimer = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.alive) { socket.terminate(); continue; }
      socket.alive = false; socket.ping();
    }
  }, 10000);
  heartbeatTimer.unref();

  async function close() {
    if (stopped) return; stopped = true;
    clearInterval(tickTimer); clearInterval(maintenanceTimer); clearInterval(heartbeatTimer);
    server.removeListener('upgrade', upgrade);
    for (const socket of wss.clients) socket.terminate();
    await new Promise(resolve => wss.close(resolve));
    rooms.clear(); sessions.clear();
  }
  return { close, stats: () => ({ rooms: rooms.size, connections: wss.clients.size }) };
}

module.exports = { attachArena };
