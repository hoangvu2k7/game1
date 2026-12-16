import { START_X, STREET_STRAIGHT, terrainHeight } from './physics.js';
import { maps, vehicles, arenaVehicles, garageAppearance, partSlots, MAX_UPGRADE_LEVEL } from './catalog.js';
import { lobbyVehicleArt } from './lobby-art.js';

const mapNames = Object.fromEntries(maps.map(map => [map.id, map.name]));
const vehicleNames = Object.fromEntries(vehicles.map(vehicle => [vehicle.id, vehicle.name]));
const partName = (slot, id) => partSlots.find(item => item.id === slot).items.find(item => item.id === id)?.name;
const playerColors = ['#ec7249', '#65b9d2', '#b6d65c', '#c58dc9'];
const statusNames = { waiting: 'Chờ xuất phát', racing: 'Đang đua', finished: 'Về đích', crashed: 'Lật xe', fuel: 'Hết xăng', disconnected: 'Mất kết nối', left: 'Đã rời phòng', dnf: 'Dừng cuộc đua' };
const distanceText = value => `${Math.max(0, Math.floor(Number(value) || 0))} m`;
const validDistance = value => Number.isInteger(value) && value >= 50 && value <= 10000;
export function formatRaceTime(elapsed) {
  const seconds = Math.floor(Math.max(0, elapsed || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const pad = value => String(value).padStart(2, '0');
  return (hours ? hours + ':' : '') + pad(minutes) + ':' + pad(seconds % 60);
}

const node = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
};

/** Lobby and race UI. Player-provided names and server text always use textContent. */
export function createArenaUI({ getGarage, onCreate, onJoin, onConfigure, onVehicle, onReady, onStart, onRematch, onLeave, onClose, onSpectate } = {}) {
  const vehiclePicker = () => `<div class="arena-vehicle-options" role="group" aria-label="Chọn xe đấu trường">${arenaVehicles.map(vehicle => `<button class="arena-vehicle-option" type="button" data-arena-vehicle="${vehicle.id}" aria-pressed="${vehicle.id === 'jeep'}"><strong>${vehicle.name}</strong><span>MAX ${MAX_UPGRADE_LEVEL}/${MAX_UPGRADE_LEVEL}</span></button>`).join('')}</div>`;
  const overlay = node('div', 'arena-overlay hidden');
  overlay.id = 'arenaModal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'arenaTitle');
  overlay.innerHTML = `
    <section class="arena-panel" tabindex="-1">
      <header class="arena-heading">
        <div><span class="arena-eyebrow">CÙNG ĐƯỜNG ĐUA · CÙNG ĐIỂM XUẤT PHÁT</span><h2 id="arenaTitle">ĐẤU TRƯỜNG</h2></div>
        <span class="arena-unlimited">Không giới hạn thời gian</span>
        <button id="arenaCloseBtn" class="arena-close" type="button" aria-label="Đóng đấu trường">×</button>
      </header>
      <p id="arenaConnection" class="arena-connection" role="status">Tạo phòng rồi gửi mã cho bạn bè để đua cùng nhau.</p>
      <p id="arenaError" class="arena-error hidden" role="alert"></p>
      <div id="arenaEntry" class="arena-entry">
        <div class="arena-intro">
          <span class="arena-eyebrow">CHẾ ĐỘ XE KHI TẠO PHÒNG</span>
          <div class="arena-mode-options" role="group" aria-label="Chế độ xe khi tạo phòng">
            <button type="button" data-vehicle-mode="max" aria-pressed="true">Xe MAX</button>
            <button type="button" data-vehicle-mode="garage" aria-pressed="false">Xe gara</button>
          </div>
          <p id="arenaModeHint"></p>
          <div id="arenaEntryVehicles">
            <div id="arenaVehiclePicker" class="arena-vehicle-picker">
              ${vehiclePicker()}
              <div class="arena-garage hidden">
                <div class="arena-garage-art" aria-hidden="true"></div>
                <div class="arena-garage-info">
                  <label class="arena-field" for="arenaGarageCar"><span id="arenaGarageCount">XE CỦA TÔI</span>
                    <select id="arenaGarageCar" aria-label="Xe của tôi" aria-describedby="arenaGarageStats"></select>
                  </label>
                  <div id="arenaGarageStats" aria-live="polite"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="arena-entry-fields">
          <label class="arena-field" for="arenaName">TÊN TAY ĐUA<input id="arenaName" name="arena-name" autocomplete="nickname" maxlength="20" placeholder="Nhập tên của bạn" value="Tay đua" /></label>
          <div class="arena-create-fields"><label class="arena-field" for="arenaMap">ĐỊA HÌNH<select id="arenaMap">${maps.map(map => `<option value="${map.id}">${map.name}</option>`).join('')}</select></label><label class="arena-field" for="arenaDifficulty">ĐỘ KHÓ<select id="arenaDifficulty"><option value="hard">Thử thách</option><option value="extreme">Cực hạn</option></select></label><label class="arena-field" for="arenaDistance">VẠCH ĐÍCH (M)<input id="arenaDistance" name="arena-distance" type="number" inputmode="numeric" min="50" max="10000" step="1" value="300" required /></label></div>
          <button id="arenaCreateBtn" class="arena-button arena-primary" type="button">TẠO PHÒNG MỚI <span aria-hidden="true">↗</span></button>
          <div class="arena-divider"><span>HOẶC THAM GIA CÙNG BẠN</span></div>
          <div class="arena-join-fields"><label class="arena-field" for="arenaCode">MÃ PHÒNG<input id="arenaCode" name="arena-code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="VD: ABC234" /></label><button id="arenaJoinBtn" class="arena-button" type="button">VÀO PHÒNG</button></div>
          <p class="arena-join-hint">Vào bằng mã sẽ theo chế độ của chủ phòng. Bạn có thể đổi xe trong phòng chờ.</p>
        </div>
      </div>
      <div id="arenaRoom" class="arena-room hidden">
        <div class="arena-room-info"><div><span class="arena-eyebrow">MỜI BẠN BÈ BẰNG MÃ PHÒNG</span><strong id="arenaRoomCode" class="arena-room-code"></strong></div><button id="arenaCopyBtn" class="arena-button arena-copy" type="button">SAO CHÉP MÃ</button><span id="arenaTrack" class="arena-track"></span></div>
        <div id="arenaDistanceSettings" class="arena-distance-settings hidden"><label class="arena-field" for="arenaRoomDistance">VẠCH ĐÍCH TRẬN NÀY (M)<input id="arenaRoomDistance" name="arena-room-distance" type="number" inputmode="numeric" min="50" max="10000" step="1" value="300" aria-describedby="arenaDistanceHint" required /></label><button id="arenaApplyDistanceBtn" class="arena-button" type="button">ÁP DỤNG</button><p id="arenaDistanceHint" class="arena-distance-hint" role="status"></p></div>
        <div id="arenaRoomVehicles"><p class="arena-vehicle-hint"></p></div>
        <p id="arenaRoomHint" class="arena-room-hint" role="status"></p>
        <ol id="arenaPlayerList" class="arena-player-list" aria-label="Danh sách tay đua"></ol>
        <div class="arena-room-actions"><button id="arenaLeaveBtn" class="arena-button arena-leave" type="button">RỜI PHÒNG</button><button id="arenaReadyBtn" class="arena-button" type="button">SẴN SÀNG</button><button id="arenaStartBtn" class="arena-button arena-primary" type="button">BẮT ĐẦU ĐUA</button><button id="arenaRematchBtn" class="arena-button arena-primary hidden" type="button">ĐUA LẠI</button></div>
      </div>
      <p class="arena-footnote">2–4 tay đua · 50–10.000 m · Đếm ngược 5 giây · Xăng không giới hạn</p>
    </section>`;
  document.body.append(overlay);
  const get = id => overlay.querySelector(`#${id}`);
  const hud = node('div', 'arena-hud hidden');
  hud.id = 'arenaHud';
  hud.innerHTML = `
    <button id="arenaMapToggle" class="arena-map-toggle" type="button" aria-expanded="false" aria-controls="arenaRaceMap">BẢN ĐỒ <span aria-hidden="true">▾</span></button>
    <section id="arenaRaceMap" class="arena-board hidden" aria-label="Bản đồ và thứ hạng trực tiếp">
      <div class="arena-board-heading"><span>BẢN ĐỒ ĐƯỜNG ĐUA</span><strong id="arenaRaceClock" role="timer" aria-label="Thời gian đã đua"></strong></div>
      <div class="arena-map-profile" aria-hidden="true">
        <svg viewBox="0 0 200 34" preserveAspectRatio="none"><path id="arenaMapGround" class="arena-map-ground"></path><path id="arenaMapRoad" class="arena-map-road"></path><path class="arena-map-finish" d="M196 31V3m0 0h-10v9h10"></path></svg>
        <div class="arena-map-endpoints"><span>0 m</span><span id="arenaMapFinish"></span></div>
      </div>
      <ol id="arenaRaceStandings" class="arena-race-standings" aria-label="Vị trí tay đua từ xuất phát đến đích"></ol>
      <span id="arenaRaceTarget" class="arena-race-target">ĐÍCH 300 m</span>
    </section>
    <div id="arenaSpectator" class="arena-spectator hidden">
      <p id="arenaSpectatorReason" class="arena-spectator-reason"></p>
      <div class="arena-spectator-controls"><button id="arenaSpectatePrevious" type="button" aria-label="Xem tay đua trước">‹</button><div class="arena-spectator-identity"><span>ĐANG XEM</span><strong id="arenaSpectatorName" role="status"></strong></div><button id="arenaSpectateNext" type="button" aria-label="Xem tay đua tiếp theo">›</button></div>
    </div>
    <div id="arenaCountdown" class="arena-countdown hidden" role="status"></div>`;
  (document.getElementById('gameStage') || document.body).append(hud);
  let room = null;
  let playerId = null;
  let selectedVehicle = 'jeep';
  let vehicleMode = 'max';
  let garageCars = new Map();
  let selectedGarageCar;
  let customDistance = false;
  let priorFocus = null;
  let copiedTimer = null;
  let hudKey = '';
  let mapKey = '';
  let mapRaceKey = '';
  let mapExpanded = false;
  let latestRace = null;
  const standingRows = [];
  const table = hud.querySelector('#arenaRaceStandings');
  const clock = hud.querySelector('#arenaRaceClock');
  const targetLabel = hud.querySelector('#arenaRaceTarget');
  const countdownElement = hud.querySelector('#arenaCountdown');
  const updateText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
  let opened = false;
  let inertShell = false;

  const setVisible = (element, visible) => element.classList.toggle('hidden', !visible);
  const picker = get('arenaVehiclePicker');
  const garageSelect = get('arenaGarageCar');
  const garagePanel = picker.querySelector('.arena-garage');
  const maxButtons = picker.querySelectorAll('[data-arena-vehicle]');
  const modeButtons = overlay.querySelectorAll('[data-vehicle-mode]');
  function refreshGarage() {
    const garage = getGarage();
    garageCars = new Map(garage.cars.map(build => [build.vehicle, build]));
    selectedGarageCar = garage.selected;
    garageSelect.replaceChildren(...garage.cars.map(build => new Option(vehicleNames[build.vehicle], build.vehicle)));
    get('arenaGarageCount').textContent = `XE CỦA TÔI · ${garageCars.size} XE`;
  }
  function renderPicker() {
    const holder = get(room ? 'arenaRoomVehicles' : 'arenaEntryVehicles');
    if (picker.parentElement !== holder) holder.prepend(picker);
    const garage = (room?.vehicleMode || vehicleMode) === 'garage';
    setVisible(picker.querySelector('.arena-vehicle-options'), !garage);
    setVisible(garagePanel, garage);
    for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.vehicleMode === vehicleMode));
    get('arenaModeHint').textContent = garage
      ? 'Mỗi tay đua chọn xe đã mở khóa và dùng bản độ của mình. Nitro chỉ có trên xe đã lắp.'
      : 'Chọn 1 trong 4 xe miễn phí. Tất cả nâng cấp đều đạt cấp tối đa và có sẵn Nitro Kit.';
    if (garage) {
      const build = room?.loadouts?.[playerId] || garageCars.get(selectedGarageCar);
      if (!build) return;
      garageSelect.value = build.vehicle;
      const art = garagePanel.querySelector('.arena-garage-art');
      const key = JSON.stringify([build.vehicle, build.style, build.parts.tires]);
      if (art.dataset.preview !== key) {
        art.replaceChildren(lobbyVehicleArt(build.vehicle, garageAppearance(build), build.parts, 432));
        art.dataset.preview = key;
      }
      const boost = build.parts.boost === 'none' ? 'Chưa lắp Nitro' : partName('boost', build.parts.boost);
      const model = vehicles.find(vehicle => vehicle.id === build.vehicle);
      const performance = model?.stock || model?.performance;
      const engine = build.parts.engine === 'stock' && performance ? performance.motor : partName('engine', build.parts.engine);
      get('arenaGarageStats').replaceChildren(
        node('strong', '', `Động cơ ${build.upgrades.engine}/${MAX_UPGRADE_LEVEL} · Turbo ${build.upgrades.turbo}/${MAX_UPGRADE_LEVEL}`),
        node('span', '', `${engine} · ${partName('tires', build.parts.tires)}`),
        node('span', '', boost));
    } else {
      for (const button of maxButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.arenaVehicle === selectedVehicle));
        if (!button.querySelector('.lobby-vehicle-art')) button.prepend(lobbyVehicleArt(button.dataset.arenaVehicle, {}, {}, 216));
      }
    }
  }
  for (const button of modeButtons) button.addEventListener('click', () => {
    if (room) return;
    vehicleMode = button.dataset.vehicleMode;
    renderPicker();
  });
  garageSelect.addEventListener('change', () => {
    const garage = garageCars.get(garageSelect.value);
    if (!garage || room && room.status !== 'lobby') return;
    if (room) {
      // Keep the confirmed selection visible until the room accepts the change.
      garageSelect.value = selectedGarageCar;
      onVehicle?.({ garage });
    } else { selectedGarageCar = garage.vehicle; renderPicker(); }
  });
  for (const button of maxButtons) button.addEventListener('click', () => {
    const vehicle = button.dataset.arenaVehicle;
    if (vehicle === selectedVehicle || room && room.status !== 'lobby') return;
    if (room) onVehicle?.({ vehicle });
    else { selectedVehicle = vehicle; renderPicker(); }
  });
  const setMapExpanded = expanded => {
    mapExpanded = expanded;
    if (expanded && latestRace) drawBoard(latestRace.race, latestRace.id, latestRace.spectatingId);
    setVisible(hud.querySelector('#arenaRaceMap'), expanded);
    const toggle = hud.querySelector('#arenaMapToggle');
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Ẩn bản đồ đường đua' : 'Hiện bản đồ đường đua');
    toggle.querySelector('span').textContent = expanded ? '×' : '▾';
  };
  setMapExpanded(false);
  hud.querySelector('#arenaMapToggle').addEventListener('click', () => setMapExpanded(!mapExpanded));
  hud.querySelector('#arenaSpectatePrevious').addEventListener('click', () => onSpectate?.(-1));
  hud.querySelector('#arenaSpectateNext').addEventListener('click', () => onSpectate?.(1));
  hud.querySelector('#arenaSpectator').addEventListener('keydown', event => event.stopPropagation());
  const nameValue = () => get('arenaName').value.trim() || 'Tay đua';
  const close = () => {
    if (!opened) return;
    opened = false;
    overlay.classList.add('hidden');
    document.body.classList.remove('arena-open');
    if (inertShell) document.querySelector('.app-shell')?.removeAttribute('inert');
    inertShell = false;
    if (priorFocus?.isConnected) priorFocus.focus({ preventScroll: true });
  };
  function useMapDistance() {
    const map = get('arenaMap').value;
    if (!customDistance) get('arenaDistance').value = map === 'straight' ? 1000 : map === 'street' ? STREET_STRAIGHT : 300;
  }
  const open = (options = {}) => {
    if (!room && !opened) {
      refreshGarage();
      renderPicker();
    }
    if (options.name != null) get('arenaName').value = options.name;
    if (options.map in mapNames) { get('arenaMap').value = options.map; useMapDistance(); }
    if (options.difficulty) get('arenaDifficulty').value = options.difficulty === 'extreme' ? 'extreme' : 'hard';
    if (options.code != null) get('arenaCode').value = String(options.code).toUpperCase();
    if (!opened) priorFocus = document.activeElement;
    opened = true;
    overlay.classList.remove('hidden');
    document.body.classList.add('arena-open');
    const shell = document.querySelector('.app-shell');
    if (shell && !shell.hasAttribute('inert')) { shell.setAttribute('inert', ''); inertShell = true; }
    if (!overlay.contains(document.activeElement) || !document.activeElement.getClientRects().length) get('arenaCloseBtn').focus({ preventScroll: true });
  };
  const showError = message => {
    get('arenaError').textContent = String(message || '');
    setVisible(get('arenaError'), Boolean(message));
  };
  const readDistance = element => {
    const value = Number(element.value);
    const valid = validDistance(value) && element.value.trim() !== '';
    element.setAttribute('aria-invalid', String(!valid));
    if (!valid) { showError('Vạch đích phải là số nguyên từ 50 đến 10.000 mét.'); element.focus(); return null; }
    return value;
  };
  function updateDistanceSettings() {
    const editable = room?.status === 'lobby' && room.hostId === playerId;
    const dirty = editable && Number(get('arenaRoomDistance').value) !== room.distance;
    get('arenaApplyDistanceBtn').disabled = !editable || !dirty;
    get('arenaDistanceHint').textContent = dirty ? 'Bấm ÁP DỤNG để lưu cự ly trước khi bắt đầu.' : '50–10.000 m. Đổi cự ly sẽ yêu cầu các tay đua khác sẵn sàng lại.';
    const players = room?.players || [];
    get('arenaStartBtn').disabled = !editable || dirty || players.length < 2 || players.some(player => !player.ready || player.connected === false);
  }
  const applyDistance = () => {
    if (room?.status !== 'lobby' || room.hostId !== playerId) return;
    const distance = readDistance(get('arenaRoomDistance'));
    if (distance === null) return;
    showError('');
    onConfigure?.({ distance });
  };
  const requestClose = () => { if (onClose) onClose(); else close(); };
  get('arenaCloseBtn').addEventListener('click', requestClose);
  overlay.addEventListener('click', event => { if (event.target === overlay) requestClose(); });
  overlay.addEventListener('keydown', event => {
    // Keep garage and driving shortcuts from firing while entering a name or room code.
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); requestClose(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...overlay.querySelectorAll('button:not(:disabled),input,select,[tabindex="0"]')].filter(el => el.getClientRects().length);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  get('arenaCode').addEventListener('input', event => { event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  get('arenaCreateBtn').addEventListener('click', () => {
    const distance = readDistance(get('arenaDistance'));
    if (distance === null) return;
    const choice = vehicleMode === 'garage' ? { garage: garageCars.get(selectedGarageCar) } : { vehicle: selectedVehicle };
    showError(''); onCreate?.({ name: nameValue(), vehicleMode, ...choice, map: get('arenaMap').value, difficulty: get('arenaDifficulty').value, distance });
  });
  get('arenaMap').addEventListener('change', useMapDistance);
  get('arenaDistance').addEventListener('input', () => { customDistance = true; get('arenaDistance').removeAttribute('aria-invalid'); });
  get('arenaRoomDistance').addEventListener('input', () => { get('arenaRoomDistance').removeAttribute('aria-invalid'); updateDistanceSettings(); });
  get('arenaRoomDistance').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); applyDistance(); } });
  get('arenaApplyDistanceBtn').addEventListener('click', applyDistance);
  const join = () => {
    const code = get('arenaCode').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) { showError('Nhập mã phòng gồm 6 chữ hoặc số.'); get('arenaCode').focus(); return; }
    // Only the host chooses the rules. Joining works from either entry tab.
    showError(''); onJoin?.({ name: nameValue(), code, vehicle: selectedVehicle, garage: garageCars.get(selectedGarageCar) });
  };
  get('arenaJoinBtn').addEventListener('click', join);
  get('arenaCode').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); join(); } });
  get('arenaReadyBtn').addEventListener('click', () => onReady?.(!room?.players?.find(player => player.id === playerId)?.ready));
  get('arenaStartBtn').addEventListener('click', () => { if (!get('arenaStartBtn').disabled) onStart?.(); });
  get('arenaRematchBtn').addEventListener('click', () => onRematch?.());
  get('arenaLeaveBtn').addEventListener('click', () => onLeave?.());
  get('arenaCopyBtn').addEventListener('click', async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      get('arenaCopyBtn').textContent = 'ĐÃ SAO CHÉP!';
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => { get('arenaCopyBtn').textContent = 'SAO CHÉP MÃ'; }, 1800);
    } catch {
      const selection = window.getSelection(), range = document.createRange();
      range.selectNodeContents(get('arenaRoomCode')); selection.removeAllRanges(); selection.addRange(range);
      get('arenaRoomHint').textContent = 'Giữ hoặc bấm Ctrl+C để sao chép mã phòng đã chọn.';
    }
  });

  function setRoom(nextRoom, id) {
    if (room?.code !== nextRoom?.code || playerId !== id || !nextRoom || nextRoom.status === 'lobby') { hudKey = ''; mapKey = ''; mapRaceKey = ''; setMapExpanded(false); }
    const preserveDistanceEdit = room?.code === nextRoom?.code && room?.status === 'lobby' && nextRoom?.status === 'lobby' && room?.hostId === id && nextRoom?.hostId === id && room?.distance === nextRoom?.distance;
    room = nextRoom;
    playerId = id;
    showError('');
    setVisible(get('arenaEntry'), !room);
    setVisible(get('arenaRoom'), Boolean(room));
    get('arenaTitle').textContent = room?.status === 'finished' ? 'KẾT QUẢ ĐẤU TRƯỜNG' : 'ĐẤU TRƯỜNG';
    if (!room) { latestRace = null; if (opened) renderPicker(); hud.classList.add('hidden'); return; }
    const players = room.players || [];
    const host = room.hostId === id;
    const self = players.find(player => player.id === id);
    const lobby = room.status === 'lobby';
    const finished = room.status === 'finished';
    const garage = room.vehicleMode === 'garage';
    if (lobby) {
      if (garage) selectedGarageCar = self?.vehicle;
      else selectedVehicle = self?.vehicle || 'jeep';
      renderPicker();
    }
    setVisible(get('arenaRoomVehicles'), lobby);
    get('arenaRoomVehicles').querySelector('.arena-vehicle-hint').textContent = !host ? 'Đổi xe rồi bấm SẴN SÀNG để xác nhận.'
      : garage ? 'Mỗi người dùng bản độ đã lưu trong gara của mình.' : 'Cả phòng dùng xe nâng cấp tối đa, có sẵn Nitro Kit.';
    setVisible(get('arenaDistanceSettings'), lobby && host);
    if (!preserveDistanceEdit) { get('arenaRoomDistance').value = room.distance || 300; get('arenaRoomDistance').removeAttribute('aria-invalid'); }
    get('arenaRoomCode').textContent = room.code;
    get('arenaTrack').textContent = `${garage ? 'XE GARA' : 'XE MAX'} · ${mapNames[room.map] || 'Đồi gãy'} · ${room.difficulty === 'extreme' ? 'Cực hạn' : 'Thử thách'} · ${room.distance || 300} m`;
    const connected = players.filter(player => player.connected !== false);
    const ready = connected.filter(player => player.ready);
    get('arenaRoomHint').textContent = finished ? (host ? 'Trận đua đã kết thúc. Đua lại để trở về phòng chờ.' : 'Trận đua đã kết thúc. Chờ chủ phòng mở trận tiếp theo.') : lobby ? (connected.length < 2 ? 'Gửi mã phòng cho một người bạn. Cần ít nhất 2 người để xuất phát.' : `${ready.length}/${connected.length} tay đua sẵn sàng. ${host ? 'Bắt đầu khi cả phòng đã sẵn sàng.' : 'Chủ phòng sẽ bắt đầu khi cả phòng sẵn sàng.'}`) : room.status === 'countdown' ? 'Chuẩn bị xuất phát!' : 'Cuộc đua đang diễn ra.';
    const entries = finished && room.standings?.length ? room.standings : players;
    get('arenaPlayerList').replaceChildren(...entries.map((player, index) => {
      const row = node('li', `arena-player${player.id === id ? ' is-you' : ''}`);
      const badge = node('span', 'arena-player-rank', finished ? String(player.rank || index + 1).padStart(2, '0') : String(index + 1).padStart(2, '0'));
      const identity = node('div', 'arena-player-identity');
      const tuning = garage ? `Động cơ ${room.loadouts[player.id].upgrades.engine}/${MAX_UPGRADE_LEVEL}` : `MAX ${MAX_UPGRADE_LEVEL}/${MAX_UPGRADE_LEVEL}`;
      identity.append(node('strong', '', `${player.name || 'Tay đua'}${player.id === id ? ' (bạn)' : ''}`), node('small', '', `${player.id === room.hostId ? 'CHỦ PHÒNG' : 'TAY ĐUA'} · ${vehicleNames[player.vehicle] || vehicleNames.jeep} · ${tuning}`));
      const state = node('span', 'arena-player-status');
      if (finished) state.textContent = player.status === 'finished' && Number.isFinite(player.finishTime) ? `${player.finishTime.toFixed(2)} giây` : `${distanceText(player.distance)} · ${statusNames[player.status] || 'Dừng cuộc đua'}`;
      else { state.textContent = player.connected === false ? 'Đang kết nối lại…' : player.ready ? 'SẴN SÀNG' : 'ĐANG CHỜ'; state.classList.toggle('is-ready', player.connected !== false && player.ready); }
      row.append(badge, identity, state); return row;
    }));
    setVisible(get('arenaReadyBtn'), lobby);
    get('arenaReadyBtn').textContent = self?.ready ? 'HỦY SẴN SÀNG' : 'SẴN SÀNG';
    get('arenaReadyBtn').setAttribute('aria-pressed', String(Boolean(self?.ready)));
    setVisible(get('arenaStartBtn'), lobby && host);
    updateDistanceSettings();
    setVisible(get('arenaRematchBtn'), finished && host);
    updateRace(room, id);
  }

  function updateMap(race, players) {
    const target = race.distance || 300;
    const start = players.find(player => Number.isFinite(player.state?.startX))?.state.startX ?? START_X;
    const nextMapKey = `${race.map}/${race.difficulty}/${target}/${start}`;
    if (nextMapKey === mapKey) return;
    mapKey = nextMapKey;
    const samples = Array.from({ length: 101 }, (_, index) => terrainHeight(start + target * index / 100, race.map, race.difficulty));
    const low = Math.min(...samples), high = Math.max(...samples);
    const points = samples.map((height, index) => `${(4 + 192 * index / 100).toFixed(1)},${(28 - (height - low) / Math.max(1, high - low) * 23).toFixed(1)}`);
    const road = `M${points.join('L')}`;
    hud.querySelector('#arenaMapRoad').setAttribute('d', road);
    hud.querySelector('#arenaMapGround').setAttribute('d', `${road}L196,34L4,34Z`);
    hud.querySelector('#arenaMapFinish').textContent = `ĐÍCH ${distanceText(target)}`;
  }

  function updateSpectator(race, id, spectatingId) {
    const players = race.players || [];
    const self = players.find(player => player.id === id);
    const eligible = players.filter(player => player.id !== id && player.status === 'racing' && player.connected !== false);
    const watched = eligible.find(player => player.id === spectatingId);
    const visible = race.status === 'racing' && self && !['racing', 'waiting'].includes(self.status) && Boolean(watched);
    setVisible(hud.querySelector('#arenaSpectator'), visible);
    if (!visible) return;
    const status = self.status === 'crashed' && self.state?.crashReason === 'propulsion' ? 'Xe bị kẹt' : statusNames[self.status] || 'Dừng cuộc đua';
    const reason = self.status === 'finished' ? 'BẠN ĐÃ VỀ ĐÍCH' : `BẠN ĐÃ DỪNG · ${status.toLocaleUpperCase('vi-VN')}`;
    hud.querySelector('#arenaSpectatorReason').textContent = reason;
    const label = hud.querySelector('#arenaSpectatorName');
    const name = watched.name || 'Tay đua';
    if (label.textContent !== name) label.textContent = name;
    for (const button of hud.querySelectorAll('.arena-spectator-controls button')) button.disabled = eligible.length < 2;
  }

  function updateRace(race, id = playerId, { spectatingId = null } = {}) {
    const active = race && ['countdown', 'racing'].includes(race.status);
    hud.classList.toggle('hidden', !active);
    if (!active) { latestRace = null; hudKey = ''; mapRaceKey = ''; setMapExpanded(false); return; }
    const nextMapRaceKey = `${race.code}/${race.startAt}/${id}`;
    if (nextMapRaceKey !== mapRaceKey) { mapRaceKey = nextMapRaceKey; setMapExpanded(false); }
    const countdown = race.status === 'countdown';
    countdownElement.classList.toggle('hidden', !countdown);
    if (countdown) updateText(countdownElement, String(Math.max(1, Math.ceil((race.startAt - race.serverTime) / 1000))));
    updateSpectator(race, id, spectatingId);
    latestRace = { race, id, spectatingId };
    if (mapExpanded) drawBoard(race, id, spectatingId);
  }

  function drawBoard(race, id, spectatingId) {
    const countdown = race.status === 'countdown';
    updateText(clock, countdown ? 'XUẤT PHÁT' : formatRaceTime(race.elapsed));
    updateText(targetLabel, `ĐÍCH ${race.distance || 300} m · ${race.code || ''}`);
    const players = race.players || [];
    const standings = race.standings?.length ? race.standings.map(player => ({ ...players.find(candidate => candidate.id === player.id), ...player })) : [...players].sort((a, b) => (b.distance || 0) - (a.distance || 0));
    updateMap(race, players);
    const position = player => Number.isFinite(player.state?.x) && Number.isFinite(player.state?.startX) ? Math.max(0, player.state.x - player.state.startX) : Math.max(0, player.distance || 0);
    const nextKey = JSON.stringify([race.code, race.distance, id, spectatingId, standings.map(player => [player.id, player.name, position(player).toFixed(1), player.status, player.connected, player.rank])]);
    if (nextKey === hudKey) return;
    hudKey = nextKey;
    while (standingRows.length > standings.length) standingRows.pop().row.remove();
    standings.forEach((player, index) => {
      if (!standingRows[index]) {
        const row = node('li', 'arena-race-row'), identity = node('div', 'arena-race-identity');
        const rank = node('b'), label = node('span', 'arena-race-name'), state = node('strong');
        identity.append(rank, label, state);
        const lane = node('div', 'arena-map-lane'), track = node('div', 'arena-map-track');
        lane.setAttribute('aria-hidden', 'true');
        const fill = node('span', 'arena-map-progress'), marker = node('span', 'arena-map-marker');
        track.append(fill, marker); lane.append(track); row.append(identity, lane); table.append(row);
        standingRows.push({ row, rank, label, state, fill, marker });
      }
      const { row, rank, label, state, fill, marker } = standingRows[index];
      row.classList.toggle('is-you', player.id === id);
      row.classList.toggle('is-watched', player.id === spectatingId);
      const colorIndex = players.findIndex(candidate => candidate.id === player.id);
      row.style.setProperty('--racer-color', playerColors[Math.max(0, colorIndex) % playerColors.length]);
      const name = `${player.name || 'Tay đua'}${player.id === id ? ' (bạn)' : ''}`;
      const distance = position(player);
      const stopped = !['racing', 'waiting', 'finished'].includes(player.status) || player.connected === false;
      row.classList.toggle('is-stopped', stopped);
      const progress = Math.max(0, Math.min(100, distance / (race.distance || 300) * 100));
      const status = player.status === 'finished' ? 'ĐÍCH ✓' : player.connected === false ? 'Mất kết nối' : stopped ? statusNames[player.status] || 'Dừng' : `Còn ${distanceText(Math.ceil(Math.max(0, (race.distance || 300) - distance)))}`;
      updateText(rank, String(player.rank || index + 1));
      updateText(label, name); updateText(state, status);
      updateText(marker, stopped ? '×' : '');
      fill.style.width = marker.style.left = `${progress}%`;
      row.setAttribute('aria-label', `${player.rank || index + 1}. ${name}. ${status}. Vị trí ${distanceText(distance)}.`);
    });
  }

  return {
    open, close, setRoom, updateRace, showError,
    connection(text, connected) {
      get('arenaConnection').textContent = String(text || '');
      get('arenaConnection').classList.toggle('reconnecting', !connected);
    },
    get isOpen() { return opened; },
    destroy() { close(); clearTimeout(copiedTimer); overlay.remove(); hud.remove(); },
  };
}
