import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSave, defaultUpgrades, defaultParts, defaultStyle,
  vehicles, maps, characters, gameModes, upgrades, partSlots, paints, rims, decals, bestKey, partKey, upgradePrice,
  arenaVehicles, arenaLoadout, garageLoadout, garageAppearance, validateGarageLoadout, MAX_UPGRADE_LEVEL,
} from '../catalog.js';
import { stockPerformance } from '../track-cars.js';

test('Expedition keeps its off-road factory build and standing sprint after purchase and reload', () => {
  const car = vehicles.find(item => item.id === 'expedition');
  const mostExpensive = vehicles.find(item => item.id === 'scuderia');
  assert.deepEqual([car.price, car.gemPrice], [mostExpensive.price, mostExpensive.gemPrice]);
  assert.ok(vehicles.every(item => item.price <= car.price && (item.gemPrice || 0) <= car.gemPrice));
  assert.equal(car.name, 'Expedition 1000');
  assert.deepEqual([car.performance.standing500m, car.performance.topKmh, car.performance.nitroTopKmh], [3, 1000, 1200]);
  assert.equal(stockPerformance(car.performance), '0–500 m · 3,0 s  /  1000 km/h');
  const save = normalizeSave({ vehicle: car.id, unlocked: ['jeep', car.id] });
  const reloaded = normalizeSave(JSON.parse(JSON.stringify(save)));
  assert.equal(reloaded.vehicle, car.id);
  assert.deepEqual(reloaded.styles[car.id], { paint: '#69705a', rims: 'beadlock', decal: 'none' });
  assert.ok(reloaded.ownedStyles[car.id].includes('paint:olive'));
  assert.ok(reloaded.ownedStyles[car.id].includes('rims:beadlock'));
  assert.ok(!reloaded.ownedStyles.jeep.includes('paint:olive'));
  assert.deepEqual(validateGarageLoadout(garageLoadout(reloaded)), garageLoadout(reloaded));
  assert.ok(!arenaVehicles.some(item => item.id === car.id));
});

test('a new save has independent defaults for every vehicle and repeated load', () => {
  const first = normalizeSave(), second = normalizeSave();
  assert.equal(first.version, 3);
  assert.equal(first.coins, 1000);
  assert.deepEqual(first.unlocked, ['jeep']);
  assert.equal(first.vehicle, 'jeep');
  assert.equal(first.map, 'meadow');
  assert.equal(first.difficulty, 'hard');
  assert.ok(vehicles.length >= 12);
  assert.equal(first.character, 'rookie');
  assert.deepEqual(first.unlockedCharacters, ['rookie']);
  assert.equal(first.gameMode, 'endless');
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

test('every arena model has all twelve upgrades at maximum and independent free equipment', () => {
  const save = normalizeSave({ coins: 2345, upgrades: { jeep: { engine: 2 } } });
  const before = structuredClone(save);
  assert.deepEqual(arenaVehicles.map(vehicle => vehicle.id), ['jeep', 'buggy', 'rally', 'hotrod']);
  assert.equal(MAX_UPGRADE_LEVEL, 8);
  const loadouts = arenaVehicles.map(vehicle => arenaLoadout(vehicle.id));
  for (const [index, loadout] of loadouts.entries()) {
    assert.equal(loadout.vehicle, arenaVehicles[index].id);
    assert.equal(Object.keys(loadout.upgrades).length, upgrades.length);
    assert.deepEqual(Object.keys(loadout.upgrades).sort(), upgrades.map(upgrade => upgrade.id).sort());
    assert.ok(Object.values(loadout.upgrades).every(level => level === MAX_UPGRADE_LEVEL));
    assert.deepEqual(loadout.parts, { ...defaultParts(), boost: 'nitro' });
  }
  loadouts[0].upgrades.engine = 0;
  loadouts[0].parts.boost = 'none';
  for (const loadout of loadouts.slice(1)) {
    assert.equal(loadout.upgrades.engine, MAX_UPGRADE_LEVEL);
    assert.equal(loadout.parts.boost, 'nitro');
  }
  assert.equal(arenaLoadout('jeep').upgrades.engine, MAX_UPGRADE_LEVEL, 'one race cannot weaken the next race');
  assert.equal(arenaLoadout('jeep').parts.boost, 'nitro');
  assert.equal(arenaLoadout('unknown').vehicle, 'jeep');
  assert.equal(arenaLoadout().vehicle, 'jeep');
  assert.deepEqual(save, before, 'free arena cars must not unlock cars, charge coins or alter solo tuning');
});

test('the straight circuit keeps its own records independently of street', () => {
  const save = normalizeSave({ map: 'straight', bests: {
    'street:hard': 500, 'straight:hard': 10000, 'straight:extreme:sprint': 498,
  } });
  assert.equal(save.map, 'straight');
  assert.equal(save.bests['straight:hard'], 10000);
  assert.equal(save.bests['straight:extreme:sprint'], 498);
  assert.equal(save.bests['street:hard'], 500);
});

test('garage mode exports only the chosen owned car and keeps solo progress isolated', () => {
  const save = normalizeSave({ vehicle: 'truck', unlocked: ['truck', 'formula'], coins: 6723,
    map: 'street', bests: { 'street:hard': 825, 'street:extreme:sprint': 500 },
    upgrades: { formula: { engine: 3, turbo: 2, cooling: 4 } },
    ownedParts: { formula: ['tires:road', 'boost:pulse'] }, parts: { formula: { tires: 'road', boost: 'pulse', engine: 'racing' } },
    ownedStyles: { formula: ['decal:stripes', 'rims:sport', 'paint:yellow'] },
    styles: { formula: { decal: 'stripes', rims: 'sport', paint: '#e4b33b' } },
    unlockedCharacters: ['dj'], character: 'dj', unlockedCompanions: ['fox'], companion: 'fox' });
  const before = structuredClone(save);
  assert.equal(save.map, 'street');
  assert.equal(save.bests['street:hard'], 825);
  assert.equal(save.bests['street:extreme:sprint'], 500);
  assert.equal(save.bests['street:hard:sprint'], 0);
  assert.equal(garageLoadout(save).vehicle, 'truck');
  assert.equal(garageLoadout(save, 'rally'), null, 'even a free MAX car must be unlocked for garage mode');
  const build = garageLoadout(save, 'formula');
  assert.deepEqual(build, { vehicle: 'formula', upgrades: { ...defaultUpgrades(), engine: 3, turbo: 2, cooling: 4 },
    parts: { ...defaultParts(), tires: 'road', boost: 'pulse' },
    style: { decal: 'stripes', rims: 'sport', paint: '#e4b33b', driver: 'dj', companion: 'fox' } });
  assert.deepEqual(validateGarageLoadout({ ...build, coins: 1200, velocity: 50 }), build);
  assert.equal(garageAppearance(build).driver.id, 'dj');
  build.style.paint = '#ffffff'; build.parts.tires = 'mud'; build.upgrades.engine = 8;
  assert.deepEqual(save, before);
});

test('track cars unlock in the garage only and keep their factory styles on reload', () => {
  const ids = ['tecnica', 'sto', 'revuelto', 'urus', 'aventador', 'countach', 'scuderia'];
  const old = normalizeSave({ coins: 8440, vehicle: 'formula', unlocked: ['formula'] });
  const cars = vehicles.filter(car => car.stock);
  assert.deepEqual(cars.map(car => car.id), ids);
  assert.deepEqual(cars.map(car => car.name), ['Huracán Tecnica', 'Huracán STO', 'Revuelto', 'Urus SE', 'Aventador Ultimae', 'Countach LPI 800-4', 'Formula Rossa']);
  assert.deepEqual(cars.map(car => car.number), ['23', '24', '25', '26', '27', '28', '29']);
  assert.equal(new Set(cars.map(({id}) => defaultStyle(id).paint)).size, ids.length);
  for (const {id, price, stock} of cars) {
    assert.ok(price > 0);
    assert.equal(garageLoadout(old, id), null);
    assert.equal(arenaVehicles.some(car => car.id === id), false);
    assert.equal(arenaLoadout(id).vehicle, 'jeep');
    const saved = normalizeSave({ ...old, vehicle: id, unlocked: [...old.unlocked, id] });
    assert.deepEqual(saved.styles[id], { paint: stock.paint, rims: 'sport', decal: 'none' });
    assert.ok(saved.ownedStyles[id].includes('paint:' + id));
    assert.ok(saved.ownedStyles[id].includes('rims:sport'));
    assert.ok(!saved.ownedStyles.jeep.includes('paint:' + id));
    const reloaded = normalizeSave(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(reloaded, saved);
    assert.deepEqual(validateGarageLoadout(garageLoadout(reloaded)), garageLoadout(saved));
  }
});

test('garage loadout validation accepts every factory model and rejects invalid equipment', () => {
  const save = normalizeSave({ unlocked: vehicles.map(v => v.id) });
  for (const vehicle of save.unlocked) {
    const build = garageLoadout(save, vehicle);
    assert.deepEqual(validateGarageLoadout(JSON.parse(JSON.stringify(build))), build, vehicle);
  }
  const base = garageLoadout(save);
  for (const invalid of [null, {}, [], { ...base, vehicle: 'unknown' }, { ...base, parts: null },
    ...[9, -1, 2.25, '8', false, undefined].map(engine => ({ ...base, upgrades: { ...base.upgrades, engine } })),
    { ...base, parts: { ...base.parts, tires: 'racing' } }, { ...base, parts: { ...base.parts, boost: 'fake' } },
    { ...base, style: { ...base.style, paint: '#nope' } }, { ...base, style: { ...base.style, driver: 'unknown' } }]) {
    assert.equal(validateGarageLoadout(invalid), null);
  }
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

test('a malformed counter does not discard the selected car, map or valid progress', () => {
  const invalid = { toString: null };
  const save = normalizeSave({
    map: 'coast', vehicle: 'buggy', unlocked: ['buggy'], coins: invalid, runs: 12,
    upgrades: { buggy: { engine: 3, suspension: invalid } }, bests: { 'coast:hard': 137 },
  });
  assert.equal(save.map, 'coast');
  assert.equal(save.vehicle, 'buggy');
  assert.equal(save.coins, 0);
  assert.equal(save.runs, 12);
  assert.equal(save.upgrades.buggy.suspension, 0);
  assert.equal(save.upgrades.buggy.engine, 3);
  assert.equal(save.bests['coast:hard'], 137);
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
  assert.equal(Object.keys(save.bests).length, maps.length * 2 * gameModes.length);
  assert.ok(!('unknown:hard' in save.bests));
  assert.deepEqual(reloaded, save, 'normalization should be safe on every reload');
});

test('catalog identifiers and prices are valid for all shop transaction paths', () => {
  for (const list of [vehicles, maps, characters, gameModes, upgrades, paints, rims, decals, ...partSlots.map(slot => slot.items)]) {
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

test('version-two progress survives the content update with new defaults', () => {
  const raw = { version: 2, coins: 4200, vehicle: 'rally', map: 'alpine', unlocked: ['jeep', 'rally'],
    parts: { rally: { tires: 'studded' } }, ownedParts: { rally: ['tires:studded'] },
    upgrades: { rally: { engine: 4, turbo: 2 } }, bests: { 'alpine:hard': 398 } };
  const save = normalizeSave(raw);
  assert.equal(save.coins, 4200);
  assert.equal(save.vehicle, 'rally');
  assert.equal(save.upgrades.rally.engine, 4);
  assert.equal(save.parts.rally.tires, 'studded');
  assert.equal(save.bests[bestKey('alpine')], 398);
  assert.equal(save.upgrades.rally.handling, 0);
  assert.equal(save.upgrades.rally.cooling, 0);
  assert.equal(save.parts.rally.tank, 'stock');
  assert.equal(save.parts.rally.utility, 'none');
  assert.equal(save.parts.rally.protection, 'none');
  assert.deepEqual(save.parts.atv, defaultParts());
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(save))), save);
});

test('characters require ownership, reject unknown IDs and remain cosmetic', () => {
  const save = normalizeSave({ character: 'astronaut', unlockedCharacters: ['astronaut', 'astronaut', 'invented'],
    gameMode: 'stunt', map: 'canyon' });
  assert.equal(save.character, 'astronaut');
  assert.deepEqual(save.unlockedCharacters, ['rookie', 'astronaut']);
  assert.equal(save.gameMode, 'stunt');
  assert.equal(save.map, 'canyon');
  assert.equal(normalizeSave({ character: 'racer' }).character, 'rookie');
  assert.equal(normalizeSave({ character: 'missing', unlockedCharacters: 'racer', gameMode: 'missing' }).gameMode, 'endless');
  for (const character of characters) {
    for (const key of ['color', 'helmet', 'skin', 'accent']) assert.match(character[key], /^#[a-f\d]{6}$/i);
    assert.ok(!Object.keys(character).some(key => ['speed', 'grip', 'air'].includes(key)), 'characters must not change racing performance');
  }
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(save))), save);
});

test('challenge records stay separate from endless records and preserve all modes', () => {
  assert.equal(bestKey('meadow', 'hard', 'endless'), 'meadow:hard');
  const save = normalizeSave({ gameMode: 'sprint', bests: { 'meadow:hard': 800, 'meadow:hard:sprint': 500, 'meadow:hard:stunt': 615, 'coast:extreme:sprint': 300 } });
  assert.equal(save.bests[bestKey('meadow')], 800);
  assert.equal(save.bests[bestKey('meadow', 'hard', 'sprint')], 500);
  assert.equal(save.bests[bestKey('meadow', 'hard', 'stunt')], 615);
  assert.equal(save.bests[bestKey('coast', 'extreme', 'sprint')], 300);
  for (const mode of gameModes.filter(mode => mode.id !== 'endless')) {
    assert.ok(mode.target > 0 && mode.timeLimit > 0 && mode.reward > 0);
  }
});

test('new equipment retains independent ownership for every vehicle', () => {
  const save = normalizeSave({ parts: { jeep: { tank: 'endurance', utility: 'collector', protection: 'rollcage' }, pickup: { utility: 'collector' } },
    ownedParts: { jeep: ['tank:endurance', 'utility:collector', 'protection:rollcage'] } });
  assert.equal(save.parts.jeep.tank, 'endurance');
  assert.equal(save.parts.jeep.utility, 'collector');
  assert.equal(save.parts.jeep.protection, 'rollcage');
  assert.equal(save.parts.pickup.utility, 'none');
  assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(save))), save);
});

test('the content update adds ten vehicles, five drivers and their factory defaults', () => {
  const newVehicleIds = ['rallyvan', 'snowcat', 'tractor', 'deserttruck', 'speedster', 'formula', 'dirtbike', 'ev', 'amphibian', 'firetruck'];
  const newCharacterIds = ['aviator', 'snowboarder', 'miner', 'dj', 'phantom'];
  assert.deepEqual(newVehicleIds.map(id => vehicles.some(vehicle => vehicle.id === id)), newVehicleIds.map(() => true));
  assert.deepEqual(newCharacterIds.map(id => characters.some(character => character.id === id)), newCharacterIds.map(() => true));
  assert.equal(newVehicleIds.length, 10);
  assert.equal(newCharacterIds.length, 5);
  for (const id of [...newVehicleIds, 'jeep']) {
    assert.deepEqual(defaultStyle(id), { paint: defaultStyle(id).paint, rims: 'classic', decal: 'none' });
  }
  for (const id of newCharacterIds) {
    const character = characters.find(item => item.id === id);
    assert.ok(character.price > 0);
    assert.match(character.color, /^#[a-f\d]{6}$/i);
  }
});
