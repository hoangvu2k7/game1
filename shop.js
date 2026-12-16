import { vehicles, characters, upgrades, partSlots, upgradePrice, partKey, MAX_UPGRADE_LEVEL } from './catalog.js';
import { loadoutEffects } from './gameplay.js';
import { GamePhysics } from './physics.js';
import { lobbyVehicleArt } from './lobby-art.js';
import { stockPerformance } from './track-cars.js';
import { badge } from './scenes.js';

const $ = id => document.getElementById(id);
const numberFormat = new Intl.NumberFormat('vi-VN');
const format = n => numberFormat.format(Math.round(n));
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;

export function vehiclePrice(item, compact = false) {
  const coins = badge('coin') + format(item.price) + (compact ? '' : ' xu');
  if (!item.gemPrice) return coins;
  return `${coins} + ${badge('gem')}${format(item.gemPrice)}${compact ? '' : ' ngọc'}`;
}

const metricFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const effects = car => loadoutEffects(car.config.parts, car.config.upgrades);
function partLabel(vehicle, slot, item) {
  const performance = vehicle.stock || vehicle.performance;
  if (performance && slot === 'gearbox' && item.id === 'balanced') return `Hộp số gốc ${performance.gears} cấp`;
  if (performance && slot === 'engine' && item.id === 'stock') return performance.motor;
  return item.name;
}
const upgradeMetrics = {
  engine: ['Lực kéo mỗi kg', 'N/kg', car => car.engineForce / car.mass],
  suspension: ['Độ cứng phuộc', 'kN/m', car => car.spring / 1000],
  tires: ['Độ bám đường', '×', car => car.grip],
  fuel: ['Tiêu hao so với gốc', '%', car => Math.round(effects(car).fuelDrain * 100)],
  gearbox: ['Tốc độ thiết kế', 'km/h', car => Math.round(car.maxSpeed * 3.6)],
  turbo: ['Lực kéo khi đạp ga', 'kN', car => car.engineForce / 1000],
  brakes: ['Hệ số phanh', '×', car => car.brakeForce],
  lightweight: ['Khối lượng', 'kg', car => Math.round(car.mass)],
  handling: ['Gia tốc góc', '°/s²', car => Math.round(car.airControl * 180 / Math.PI)],
  cooling: ['Tốc độ hồi Nitro', '%/s', car => effects(car).nitroRecovery],
  pickup: ['Tầm nhặt xu', 'm', car => effects(car).coinRadius],
  siphon: ['Tầm lấy xăng', 'm', car => effects(car).fuelRadius],
};

function upgradePreview(id, current, trial) {
  const [label, unit, measure] = upgradeMetrics[id];
  const { parts, upgrades } = current.config;
  const value = metricFormat.format(measure(current));
  const title = id === 'cooling' && parts.boost === 'none' ? 'Hồi khi lắp Nitro' : label;
  let comparison = '';
  if (upgrades[id] < MAX_UPGRADE_LEVEL) {
    // Reapply every level to keep each card independent of the previous trial.
    trial.configure({ upgrades: { ...upgrades, [id]: upgrades[id] + 1 } });
    comparison = `${value} → `;
  }
  return `<div class="upgrade-preview"><span>${title}</span><div>${comparison}<strong>${comparison ? metricFormat.format(measure(trial)) : value} ${unit}</strong></div></div>`;
}

/** All shop changes pass through one transaction path; ownership persists per vehicle. */
export function createShop(save, { onChange, onNotice, onSound, onCustomize } = {}) {
  let tab = 'vehicles';
  let partSlot = partSlots[0].id;
  const pages = { vehicles: Math.max(0, Math.floor(vehicles.findIndex(item => item.id === save.vehicle) / 4)), upgrades: 0, parts: 0 };
  const pageSize = 4;
  const vehicle = () => vehicles.find(v => v.id === save.vehicle);
  const driver = () => characters.find(character => character.id === save.character) || characters[0];
  const vehicleStyle = id => ({ ...save.styles[id], driver: driver(), companion: save.companion });
  function setTab(value, slot) {
    if (slot && partSlots.some(item => item.id === slot)) { partSlot = slot; pages.parts = 0; }
    if (!['vehicles', 'upgrades', 'parts'].includes(value)) return;
    tab = value;
    $('garageModal').querySelector('.garage-panel').dataset.shopTab = tab;
    document.querySelectorAll('[data-garage-tab]').forEach(button => {
      const active = button.dataset.garageTab === tab;
      button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
    });
    for (const name of ['vehicles', 'upgrades', 'parts']) $(`${name}Panel`).classList.toggle('hidden', name !== tab);
  }
  function commit(message) {
    if (!$('garageModal').classList.contains('hidden')) render();
    onChange?.(); onNotice?.(message); onSound?.();
  }
  function spend(price, action, message, gemPrice = 0) {
    const missing = [];
    if (save.coins < price) missing.push(`${format(price - save.coins)} xu vàng`);
    if (save.events.gems < gemPrice) missing.push(`${format(gemPrice - save.events.gems)} ngọc`);
    if (missing.length) { onNotice?.(`Cần thêm ${missing.join(' và ')}.`); return false; }
    save.coins -= price;
    save.events.gems -= gemPrice;
    action(); commit(message); return true;
  }
  function selectVehicle(id) {
    const selected = vehicles.find(item => item.id === id);
    if (!selected) return false;
    if (save.vehicle === id) return true;
    const owned = save.unlocked.includes(id);
    return spend(owned ? 0 : selected.price, () => {
      if (!owned) save.unlocked.push(id);
      save.vehicle = id;
      pages.vehicles = Math.floor(vehicles.indexOf(selected) / pageSize);
    }, `${selected.name} đã sẵn sàng. Chọn Phụ tùng để chế bản độ của bạn.`, owned ? 0 : selected.gemPrice);
  }
  function pageItems(items, group) {
    pages[group] = Math.max(0, Math.min(pages[group], Math.ceil(items.length / pageSize) - 1));
    return items.slice(pages[group] * pageSize, (pages[group] + 1) * pageSize);
  }
  function renderPager(group, total) {
    const panel = $(`${group}Panel`);
    let pager = panel.querySelector('.shop-pager');
    if (!pager) {
      pager = document.createElement('nav');
      pager.className = 'shop-pager';
      pager.setAttribute('aria-label', 'Chuyển trang cửa hàng');
      panel.append(pager);
    }
    const count = Math.max(1, Math.ceil(total / pageSize));
    const current = pages[group];
    pager.innerHTML = `<button type="button" data-shop-page="${group}" data-page="${current - 1}" aria-label="Trang trước" ${current === 0 ? 'disabled' : ''}>‹</button><span aria-live="polite">${current + 1} <small>/ ${count}</small></span><button type="button" data-shop-page="${group}" data-page="${current + 1}" aria-label="Trang sau" ${current >= count - 1 ? 'disabled' : ''}>›</button>`;
  }
  function renderPartFilters() {
    let filters = $('partsPanel').querySelector('.part-filters');
    if (!filters) {
      filters = document.createElement('nav');
      filters.className = 'part-filters';
      filters.setAttribute('aria-label', 'Nhóm phụ tùng');
      $('buildSummary').before(filters);
    }
    const labels = { tires: 'Lốp', suspension: 'Phuộc', engine: 'Động cơ', gearbox: 'Hộp số', boost: 'Nitro', tank: 'Bình xăng', utility: 'Tiện ích', protection: 'Bảo vệ' };
    filters.innerHTML = partSlots.map(slot => `<button type="button" data-part-filter="${slot.id}" class="${partSlot === slot.id ? 'active' : ''}" aria-pressed="${partSlot === slot.id}" title="${slot.name}">${icon(slot.icon)}<span>${labels[slot.id]}</span></button>`).join('');
  }
  function renderPreview(p) {
    const v = vehicle(), u = save.upgrades[v.id], parts = save.parts[v.id], style = vehicleStyle(v.id);
    $('garageVehicleName').textContent = v.name;
    $('garageVehicleArt').replaceChildren(lobbyVehicleArt(v.id, style, parts));
    const levels = Object.values(u).reduce((a, b) => a + b, 0);
    const fitted = partSlots.filter(slot => parts[slot.id] !== slot.items[0].id).length;
    $('buildName').textContent = fitted || levels ? `${fitted} phụ tùng · ${levels} cấp nâng` : 'Bản gốc · Sẵn sàng độ';
    $('buildValue').textContent = `BUILD ${v.number}`;
    const stats = [
      ['Tốc độ thiết kế', `${Math.round(p.maxSpeed * 3.6)} km/h`, Math.min(100, p.maxSpeed / (v.stock || v.performance ? 135 : 60) * 100)],
      ['Lực kéo mỗi kg', `${metricFormat.format(p.engineForce / p.mass)} N/kg`, Math.min(100, p.engineForce / p.mass * 5)],
      ['Độ bám tại đường đua', `${metricFormat.format(p.grip)} ×`, Math.min(100, p.grip / 4 * 100)],
      ['Khối lượng', `${Math.round(p.mass)} kg`, Math.min(100, p.mass / 500 * 100)],
    ];
    $('buildStats').innerHTML = stats.map(([label, value, width]) => `<div class="stat-row"><div><span>${label}</span><strong>${value}</strong></div><span class="stat-bar"><i style="width:${width}%"></i></span></div>`).join('');
    $('buildSummary').innerHTML = partSlots.map(slot => {
      const item = slot.items.find(item => item.id === parts[slot.id]);
      return `<span><small>${slot.name}</small><strong>${partLabel(v, slot.id, item)}</strong></span>`;
    }).join('');
  }
  function render() {
    const v = vehicle(), u = save.upgrades[v.id];
    const current = new GamePhysics({ map: save.map, difficulty: save.difficulty, vehicle: v.id, upgrades: u, parts: save.parts[v.id] });
    $('modalCoins').textContent = format(save.coins);
    $('modalGems').textContent = format(save.events.gems);
    if (tab === 'vehicles') {
      $('vehicleGrid').innerHTML = pageItems(vehicles, 'vehicles').map(item => {
        const owned = save.unlocked.includes(item.id), selected = v.id === item.id;
        const performance = item.stock || item.performance ? `<small class="track-spec">${stockPerformance(item.stock || item.performance)}</small>` : '';
        return `<article class="vehicle-card${selected ? ' selected' : ''}${owned ? '' : ' locked'}">
          ${selected ? '<span class="selected-badge">ĐANG LẮP ĐỒ</span>' : owned ? '<span class="owned-badge">ĐÃ SỞ HỮU</span>' : ''}
          <div class="card-art" data-car="${item.id}"></div><span class="card-kicker">${item.number} / ${item.spec}</span>
          <h3>${item.name}${performance}</h3><p>${item.description}</p><div class="vehicle-stats"><span>Tốc độ <b>${item.speed}</b></span><span>Bám đường <b>${item.grip}</b></span></div>
          <button class="card-action" data-vehicle="${item.id}" ${selected ? 'disabled' : ''}>${selected ? 'ĐANG CHỌN' : owned ? 'CHỌN XE' : `${vehiclePrice(item)} · MỞ KHÓA`}</button></article>`;
      }).join('');
      for (const slot of $('vehicleGrid').querySelectorAll('[data-car]')) {
        const id = slot.dataset.car;
        slot.append(lobbyVehicleArt(id, vehicleStyle(id), save.parts[id], slot.parentElement.matches(':only-child') ? 900 : 432));
      }
      $('vehicleCatalogCount').textContent = `${vehicles.length} CÁ TÍNH. VÔ SỐ CHUYẾN ĐI.`;
      renderPager('vehicles', vehicles.length);
    } else if (tab === 'upgrades') {
      const trial = new GamePhysics(current.config);
      $('upgradeGrid').innerHTML = pageItems(upgrades, 'upgrades').map(up => {
        const level = u[up.id];
        const maxed = level >= MAX_UPGRADE_LEVEL;
        return `<article class="upgrade-card" title="${up.description}">
          <div class="card-icon">${icon(up.icon)}</div><span class="card-kicker">CẤP ${level} / ${MAX_UPGRADE_LEVEL}</span>
          <h3>${up.name}</h3>${upgradePreview(up.id, current, trial)}
          <div class="upgrade-levels" aria-label="Cấp ${level} trên ${MAX_UPGRADE_LEVEL}">${Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) => `<span class="${i < level ? 'filled' : ''}"></span>`).join('')}</div>
          <button class="card-action" data-upgrade="${up.id}" ${maxed ? 'disabled' : ''}>${maxed ? 'ĐÃ TỐI ĐA' : `${icon('coin')} ${format(upgradePrice(up, level))} XU · NÂNG`}</button></article>`;
      }).join('');
      renderPager('upgrades', upgrades.length);
    } else {
      const slot = partSlots.find(item => item.id === partSlot);
      $('partsGrid').innerHTML = `<section class="part-section"><div class="part-section-heading"><h4>${icon(slot.icon)}${slot.name}</h4><p>${slot.description}</p></div><div class="parts-options">${pageItems(slot.items, 'parts').map(item => {
        const selected = save.parts[v.id][slot.id] === item.id, owned = save.ownedParts[v.id].includes(partKey(slot.id, item.id));
        return `<article class="part-card${selected ? ' selected' : ''}" title="${item.description}"><span class="card-kicker">${selected ? 'ĐANG LẮP' : owned ? 'ĐÃ SỞ HỮU' : 'PHỤ TÙNG MỚI'}</span><h4>${partLabel(v, slot.id, item)}</h4><p>${item.description}</p><span class="part-stats">${item.stats}</span><button class="card-action" data-part="${item.id}" data-slot="${slot.id}" ${selected ? 'disabled' : ''}>${selected ? 'ĐANG SỬ DỤNG' : owned ? 'LẮP MIỄN PHÍ' : `${icon('coin')} ${format(item.price)} XU · MUA & LẮP`}</button></article>`;
      }).join('')}</div></section>`;
      renderPager('parts', slot.items.length);
      renderPartFilters();
    }
    renderPreview(current); setTab(tab);
  }
  $('garageModal').addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    if (button.dataset.garageTab) {
      const next = button.dataset.garageTab;
      if (next === 'style' || next === 'characters') { onCustomize(next === 'style' ? 'paint' : 'character'); return; }
      if (next !== tab) { setTab(next); render(); onSound?.(); }
      return;
    }
    if (button.dataset.shopPage) {
      pages[button.dataset.shopPage] = Number(button.dataset.page);
      render(); onSound?.(); return;
    }
    if (button.dataset.partFilter) {
      partSlot = button.dataset.partFilter; pages.parts = 0;
      render(); onSound?.(); return;
    }
    if (button.dataset.vehicle) {
      selectVehicle(button.dataset.vehicle);
    } else if (button.dataset.upgrade) {
      const up = upgrades.find(u => u.id === button.dataset.upgrade), level = save.upgrades[save.vehicle][up.id];
      if (level < 8) spend(upgradePrice(up, level), () => { save.upgrades[save.vehicle][up.id]++; }, `${up.name} lên cấp ${level + 1}. Áp dụng từ chuyến đi tiếp theo.`);
    } else if (button.dataset.part) {
      const slot = partSlots.find(s => s.id === button.dataset.slot), item = slot.items.find(i => i.id === button.dataset.part);
      const key = partKey(slot.id, item.id), owned = save.ownedParts[save.vehicle].includes(key);
      spend(owned ? 0 : item.price, () => {
        if (!owned) save.ownedParts[save.vehicle].push(key);
        save.parts[save.vehicle][slot.id] = item.id;
      }, `Đã lắp ${partLabel(vehicle(), slot.id, item)}. Phụ tùng đã mua có thể đổi lại miễn phí trên xe này.`);
    }
  });
  return { render, setTab, getTab: () => tab, selectVehicle };
}
