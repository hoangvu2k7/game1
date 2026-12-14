import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSave, maps } from '../catalog.js';
import { bankProgress, calendar, chests, claimPrize, dailyRace, enterEvent, eventScore, exchangeGems, syncEvents, TICKET_LIMIT, winterStages } from '../events.js';
import { challengeProgress } from '../gameplay.js';
import { applyFitting, fitting, quote } from '../customize.js';

const date = (day, month = 12, year = 2026) => new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
const now = date(14);
const fourHours = 4 * 60 * 60 * 1000;
const reload = (save, when = now) => normalizeSave(JSON.parse(JSON.stringify(save)), when);

test('the winter calendar includes the final January day, then rolls the season and keeps permanent balances', () => {
  const save = normalizeSave({ coins: 805, events: { gems: 9, paint: 22 } }, now);
  assert.equal(calendar(date(8) - 1).active, false);
  assert.equal(calendar(date(8)).active, true);
  const end = date(14, 1, 2027);
  assert.equal(calendar(end - 1).active, true);
  assert.equal(calendar(end - 1).season, 2026);
  assert.equal(calendar(end).active, false);
  assert.equal(calendar(end).season, 2027);
  save.events.winter.score = 400;
  assert.equal(reload(save, end - 1).events.winter.score, 400);
  assert.equal(claimPrize(save, 'winter', 400, end), false);
  assert.equal(save.events.winter.score, 0);
  assert.equal(save.events.gems, 9);
  assert.equal(save.events.paint, 22);
  assert.equal(save.coins, 805);
  assert.equal(enterEvent(save, 'gifts', date(1,7,2027)), null);
});

test('new stages open at local midnight and locked, unknown and daily runs cost no ticket', () => {
  const save = normalizeSave(null, now);
  for (const stage of winterStages) {
    assert.equal(enterEvent(save, stage.id, date(stage.opens) - 1), null);
    const before = save.events.winter.tickets;
    assert.equal(enterEvent(save, 'daily', date(stage.opens)).id, 'daily');
    assert.equal(enterEvent(save, 'unknown', date(stage.opens)), null);
    assert.equal(save.events.winter.tickets, before);
    const event = enterEvent(save, stage.id, date(stage.opens));
    assert.equal(event.id, stage.id);
    assert.ok(maps.some(m => m.id === event.map));
    assert.equal(save.events.winter.tickets, before - 1);
  }
  assert.equal(save.map, 'meadow');
  assert.equal(save.gameMode, 'endless');
});

test('tickets replenish in batches, retain partial time on reload and stop at the cap', () => {
  const save = normalizeSave(null, now);
  for (let i = 0; i < TICKET_LIMIT; i++) assert.ok(enterEvent(save, 'gifts', now + i));
  assert.equal(save.events.winter.tickets, 0);
  assert.equal(enterEvent(save, 'gifts', now + 9000), null);
  const loaded = reload(save, now + fourHours - 1);
  assert.equal(loaded.events.winter.tickets, 0);
  syncEvents(loaded, now + fourHours);
  assert.equal(loaded.events.winter.tickets, 2);
  assert.equal(loaded.events.winter.refillAt, now + 2 * fourHours);
  syncEvents(loaded, now + 2 * fourHours);
  assert.equal(loaded.events.winter.tickets, 4);
  syncEvents(loaded, now + 3 * fourHours);
  assert.equal(loaded.events.winter.tickets, TICKET_LIMIT);
  assert.equal(loaded.events.winter.refillAt, 0);
  enterEvent(loaded, 'flight', date(16));
  assert.equal(loaded.events.winter.refillAt, date(16) + fourHours);
});

test('winter challenges use gifts, landed stunt points and delivery distance and respect the race clock', () => {
  for (const event of winterStages) {
    const run = { event, gameMode: 'event', gifts: 5, stuntScore: 84 };
    const state = { distance: 339, time: event.timeLimit };
    assert.equal(challengeProgress(run, state).expired, true);
    assert.equal(challengeProgress(run, state).complete, false);
    run.gifts = 6; run.stuntScore = 85; state.distance = 340;
    assert.equal(eventScore(run, state), event.target);
    assert.equal(challengeProgress(run, state).complete, true);
    assert.equal(challengeProgress(run, { ...state, crashed: true }).complete, false);
    assert.equal(challengeProgress(run, { ...state, time: event.timeLimit + 1 / 120 }).expired, true);
  }
});

test('autosave, result and exit credit a partial run once, best scores stay separate from cumulative points', () => {
  const save = normalizeSave(null, now);
  const attempt = () => ({ event: enterEvent(save, 'gifts', now), gifts: 2, day: calendar(now).day, coinsPicked: 13 });
  const run = attempt();
  for (let i=0; i<4; i++) bankProgress(save, run, { distance: 48.9 }, now);
  assert.equal(save.events.winter.score, 20);
  run.gifts = 5; run.coinsPicked = 22;
  bankProgress(save, run, { distance: 100 }, now);
  bankProgress(save, run, { distance: 100 }, now);
  assert.equal(save.events.winter.score, 50);
  assert.equal(save.events.winter.best.gifts, 50);
  assert.equal(save.events.daily.coins, 22);
  assert.equal(save.events.daily.distance, 100);
  assert.equal(claimPrize(save, 'winter', 60, now), false);
  bankProgress(save, attempt(), { distance: 48 }, now);
  assert.equal(save.events.winter.score, 70);
  assert.equal(save.events.winter.best.gifts, 50);
  assert.equal(claimPrize(save, 'winter', 60, now), true);
  assert.equal(claimPrize(save, 'winter', 60, now), false);
  const loaded = reload(save);
  assert.equal(claimPrize(loaded, 'winter', 60, now), false);
  assert.equal(loaded.coins, 1000 + chests[0].coins);
  assert.equal(loaded.events.gems, chests[0].gems);
  assert.equal(loaded.events.paint, chests[0].paint);
});

test('daily challenge is stable, tasks reset at midnight and do not credit old runs or the arena', () => {
  const save = normalizeSave(null, now);
  const event = enterEvent(save, 'daily', now);
  assert.deepEqual(dailyRace(calendar(now + fourHours)), event);
  assert.notEqual(dailyRace(calendar(date(15))).map, event.map);
  const run = { day: calendar(now).day, coinsPicked: 20, event, reason: 'complete' };
  const state = { distance: event.target, time: 50 };
  assert.ok(challengeProgress(run, state).complete);
  bankProgress(save, { ...run, arena: true }, state, now);
  assert.equal(save.events.daily.best, 0);
  bankProgress(save, run, state, now);
  assert.equal(save.events.daily.best, event.target);
  assert.equal(claimPrize(save, 'daily', 'daily', now), true);
  assert.equal(claimPrize(save, 'daily', 'daily', now), false);
  assert.equal(claimPrize(save, 'daily', 'coins', now), true);
  assert.equal(claimPrize(save, 'daily', 'distance', now), false);
  assert.equal(claimPrize(save, 'bad', 'coins', now), false);
  assert.equal(save.coins, 1600);
  bankProgress(save, run, state, date(15));
  assert.equal(save.events.daily.best, 0);
  assert.equal(save.events.daily.coins, 0);
  assert.deepEqual(save.events.daily.claimed, []);
  assert.equal(claimPrize(save, 'daily', 'coins', date(15)), false);
  assert.equal(save.coins, 1600);
});

test('gem exchange checks funds, the ticket cap and the calendar', () => {
  const save = normalizeSave({ events: { gems: 5 } }, now);
  assert.equal(exchangeGems(save, 'ticket', now), false);
  assert.equal(exchangeGems(save, 'other', now), false);
  assert.equal(exchangeGems(save, 'paint', now), true);
  enterEvent(save, 'gifts', now);
  assert.equal(exchangeGems(save, 'ticket', now), true);
  assert.equal(exchangeGems(save, 'paint', now), false);
  assert.equal(save.events.winter.tickets, TICKET_LIMIT);
  assert.equal(save.events.winter.refillAt, 0);
  assert.equal(save.events.paint, 10);
  assert.equal(save.events.gems, 0);
});

test('a workshop preview is free, the whole fitting is purchased once and repaints can be applied for free later', () => {
  const save = normalizeSave({ coins: 3300, events: { paint: 55 } }, now);
  const original = structuredClone(save);
  const draft = { paint: 'holly', character: 'racer', companion: 'dog', rims: 'sport', decal: 'number' };
  assert.deepEqual(quote(save, draft), { paint: 55, coins: 1350 });
  assert.deepEqual(save, original);
  assert.equal(applyFitting(save, draft), true);
  const loaded = reload(save);
  assert.equal(loaded.events.paint, 0);
  assert.equal(loaded.coins, 1950);
  assert.deepEqual(fitting(loaded), draft);
  assert.equal(applyFitting(loaded, fitting(original)), true);
  assert.equal(applyFitting(loaded, draft), true);
  assert.equal(loaded.coins, 1950);
  assert.equal(loaded.events.paint, 0);
  assert.ok(!loaded.ownedStyles.buggy.includes('paint:holly'));
  assert.deepEqual(loaded.unlockedCompanions, ['none', 'dog']);
});

test('insufficient funds, invalid items and damaged event fields do not corrupt an existing save', () => {
  const save = normalizeSave({ unlocked: ['buggy'], vehicle: 'buggy', companion: 'fox', unlockedCompanions: 'fox',
    styles: { buggy: { paint: '#ee2846' } }, events: { gems: -42, paint: 3, winter: { season: 2026, tickets: -1, score: NaN, best: { gifts: 2300 } } } }, now);
  assert.equal(save.vehicle, 'buggy'); assert.equal(save.companion, 'none');
  assert.equal(save.events.gems, 0); assert.equal(save.events.winter.tickets, 0);
  assert.equal(save.events.winter.best.gifts, 60);
  assert.equal(fitting(save).paint, 'yellow');
  const before = structuredClone(save);
  for (const invalid of [{ character: 'astronaut' }, { paint: 'ice', rims: 'sport' }, { decal: 'fake' }]) {
    assert.equal(applyFitting(save, { ...fitting(save), ...invalid }), false);
    assert.deepEqual(save, before);
  }
});
