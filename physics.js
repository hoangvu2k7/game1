/**
 * Small, dependency-free hill-racing simulation. Distances are metres, time is
 * seconds, y points up, and positive angles rotate counter-clockwise.
 */

import { trackCars } from './track-cars.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const LINEAR_DRAG = 0.018;
const ROLLING_DRAG = 0.011; // per tyre
// A car can balance on a bumper or slanted roof as well as directly on its roof.
export const STUCK_SECONDS = 5;
export const START_X = 6;
export const STREET_STRAIGHT = 500;
export const isPavedTrack = map => map === 'street' || map === 'straight';
// Move the entire hill profile, including its gradual difficulty ramp, beyond
// the test straight. World coordinates start before the player's odometer.
const STREET_OFFSET = START_X + STREET_STRAIGHT - 12;
const smooth = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
const mapName = (map) => map === 'countryside' || map === 'hills' ? 'meadow' : map === 'lunar' ? 'moon' : map || 'meadow';
const TERRAIN_WAVES = {
  meadow: [[2.9, 0.09, 0], [1.15, 0.219, 0], [0.43, 0.435, 0], [0.2, 0.73, 0]],
  desert: [[3.6, 0.083, 0], [1.35, 0.191, 0.4], [0.48, 0.372, 0], [0.16, 0.8, 0]],
  moon: [[2.65, 0.078, 0], [-1.7, 0.165, 0], [0.85, 0.31, 0], [0.29, 0.59, 0]],
  alpine: [[4.3, 0.066, 0], [1.6, 0.182, 0], [0.54, 0.43, 0], [0.2, 0.82, 0]],
  volcano: [[3.6, 0.092, 0], [1.9, 0.207, 0.3], [0.65, 0.49, 0], [0.24, 0.91, 0]],
  forest: [[2.6, 0.1, 0.2], [1.05, 0.245, 0.5], [0.5, 0.46, 0], [0.18, 0.86, 0.2]],
  canyon: [[4.6, 0.061, 0], [1.2, 0.156, 0.8], [0.55, 0.35, 0.2], [0.22, 0.69, 0]],
  coast: [[1.9, 0.072, 0], [0.66, 0.173, 0.3], [0.22, 0.36, 0], [0.09, 0.64, 0]],
  street: [[2.2, 0.052, 0], [0.84, 0.116, 0], [0.22, 0.197, 0]],
};

// Height, slope and curvature share one sample in the collision solver. The
// previous finite difference slope evaluated the entire terrain twice per query.
function terrainSample(x, map, difficulty, out) {
  if (map === 'street') x -= STREET_OFFSET;
  const p = x - 12;
  if (map === 'straight' || p <= 0) {
    out.height = out.slope = out.curvature = 0;
    return out;
  }
  const t = clamp(p / 18, 0, 1), f = t * t * (3 - 2 * t);
  const fd = t < 1 ? t * (1 - t) / 3 : 0;
  const fdd = t < 1 ? (6 - 12 * t) / 324 : 0;
  const progression = 1 + clamp((x - 45) / 370, 0, 1.3);
  const pd = x > 45 && x < 526 ? 1 / 370 : 0;
  const v = clamp((x - 20) / 85, 0, 1);
  const opening = map === 'meadow' ? 0.64 + 0.36 * v * v * (3 - 2 * v) : 1;
  const od = map === 'meadow' && v > 0 && v < 1 ? 0.36 * 6 * v * (1 - v) / 85 : 0;
  const odd = map === 'meadow' && v > 0 && v < 1 ? 0.36 * (6 - 12 * v) / (85 * 85) : 0;
  const extreme = difficulty === 'extreme', factor = extreme ? 1.22 : 1;
  const envelope = f * progression * opening * factor;
  const ed = (fd * progression * opening + f * (pd * opening + progression * od)) * factor;
  const edd = (fdd * progression * opening + 2 * fd * (pd * opening + progression * od)
    + f * (2 * pd * od + progression * odd)) * factor;
  let h = 0, d = 0, dd = 0;
  const waves = TERRAIN_WAVES[map] || TERRAIN_WAVES.meadow;
  for (let i = 0; i < waves.length; i++) {
    const wave = waves[i], a = wave[0], frequency = wave[1], phase = p * frequency + wave[2];
    const value = a * Math.sin(phase);
    h += value; d += a * frequency * Math.cos(phase); dd -= value * frequency * frequency;
  }
  if (extreme && map !== 'street') {
    const value = 0.2 * Math.sin(p * 0.98);
    h += value; d += 0.196 * Math.cos(p * 0.98); dd -= value * 0.98 * 0.98;
  }
  out.height = h * envelope;
  out.slope = d * envelope + h * ed;
  out.curvature = dd * envelope + 2 * d * ed + h * edd;
  return out;
}
const slopeSample = { height: 0, slope: 0, curvature: 0 };

// Collision broad phase. The steepest possible slope of the current tracks is
// below 5 (including the extreme chop and the opening/late envelopes). A
// sample halfway across a 1/8 m cell plus 5/16 m bounds the entire cell.
// Anything close to the road still goes through the exact contact solver.
const HULL_GRID = 8;
const HULL_CLEARANCE = 5 / (2 * HULL_GRID) + 0.008;

/** The rendered road and the contact solver share the same start and profile. */
export function terrainHeight(x, map = 'meadow', difficulty = 'hard') {
  const stage = mapName(map);
  if (stage === 'straight') return 0;
  if (stage === 'street') x -= STREET_OFFSET;
  const p = x - 12;
  const fade = smooth(p / 18);
  if (!fade) return 0;
  const progression = 1 + Math.min(Math.max(x - 45, 0) / 370, 1.3);
  const extreme = difficulty === 'extreme';
  const opening = stage === 'meadow' ? 0.64 + 0.36 * smooth((x - 20) / 85) : 1;
  const multiplier = progression * opening * (extreme ? 1.22 : 1);
  let height = 0;
  const waves = TERRAIN_WAVES[stage] || TERRAIN_WAVES.meadow;
  for (let i = 0; i < waves.length; i++) {
    const wave = waves[i];
    height += wave[0] * Math.sin(p * wave[1] + wave[2]);
  }
  const chop = extreme && stage !== 'street' ? 0.2 * Math.sin(p * 0.98) : 0;
  return fade * multiplier * (height + chop);
}

export function terrainSlope(x, map = 'meadow', difficulty = 'hard') {
  return terrainSample(x, mapName(map), difficulty, slopeSample).slope;
}

// Convert stock sprint times to launch force per kg. The extra force offsets
// rolling resistance and the beginning of the torque falloff below 100 km/h.
function trackTuning(id, chassis) {
  const car = trackCars[id];
  return { ...chassis, engine: (100 / 3.6) / car.zeroTo100 + .71, speed: car.topKmh / 3.6,
    gears: car.gears, rearDrive: car.drive === 'RWD' };
}

/** Actual chassis differences used by physics and the vehicle preview. */
export const VEHICLE_TUNING = Object.freeze({
  jeep: { mass: 240, wheelbase: 2.7, radius: 0.53, drop: 0.69, inertia: 2.0, engine: 6.9, speed: 26, grip: 1.5, air: 1.38 },
  buggy: { mass: 190, wheelbase: 2.9, radius: 0.5, drop: 0.66, inertia: 2.15, engine: 7.3, speed: 30, grip: 1.45, air: 1.65 },
  truck: { mass: 340, wheelbase: 3.1, radius: 0.64, drop: 0.76, inertia: 2.8, engine: 7.8, speed: 24, grip: 1.65, air: 1.05 },
  rally: { mass: 215, wheelbase: 2.75, radius: 0.46, drop: 0.54, inertia: 2.4, engine: 8.0, speed: 35, grip: 1.5, air: 1.22 },
  monster: { mass: 420, wheelbase: 3.4, radius: 0.9, drop: 0.93, inertia: 3.8, engine: 8.4, speed: 25, grip: 1.85, air: 0.95 },
  crawler: { mass: 290, wheelbase: 3.0, radius: 0.68, drop: 0.78, inertia: 3.0, engine: 9.4, speed: 19, grip: 2.1, air: 1.1 },
  rover: { mass: 180, wheelbase: 3.2, radius: 0.57, drop: 0.7, inertia: 3.0, engine: 7.0, speed: 24, grip: 2.0, air: 1.85 },
  hotrod: { mass: 205, wheelbase: 3.05, radius: 0.49, drop: 0.55, inertia: 2.5, engine: 9.5, speed: 40, grip: 1.4, air: 1.35 },
  atv: { mass: 145, wheelbase: 2.2, radius: 0.44, drop: 0.54, inertia: 1.7, engine: 7.2, speed: 28, grip: 1.55, air: 2.05 },
  pickup: { mass: 305, wheelbase: 3.25, radius: 0.59, drop: 0.73, inertia: 2.85, engine: 8.2, speed: 31, grip: 1.7, air: 1.18 },
  supercar: { mass: 210, wheelbase: 2.95, radius: 0.42, drop: 0.48, inertia: 2.65, engine: 8.8, speed: 43, grip: 1.48, air: 1.13 },
  safari: { mass: 325, wheelbase: 3.3, radius: 0.62, drop: 0.77, inertia: 3.25, engine: 8.1, speed: 25, grip: 1.95, air: 1.08 },
  rallyvan: { mass: 278, wheelbase: 3.16, radius: 0.5, drop: 0.61, inertia: 2.94, engine: 7.4, speed: 27, grip: 1.62, air: 1.15 },
  snowcat: { mass: 376, wheelbase: 2.97, radius: 0.68, drop: 0.85, inertia: 3.08, engine: 8.8, speed: 22, grip: 2.08, air: 1.03 },
  tractor: { mass: 360, wheelbase: 2.77, radius: 0.76, drop: 0.81, inertia: 2.57, engine: 9.7, speed: 18, grip: 2, air: 1.02 },
  deserttruck: { mass: 354, wheelbase: 3.43, radius: 0.68, drop: 0.84, inertia: 3.47, engine: 8.9, speed: 33, grip: 1.83, air: 1.25 },
  speedster: { mass: 187, wheelbase: 2.91, radius: 0.48, drop: 0.56, inertia: 2.23, engine: 8.25, speed: 34, grip: 1.44, air: 1.53 },
  formula: { mass: 192, wheelbase: 3.32, radius: 0.45, drop: 0.46, inertia: 3.15, engine: 9.2, speed: 45, grip: 1.58, air: 1.04 },
  dirtbike: { mass: 115, wheelbase: 2.35, radius: 0.49, drop: 0.6, inertia: 1.62, engine: 7.6, speed: 29, grip: 1.53, air: 2.22 },
  ev: { mass: 221, wheelbase: 2.35, radius: 0.47, drop: 0.55, inertia: 1.97, engine: 8.6, speed: 28.5, grip: 1.59, air: 1.48 },
  amphibian: { mass: 295, wheelbase: 2.96, radius: 0.65, drop: 0.86, inertia: 2.76, engine: 8.3, speed: 28, grip: 1.86, air: 1.46 },
  firetruck: { mass: 440, wheelbase: 3.5, radius: 0.63, drop: 0.73, inertia: 3.95, engine: 8.5, speed: 24.5, grip: 1.9, air: 0.89 },
  tecnica: trackTuning('tecnica', { mass: 199, wheelbase: 2.86, radius: .418, drop: .44, inertia: 2.52, grip: 1.73, air: 1.14 }),
  sto: trackTuning('sto', { mass: 189, wheelbase: 2.88, radius: .425, drop: .435, inertia: 2.6, grip: 1.87, air: 1.08 }),
  revuelto: trackTuning('revuelto', { mass: 229, wheelbase: 3.02, radius: .446, drop: .45, inertia: 2.98, grip: 1.95, air: 1.03 }),
  urus: trackTuning('urus', { mass: 292, wheelbase: 3.08, radius: .505, drop: .58, inertia: 3.4, grip: 1.91, air: 1.1 }),
  aventador: trackTuning('aventador', { mass: 218, wheelbase: 2.99, radius: .435, drop: .445, inertia: 2.95, grip: 1.82, air: 1.05 }),
  countach: trackTuning('countach', { mass: 212, wheelbase: 2.96, radius: .43, drop: .43, inertia: 2.86, grip: 1.88, air: 1.12 }),
  scuderia: trackTuning('scuderia', { mass: 188, wheelbase: 3.32, radius: .45, drop: .46, inertia: 3.15, grip: 2.3, air: 1.04 }),
  expedition: { mass: 338, wheelbase: 3.3, radius: .64, drop: .72, inertia: 4.2, engine: 24.26, speed: 350 / 3.6, grip: 3.2, air: .65, gears: 8, speedCap: 350 / 3.6, stabilizer: true },
});

// Collision outlines follow the rendered bumpers, underbody and roof, in metres
// with y up. Keeping a full outline makes a wreck solid at every orientation.
export const VEHICLE_HULLS = Object.freeze({
  jeep: [[-2.06, -0.56], [-2.06, 0.4], [-1.48, 0.56], [-1.48, 1.66], [0.86, 1.66], [1.12, 0.56], [1.98, 0.5], [2.18, -0.38]],
  buggy: [[-2.02, -0.48], [-1.99, 0.73], [-1.1, 1.25], [-0.81, 1.53], [0.34, 1.53], [1.23, 0.35], [2.03, -0.34], [1.62, -0.48]],
  truck: [[-2.26, -0.47], [-2.14, 0.74], [-0.72, 0.74], [-0.67, 1.54], [-0.47, 1.79], [0.59, 1.79], [0.96, 0.67], [1.87, 0.65], [2.37, -0.47]],
  rally: [[-2.16, -0.43], [-2.16, 0.86], [-1.47, 0.86], [-0.88, 1.5], [0.55, 1.5], [1.17, 0.73], [2.16, 0.53], [2.16, -0.43]],
  monster: [[-2.13, -0.41], [-1.93, 0.94], [-1.07, 1.85], [0.63, 1.85], [0.97, 0.81], [1.91, 0.7], [2.19, -0.41]],
  crawler: [[-2.08, -0.6], [-1.98, 0.24], [-1.24, 0.51], [-0.9, 1.59], [0.36, 1.59], [1.17, 0.46], [2.29, -0.28], [2.29, -0.54]],
  rover: [[-1.99, -0.4], [-2.06, 0.54], [-2.04, 1.86], [-1.62, 1.92], [-0.55, 1.65], [0.48, 1.53], [1.04, 0.85], [2.14, 0.2], [2.14, -0.4]],
  hotrod: [[-2.13, -0.4], [-2.07, 0.58], [-1.25, 0.69], [-0.83, 1.53], [0.4, 1.53], [0.95, 0.63], [2.19, 0.63], [2.19, -0.4]],
  atv: [[-1.8, -0.4], [-1.77, 0.42], [-0.78, 0.68], [-0.62, 1.55], [0.25, 1.55], [0.4, 1.06], [0.78, 1.12], [1.8, 0.34], [1.8, -0.4]],
  pickup: [[-2.25, -0.42], [-2.25, 0.65], [-0.7, 0.65], [-0.61, 1.55], [0.6, 1.55], [1.02, 0.65], [2.25, 0.48], [2.25, -0.42]],
  supercar: [[-2.2, -0.38], [-2.2, 0.62], [-1.15, 0.6], [-0.62, 1.18], [0.51, 1.18], [1.08, 0.55], [2.2, 0.3], [2.2, -0.38]],
  safari: [[-2.2, -0.46], [-2.2, 0.65], [-1.72, 0.9], [-1.5, 1.85], [0.69, 1.85], [1.02, 0.73], [2.2, 0.6], [2.2, -0.46]],
  rallyvan: [[-2.25, -.42], [-2.18, 1.34], [-1.78, 1.87], [1.32, 1.87], [1.85, 1.48], [2.17, .66], [2.26, -.42]],
  snowcat: [[-2.14, -.4], [-2.12, .91], [-1.17, .91], [-.91, 1.83], [.52, 1.83], [.96, .76], [1.74, .55], [2.27, .56], [2.42, -.6], [2.07, -.6]],
  tractor: [[-1.99, -.4], [-2.08, .47], [-1.29, .55], [-1.16, 1.78], [.33, 1.78], [1.08, 1.59], [1.15, .72], [1.92, .68], [2.07, -.42]],
  deserttruck: [[-2.3, -.44], [-2.28, 1.06], [-1.86, 1.54], [-.3, 1.76], [1.38, 1.76], [1.98, 1.42], [2.27, .48], [2.34, -.44]],
  speedster: [[-2.15, -.39], [-2.11, .38], [-1.08, .77], [-.7, 1.4], [.07, 1.4], [.39, 1.09], [1.76, .58], [2.16, .32], [2.17, -.39]],
  formula: [[-2.33, -.32], [-2.3, .89], [-1.64, .89], [-.88, 1.13], [.24, 1.13], [.73, .54], [2.39, -.1], [2.39, -.33]],
  dirtbike: [[-1.65, .23], [-1.63, .53], [-.69, .65], [-.5, 1.56], [.14, 1.56], [.86, 1.03], [1.61, .41], [.48, -.4], [-.54, -.4]],
  ev: [[-1.73, -.39], [-1.69, .83], [-1.24, 1.44], [-.86, 1.57], [.52, 1.57], [1.15, .71], [1.68, .56], [1.79, -.39]],
  amphibian: [[-2.17, -.1], [-2.28, .49], [-1.3, .6], [-.98, 1.38], [.17, 1.38], [.75, 1.02], [1.11, .61], [2.36, .67], [1.61, -.19], [1.13, -.43], [-1.44, -.43]],
  firetruck: [[-2.34, -.43], [-2.32, 1.42], [-2.19, 1.89], [1.67, 1.89], [2.15, 1.56], [2.32, .64], [2.38, -.43]],
  tecnica: [[-2.18,-.43],[-2.21,.46],[-1.43,.59],[-.62,1.08],[.16,1.08],[1.11,.54],[2.23,.15],[2.29,-.48]],
  sto: [[-2.21,-.44],[-2.31,1.02],[-1.8,1.02],[-.73,1.13],[.15,1.13],[1.08,.55],[2.25,.16],[2.3,-.48]],
  revuelto: [[-2.32,-.43],[-2.33,.51],[-1.46,.63],[-.68,1.1],[.19,1.1],[1.13,.53],[2.32,.18],[2.4,-.49]],
  urus: [[-2.28,-.44],[-2.34,.76],[-1.22,1.37],[.31,1.37],[1.14,.74],[2.24,.5],[2.36,-.44]],
  aventador: [[-2.28,-.46],[-2.33,.51],[-1.25,.73],[-.7,1.08],[.2,1.08],[1.16,.5],[2.29,.13],[2.37,-.49]],
  countach: [[-2.26,-.46],[-2.32,.53],[-1.16,.7],[-.68,1.04],[.05,1.04],[1.18,.5],[2.32,.11],[2.34,-.48]],
  scuderia: [[-2.33, -.49], [-2.3, .89], [-1.64, .89], [-.88, 1.13], [.24, 1.13], [.73, .54], [2.39, -.1], [2.39, -.49]],
  expedition: [[-2.42, -.35], [-2.42, 1.02], [-2.15, 1.02], [-1.98, 1.56], [-1.73, 1.94], [-.78, 1.94], [.64, 1.79], [1.04, .73], [1.8, .65], [2.44, .26], [2.36, -.39], [2.07, -.44]],
});

export const DEFAULT_PARTS = Object.freeze({ tires: 'allterrain', suspension: 'stock', engine: 'stock', gearbox: 'balanced', boost: 'none', tank: 'stock', utility: 'none', protection: 'none' });
const tyreParts = {
  road: { grip: 0.91, speed: 1.07, radius: 0.97, matches: ['coast', 'street', 'straight'] },
  allterrain: { grip: 1, speed: 1, radius: 1, matches: ['meadow'] },
  mud: { grip: 1.15, speed: 0.94, radius: 1.06, matches: ['meadow', 'volcano', 'forest'] },
  paddle: { grip: 0.95, speed: 0.96, radius: 1.04, matches: ['desert'] },
  studded: { grip: 1.03, speed: 0.96, radius: 1, matches: ['alpine', 'moon'] },
  rock: { grip: 1.17, speed: 0.91, radius: 1.05, matches: ['canyon', 'volcano'] },
  lunar: { grip: 1.16, speed: 0.95, radius: 1.07, matches: ['moon'] },
  trail: { grip: 1.02, speed: 1.03, radius: 1.02, matches: ['meadow', 'forest'] },
};
const suspensionParts = {
  stock: { spring: 1, damping: 1, travel: 1, air: 1 },
  rally: { spring: 1.15, damping: 1.28, travel: 1.08, air: 1.1 },
  longtravel: { spring: 0.91, damping: 1.15, travel: 1.3, air: 1.08 },
  stiff: { spring: 1.38, damping: 1.1, travel: 0.87, air: 0.96 },
  acro: { spring: 1.04, damping: 1.2, travel: 1.15, air: 1.25 },
};
const engineParts = {
  stock: { torque: 1, speed: 1, mass: 1 },
  torque: { torque: 1.28, speed: 0.92, mass: 1.04 },
  racing: { torque: 1.15, speed: 1.18, mass: 0.99 },
  electric: { torque: 1.22, speed: 1.05, mass: 1.09 },
  hybrid: { torque: 1.16, speed: 1.1, mass: 1.06 },
  sprint: { torque: 1.32, speed: 1.1, mass: 1.02 },
};
const gearParts = {
  balanced: { torque: 1, speed: 1 },
  short: { torque: 1.27, speed: 0.8 },
  long: { torque: 0.88, speed: 1.22 },
  close: { torque: 1.13, speed: 1.06 },
};
const boostParts = {
  nitro: { multiplier: 1.7, drain: 26 },
  burst: { multiplier: 2.05, drain: 40 },
  pulse: { multiplier: 1.5, drain: 17 },
};
export const nitroKit = id => Object.hasOwn(boostParts, id) ? boostParts[id] : null;

/**
 * new GamePhysics({ map, difficulty, vehicle, upgrades, parts });
 * update(dt, { gas: 0..1, brake: 0..1, boost: 0..1 }) returns public state.
 * configure(options) changes tuning, reset(options) also starts a fresh run.
 * Fuel, pickups, scoring, and rendering belong to the game layer.
 */
export class GamePhysics {
  constructor(options = {}) {
    this.config = { map: 'meadow', difficulty: 'hard', vehicle: 'jeep', upgrades: {}, parts: { ...DEFAULT_PARTS }, ...options };
    this._hullCells = new Float64Array(128).fill(NaN);
    this._hullCeilings = new Float64Array(128);
    this.reset();
  }

  configure(options = {}) {
    const { map, difficulty } = this.config;
    this.config = {
      ...this.config,
      ...options,
      map: mapName(options.map ?? this.config.map),
      difficulty: (options.difficulty ?? this.config.difficulty) === 'extreme' ? 'extreme' : 'hard',
      upgrades: { ...this.config.upgrades, ...(options.upgrades || {}) },
      parts: { ...DEFAULT_PARTS, ...this.config.parts, ...(options.parts || {}) },
    };
    if (this.config.map !== map || this.config.difficulty !== difficulty) this._hullCells.fill(NaN);
    // A different loadout can change travel or tyre size at an identical pose.
    if (this._contacts) for (const contact of this._contacts) contact.poseX = NaN;
    const u = this.config.upgrades;
    const level = key => clamp(Number(u[key]) || 0, 0, 8);
    const engine = level('engine'), suspension = level('suspension'), tires = level('tires');
    const v = VEHICLE_TUNING[this.config.vehicle] || VEHICLE_TUNING.jeep;
    const bodyHull = VEHICLE_HULLS[this.config.vehicle] || VEHICLE_HULLS.jeep;
    if (this.bodyHull !== bodyHull) {
      this.bodyHull = bodyHull;
      this._hullContacts = [];
      for (let i = 0; i < bodyHull.length; i++) {
        const a = bodyHull[i], b = bodyHull[(i + 1) % bodyHull.length];
        const samples = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5);
        for (let j = 0; j < samples; j++) this._hullContacts.push([
          a[0] + (b[0] - a[0]) * j / samples,
          a[1] + (b[1] - a[1]) * j / samples,
          b[0] - a[0], b[1] - a[1],
        ]);
      }
    }
    const parts = this.config.parts;
    const tyre = tyreParts[parts.tires] || tyreParts.allterrain;
    const shocks = suspensionParts[parts.suspension] || suspensionParts.stock;
    const motor = engineParts[parts.engine] || engineParts.stock;
    const gears = gearParts[parts.gearbox] || gearParts.balanced;
    this.mass = v.mass * motor.mass * (1 - level('lightweight') * 0.025);
    this.wheelbase = v.wheelbase;
    this.wheelRadius = v.radius * tyre.radius;
    this.axleDrop = v.drop * (0.84 + shocks.travel * 0.16);
    this.suspensionTravel = 0.52 * shocks.travel;
    this.inertia = this.mass * v.inertia;
    this.gravity = this.config.map === 'moon' ? 4.6 : 12.5;
    this.spring = this.mass * (69 + suspension * 4.5) * shocks.spring;
    this.damping = this.mass * (8 + suspension * 0.25) * shocks.damping;
    // Rebound valving arrests the second bounce without making compression rigid.
    this.reboundDamping = this.damping * 1.48;
    this.engineForce = v.mass * (v.engine + engine * 0.55) * motor.torque * gears.torque * (1 + level('gearbox') * 0.035) * (1 + level('turbo') * 0.045);
    this.maxSpeed = (v.speed + engine * 1.1 + level('gearbox') * 0.45 + level('turbo') * 0.6) * motor.speed * gears.speed * tyre.speed;
    this.speedCap = v.speedCap || Infinity;
    this.maxSpeed = Math.min(this.maxSpeed, this.speedCap);
    this.stabilizer = v.stabilizer === true;
    this.gearCount = !v.gears ? 0 : parts.gearbox === 'balanced' ? v.gears : parts.gearbox === 'short' ? 5 : 6;
    this.rearDrive = v.rearDrive === true;
    this.drag = v.gears ? .00022 : .0014;
    // Full-throttle reference for effects. Without a track gearbox the car
    // reaches equilibrium against drag before its drive force falls to zero.
    const acceleration = this.engineForce / this.mass;
    const linear = acceleration / this.maxSpeed + LINEAR_DRAG + 2 * ROLLING_DRAG;
    this.flatSpeed = this.gearCount ? this.maxSpeed
      : 2 * acceleration / (linear + Math.sqrt(linear * linear + 4 * this.drag * acceleration));
    const matched = tyre.matches.includes(this.config.map);
    const terrainGrip = isPavedTrack(this.config.map) ? 1.1 : ({ alpine: 0.8, desert: 0.9, volcano: 0.87, forest: 0.84, canyon: 0.93, coast: 1.06 })[this.config.map] || 1;
    this.grip = (v.grip + tires * 0.13) * tyre.grip * terrainGrip * (matched ? parts.tires === 'allterrain' ? 1.04 : 1.25 : 1);
    this.airControl = (v.air + suspension * 0.035 + level('handling') * 0.09) * shocks.air;
    this.brakeForce = 1.8 + level('brakes') * 0.15;
    this.brakeAirControl = 1 + level('brakes') * 0.025;
    const kit = nitroKit(parts.boost);
    this.boostMultiplier = kit ? kit.multiplier + level('turbo') * 0.045 : 1;
    if (this.state) {
      this.state.maxSpeed = this.maxSpeed;
      this.state.flatSpeed = this.flatSpeed;
      this.state.gearCount = this.gearCount;
      this.state.wheelbase = this.wheelbase;
      this.state.wheelRadius = this.wheelRadius;
      this.state.axleDrop = this.axleDrop;
      this.state.suspensionTravel = this.suspensionTravel;
    }
    return this;
  }

  reset(options = {}) {
    this.configure(options);
    const x = Number.isFinite(options.x) ? options.x : START_X;
    const slope = this.slope(x);
    const angle = Math.atan(slope);
    const restCompression = this.mass * this.gravity / (this.spring * 2);
    this.state = {
      x,
      y: this.height(x) + this.axleDrop + this.wheelRadius - restCompression,
      angle,
      vx: 0,
      vy: 0,
      angularVelocity: 0,
      speed: 0,
      maxSpeed: this.maxSpeed,
      flatSpeed: this.flatSpeed,
      gearCount: this.gearCount,
      throttle: 0,
      onGround: true,
      crashed: false,
      crashReason: '',
      stuckTime: 0,
      bodyContact: false,
      airtime: 0,
      totalAirtime: 0,
      time: 0,
      distance: 0,
      startX: x,
      wheelbase: this.wheelbase,
      wheelRadius: this.wheelRadius,
      wheels: [{}, {}],
      suspensions: [this.axleDrop, this.axleDrop],
      groundedWheels: 2,
      impact: 0,
      landingId: 0,
      landingImpact: 0,
      landingAirTime: 0,
      landingAngle: 0,
      landingQuality: 'soft',
      landingTime: -Infinity,
      airHeight: 0,
      suspensionTravel: this.suspensionTravel,
      boosting: false,
      axleDrop: this.axleDrop,
    };
    this.wheelSpin = 0;
    this._wheelAngles = [0, 0];
    this._wheelSpeeds = [0, 0];
    this._wheelLoads = [0.5 * this.mass * this.gravity, 0.5 * this.mass * this.gravity];
    this._flightTime = 0;
    this._lastBodyContact = -Infinity;
    this._stuckKind = '';
    this._accumulator = 0;
    this._contacts = [{}, {}];
    this._surface = { height: 0, slope: 0, curvature: 0 };
    this._support = {};
    this._wheelStates(0);
    return this.state;
  }

  height(x) { return terrainHeight(x, this.config.map, this.config.difficulty); }
  slope(x) { return terrainSlope(x, this.config.map, this.config.difficulty); }

  _sample(x) { return terrainSample(x, this.config.map, this.config.difficulty, this._surface); }

  // Find the support point on the road under a circle. Solving for the tangent
  // patch, rather than a vertical gap at its centre, keeps the entire tyre above
  // curved/sloping ground even when the suspension has no usable alignment.
  _circleSupport(x, radius) {
    const slope = this._sample(x).slope;
    let patch = x + radius * slope / Math.hypot(1, slope);
    let sample = this._sample(patch);
    for (let i = 0; i < 2; i++) {
      const d = sample.slope;
      const length = Math.hypot(1, d);
      const derivative = 1 - radius * sample.curvature / (length * length * length);
      const residual = patch - x - radius * d / length;
      if (Math.abs(residual) < 0.0005) break;
      patch = clamp(patch - residual / Math.max(0.25, derivative), x - radius, x + radius);
      sample = this._sample(patch);
    }
    const ny = 1 / Math.hypot(1, sample.slope), nx = -sample.slope * ny;
    this._support.y = sample.height + radius * ny;
    this._support.nx = nx; this._support.ny = ny;
    this._support.x = patch;
    return this._support;
  }

  update(dt, input = {}) {
    const frame = clamp(Number(dt) || 0, 0, 0.1);
    // Fixed integration makes takeoff impulses and bump stops agree across FPS.
    const step = 1 / 240;
    this._accumulator += frame;
    while (this._accumulator + 1e-10 >= step) {
      this._step(step, input);
      this._accumulator -= step;
    }
    this._wheelStates();
    return this.state;
  }

  _wheelContact(i) {
    const s = this.state, contact = this._contacts[i];
    // The end-of-step solver, telemetry and the next force pass often inspect
    // exactly the same pose. A collision impulse can still change velocity.
    if (contact.poseX === s.x && contact.poseY === s.y && contact.poseAngle === s.angle) {
      const vx = s.vx - s.angularVelocity * contact.ry;
      const vy = s.vy + s.angularVelocity * contact.rx;
      contact.normalVelocity = vx * contact.nx + vy * contact.ny;
      contact.tangentVelocity = vx * contact.ny - vy * contact.nx;
      return contact;
    }
    contact.poseX = s.x; contact.poseY = s.y; contact.poseAngle = s.angle;
    const c = Math.cos(s.angle), sn = Math.sin(s.angle);
    const localX = (i ? 1 : -1) * this.wheelbase * 0.5;
    const rx = localX * c + this.axleDrop * sn;
    const ry = localX * sn - this.axleDrop * c;
    const nominalX = s.x + rx, nominalY = s.y + ry;
    let x = nominalX, y = nominalY, compression = 0;
    let nx = 0, ny = 1, alignment = c, nominalHeight;
    // Solve contact along the suspension axis. On a slope, a tyre's radius is
    // measured perpendicular to the road, and compression moves both x and y.
    for (let iteration = 0; iteration < 3; iteration++) {
      const sample = this._sample(x), slope = sample.slope;
      if (!iteration) nominalHeight = sample.height;
      ny = 1 / Math.hypot(1, slope); nx = -slope * ny;
      alignment = ny * c - nx * sn;
      if (alignment < 0.22 || c < -0.1) break;
      const gap = (y - sample.height) * ny - this.wheelRadius;
      compression -= gap / alignment;
      x = nominalX - sn * compression;
      y = nominalY + c * compression;
    }
    const valid = alignment >= 0.22 && c >= -0.1;
    if (valid && compression > -0.05) {
      // Refine curved-road contact against the actual circle before applying a
      // hard stop. Ordinary suspension motion must not be mistaken for impact.
      const guess = clamp(compression, 0, this.suspensionTravel);
      const support = this._circleSupport(nominalX - sn * guess, this.wheelRadius);
      nx = support.nx; ny = support.ny;
      alignment = ny * c - nx * sn;
      compression = guess + (support.y - nominalY - c * guess) * ny / Math.max(0.22, alignment);
    }
    const travel = valid ? clamp(compression, 0, this.suspensionTravel) : 0;
    const wheelX = nominalX - sn * travel, wheelY = nominalY + c * travel;
    const wheelVx = s.vx - s.angularVelocity * (wheelY - s.y);
    const wheelVy = s.vy + s.angularVelocity * (wheelX - s.x);
    // Reuse solver contacts: this path runs repeatedly at every physics substep.
    contact.rx = wheelX - s.x; contact.ry = wheelY - s.y;
    contact.x = wheelX; contact.y = wheelY;
    contact.nx = nx; contact.ny = ny; contact.alignment = alignment;
    contact.compression = valid ? Math.max(0, compression) : 0;
    contact.travel = travel; contact.contact = valid && compression >= -0.002;
    contact.clearance = Math.max(0, (nominalY - nominalHeight) * ny - this.wheelRadius);
    contact.normalVelocity = wheelVx * nx + wheelVy * ny;
    contact.tangentVelocity = wheelVx * ny - wheelVy * nx;
    contact.mountX = s.x + localX * c + 0.1 * sn;
    contact.mountY = s.y + localX * sn - 0.1 * c;
    return contact;
  }

  _contactImpulse(rx, ry, nx, ny, friction) {
    const s = this.state;
    const vx = s.vx - s.angularVelocity * ry;
    const vy = s.vy + s.angularVelocity * rx;
    const velocity = vx * nx + vy * ny;
    const arm = rx * ny - ry * nx;
    const invMass = 1 / this.mass;
    if (velocity >= 0) return;
    // Inelastic hard-stop impulse: remove inward momentum at the contact patch
    // without injecting the energy that would launch a chassis on the next step.
    const impulse = -velocity / (invMass + arm * arm / this.inertia);
    s.vx += nx * impulse * invMass;
    s.vy += ny * impulse * invMass;
    s.angularVelocity += arm * impulse / this.inertia;
    const tangent = (s.vx - s.angularVelocity * ry) * ny - (s.vy + s.angularVelocity * rx) * nx;
    const tangentArm = -rx * nx - ry * ny;
    const slide = clamp(-tangent / (invMass + tangentArm * tangentArm / this.inertia), -impulse * friction, impulse * friction);
    s.vx += ny * slide * invMass;
    s.vy -= nx * slide * invMass;
    s.angularVelocity += tangentArm * slide / this.inertia;
  }

  _solveSolidContacts(positionOnly = false) {
    const s = this.state;
    let touchingBody = false;
    // Position correction is a constraint against actual body/tyre surfaces,
    // never a clamp of the centre to a guessed ride height. Translating upward
    // preserves the existing pitch and cannot push another contact into terrain.
    for (let pass = 0; pass < 2; pass++) {
      const c = Math.cos(s.angle), sn = Math.sin(s.angle);
      let lift = 0;
      for (let i = 0; i < this._hullContacts.length; i++) {
        const point = this._hullContacts[i];
        const rx = point[0] * c - point[1] * sn;
        const ry = point[0] * sn + point[1] * c;
        const x = s.x + rx, y = s.y + ry;
        const cell = Math.floor(x * HULL_GRID), index = cell & 127;
        if (this._hullCells[index] !== cell) {
          this._hullCells[index] = cell;
          this._hullCeilings[index] = this.height((cell + 0.5) / HULL_GRID) + HULL_CLEARANCE;
        }
        if (y > this._hullCeilings[index]) continue;
        const surface = this._sample(x);
        const depth = surface.height + 0.008 - y;
        if (depth > 0) {
          lift = Math.max(lift, depth);
          const ny = 1 / Math.hypot(1, surface.slope), nx = -surface.slope * ny;
          if (!positionOnly) this._contactImpulse(rx, ry, nx, ny, s.crashed ? 0.8 : 0.35);
          touchingBody = true;
        }
      }
      for (let i = 0; i < 2; i++) {
        const wheel = this._wheelContact(i);
        // Compliant, aligned suspension already positions the full circle on
        // the road. The rigid tyre constraint is needed at its travel stop or
        // when a tipped axle can no longer compress toward the ground.
        if (wheel.alignment >= 0.22 && c >= -0.1 && wheel.compression < this.suspensionTravel - 0.005) continue;
        const support = this._circleSupport(wheel.x, this.wheelRadius);
        const depth = support.y - wheel.y;
        if (depth > 0.002) {
          lift = Math.max(lift, depth + 0.001);
          if (!positionOnly) this._contactImpulse(wheel.rx - support.nx * this.wheelRadius, wheel.ry - support.ny * this.wheelRadius,
            support.nx, support.ny, s.crashed ? 0.65 : 0.08);
        }
      }
      s.y += lift;
      if (lift < 0.0001) break;
    }
    // Settled wrecks keep interacting with the actual contacts; mild drag only
    // dissipates sliding energy instead of freezing an embedded pose.
    if (s.crashed && touchingBody) {
      s.vx *= 0.992; s.angularVelocity *= 0.985;
    }
    s.speed = Math.hypot(s.vx, s.vy);
    return touchingBody;
  }

  _step(dt, input) {
    if (!dt) return;
    const s = this.state;
    const gas = s.crashed ? 0 : clamp(Number(input.gas) || 0, 0, 1);
    const brake = s.crashed ? 0 : clamp(Number(input.brake) || 0, 0, 1);
    const boost = !s.crashed && this.boostMultiplier > 1 ? clamp(Number(input.boost) || 0, 0, 1) : 0;
    s.throttle = gas;
    s.boosting = boost > 0 && gas > 0;
    const speedLimit = Math.min(this.maxSpeed * (1 + boost * 0.2), this.speedCap);
    let fx = -s.vx * this.mass * (LINEAR_DRAG + Math.abs(s.vx) * this.drag);
    let fy = -this.mass * this.gravity;
    let torque = -s.angularVelocity * this.inertia * 0.11;
    let grounded = 0;
    let impact = 0;
    let landingSlope = 0;

    for (let i = 0; i < 2; i++) {
      const wheel = this._wheelContact(i);
      const { rx, ry, nx, ny, compression, normalVelocity, tangentVelocity } = wheel;
      const tx = ny, ty = -nx;
      this._wheelLoads[i] = 0;
      // Suspension cannot pull the road: a detached tyre is airborne.
      if (wheel.contact) {
        // A tyre can touch the road while its shock is unloading. Counting the
        // geometry avoids false takeoff/landing events during rebound valving.
        grounded++;
        impact = Math.max(impact, Math.max(0, -normalVelocity));
        landingSlope += Math.atan2(-nx, ny);
        const bump = Math.max(0, compression - this.suspensionTravel * 0.68);
        const damping = normalVelocity < 0 ? this.damping : this.reboundDamping;
        const normal = clamp(
          this.spring * compression * wheel.alignment
            + this.mass * 1100 * bump * bump / this.suspensionTravel
            - damping * normalVelocity,
          0,
          this.mass * this.gravity * 16,
        );
        this._wheelLoads[i] = normal;
        if (normal > this.mass * 0.1) {
          const ratio = Math.max(0, tangentVelocity) / speedLimit;
          const power = this.engineForce * (1 + boost * (this.boostMultiplier - 1));
          let drive;
          if (this.gearCount) {
            // Track gearboxes sustain torque into the upper gears. At redline
            // only balance drag and the rolling resistance of the two tyres.
            const cruise = speedLimit * (LINEAR_DRAG + 2 * ROLLING_DRAG + speedLimit * this.drag);
            const available = Math.min(power * (1 - .23 * ratio * ratio),
              this.mass * (cruise + 1.6 * (speedLimit - tangentVelocity)));
            drive = gas * Math.max(0, available) * (this.rearDrive ? (i === 0 ? 1 : 0) : .5);
          } else {
            drive = gas * power * .5 * clamp(1 - ratio, 0, 1.25);
          }
          if (brake) {
            // The brake first slows the car, then becomes reverse.
            drive -= brake * this.engineForce * 0.5 * (tangentVelocity > 0.9 ? this.brakeForce : 0.64);
          }
          if (s.crashed) drive -= tangentVelocity * this.mass * 0.55;
          drive -= tangentVelocity * this.mass * ROLLING_DRAG;
          drive = clamp(drive, -normal * this.grip, normal * this.grip);
          const wheelFx = nx * normal + tx * drive;
          const wheelFy = ny * normal + ty * drive;
          fx += wheelFx;
          fy += wheelFy;
          // Loads act at the sprung axle so each end compresses independently.
          torque += rx * wheelFy - ry * wheelFx;
          // The expedition chassis routes drive/brake reaction through its
          // anti-squat links instead of lifting the nose at full torque.
          if (this.stabilizer) torque -= (rx * ty - ry * tx) * drive;
        }
      }
      const rollingSpeed = -tangentVelocity / this.wheelRadius;
      if (this._wheelLoads[i] > this.mass * 0.1) {
        this._wheelSpeeds[i] += (rollingSpeed - this._wheelSpeeds[i]) * (1 - Math.exp(-dt * 30));
      } else {
        // The wheels retain rotational momentum in flight, with a small throttle
        // rise and brake drag instead of stopping when horizontal speed changes.
        this._wheelSpeeds[i] += (-gas * 23 - this._wheelSpeeds[i] * (0.16 + brake * 4.2)) * dt;
      }
      this._wheelAngles[i] += this._wheelSpeeds[i] * dt;
    }

    const airborne = grounded === 0;
    if (airborne) {
      this._flightTime += dt;
    } else {
      if (!s.onGround && this._flightTime >= 0.12 && !s.crashed) {
        s.landingId++;
        s.landingImpact = impact;
        s.landingAirTime = this._flightTime;
        s.landingAngle = Math.abs(Math.atan2(Math.sin(s.angle - landingSlope / grounded), Math.cos(s.angle - landingSlope / grounded)));
        s.landingQuality = impact < 4 && s.landingAngle < 0.22 ? 'soft'
          : impact < 8 && s.landingAngle < 0.55 ? 'firm' : 'hard';
        s.landingTime = s.time;
      }
      this._flightTime = 0;
    }
    // Throttle raises the nose; braking tips it down during a jump.
    const stabilizing = this.stabilizer && Math.cos(s.angle) > 0;
    if (airborne && !s.crashed && !stabilizing) torque += (gas - brake * this.brakeAirControl) * this.inertia * this.airControl;
    if (stabilizing && !s.crashed) {
      // Match the local road chord, including while jumping. Looking only at
      // the centre slope would jerk the tall body over short rock crests.
      const ahead = Math.max(.65, s.vx * .08);
      const pitch = Math.atan2(this.height(s.x + ahead + this.wheelbase * .5) - this.height(s.x + ahead - this.wheelbase * .5), this.wheelbase);
      const error = Math.atan2(Math.sin(pitch - s.angle), Math.cos(pitch - s.angle));
      torque += this.inertia * clamp(95 * error - 18 * s.angularVelocity, -60, 60);
    }
    if (this.config.parts.protection === 'gyro' && !gas && !brake && !s.crashed && this._flightTime > 0.1 && !s.bodyContact) {
      const error = Math.atan(this.slope(s.x)) - s.angle;
      const pitch = Math.atan2(Math.sin(error), Math.cos(error));
      torque += this.inertia * clamp(7 * pitch - 4 * s.angularVelocity, -3, 3);
    }
    s.vx = clamp(s.vx + fx / this.mass * dt, -12, speedLimit * 1.3);
    s.vy = clamp(s.vy + fy / this.mass * dt, -32, 24);
    s.angularVelocity = clamp(s.angularVelocity + torque / this.inertia * dt, -4.5, 4.5);
    s.x += s.vx * dt;
    if (s.x < -5) {
      s.x = -5;
      s.vx = Math.max(s.vx, 0);
    }
    s.y += s.vy * dt;
    s.angle += s.angularVelocity * dt;
    s.speed = Math.hypot(s.vx, s.vy);
    s.onGround = grounded > 0;
    s.groundedWheels = grounded;
    s.time += dt;
    s.distance = Math.max(s.distance, s.x - s.startX);
    s.impact = Math.max(s.impact * Math.exp(-dt * 8), impact);

    const uncorrectedY = s.y;
    let touchingBody = this._solveSolidContacts();
    // Without a correction, the second pass would sample exactly the same
    // hull and wheels. Keep the full position solve for every actual impact.
    if (s.y !== uncorrectedY) touchingBody = this._solveSolidContacts(true) || touchingBody;
    // This model has a mechanical road-speed governor, including downhill
    // and Nitro runs; other chassis retain their normal overspeed allowance.
    if (this.speedCap < Infinity && s.speed > this.speedCap) {
      const ratio = this.speedCap / s.speed;
      s.vx *= ratio; s.vy *= ratio; s.speed = this.speedCap;
    }
    // Roof/bumper contact is not a jump even if neither tyre can steer.
    // Bridge brief losses of contact caused by the solver's tiny bounces.
    if (touchingBody) this._lastBodyContact = s.time;
    s.bodyContact = s.time - this._lastBodyContact <= 0.08;
    if (s.bodyContact) this._flightTime = 0;
    s.airtime = this._flightTime;
    if (s.airtime > 0) s.totalAirtime += dt;
    if (!s.crashed) this._checkStuck(dt, touchingBody, input);
    if (s.y < -100) {
      s.crashed = true;
      s.crashReason = 'fall';
    }
  }

  _checkStuck(dt, touchingBody, input = {}) {
    const s = this.state;
    // A rollover is a body-contact wedge. It can use the roll cage rescue.
    const rollover = s.bodyContact && s.groundedWheels !== 2
      && !(s.onGround && Math.cos(s.angle) > 0.5);
    // A car can also be pinned at a corner while both tyres remain on the road.
    // Only count this when the player is actively trying to drive or reverse.
    // Releasing the controls immediately gives the player a safe way to wait.
    const gas = clamp(Number(input.gas) || 0, 0, 1);
    const brake = clamp(Number(input.brake) || 0, 0, 1);
    const boost = clamp(Number(input.boost) || 0, 0, 1);
    const commanded = gas > 0.05 || brake > 0.05 || boost > 0.05 && gas > 0.05;
    const propulsion = commanded && (s.groundedWheels > 0 || s.bodyContact);
    const kind = rollover ? 'rollover' : propulsion ? 'propulsion' : '';
    if (!kind) {
      s.stuckTime = 0;
      this._stuckKind = '';
      return;
    }
    // Measure sustained displacement, not velocity spikes from individual
    // contact impulses. Spinning the wheels in place does not restart the clock.
    if (!s.stuckTime || kind !== this._stuckKind || Math.abs(s.angle - this._stuckAngle) > 0.18
      || Math.hypot(s.x - this._stuckX, s.y - this._stuckY) > 0.28) {
      this._stuckX = s.x; this._stuckY = s.y; this._stuckAngle = s.angle;
      this._stuckKind = kind;
      s.stuckTime = 0;
    }
    s.stuckTime += dt;
    if (s.stuckTime >= STUCK_SECONDS && (kind === 'rollover' ? (touchingBody || s.bodyContact) : propulsion)) {
      s.crashed = true;
      s.crashReason = kind;
    }
  }

  _wheelStates() {
    const s = this.state;
    this.wheelSpin = (this._wheelAngles[0] + this._wheelAngles[1]) * 0.5;
    let clearance = Infinity;
    // Renderer and audio read the same two telemetry objects throughout a run.
    // Updating them in place avoids hundreds of short-lived objects each second.
    for (let i = 0; i < 2; i++) {
      const wheel = this._wheelContact(i);
      const { x, y, nx, ny } = wheel;
      const compression = wheel.travel;
      clearance = Math.min(clearance, wheel.clearance);
      s.suspensions[i] = this.axleDrop - wheel.travel;
      const visible = s.wheels[i];
      visible.x = x; visible.y = y;
      visible.radius = this.wheelRadius; visible.angle = this._wheelAngles[i];
      visible.compression = compression; visible.compressionRatio = compression / this.suspensionTravel;
      visible.load = this._wheelLoads[i] / (this.mass * this.gravity * 0.5);
      visible.onGround = wheel.contact;
      visible.normalX = nx; visible.normalY = ny;
      visible.contactX = x - nx * this.wheelRadius; visible.contactY = y - ny * this.wheelRadius;
      visible.mountX = wheel.mountX; visible.mountY = wheel.mountY;
    }
    s.airHeight = s.onGround || s.bodyContact ? 0 : Math.max(0, clearance);
  }
}

export default GamePhysics;
