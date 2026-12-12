import { GamePhysics, VEHICLE_TUNING } from './physics.js';
import { GameRenderer, vehicleSVG } from './renderer.js';
import { driverAppearance } from './driver-art.js';

// Reuse the actual race artwork without starting a renderer, animation loop or
// ResizeObserver. A small LRU keeps paint changes from retaining unlimited PNGs.
const previews = new Map();
const MAX_PREVIEWS = 32;

/** Transparent, static race-quality vehicle art for the garage carousel. */
export function lobbyVehicleArt(vehicleId = 'jeep', style = {}, parts = {}) {
  const vehicle = Object.hasOwn(VEHICLE_TUNING, vehicleId) ? vehicleId : 'jeep';
  const appearance = {
    paint: /^#[\da-f]{6}$/i.test(style.paint || '') ? style.paint : undefined,
    rims: ['classic', 'sport', 'beadlock', 'steel'].includes(style.rims) ? style.rims : 'classic',
    decal: ['none', 'stripes', 'flames', 'number'].includes(style.decal) ? style.decal : 'none',
    ...(style.driver ? { driver: driverAppearance(style.driver) } : {}),
  };
  const tires = ['allterrain', 'road', 'mud', 'paddle', 'studded', 'rock'].includes(parts.tires) ? parts.tires : 'allterrain';
  const key = JSON.stringify([vehicle, appearance, tires]);
  if (previews.has(key)) {
    const image = previews.get(key);
    previews.delete(key);
    previews.set(key, image);
    return image;
  }
  if (typeof document === 'undefined') return vehicleSVG(vehicle, appearance);

  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 525;
  const ctx = canvas.getContext('2d');
  if (!ctx) return vehicleSVG(vehicle, appearance);

  const car = new GamePhysics({ vehicle, map: 'meadow', parts: { tires } }).state;
  const bottom = Math.min(...car.wheels.map(wheel => wheel.y - wheel.radius));
  const top = car.y + 1.95;
  const scale = Math.min((canvas.width - 82) / 5.2, (canvas.height - 42) / (top - bottom));
  const baseline = canvas.height - 21;
  const renderer = Object.create(GameRenderer.prototype);
  Object.assign(renderer, {
    ctx,
    scale,
    quality: 'high',
    style: appearance,
    parts: { tires },
    project: (x, y) => ({
      x: canvas.width / 2 + (x - car.x) * scale,
      y: baseline - (y - bottom) * scale,
    }),
  });
  renderer.drawVehicle(car, vehicle, 0);

  const image = `<img class="lobby-vehicle-art" src="${canvas.toDataURL('image/png')}" width="600" height="350" alt="" aria-hidden="true" draggable="false" />`;
  previews.set(key, image);
  if (previews.size > MAX_PREVIEWS) previews.delete(previews.keys().next().value);
  return image;
}
