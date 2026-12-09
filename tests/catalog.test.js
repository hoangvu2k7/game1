import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSave, defaultUpgrades, defaultParts, defaultStyle,
  vehicles, maps, upgrades, partSlots, paints, rims, decals, bestKey, partKey, upgradePrice,
} from '../catalog.js';

test('a new save has independent defaults for every vehicle and repeated load', () => {
  const first = normalizeSave(), second = normalizeSave();
  assert.equal(first.version, 2);
  assert.equal(first.coins, 1000);
  assert.deepEqual(first.unlocked, ['jeep']);
  assert.equal(first.vehicle, 'jeep');
  assert.equal(first.map, 'meadow');
  assert.equal(first.difficulty, 'hard');
  assert.equal(vehicles.length, 8);
  for (const v of vehicles) {
    assert.deepEqual(first.upgrades[v.id], defaultUpgrades());
    assert.deepEqual(first.parts[v.id], defaultParts());
    assert.deepEqual(first.styles[v.id], defaultStyle(v.id));
    assert.ok(partSlots.every(slot => first.ownedParts[v.id].includes(partKey(slot.id, slot.items[0].id))));
  }
  first.upgrades.jeep.engine = 8;
  first.parts.jeep.tires = 'mud';
  first.styles.jeep.paint = '#000000';
  first.ownedParts.jeep.push('engine:torque');
  first.ownedStyles.jeep.push('paint:red');
  assert.equal(first.upgrades.buggy.engine, 0);
  assert.equal(second.upgrades.jeep.engine, 0);
  assert.equal(second.parts.jeep.tires, 'allterrain');
  assert.equal(second.styles.jeep.paint, defaultStyle('jeep').paint);
  assert.ok(!first.ownedParts.buggy.includes('engine:torque'));
  assert.ok(!second.ownedParts.jeep.includes('engine:torque'));
  assert.ok(!first.ownedStyles.buggy.includes('paint:red'));
});

test('version-one save migration preserves money, owned cars and individual upgrades', () => {
  const migrated = normalizeSave({
    coins: 7245, vehicle: 'truck', map: 'desert', unlocked: ['jeep', 'buggy', 'truck'],
    upgrades: { jeep: { engine: 3, suspension: 2, tires: 1, fuel: 5 }, truck: { engine: 4 } },
    bests: { meadow: 844, desert: 1280, moon: 77 }, sound: true, runs: 25,
  });
  assert.equal(migrated.coins, 7245);
  assert.equal(migrated.vehicle, 'truck');
  assert.equal(migrated.map, 'desert');
  assert.deepEqual(migrated.unlocked, ['jeep', 'buggy', 'truck']);
  assert.equal(migrated.upgrades.jeep.engine, 3);
  assert.equal(migrated.upgrades.jeep.fuel, 5);
  assert.equal(migrated.upgrades.truck.engine, 4);
  assert.equal(migrated.upgrades.buggy.engine, 0);
  assert.equal(migrated.upgrades.truck.turbo, 0);
  assert.equal(migrated.sound, true);
  assert.equal(migrated.runs, 25);
  assert.equal(migrated.legacyBests.meadow, 844);
  assert.equal(migrated.legacyBests.desert, 1280);
  assert.equal(migrated.bests[bestKey('meadow', 'hard')], 0, 'new harder courses must not inherit old route records');
});

test('parts can be equipped only when owned on that particular car', () => {
  const save = normalizeSave({
    unlocked: ['jeep', 'buggy'], vehicle: 'buggy',
    parts: { jeep: { tires: 'mud', engine: 'racing', gearbox: 'short' }, buggy: { tires: 'mud', engine: 'torque', boost: 'nitro' } },
    ownedParts: { jeep: ['tires:mud', 'engine:racing', 'gearbox:short', 'tires:mud', 'fake:part'], buggy: ['engine:torque'] },
  });
  assert.equal(save.parts.jeep.tires, 'mud');
  assert.equal(save.parts.jeep.engine, 'racing');
  assert.equal(save.parts.jeep.gearbox, 'short');
  assert.equal(save.parts.buggy.engine, 'torque');
  assert.equal(save.parts.buggy.tires, 'allterrain', 'owning a tyre on Jeep must not give it to Buggy');
  assert.equal(save.parts.buggy.boost, 'none', 'unowned nitro cannot be equipped');
  assert.equal(save.ownedParts.jeep.filter(key => key === 'tires:mud').length, 1);
  assert.ok(!save.ownedParts.jeep.includes('fake:part'));
  for (const v of vehicles) for (const slot of partSlots) {
    assert.ok(save.ownedParts[v.id].includes(partKey(slot.id, save.parts[v.id][slot.id])), 'all fitted parts must be owned');
  }
});

test('paint, rims and decals require valid ownership and retain original vehicle paint', () => {
  const save = normalizeSave({
    styles: {
      jeep: { paint: '#cb4d42', rims: 'beadlock', decal: 'flames' },
      buggy: { paint: '#cb4d42', rims: 'sport', decal: 'stripes' },
      truck: { paint: '#deadbeef', rims: 'not-a-rim', decal: 'invalid' },
    },
    ownedStyles: { jeep: ['paint:red', 'rims:beadlock', 'decal:flames', 'paint:malicious'], buggy: ['rims:sport'] },
  });
  assert.deepEqual(save.styles.jeep, { paint: '#cb4d42', rims: 'beadlock', decal: 'flames' });
  assert.equal(save.styles.buggy.rims, 'sport');
  assert.equal(save.styles.buggy.paint, defaultStyle('buggy').paint, 'paint ownership must not carry across vehicles');
  assert.equal(save.styles.buggy.decal, 'none');
  assert.deepEqual(save.styles.truck, defaultStyle('truck'));
  assert.ok(save.ownedStyles.buggy.includes('paint:yellow'), 'a car’s original paint remains free');
  assert.ok(!save.ownedStyles.jeep.includes('paint:malicious'));
});

test('invalid or corrupted save data is recovered into finite, usable progress', () => {
  for (const raw of [undefined, null, false, 5, 'broken', [], { coins: 'not a number', runs: -30 }]) {
    const save = normalizeSave(raw);
    assert.equal(save.vehicle, 'jeep');
    assert.equal(save.map, 'meadow');
    assert.ok(Number.isFinite(save.coins) && save.coins >= 0);
    assert.ok(Number.isFinite(save.runs) && save.runs >= 0);
    assert.equal(save.unlocked[0], 'jeep');
  }
  const save = normalizeSave({
    coins: -100, runs: 3.9, unlocked: ['hotrod', 'hotrod', 'missing'], vehicle: 'rally', map: 'missing', difficulty: 'easy',
    upgrades: { jeep: { engine: 999, tires: -3, fuel: '4.9', turbo: 'broken' } },
    ownedParts: { jeep: 'engine:racing' }, ownedStyles: { jeep: 'paint:red' }, sound: 'true',
  });
  assert.equal(save.coins, 0);
  assert.equal(save.runs, 3);
  assert.deepEqual(save.unlocked, ['jeep', 'hotrod']);
  assert.equal(save.vehicle, 'jeep', 'a locked vehicle cannot become selected');
  assert.equal(save.difficulty, 'hard');
  assert.equal(save.upgrades.jeep.engine, 8);
  assert.equal(save.upgrades.jeep.tires, 0);
  assert.equal(save.upgrades.jeep.fuel, 4);
  assert.equal(save.upgrades.jeep.turbo, 0);
  assert.equal(save.sound, false);
});

test('records stay separate for each course and difficulty across repeated migrations', () => {
  const raw = {
    version: 2, difficulty: 'extreme', map: 'volcano',
    bests: { 'meadow:hard': 185.9, 'meadow:extreme': 77, 'volcano:hard': 201, 'volcano:extreme': 43, meadow: 844, 'unknown:hard': 999 },
    legacyBests: { meadow: 900 },
  };
  const save = normalizeSave(raw), reloaded = normalizeSave(JSON.parse(JSON.stringify(save)));
  assert.equal(save.bests[bestKey('meadow', 'hard')], 185);
  assert.equal(save.bests[bestKey('meadow', 'extreme')], 77);
  assert.equal(save.bests[bestKey('volcano', 'hard')], 201);
  assert.equal(save.bests[bestKey('volcano', 'extreme')], 43);
  assert.equal(save.legacyBests.meadow, 900, 'existing migration history should take priority');
  assert.equal(Object.keys(save.bests).length, maps.length * 2);
  assert.ok(!('unknown:hard' in save.bests));
  assert.deepEqual(reloaded, save, 'normalization should be safe on every reload');
});

test('catalog identifiers and prices are valid for all shop transaction paths', () => {
  for (const list of [vehicles, maps, upgrades, paints, rims, decals, ...partSlots.map(slot => slot.items)]) {
    assert.equal(new Set(list.map(item => item.id)).size, list.length, 'IDs within a shop category must be unique');
    for (const item of list) if ('price' in item) assert.ok(Number.isFinite(item.price) && item.price >= 0, 'prices must not credit the wallet');
  }
  for (const up of upgrades) {
    let previous = 0;
    for (let level = 0; level < 8; level++) {
      const price = upgradePrice(up, level);
      assert.ok(Number.isInteger(price) && price > previous, 'each upgrade level should have a greater positive price');
      previous = price;
    }
  }
});
