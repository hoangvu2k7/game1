// The server owns physics and rankings. Browsers only submit controls and
// interpolate its snapshots, so changing a local save cannot improve a lap.
const SESSION_KEY = 'hillrush-arena-session';
const MOTION_KEYS = ['x', 'y', 'vx', 'vy', 'angle', 'speed', 'angularVelocity', 'distance', 'airHeight', 'time'];
const WHEEL_KEYS = ['x', 'y', 'angle', 'mountX', 'mountY', 'contactX', 'contactY', 'compression', 'load'];

function blendFields(a, b, fields, amount, buffer) {
  const result = buffer && buffer !== a && buffer !== b ? buffer : {};
  for (const key in result) if (!(key in b)) delete result[key];
  Object.assign(result, b);
  if (a === b || amount === 1) return result;
  for (const key of fields) {
    if (Number.isFinite(a[key]) && Number.isFinite(b[key])) result[key] = a[key] + (b[key] - a[key]) * amount;
  }
  return result;
}

/** Pick a live racer to watch after the local racer has stopped. */
export function selectArenaSpectator(players, playerId, targetId = null, direction = 0) {
  if (!Array.isArray(players)) return null;
  const self = players.find(player => player.id === playerId);
  if (!self?.status || self.status === 'racing' || self.status === 'waiting') return null;
  const candidates = players.filter(player => player.id !== playerId && player.status === 'racing'
    && player.connected !== false && Number.isFinite(player.state?.x) && Number.isFinite(player.state?.y));
  if (!candidates.length) return null;
  const currentIndex = candidates.findIndex(player => player.id === targetId);
  if (currentIndex >= 0) {
    const step = Math.sign(direction) || 0;
    return candidates[(currentIndex + step + candidates.length) % candidates.length];
  }
  // Keep the room order for manual cycling; automatic selection follows the
  // leader without mutating the snapshots shared by interpolation and the HUD.
  const distance = player => Number.isFinite(player.distance) ? player.distance
    : Number.isFinite(player.state.distance) ? player.state.distance : 0;
  return candidates.reduce((leader, player) => distance(player) > distance(leader) ? player : leader);
}

// An independent output buffer lets a local render loop reuse its visual state
// without allocating a chassis and two wheel objects on every display frame.
// Omit it when callers need independently-owned snapshot results.
export function interpolateState(previous, current, amount, output) {
  if (!previous || !current) {
    if (!output || !previous && !current) return current || previous;
    previous = current = current || previous;
  }
  const wheels = Array.isArray(current.wheels) ? current.wheels : [];
  const previousWheels = Array.isArray(previous.wheels) ? previous.wheels : [];
  const bufferedWheels = output && output !== previous && output !== current
    && Array.isArray(output.wheels) && output.wheels !== wheels && output.wheels !== previousWheels ? output.wheels : [];
  const state = blendFields(previous, current, MOTION_KEYS, amount, output);
  for (let index = 0; index < wheels.length; index++) {
    // A caller may have seeded a buffer with a shallow copy of a snapshot.
    // Never write into wheel objects still owned by either input snapshot.
    const buffer = bufferedWheels[index];
    const independent = buffer && !wheels.includes(buffer) && !previousWheels.includes(buffer);
    bufferedWheels[index] = blendFields(previousWheels[index] || wheels[index], wheels[index], WHEEL_KEYS, amount, independent ? buffer : undefined);
  }
  bufferedWheels.length = wheels.length;
  state.wheels = bufferedWheels;
  return state;
}

export class ArenaClient {
  constructor(onEvent) {
    this.onEvent = onEvent;
    this.id = null;
    this.token = null;
    this.room = null;
    this.connected = false;
    this.snapshots = [];
    this.displayPlayers = new WeakSet();
    this.socket = null;
    this.closed = true;
    this.timer = null;
    this.handshakeTimer = null;
    this.pending = null;
    try { this.token = sessionStorage.getItem(SESSION_KEY); } catch { /* Storage is optional. */ }
  }

  emit(type, value = {}) { this.onEvent({ type, ...value }); }

  connect() {
    if (this.connected) return Promise.resolve();
    if (this.pending) return this.pending.promise;
    if (!['http:', 'https:'].includes(location.protocol) || location.hostname === 'appassets.androidplatform.net') {
      return Promise.reject(new Error('Mở đường dẫn game trên Render để vào đấu trường trực tuyến.'));
    }
    this.closed = false;
    this.deadline = Date.now() + (this.room ? 14000 : 95000);
    this.attempt = 0;
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    this.pending = { promise, resolve, reject };
    this.openSocket();
    return promise;
  }

  openSocket() {
    if (this.closed) return;
    this.emit('connection', { connected: false, message: this.room ? 'Đang kết nối lại… Cuộc đua vẫn tiếp tục.' : 'Đang kết nối… Máy chủ miễn phí có thể cần hơn 1 phút để thức dậy.' });
    const url = new URL('/arena', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url);
    this.socket = socket;
    let resuming = false;
    this.handshakeTimer = setTimeout(() => socket.close(), 12000);
    socket.addEventListener('message', event => {
      if (this.socket !== socket || this.closed) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.type === 'welcome') {
        if (this.token && !resuming) {
          resuming = true;
          socket.send(JSON.stringify({ type: 'resume', token: this.token }));
          return;
        }
        this.id = message.id; this.token = message.token;
        if (!resuming) this.didConnect();
      } else if (message.type === 'room') {
        this.room = message.room;
        if (this.room?.status === 'lobby') this.snapshots = [];
        this.storeToken();
        if (!this.connected) this.didConnect();
        this.emit('room', { room: this.room });
      } else if (message.type === 'snapshot') {
        const receivedAt = performance.now();
        this.snapshots.push({ ...message, receivedAt });
        if (this.snapshots.length > 8) this.snapshots.shift();
        if (this.room) this.room = { ...this.room, ...message, type: undefined };
        this.emit('snapshot', { snapshot: message });
      } else if (message.type === 'error') {
        if (resuming && !this.connected) {
          this.token = null; this.room = null; this.snapshots = []; this.storeToken();
          this.emit('lost', { message: message.message || 'Phòng đã đóng. Hãy tạo phòng mới.' });
          // This socket still owns its newly-created session after a failed resume.
          this.socket = null; socket.close(); clearTimeout(this.handshakeTimer);
          this.openSocket();
        } else this.emit('error', { message: message.message });
      }
    });
    socket.addEventListener('error', () => { /* close handles retry and feedback. */ });
    socket.addEventListener('close', () => {
      if (this.socket !== socket || this.closed) return;
      clearTimeout(this.handshakeTimer);
      this.connected = false;
      if (!this.pending) {
        // A drop after a successful connection gets a fresh grace window. The
        // original handshake deadline must never expire a later reconnect.
        this.deadline = Date.now() + 14000;
      }
      if (Date.now() >= this.deadline) {
        this.closed = true;
        const message = 'Không kết nối được đấu trường. Kiểm tra mạng và mở game bằng đường dẫn Render rồi thử lại.';
        this.pending?.reject(new Error(message)); this.pending = null;
        this.emit('connection', { connected: false, message });
        return;
      }
      if (!this.pending) {
        // A live room allows a short reconnection window; no background polling
        // remains after leaving the arena.
        this.connect().catch(error => this.emit('error', { message: error.message }));
        return;
      }
      this.emit('connection', { connected: false, message: this.room ? 'Mất kết nối. Đang vào lại phòng…' : 'Đang chờ máy chủ khởi động…' });
      this.timer = setTimeout(() => this.openSocket(), Math.min(3000, 600 * ++this.attempt));
    });
  }

  didConnect() {
    clearTimeout(this.handshakeTimer);
    this.connected = true; this.attempt = 0;
    this.pending?.resolve(); this.pending = null;
    this.emit('connection', { connected: true, message: 'Đã kết nối đấu trường.' });
  }

  storeToken() {
    try {
      if (this.token && this.room) sessionStorage.setItem(SESSION_KEY, this.token);
      else sessionStorage.removeItem(SESSION_KEY);
    } catch { /* Reconnection still works within this tab. */ }
  }

  send(type, values = {}) {
    if (!this.connected || this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ type, ...values }));
    return true;
  }

  // A caller can retain its own display buffer. Snapshots and unbuffered
  // results must remain independent, including the two suspension states.
  sample(now = performance.now(), output = []) {
    const latest = this.snapshots[this.snapshots.length - 1];
    if (!latest) { output.length = 0; return output; }
    // Render one snapshot behind, using local monotonic receive time so clocks
    // on different phones never affect vehicle positions.
    const target = now - 90;
    let before = this.snapshots[0], after = latest;
    for (const snapshot of this.snapshots) {
      if (snapshot.receivedAt <= target) before = snapshot;
      if (snapshot.receivedAt >= target) { after = snapshot; break; }
    }
    const amount = Math.max(0, Math.min(1, (target - before.receivedAt) / (after.receivedAt - before.receivedAt || 1)));
    if (this.snapshots.some(snapshot => snapshot.players === output)) output = [];
    for (let i = 0; i < after.players.length; i++) {
      const player = after.players[i];
      const previous = before.players[i]?.id === player.id ? before.players[i] : before.players.find(candidate => candidate.id === player.id);
      const cached = output[i];
      const same = cached?.id === player.id && this.displayPlayers.has(cached);
      const view = same ? cached : {};
      if (!same) this.displayPlayers.add(view);
      const state = interpolateState(previous?.state, player.state, amount, view.state || {});
      if (same) for (const key in view) if (!(key in player)) delete view[key];
      Object.assign(view, player);
      view.state = state;
      output[i] = view;
    }
    output.length = after.players.length;
    return output;
  }

  leave() {
    this.send('leave'); this.closed = true; this.connected = false;
    clearTimeout(this.timer); clearTimeout(this.handshakeTimer);
    this.socket?.close(); this.socket = null;
    this.pending?.reject(new Error('Đã rời đấu trường.')); this.pending = null;
    this.room = null; this.token = null; this.id = null; this.snapshots = []; this.storeToken();
  }
}
