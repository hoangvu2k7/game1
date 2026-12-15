import {
  vehicles, characters, companions, partSlots, partKey, upgrades, MAX_UPGRADE_LEVEL,
  paints, rims, decals, defaultStyle, normalizeSave,
} from './catalog.js';

// The server and both screens use the garage catalogue and the same item keys.
export const giftResources = [
  { kind: 'coins', label: 'Xu vàng', icon: 'coin', max: 99_999_999 },
  { kind: 'gems', label: 'Ngọc', icon: 'gem', max: 9_999_999 },
  { kind: 'paint', label: 'Sơn', icon: 'paint', max: 9_999_999 },
  { kind: 'tickets', label: 'Vé sự kiện', icon: 'ticket', max: 9_999 },
  { kind: 'score', label: 'Điểm Giáng sinh', icon: 'token', max: 9_999_999 },
];
export const giftGroups = [
  { kind: 'vehicle', label: 'Xe', items: vehicles.filter(v => v.price) },
  { kind: 'character', label: 'Nhân vật', items: characters.filter(c => c.price) },
  { kind: 'companion', label: 'Thú cưng', items: companions.filter(c => c.price) },
  { kind: 'part', label: 'Phụ tùng', perCar: true, items: partSlots.flatMap(slot =>
    slot.items.filter(item => item.price).map(item => ({ id: partKey(slot.id, item.id), name: item.name, slot: slot.name }))) },
  { kind: 'upgrade', label: 'Nâng cấp', perCar: true, items: upgrades },
  { kind: 'color', label: 'Màu sơn', perCar: true, items: paints.filter(p => p.price || p.paintCost) },
  { kind: 'rims', label: 'Mâm xe', perCar: true, items: rims.filter(r => r.price) },
  { kind: 'decal', label: 'Tem xe', perCar: true, items: decals.filter(d => d.price) },
];
export const MAX_USES = 100_000;
// Allow the entire catalogue, including independent equipment for every car.
export const MAX_REWARDS = giftResources.length + giftGroups.reduce((total, group) => total + (group.perCar
  ? vehicles.reduce((count, v) => count + giftItems(group, v.id).length, 0) : group.items.length), 0);
export const rewardKey = r => [r.kind, r.vehicle, r.id].join('/');
export function giftItems(group, vehicle) {
  if (group.kind === 'color') return group.items.filter(p => p.color !== defaultStyle(vehicle).paint);
  if (group.kind === 'rims') return group.items.filter(r => r.id !== defaultStyle(vehicle).rims);
  return group.items;
}

export function normalizeCode(input) {
  if (typeof input !== 'string' || input.length > 64) return '';
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  if (!/^HR[A-HJ-NP-Z2-9]{12}$/.test(code)) return '';
  return `HR-${code.slice(2, 6)}-${code.slice(6, 10)}-${code.slice(10)}`;
}

export function validRewards(rewards) {
  if (!Array.isArray(rewards) || !rewards.length || rewards.length > MAX_REWARDS) return false;
  const seen = new Set();
  for (const r of rewards) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
    const resource = giftResources.find(entry => entry.kind === r.kind);
    const fields = ['kind'];
    if (resource) {
      if (!Number.isSafeInteger(r.amount) || r.amount < 1 || r.amount > resource.max) return false;
      fields.push('amount');
    } else {
      const group = giftGroups.find(entry => entry.kind === r.kind);
      if (!group) return false;
      if (group.perCar) {
        if (!vehicles.some(v => v.id === r.vehicle)) return false;
        fields.push('vehicle');
      }
      if (!giftItems(group, r.vehicle).some(item => item.id === r.id)) return false;
      fields.push('id');
      if (r.kind === 'upgrade') {
        if (!Number.isSafeInteger(r.level) || r.level < 1 || r.level > MAX_UPGRADE_LEVEL) return false;
        fields.push('level');
      }
    }
    if (Object.keys(r).some(key => !fields.includes(key)) || seen.has(rewardKey(r))) return false;
    seen.add(rewardKey(r));
  }
  return true;
}

export function describeReward(r) {
  const resource = giftResources.find(entry => entry.kind === r.kind);
  if (resource) return `${r.amount.toLocaleString('vi-VN')} ${resource.label.toLocaleLowerCase('vi-VN')}`;
  const group = giftGroups.find(entry => entry.kind === r.kind);
  const item = group?.items.find(entry => entry.id === r.id);
  const vehicle = vehicles.find(v => v.id === r.vehicle);
  const level = r.kind === 'upgrade' ? ` cấp ${r.level}` : '';
  return `${group?.label || ''} ${item?.name || r.id}${level}${vehicle ? ' · ' + vehicle.name : ''}`;
}

// Prepare a fresh save. The caller commits the receipt and inventory in one
// localStorage write before replacing live state. Never equip or downgrade gifts.
export function prepareGift(save, code, rewards, now = Date.now()) {
  if (!code || normalizeCode(code) !== code || !validRewards(rewards)) throw new Error('Gói quà không hợp lệ. Hãy tải lại game.');
  if (save.redeemedCodes.includes(code)) throw new Error('Bạn đã nhận quà từ mã này.');
  const next = normalizeSave(save, now);
  const owned = [];
  for (const r of rewards) {
    let list, key = r.id;
    switch (r.kind) {
      case 'coins': next.coins += r.amount; break;
      case 'gems': next.events.gems += r.amount; break;
      case 'paint': next.events.paint += r.amount; break;
      case 'tickets': next.events.bonusTickets += r.amount; break;
      case 'score': next.events.winter.score += r.amount; break;
      case 'vehicle': list = next.unlocked; break;
      case 'character': list = next.unlockedCharacters; break;
      case 'companion': list = next.unlockedCompanions; break;
      case 'part': list = next.ownedParts[r.vehicle]; break;
      case 'upgrade':
        if (next.upgrades[r.vehicle][key] >= r.level) owned.push(r);
        else next.upgrades[r.vehicle][key] = r.level;
        break;
      default:
        list = next.ownedStyles[r.vehicle];
        key = partKey(r.kind === 'color' ? 'paint' : r.kind, key);
    }
    if (list) {
      if (list.includes(key)) owned.push(r);
      else list.push(key);
    }
  }
  next.redeemedCodes.push(code);
  return { next, owned };
}
