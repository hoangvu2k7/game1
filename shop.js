import { vehicles, characters, upgrades, partSlots, paints, rims, decals, upgradePrice, partKey } from './catalog.js';
import { GamePhysics } from './physics.js';
import { lobbyVehicleArt } from './lobby-art.js';
import { characterSVG } from './driver-art.js';

const $ = id => document.getElementById(id);
const numberFormat = new Intl.NumberFormat('vi-VN');
const format = n => numberFormat.format(Math.round(n));
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;

/** All shop changes pass through one transaction path; ownership persists per vehicle. */
export function createShop(save, { onChange, onNotice, onSound } = {}) {
  let tab = 'vehicles';
  let partSlot = partSlots[0].id;
  const pages = { vehicles: Math.max(0, Math.floor(vehicles.findIndex(item => item.id === save.vehicle) / 4)), characters: Math.max(0, Math.floor(characters.findIndex(item => item.id === save.character) / 4)), upgrades: 0, parts: 0 };
  const pageSize = 4;
  const vehicle = () => vehicles.find(v => v.id === save.vehicle);
  const driver = () => characters.find(character => character.id === save.character) || characters[0];
  const vehicleStyle = id => ({ ...save.styles[id], driver: driver() });
  function setTab(value) {
    if (!['vehicles', 'characters', 'upgrades', 'parts', 'style'].includes(value)) return;
    tab = value;
    $('garageModal').querySelector('.garage-panel').dataset.shopTab = tab;
    document.querySelectorAll('[data-garage-tab]').forEach(button => {
      const active = button.dataset.garageTab === tab;
      button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
    });
    for (const name of ['vehicles', 'characters', 'upgrades', 'parts', 'style']) $(`${name}Panel`).classList.toggle('hidden', name !== tab);
  }
  function commit(message) {
    render(); onChange?.(); onNotice?.(message); onSound?.();
  }
  function spend(price, action, message) {
    if (save.coins < price) { onNotice?.(`Cần thêm ${format(price - save.coins)} xu. Chinh phục đường đua để kiếm thêm nhé!`); return false; }
    save.coins -= price; action(); commit(message); return true;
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
    }, `${selected.name} đã sẵn sàng. Chọn Phụ tùng để chế bản độ của bạn.`);
  }
  function pageItems(items, group) {
    pages[group] = Math.max(0, Math.min(pages[group], Math.ceil(items.length / pageSize) - 1));
    return items.slice(pages[group] * pageSize, (pages[group] + 1) * pageSize);
  }
  function selectCharacter(id) {
    const selected = characters.find(character => character.id === id);
    if (!selected) return false;
    if (save.character === id) return true;
    const owned = save.unlockedCharacters.includes(id);
    return spend(owned ? 0 : selected.price, () => {
      if (!owned) save.unlockedCharacters.push(id);
      save.character = id;
      pages.characters = Math.floor(characters.indexOf(selected) / pageSize);
    }, `${selected.name} đã nhận tay lái. Nhân vật dùng được trên mọi xe.`);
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
  function renderPreview() {
    const v = vehicle(), u = save.upgrades[v.id], parts = save.parts[v.id], style = vehicleStyle(v.id);
    const p = new GamePhysics({ map: save.map, difficulty: save.difficulty, vehicle: v.id, upgrades: u, parts });
    $('garageVehicleName').textContent = v.name;
    $('garageVehicleArt').innerHTML = lobbyVehicleArt(v.id, style, parts);
    const levels = Object.values(u).reduce((a, b) => a + b, 0);
    const fitted = partSlots.filter(slot => parts[slot.id] !== slot.items[0].id).length;
    $('buildName').textContent = fitted || levels ? `${fitted} phụ tùng · ${levels} cấp nâng` : 'Bản gốc · Sẵn sàng độ';
    $('buildValue').textContent = `BUILD ${v.number}`;
    const stats = [
      ['Tốc độ thiết kế', `${Math.round(p.maxSpeed * 3.6)} km/h`, Math.min(100, p.maxSpeed / 60 * 100)],
      ['Lực kéo / trọng lượng', `${(p.engineForce / p.mass).toFixed(1)} N/kg`, Math.min(100, p.engineForce / p.mass * 5)],
      ['Độ bám tại đường đua', `${p.grip.toFixed(2)} ×`, Math.min(100, p.grip / 4 * 100)],
      ['Khối lượng', `${Math.round(p.mass)} kg`, Math.min(100, p.mass / 500 * 100)],
    ];
    $('buildStats').innerHTML = stats.map(([label, value, width]) => `<div class="stat-row"><div><span>${label}</span><strong>${value}</strong></div><span class="stat-bar"><i style="width:${width}%"></i></span></div>`).join('');
    $('buildSummary').innerHTML = partSlots.map(slot => `<span><small>${slot.name}</small><strong>${slot.items.find(item => item.id === parts[slot.id]).name}</strong></span>`).join('');
  }
  function render() {
    const v = vehicle(), u = save.upgrades[v.id];
    $('modalCoins').textContent = format(save.coins);
    $('vehicleGrid').innerHTML = pageItems(vehicles, 'vehicles').map(item => {
      const owned = save.unlocked.includes(item.id), selected = v.id === item.id;
      return `<article class="vehicle-card${selected ? ' selected' : ''}${owned ? '' : ' locked'}">
        ${selected ? '<span class="selected-badge">ĐANG LẮP ĐỒ</span>' : owned ? '<span class="owned-badge">ĐÃ SỞ HỮU</span>' : ''}
        <div class="card-art">${lobbyVehicleArt(item.id, vehicleStyle(item.id), save.parts[item.id])}</div><span class="card-kicker">${item.number} / ${item.spec}</span>
        <h3>${item.name}</h3><p>${item.description}</p><div class="vehicle-stats"><span>Tốc độ <b>${item.speed}</b></span><span>Bám đường <b>${item.grip}</b></span></div>
        <button class="card-action" data-vehicle="${item.id}" ${selected ? 'disabled' : ''}>${selected ? 'ĐANG CHỌN' : owned ? 'CHỌN XE' : `${icon('coin')} ${format(item.price)} XU · MỞ KHÓA`}</button></article>`;
    }).join('');
    $('vehicleCatalogCount').textContent = `${vehicles.length} CÁ TÍNH. VÔ SỐ CHUYẾN ĐI.`;
    $('characterGrid').innerHTML = pageItems(characters, 'characters').map(item => {
      const owned = save.unlockedCharacters.includes(item.id), selected = save.character === item.id;
      return `<article class="character-card${selected ? ' selected' : ''}" title="${item.description}">
        ${selected ? '<span class="selected-badge">ĐANG CẦM LÁI</span>' : owned ? '<span class="owned-badge">ĐÃ SỞ HỮU</span>' : ''}
        <div class="character-portrait">${characterSVG(item)}</div><div class="character-details"><span class="card-kicker">TAY ĐUA ${item.number}</span><h3>${item.name}</h3><p>${item.description}</p></div>
        <button class="card-action" data-character="${item.id}" ${selected ? 'disabled' : ''}>${selected ? 'ĐANG CHỌN' : owned ? 'CHỌN TAY ĐUA' : `${icon('coin')} ${format(item.price)} XU · MỞ KHÓA`}</button></article>`;
    }).join('');
    $('upgradeGrid').innerHTML = pageItems(upgrades, 'upgrades').map(up => {
      const level = u[up.id];
      return `<article class="upgrade-card"><div class="card-icon">${icon(up.icon)}</div><span class="card-kicker">CẤP ${level} / 8</span><h3>${up.name}</h3><p>${up.description}</p><div class="upgrade-levels" aria-label="Cấp ${level} trên 8">${Array.from({ length: 8 }, (_, i) => `<span class="${i < level ? 'filled' : ''}"></span>`).join('')}</div><button class="card-action" data-upgrade="${up.id}" ${level >= 8 ? 'disabled' : ''}>${level >= 8 ? 'ĐÃ TỐI ĐA' : `${icon('coin')} ${format(upgradePrice(up, level))} XU · NÂNG`}</button></article>`;
    }).join('');
    const slot = partSlots.find(item => item.id === partSlot);
    $('partsGrid').innerHTML = `<section class="part-section"><div class="part-section-heading"><h4>${icon(slot.icon)}${slot.name}</h4><p>${slot.description}</p></div><div class="parts-options">${pageItems(slot.items, 'parts').map(item => {
      const selected = save.parts[v.id][slot.id] === item.id, owned = save.ownedParts[v.id].includes(partKey(slot.id, item.id));
      return `<article class="part-card${selected ? ' selected' : ''}" title="${item.description}"><span class="card-kicker">${selected ? 'ĐANG LẮP' : owned ? 'ĐÃ SỞ HỮU' : 'PHỤ TÙNG MỚI'}</span><h4>${item.name}</h4><p>${item.description}</p><span class="part-stats">${item.stats}</span><button class="card-action" data-part="${item.id}" data-slot="${slot.id}" ${selected ? 'disabled' : ''}>${selected ? 'ĐANG SỬ DỤNG' : owned ? 'LẮP MIỄN PHÍ' : `${icon('coin')} ${format(item.price)} XU · MUA & LẮP`}</button></article>`;
    }).join('')}</div></section>`;
    $('paintGrid').innerHTML = paints.map(paint => {
      const selected = save.styles[v.id].paint === paint.color, owned = save.ownedStyles[v.id].includes(`paint:${paint.id}`);
      return `<button class="paint-swatch${selected ? ' selected' : ''}" data-style="paint" data-item="${paint.id}" aria-pressed="${selected}" title="${paint.name}" ${selected ? 'disabled' : ''}><span style="background:${paint.color}"></span><strong>${paint.name}</strong><small>${selected ? 'ĐANG SƠN' : owned ? 'ĐÃ CÓ' : `${format(paint.price)} XU`}</small></button>`;
    }).join('');
    for (const [kind, list, grid] of [['rims', rims, 'rimGrid'], ['decal', decals, 'decalGrid']]) {
      $(grid).innerHTML = list.map(item => {
        const selected = save.styles[v.id][kind] === item.id, owned = save.ownedStyles[v.id].includes(`${kind}:${item.id}`);
        return `<button class="style-option${selected ? ' selected' : ''}" data-style="${kind}" data-item="${item.id}" ${selected ? 'disabled' : ''}><strong>${item.name}</strong><small>${selected ? 'ĐANG LẮP' : owned ? 'ĐỔI MIỄN PHÍ' : `${format(item.price)} XU`}</small></button>`;
      }).join('');
    }
    renderPager('vehicles', vehicles.length); renderPager('characters', characters.length); renderPager('upgrades', upgrades.length); renderPager('parts', slot.items.length);
    renderPartFilters(); renderPreview(); setTab(tab);
  }
  $('garageModal').addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    if (button.dataset.garageTab) { setTab(button.dataset.garageTab); onSound?.(); return; }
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
    } else if (button.dataset.character) {
      selectCharacter(button.dataset.character);
    } else if (button.dataset.upgrade) {
      const up = upgrades.find(u => u.id === button.dataset.upgrade), level = save.upgrades[save.vehicle][up.id];
      if (level < 8) spend(upgradePrice(up, level), () => { save.upgrades[save.vehicle][up.id]++; }, `${up.name} lên cấp ${level + 1}. Áp dụng từ chuyến đi tiếp theo.`);
    } else if (button.dataset.part) {
      const slot = partSlots.find(s => s.id === button.dataset.slot), item = slot.items.find(i => i.id === button.dataset.part);
      const key = partKey(slot.id, item.id), owned = save.ownedParts[save.vehicle].includes(key);
      spend(owned ? 0 : item.price, () => {
        if (!owned) save.ownedParts[save.vehicle].push(key);
        save.parts[save.vehicle][slot.id] = item.id;
      }, `Đã lắp ${item.name}. Phụ tùng đã mua có thể đổi lại miễn phí trên xe này.`);
    } else if (button.dataset.style) {
      const kind = button.dataset.style, list = { paint: paints, rims, decal: decals }[kind];
      const item = list.find(i => i.id === button.dataset.item), key = `${kind}:${item.id}`, owned = save.ownedStyles[save.vehicle].includes(key);
      spend(owned ? 0 : item.price, () => {
        if (!owned) save.ownedStyles[save.vehicle].push(key);
        save.styles[save.vehicle][kind] = kind === 'paint' ? item.color : item.id;
      }, `Đã chọn ${item.name}. Bản phối mới sẽ xuất hiện trên đường đua.`);
    }
  });
  return { render, setTab, getTab: () => tab, selectVehicle, selectCharacter };
}
