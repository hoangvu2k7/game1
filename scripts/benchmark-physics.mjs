// Usage: node scripts/benchmark-physics.mjs <snapshot directory with physics.js>
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deepStrictEqual } from 'node:assert';
import { GamePhysics, VEHICLE_TUNING } from '../physics.js';
import { maps } from '../catalog.js';

if (!process.argv[2]) throw new Error('Pass a baseline folder containing physics.js');
const { GamePhysics: Before } = await import(pathToFileURL(join(resolve(process.argv[2]), 'physics.js')));
const frames = Array.from({ length: 1200 }, (_, i) => ({
  dt: [1 / 120, 1 / 60, 1 / 144, 1 / 30][i % 4],
  gas: Number(i < 800), brake: Number(i > 810 && i < 880), boost: Number(i > 310 && i < 740),
}));
const runs = [];
for (const vehicle of Object.keys(VEHICLE_TUNING)) {
  for (const { id: map } of maps) {
    for (const difficulty of ['hard', 'extreme']) {
      const index = runs.length;
      runs.push({ vehicle, map, difficulty, parts: { boost: 'nitro', tires: ['allterrain', 'rock', 'paddle', 'mud'][index % 4] },
        upgrades: { engine: index % 9, suspension: index % 9 } });
    }
  }
}
function advance(game, i) {
  if (i === 900) Object.assign(game.state, { angle: Math.PI + .1, y: game.height(game.state.x) + 1, vx: 0, vy: -4, angularVelocity: 0 });
  return game.update(frames[i].dt, frames[i]);
}
for (const options of runs) {
  const before = new Before(options), after = new GamePhysics(options);
  for (let i = 0; i < frames.length; i++) deepStrictEqual(advance(after, i), advance(before, i));
}
console.log('Identical states:', runs.length, 'configurations,', runs.length * frames.length, 'updates');
// Select one car from each group of four for timing after both solvers warm up.
const sample = runs.filter((_, i) => Math.floor(i / (maps.length * 2)) % 4 === 0);
function measure(Type) {
  const start = performance.now();
  for (const options of sample) {
    const game = new Type(options);
    for (let i = 0; i < frames.length; i++) advance(game, i);
  }
  return Number((performance.now() - start).toFixed(2));
}
const baseline = [], current = [];
for (let i = 0; i < 5; i++) {
  if (i % 2) { current.push(measure(GamePhysics)); baseline.push(measure(Before)); }
  else { baseline.push(measure(Before)); current.push(measure(GamePhysics)); }
}
const median = values => [...values].sort((a, b) => a - b)[2];
console.log({ updatesPerRound: sample.length * frames.length, baseline, current, beforeMs: median(baseline), afterMs: median(current),
  reductionPercent: ((1 - median(current) / median(baseline)) * 100).toFixed(1) });
