import { GamePhysics, terrainHeight } from './physics.js';
import { GameRenderer, mapSVG } from './renderer.js';
import { lobbyVehicleArt } from './lobby-art.js';
import { GameAudio } from './audio.js';
import { vehicles, maps, characters, gameModes, bestKey, normalizeSave, arenaLoadout } from './catalog.js';
import { loadoutEffects, challengeProgress, recoverRollover } from './gameplay.js';
import { createShop } from './shop.js';
import { initPlatform, requestLandscape } from './app-platform.js';
import { ArenaClient, interpolateState, selectArenaSpectator } from './arena-client.js';
import { createArenaUI } from './arena-ui.js';

const elements = Object.create(null);
const $ = id => elements[id] || (elements[id] = document.getElementById(id));
const numberFormat = new Intl.NumberFormat('vi-VN');
const format = value => numberFormat.format(Math.floor(value));
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const STORAGE_KEY = 'hillrush-save-v1';
function loadSave() {
  try { return normalizeSave(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
  catch { return normalizeSave(); }
}
const save = loadSave();
const persist = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); } catch { /* A private browser can still play without persistent storage. */ } };
const audio = new GameAudio();
audio.enabled = save.sound;
const physicsOptions = () => ({ map: save.map, difficulty: save.difficulty, vehicle: save.vehicle, upgrades: save.upgrades[save.vehicle], parts: save.parts[save.vehicle] });
const physics = new GamePhysics(physicsOptions());
const renderer = new GameRenderer($('gameCanvas'));
let graphicsMode = 'auto';
try { graphicsMode = localStorage.getItem('hillrush-graphics') || 'auto'; } catch { /* Use automatic quality without storage. */ }
if (!['auto', 'low', 'medium', 'high'].includes(graphicsMode)) graphicsMode = 'auto';
renderer.setQuality(graphicsMode);
graphicsMode = renderer.qualityMode;
let mode = 'home';
let run = null;
let modal = null;
let previousFocus = null;
let modalResume = false;
let modalChanged = false;
let lobbyView = 'vehicles';
let vehicleIndex = vehicles.findIndex(v => v.id === save.vehicle);
let mapIndex = maps.findIndex(m => m.id === save.map);
const modalIds = { garage: 'garageModal', maps: 'mapsModal', settings: 'settingsModal', records: 'recordsModal' };
const modalCloseIds = { garage: 'closeGarageBtn', maps: 'closeMapsBtn', settings: 'closeSettingsBtn', records: 'closeRecordsBtn' };
let toastTimeout;
let lastTime = 0;
let accumulator = 0;
let renderAccumulator = 1 / 30;
let lastRenderTime = 0;
let renderTime = 0;
let hudTimer = 0;
let lastSceneMode = '';
let lastSceneWidth = 0;
let lastSceneHeight = 0;
let frameRequest = 0;
let sceneVersion = 0;
let lastSceneVersion = -1;
const SIMULATION_STEP = 1 / 120;
const previousState = {};
const visualState = {};
renderer.onInvalidate = invalidateScene;
let arenaState = null;
let arenaPlayers = [];
let arenaSpectatingId = null;
let arenaViewPlayer = null;
let arenaInputTimer = 0;
let arenaUiTimer = 0;
let arenaActionPending = false;
const arenaColors = ['#ec7249', '#65b9d2', '#b6d65c', '#c58dc9'];
const isArena = () => Boolean(run?.arena);
const raceState = () => isArena() ? arenaViewPlayer?.state || arenaState || physics.state : physics.state;
const keys = new Set();
const pointers = { gas: new Set(), brake: new Set(), boost: new Set() };
const input = { gas: 0, brake: 0, boost: 0 };
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
const show = (element, visible) => element.classList.toggle('hidden', !visible);
const currentMap = () => maps.find(m => m.id === save.map);
const currentVehicle = () => vehicles.find(v => v.id === save.vehicle);
const recordKey = () => bestKey(save.map, save.difficulty, save.gameMode);
const currentCharacter = () => characters.find(character => character.id === save.character) || characters[0];
const vehicleStyle = id => ({ ...save.styles[id], driver: currentCharacter() });
const shop = createShop(save, {
  onChange: () => { modalChanged = true; vehicleIndex = vehicles.findIndex(v => v.id === save.vehicle); persist(); updateProfile(); },
  onNotice: message => modal ? modalNotice(message) : toast(message),
  onSound: () => audio.click(),
});
const arena = new ArenaClient(handleArenaEvent);
const canDriveArena = () => isArena() && arena.connected && !arenaUI.isOpen && !document.hidden
  && arena.room?.status === 'racing' && arena.room.players.find(player => player.id === arena.id)?.status === 'racing';
const arenaUI = createArenaUI({
  onCreate: values => arenaRequest('create', values),
  onJoin: values => arenaRequest('join', values),
  onConfigure: values => arena.send('configure', values),
  onVehicle: vehicle => arena.send('vehicle', { vehicle }),
  onReady: ready => arena.send('ready', { ready }),
  onStart: () => { requestLandscape(); arena.send('start'); },
  onRematch: () => arena.send('rematch'),
  onSpectate: direction => {
    updateArenaView(direction);
    updateArenaRaceUI();
    updateHUD();
  },
  onLeave: home,
  onClose: home,
});

async function openArena() {
  if (modal) closeModal(false);
  if (mode !== 'home') home();
  arenaUI.setRoom(arena.room, arena.id);
  let name = 'Tay đua';
  try { name = localStorage.getItem('hillrush-arena-name') || name; } catch { /* Optional preference. */ }
  arenaUI.open({ name, map: save.map, difficulty: save.difficulty, code: new URL(location.href).searchParams.get('arena') || '' });
  try { await arena.connect(); } catch (error) { if (arenaUI.isOpen) arenaUI.showError(error.message); }
}

async function arenaRequest(type, values) {
  if (arenaActionPending || arena.room) return;
  arenaActionPending = true;
  try {
    arenaUI.showError('');
    try { localStorage.setItem('hillrush-arena-name', values.name); } catch { /* Optional preference. */ }
    await arena.connect();
    if (arenaUI.isOpen) arena.send(type, values);
  } catch (error) { if (arenaUI.isOpen) arenaUI.showError(error.message); }
  finally { arenaActionPending = false; }
}

function prepareArena(room) {
  recordBest(); persist(); clearInput();
  const loadout = arenaLoadout(room.players.find(player => player.id === arena.id)?.vehicle);
  physics.reset({ map: room.map, difficulty: room.difficulty, ...loadout });
  arenaState = physics.state; arenaPlayers = []; arenaSpectatingId = null; arenaViewPlayer = null;
  run = { arena: true, map: room.map, difficulty: room.difficulty, ...loadout,
    style: { paint: arenaColors[room.players.findIndex(player => player.id === arena.id)] || arenaColors[0] },
    fuel: 100, nitro: 100, coins: 0, pickups: [], distance: 0, peakSpeed: 0 };
  mode = 'arena'; accumulator = 0; arenaInputTimer = 0; arenaUiTimer = 0;
  renderer.reset(); arenaUI.close();
  audio.setEnabled(save.sound); if (save.sound) audio.unlock();
  $('gameStage').dataset.map = room.map;
  $('gameStage').classList.toggle('lunar', room.map === 'moon' || room.map === 'volcano');
  updateMode(); updateHUD();
}

function updateArenaView(direction = 0) {
  const target = arena.room?.status === 'racing'
    ? selectArenaSpectator(arenaPlayers, arena.id, arenaSpectatingId, direction) : null;
  arenaSpectatingId = target?.id || null;
  arenaViewPlayer = target || arenaPlayers.find(player => player.id === arena.id) || null;
}

function updateArenaRaceUI() {
  if (!arena.room) return;
  const latest = arena.snapshots.at(-1);
  arenaUI.updateRace({ ...arena.room,
    serverTime: latest ? latest.serverTime + performance.now() - latest.receivedAt : arena.room.serverTime,
  }, arena.id, { spectatingId: arenaSpectatingId });
}

function handleArenaEvent(event) {
  if (event.type === 'connection') {
    arenaUI.connection(event.message);
    if (!event.connected) clearInput();
    if (isArena()) {
      updateMode();
      if (!event.connected) toast(event.message, 5000);
      else { clearTimeout(toastTimeout); show($('toast'), false); }
    }
  } else if (event.type === 'error') {
    arenaUI.showError(event.message);
    if (!arenaUI.isOpen) toast(event.message);
  } else if (event.type === 'lost') {
    if (isArena()) { mode = 'home'; run = null; arenaState = null; arenaPlayers = []; audio.stop(); physics.reset(physicsOptions()); renderer.reset(); updateProfile(); updateMode(); }
    arenaUI.setRoom(null, arena.id); arenaUI.open(); arenaUI.showError(event.message);
  } else if (event.type === 'room') {
    const room = event.room;
    if (!room) {
      if (isArena()) { mode = 'home'; run = null; arenaState = null; arenaPlayers = []; audio.stop(); physics.reset(physicsOptions()); renderer.reset(); updateProfile(); updateMode(); }
      arenaUI.setRoom(null, arena.id);
      return;
    }
    if (room.status === 'lobby') {
      if (isArena()) { mode = 'home'; run = null; arenaState = null; arenaPlayers = []; audio.stop(); physics.reset(physicsOptions()); renderer.reset(); updateProfile(); updateMode(); }
      arenaUI.setRoom(room, arena.id); arenaUI.open();
    } else {
      if (!isArena()) prepareArena(room);
      arenaUI.setRoom(room, arena.id);
      if (room.status === 'finished') { clearInput(); audio.stop(); arenaUI.open(); }
      else arenaUI.close();
      updateMode();
    }
  } else if (event.type === 'snapshot' && isArena()) {
    const self = event.snapshot.players.find(player => player.id === arena.id);
    if (self) { run.fuel = self.fuel; run.nitro = self.nitro; run.distance = self.distance; }
    if (event.snapshot.status === 'finished' && !arenaUI.isOpen) {
      clearInput(); audio.stop(); arenaUI.setRoom(arena.room, arena.id); arenaUI.open();
    }
    updateMode();
  }
}

function toast(text, duration = 2600) {
  clearTimeout(toastTimeout);
  $('toast').textContent = text; show($('toast'), true);
  toastTimeout = setTimeout(() => show($('toast'), false), duration);
}

function updateWallet() {
  $('walletCoins').textContent = format(save.coins);
  $('modalCoins').textContent = format(save.coins);
}

function updateProfile() {
  const map = currentMap(), vehicle = currentVehicle();
  $('gameModeSelect').value = save.gameMode;
  const challenge = gameModes.find(item => item.id === save.gameMode);
  $('gameModeSelect').title = challenge.description;
  $('charactersBtn').title = `Nhân vật: ${currentCharacter().name}`;
  updateWallet();
  $('bestDistance').textContent = format(save.bests[recordKey()] || 0);
  $('vehicleName').textContent = vehicle.name;
  $('currentMapName').textContent = map.name;
  $('terrainLabel').textContent = `${map.name.toLocaleUpperCase('vi-VN')} · ${save.difficulty === 'extreme' ? 'CỰC HẠN' : 'THỬ THÁCH'}`;
  $('soundBtn').classList.toggle('muted', !save.sound);
  $('soundBtn').setAttribute('aria-pressed', String(save.sound));
  $('soundBtn').title = save.sound ? 'Tắt âm thanh' : 'Bật âm thanh';
  $('settingsSound').setAttribute('aria-checked', String(save.sound));
  $('gameStage').classList.toggle('lunar', save.map === 'moon' || save.map === 'volcano');
  $('gameStage').dataset.map = save.map;
  renderLobby();
}

function updateMode() {
  const active = mode !== 'home';
  const arenaRace = isArena();
  const arenaDriving = canDriveArena();
  if (arenaRace && !arenaDriving) clearInput();
  show($('homeOverlay'), mode === 'home');
  show($('gameHud'), active && !arenaRace);
  show($('pauseBtn'), mode === 'playing' && !arenaRace);
  show($('driveControls'), mode === 'playing' || arenaDriving);
  show($('raceActions'), active);
  show($('speedometer'), active && !arenaRace);
  show($('soloObjective'), active && !arenaRace && Boolean(run) && run.gameMode !== 'endless');
  show($('boostBtn'), (mode === 'playing' || arenaDriving) && run?.parts.boost === 'nitro');
  show($('arenaExitBtn'), arenaRace);
  show($('raceGarageBtn'), !arenaRace);
  show($('raceMapsBtn'), !arenaRace);
  document.body.classList.toggle('arena-race', arenaRace);
  $('pauseBtn').disabled = mode === 'ending' || mode === 'result';
  show($('pauseOverlay'), mode === 'paused' && !modal && !arenaRace);
  show($('resultOverlay'), mode === 'result' && !modal);
  $('gameStage').classList.toggle('is-playing', active);
  $('gameStage').classList.toggle('is-home', !active);
  document.body.classList.toggle('in-race', active);
  document.body.dataset.mode = mode;
  updateDock();
  if (mode === 'playing' || mode === 'ending' || mode === 'arena') requestFrame();
  else invalidateScene();
}

function updateDock() {
  const active = modal === 'garage' ? ({ parts: 'shop', style: 'shop', characters: 'shop', vehicles: 'vehicles', upgrades: 'upgrades' }[shop.getTab()]) : modal === 'maps' ? 'maps' : lobbyView;
  document.querySelectorAll('[data-menu]').forEach(button => {
    const selected = button.dataset.menu === active;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function renderLobby() {
  const stage = lobbyView === 'maps';
  const items = stage ? maps : vehicles;
  const index = stage ? mapIndex : vehicleIndex;
  const item = items[index];
  const current = stage ? save.map : save.vehicle;
  $('lobbyEyebrow').textContent = stage ? 'CHỌN ĐIỂM ĐẾN TIẾP THEO' : 'MỘT CHIẾC XE. VẠN CON DỐC.';
  $('lobbyTitle').textContent = item.name.toLocaleUpperCase('vi-VN');
  $('lobbyDescription').textContent = item.description;
  const art = entry => stage ? mapSVG(entry.id).replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ') : lobbyVehicleArt(entry.id, vehicleStyle(entry.id), save.parts[entry.id]);
  const card = (entry, offset) => {
    const owned = stage || save.unlocked.includes(entry.id);
    const selected = current === entry.id;
    return `<button type="button" class="showcase-card ${offset ? 'side-card' : 'center-card'} ${offset < 0 ? 'previous-card' : offset > 0 ? 'next-card' : ''}${selected ? ' chosen' : ''}" data-carousel-offset="${offset}" aria-label="${offset ? 'Xem ' : owned ? 'Chọn ' : 'Mở khóa '}${entry.name}">
      ${offset ? `<span class="showcase-name">${entry.name}</span>` : ''}
      <span class="showcase-art ${stage ? 'map-showcase' : 'vehicle-showcase'}">${art(entry)}</span>
      <span class="showcase-status">${selected ? '<span class="status-dot"></span> ĐANG CHỌN' : owned ? 'CHỌN ' + (stage ? 'ĐỊA HÌNH' : 'XE NÀY') : `${icon('coin')} ${format(entry.price)} XU`}</span>
      ${!owned ? `<span class="showcase-lock">${icon('lock')}</span>` : ''}
    </button>`;
  };
  $('carouselContent').innerHTML = `<button class="carousel-arrow arrow-previous" type="button" data-carousel-step="-1" aria-label="${stage ? 'Địa hình' : 'Xe'} trước">${icon('chevron')}</button>${[-1,0,1].map(offset => card(items[(index + offset + items.length) % items.length], offset)).join('')}<button class="carousel-arrow arrow-next" type="button" data-carousel-step="1" aria-label="${stage ? 'Địa hình' : 'Xe'} tiếp theo">${icon('chevron')}</button>`;
  $('carouselDots').innerHTML = items.map((entry, i) => `<button type="button" class="carousel-dot${i === index ? ' active' : ''}" data-carousel-index="${i}" aria-label="Xem ${entry.name}" aria-pressed="${i === index}"></button>`).join('');
  show($('vehicleCatalogBtn'), !stage); show($('lobbyDifficulty'), stage);
  document.querySelectorAll('[data-difficulty]').forEach(button => {
    const selected = button.dataset.difficulty === save.difficulty;
    button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected));
  });
}

function moveCarousel(step) {
  const items = lobbyView === 'maps' ? maps : vehicles;
  if (lobbyView === 'maps') mapIndex = (mapIndex + step + items.length) % items.length;
  else vehicleIndex = (vehicleIndex + step + items.length) % items.length;
  renderLobby(); audio.click();
}

function selectCarousel() {
  if (lobbyView === 'maps') {
    const next = maps[mapIndex];
    if (save.map !== next.id) { save.map = next.id; persist(); physics.reset(physicsOptions()); renderer.reset(); updateProfile(); }
    toast(`Đã chọn ${next.name}. Sẵn sàng lên đường!`);
  } else {
    const next = vehicles[vehicleIndex];
    if (save.vehicle !== next.id && shop.selectVehicle(next.id)) { physics.reset(physicsOptions()); renderer.reset(); }
  }
  audio.click();
}

function renderRecords() {
  recordBest();
  const best = Math.max(0, ...maps.flatMap(map => ['hard', 'extreme'].map(difficulty => save.bests[bestKey(map.id, difficulty, save.gameMode)] || 0)));
  $('recordSummary').innerHTML = `<span>${icon('trophy')}<strong>${format(best)}<small>m · XA NHẤT</small></strong></span><span><strong>${format(save.runs)}<small>CHUYẾN ĐI</small></strong></span><span><strong>${save.unlocked.length} / ${vehicles.length}<small>XE ĐÃ MỞ KHÓA</small></strong></span>`;
  $('recordGrid').innerHTML = maps.map(map => `<article class="record-card"><div class="record-art">${mapSVG(map.id)}</div><div><h3>${map.name}</h3><p>Thử thách <strong>${format(save.bests[bestKey(map.id, 'hard', save.gameMode)] || 0)} m</strong></p><p>Cực hạn <strong>${format(save.bests[bestKey(map.id, 'extreme', save.gameMode)] || 0)} m</strong></p></div></article>`).join('');
  $('recordGrid').nextElementSibling.textContent = `Kỷ lục quãng đường · ${gameModes.find(item => item.id === save.gameMode).name} · Lưu riêng theo địa hình và độ khó.`;
}

function clearInput() {
  keys.clear(); pointers.gas.clear(); pointers.brake.clear(); pointers.boost.clear();
  input.gas = 0; input.brake = 0; input.boost = 0;
  $('gasBtn').classList.remove('pressed'); $('brakeBtn').classList.remove('pressed');
  $('boostBtn').classList.remove('pressed');
}

function readInput() {
  if (isArena() && !canDriveArena()) { clearInput(); return; }
  input.gas = Number(pointers.gas.size > 0 || ['ArrowRight', 'KeyD', 'ArrowUp', 'KeyW'].some(k => keys.has(k)));
  input.brake = Number(pointers.brake.size > 0 || ['ArrowLeft', 'KeyA', 'ArrowDown', 'KeyS'].some(k => keys.has(k)));
  input.boost = Number(pointers.boost.size > 0 || keys.has('KeyN') || keys.has('ShiftLeft'));
  $('gasBtn').classList.toggle('pressed', !!input.gas);
  $('brakeBtn').classList.toggle('pressed', !!input.brake);
  $('boostBtn').classList.toggle('pressed', !!input.boost && run?.nitro > 0);
}

function recordBest() {
  if (!run || isArena()) return;
  const distance = Math.floor(mode === 'ending' || mode === 'result' ? run.distance : physics.state.distance);
  const key = bestKey(run.map, run.difficulty, run.gameMode);
  if (distance > (save.bests[key] || 0)) save.bests[key] = distance;
}

function home() {
  arena.leave(); arenaUI.close(); arenaUI.setRoom(null, null);
  arenaState = null; arenaPlayers = []; arenaSpectatingId = null; arenaViewPlayer = null;
  recordBest(); persist(); mode = 'home'; run = null;
  clearTimeout(toastTimeout); show($('toast'), false);
  clearInput(); renderer.reset(); audio.stop();
  physics.reset(physicsOptions());
  updateProfile(); updateMode();
}

function start() {
  if (isArena() || arenaUI.isOpen) return;
  if (window.matchMedia('(orientation: portrait) and (max-width: 900px)').matches) return;
  if (mode === 'home' && !modal) {
    if (lobbyView === 'vehicles' && save.vehicle !== vehicles[vehicleIndex].id && !shop.selectVehicle(vehicles[vehicleIndex].id)) return;
    if (lobbyView === 'maps') { save.map = maps[mapIndex].id; updateProfile(); }
  }
  requestLandscape();
  if (modal) closeModal(false);
  recordBest(); save.runs++; persist();
  clearInput();
  physics.reset(physicsOptions());
  renderer.reset(); accumulator = 0;
  resetVisualState();
  run = {
    map: save.map, difficulty: save.difficulty, vehicle: save.vehicle, fuel: 100, coins: 0, pickups: [], spawnX: 21, group: 0,
    parts: { ...save.parts[save.vehicle] }, upgrades: { ...save.upgrades[save.vehicle] }, style: vehicleStyle(save.vehicle),
    gameMode: save.gameMode, character: save.character, stuntScore: 0, pendingStunt: 0, challengeReward: 0,
    finishDistance: save.gameMode === 'sprint' ? gameModes.find(item => item.id === 'sprint').target : null,
    effects: loadoutEffects(save.parts[save.vehicle], save.upgrades[save.vehicle]),
    recoveries: loadoutEffects(save.parts[save.vehicle], save.upgrades[save.vehicle]).recoveries,
    nextFuel: 80, fuelIndex: 0, emptyTime: 0, saveTimer: 0, milestone: 0, endTime: 0,
    bestAtStart: save.bests[recordKey()] || 0, previousAir: 0, airBonus: 0, nitro: 100, peakSpeed: 0,
    takeoffAngle: 0, lastFlip: 0, airborne: false, distance: 0, lastLandingId: 0,
  };
  spawnPickups(); mode = 'playing'; updateMode(); updateHUD();
  audio.setEnabled(save.sound); if (save.sound) audio.unlock();
  const challenge = gameModes.find(item => item.id === run.gameMode);
  toast(run.gameMode !== 'endless' ? challenge.description : save.map === 'moon' ? 'Nhả ga khi bay. Phanh để hạ đầu xe trước khi tiếp đất.' : 'Dốc gắt phía trước! Nhả ga trước đỉnh dốc · Phanh để hạ đầu xe.', 4500);
  $('startBtn').blur(); $('retryBtn').blur();
}

function pause() {
  if (mode !== 'playing') return;
  clearTimeout(toastTimeout); show($('toast'), false);
  mode = 'paused'; clearInput(); audio.update({ speed: 0, gas: 0, paused: true }); updateMode();
  if (!modal) $('resumeBtn').focus({ preventScroll: true });
}

function resume() {
  if (mode !== 'paused' || modal) return;
  clearInput(); accumulator = 0; mode = 'playing'; updateMode();
  resetVisualState();
  $('resumeBtn').blur();
}

function endRun(reason) {
  if (mode !== 'playing') return;
  clearTimeout(toastTimeout); show($('toast'), false);
  run.distance = physics.state.distance;
  run.elapsed = physics.state.time;
  if (reason === 'complete') {
    run.challengeReward = gameModes.find(item => item.id === run.gameMode).reward;
    earn(run.challengeReward);
  }
  mode = 'ending'; run.reason = reason; run.endTime = 0;
  clearInput(); recordBest(); persist(); updateProfile(); updateMode();
  if (reason === 'crash') audio.crash(); else if (reason === 'complete') audio.jump(); else audio.stop();
  renderer.shake = reason === 'crash' ? 10 : 0;
  if (reason === 'crash' || reason === 'complete') renderer.burst(physics.state.x, physics.state.y + 0.6, reason === 'complete' ? '#f9d276' : '#e7c489', 18);
}

function showResult() {
  mode = 'result';
  const distance = Math.floor(run.distance);
  const newRecord = distance > run.bestAtStart;
  const challenge = gameModes.find(item => item.id === run.gameMode);
  $('resultTitle').textContent = run.reason === 'complete' ? 'Chinh phục thử thách!' : run.reason === 'timeout' ? 'Hết giờ. Thử lại nào!' : run.reason === 'fuel' ? 'Hết xăng, vẫn còn đam mê.' : newRecord && distance > 10 ? 'Một kỷ lục mới!' : 'Lật xe. Đừng lật ý chí!';
  $('resultTitle').nextElementSibling.textContent = run.reason === 'complete' ? `${challenge.name} hoàn thành · Thưởng ${format(run.challengeReward)} xu!` : run.reason === 'timeout' ? challenge.description : run.reason === 'fuel' ? 'Nhớ nhặt bình xăng màu đỏ trên đường nhé.' : 'Nhả ga khi bay. Phanh nhẹ để hạ đầu xe trước khi tiếp đất.';
  $('resultChallenge').textContent = `${challenge.name} · ${run.elapsed.toFixed(1)} giây${run.gameMode === 'stunt' ? ` · ${format(run.stuntScore)} / ${challenge.target} điểm` : ''}`;
  show($('resultChallenge'), run.gameMode !== 'endless');
  $('resultDistance').textContent = format(distance);
  $('resultCoins').textContent = format(run.coins);
  $('resultBest').textContent = format(save.bests[bestKey(run.map, run.difficulty, run.gameMode)] || 0);
  updateMode(); audio.stop(); $('retryBtn').focus({ preventScroll: true });
}

function spawnPickups() {
  const ahead = physics.state.x + 110;
  while (run.spawnX < ahead) {
    for (let i = 0; i < 5; i++) {
      const x = run.spawnX + i * 1.25;
      run.pickups.push({ type: 'coin', x, y: terrainHeight(x, run.map, run.difficulty) + 1.45 + Math.sin(i / 4 * Math.PI) * 0.45, value: run.group % 5 === 4 ? 25 : 10, collected: false });
    }
    run.spawnX += 18; run.group++;
  }
  // Fuel spacing grows slowly as the hills get harder.
  while (run.nextFuel < ahead) {
    const x = run.nextFuel;
    run.pickups.push({ type: 'fuel', x, y: terrainHeight(x, run.map, run.difficulty) + 1.2, collected: false });
    run.fuelIndex++; run.nextFuel += 95 + Math.min(run.fuelIndex * 10, 100);
  }
  if (run.pickups.length > 160) run.pickups = run.pickups.filter(p => p.x > physics.state.x - 25);
}

function earn(value) {
  run.coins += value; save.coins += value; updateWallet();
}

function step(dt) {
  const boosting = input.boost && input.gas && run.nitro > 0 && run.parts.boost === 'nitro' && run.fuel > 0;
  const s = physics.update(dt, { gas: run.fuel > 0 ? input.gas : 0, brake: input.brake, boost: Number(boosting) });
  run.nitro = clamp(run.nitro + dt * (boosting ? -run.effects.nitroDrain : run.effects.nitroRecovery), 0, 100);
  run.fuel = Math.max(0, run.fuel - dt * (0.95 + input.gas * 1.5 + s.speed * 0.045 + (boosting ? 1 : 0)) * run.effects.fuelDrain);
  run.peakSpeed = Math.max(run.peakSpeed, Math.abs(s.vx) * 3.6);
  spawnPickups();
  for (const item of run.pickups) {
    const radius = item.type === 'fuel' ? 1.65 : run.effects.coinRadius;
    if (item.collected || Math.abs(item.x - s.x) > radius) continue;
    const dx = item.x - s.x, dy = item.y - (s.y + 0.22);
    if (dx * dx + dy * dy < radius * radius) {
      item.collected = true;
      if (item.type === 'coin') {
        const value = Math.round(item.value * run.effects.coinMultiplier);
        earn(value); audio.coin(); renderer.burst(item.x, item.y, '#f9d276', 5);
        if (value >= 25) renderer.floating(item.x, item.y + 0.4, `+${value}`);
      } else {
        run.fuel = 100; run.emptyTime = 0; audio.fuel();
        renderer.burst(item.x, item.y, '#f2a06c', 15); renderer.floating(item.x, item.y + 0.5, 'ĐẦY BÌNH!', '#f7e0ac'); toast('Đã tiếp đầy xăng. Đi tiếp thôi!');
      }
    }
  }
  const milestone = Math.floor(s.distance / 100);
  if (milestone > run.milestone) {
    run.milestone = milestone; const bonus = run.difficulty === 'extreme' ? 150 : 100; earn(bonus); audio.coin();
    renderer.floating(s.x, s.y + 2, `${milestone * 100} m · +${bonus} XU`, '#fff0b0');
    if (milestone === 1) toast(`100 mét đầu tiên! +${bonus} xu cho tay lái bản lĩnh.`);
  }
  if (!s.onGround && !run.airborne) {
    run.airborne = true; run.takeoffAngle = s.angle; run.lastFlip = 0; run.airBonus = 0; run.pendingStunt = 0;
  }
  if (run.airborne && !s.onGround) {
    const airBonus = Math.floor(s.airtime / 0.85);
    if (airBonus > run.airBonus) {
      run.pendingStunt += (airBonus - run.airBonus) * 25;
      run.airBonus = airBonus; earn(10); renderer.floating(s.x, s.y + 1.7, 'BAY XA! +10');
    }
    const flips = Math.floor(Math.abs(s.angle - run.takeoffAngle) / (Math.PI * 2));
    if (flips > run.lastFlip) {
      run.pendingStunt += (flips - run.lastFlip) * 150;
      run.lastFlip = flips; earn(50); audio.jump(); renderer.floating(s.x, s.y + 2.1, 'LỘN VÒNG! +50', '#f9ce73');
    }
  }
  // A physics touchdown is emitted once per flight, even when one wheel
  // briefly lifts again as the suspension rebounds.
  if (s.landingId > run.lastLandingId) {
    run.lastLandingId = s.landingId;
    if (!s.crashed) {
      audio.land(s.landingImpact, run.map);
      if (s.landingAirTime > 0.5 && s.landingAngle < 0.2 && s.landingQuality !== 'hard') {
        run.pendingStunt += 30;
        renderer.floating(s.x, s.y + 1.9, 'TIẾP ĐẤT ÊM', '#e8f2cc');
      }
    }
  }
  if (s.onGround && run.airborne) {
    run.airborne = false;
    if (!s.crashed && run.pendingStunt > 0) {
      run.stuntScore += run.pendingStunt;
      if (run.gameMode === 'stunt') renderer.floating(s.x, s.y + 2.5, `+${run.pendingStunt} ĐIỂM`, '#bfe6d7');
    }
    run.pendingStunt = 0;
  }
  run.emptyTime = run.fuel <= 0 ? run.emptyTime + dt : 0;
  const progress = challengeProgress(run, s);
  if (s.crashed) {
    if (recoverRollover(physics, run)) {
      run.pendingStunt = 0;
      resetVisualState();
      renderer.burst(s.x, s.y + 0.6, '#bfe6d7', 12);
      toast('Khung chống lật đã cứu xe! Mỗi lượt dùng được một lần.', 3500);
    } else endRun('crash');
  } else if (progress.complete) endRun('complete');
  else if (progress.expired) endRun('timeout');
  else if (run.emptyTime > 8 || run.emptyTime > 1.7 && s.speed < 0.8) endRun('fuel');
  run.saveTimer += dt;
  if (run.saveTimer > 2) { run.saveTimer = 0; recordBest(); persist(); }
}

function updateHUD() {
  if (!run) return;
  const s = raceState();
  const distanceCovered = mode === 'ending' || mode === 'result' ? run.distance : s.distance;
  setHUDText('distanceValue', format(distanceCovered));
  setHUDText('runCoins', format(run.coins));
  setHUDText('fuelValue', `${Math.ceil(run.fuel)}%`);
  $('fuelFill').style.transform = `scaleX(${clamp(run.fuel / 100, 0, 1).toFixed(3)})`;
  $('fuelFill').classList.toggle('low', run.fuel < 24);
  const speed = Math.abs(s.vx) * 3.6;
  const gaugeMax = Math.max(120, Math.ceil(physics.maxSpeed * 3.6 / 40) * 40);
  setHUDText('speedValue', Math.round(speed));
  setHUDText('speedMax', gaugeMax);
  $('speedNeedle').setAttribute('transform', `rotate(${-50 + clamp(speed / gaugeMax, 0, 1) * 180} 90 91)`);
  $('speedometer').setAttribute('aria-label', `Tốc độ ${Math.round(speed)} ki lô mét trên giờ`);
  setHUDText('gearValue', s.vx < -0.4 ? 'R' : speed < 1 ? 'N' : `${Math.min(run.parts.gearbox === 'long' ? 6 : 5, 1 + Math.floor(speed / 24))}`);
  $('boostFill').style.transform = `scaleX(${clamp(run.nitro / 100, 0, 1).toFixed(3)})`;
  $('boostBtn').classList.toggle('depleted', run.nitro < 2);
  if (isArena()) {
    const player = arena.room?.players.find(candidate => candidate.id === arena.id);
    const raceHint = arenaSpectatingId ? `ĐANG XEM: ${arenaViewPlayer.name}`
      : player?.status === 'finished' ? 'ĐÃ VỀ ĐÍCH · ĐANG CHỜ KẾT QUẢ'
        : player && !['racing', 'waiting'].includes(player.status) ? 'ĐÃ DỪNG ĐUA · ĐANG CHỜ KẾT QUẢ'
          : `ĐÍCH ${arena.room?.distance || 300} m · XE ĐỐI THỦ KHÔNG VA CHẠM`;
    setHUDText('terrainLabel', `${maps.find(m => m.id === run.map).name.toLocaleUpperCase('vi-VN')} · ${raceHint}`);
    return;
  }
  setHUDText('bestDistance', format(Math.max(save.bests[bestKey(run.map, run.difficulty, run.gameMode)] || 0, distanceCovered)));
  const progress = challengeProgress(run, mode === 'ending' || mode === 'result' ? { ...s, time: run.elapsed, distance: run.distance } : s);
  if (run.gameMode !== 'endless') {
    setHUDText('objectiveName', progress.challenge.name);
    setHUDText('objectiveProgress', `${format(progress.value)} / ${progress.challenge.target} ${run.gameMode === 'stunt' ? 'điểm' : 'm'}`);
    setHUDText('objectiveTimer', `${Math.ceil(progress.remaining)}s`);
    $('objectiveFill').style.transform = `scaleX(${progress.fraction.toFixed(3)})`;
  }
  const next = run.pickups.find(p => p.type === 'fuel' && !p.collected && p.x > s.x - 1.5);
  const distance = Math.max(0, Math.round((next?.x ?? run.nextFuel) - s.x));
  setHUDText('terrainLabel', `${maps.find(m => m.id === run.map).name.toLocaleUpperCase('vi-VN')} · XĂNG TIẾP THEO: ${distance} m`);
}

function setHUDText(id, value) {
  const element = $(id), text = String(value);
  if (element.textContent !== text) element.textContent = text;
}

function resetVisualState() {
  interpolateState(null, physics.state, 1, previousState);
  interpolateState(null, physics.state, 1, visualState);
}

function requestFrame() {
  if (!frameRequest && !document.hidden) frameRequest = requestAnimationFrame(frame);
}

function invalidateScene() {
  sceneVersion++;
  requestFrame();
}

function frame(timestamp) {
  frameRequest = 0;
  if (document.hidden) { lastTime = 0; lastRenderTime = 0; return; }
  const dt = lastTime ? clamp((timestamp - lastTime) / 1000, 0, 0.05) : 1 / 60;
  lastTime = timestamp;
  if (mode === 'home' || mode === 'playing' || mode === 'ending' || mode === 'arena') renderTime += dt;
  if (isArena()) {
    arenaPlayers = arena.sample().map(player => {
      const current = arena.room?.players.find(candidate => candidate.id === player.id);
      return { ...player, vehicle: current?.vehicle || player.vehicle, status: current?.status || player.status, connected: current?.connected ?? player.connected };
    });
    const self = arenaPlayers.find(player => player.id === arena.id);
    if (self) { arenaState = self.state; run.fuel = self.fuel; run.nitro = self.nitro; run.distance = self.distance; run.peakSpeed = Math.max(run.peakSpeed, Math.abs(self.state.vx) * 3.6); }
    updateArenaView();
    arenaInputTimer += dt; arenaUiTimer += dt;
    if (arenaInputTimer >= 0.05) {
      arenaInputTimer = 0;
      const driving = canDriveArena();
      arena.send('input', { gas: driving ? input.gas : 0, brake: driving ? input.brake : 0, boost: driving ? input.boost : 0 });
    }
    if (arenaUiTimer >= 0.1) {
      arenaUiTimer = 0;
      updateArenaRaceUI();
      updateHUD();
    }
  }
  if (mode === 'playing') {
    accumulator += dt;
    while (accumulator + 1e-9 >= SIMULATION_STEP && mode === 'playing') {
      // Keep interpolation separate from live collision, reward and fuel state.
      interpolateState(null, physics.state, 1, previousState);
      step(SIMULATION_STEP);
      accumulator = Math.max(0, accumulator - SIMULATION_STEP);
    }
  } else if (mode === 'ending') {
    physics.update(dt, { brake: run.reason === 'crash' ? 1 : 0 }); run.endTime += dt;
    if (run.endTime > 1.05) showResult();
  }
  // Schedule continuous audio once per display frame, not per physics substep.
  if (mode === 'playing' || mode === 'arena') {
    const s = raceState();
    audio.update({ speed: s.speed, gas: arenaSpectatingId ? Math.abs(s.vx) > 0.5 : input.gas && run.fuel > 0, onGround: s.onGround,
      airHeight: s.airHeight, load: ((s.wheels[0].load || 0) + (s.wheels[1].load || 0)) * 0.5,
      map: run.map, paused: mode === 'arena' && (arena.room?.status !== 'racing' || !arena.connected || arenaUI.isOpen || s.crashed) });
  }
  if (mode === 'playing' || mode === 'ending') {
    hudTimer += dt;
    if (hudTimer > (renderer.quality === 'low' ? 0.12 : 0.075) && run) { hudTimer = 0; updateHUD(); }
  }
  const animated = !modal && !arenaUI.isOpen && (mode === 'playing' || mode === 'ending' || mode === 'arena');
  const resized = renderer.width !== lastSceneWidth || renderer.height !== lastSceneHeight;
  const invalidated = sceneVersion !== lastSceneVersion;
  renderAccumulator = animated ? Math.min(0.12, renderAccumulator + dt) : 0;
  // 30 divides a 60 Hz display evenly; 45 produces alternating frame lengths.
  const targetFps = renderer.quality === 'high' ? 60 : 30;
  if (animated || mode !== lastSceneMode || resized || invalidated) {
    if (mode !== lastSceneMode || resized || invalidated || renderAccumulator + 1e-9 >= 1 / targetFps) {
      const renderedVersion = sceneVersion;
      const renderDt = lastRenderTime ? clamp((timestamp - lastRenderTime) / 1000, 0, 0.12) : dt;
      lastRenderTime = timestamp;
      // Consume near-exact intervals too; a floating-point remainder just below
      // one interval would otherwise render again on the following callback.
      renderAccumulator = Math.max(0, renderAccumulator - Math.floor((renderAccumulator + 1e-9) * targetFps) / targetFps);
      const viewId = isArena() ? arenaSpectatingId || arena.id : null;
      const viewStyle = isArena() ? { paint: arenaColors[arena.room.players.findIndex(player => player.id === viewId)] || arenaColors[0] } : run?.style || vehicleStyle(save.vehicle);
      const state = mode === 'playing' ? interpolateState(previousState, physics.state, clamp(accumulator / SIMULATION_STEP, 0, 1), visualState) : raceState();
      const viewVehicle = isArena() ? arenaViewPlayer?.vehicle || run.vehicle : run?.vehicle || save.vehicle;
      renderer.render({ state, mode: mode === 'arena' ? 'playing' : mode, map: run?.map || save.map, difficulty: run?.difficulty || save.difficulty, vehicle: viewVehicle, style: viewStyle, parts: run?.parts || save.parts[save.vehicle], boost: !!state.boosting, pickups: run?.pickups || [], time: renderTime, dt: renderDt, displayDt: dt, gas: arenaSpectatingId ? Math.abs(state.vx) > 0.5 : !!input.gas,
        opponents: isArena() ? arenaPlayers.filter(player => player.id !== viewId).map(player => ({ ...player, self: player.id === arena.id, style: { paint: arenaColors[arena.room.players.findIndex(candidate => candidate.id === player.id)] || arenaColors[1] } })) : [],
        finishDistance: isArena() ? (arena.room?.distance || 300) : run?.finishDistance ?? null,
        cameraTargetId: viewId, playerIsSelf: !arenaSpectatingId,
        playerLabel: isArena() ? arena.room?.players.find(player => player.id === viewId)?.name : null });
      lastSceneVersion = renderedVersion;
    }
    lastSceneMode = mode; lastSceneWidth = renderer.width; lastSceneHeight = renderer.height;
  }
  if (document.body.dataset.graphics !== renderer.quality) document.body.dataset.graphics = renderer.quality;
  if (mode === 'playing' || mode === 'ending' || isArena() && arena.room?.status !== 'finished') requestFrame();
  else { lastTime = 0; lastRenderTime = 0; }
}

function renderMaps() {
  $('mapGrid').innerHTML = maps.map(map => `<article class="map-card${map.id === save.map ? ' selected' : ''}">${map.id === save.map ? '<span class="selected-badge">ĐANG KHÁM PHÁ</span>' : ''}<div class="card-art">${mapSVG(map.id)}</div><span class="card-kicker">${map.number} / ${map.difficulty}</span><h3>${map.name}</h3><p>${map.detail}</p><p style="margin-top:8px">Kỷ lục: <strong>${format(save.bests[bestKey(map.id, save.difficulty, save.gameMode)] || 0)} m</strong></p><button class="card-action" data-map="${map.id}" ${map.id === save.map ? 'disabled' : ''}>${map.id === save.map ? 'ĐANG CHỌN' : 'CHỌN ĐƯỜNG ĐUA'} ${icon('arrow')}</button></article>`).join('');
  document.querySelectorAll('[data-difficulty]').forEach(button => { const active = button.dataset.difficulty === save.difficulty; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
  $('difficultyNote').textContent = save.difficulty === 'extreme' ? 'CỰC HẠN: dốc cao hơn 22%, gồ ghề hơn. Thưởng mỗi mốc 100 m tăng lên 150 xu.' : 'THỬ THÁCH: dốc gắt từ chặng đầu. Thưởng mỗi mốc 100 m là 100 xu. Điều tiết ga để đi xa.';
}

async function openModal(type) {
  if (!modalIds[type]) return;
  const returnToRace = mode === 'playing' || (modal && modalResume && !modalChanged);
  if (modal) closeModal(false);
  previousFocus = document.activeElement;
  modalResume = Boolean(returnToRace && (mode === 'playing' || mode === 'paused')); modalChanged = false;
  if (mode === 'playing') pause();
  modal = type;
  if (type === 'garage') shop.render();
  else if (type === 'maps') renderMaps();
  else if (type === 'records') renderRecords();
  show($(modalIds[type]), true);
  document.body.dataset.modal = type;
  document.body.classList.add('modal-open');
  document.querySelectorAll('[data-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.view === type));
  updateMode(); audio.click();
  $(modalCloseIds[type]).focus({ preventScroll: true });
}

function closeModal(shouldResume = true) {
  if (!modal) return;
  Object.values(modalIds).forEach(id => show($(id), false));
  document.body.classList.remove('modal-open'); modal = null;
  delete document.body.dataset.modal;
  document.querySelectorAll('[data-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.view === 'play'));
  if (modalChanged) home();
  else if (shouldResume && modalResume && mode === 'paused') resume();
  else updateMode();
  previousFocus?.focus({ preventScroll: true });
  modalResume = false; modalChanged = false;
}

function modalNotice(message) {
  const note = $(modalIds[modal]).querySelector('.modal-note');
  if (!note) { toast(message); return; }
  note.innerHTML = `${icon('coin')}${message}`;
  note.title = message;
  note.setAttribute('role', 'status');
  note.classList.add('notice-active');
}

document.querySelectorAll('[data-difficulty]').forEach(button => button.addEventListener('click', () => {
  if (save.difficulty === button.dataset.difficulty) return;
  save.difficulty = button.dataset.difficulty; modalChanged = true; persist(); updateProfile(); renderMaps(); audio.click();
  if (!modal && mode === 'home') { physics.reset(physicsOptions()); renderer.reset(); }
}));
$('mapGrid').addEventListener('click', event => {
  const button = event.target.closest('[data-map]'); if (!button) return;
  save.map = button.dataset.map; modalChanged = true; persist(); updateProfile(); renderMaps(); audio.click();
  mapIndex = maps.findIndex(m => m.id === save.map); renderLobby();
  closeModal(false); toast(`Điểm đến mới: ${currentMap().name}. Sẵn sàng lên đường!`);
});

for (const [id, action] of [
  ['startBtn', start], ['retryBtn', start], ['restartBtn', start], ['pauseBtn', pause], ['resumeBtn', resume], ['arenaBtn', openArena], ['arenaExitBtn', home],
  ['openGarageBtn', () => openModal('garage')], ['resultGarageBtn', () => openModal('garage')],
  ['raceGarageBtn', () => openModal('garage')], ['raceMapsBtn', () => openModal('maps')], ['homeBtn', home],
  ['openMapsBtn', () => openModal('maps')], ['closeGarageBtn', () => closeModal()], ['closeMapsBtn', () => closeModal()],
  ['settingsBtn', () => openModal('settings')], ['recordsBtn', () => openModal('records')],
  ['closeSettingsBtn', () => closeModal()], ['closeRecordsBtn', () => closeModal()],
  ['pauseSettingsBtn', () => openModal('settings')], ['pauseHomeBtn', home], ['resultHomeBtn', home],
  ['vehicleCatalogBtn', () => openGarageTab('vehicles')], ['styleBtn', () => openGarageTab('style')],
  ['charactersBtn', () => openGarageTab('characters')],
]) $(id).addEventListener('click', action);

$('gameModeSelect').addEventListener('change', event => {
  if (mode !== 'home' || !gameModes.some(item => item.id === event.target.value)) return;
  save.gameMode = event.target.value;
  persist(); updateProfile(); audio.click();
  toast(gameModes.find(item => item.id === save.gameMode).description, 4500);
});

function openGarageTab(tab) {
  shop.setTab(tab); openModal('garage');
}
for (const [id, tab] of [['shopMenuBtn', 'parts'], ['tuneMenuBtn', 'upgrades']]) $(id).addEventListener('click', () => openGarageTab(tab));
for (const [id, view] of [['stageMenuBtn', 'maps'], ['vehicleMenuBtn', 'vehicles']]) $(id).addEventListener('click', () => {
  if (modal) closeModal(false);
  if (mode !== 'home') home();
  lobbyView = view;
  if (view === 'maps') mapIndex = maps.findIndex(m => m.id === save.map);
  else vehicleIndex = vehicles.findIndex(v => v.id === save.vehicle);
  renderLobby(); updateDock(); audio.click();
});
$('homeOverlay').addEventListener('click', event => {
  const step = event.target.closest('[data-carousel-step]');
  const dot = event.target.closest('[data-carousel-index]');
  const card = event.target.closest('[data-carousel-offset]');
  if (step) moveCarousel(Number(step.dataset.carouselStep));
  else if (dot) { if (lobbyView === 'maps') mapIndex = Number(dot.dataset.carouselIndex); else vehicleIndex = Number(dot.dataset.carouselIndex); renderLobby(); }
  else if (card) { const offset = Number(card.dataset.carouselOffset); if (offset) moveCarousel(offset); else selectCarousel(); }
});
$('garageModal').addEventListener('click', event => { if (event.target.closest('[data-garage-tab]')) updateDock(); });
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.view === 'play') { if (modal) closeModal(); return; }
  openModal(button.dataset.view);
}));
for (const id of Object.values(modalIds)) $(id).addEventListener('click', e => { if (e.target === $(id)) closeModal(); });

$('soundBtn').addEventListener('click', () => {
  save.sound = !save.sound; audio.setEnabled(save.sound); if (save.sound) { audio.unlock(); audio.click(); }
  persist(); updateProfile(); toast(save.sound ? 'Âm thanh đã bật' : 'Âm thanh đã tắt', 1500);
});
$('settingsSound').addEventListener('click', () => $('soundBtn').click());
$('graphicsQuality').value = graphicsMode;
$('settingsGraphics').value = graphicsMode;
function changeGraphics(event) {
  graphicsMode = event.target.value;
  renderer.setQuality(graphicsMode);
  $('graphicsQuality').value = graphicsMode; $('settingsGraphics').value = graphicsMode;
  try { localStorage.setItem('hillrush-graphics', graphicsMode); } catch { /* The current session still uses this quality. */ }
  lastSceneMode = '';
  invalidateScene();
}
$('graphicsQuality').addEventListener('change', changeGraphics);
$('settingsGraphics').addEventListener('change', changeGraphics);
$('settingsFullscreen').addEventListener('click', () => $('fullscreenBtn').click());
$('fullscreenBtn').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) { await document.documentElement.requestFullscreen(); await requestLandscape(); }
    else { $('gameStage').classList.toggle('expanded'); toast('Đã mở rộng đường đua'); }
  } catch { toast('Dùng F11 trên máy tính để mở toàn màn hình.'); }
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreenBtn').setAttribute('aria-label', document.fullscreenElement ? 'Thoát toàn màn hình' : 'Toàn màn hình');
  renderer.resize();
});

for (const [id, control] of [['gasBtn', 'gas'], ['brakeBtn', 'brake'], ['boostBtn', 'boost']]) {
  const button = $(id);
  button.addEventListener('pointerdown', event => {
    event.preventDefault(); if (mode !== 'playing' && !canDriveArena()) return;
    button.setPointerCapture(event.pointerId); pointers[control].add(event.pointerId); readInput();
    if (save.sound) audio.unlock();
  });
  const release = event => { pointers[control].delete(event.pointerId); readInput(); };
  button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', event => event.preventDefault());
}

document.addEventListener('keydown', event => {
  if (modal) {
    if (event.code === 'Escape') { event.preventDefault(); closeModal(); }
    if (event.code === 'Tab') {
      const focusables = [...$(modalIds[modal]).querySelectorAll('button:not(:disabled), a[href], select, input')].filter(element => element.getClientRects().length);
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      else if (!focusables.includes(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
    }
    return;
  }
  if (event.target.closest?.('select, input, textarea')) return;
  if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'KeyD', 'KeyA', 'KeyW', 'KeyS', 'KeyN', 'ShiftLeft'].includes(event.code)) {
    if (mode === 'playing' || isArena()) {
      event.preventDefault();
      if (mode === 'playing' || canDriveArena()) { keys.add(event.code); readInput(); }
    }
  }
  if (event.repeat) return;
  const interactive = event.target.closest?.('button, a, input, select, textarea');
  if (mode === 'home' && !interactive && ['ArrowLeft', 'ArrowRight'].includes(event.code)) { event.preventDefault(); moveCarousel(event.code === 'ArrowLeft' ? -1 : 1); }
  if (event.code === 'Enter' && !interactive && (mode === 'home' || mode === 'result')) { event.preventDefault(); start(); }
  if (event.code === 'Space' || event.code === 'Escape') {
    if (mode === 'playing' || mode === 'paused') { event.preventDefault(); if (mode === 'playing') pause(); else resume(); }
  }
  if (event.code === 'KeyR' && mode !== 'home') { event.preventDefault(); start(); }
});
document.addEventListener('keyup', event => { keys.delete(event.code); readInput(); });
window.addEventListener('blur', () => { if (mode === 'playing') pause(); clearInput(); });
function handleVisibilityChange() {
  lastTime = 0; lastRenderTime = 0;
  if (document.hidden) {
    if (mode === 'playing') pause();
    clearInput(); audio.stop();
    if (isArena()) arena.send('input', { gas: 0, brake: 0, boost: 0 });
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest = 0;
  } else {
    accumulator = 0; resetVisualState(); invalidateScene();
  }
}
document.addEventListener('visibilitychange', handleVisibilityChange);
window.addEventListener('pagehide', () => { recordBest(); persist(); });

initPlatform({ onPortrait: () => { if (mode === 'playing') pause(); clearInput(); }, onLandscape: () => renderer.resize(), onBack: () => { if (modal) closeModal(); else if (mode === 'playing') pause(); else if (mode === 'paused') home(); else if (mode === 'result') home(); else window.HillRushAndroid?.exit?.(); } });
resetVisualState(); updateProfile(); updateMode(); persist(); requestFrame();

// A read-only snapshot makes real-browser smoke tests and local tuning repeatable.
window.hillRush = Object.freeze({
  getSnapshot: () => {
    const s = isArena() ? arenaState || physics.state : physics.state;
    return {
      mode, map: save.map, difficulty: save.difficulty, vehicle: save.vehicle,
      gameMode: save.gameMode, character: save.character, unlockedCharacters: [...save.unlockedCharacters],
      coins: save.coins, best: save.bests[recordKey()] || 0, sound: save.sound,
      performance: renderer.getPerformanceStats(),
      arena: isArena() ? {
        code: arena.room?.code, status: arena.room?.status, playerId: arena.id,
        spectatingId: arenaSpectatingId, viewPlayerId: arenaViewPlayer?.id || arena.id,
        viewX: raceState().x, cameraX: renderer.cameraX,
        vehicle: run.vehicle, upgrades: { ...run.upgrades }, parts: { ...run.parts },
        players: arenaPlayers.map(player => ({ id: player.id, name: player.name, vehicle: player.vehicle, status: player.status,
          connected: player.connected, distance: player.distance, x: player.state?.x })),
      } : null,
      modal, garageTab: shop.getTab(), unlocked: [...save.unlocked],
      upgrades: { ...save.upgrades[save.vehicle] }, parts: { ...save.parts[save.vehicle] }, style: { ...save.styles[save.vehicle] },
      run: run ? {
        distance: mode === 'ending' || mode === 'result' ? run.distance : s.distance,
        fuel: run.fuel, coins: run.coins, nitro: run.nitro, boosting: s.boosting,
        gameMode: run.gameMode || 'arena', stuntScore: run.stuntScore || 0, recoveries: run.recoveries || 0,
        elapsed: run.elapsed ?? s.time, challengeReward: run.challengeReward || 0,
        speed: s.speed, speedKmh: Math.abs(s.vx) * 3.6, peakSpeed: run.peakSpeed,
        x: s.x, y: s.y, vx: s.vx, vy: s.vy, angle: s.angle, angularVelocity: s.angularVelocity,
        onGround: s.onGround, crashed: s.crashed, reason: run.reason,
        airtime: s.airtime, airHeight: s.airHeight, groundedWheels: s.groundedWheels,
        landingId: s.landingId, landingImpact: s.landingImpact, landingQuality: s.landingQuality,
        landingAirTime: s.landingAirTime, landingAngle: s.landingAngle,
        wheels: s.wheels.map(wheel => ({ x: wheel.x, y: wheel.y, radius: wheel.radius,
          contactX: wheel.contactX, contactY: wheel.contactY,
          compression: wheel.compression, load: wheel.load, onGround: wheel.onGround })),
      } : null,
    };
  },
});
