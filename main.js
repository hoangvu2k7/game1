import { GamePhysics, nitroKit, STUCK_SECONDS, STREET_STRAIGHT, isPavedTrack } from './physics.js';
import { GameRenderer, isGraphicsMode, mapSVG } from './renderer.js';
import { lobbyVehicleArt } from './lobby-art.js';
import { GameAudio, engineFrequency, trackGear } from './audio.js';
import { stockPerformance } from './track-cars.js';
import { vehicles, maps, characters, gameModes, bestKey, normalizeSave, arenaLoadout, garageLoadout, garageAppearance } from './catalog.js';
import { loadoutEffects, advanceNitro, challengeProgress, recoverRollover, populatePickups, nextFuelDistance } from './gameplay.js';
import { createShop, vehiclePrice } from './shop.js';
import { initPlatform, requestLandscape } from './app-platform.js';
import { ArenaClient, interpolateState, selectArenaSpectator } from './arena-client.js';
import { createArenaUI } from './arena-ui.js';
import { badge, landscape, enableSwipe } from './scenes.js';
import { createWorkshop } from './customize.js';
import { characterSVG } from './driver-art.js';
import { enterEvent, eventScore, bankProgress, syncEvents } from './events.js';
import { createEventsUI } from './event-ui.js';
import { createGiftUI, syncGiftSave } from './gift-ui.js';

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
const persist = () => {
  try {
    syncGiftSave(save, STORAGE_KEY);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch { /* A private browser can still play without persistent storage. */ }
};
const audio = new GameAudio();
audio.enabled = save.sound;
const physicsOptions = () => ({ map: save.map, difficulty: save.difficulty, vehicle: save.vehicle, upgrades: save.upgrades[save.vehicle], parts: save.parts[save.vehicle] });
const physics = new GamePhysics(physicsOptions());
let graphicsMode = 'auto';
try { graphicsMode = localStorage.getItem('hillrush-graphics') || 'auto'; } catch { /* Use automatic quality without storage. */ }
if (!isGraphicsMode(graphicsMode)) graphicsMode = 'auto';
const renderer = new GameRenderer($('gameCanvas'), graphicsMode, $('vehicleCanvas'));
document.body.dataset.graphics = renderer.quality;
let mode = 'home';
let run = null;
let modal = null;
let previousFocus = null;
let modalResume = false;
let modalChanged = false;
let lobbyView = 'maps';
const stages = [...maps, { id: 'arena', name: 'Đấu trường', description: 'Đua cùng 2–4 tay lái, không giới hạn thời gian.' }];
let vehicleIndex = vehicles.findIndex(v => v.id === save.vehicle);
let mapIndex = maps.findIndex(m => m.id === save.map);
const modalIds = { garage: 'garageModal', maps: 'mapsModal', settings: 'settingsModal', records: 'recordsModal', workshop: 'workshopModal', tasks: 'tasksModal', winter: 'winterModal', redeem: 'redeemModal' };
const modalCloseIds = { garage: 'closeGarageBtn', maps: 'closeMapsBtn', settings: 'closeSettingsBtn', records: 'closeRecordsBtn', workshop: 'closeFitBtn', tasks: 'closeTasksBtn', winter: 'closeWinterBtn', redeem: 'closeRedeemBtn' };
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
const stuntHint = 'Đường thẳng không có dốc để lấy đà bay. Chọn Tự do hoặc Nước rút để thử tốc độ.';
const currentCharacter = () => characters.find(character => character.id === save.character) || characters[0];
const vehicleStyle = id => ({ ...save.styles[id], driver: currentCharacter(), companion: save.companion });
const shop = createShop(save, {
  onCustomize: kind => openModal('workshop', kind),
  onChange: () => {
    // A running race owns its loadout. Purchases and vehicle selection take
    // effect at the next start, including a retry from the result screen.
    modalChanged = !!modal && mode === 'home';
    vehicleIndex = vehicles.findIndex(v => v.id === save.vehicle);
    persist();
    if (run) updateWallet(); else updateProfile();
  },
  onNotice: message => modal ? modalNotice(message) : toast(message),
  onSound: () => audio.click(),
});
const workshop = createWorkshop(save, {
  onSound: () => audio.click(),
  onApply: () => {
    audio.click(); persist(); closeModal();
    if (mode === 'home') updateProfile();
    else if (run && run.vehicle === save.vehicle) { run.style = vehicleStyle(run.vehicle); run.character = save.character; invalidateScene(); }
    toast('Đã áp dụng bản phối!');
  },
});
const eventsUI = createEventsUI(save, {
  onStart: id => start(id), onSound: () => audio.click(),
  onSave: () => { persist(); updateWallet(); eventsUI.updateBadge(); },
  carArt: size => lobbyVehicleArt(save.vehicle, vehicleStyle(save.vehicle), save.parts[save.vehicle], size),
  onRefresh: renderLobby,
  visible: () => mode !== 'home' || arenaUI.isOpen ? null : modal === 'tasks' || modal === 'winter' ? modal : !modal && lobbyView === 'maps' ? 'lobby' : null,
});
const giftUI = createGiftUI(save, STORAGE_KEY, {
  onReceive: () => { updateProfile(); audio.coin(); },
  carArt: id => lobbyVehicleArt(id, vehicleStyle(id), save.parts[id], 480),
  onSelectCar: id => {
    if (modal !== 'redeem' || !save.unlocked.includes(id)) return;
    closeModal(false);
    lobbyView = 'vehicles';
    shop.selectVehicle(id);
    physics.reset(physicsOptions()); renderer.reset(); updateDock();
  },
});
window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY && syncGiftSave(save, STORAGE_KEY)) {
    vehicleIndex = vehicles.findIndex(v => v.id === save.vehicle);
    mapIndex = maps.findIndex(m => m.id === save.map);
    updateProfile();
    if (modal === 'garage') shop.render();
  }
});
const arena = new ArenaClient(handleArenaEvent);
const canDriveArena = () => isArena() && arena.connected && !arenaUI.isOpen && !document.hidden
  && arena.room?.status === 'racing' && arena.room.players.find(player => player.id === arena.id)?.status === 'racing';
const arenaUI = createArenaUI({
  getGarage: () => ({ selected: save.vehicle, cars: save.unlocked.map(id => garageLoadout(save, id)) }),
  onCreate: values => arenaRequest('create', values),
  onJoin: values => arenaRequest('join', values),
  onConfigure: values => arena.send('configure', values),
  onVehicle: choice => arena.send('vehicle', choice),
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
  eventsUI.tick();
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
  const loadout = room.loadouts?.[arena.id] || arenaLoadout(room.players.find(player => player.id === arena.id)?.vehicle);
  const styles = Object.fromEntries(room.players.map((player, i) => [player.id,
    room.loadouts?.[player.id] ? garageAppearance(room.loadouts[player.id]) : { paint: arenaColors[i] || arenaColors[0] }]));
  physics.reset({ map: room.map, difficulty: room.difficulty, vehicle: loadout.vehicle, upgrades: loadout.upgrades, parts: loadout.parts });
  arenaState = physics.state; arenaPlayers = []; arenaSpectatingId = null; arenaViewPlayer = null;
  run = { arena: true, map: room.map, difficulty: room.difficulty, ...loadout,
    styles, style: styles[arena.id], fuel: 100, nitro: loadout.parts.boost === 'none' ? 0 : 100,
    coins: 0, pickups: [], distance: 0, peakSpeed: 0 };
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
  const latest = arena.snapshots[arena.snapshots.length - 1];
  arenaUI.updateRace({ ...arena.room,
    serverTime: latest ? latest.serverTime + performance.now() - latest.receivedAt : arena.room.serverTime,
  }, arena.id, { spectatingId: arenaSpectatingId });
}

function resetArenaView() {
  arenaState = null; arenaPlayers = []; arenaSpectatingId = null; arenaViewPlayer = null;
}

function returnToLobby() {
  if (!isArena()) return;
  mode = 'home'; run = null; resetArenaView();
  audio.stop(); physics.reset(physicsOptions()); renderer.reset(); updateProfile(); updateMode();
}

function handleArenaEvent(event) {
  if (event.type === 'connection') {
    arenaUI.connection(event.message, event.connected);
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
    returnToLobby();
    arenaUI.setRoom(null, arena.id); arenaUI.open(); arenaUI.showError(event.message);
  } else if (event.type === 'room') {
    const room = event.room;
    if (!room) {
      returnToLobby();
      arenaUI.setRoom(null, arena.id);
      return;
    }
    if (room.status === 'lobby') {
      returnToLobby();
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
    if (self) { run.fuel = self.fuel; run.nitro = self.nitro; run.distance = self.distance; run.recoveries = self.recoveries; }
    if (event.snapshot.status === 'finished' && !arenaUI.isOpen) {
      clearInput(); audio.stop(); arenaUI.setRoom(arena.room, arena.id); arenaUI.open();
    }
    // A new position alone changes neither the controls nor the current screen.
    if (run.arenaStatus !== event.snapshot.status || run.driving !== canDriveArena()) updateMode();
  }
}

function toast(text, duration = 2600) {
  clearTimeout(toastTimeout);
  $('toast').textContent = text; show($('toast'), true);
  toastTimeout = setTimeout(() => show($('toast'), false), duration);
}

function updateWallet() {
  setHUDText('walletGems', format(save.events.gems));
  setHUDText('walletPaint', format(save.events.paint));
  $('walletCoins').textContent = format(save.coins);
  for (const id of ['walletCoins', 'walletGems', 'walletPaint']) {
    const length = $(id).textContent.length;
    $(id).style.fontSize = length > 9 ? `${9 / length}em` : '';
  }
  $('modalCoins').textContent = format(save.coins);
  $('modalGems').textContent = format(save.events.gems);
}

function updateProfile() {
  syncEvents(save); eventsUI.updateBadge();
  $('charactersBtn').innerHTML = characterSVG(currentCharacter());
  $('nitroCount').textContent = nitroKit(save.parts[save.vehicle].boost) ? '1' : '0';
  const map = currentMap(), vehicle = currentVehicle();
  $('gameModeSelect').value = save.gameMode;
  const challenge = gameModes.find(item => item.id === save.gameMode);
  $('gameModeSelect').title = challenge.description;
  $('charactersBtn').title = `Nhân vật: ${currentCharacter().name}`;
  updateWallet();
  $('vehicleName').textContent = vehicle.name;
  $('terrainLabel').textContent = `${map.name.toLocaleUpperCase('vi-VN')} · ${save.difficulty === 'extreme' ? 'CỰC HẠN' : 'THỬ THÁCH'}`;
  $('soundBtn').classList.toggle('muted', !save.sound);
  $('soundBtn').setAttribute('aria-pressed', String(save.sound));
  $('soundBtn').title = save.sound ? 'Tắt âm thanh' : 'Bật âm thanh';
  $('settingsSound').setAttribute('aria-checked', String(save.sound));
  $('gameStage').classList.toggle('lunar', save.map === 'moon' || save.map === 'volcano');
  $('gameStage').dataset.map = save.map;
  if (mode === 'home' && !modal) renderLobby();
}

function updateMode() {
  const active = mode !== 'home';
  const arenaRace = isArena();
  const arenaDriving = canDriveArena();
  if (arenaRace) { run.arenaStatus = arena.room?.status; run.driving = arenaDriving; }
  if (arenaRace && !arenaDriving) clearInput();
  show($('homeOverlay'), mode === 'home');
  show($('gameHud'), active && !arenaRace);
  show($('pauseBtn'), mode === 'playing' && !arenaRace);
  show($('driveControls'), mode === 'playing' || arenaDriving);
  show($('raceActions'), active);
  show($('speedometer'), active && (!arenaRace || arena.room?.status !== 'finished'));
  show($('soloObjective'), active && !arenaRace && Boolean(run) && (run.gameMode !== 'endless' || !!run.test500));
  show($('boostBtn'), (mode === 'playing' || arenaDriving) && !!nitroKit(run?.parts.boost));
  show($('arenaExitBtn'), arenaRace);
  show($('homeBtn'), !arenaRace);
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
  if (!arenaRace) updateDock();
  eventsUI.tick();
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
  const items = stage ? stages : vehicles;
  const index = stage ? mapIndex : vehicleIndex;
  const item = items[index];
  const selected = stage ? save.map === item.id : save.vehicle === item.id;
  const online = stage && item.id === 'arena';
  const locked = !stage && !save.unlocked.includes(item.id);
  const picture = (id, size) => lobbyVehicleArt(id, vehicleStyle(id), save.parts[id], size);
  $('lobbyEyebrow').textContent = stage ? online ? 'ĐUA TRỰC TUYẾN' : item.difficulty : item.spec;
  $('lobbyTitle').textContent = item.name;
  $('lobbyDescription').textContent = item.description;
  if (stage && !online) {
    $('currentMapName').textContent = item.name;
    $('bestDistance').textContent = format(save.bests[bestKey(item.id, save.difficulty, save.gameMode)] || 0);
  } else {
    $('currentMapName').textContent = currentMap().name;
    $('bestDistance').textContent = format(save.bests[recordKey()] || 0);
  }
  $('startLabel').textContent = online ? 'Vào phòng' : locked ? 'Mua xe' : 'Bắt đầu';
  $('homeOverlay').classList.toggle('choosing-car', !stage);
  $('homeOverlay').classList.toggle('online-pick', online);
  const sideCar = offset => {
    const car = items[(index + offset + items.length) % items.length];
    return `<button type="button" class="feature small-car${car.name.length > 14 ? ' long-name' : ''}" data-carousel-offset="${offset}" aria-label="Xem ${car.name}">
      <strong>${car.name}</strong><span class="small-car-art" data-car="${car.id}"></span>
      <span class="car-price">${save.unlocked.includes(car.id) ? 'Đã mở khóa' : vehiclePrice(car, true)}</span>
    </button>`;
  };
  const [left, right] = stage ? eventsUI.sides() : [sideCar(-1), sideCar(1)];
  const performance = item.stock || item.performance;
  const spec = performance ? `<span class="stock-spec"><small>${item.spec}</small>${stockPerformance(performance)}</span>` : '';
  const art = online ? `${landscape('meadow')}<span class="featured-car rival" data-car="rally"></span><span class="featured-car buggy" data-car="buggy"></span><span class="featured-car player" data-car="jeep"></span><b class="arena-headline">2–4 người</b>`
    : stage ? `${landscape(item.id)}<span class="stage-car" data-car="${save.vehicle}" data-size="720"></span>`
      : `${spec}<span class="car-spot" data-car="${item.id}" data-size="900"></span><span class="car-price">${locked ? badge('lock') + vehiclePrice(item) : selected ? 'Đang chọn' : 'Chọn xe này'}</span>`;
  const arrow = offset => `<button type="button" class="browse-arrow" data-carousel-step="${offset}" aria-label="${stage ? 'Địa hình' : 'Xe'} ${offset < 0 ? 'trước' : 'tiếp theo'}">${icon('chevron')}</button>`;
  $('carouselContent').innerHTML = `${left}${arrow(-1)}<button type="button" class="main-showcase${selected ? ' chosen' : ''}" data-carousel-offset="0" aria-label="${locked ? 'Mở khóa' : 'Chọn'} ${item.name}">${art}</button>${arrow(1)}${right}`;
  for (const slot of $('carouselContent').querySelectorAll('[data-car]')) {
    slot.append(picture(slot.dataset.car, Number(slot.dataset.size) || 432));
  }
  // Draw the biggest car first so the two smaller dock icons can reuse it.
  $('vehicleBadge').replaceChildren(picture(save.vehicle, 216));
  $('stageBadge').innerHTML = landscape(stage && !online ? item.id : save.map);
  $('stageBadge').append(picture(save.vehicle, 216));
  $('carouselDots').innerHTML = items.map((entry, i) => `<button type="button" class="route-dot" data-carousel-index="${i}" aria-label="Xem ${entry.name}" aria-pressed="${i === index}"></button>`).join('');
  show($('vehicleCatalogBtn'), !stage); show($('lobbyDifficulty'), stage && !online);
  document.querySelectorAll('[data-difficulty]').forEach(button => {
    const selected = button.dataset.difficulty === save.difficulty;
    button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected));
  });
}

function browseCarousel(index) {
  if (lobbyView === 'maps') {
    mapIndex = index;
    const map = stages[index].id;
    // Maps are free. Keep the displayed route when opening the vehicle picker.
    if (map !== 'arena' && map !== save.map) {
      save.map = map;
      persist();
    }
  } else vehicleIndex = index;
  renderLobby(); audio.click();
}

function moveCarousel(step) {
  const stage = lobbyView === 'maps';
  const length = stage ? stages.length : vehicles.length;
  browseCarousel(((stage ? mapIndex : vehicleIndex) + step + length) % length);
}

function selectCarousel() {
  if (lobbyView === 'maps') {
    const next = stages[mapIndex];
    if (next.id === 'arena') { openArena(); return; }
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
  if (run) run.exhaust = null;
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
  bankProgress(save, run, { distance });
  if (run.event) return;
  const key = bestKey(run.map, run.difficulty, run.gameMode);
  if (distance > (save.bests[key] || 0)) save.bests[key] = distance;
}

function home() {
  arena.leave(); arenaUI.close(); arenaUI.setRoom(null, null);
  resetArenaView();
  recordBest(); persist(); mode = 'home'; run = null;
  clearTimeout(toastTimeout); show($('toast'), false);
  clearInput(); renderer.reset(); audio.stop();
  physics.reset(physicsOptions());
  updateProfile(); updateMode();
}

function start(eventId = run?.event?.id) {
  if (isArena() || arenaUI.isOpen) return;
  if (window.matchMedia('(orientation: portrait) and (max-width: 900px)').matches) return;
  const event = eventId ? enterEvent(save, eventId) : null;
  if (eventId && !event) {
    if (mode !== 'home') home();
    if (modal !== 'winter') openModal('winter', eventId);
    else eventsUI.showWinter();
    return;
  }
  if (!event && mode === 'home' && !modal) {
    if (lobbyView === 'vehicles' && save.vehicle !== vehicles[vehicleIndex].id && !shop.selectVehicle(vehicles[vehicleIndex].id)) return;
    if (lobbyView === 'maps') {
      if (stages[mapIndex].id === 'arena') { openArena(); return; }
      save.map = stages[mapIndex].id;
    }
  }
  requestLandscape();
  if (modal) closeModal(false);
  recordBest(); save.runs++;
  const { day } = syncEvents(save);
  persist(); clearInput();
  const map = event?.map || save.map;
  const difficulty = event ? 'hard' : save.difficulty;
  $('gameStage').dataset.map = map;
  $('gameStage').classList.toggle('lunar', map === 'moon' || map === 'volcano');
  physics.reset({ ...physicsOptions(), map, difficulty });
  renderer.reset(); accumulator = 0;
  resetVisualState();
  const effects = loadoutEffects(save.parts[save.vehicle], save.upgrades[save.vehicle]);
  run = {
    map, difficulty, event, day, gifts: 0, coinsPicked: 0, vehicle: save.vehicle, fuel: 100, coins: 0, gems: 0,
    pickups: [], spawnX: 21, group: 0, pickupCursor: 0, controls: {},
    parts: { ...save.parts[save.vehicle] }, upgrades: { ...save.upgrades[save.vehicle] }, style: vehicleStyle(save.vehicle),
    gameMode: event ? 'event' : save.gameMode, character: save.character, stuntScore: 0, pendingStunt: 0, challengeReward: 0,
    test500: !event && map === 'street' && save.gameMode === 'endless' ? { start: null, elapsed: null, speed: null } : null,
    finishDistance: event ? (event.id === 'daily' ? event.target : event.id === 'delivery' ? event.target * 4 : null)
      : save.gameMode === 'sprint' ? gameModes.find(item => item.id === 'sprint').target : null,
    effects, recoveries: effects.recoveries, reserveFuel: effects.reserveFuel,
    nextFuel: 80, fuelIndex: 0, emptyTime: 0, saveTimer: 0, milestone: 0, endTime: 0,
    bestAtStart: event ? (event.id === 'daily' ? save.events.daily.best : save.events.winter.best[event.id]) : save.bests[recordKey()] || 0, previousAir: 0, airBonus: 0, nitro: 100, peakSpeed: 0,
    takeoffAngle: 0, lastFlip: 0, airborne: false, distance: 0, lastLandingId: 0,
  };
  spawnPickups(); mode = 'playing'; updateMode(); updateHUD();
  audio.setEnabled(save.sound); if (save.sound) audio.unlock();
  const challenge = event || gameModes.find(item => item.id === run.gameMode);
  const ticketRun = event && event.id !== 'daily';
  $('restartBtn').textContent = ticketRun ? 'Chơi lại (1 vé)' : 'Chơi lại';
  $('retryBtn').firstChild.nodeValue = ticketRun ? 'CHƠI LẠI (1 VÉ) ' : 'CHƠI LẠI ';
  $('resultHomeBtn').textContent = event ? ticketRun ? 'Về sự kiện' : 'Nhiệm vụ' : 'Về gara';
  if (map === 'straight' && run.gameMode === 'stunt') toast(stuntHint, 4500);
  else if (run.gameMode !== 'endless') toast(challenge.description, 2500);
  else if (run.test500) toast('Nhấn ga để bắt đầu đo thời gian chạy 500 m.', 3200);
  else if (map === 'straight') toast('Giữ ga để thử tốc độ. Mỗi biển cách nhau 100 m.', 2600);
  else if (save.runs <= 2) toast('Khi bay, giữ phanh để hạ đầu xe.', 2200);
  else { clearTimeout(toastTimeout); show($('toast'), false); }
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
  if (reason === 'complete' && !run.event) {
    run.challengeReward = gameModes.find(item => item.id === run.gameMode).reward;
    earn(run.challengeReward);
  }
  mode = 'ending'; run.reason = reason; run.crashReason = physics.state.crashReason || ''; run.endTime = 0;
  clearInput(); recordBest(); persist(); updateMode(); updateHUD();
  if (reason === 'crash') audio.crash(); else if (reason === 'complete') audio.jump(); else audio.stop();
  renderer.shake = reason === 'crash' ? 10 : 0;
  if (reason === 'crash' || reason === 'complete') renderer.burst(physics.state.x, physics.state.y + 0.6, reason === 'complete' ? '#f9d276' : '#e7c489', 18);
}

function showResult() {
  mode = 'result';
  const distance = Math.floor(run.distance);
  const points = run.event ? Math.min(eventScore(run, run), run.event.target) : distance;
  const newRecord = points > run.bestAtStart;
  const challenge = run.event || gameModes.find(item => item.id === run.gameMode);
  const stuck = run.crashReason === 'propulsion';
  $('resultTitle').textContent = run.reason === 'complete' ? 'Chinh phục thử thách!' : run.reason === 'timeout' ? 'Hết giờ. Thử lại nào!' : run.reason === 'fuel' ? 'Hết xăng, vẫn còn đam mê.' : stuck ? 'Xe bị kẹt quá lâu.' : newRecord && distance > 10 ? 'Một kỷ lục mới!' : 'Lật xe. Đừng lật ý chí!';
  $('resultTitle').nextElementSibling.textContent = run.reason === 'complete' ? `${challenge.name} hoàn thành · Thưởng ${format(run.challengeReward)} xu!` : run.reason === 'timeout' ? challenge.description : run.reason === 'fuel' ? 'Nhớ nhặt bình xăng màu đỏ trên đường nhé.' : stuck ? 'Xe không di chuyển trong 5 giây khi đang điều khiển.' : 'Nhả ga khi bay. Phanh nhẹ để hạ đầu xe trước khi tiếp đất.';
  $('resultChallenge').textContent = `${challenge.name} · ${run.elapsed.toFixed(1)} giây${run.gameMode === 'stunt' ? ` · ${format(run.stuntScore)} / ${challenge.target} điểm` : ''}`;
  if (run.test500?.elapsed != null) {
    $('resultChallenge').textContent = `500 m đầu · ${run.test500.elapsed.toFixed(2)} giây · ${run.test500.speed} km/h tại mốc`;
  }
  show($('resultChallenge'), run.gameMode !== 'endless' || run.test500?.elapsed != null);
  $('resultDistance').textContent = format(distance);
  $('resultCoins').textContent = format(run.coins);
  setHUDText('resultGems', format(run.gems));
  setHUDText('resultPeak', Math.round(run.peakSpeed));
  const seasonal = run.event && run.event.id !== 'daily';
  $('resultBest').nextElementSibling.textContent = seasonal ? 'đ' : 'm';
  $('resultBest').textContent = format(run.event ? Math.max(run.bestAtStart, points) : save.bests[bestKey(run.map, run.difficulty, run.gameMode)] || 0);
  if (run.event) {
    $('resultChallenge').textContent = `${challenge.name} · ${format(points)} / ${challenge.target} ${challenge.unit} · ${run.elapsed.toFixed(1)} s`;
    $('resultTitle').nextElementSibling.textContent = seasonal ? `+${points} điểm Giáng sinh · Tổng ${format(save.events.winter.score)} điểm`
      : run.reason === 'complete' ? save.events.daily.claimed.includes('daily') ? 'Đã nhận phần thưởng hôm nay.' : 'Vào Nhiệm vụ để nhận thưởng hôm nay!' : challenge.description;
  }
  updateMode(); audio.stop(); $('retryBtn').focus({ preventScroll: true });
}

function spawnPickups() {
  if (run.spawnX >= physics.state.x + 110) return;
  populatePickups(run, physics.state.x);
  run.pickupCursor = 0;
}

function earn(value) {
  run.coins += value; save.coins += value;
}

function step(dt) {
  const boosting = run.effects.hasNitro && advanceNitro(run, input.boost && input.gas && run.fuel > 0, dt);
  const controls = run.controls;
  controls.gas = run.fuel > 0 ? input.gas : 0;
  controls.brake = input.brake;
  controls.boost = Number(boosting);
  const test = run.test500;
  if (test && test.start === null && controls.gas) test.start = physics.state.time;
  const previousDistance = physics.state.distance, previousVx = physics.state.vx;
  const s = physics.update(dt, controls);
  if (test && test.start !== null && test.elapsed === null && s.distance >= STREET_STRAIGHT) {
    // Interpolate the crossing so the last partial step doesn't round the time up.
    const overshoot = previousDistance < STREET_STRAIGHT
      ? (s.distance - STREET_STRAIGHT) / (s.distance - previousDistance) : 0;
    test.elapsed = s.time - test.start - dt * overshoot;
    test.speed = Math.round(Math.abs(s.vx + (previousVx - s.vx) * overshoot) * 3.6);
  }
  run.fuel = Math.max(0, run.fuel - dt * (0.95 + input.gas * 1.5 + s.speed * 0.045 + (boosting ? 1 : 0)) * run.effects.fuelDrain);
  run.peakSpeed = Math.max(run.peakSpeed, Math.abs(s.vx) * 3.6);
  spawnPickups();
  // Only test items in reach. The cursor follows the car both ways, so
  // reversing for a missed can still works and never respawns collected loot.
  const { coinRadius, gemRadius, fuelRadius } = run.effects;
  const items = run.pickups, reach = Math.max(1.85, coinRadius, gemRadius, fuelRadius);
  let cursor = run.pickupCursor;
  while (cursor > 0 && items[cursor - 1].x >= s.x - reach) cursor--;
  while (cursor < items.length && items[cursor].x < s.x - reach) cursor++;
  run.pickupCursor = cursor;
  for (let i = cursor; i < items.length && items[i].x <= s.x + reach; i++) {
    const item = items[i];
    const radius = item.type === 'coin' ? coinRadius : item.type === 'gift' ? 1.85 : item.type === 'gem' ? gemRadius : fuelRadius;
    if (item.collected || Math.abs(item.x - s.x) > radius) continue;
    const dx = item.x - s.x, dy = item.y - (s.y + 0.22);
    if (dx * dx + dy * dy < radius * radius) {
      item.collected = true;
      if (item.type === 'gift') {
        run.gifts++; audio.coin(); renderer.burst(item.x, item.y, '#ffd057', 8);
        renderer.floating(item.x, item.y + 1, '+10 ĐIỂM', '#ffef85');
      } else if (item.type === 'gem') {
        run.gems++; save.events.gems++; audio.coin();
        renderer.burst(item.x, item.y, '#5de6ff', 9);
        renderer.floating(item.x, item.y + .75, '+1 NGỌC', '#89f6ff');
      } else if (item.type === 'coin') {
        run.coinsPicked++;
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
    if (isPavedTrack(run.map)) renderer.floating(s.x, s.y + 4, `+${bonus} XU`, '#fff0b0');
    else renderer.floating(s.x, s.y + 2, `${milestone * 100} m · +${bonus} XU`, '#fff0b0');
    if (milestone === 1) toast(`100 mét đầu tiên! +${bonus} xu cho tay lái bản lĩnh.`);
  }
  if (s.bodyContact) {
    run.airborne = false; run.pendingStunt = 0;
  } else if (!s.onGround && !run.airborne) {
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
    if (!s.crashed && !s.bodyContact) {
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
      if (run.gameMode === 'stunt' || run.event?.id === 'flight') renderer.floating(s.x, s.y + 2.5, `+${run.pendingStunt} ĐIỂM`, '#bfe6d7');
    }
    run.pendingStunt = 0;
  }
  // Give a fuel can collected on this step priority over the one-use tank.
  if (run.fuel <= 0 && run.reserveFuel > 0) {
    run.fuel = run.reserveFuel; run.reserveFuel = 0; audio.fuel();
    renderer.floating(s.x, s.y + 1.8, '+' + run.fuel + '% XĂNG DỰ PHÒNG', '#ffdf88');
  }
  run.emptyTime = run.fuel <= 0 ? run.emptyTime + dt : 0;
  const progress = run.gameMode === 'endless' ? null : challengeProgress(run, s);
  if (s.crashed) {
    if (recoverRollover(physics, run)) {
      run.pendingStunt = 0;
      resetVisualState();
      renderer.burst(s.x, s.y + 0.6, '#bfe6d7', 12);
      toast('Khung chống lật đã cứu xe! Mỗi lượt dùng được một lần.', 3500);
    } else endRun('crash');
  } else if (progress?.complete) endRun('complete');
  else if (progress?.expired) endRun('timeout');
  else if (run.emptyTime > 8 || run.emptyTime > 1.7 && s.speed < 0.8) endRun('fuel');
  run.saveTimer += dt;
  if (run.saveTimer > 2) { run.saveTimer = 0; recordBest(); persist(); }
}

function setGauge(id, fraction) {
  const needle = $(id), angle = Math.round(-120 + 240 * clamp(fraction, 0, 1));
  const transform = 'rotate(' + angle + ' 64 64)';
  if (needle.getAttribute('transform') !== transform) needle.setAttribute('transform', transform);
}

function updateSpeedometer(s) {
  // Spectators see the same telemetry and equipment as the car in their camera.
  const watched = isArena() && arenaSpectatingId ? arenaViewPlayer : null;
  const parts = watched ? arena.room.loadouts?.[watched.id]?.parts || run.parts : run.parts;
  const nitro = nitroKit(parts.boost);
  const charge = watched?.nitro ?? run.nitro;
  const speed = Math.abs(s.vx) * 3.6, rounded = Math.round(speed);
  const sixSpeed = parts.gearbox === 'long' || parts.gearbox === 'close';
  const gear = s.vx < -.4 ? 'R' : speed < 1 ? 'N' : s.gearCount ? trackGear(s.speed, s.maxSpeed, s.gearCount)
    : Math.min(sixSpeed ? 6 : 5, 1 + Math.floor(speed / 24));
  const rpm = engineFrequency(s.speed, s.throttle ?? 0, s.onGround, s.maxSpeed, s.gearCount) * 30;
  setHUDText('speedValue', rounded);
  setHUDText('gearValue', gear);
  setHUDText('dialLabel', nitro ? 'NITRO' : 'KM/H');
  setGauge('rpmNeedle', rpm / (s.gearCount ? 9000 : 4800));
  setGauge('speedNeedle', nitro ? charge / 100 : speed / Math.max(120, Math.ceil((s.maxSpeed ?? physics.maxSpeed) * 3.6 / 40) * 40));
  $('speedNeedle').parentElement.classList.toggle('depleted', !!nitro && charge < 15);
  const label = rounded + ' km/h · ' + Math.round(rpm) + ' vòng/phút' + (nitro ? ' · Nitro ' + Math.ceil(charge) + '%' : '');
  if ($('speedometer').getAttribute('aria-label') !== label) $('speedometer').setAttribute('aria-label', label);
}

function updateHUD() {
  if (!run) return;
  const s = raceState(), nitro = nitroKit(run.parts.boost);
  updateSpeedometer(s);
  if (nitro) {
    $('boostFill').style.transform = 'scaleX(' + (run.nitro / 100).toFixed(3) + ')';
    $('boostBtn').classList.toggle('depleted', run.nitro < 2);
    setHUDText('boostLabel', run.nitro === 0 && input.gas && input.boost ? 'NHẢ NÚT' : 'NITRO');
    $('boostBtn').classList.toggle('pressed', !!s.boosting && !!input.boost);
  }
  const terrainName = run.terrainName ??= maps.find(m => m.id === run.map).name;
  const stuck = s.stuckTime >= 0.5 && !s.crashed && !arenaSpectatingId && (mode === 'playing' || canDriveArena());
  const recoverableStuck = run.recoveries > 0 && s.bodyContact && s.groundedWheels !== 2
    && !(s.onGround && Math.cos(s.angle) > 0.5);
  const countdown = stuck ? 'Xe bị kẹt · ' + (recoverableStuck ? 'Cứu xe sau ' : 'Còn ')
    + Math.max(1, Math.ceil(STUCK_SECONDS - s.stuckTime)) + ' giây' : '';
  $('terrainLabel').classList.toggle('stuck', stuck);
  if (isArena()) {
    const player = arena.room?.players.find(candidate => candidate.id === arena.id);
    let raceHint = arenaSpectatingId ? 'Đang xem ' + arenaViewPlayer.name
      : player?.status === 'finished' ? 'Đã về đích · Đang chờ kết quả'
        : player && !['racing', 'waiting'].includes(player.status) ? 'Đã dừng đua · Đang chờ kết quả'
          : 'Đích ' + (arena.room?.distance || 300) + ' m · Xe đối thủ không va chạm';
    if (isPavedTrack(run.map) && arenaViewPlayer?.status === 'racing') {
      raceHint = format(s.distance) + ' / ' + format(arena.room.distance) + ' m';
    }
    setHUDText('terrainLabel', countdown || terrainName + ' · ' + raceHint);
    return;
  }
  const ended = mode === 'ending' || mode === 'result';
  const distanceCovered = ended ? run.distance : s.distance;
  setHUDText('distanceValue', format(distanceCovered));
  setHUDText('runCoins', format(run.coins));
  setHUDText('runGems', format(run.gems));
  setHUDText('fuelValue', Math.ceil(run.fuel) + '%');
  $('fuelFill').style.transform = 'scaleX(' + (run.fuel / 100).toFixed(3) + ')';
  $('fuelFill').classList.toggle('low', run.fuel < 24);
  let fraction;
  if (run.test500) {
    const { start, elapsed, speed } = run.test500;
    const measured = elapsed !== null;
    setHUDText('objectiveName', measured ? '500 m đầu' : 'Thử xe');
    setHUDText('objectiveProgress', measured ? speed + ' km/h' : format(distanceCovered) + ' / ' + STREET_STRAIGHT + ' m');
    setHUDText('objectiveTimer', (elapsed ?? (start === null ? 0 : (ended ? run.elapsed : s.time) - start)).toFixed(2) + ' s');
    setHUDText('routeGoal', measured ? format((Math.floor(distanceCovered / 100) + 1) * 100) + ' m' : '');
    fraction = measured ? (distanceCovered % 100) / 100 : distanceCovered / STREET_STRAIGHT;
  } else if (run.gameMode !== 'endless') {
    const progress = challengeProgress(run, ended ? { time: run.elapsed, distance: run.distance } : s);
    const unit = run.event?.unit || (run.gameMode === 'stunt' ? 'điểm' : 'm');
    setHUDText('objectiveName', progress.challenge.name);
    setHUDText('objectiveProgress', format(Math.min(progress.value, progress.challenge.target)) + ' / ' + progress.challenge.target + ' ' + unit);
    setHUDText('objectiveTimer', Math.ceil(progress.remaining) + 's');
    setHUDText('routeGoal', '');
    fraction = progress.fraction;
  } else {
    const target = (Math.floor(distanceCovered / 100) + 1) * 100;
    setHUDText('routeGoal', format(target) + ' m');
    fraction = (distanceCovered % 100) / 100;
  }
  $('routeFill').style.transform = 'scaleX(' + fraction.toFixed(3) + ')';
  $('routeCar').style.transform = 'translateX(' + (fraction * 100).toFixed(1) + '%)';
  const distance = nextFuelDistance(run, s.x);
  setHUDText('terrainLabel', countdown || (renderer.width < 560 ? '' : terrainName + ' · ') + 'Trạm xăng ' + distance + ' m');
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

// Advance once per presented frame so the sound starts with the first flash,
// including at 30 FPS. Use the camera car's engine and fuel when spectating.
function updateBackfire(state, vehicle, parts, gas, viewId) {
  if (mode !== 'playing' && mode !== 'arena') return null;
  const fuel = arenaSpectatingId ? arenaViewPlayer.fuel : run.fuel;
  const electric = parts.engine === 'electric' || vehicle === 'ev' && (!parts.engine || parts.engine === 'stock');
  if (electric || fuel <= 0 || state.crashed || state.vx < 1 ||
      isArena() && (!arena.connected || arenaUI.isOpen || arena.room?.status !== 'racing' || arenaViewPlayer?.status !== 'racing')) {
    run.exhaust = null;
    return null;
  }
  // Match the gear shown on the dashboard, including the simulated 5/6-speed
  // boxes on off-road cars. Seed it on camera changes to avoid phantom shifts.
  const gear = state.gearCount ? trackGear(state.speed, state.maxSpeed, state.gearCount)
    : Math.min(parts.gearbox === 'long' || parts.gearbox === 'close' ? 6 : 5, 1 + Math.floor(state.vx * 3.6 / 24));
  if (run.exhaust?.viewId !== viewId) {
    run.exhaust = { viewId, gear, pressedAt: null, firedAt: -Infinity, nextPop: 0, coasting: false };
  }
  const fx = run.exhaust;
  let strength = 0;
  if (gas) {
    const upshift = fx.pressedAt !== null && gear > fx.gear;
    fx.pressedAt ??= renderTime;
    fx.coasting = false;
    // Track engines peak at 8,550 RPM just before each upshift. Other cars
    // have a continuous drive, so use their tuned speed on level ground.
    fx.load = Math.min(1, state.gearCount
      ? engineFrequency(state.speed, 1, state.onGround, state.maxSpeed, state.gearCount) * 30 / 8550
      : state.speed / (state.flatSpeed || state.maxSpeed));
    // A shift cracks immediately, even if a redline burst just fired.
    if (upshift) strength = 1;
    else if (fx.load >= .9 && renderTime >= fx.nextPop) strength = .96 + .04 * Math.random();
  } else {
    const lifted = fx.pressedAt !== null;
    if (lifted) {
      fx.coasting = renderTime - fx.pressedAt >= .14;
      fx.pressedAt = null;
    }
    // Road speed sets the overrun rhythm, including while slowing down.
    // Keep one timing variation per pop so display FPS cannot change the rate.
    const interval = (.17 + .55 / (1 + state.vx / 12)) * (fx.coastTiming || 1);
    if (fx.coasting && (lifted || renderTime - fx.firedAt >= interval)) strength = .42 + .14 * Math.random();
  }
  fx.gear = gear;
  if (strength > 0) {
    fx.firedAt = renderTime;
    fx.duration = gas ? .22 : .16;
    if (gas) fx.nextPop = renderTime + .34 + Math.random() * .16;
    else fx.coastTiming = .92 + Math.random() * .16;
    fx.strength = strength;
    audio.backfire(strength);
  }
  fx.progress = (renderTime - fx.firedAt) / (fx.duration || .16);
  return fx.progress < 1 ? fx : null;
}

function frame(timestamp) {
  frameRequest = 0;
  if (document.hidden) { lastTime = 0; lastRenderTime = 0; return; }
  const dt = lastTime ? clamp((timestamp - lastTime) / 1000, 0, 0.05) : 1 / 60;
  lastTime = timestamp;
  if (mode === 'home' || mode === 'playing' || mode === 'ending' || mode === 'arena') renderTime += dt;
  if (isArena()) {
    arenaPlayers = arena.sample(timestamp, arenaPlayers);
    // Apply fresh room status immediately while motion is interpolated.
    for (const player of arenaPlayers) {
      const current = arena.room?.players.find(candidate => candidate.id === player.id);
      if (!current) continue;
      player.vehicle = current.vehicle || player.vehicle;
      player.status = current.status || player.status;
      player.connected = current.connected ?? player.connected;
    }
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
      if (accumulator + 1e-9 < 2 * SIMULATION_STEP) interpolateState(null, physics.state, 1, previousState);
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
    audio.update({ speed: s.speed, gearCount: s.gearCount, maxSpeed: s.maxSpeed,
      gas: arenaSpectatingId ? s.throttle : input.gas && run.fuel > 0, onGround: s.onGround,
      airHeight: s.airHeight, load: ((s.wheels[0].load || 0) + (s.wheels[1].load || 0)) * 0.5,
      map: run.map, paused: mode === 'arena' && (arena.room?.status !== 'racing' || !arena.connected || arenaUI.isOpen || s.crashed) });
  }
  if (mode === 'playing' || mode === 'ending') {
    hudTimer += dt;
    if (hudTimer > (renderer.economy ? 0.12 : 0.075) && run) { hudTimer = 0; updateHUD(); }
  }
  const animated = !modal && !arenaUI.isOpen && (mode === 'playing' || mode === 'ending' || mode === 'arena');
  const resized = renderer.width !== lastSceneWidth || renderer.height !== lastSceneHeight;
  const invalidated = sceneVersion !== lastSceneVersion;
  renderAccumulator = animated ? Math.min(0.12, renderAccumulator + dt) : 0;
  // 30 divides a 60 Hz display evenly; 45 produces alternating frame lengths.
  const targetFps = renderer.quality === 'high' ? 60 : 30;
  // Browser timestamps are rounded. A 33.3 ms interval is a full 30 FPS
  // frame, not a reason to wait for 50 ms and then draw twice back-to-back.
  const frameTolerance = 0.00025;
  if (animated || mode !== lastSceneMode || resized || invalidated) {
    if (mode !== lastSceneMode || resized || invalidated || renderAccumulator + frameTolerance >= 1 / targetFps) {
      const renderedVersion = sceneVersion;
      const renderDt = lastRenderTime ? clamp((timestamp - lastRenderTime) / 1000, 0, 0.12) : dt;
      lastRenderTime = timestamp;
      const intervals = Math.floor((renderAccumulator + frameTolerance) * targetFps);
      renderAccumulator = intervals ? renderAccumulator - intervals / targetFps : 0;
      const viewId = isArena() ? arenaSpectatingId || arena.id : null;
      const viewStyle = isArena() ? run.styles?.[viewId] || run.style : run?.style || vehicleStyle(save.vehicle);
      const viewParts = isArena() ? arena.room.loadouts?.[viewId]?.parts || run.parts : run?.parts || save.parts[save.vehicle];
      const opponents = [];
      if (isArena()) {
        for (const player of arenaPlayers) {
          if (player.id === viewId) continue;
          opponents.push({ ...player, self: player.id === arena.id, style: run.styles?.[player.id], parts: arena.room.loadouts?.[player.id]?.parts });
        }
      }
      const state = mode === 'playing' ? interpolateState(previousState, physics.state, clamp(accumulator / SIMULATION_STEP, 0, 1), visualState) : raceState();
      const viewVehicle = isArena() ? arenaViewPlayer?.vehicle || run.vehicle : run?.vehicle || save.vehicle;
      const gas = arenaSpectatingId ? !!state.throttle : !!input.gas;
      const backfire = updateBackfire(state, viewVehicle, viewParts, gas, viewId);
      renderer.render({ state, mode: mode === 'arena' ? 'playing' : mode, map: run?.map || save.map, difficulty: run?.difficulty || save.difficulty, vehicle: viewVehicle, style: viewStyle, parts: viewParts, boost: !!state.boosting, pickups: run?.pickups || [], time: renderTime, dt: renderDt, displayDt: dt, gas, backfire,
        opponents, coinMultiplier: run?.effects?.coinMultiplier,
        winter: !!run?.event && run.event.id !== 'daily',
        visible: mode !== 'home', // The garage carousel covers the entire race canvas.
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
  $('difficultyNote').textContent = save.difficulty === 'extreme'
    ? 'Cực hạn tăng độ dốc trên đường đồi. Đường thẳng vẫn phẳng. Thưởng 150 xu mỗi 100 m.'
    : 'Thử thách thưởng 100 xu mỗi 100 m. Chọn Đường thẳng để chạy hết ga trên mặt đường phẳng.';
}

function openModal(type, option) {
  if (!modalIds[type]) return;
  const returnToRace = mode === 'playing' || (modal && modalResume && !modalChanged);
  if (modal) closeModal(false);
  previousFocus = document.activeElement;
  modalResume = Boolean(returnToRace && (mode === 'playing' || mode === 'paused')); modalChanged = false;
  if (mode === 'playing') pause();
  modal = type;
  if (type === 'garage') shop.render();
  else if (type === 'workshop') workshop.open(option);
  else if (type === 'tasks') eventsUI.showTasks();
  else if (type === 'winter') eventsUI.openWinter(option);
  else if (type === 'maps') renderMaps();
  else if (type === 'records') renderRecords();
  show($(modalIds[type]), true);
  document.body.dataset.modal = type;
  document.body.classList.add('modal-open');
  document.querySelectorAll('[data-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.view === type));
  updateMode(); audio.click();
  if (type === 'redeem') giftUI.open();
  else $(modalCloseIds[type]).focus({ preventScroll: true });
}

function closeModal(shouldResume = true) {
  if (!modal) return;
  const returning = modal;
  if (returning === 'redeem') giftUI.close();
  if (returning === 'workshop') workshop.close();
  Object.values(modalIds).forEach(id => show($(id), false));
  document.body.classList.remove('modal-open'); modal = null;
  delete document.body.dataset.modal;
  document.querySelectorAll('[data-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.view === 'play'));
  if (modalChanged) home();
  else if (shouldResume && modalResume && mode === 'paused') resume();
  else updateMode();
  if (shouldResume && mode === 'home' && ['tasks', 'winter', 'redeem'].includes(returning)) renderLobby();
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
  save.difficulty = button.dataset.difficulty; modalChanged = Boolean(modal); persist(); updateProfile();
  if (modal === 'maps') renderMaps();
  audio.click();
  if (!modal && mode === 'home') { physics.reset(physicsOptions()); renderer.reset(); }
}));
$('mapGrid').addEventListener('click', event => {
  const button = event.target.closest('[data-map]'); if (!button) return;
  save.map = button.dataset.map; modalChanged = true; persist(); audio.click();
  mapIndex = maps.findIndex(m => m.id === save.map);
  closeModal(false); toast(`Điểm đến mới: ${currentMap().name}. Sẵn sàng lên đường!`);
});

for (const [id, action] of [
  ['startBtn', () => start()], ['retryBtn', () => start()], ['restartBtn', () => start()], ['pauseBtn', pause], ['resumeBtn', resume], ['arenaBtn', openArena], ['arenaExitBtn', home],
  ['openGarageBtn', () => openModal('garage')], ['resultGarageBtn', () => openGarageTab('upgrades')],
  ['raceGarageBtn', () => openModal('garage')], ['raceMapsBtn', () => openModal('maps')], ['homeBtn', home],
  ['openMapsBtn', () => openModal('maps')], ['closeGarageBtn', () => closeModal()], ['closeMapsBtn', () => closeModal()],
  ['settingsBtn', () => openModal('settings')], ['recordsBtn', () => openModal('records')],
  ['closeSettingsBtn', () => closeModal()], ['closeRecordsBtn', () => closeModal()],
  ['pauseSettingsBtn', () => openModal('settings')], ['pauseHomeBtn', home], ['resultHomeBtn', () => {
    const id = run?.event?.id; home();
    if (id) openModal(id === 'daily' ? 'tasks' : 'winter', id);
  }],
  ['vehicleCatalogBtn', () => openGarageTab('vehicles')], ['styleBtn', () => openModal('workshop', 'paint')],
  ['charactersBtn', () => openModal('workshop', 'character')], ['closeFitBtn', () => closeModal()],
  ['tasksBtn', () => openModal('tasks')], ['walletBtn', () => openModal('tasks')],
  ['redeemBtn', () => openModal('redeem')], ['closeRedeemBtn', () => closeModal()], ['giftDoneBtn', () => closeModal()],
  ['nitroBtn', () => { shop.setTab('parts', 'boost'); openModal('garage'); }],
  ['closeTasksBtn', () => closeModal()], ['closeWinterBtn', () => closeModal()],
]) $(id).addEventListener('click', action);

$('gameModeSelect').addEventListener('change', event => {
  if (mode !== 'home' || !gameModes.some(item => item.id === event.target.value)) return;
  save.gameMode = event.target.value;
  persist(); updateProfile(); audio.click();
  toast(save.map === 'straight' && save.gameMode === 'stunt' ? stuntHint : gameModes.find(item => item.id === save.gameMode).description, 4500);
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
  renderLobby(); updateDock(); eventsUI.tick(); audio.click();
});
enableSwipe($('carouselContent'), moveCarousel);
$('homeOverlay').addEventListener('click', event => {
  const open = event.target.closest('[data-open]');
  if (open) { openModal(open.dataset.open); return; }
  const step = event.target.closest('[data-carousel-step]');
  const dot = event.target.closest('[data-carousel-index]');
  const card = event.target.closest('[data-carousel-offset]');
  if (step) moveCarousel(Number(step.dataset.carouselStep));
  else if (dot) browseCarousel(Number(dot.dataset.carouselIndex));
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
  document.body.dataset.graphics = renderer.quality;
  if (mode === 'home') renderLobby();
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
    if (modal === 'winter' && ['ArrowLeft', 'ArrowRight'].includes(event.code)) { event.preventDefault(); eventsUI.move(event.code === 'ArrowRight' ? 1 : -1); }
    if (event.code === 'Escape') { event.preventDefault(); closeModal(); }
    if (event.code === 'Tab') {
      const focusables = [...$(modalIds[modal]).querySelectorAll('button:not(:disabled), a[href], select, input:not(:disabled), [tabindex="0"]')].filter(element => element.getClientRects().length);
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
  if (mode === 'home' && !arenaUI.isOpen && ['ArrowLeft', 'ArrowRight'].includes(event.code)) { event.preventDefault(); moveCarousel(event.code === 'ArrowLeft' ? -1 : 1); }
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
      companion: save.companion, events: JSON.parse(JSON.stringify(save.events)),
      coins: save.coins, best: save.bests[recordKey()] || 0, sound: save.sound,
      performance: renderer.getPerformanceStats(),
      arena: isArena() ? {
        code: arena.room?.code, status: arena.room?.status, vehicleMode: arena.room?.vehicleMode, playerId: arena.id,
        elapsed: arena.room?.elapsed, distance: arena.room?.distance,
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
        fuel: run.fuel, coins: run.coins, gems: run.gems || 0, nitro: run.nitro, boosting: s.boosting,
        nextFuel: isArena() ? null : nextFuelDistance(run, s.x),
        vehicle: run.vehicle, upgrades: { ...run.upgrades }, parts: { ...run.parts },
        map: run.map, event: run.event?.id || null, score: run.event ? eventScore(run, { distance: run.elapsed == null ? s.distance : run.distance }) : 0,
        gameMode: run.gameMode || 'arena', stuntScore: run.stuntScore || 0, recoveries: run.recoveries || 0,
        elapsed: run.elapsed ?? s.time, challengeReward: run.challengeReward || 0,
        test500: run.test500 ? { ...run.test500 } : null,
        speed: s.speed, speedKmh: Math.abs(s.vx) * 3.6, peakSpeed: run.peakSpeed,
        x: s.x, y: s.y, vx: s.vx, vy: s.vy, angle: s.angle, angularVelocity: s.angularVelocity,
        onGround: s.onGround, crashed: s.crashed, reason: run.reason, stuckTime: s.stuckTime, bodyContact: s.bodyContact,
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
