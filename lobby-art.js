import { GamePhysics, VEHICLE_TUNING } from './physics.js';
import { GameRenderer, vehicleSVG } from './renderer.js';
import { driverAppearance } from './driver-art.js';

// Paint directly into a static canvas. Serializing every thumbnail as PNG
// would stall input on phones and duplicate the artwork in the HTML.
const previews = new Map();
const MAX_PREVIEWS = 24;
const parked = new Map();
let cachedPixels = 0;

function parkedCar(vehicle, tires) {
  const key = vehicle + ':' + tires;
  if (!parked.has(key)) parked.set(key, new GamePhysics({ vehicle, map: 'meadow', parts: { tires } }).state);
  return parked.get(key);
}

function fallback(vehicle, appearance) {
  const holder = document.createElement('div');
  holder.innerHTML = vehicleSVG(vehicle, appearance);
  holder.firstElementChild.classList.add('lobby-vehicle-art');
  return holder.firstElementChild;
}

// Match each slot's landscape proportions and oversample slightly. Very large
// canvases scaled down to phone icons make narrow strokes shimmer or disappear.
function previewWidth(size, economy) {
  const extent = Math.min(window.innerHeight, window.innerWidth * .557) * (window.devicePixelRatio || 1);
  const fraction = size <= 240 ? .19 : size <= 480 ? .36 : size >= 900 ? .73 : .42;
  const limit = economy ? (size <= 240 ? 144 : size <= 480 ? 288 : 576) : size;
  return Math.min(limit, Math.max(96, Math.ceil(extent * fraction * 1.45 / 12) * 12));
}

/** Transparent, static race-quality vehicle art for the garage carousel. */
export function lobbyVehicleArt(vehicleId = 'jeep', style = {}, parts = {}, size = 720) {
  const vehicle = Object.prototype.hasOwnProperty.call(VEHICLE_TUNING, vehicleId) ? vehicleId : 'jeep';
  const appearance = {
    companion: ['dog', 'cat', 'fox'].includes(style.companion) ? style.companion : 'none',
    paint: /^#[\da-f]{6}$/i.test(style.paint || '') ? style.paint : undefined,
    rims: ['classic', 'sport', 'beadlock', 'steel'].includes(style.rims) ? style.rims : 'classic',
    decal: ['none', 'stripes', 'flames', 'number'].includes(style.decal) ? style.decal : 'none',
    ...(style.driver ? { driver: driverAppearance(style.driver) } : {}),
  };
  const tires = ['allterrain', 'road', 'mud', 'paddle', 'studded', 'rock', 'lunar', 'trail'].includes(parts.tires) ? parts.tires : 'allterrain';
  if (typeof document === 'undefined') return vehicleSVG(vehicle, appearance);
  const economy = ['lite', 'low'].includes(document.body.dataset.graphics);
  const width = previewWidth(size, economy);
  const quality = size <= 240 ? 'medium' : 'high';
  const identity = JSON.stringify([vehicle, appearance, tires]);
  const key = identity + ':' + width + ':' + quality;
  const existing = previews.get(key);
  if (existing) {
    previews.delete(key);
    previews.set(key, existing);
    if (!existing.canvas.isConnected) return existing.canvas;
    // The dock and seasonal cards may show the same vehicle simultaneously.
    const copy = existing.canvas.cloneNode(false);
    const brush = copy.getContext('2d');
    if (!brush) return fallback(vehicle, appearance);
    brush.drawImage(existing.canvas, 0, 0);
    return copy;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'lobby-vehicle-art';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = width;
  canvas.height = width * 7 / 12;
  const ctx = canvas.getContext('2d');
  if (!ctx) return fallback(vehicle, appearance);

  // The same car often appears in the large preview, cards and dock. Reuse
  // a larger image with the identical loadout and never upscale a thumbnail.
  let source;
  for (const entry of previews.values()) {
    if (entry.identity === identity && entry.canvas.width >= width && (!source || entry.canvas.width > source.width)) source = entry.canvas;
  }
  if (source) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, canvas.height);
  } else paintPreview(ctx, canvas, vehicle, tires, appearance, quality);

  previews.set(key, { canvas, identity });
  cachedPixels += canvas.width * canvas.height;
  const pixelBudget = economy ? 750000 : 2000000;
  while (previews.size > MAX_PREVIEWS || cachedPixels > pixelBudget) {
    const oldest = previews.keys().next().value, image = previews.get(oldest).canvas;
    cachedPixels -= image.width * image.height;
    previews.delete(oldest);
  }
  return canvas;
}

function paintPreview(ctx, canvas, vehicle, tires, appearance, quality) {
  const width = canvas.width;
  const car = parkedCar(vehicle, tires);
  const bottom = Math.min(...car.wheels.map(wheel => wheel.y - wheel.radius));
  const top = car.y + 1.95;
  const scale = Math.min(818 / 5.2, 483 / (top - bottom)) * width / 900;
  const baseline = canvas.height - 21 * width / 900;
  const renderer = Object.create(GameRenderer.prototype);
  Object.assign(renderer, {
    ctx,
    scale,
    quality,
    style: appearance,
    parts: { tires },
    project: (x, y) => ({
      x: canvas.width / 2 + (x - car.x) * scale,
      y: baseline - (y - bottom) * scale,
    }),
  });
  renderer.drawVehicle(car, vehicle, 0);
}
