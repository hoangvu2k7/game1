import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicles, characters, companions, upgrades, MAX_UPGRADE_LEVEL, partSlots, partKey, paints, rims, decals, normalizeSave } from '../catalog.js';
import { availableTickets, enterEvent, TICKET_LIMIT } from '../events.js';
import { giftGroups, giftItems, giftResources, normalizeCode, validRewards, prepareGift, MAX_REWARDS, describeReward } from '../gifts.js';

const code = 'HR-ABCD-EFGH-2345';
const now = new Date(2026, 11, 12, 12).getTime();
const reload = save => normalizeSave(JSON.parse(JSON.stringify(save)), now);

test('codes allow case, whitespace and dash differences but require a complete issued format', () => {
  for (const input of [code, '  hr-abcd-efgh-2345 ', 'hr abcd efgh 2345', 'hrabcdefgh2345']) assert.equal(normalizeCode(input), code);
  for (const input of [null, 42, {}, [], ' ', 'HR-ABCD-EFGH-234', 'HR-ABCI-EFGH-2345', 'HR-ABCD-EFGH-01O5', code + '!']) assert.equal(normalizeCode(input), '');
});

test('all purchasable inventory can be represented together, retained and used after a reload', () => {
  const rewards = giftResources.map(r => ({ kind: r.kind, amount: r.max }));
  for (const group of giftGroups) {
    for (const target of group.perCar ? vehicles : [null]) {
      for (const item of giftItems(group, target?.id)) {
        rewards.push({ kind: group.kind, id: item.id, ...(target && { vehicle: target.id }),
          ...(group.kind === 'upgrade' && { level: MAX_UPGRADE_LEVEL }) });
      }
    }
  }
  assert.equal(rewards.length, MAX_REWARDS);
  assert.ok(validRewards(rewards));
  assert.ok(rewards.every(r => !describeReward(r).includes('undefined')));
  const original = normalizeSave({ coins: 5000, events: { paint: 90, gems: 56 } }, now);
  const { next, owned } = prepareGift(original, code, rewards, now);
  assert.deepEqual(owned, []);
  const loaded = reload(next);
  assert.deepEqual(loaded.redeemedCodes, [code]);
  assert.equal(loaded.coins, 5000 + 99_999_999);
  assert.equal(loaded.events.gems, 56 + 9_999_999);
  assert.equal(loaded.events.paint, 90 + 9_999_999);
  assert.equal(loaded.events.winter.score, 9_999_999);
  assert.equal(availableTickets(loaded.events), TICKET_LIMIT + 9999);
  assert.deepEqual(loaded.unlocked, vehicles.map(v => v.id));
  assert.deepEqual(loaded.unlockedCharacters, characters.map(c => c.id));
  assert.deepEqual(loaded.unlockedCompanions, companions.map(c => c.id));
  for (const { id } of vehicles) {
    for (const slot of partSlots) for (const item of slot.items) assert.ok(loaded.ownedParts[id].includes(partKey(slot.id, item.id)));
    for (const [kind, items] of [['paint', paints], ['rims', rims], ['decal', decals]]) {
      for (const item of items) assert.ok(loaded.ownedStyles[id].includes(partKey(kind, item.id)));
    }
    for (const u of upgrades) assert.equal(loaded.upgrades[id][u.id], MAX_UPGRADE_LEVEL);
  }
  for (const key of ['vehicle', 'character', 'companion', 'parts', 'styles', 'bests', 'map']) assert.deepEqual(loaded[key], original[key]);
  assert.deepEqual(original.unlocked, ['jeep']);
  assert.equal(original.coins, 5000);
  assert.throws(() => prepareGift(loaded, code, rewards, now), /đã nhận/);
});

test('existing equipment and higher upgrades remain intact, even for a different gift code', () => {
  const first = [{ kind: 'vehicle', id: 'buggy' }, { kind: 'part', id: 'boost:nitro', vehicle: 'buggy' },
    { kind: 'upgrade', id: 'engine', level: 7, vehicle: 'buggy' }];
  const { next } = prepareGift(normalizeSave(null, now), code, first, now);
  const lower = [{ ...first[0] }, { ...first[1] }, { ...first[2], level: 2 }];
  const result = prepareGift(next, 'HR-ABCD-EFGH-2346', [...lower, { kind: 'coins', amount: 123 }], now);
  assert.deepEqual(result.owned, lower);
  assert.equal(result.next.coins, 1123);
  assert.equal(result.next.upgrades.buggy.engine, 7);
  assert.equal(result.next.upgrades.jeep.engine, 0);
  assert.deepEqual(result.next.unlocked, ['jeep', 'buggy']);
  assert.deepEqual(result.next.ownedParts, next.ownedParts);
  assert.equal(result.next.redeemedCodes.length, 2);
});

test('invalid item, target vehicle, level, duplicate or amount invalidates the entire package', () => {
  const start = normalizeSave({}, now), copy = structuredClone(start);
  const coin = { kind: 'coins', amount: 1 };
  for (const invalid of [null, [], { kind: 'coins', amount: 0 }, { kind: 'gems', amount: -1 }, { kind: 'paint', amount: '5' },
    { kind: 'gems', amount: 1.25 }, { kind: 'tickets', amount: 10000 }, { kind: 'score', amount: Infinity },
    { kind: 'unknown' }, { kind: 'part', id: 'boost:nitro' }, { kind: 'color', id: 'red', vehicle: 'missing' },
    { kind: 'rims', id: 'sport', vehicle: 'sto' }, { kind: 'upgrade', id: 'engine', vehicle: 'jeep', level: 9 },
    { kind: 'part', id: 'engine:nitro', vehicle: 'buggy' }, { kind: 'character', id: 'racer', vehicle: 'buggy' },
    { kind: 'vehicle', id: 'buggy', amount: 1 }, { kind: 'coins', amount: 5 }]) {
    assert.equal(validRewards([coin, invalid]), false);
    assert.throws(() => prepareGift(start, code, [coin, invalid], now));
  }
  assert.deepEqual(start, copy);
});

test('gift tickets survive a full meter and are spent after free tickets, with seasonal score kept separate', () => {
  const { next } = prepareGift(normalizeSave({}, now), code, [{ kind: 'tickets', amount: 2 }, { kind: 'score', amount: 100 }], now);
  assert.equal(availableTickets(next.events), TICKET_LIMIT + 2);
  for (let i = 0; i < TICKET_LIMIT; i++) assert.ok(enterEvent(next, 'gifts', now));
  const loaded = reload(next);
  assert.equal(loaded.events.winter.tickets, 0);
  assert.equal(loaded.events.bonusTickets, 2);
  assert.ok(enterEvent(loaded, 'gifts', now));
  assert.equal(availableTickets(loaded.events), 1);
  const newSeason = normalizeSave(loaded, new Date(2027, 0, 15).getTime());
  assert.equal(newSeason.events.bonusTickets, 1);
  assert.equal(newSeason.events.winter.score, 0);
  assert.ok(enterEvent(loaded, 'gifts', now));
  assert.equal(enterEvent(loaded, 'gifts', now), null);
});
