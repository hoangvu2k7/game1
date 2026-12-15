import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSave, vehicles } from '../catalog.js';
import { createShop, vehiclePrice } from '../shop.js';

// The carousel uses the same checkout as the garage with the modal closed.
function checkout(t, save) {
  const modal = { addEventListener() {}, classList: { contains: key => key === 'hidden' } };
  globalThis.document = { getElementById: id => id === 'garageModal' ? modal : null };
  t.after(() => { delete globalThis.document; });
  const notices = [];
  const { selectVehicle } = createShop(save, { onNotice: message => notices.push(message) });
  return { selectVehicle, notices };
}

test('Formula Rossa requires both balances and never spends a partial payment', t => {
  const car = vehicles.find(item => item.id === 'scuderia');
  assert.deepEqual([car.price, car.gemPrice], [10_000_000, 20_000]);
  assert.equal(vehiclePrice(car).replace(/<[^>]*>/g, ''), '10.000.000 xu + 20.000 ngọc');
  const save = normalizeSave({ coins: 0 });
  const { selectVehicle, notices } = checkout(t, save);
  for (const [coins, gems, shortage] of [[0, 0, '10.000.000 xu vàng và 20.000 ngọc'],
    [9_999_999, 20_000, '1 xu vàng'], [10_000_000, 19_999, '1 ngọc']]) {
    save.coins = coins;
    save.events.gems = gems;
    const before = structuredClone(save);
    assert.equal(selectVehicle('scuderia'), false);
    assert.deepEqual(save, before);
    assert.equal(notices.at(-1), 'Cần thêm ' + shortage + '.');
  }
  save.events.gems++;
  assert.ok(selectVehicle('scuderia'));
  assert.deepEqual([save.coins, save.events.gems], [0, 0]);
  assert.ok(selectVehicle('jeep'));
  assert.ok(selectVehicle('scuderia'));
  const loaded = normalizeSave(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(loaded.unlocked, ['jeep', 'scuderia']);
  assert.equal(loaded.vehicle, 'scuderia');
});

test('standard cars still cost coins only', t => {
  const save = normalizeSave({ coins: 3000, events: { gems: 14 } });
  const { selectVehicle } = checkout(t, save);
  assert.ok(selectVehicle('buggy'));
  assert.deepEqual([save.coins, save.events.gems], [500, 14]);
});
