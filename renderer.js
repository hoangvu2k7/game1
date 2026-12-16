import { roundRect } from './app-platform.js';
import { terrainHeight, VEHICLE_TUNING, START_X, STREET_STRAIGHT, isPavedTrack } from './physics.js';
import { straightLandscape, streetLandscape } from './scenes.js';
import { RACE_NUMBER, factoryPaint } from './catalog.js';
import { drawAlternateBody, drawAlternateLayers, drawCabinDriver, trackSilhouette } from './vehicle-art.js';
import { drawJeepBody, drawJeepBodyLayer } from './jeep-art.js';
import { driverAppearance } from './driver-art.js';
import { drawWheelArt } from './wheel-art.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const crowdColors = ['#ffcf68', '#68bcd3', '#f17e67', '#428eaa', '#c1e4de', '#417492'];
const circuitFlags = ['#e94c3b', '#ffce4f', '#139da8'];
// The furthest ridge never drops below (0.54 + 0.18 * 0.78) of the screen.
const SKY_FRACTION = .7;
const spriteBytes = images => {
  let bytes = 0;
  for (const image of images.values()) bytes += image.width * image.height * 4;
  return bytes;
};
const QUALITY = Object.freeze({
  lite: { dpr: 1, pixels: 260000, vehicleSize: 256, terrainStep: 12, detailStep: 3.2, mountainStep: 18, treeStep: 104, particles: 20, tracks: 24, dustInterval: 0.22, burstScale: 0.3 },
  low: { dpr: 1, pixels: 480000, vehicleSize: 320, terrainStep: 10, detailStep: 2.1, mountainStep: 14, treeStep: 80, particles: 48, tracks: 72, dustInterval: 0.12, burstScale: 0.5 },
  medium: { dpr: 1.5, pixels: 1100000, vehicleSize: 416, terrainStep: 8, detailStep: 1.55, mountainStep: 10, treeStep: 64, particles: 96, tracks: 144, dustInterval: 0.08, burstScale: 0.75 },
  high: { dpr: 2.5, pixels: 3000000, vehicleSize: 512, terrainStep: 5, detailStep: 1, mountainStep: 6, treeStep: 43, particles: 220, tracks: 300, dustInterval: 0.045, burstScale: 1 },
});
const QUALITY_NAMES = Object.keys(QUALITY);
export const isGraphicsMode = mode => mode === 'auto' || Object.prototype.hasOwnProperty.call(QUALITY, mode);
// Include the Safari spare wheel, roof lamps and the truck's extended arches.
const BODY_BOUNDS = Object.freeze({ x: -2.5, y: -2, width: 5, height: 2.75 });
// Outlet in body artwork coordinates (x, y, optional angle from the rear).
const EXHAUST = {
  jeep: [-2.08, .48], buggy: [-1.98, -.68], truck: [-2.21, .32], rally: [-2.08, .28],
  monster: [-2.08, .28], crawler: [-1.92, .16], rover: [-1.92, .16], hotrod: [-1.92, .16],
  atv: [-1.65, 0], pickup: [-2.21, .32], supercar: [-2.08, .28], safari: [-2.08, .28],
  rallyvan: [-2.21, .32], snowcat: [-2.08, .28], tractor: [1.1, -1.55, 2.8],
  deserttruck: [-2.21, .32], speedster: [-2.08, .28], formula: [-2.12, .06],
  dirtbike: [-1.45, -.32, .24], ev: [-1.7, .25], amphibian: [-2.15, -.06],
  firetruck: [-2.21, .32], scuderia: [-2.14, .07], expedition: [-2.12, .29],
};
const TRACK_EXHAUST = [-2.23, .06];
const PET_SEATS = {
  jeep: [-1.04, -.65], buggy: [-1.07, -.49], truck: [-1.04, -.98], rally: [-.92, -1.02],
  monster: [-1.04, -1.04], crawler: [-1.19, -.51], rover: [-1.04, -.94], hotrod: [-1.09, -.73],
  atv: [-1.04, -.65], pickup: [-1.25, -.84], supercar: [-1.04, -.83], safari: [-.97, -1.28],
  rallyvan: [.31, -.98], snowcat: [-1.56, -1.1], tractor: [-1.48, -.69], deserttruck: [1.12, -.97],
  speedster: [-1.31, -.85], formula: [-1.73, -.42], dirtbike: [-1.03, -.76], ev: [-.85, -.94],
  amphibian: [-.78, -.88], firetruck: [1.52, -.95], scuderia: [-1.53, -.48], expedition: [-.78, -.85],
  tecnica: [-.82, -.8], sto: [-.82, -.8], revuelto: [-.83, -.79],
  urus: [-.73, -1.06], aventador: [-.8, -.81], countach: [-.81, -.8],
};
const MAX_BODY_SPRITES = 8;
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const tint = (hex, amount) => `rgb(${hex.match(/[\da-f]{2}/gi).map(value => {
  const channel = parseInt(value, 16);
  return Math.round(amount > 0 ? channel + (255 - channel) * amount : channel * (1 + amount));
}).join(',')})`;
// Exact critically damped spring, so camera recovery feels the same at any FPS.
function followSpring(position, velocity, target, frequency, dt) {
  const offset = position - target;
  const impulse = velocity + frequency * offset;
  const decay = Math.exp(-frequency * dt);
  return [target + (offset + impulse * dt) * decay, (velocity - frequency * impulse * dt) * decay];
}
const palettes = {
  meadow: { sky: '#def9ed', skyTop: '#6bd2ff', sun: '#fff1a6', far: '#a0d4cd', middle: '#69ba9c', near: '#428b70', trees: '#20634e', grass: '#86c337', edge: '#d4fa66', dirt: '#a46c43', strata: '#68432f', rock: '#916340', cloud: '#fffcf0' },
  desert: { sky: '#f0dcc0', skyTop: '#edcfac', sun: '#ffe7a5', far: '#e5bf96', middle: '#d3a27c', near: '#b97b5f', trees: '#90725b', grass: '#dbb16c', edge: '#f4d294', dirt: '#bf8b5e', strata: '#a87450', rock: '#a87554', cloud: '#fff1d7' },
  moon: { sky: '#263244', skyTop: '#172335', sun: '#ece9ca', far: '#3c4a60', middle: '#4c5b70', near: '#617080', trees: '#7a8790', grass: '#a2a8a4', edge: '#cbd0c5', dirt: '#7b858b', strata: '#626f79', rock: '#64707b', cloud: '#bfcbd1' },
  alpine: { sky: '#dce9ed', skyTop: '#b9d5e1', sun: '#f7edc5', far: '#bacfd9', middle: '#93b0bf', near: '#6f929f', trees: '#4e757b', grass: '#e3e9df', edge: '#fbfff6', dirt: '#809190', strata: '#687c7d', rock: '#a7b9b4', cloud: '#f6faf6' },
  volcano: { sky: '#805d57', skyTop: '#3b3c42', sun: '#eaa06e', far: '#755a58', middle: '#614e50', near: '#4c4948', trees: '#3f4440', grass: '#65554a', edge: '#df8a51', dirt: '#5e5750', strata: '#454a48', rock: '#a97151', cloud: '#c4a18b' },
  forest: { sky: '#d6e7ce', skyTop: '#7eaea2', sun: '#f6e0a2', far: '#a4bda0', middle: '#698f76', near: '#3a6755', trees: '#244e40', grass: '#80a35b', edge: '#b9d088', dirt: '#806c4c', strata: '#554b38', rock: '#84917a', cloud: '#e9efd4' },
  canyon: { sky: '#f2ccaf', skyTop: '#c69492', sun: '#ffe3a1', far: '#d9a185', middle: '#ba7862', near: '#905442', trees: '#6a7050', grass: '#ad874e', edge: '#f0c189', dirt: '#b67450', strata: '#774b3d', rock: '#cb966e', cloud: '#ffe6ca' },
  coast: { sky: '#d8eff0', skyTop: '#8bc5da', sun: '#fff0ba', far: '#96c9d1', middle: '#64aebc', near: '#3a899b', trees: '#437d62', grass: '#b1be7b', edge: '#f2dfaa', dirt: '#c0aa7d', strata: '#8d8064', rock: '#9ca79b', cloud: '#f5fae9' },
  street: { sky: '#ffb578', skyTop: '#534998', sun: '#ffe392', far: '#b36c90', middle: '#66548b', near: '#363659', edge: '#ffe4ae', dirt: '#343952', rock: '#8c93b3', cloud: '#ffd3ac' },
  straight: { sky: '#ddf7f5', skyTop: '#46afe8', sun: '#ffefa0', far: '#85c2d5', middle: '#4f96ad', near: '#347683', dirt: '#414e61', rock: '#9baabb', cloud: '#ffffff' },
};
const winterPalette = {
  ...palettes.alpine, skyTop: '#201944', sky: '#ad697e', sun: '#ffeba1',
  far: '#765980', middle: '#433e6a', near: '#28486a', trees: '#173e53',
  grass: '#83c8db', edge: '#edfff6', dirt: '#426e8b', strata: '#224260', rock: '#182e4c',
};
export const vehicleColors = { ...factoryPaint, rally: '#cd6154', monster: '#8da352', crawler: '#bc8b54', rover: '#c9d5ca', hotrod: '#a86b9f' };

function rounded(ctx, x, y, w, h, r = 6) {
  ctx.beginPath(); roundRect(ctx, x, y, w, h, r);
}

// Calculate the lower normal once for every grass band on this section of road.
export function setRoadNormals(points) {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i ? i - 1 : i], b = points[i + 1 < n ? i + 1 : i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const inv = 1 / (Math.sqrt(dx * dx + dy * dy) || 1);
    points[i].nx = -dy * inv; points[i].ny = dx * inv;
  }
}

// Local coordinates keep the same portrait in the workshop and on the car.
export function drawCompanion(c, id) {
  const ink = '#201f2e', cream = '#fff1ce';
  const coat = id === 'dog' ? '#e69942' : id === 'cat' ? '#899aaf' : '#e2f3ff';
  const oval = (x, y, w, h, fill, outline = true, angle = 0) => {
    c.beginPath(); c.ellipse(x, y, w, h, angle, 0, TAU);
    c.fillStyle = fill; c.fill();
    if (outline) { c.strokeStyle = ink; c.stroke(); }
  };
  c.save(); c.lineWidth = 5; c.lineJoin = 'round';
  if (id !== 'dog') {
    for (const side of [-1, 1]) {
      c.beginPath(); c.moveTo(side * 45, 0); c.lineTo(side * 44, -54); c.lineTo(side * 5, -31); c.closePath();
      c.fillStyle = coat; c.fill(); c.strokeStyle = ink; c.stroke();
      c.beginPath(); c.moveTo(side * 37, -19); c.lineTo(side * 38, -42); c.lineTo(side * 19, -28); c.fillStyle = '#f69a94'; c.fill();
    }
  }
  oval(0, 39, 31, 21, '#d43242'); oval(0, 1, 49, 42, coat);
  if (id === 'dog') {
    oval(-43, -13, 15, 30, '#7c4731', true, .37); oval(43, -13, 15, 30, '#7c4731', true, -.37);
    oval(-15, -7, 14, 17, '#fff1ce', false);
  }
  oval(0, 19, 29, 17, cream, false);
  for (const side of [-1,1]) {
    oval(side * 17, -4, 5, 8, ink, false); oval(side * 17 - 1, -7, 2, 2, '#fff', false);
    oval(side * 29, 48, 11, 8, cream);
  }
  oval(0, 10, 8, 5, ink, false);
  c.beginPath(); c.moveTo(-13, 20); c.quadraticCurveTo(-6, 27, 0, 17); c.quadraticCurveTo(6, 27, 13, 20);
  c.lineWidth = 3; c.stroke(); c.restore();
}

export class GameRenderer {
  constructor(canvas, mode = 'auto', vehicleCanvas = null) {
    if (!isGraphicsMode(mode)) throw new RangeError('Unknown graphics quality');
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.vehicleCanvas = vehicleCanvas;
    this.vehicleCtx = vehicleCanvas?.getContext('2d');
    this.vehicleLayer = null;
    this.vehicleLayerChecked = false;
    this.reduceVehicleDetail = false;
    this.width = 0; this.height = 0; this.cameraX = 0; this.cameraY = 0;
    this.scale = 40; this.initialized = false; this.shake = 0;
    this.particles = []; this.floaters = []; this.lastDust = 0;
    this.tracks = []; this.lastContacts = [null, null]; this.lastLandingId = 0;
    this.landingContacts = [false, false];
    this.cameraVelocityX = 0; this.cameraVelocityY = 0; this.zoom = 1;
    this.cameraTargetId = null;
    this.impactOffset = 0; this.impactVelocity = 0;
    this.dustSprites = new Map();
    this.pickupSprites = new Map(); this.wheelSprites = new Map();
    this.bodySprites = new Map(); this.bodySpriteBytes = 0;
    this.terrainSamples = new Float64Array(2048);
    this.terrainSampleKeys = new Float64Array(2048).fill(NaN);
    this.terrainPoints = [];
    this.ridgePoints = [];
    this.terrainCacheMap = null; this.terrainCacheDifficulty = null;
    this.background = null; this.backgroundMap = null;
    this.mountainLayers = [];
    this.qualityMode = mode;
    const hardware = globalThis.navigator || {};
    const smallDevice = hardware.userAgentData?.mobile || /Android|iPhone|iPad/i.test(hardware.userAgent || '');
    this.initialQuality = hardware.hardwareConcurrency <= 1 || hardware.deviceMemory <= 1 ? 'lite'
      : hardware.hardwareConcurrency <= 2 || hardware.deviceMemory <= 2 ? 'low'
      : hardware.hardwareConcurrency <= 4 || hardware.deviceMemory <= 4 || smallDevice ? 'medium' : 'high';
    this.quality = mode === 'auto' ? this.initialQuality : mode;
    this.detail = QUALITY[this.quality];
    this.renderMs = 0; this.frameMs = 16.67; this.presentationMs = 0; this.performanceSamples = 0;
    this.slowTime = 0; this.fastTime = 0; this.qualityCooldown = 3;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const previousWidth = this.width, previousHeight = this.height, previousDpr = this.dpr;
    this.width = rect.width; this.height = rect.height;
    const previousScreenDpr = this.screenDpr;
    this.screenDpr = window.devicePixelRatio || 1;
    this.dpr = Math.min(this.screenDpr, this.detail.dpr,
      Math.sqrt(this.detail.pixels / Math.max(1, rect.width * rect.height)));
    const width = Math.max(1, Math.round(rect.width * this.dpr));
    const height = Math.max(1, Math.round(rect.height * this.dpr));
    // Reassigning a canvas dimension destroys its backing store and drawing state.
    const backingChanged = this.canvas.width !== width || this.canvas.height !== height;
    if (backingChanged) {
      this.canvas.width = width; this.canvas.height = height;
    }
    const skyHeight = Math.ceil(height * SKY_FRACTION);
    if (this.background && (this.background.width !== width || this.background.height !== skyHeight)) {
      this.background.width = width; this.background.height = skyHeight;
    }
    if (backingChanged || previousWidth !== this.width || previousHeight !== this.height || previousDpr !== this.dpr || previousScreenDpr !== this.screenDpr) {
      this.clearVehicleLayer();
      this.backgroundMap = null;
      this.mountainLayers.length = 0;
      this.onInvalidate?.();
    }
  }

  setQuality(mode = 'auto') {
    if (!isGraphicsMode(mode)) throw new RangeError('Unknown graphics quality');
    this.qualityMode = mode;
    this.pendingQuality = null;
    if (this.reduceVehicleDetail) {
      this.reduceVehicleDetail = false;
      this.clearVehicleLayer();
    }
    this._applyQuality(mode === 'auto' ? this.initialQuality : mode);
    this.slowTime = 0; this.fastTime = 0; this.qualityCooldown = 3; this.performanceSamples = 0;
    return this.getPerformanceStats();
  }

  _applyQuality(tier) {
    if (tier === this.quality) return;
    this.quality = tier; this.detail = QUALITY[tier];
    this.clearVehicleLayer();
    this.backgroundMap = null;
    this.mountainLayers.length = 0;
    this.performanceSamples = 0;
    this.bodySprites.clear(); this.bodySpriteBytes = 0;
    this.pickupSprites.clear(); this.wheelSprites.clear(); this.dustSprites.clear(); this.groundTile = null;
    this.resize();
    if (this.particles.length > this.detail.particles) this.particles.splice(0, this.particles.length - this.detail.particles);
    if (this.tracks.length > this.detail.tracks) this.tracks.splice(0, this.tracks.length - this.detail.tracks);
  }

  get economy() { return this.quality === 'lite' || this.quality === 'low'; }

  getPerformanceStats() {
    const vehiclePixels = this.vehicleLayer ? this.vehicleCanvas.width * this.vehicleCanvas.height : 0;
    const mountainBytes = this.mountainLayers.reduce((sum, layer) => sum + layer.canvas.width * layer.canvas.height * 4, 0);
    const groundBytes = this.groundTile ? this.groundTile.canvas.width * this.groundTile.canvas.height * 4 : 0;
    const accessoryBytes = spriteBytes(this.dustSprites) + spriteBytes(this.wheelSprites) + spriteBytes(this.pickupSprites) + groundBytes;
    return { mode: this.qualityMode, tier: this.quality, renderMs: Number(this.renderMs.toFixed(2)),
      targetFps: this.quality === 'high' ? 60 : 30, presentationMs: Number(this.presentationMs.toFixed(2)),
      frameMs: Number(this.frameMs.toFixed(2)), dpr: Number(this.dpr.toFixed(2)),
      pixels: this.canvas.width * this.canvas.height,
      vehiclePixels, vehicleDpr: Number((this.vehicleLayer?.density || this.dpr).toFixed(2)),
      canvasBytes: 4 * (this.canvas.width * this.canvas.height + vehiclePixels + (this.background ? this.background.width * this.background.height : 0)) + this.bodySpriteBytes + mountainBytes + accessoryBytes,
      mountainBytes, accessoryBytes, groundBytes,
      bodySpriteBytes: this.bodySpriteBytes,
      particles: this.particles.length, tracks: this.tracks.length };
  }

  _recordPerformance(renderMs, displayDt, active, dt = displayDt) {
    if (!active || dt <= 0 || dt > 0.12 || document.hidden) return;
    // Account for skipped display callbacks in the real time between drawings.
    // A healthy 30 FPS presentation is allowed to take twice as long as 60 FPS.
    const elapsed = Math.min(dt, 0.08);
    const ease = this.performanceSamples++ ? 1 - Math.exp(-elapsed * 2) : 1;
    this.renderMs += (renderMs - this.renderMs) * ease;
    this.frameMs += (displayDt * 1000 - this.frameMs) * ease;
    this.presentationMs += (dt * 1000 - this.presentationMs) * ease;
    if (this.qualityMode !== 'auto' || this.pendingQuality) return;
    this.qualityCooldown = Math.max(0, this.qualityCooldown - elapsed);
    const high = this.quality === 'high';
    const slow = this.renderMs > (high ? 11 : 22) || this.presentationMs > (high ? 22 : 41);
    this.slowTime = slow ? this.slowTime + elapsed : Math.max(0, this.slowTime - elapsed * 2);
    const canPromote = this.quality === 'medium' ? this.renderMs < 4 && this.frameMs < 18.5 : this.renderMs < 9;
    this.fastTime = canPromote && this.presentationMs < 36 ? this.fastTime + elapsed : 0;
    const index = QUALITY_NAMES.indexOf(this.quality);
    if (!this.qualityCooldown && this.slowTime > 1.5 && index > 0) {
      this.pendingQuality = QUALITY_NAMES[index - 1];
      this.qualityCooldown = 6; this.slowTime = 0; this.fastTime = 0;
    } else if (!this.qualityCooldown && this.slowTime > 1.5 && index === 0 && this.vehicleLayer) {
      // When even the lowest tier struggles, draw the car on the road canvas.
      // Swap on the next frame so a fully drawn car never disappears.
      this.reduceVehicleDetail = true;
      this.qualityCooldown = 6; this.slowTime = 0; this.fastTime = 0;
    } else if (!this.qualityCooldown && this.fastTime > 18 && index < QUALITY_NAMES.indexOf(this.initialQuality)) {
      this.reduceVehicleDetail = false;
      this.pendingQuality = QUALITY_NAMES[index + 1];
      this.qualityCooldown = 10; this.slowTime = 0; this.fastTime = 0;
    }
  }

  roadHeight(x, map = this.map, difficulty = this.difficulty) {
    if (map !== this.terrainCacheMap || difficulty !== this.terrainCacheDifficulty) {
      this.terrainSampleKeys.fill(NaN);
      this.terrainCacheMap = map; this.terrainCacheDifficulty = difficulty;
    }
    // Visual-only interpolation at 10 cm. Collision physics always queries the exact road.
    const position = x * 10, index = Math.floor(position), fraction = position - index;
    const a = ((index % 2048) + 2048) % 2048, b = (a + 1) % 2048;
    if (this.terrainSampleKeys[a] !== index) {
      this.terrainSamples[a] = terrainHeight(index / 10, map, difficulty); this.terrainSampleKeys[a] = index;
    }
    if (this.terrainSampleKeys[b] !== index + 1) {
      this.terrainSamples[b] = terrainHeight((index + 1) / 10, map, difficulty); this.terrainSampleKeys[b] = index + 1;
    }
    return this.terrainSamples[a] + (this.terrainSamples[b] - this.terrainSamples[a]) * fraction;
  }

  slope(x, map = this.map, difficulty = this.difficulty) {
    return (this.roadHeight(x + 0.08, map, difficulty) - this.roadHeight(x - 0.08, map, difficulty)) / 0.16;
  }

  reset() {
    this.clearVehicleLayer();
    this.initialized = false; this.particles.length = 0; this.floaters.length = 0;
    this.tracks.length = 0; this.lastContacts = [null, null]; this.lastLandingId = 0;
    this.landingContacts = [false, false];
    this.cameraVelocityX = 0; this.cameraVelocityY = 0; this.zoom = 1;
    this.impactOffset = 0; this.impactVelocity = 0; this.lastDust = 0; this.shake = 0;
    this.cameraTargetId = null;
    this.onInvalidate?.();
  }

  project(x, y) {
    return { x: (x - this.cameraX) * this.scale, y: this.height * 0.66 - (y - this.cameraY) * this.scale };
  }

  burst(x, y, color = '#f4c55b', count = 12) {
    count = Math.max(2, Math.round(count * this.detail.burstScale));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const velocity = 1.3 + Math.random() * 4;
      this.particles.push({ x, y, vx: Math.cos(a) * velocity, vy: Math.sin(a) * velocity + 2, age: 0, life: 0.5 + Math.random() * 0.6, size: 0.035 + Math.random() * 0.08, color });
    }
    if (this.particles.length > this.detail.particles) this.particles.splice(0, this.particles.length - this.detail.particles);
  }

  floating(x, y, text, color = '#fff5d4') {
    this.floaters.push({ x, y, text, color, age: 0 });
  }

  updateDrivingEffects(car, map, dt, gas, exhaust) {
    const dustColor = map === 'alpine' ? '#e4efee' : map === 'moon' ? '#a7b1b6' : isPavedTrack(map) ? '#bcc4d2' : this.palette.dirt;
    const gravity = map === 'moon' ? 2.2 : 7;
    if (car.landingId > this.lastLandingId) {
      this.lastLandingId = car.landingId;
      const strength = clamp((car.landingImpact || 0) / 10, 0, 1.6);
      if (!this.reducedMotion) this.impactVelocity += clamp(strength * 5, 0, 7);
      this.landingContacts = [false, false];
    }
    // A tilted landing can touch one axle before the other. Emit each plume
    // from the road only when that tyre actually arrives.
    if (car.landingId > 0 && car.time - car.landingTime < 0.3) {
      const strength = clamp((car.landingImpact || 0) / 10, 0, 1.6);
      for (const [index, wheel] of car.wheels.entries()) {
        if (!wheel.onGround || this.landingContacts[index]) continue;
        this.landingContacts[index] = true;
        const x = wheel.contactX ?? wheel.x;
        const y = this.roadHeight(x, map, this.difficulty);
        const slope = this.slope(x, map, this.difficulty), normal = Math.hypot(1, slope);
        const nx = -slope / normal, ny = 1 / normal;
        const count = Math.round((6 + strength * 10) * this.detail.burstScale);
        for (let i = 0; i < count; i++) {
          const spread = (Math.random() - 0.5) * (2 + strength * 5);
          const lift = (0.4 + Math.random() * 1.8) * (0.5 + strength);
          const grit = i % 3 === 0;
          this.particles.push({ x, y: y + 0.035, vx: ny * spread + nx * lift + car.vx * 0.08,
            vy: -nx * spread + ny * lift, age: 0, life: grit ? 0.35 + Math.random() * 0.4 : 0.6 + Math.random() * 0.5,
            size: grit ? 0.025 + Math.random() * 0.035 : 0.08 + Math.random() * 0.13,
            color: grit ? this.palette.rock : dustColor, dust: !grit, gravity: grit ? gravity : gravity * 0.09 });
        }
      }
    }
    this.lastDust += dt;
    const emit = this.lastDust >= this.detail.dustInterval;
    if (emit) this.lastDust %= this.detail.dustInterval;
    for (const [i, wheel] of car.wheels.entries()) {
      if (!wheel.onGround || car.crashed) { this.lastContacts[i] = null; continue; }
      const x = wheel.contactX ?? wheel.x;
      const y = wheel.contactY ?? this.roadHeight(x, map, this.difficulty);
      const previous = this.lastContacts[i];
      if (previous && Math.abs(x - previous.x) > (this.economy ? 0.26 : 0.13)) {
        if (Math.abs(x - previous.x) < 2) this.tracks.push({ x1: previous.x, y1: previous.y, x2: x, y2: y,
          age: 0, load: clamp(wheel.load ?? 1, 0.35, 2.2) });
        this.lastContacts[i] = { x, y };
      } else if (!previous) this.lastContacts[i] = { x, y };
      if (!emit || car.speed < 2 || isPavedTrack(map) && !this.boosting) continue;
      const slope = this.slope(x, map, this.difficulty), normal = Math.hypot(1, slope);
      const scatter = -car.vx * 0.12 - Math.sign(car.vx) * Math.random();
      const lift = 0.4 + Math.random() * 0.6;
      this.particles.push({ x, y: y + 0.05, vx: scatter / normal - slope / normal * lift,
        vy: slope / normal * scatter + lift / normal, age: 0, life: 0.55 + Math.random() * 0.25,
        size: 0.055 + Math.random() * 0.09, color: dustColor, dust: true, gravity: gravity * 0.06 });
    }
    if (emit && gas && car.speed > 3) {
      const c = Math.cos(car.angle), sn = Math.sin(car.angle);
      const [dx, dy, tilt = 0] = exhaust;
      const x = car.x + dx * c + dy * sn, y = car.y + dx * sn - dy * c;
      const ax = Math.cos(car.angle - tilt), ay = Math.sin(car.angle - tilt);
      this.particles.push({ x, y,
        vx: car.vx * 0.25 - 1.6 * ax, vy: 0.3 - 1.6 * ay, age: 0, life: 0.4,
        size: 0.055, color: '#d7ded4', dust: true, gravity: -0.4 });
      if (this.boosting) for (let i = 0; i < 2; i++) this.particles.push({
        x, y, vx: car.vx * 0.2 - (5 + Math.random() * 3) * ax, vy: -(5 + Math.random() * 3) * ay,
        age: 0, life: 0.16 + Math.random() * 0.1, size: 0.07 + Math.random() * 0.1,
        color: i ? '#f7d28a' : '#a3e5ef', gravity: 0 });
    }
    if (this.tracks.length > this.detail.tracks) this.tracks.splice(0, this.tracks.length - this.detail.tracks);
    if (this.particles.length > this.detail.particles) this.particles.splice(0, this.particles.length - this.detail.particles);
  }

  drawBackfire(car, [x, y, tilt = 0], { strength, progress: t }) {
    const c = this.ctx, p = this.project(car.x, car.y);
    const power = strength * (this.reducedMotion ? .7 : 1);
    // Short ignition, a widening jet, then a rapidly receding tail.
    const pulse = Math.min(.68 + t * 2, 1, (1 - t) * 1.35);
    const flicker = this.reducedMotion ? 0 : Math.sin(22 * t + strength * 9);
    const jet = power ** 1.4;
    const length = (.7 + 2.05 * jet) * pulse * (1 + .06 * flicker);
    c.save(); c.translate(p.x, p.y); c.rotate(-car.angle); c.scale(this.scale, this.scale);
    c.translate(x, y); c.rotate(tilt);
    c.globalAlpha = Math.min(1, (1 - t) * 2);
    if (!this.economy && !this.reducedMotion) {
      const glowRadius = Math.max(.6, length * .6), glowX = -length * .4;
      const glow = c.createRadialGradient(glowX, 0, 0, glowX, 0, glowRadius);
      glow.addColorStop(0, '#fff9b4cf'); glow.addColorStop(.45, '#ff790073'); glow.addColorStop(1, '#ff420000');
      c.fillStyle = glow; c.fillRect(glowX - glowRadius, -glowRadius, glowRadius * 2, glowRadius * 2);
      c.lineCap = 'round'; c.lineWidth = .038;
      for (let i = 0; i < 5; i++) {
        const dx = -power * (.65 + i * .13 + t * (1.6 + .25 * i));
        const dy = (i % 2 ? -1 : 1) * (.04 + .045 * i) * (1 + 2 * t);
        c.strokeStyle = i % 2 ? '#fff49b' : '#ff9e27';
        c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx + .13 * power, dy * .9); c.stroke();
      }
    }
    c.scale(length, (.13 + .35 * jet) * Math.sqrt(pulse));
    const fire = c.createLinearGradient(0, 0, -1, 0);
    fire.addColorStop(0, '#fffad3'); fire.addColorStop(.28, '#ffbe1e');
    fire.addColorStop(.62, '#ff6221'); fire.addColorStop(1, '#ee3016');
    c.fillStyle = fire;
    c.beginPath(); c.moveTo(.04, -.18);
    c.bezierCurveTo(-.27, -.3, -.29, -1, -.75, -.77 + .18 * flicker);
    c.lineTo(-.56, -.4); c.lineTo(-1, .17 * flicker); c.lineTo(-.61, .28);
    c.lineTo(-.79, .64); c.bezierCurveTo(-.33, .49, -.44, .97, .04, .18); c.fill();
    c.fillStyle = '#fff287';
    c.beginPath(); c.moveTo(0, -.16); c.lineTo(-.51, -.57); c.lineTo(-.37, -.21);
    c.lineTo(-.73, .12 * flicker); c.quadraticCurveTo(-.35, .68, 0, .16); c.fill();
    c.fillStyle = '#fffef1';
    c.beginPath(); c.moveTo(0, -.17); c.quadraticCurveTo(-.26, -.35, -.47, .03);
    c.quadraticCurveTo(-.2, .31, 0, .17); c.fill();
    c.restore();
  }

  drawTracks(dt) {
    const c = this.ctx;
    c.save(); c.lineCap = 'round'; c.strokeStyle = '#283b36';
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      const track = this.tracks[i]; track.age += dt;
      if (track.age > 7 || track.x2 < this.cameraX - 5) { this.tracks.splice(i, 1); continue; }
      const a = this.project(track.x1, track.y1), b = this.project(track.x2, track.y2);
      c.globalAlpha = (1 - track.age / 7) * 0.17 * track.load;
      c.lineWidth = this.scale * 0.055;
      c.beginPath(); c.moveTo(a.x, a.y + 1); c.lineTo(b.x, b.y + 1); c.stroke();
    }
    c.restore();
  }

  render(options) {
    if (options.visible === false) return;
    if (this.pendingQuality) { this._applyQuality(this.pendingQuality); this.pendingQuality = null; }
    if (!this.width || !this.height) return;
    const renderStarted = performance.now();
    const { state, map = 'meadow', vehicle = 'jeep', mode = 'home', time = 0, dt = 1 / 60, displayDt = dt, pickups = [], gas = false, opponents = [] } = options;
    const cameraTargetId = options.cameraTargetId ?? null;
    if (cameraTargetId !== this.cameraTargetId) {
      // Spectators can switch between cars hundreds of metres apart. Start the
      // camera at the new car and discard contacts from the previous vehicle.
      this.reset();
      this.cameraTargetId = cameraTargetId;
      this.lastLandingId = state?.landingId || 0;
      this.landingContacts = [true, true];
    }
    const c = this.ctx, w = this.width, h = this.height;
    const home = mode === 'home';
    const effectDt = mode === 'playing' || mode === 'ending' || home ? clamp(dt, 0, 0.05) : 0;
    this.difficulty = options.difficulty || 'hard';
    this.map = map;
    this.style = options.style || {};
    this.parts = options.parts || {};
    this.boosting = Boolean(options.boost || state?.boosting);
    const zoomTarget = home || this.reducedMotion ? 1 : 1 - clamp(Math.abs(state.vx) / 160 + (state.airHeight || 0) / 65, 0, 0.14);
    this.zoom += (zoomTarget - this.zoom) * (1 - Math.exp(-effectDt * 2.3));
    this.scale = home ? Math.min(clamp(w / 23, 28, 53), h / 7.8) : Math.min(clamp(w / 26, 26, 58), h / 9.5) * this.zoom;
    let car = state;
    if (home) {
      this.cameraX = 27;
      const x = this.cameraX + w * (w < 650 ? 0.72 : 0.75) / this.scale;
      const tuning = VEHICLE_TUNING[vehicle] || VEHICLE_TUNING.jeep;
      const axleDrop = tuning.drop;
      const radius = tuning.radius;
      let angle = Math.atan(this.slope(x, map, this.difficulty));
      const restingWheels = () => [-1, 1].map(side => {
        const wx = x + side * tuning.wheelbase / 2 * Math.cos(angle) + axleDrop * Math.sin(angle);
        const slope = this.slope(wx, map, this.difficulty);
        const ny = 1 / Math.hypot(1, slope);
        return { x: wx, y: this.roadHeight(wx, map, this.difficulty) + radius / ny, nx: -slope * ny, ny };
      });
      // The showroom pose rests on both tyres, including at the crest of a hill.
      for (let i = 0; i < 3; i++) {
        const wheels = restingWheels();
        angle = Math.atan2(wheels[1].y - wheels[0].y, wheels[1].x - wheels[0].x);
      }
      const wheelPositions = restingWheels();
      const y = (wheelPositions[0].y + wheelPositions[1].y) / 2 + axleDrop * Math.cos(angle) - 0.05;
      this.cameraY = y - (h * 0.035) / this.scale;
      car = {
        x, y: y + Math.sin(time * 1.8) * 0.012, angle,
        wheelbase: tuning.wheelbase, wheelRadius: radius,
        wheels: [], speed: 0, vx: 0, onGround: true,
      };
      car.wheels = wheelPositions.map(wheel => ({
        x: wheel.x, y: wheel.y, radius, angle: 0, onGround: true, load: 1,
        normalX: wheel.nx, normalY: wheel.ny,
        contactX: wheel.x - wheel.nx * radius, contactY: wheel.y - wheel.ny * radius,
      }));
    } else {
      const lookAhead = this.reducedMotion ? 0 : clamp(state.vx * 0.07, -0.8, 1.6);
      const targetX = state.x + lookAhead - w * (w < 650 ? 0.33 : 0.27) / this.scale;
      const roadY = (this.roadHeight(state.x + 2, map, this.difficulty) + this.roadHeight(state.x + 5, map, this.difficulty)) * 0.5;
      const targetY = state.y + clamp((roadY + 1.2 - state.y) * .22, -1.35, .85)
        + clamp((state.vy || 0) * .085, -.9, .9) - h * .115 / this.scale;
      if (!this.initialized) { this.cameraX = targetX; this.cameraY = targetY; this.initialized = true; }
      [this.cameraX, this.cameraVelocityX] = followSpring(this.cameraX, this.cameraVelocityX, targetX, 11, effectDt);
      // A spring trails a moving target by several car lengths at 300+ km/h.
      // Keep at least half the screen ahead, including during a Nitro burst.
      this.cameraX = Math.max(this.cameraX, state.x - w * .48 / this.scale);
      [this.cameraY, this.cameraVelocityY] = followSpring(this.cameraY, this.cameraVelocityY, targetY, 7.5, effectDt);
      // Keep the wheels above the instruments on fast drops and leave room
      // for the driver's head below the HUD at the crest of a jump.
      this.cameraY = clamp(this.cameraY, state.y - h * .32 / this.scale, state.y - h * .035 / this.scale);
    }
    // Use the actual integer backing dimensions to avoid a fractional gap or
    // an extra resampling pass at the edges of a high-density screen.
    c.setTransform(this.canvas ? this.canvas.width / w : this.dpr, 0, 0, this.canvas ? this.canvas.height / h : this.dpr, 0, 0);
    const winter = Boolean(options.winter);
    if (winter !== this.winter) { this.backgroundMap = null; this.winter = winter; }
    this.palette = winter ? winterPalette : palettes[map] || palettes.meadow;
    const exhaust = EXHAUST[vehicle] || TRACK_EXHAUST;
    if (!home && effectDt > 0) this.updateDrivingEffects(car, map, effectDt, gas, exhaust);
    [this.impactOffset, this.impactVelocity] = followSpring(this.impactOffset, this.impactVelocity, 0, 15, effectDt);
    c.save();
    this.drawBackground(map, time);
    let shakeX = 0, shakeY = this.reducedMotion ? 0 : this.impactOffset * this.scale;
    if (this.shake > 0.01 && !this.reducedMotion) {
      const phase = (car.time || 0) * 91;
      shakeX = Math.sin(phase) * this.shake * .5;
      shakeY += Math.sin(phase * 1.73) * this.shake * .5;
    }
    if (shakeX || shakeY) c.translate(shakeX, shakeY);
    this.shake *= Math.exp(-effectDt * 9);
    this.drawScenery(map, home);
    this.drawTerrain(map);
    this.drawTracks(effectDt);
    this.drawMilestones(map, home, state?.startX, options.finishDistance);
    if (!home) this.drawFinishLine(options.finishDistance, state.startX);
    if (!home) this.drawPickups(pickups, time, options.coinMultiplier);
    else this.drawHomeCoins(car, time, map);
    this.drawShadows(car, map);
    // The high-DPI vehicle layer is too narrow for a long flame. Draw it
    // behind the camera car on the main canvas, using the same pose.
    if (options.backfire && mode === 'playing') this.drawBackfire(car, exhaust, options.backfire);
    if (home || cameraTargetId || opponents.length || this.reduceVehicleDetail) this.clearVehicleLayer();
    else if (this.vehicleCtx && !this.vehicleLayerChecked) this.setupVehicleLayer();
    if (this.vehicleLayer) this.drawPlayerLayer(car, vehicle, time, shakeX, shakeY);
    else this.drawVehicle(car, vehicle, time);
    if (!home && opponents.length) {
      const ownStyle = this.style, ownParts = this.parts;
      for (const opponent of opponents) {
        if (!opponent?.state || !Number.isFinite(opponent.state.x)) continue;
        if (!this.isVehicleVisible(opponent.state)) continue;
        this.style = opponent.style || { paint: '#65b9d2' };
        this.parts = opponent.parts || ownParts;
        c.save(); c.globalAlpha = opponent.status === 'crashed' ? 0.42 : 0.78;
        this.drawShadows(opponent.state, map);
        this.drawVehicle(opponent.state, Object.prototype.hasOwnProperty.call(VEHICLE_TUNING, opponent.vehicle) ? opponent.vehicle : 'jeep', time);
        c.restore();
      }
      this.style = ownStyle; this.parts = ownParts;
    }
    this.drawParticles(effectDt);
    if (!home && (options.playerLabel || opponents.length)) {
      this.drawPlayerLabels([
        { state: car, name: options.playerLabel, style: this.style, self: options.playerIsSelf !== false },
        ...opponents,
      ]);
    }
    if (home) this.drawHomeForeground(map, time);
    // A soft edge vignette keeps the scene legible without flattening the artwork.
    if (!this.economy) {
      const shade = c.createLinearGradient(0, h - 65, 0, h);
      shade.addColorStop(0, 'rgba(19,44,34,0)'); shade.addColorStop(1, map === 'moon' ? 'rgba(10,20,35,.28)' : 'rgba(34,49,30,.18)');
      c.fillStyle = shade; c.fillRect(0, h - 65, w, 65);
    }
    c.restore();
    this._recordPerformance(performance.now() - renderStarted, displayDt, mode === 'playing', dt);
  }

  drawBackground(map, time) {
    const c = this.ctx;
    if (!this.background || this.backgroundMap !== map) {
      if (!this.background) {
        this.background = document.createElement('canvas');
        this.background.width = this.canvas.width;
        this.background.height = Math.ceil(this.canvas.height * SKY_FRACTION);
      }
      const backgroundContext = this.background.getContext('2d', { alpha: false });
      backgroundContext.setTransform(this.canvas.width / this.width, 0, 0, this.canvas.height / this.height, 0, 0);
      this.ctx = backgroundContext;
      try { this.drawSky(map); }
      finally { this.ctx = c; }
      this.backgroundMap = map;
      this.mountainLayers.length = 0;
    }
    c.drawImage(this.background, 0, 0, this.width, this.background.height * this.height / this.canvas.height);
    this.drawAtmosphere(map, this.reducedMotion ? 0 : time);
    this.drawMountains(map);
  }

  drawSky(map) {
    const c = this.ctx, w = this.width, h = this.height, p = this.palette;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, p.skyTop);
    if (map === 'street') { g.addColorStop(.23, '#ca7199'); g.addColorStop(.44, '#ff9b78'); g.addColorStop(.6, '#ffce87'); }
    g.addColorStop(0.8, p.sky);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const sunX = w * 0.78, sunY = h * 0.22;
    const halo = c.createRadialGradient(sunX, sunY, h * 0.025, sunX, sunY, h * 0.66);
    halo.addColorStop(0, map === 'moon' ? '#c6d3df25' : '#ffe8ac8a');
    halo.addColorStop(0.3, map === 'moon' ? '#b5cad518' : '#ffedbb45');
    halo.addColorStop(1, '#fff0cc00');
    c.fillStyle = halo; c.fillRect(0, 0, w, h);
    if (map === 'street') {
      c.fillStyle = '#fff1aa'; c.beginPath(); c.arc(sunX, h * .29, h * .109, 0, TAU); c.fill();
      c.fillStyle = '#ffca8999';
      for (let i = 0; i < 6; i++) c.fillRect(sunX - h * .11, h * (.29 + i * .018), h * .22, h * (.002 + i * .0012));
      c.fillStyle = '#ffd7b740';
      for (let i = 0; i < 17; i++) {
        const x = (i * 97.6 % 113 - 13) * w / 100, y = h * (.1 + (i * 61 % 31) / 100);
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * .19, y); c.lineTo(x + w * .09, y + h * .007); c.lineTo(x - w * .04, y + h * .006); c.fill();
      }
      return;
    }
    if (!this.winter && map !== 'moon' && map !== 'volcano') {
      c.save();
      const rays = c.createLinearGradient(sunX, sunY, sunX - h * 0.6, h);
      rays.addColorStop(0, '#ffefc526'); rays.addColorStop(1, '#ffefc500');
      c.fillStyle = rays;
      for (const [a, b] of [[-0.7, -0.5], [-0.22, -0.1], [0.23, 0.37]]) {
        c.beginPath(); c.moveTo(sunX, sunY); c.lineTo(sunX + h * a, h); c.lineTo(sunX + h * b, h); c.closePath(); c.fill();
      }
      c.restore();
    }
    const disc = c.createRadialGradient(sunX - h * 0.02, sunY - h * 0.025, 1, sunX, sunY, h * 0.085);
    disc.addColorStop(0, '#fff9df'); disc.addColorStop(1, p.sun); c.fillStyle = disc;
    c.beginPath(); c.arc(sunX, sunY, h * 0.085, 0, TAU); c.fill();
    c.strokeStyle = map === 'moon' ? '#d6e3e01c' : '#fff1c51c'; c.lineWidth = 1;
    for (const r of [0.11, 0.135]) { c.beginPath(); c.arc(sunX, sunY, h * r, 0, TAU); c.stroke(); }
    if (map === 'moon' || this.winter) {
      for (let i = 0; i < (this.economy ? 30 : 70); i++) {
        const sx = ((i * 149.7 + 18) % w), sy = ((i * 63.4) % (h * 0.57));
        c.fillStyle = i % 3 ? '#ecf2e774' : '#ecf2e7c4';
        c.beginPath(); c.arc(sx, sy, i % 5 ? 1 : 1.6, 0, TAU); c.fill();
      }
      if (this.winter) {
        c.fillStyle = '#f6c97075';
        for (const [x, y, r] of [[-.03, -.01, .019], [.02, .04, .015], [.043, -.03, .009]]) {
          c.beginPath(); c.arc(sunX + h*x, sunY + h*y, h*r, 0, TAU); c.fill();
        }
        return;
      }
      c.fillStyle = '#d2dbbd'; c.beginPath(); c.arc(w * 0.28, h * 0.18, 15, 0, TAU); c.fill();
      c.fillStyle = '#779b94'; c.beginPath(); c.ellipse(w * 0.28 - 3, h * 0.18, 7, 12, 0.5, 0, TAU); c.fill();
    }
  }

  drawAtmosphere(map, time) {
    const c = this.ctx, w = this.width, h = this.height;
    if (map === 'street') return;
    if (this.winter) {
      if (this.quality === 'lite' || this.reducedMotion) return;
      const flakes = this.economy ? 11 : 32;
      c.fillStyle = '#fffbefb0'; c.beginPath();
      for (let i = 0; i < flakes; i++) {
        const x = ((i * 193.7 - this.cameraX * 2 - time * 17) % w + w) % w;
        const y = ((i * 97 + time * (12 + i % 5 * 4)) % (h * .87));
        c.moveTo(x + 1.7, y); c.arc(x, y, i % 3 === 0 ? 1.7 : .95, 0, TAU);
      }
      c.fill(); return;
    }
    if (map === 'moon') {
      if (!this.economy) for (let i = 0; i < 7; i++) {
        const x = (i * 149.7 + 18) % w, y = (i * 63.4) % (h * .57);
        const size = 1 + 2.5 * Math.sin(time * .8 + i) ** 4;
        c.fillStyle = '#f8fcf5b3'; c.fillRect(x - .5, y - size, 1, size * 2); c.fillRect(x - size, y - .5, 2 * size, 1);
      }
    } else {
      const cloudX = (fraction, speed) => ((w * fraction + 80 - this.cameraX * speed) % (w + 160) + w + 160) % (w + 160) - 80;
      this.cloud(cloudX(.15, .4), h * .19, 1);
      this.cloud(cloudX(.53, .2), h * .12, .75);
      this.cloud(cloudX(.98, .3), h * .29, .8);
      c.strokeStyle = '#658778'; c.lineWidth = 1.5; c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const bx = w * 0.55 + i * 17 - this.cameraX * 0.12, by = h * 0.25 + Math.sin(i * 2) * 12;
        const wing = 3 + Math.sin(time * 2 + i) * 1.4;
        c.beginPath(); c.moveTo(bx - 5, by - wing); c.quadraticCurveTo(bx - 2, by - wing - 1, bx, by); c.quadraticCurveTo(bx + 2, by - wing - 1, bx + 5, by - wing); c.stroke();
      }
    }
    if (map === 'volcano') {
      for (let i = 0; i < (this.economy ? 8 : 22); i++) {
        const sx = ((i * 107.3 + time * (7 + i % 3)) % (w + 30)) - 15;
        const sy = h - ((i * 51.7 + time * (13 + i % 7)) % (h + 40));
        c.fillStyle = i % 3 ? '#edb07b99' : '#f4d3a5bb';
        c.beginPath(); c.arc(sx, sy, i % 4 ? 1 : 1.8, 0, TAU); c.fill();
      }
    }
  }

  cloud(x, y, s) {
    const c = this.ctx;
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = this.palette.cloud; c.globalAlpha = 0.56;
    c.beginPath(); c.moveTo(-42, 12); c.bezierCurveTo(-67, 12, -54, -12, -35, -7); c.bezierCurveTo(-29, -35, 12, -32, 19, -10); c.bezierCurveTo(44, -17, 59, 9, 35, 12); c.closePath(); c.fill();
    c.globalAlpha = 0.16; c.fillStyle = this.palette.far;
    c.beginPath(); c.ellipse(-3, 10, 43, 5, 0, 0, TAU); c.fill(); c.restore();
  }

  // Draw the skyline in the same reusable parallax strips as the other maps.
  // Building coordinates are fixed in each layer as the camera crosses tiles.
  drawSkyline(c, layer, start, width, bottom) {
    const h = this.height, p = this.palette;
    const spacing = Math.max(28, h * [.073, .111, .16][layer]);
    const base = [.52, .59, .7][layer] * h;
    const ink = [p.far, p.middle, p.near][layer];
    const fade = c.createLinearGradient(0, base - h * .22, 0, base);
    fade.addColorStop(0, ink); fade.addColorStop(1, ['#df8891', '#a76086', '#42446b'][layer]);
    c.fillStyle = fade; c.fillRect(0, base - 1, width, bottom - base + 1);
    for (let i = Math.floor(start / spacing) - 1; i <= Math.ceil((start + width) / spacing); i++) {
      const x = i * spacing - start;
      const seed = Math.abs(Math.sin(i * 34.79 + layer * 3.125));
      const w = spacing * (.63 + .33 * Math.abs(Math.cos(i * 8.17)));
      const y = base - h * (.055 + seed * seed * [.19, .255, .205][layer]);
      const edge = w * .17;
      c.fillStyle = fade; c.fillRect(x, y, w, base - y);
      c.fillRect(x + w * .15, y - edge * .55, w * .55, edge);
      if (i % 4 === 1 || i % 4 === -3) {
        c.fillRect(x + w * .23, y - edge * 1.4, w * .36, edge);
        c.fillRect(x + w * .4, y - h * .082, 2, h * .082);
        c.fillStyle = '#ff9d82'; c.fillRect(x + w * .4 - 1, y - h * .082, 4, 3);
      }
      c.fillStyle = layer === 0 ? '#ffc29a52' : '#ffb17c55';
      c.fillRect(x + w - edge, y, edge, base - y);
      if (!layer) continue;
      const step = Math.max(this.economy ? 10 : 6, w / 7), rows = Math.floor((base - y) / step);
      for (let j = 1; j < rows; j++) {
        if (i % 3 === 0) {
          c.fillStyle = j % 4 ? '#c0d6fa4a' : '#ffd489aa';
          c.fillRect(x + w * .08, y + j * step, w * .66, step * .31);
        } else {
          for (let k = 0; k < 4; k++) {
            if ((j * 3 + i + k * 7) % 5 === 0) continue;
            c.fillStyle = Math.cos(i * 19 + j * 7 + k * 5) < -.5 ? '#ffcf8da8' : '#9bb4eb55';
            c.fillRect(x + w * (.08 + k * .18), y + j * step, w * .105, step * .42);
          }
        }
      }
      if (layer === 2 && i % 3 === 0) {
        c.fillStyle = i % 2 ? '#ffa678' : '#7ad9df';
        c.fillRect(x, y + 2, w, Math.max(2, h * .006));
      }
    }
  }

  // Cache only the ridge bands, with space for the camera to scroll in either
  // direction. World-aligned samples keep mountains and trees still on rebuild.
  mountainStrip(map, layer, shift) {
    const step = this.detail.mountainStep, h = this.height;
    const pad = step * Math.ceil(64 / step), width = this.width + pad * 2;
    let strip = this.mountainLayers[layer];
    if (strip && shift >= strip.start && shift + this.width <= strip.start + width) return strip;
    const start = Math.floor(shift / step) * step - pad;
    const base = h * (.54 + layer * .105);
    const trees = layer === 2 && (map === 'meadow' || map === 'alpine' || map === 'forest');
    const amplitude = h * (map === 'coast' ? .07 - layer * .015 : .18 - layer * .025);
    const treeHeight = Math.min(h * .14, map === 'forest' ? 68 : 36);
    const top = map === 'street' ? Math.floor(h * [.18, .18, .34][layer])
      : Math.floor(base - amplitude - (trees ? treeHeight * 1.5 : 0) - 2);
    const bottom = Math.ceil(h * (layer === 2 ? 1 : layer === 0 && this.quality !== 'lite' ? .79 : .88)) + 2;
    const height = bottom - top;
    const canvas = strip?.canvas || document.createElement('canvas');
    if (!strip) {
      const maxDensity = this.quality === 'lite' ? .55 : this.quality === 'low' ? .72 : 1.5;
      const density = Math.min(this.dpr, maxDensity * (layer === 2 ? 1 : .85));
      canvas.width = Math.max(1, Math.ceil(width * density));
      canvas.height = Math.max(1, Math.ceil(height * density));
      strip = this.mountainLayers[layer] = { canvas, top, width, height };
    }
    strip.start = start;
    const c = canvas.getContext('2d');
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    c.clearRect(0, 0, width, height);
    c.save(); c.translate(0, -top);
    if (map === 'street') {
      this.drawSkyline(c, layer, start, width, bottom);
      c.restore();
      return strip;
    }
    const p = this.palette, period = [620, 480, 350][layer];
    const mountain = c.createLinearGradient(0, base - h * .17, 0, base + h * .23);
    mountain.addColorStop(0, [p.far, p.middle, p.near][layer]);
    mountain.addColorStop(1, [p.sky, p.far, p.middle][layer]);
    const ridge = this.ridgePoints;
    const lead = Math.ceil(145 / step) + 1;
    const count = Math.ceil(width / step) + lead + 3;
    c.beginPath(); c.moveTo(-lead * step, bottom + 1);
    for (let i = 0; i < count; i++) {
      const sx = (i - lead) * step, x = start + sx;
      const wave = Math.sin(x / period * TAU) * .55 + Math.sin(x / (period * .58) * TAU + layer) * .23;
      const profile = map === 'desert' ? Math.abs(wave) : map === 'canyon' ? Math.round(wave * 3) / 3 : wave;
      const y = base - profile * amplitude;
      ridge[i] = y;
      if (map === 'canyon' && i) c.lineTo(sx - step * .3, ridge[i - 1]);
      c.lineTo(sx, y);
    }
    c.lineTo(width + step, bottom + 1); c.closePath();
    c.fillStyle = mountain; c.fill();
    c.save(); c.clip();
    if (!this.economy) {
      // A light face follows each peak, with the sun to the right.
      for (let i = 1; i < count - 1; i++) {
        const y = ridge[i], x = (i - lead) * step;
        if (y > ridge[i - 1] || y >= ridge[i + 1]) continue;
        c.fillStyle = map === 'moon' || map === 'volcano' ? '#d9d9cb10' : '#ffefbd20';
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 140, y + h * .13);
        c.lineTo(x + 78, base + h * .14); c.lineTo(x + 37, y + h * .07);
        c.lineTo(x + 40, y + h * .11); c.closePath(); c.fill();
      }
    }
    if ((map === 'alpine' || this.winter) && layer < 2) {
      const snowLine = base - h * (layer ? .07 : .09);
      c.fillStyle = this.winter ? '#f2b4b8' : layer ? '#e4efee' : '#eef5f5'; c.globalAlpha = .86;
      c.beginPath(); c.moveTo(-64, 0);
      for (let x = -(start % 64) - 64; x <= width; x += 64) {
        c.lineTo(x, snowLine); c.lineTo(x + 18, snowLine + h * .02);
        c.lineTo(x + 33, snowLine - h * .01); c.lineTo(x + 45, snowLine + h * .012);
        c.lineTo(x + 64, snowLine);
      }
      c.lineTo(width + 64, 0); c.closePath(); c.fill();
    }
    c.restore();
    if (trees) {
      const spacing = this.detail.treeStep;
      for (let i = Math.floor(start / spacing); i <= Math.ceil((start + width) / spacing); i++) {
        const x = i * spacing - start;
        if (x < -treeHeight || x > width + treeHeight) continue;
        const pos = clamp(x / step + lead, 0, count - 1), j = Math.floor(pos);
        const y = ridge[j] + (ridge[Math.min(j + 1, count - 1)] - ridge[j]) * (pos - j);
        this.pine(x, y + 2, treeHeight * (1 + Math.sin(i * 4.1) * .36), p.trees, map === 'forest' ? .74 : .55, c);
      }
    }
    c.restore();
    return strip;
  }

  drawMountains(map) {
    const c = this.ctx, w = this.width, h = this.height;
    for (let layer = 0; layer < 3; layer++) {
      if (this.quality === 'lite' && layer === 1) continue;
      const shift = this.cameraX * (map === 'street' ? [.65, 1.7, 4.2][layer] : .5 + layer * .85);
      const strip = this.mountainStrip(map, layer, shift);
      c.drawImage(strip.canvas, strip.start - shift, strip.top, strip.width, strip.height);
    }
    if (map === 'coast') {
      const sea = c.createLinearGradient(0,h*.5,0,h*.83);
      sea.addColorStop(0,this.winter ? '#545183' : '#62b4c8');sea.addColorStop(1,this.winter ? '#4083a3' : '#aed8cd');
      c.fillStyle=sea;c.fillRect(0,h*.53,w,h*.36);
      c.strokeStyle='#e7f8e677';c.lineWidth=2;
      for(let i=0;i<(this.economy ? 5 : 10);i++){
        const x=((i*137-this.cameraX*(1+i*.03))%(w+140)+w+140)%(w+140)-70;
        const y=h*(.56+i*.022);
        c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+24,y-2,x+48,y);c.stroke();
      }
      const x=w*.72-this.cameraX*.15;
      c.fillStyle='#f3edd0';c.beginPath();c.moveTo(x,h*.55);c.lineTo(x,h*.4);c.lineTo(x+44,h*.55);c.closePath();c.fill();
      c.strokeStyle='#4e7478';c.lineWidth=2;c.beginPath();c.moveTo(x,h*.4);c.lineTo(x,h*.58);c.stroke();
      c.fillStyle='#315f6c';c.beginPath();c.moveTo(x-22,h*.56);c.lineTo(x+50,h*.56);c.lineTo(x+39,h*.58);c.lineTo(x-11,h*.58);c.closePath();c.fill();
    }
  }

  pine(x, y, height, color, opacity = 1, c = this.ctx) {
    c.save(); c.globalAlpha = opacity; c.fillStyle = color;
    c.fillRect(x - height * 0.027, y - height * 0.4, height * 0.054, height * 0.4);
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const top = y - height + i * height * 0.2;
      const half = height * (0.19 + i * 0.04);
      c.moveTo(x, top); c.lineTo(x + half, top + height * 0.47); c.lineTo(x - half, top + height * 0.47); c.closePath();
    }
    c.fill();
    if (opacity === 1) {
      c.fillStyle = this.winter ? '#a5e1eb' : this.map === 'alpine' ? '#e2f6ff' : '#ffffff2e';
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        const top = y - height + i * height * .2, half = height * (.19 + i * .04);
        c.moveTo(x, top); c.lineTo(x + half, top + height * .47);
        c.lineTo(x, top + height * .35);
        if (this.winter || this.map === 'alpine') c.lineTo(x - half * .91, top + height * .42);
        c.closePath();
      }
      c.fill();
      if (this.winter && this.quality !== 'lite') {
        for (let i = 0; i < 5; i++) {
          c.fillStyle = ['#ffd057','#fa5765','#ffef7d'][i % 3];
          c.beginPath(); c.arc(x + (i%2 ? -1 : 1) * height * (.03 + .021*i), y - height * (.77 - i * .128), height * .027, 0, TAU); c.fill();
        }
      }
    }
    c.restore();
  }

  // This small seamless tile travels with the terrain. Its opaque base lets
  // the GPU fill the entire bank once, independent of the number of stones.
  groundTexture() {
    if (this.groundTile?.palette === this.palette) return this.groundTile;
    const p = this.palette, canvas = document.createElement('canvas');
    const density = this.economy ? .5 : this.quality === 'high' ? 1.5 : 1;
    canvas.width = 384 * density; canvas.height = 256 * density;
    const c = canvas.getContext('2d', { alpha: false });
    c.scale(density, density);
    c.fillStyle = p.dirt; c.fillRect(0, 0, 384, 256);
    let seed = 97;
    const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const x = (col + (row % 2 ? .98 : .45)) * 76.8 + random() * 25 - 12;
        const y = (row + .5) * 64 + random() * 25 - 12;
        const r = 8 + random() * 16, rotation = random() * 1.5 - .75;
        const tone = c.createRadialGradient(x - .19 * r, y + .23 * r, r * .55, x, y, r);
        tone.addColorStop(0, '#130d2200'); tone.addColorStop(.72, '#25151e1c'); tone.addColorStop(1, '#2416284a');
        for (const dx of [0, x + r > 383 ? -384 : 384]) {
          if (x + dx + r < 0 || x + dx - r > 384) continue;
          c.save(); c.translate(dx, 0);
          c.beginPath(); c.ellipse(x, y, r, r * .82, rotation, 0, TAU);
          c.fillStyle = '#130d221f'; c.fill(); c.fillStyle = tone; c.fill();
          c.beginPath(); c.ellipse(x, y, r, r * .82, rotation, .3, 2.65);
          c.lineWidth = 1.6; c.strokeStyle = '#ffebbd33'; c.stroke();
          if (!this.economy) {
            c.fillStyle = row % 2 ? '#ffefb533' : '#24162826';
            c.beginPath(); c.ellipse(x + 32, y + 5, 4.3, 2.4, rotation, 0, TAU); c.fill();
          }
          c.restore();
        }
      }
    }
    const pattern = this.ctx.createPattern(canvas, 'repeat');
    return this.groundTile = { canvas, palette: p, pattern };
  }

  drawTerrain(map) {
    const c = this.ctx, w = this.width, h = this.height, p = this.palette;
    const points = this.terrainPoints, step = this.detail.terrainStep;
    const scale = this.scale, origin = h * .66 + this.cameraY * scale;
    if (map === 'straight') {
      // A flat track needs no sampled ribbons. Keep the kerbs fixed to world metres.
      c.save(); c.translate(0, origin); c.scale(scale, scale);
      const width = w / scale;
      c.fillStyle = '#19273a'; c.fillRect(0, 0, width, h / scale);
      c.fillStyle = p.dirt; c.fillRect(0, 0, width, 1.42);
      c.fillStyle = '#2abac5'; c.fillRect(0, 1.42, width, .16);
      c.fillStyle = '#eef4ee'; c.fillRect(0, 0, width, .14); c.fillRect(0, 1.21, width, .21);
      for (let x = -(this.cameraX % 4) - 4; x < width; x += 4) {
        c.fillStyle = '#eb5146'; c.fillRect(x, 0, 2, .14); c.fillRect(x, 1.21, 2, .21);
        c.fillStyle = '#e1e8ee'; c.fillRect(x, .63, 2.35, .09);
      }
      c.fillStyle = '#0d1a2d'; c.fillRect(0, 1.58, width, .14);
      c.restore(); return;
    }
    const first = Math.floor((this.cameraX * scale - 24) / step) * step;
    const n = Math.ceil((w + 48) / step) + 2;
    for (let i = 0; i < n; i++) {
      const x = first + step * i;
      const pt = points[i] || (points[i] = { x: 0, y: 0, nx: 0, ny: 1 });
      pt.x = x - this.cameraX * scale;
      pt.y = origin - this.roadHeight(x / scale) * scale;
    }
    points.length = n;
    // One normal per sample serves all bands. Filled ribbons avoid wide,
    // overlapping stroke joins and leave the exact upper edge on the road.
    setRoadNormals(points);
    const band = (top, bottom, color) => {
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const pt = points[i];
        c.lineTo(pt.x + pt.nx * top, pt.y + pt.ny * top);
      }
      for (let i = n - 1; i >= 0; i--) {
        const pt = points[i];
        c.lineTo(pt.x + pt.nx * bottom, pt.y + pt.ny * bottom);
      }
      c.closePath(); c.fillStyle = color; c.fill();
    };
    const depth = clamp(scale * (map === 'moon' && !this.winter ? .34 : .46), 11, 22);
    c.beginPath(); c.moveTo(points[0].x, h + 30);
    for (let i = 0; i < n; i++) c.lineTo(points[i].x, points[i].y);
    c.lineTo(points[n - 1].x, h + 30); c.closePath();
    if (map === 'street') {
      c.fillStyle = '#252b42'; c.fill();
      band(0, scale * 1.26, '#414962');
      band(0, scale * .1, '#909cb2');
      band(scale * .15, scale * .19, '#282f47');
      band(scale * .94, scale * 1.01, '#ffb44e');
      band(scale * 1.07, scale * 1.14, '#ffb44e');
      band(scale * 1.26, scale * 1.56, '#191f34');
      band(scale * 1.56, scale * 1.63, '#525970');
      // Anchor the dashed paint to metres, including when the camera zooms.
      c.save(); c.lineCap = 'butt'; c.strokeStyle = '#ffefd1'; c.lineWidth = scale * .092;
      c.beginPath();
      for (let i = Math.floor((this.cameraX - 3) / 5); i * 5 <= this.cameraX + w / scale; i++) {
        for (let j = 0; j <= 6; j++) {
          const x = i * 5 + j * .45, px = (x - this.cameraX) * scale, py = origin + (.53 - this.roadHeight(x)) * scale;
          if (j === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
      }
      c.stroke(); c.restore();
      return;
    }
    const tile = this.groundTexture();
    const tileScale = scale * 10 / tile.canvas.width;
    c.save();
    c.translate(-(this.cameraX * scale % (scale * 10)), origin % (tile.canvas.height * tileScale));
    c.scale(tileScale, tileScale);
    // The path was traced in screen coordinates. Only the material transform
    // changes at fill time, keeping the visible edge on the collision profile.
    c.fillStyle = tile.pattern || p.dirt; c.fill(); c.restore();
    band(0, depth, p.grass);
    band(0, depth * .24, p.edge);
    band(depth * .76, depth * 1.37, '#25172b40');
    if (!this.economy) band(depth * .26, depth * .48, '#ffffdb2e');
    c.lineCap = c.lineJoin = 'round';
  }

  drawVerge(map) {
    const c = this.ctx, p = this.palette, meadow = map === 'meadow' || map === 'forest';
    const step = (meadow ? .48 : .7) * this.detail.detailStep;
    const end = (this.cameraX + this.width / this.scale) / step + 1;
    c.fillStyle = meadow ? p.grass : map === 'alpine' ? '#f8fff4d9' : p.rock;
    c.beginPath();
    for (let i = Math.floor(this.cameraX / step) - 1; i < end; i++) {
      const wx = i * step, x = (wx - this.cameraX) * this.scale;
      const y = this.height * .66 - (this.roadHeight(wx) - this.cameraY) * this.scale;
      if (y < -2 || y > this.height + 16) continue;
      const seed = Math.abs(Math.sin(i * 17.17));
      // Extend well into the road. The terrain fill hides the roots of clumps
      // and stones on slopes just as it does the bases of trees and shrubs.
      if (meadow) {
        c.moveTo(x - 2, y + 4); c.lineTo(x - 3, y - 4 - seed * 4);
        c.lineTo(x, y - 1); c.lineTo(x + 2 + seed * 4, y - 7 - seed * 3);
        c.lineTo(x + 2, y + 4); c.closePath();
      } else if (seed > .42) {
        c.moveTo(x - 4, y + 6); c.lineTo(x - 3, y - 2); c.lineTo(x, y - 3 - seed * 3);
        c.lineTo(x + 4, y - 1); c.lineTo(x + 5, y + 6); c.closePath();
      }
    }
    c.fill();
  }

  drawStreet() {
    const c = this.ctx, s = this.scale;
    const end = this.cameraX + this.width / s + 2;
    c.save();
    for (let i = Math.floor((this.cameraX - 3) / 16); i * 16 < end; i++) {
      const x = i * 16;
      const pos = this.project(x, this.roadHeight(x));
      c.save(); c.translate(pos.x, pos.y); c.scale(s, s);
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.strokeStyle = '#202945'; c.lineWidth = .125;
      c.beginPath(); c.moveTo(0, .1); c.lineTo(0, -3.91); c.lineTo(.84, -4.56); c.lineTo(1.84, -4.56); c.stroke();
      c.fillStyle = '#334061'; c.fillRect(-.13, -1.03, .26, 1.13); c.fillRect(.88, -4.66, 1.12, .23);
      c.fillStyle = '#ffecac'; c.fillRect(.95, -4.46, .97, .085);
      if (!this.economy) {
        const light = c.createLinearGradient(0, -4.4, 0, -.1);
        light.addColorStop(0, '#ffdfa745'); light.addColorStop(1, '#ffecae00');
        c.fillStyle = light; c.beginPath(); c.moveTo(.95, -4.38); c.lineTo(1.92, -4.38);
        c.lineTo(3.25, 0); c.lineTo(-.44, 0); c.closePath(); c.fill();
      }
      if (i % 3 === 0) {
        c.fillStyle = '#172539'; rounded(c, -.33, -3.64, .66, 1.68, .085); c.fill();
        for (let j = 0; j < 3; j++) {
          c.fillStyle = ['#683d59', '#856245', '#67ffc6'][j];
          c.beginPath(); c.arc(0, -3.32 + j * .51, .204, 0, TAU); c.fill();
        }
      }
      c.restore();
    }
    // A continuous guard rail follows the road behind the passing vehicles.
    const first = Math.floor(this.cameraX / 2) - 1;
    for (let i = first; i * 2 < end; i++) {
      const p = this.project(i * 2, this.roadHeight(i * 2));
      c.fillStyle = '#29334f'; c.fillRect(p.x, p.y - s * .59, s * .16, s * .73);
      c.fillStyle = '#ffad5f'; c.fillRect(p.x, p.y - s * .73, s * .16, s * .13);
    }
    c.beginPath();
    for (let x = first * 2; x < end; x += .5) c.lineTo((x - this.cameraX) * s, this.height * .66 + (this.cameraY - this.roadHeight(x) - .49) * s);
    c.lineWidth = s * .25; c.strokeStyle = '#303a57'; c.stroke();
    c.lineWidth = s * .115; c.strokeStyle = '#8897b9'; c.stroke();
    c.restore();
  }

  drawCircuit() {
    const c = this.ctx, s = this.scale, width = this.width / s;
    c.save(); c.translate(0, this.project(0, 0).y); c.scale(s, s);
    // The grandstands pass more slowly than the pit wall beside the car.
    const shift = this.cameraX * .28;
    for (let i = Math.floor(shift / 26) - 1; i * 26 < shift + width; i++) {
      const x = i * 26 - shift + 2;
      if (x + 23 < 0) continue;
      c.save(); c.translate(x, 0);
      c.fillStyle = '#29536e'; c.fillRect(0, -2.08, 14, 2.1);
      c.fillStyle = '#183953'; c.fillRect(0, -2.75, 14, .28);
      c.fillStyle = '#f6fbf6'; c.fillRect(-.4, -2.9, 14.8, .14);
      c.fillStyle = '#ec594a'; c.fillRect(-.3, -2.76, 14.6, .11);
      for (let row = 0; row < 4; row++) {
        const y = -2.05 + row * .35;
        c.fillStyle = '#6da1b7'; c.fillRect(0, y + .22, 14, .08);
        // Keep the same crowd as the camera moves, with aisles at the roof supports.
        for (let seat = 0; seat < 32; seat += this.economy ? 4 : 1) {
          const x = .32 + Math.floor(seat / 8) * 3.45 + (seat % 8) * .39;
          const group = Math.abs(i * 23 + row * 47 + seat * 19 + Math.floor(seat * row / 3));
          if (group % 9 === 0) continue;
          c.fillStyle = crowdColors[group % crowdColors.length];
          c.fillRect(x, y + .05, this.economy ? 1.36 : .3, .17);
          if (this.quality === 'high') {
            c.fillStyle = group % 4 ? '#e5b798' : '#945b49';
            c.fillRect(x + .08, y - .08, .14, .14);
          }
        }
      }
      c.fillStyle = '#1f425e';
      for (let j = 0; j < 5; j++) c.fillRect(j * 3.45, -2.5, .19, 2.5);
      for (let j = 0; j < 3; j++) {
        const fx = .6 + j * 1.55;
        c.fillStyle = '#1d4865'; c.fillRect(fx, -3.98, .055, 1.1);
        c.fillStyle = circuitFlags[(j + Math.abs(i)) % 3];
        c.beginPath(); c.moveTo(fx, -3.98); c.lineTo(fx + 1.24, -3.72); c.lineTo(fx, -3.49); c.fill();
      }
      if (i % 2 === 0) {
        c.fillStyle = '#d6e9e9'; c.fillRect(18.1, -3.54, 2.6, 3.6);
        c.fillStyle = '#254d67'; c.fillRect(18.1, -3.5, .48, 3.55);
        c.fillRect(17.52, -3.79, 3.76, 1.08); c.fillRect(19.33, -4.64, .09, 1.1);
        c.fillStyle = '#76c9db'; c.fillRect(17.7, -3.65, 3.4, .63);
        c.fillStyle = '#23516e'; c.fillRect(18.78, -3.65, .1, .63); c.fillRect(19.91, -3.65, .1, .63);
        c.fillStyle = '#f25645'; c.fillRect(17.39, -3.93, 4.02, .16); c.fillRect(18.1, -2.48, 2.6, .26);
      }
      c.restore();
    }
    c.fillStyle = '#19354b'; c.fillRect(0, -.62, width, .7);
    c.fillStyle = '#c2dfe6'; c.fillRect(0, -.62, width, .09);
    for (let x = -(this.cameraX % 6) - 6; x < width; x += 6) {
      c.fillStyle = '#239fae'; c.fillRect(x, -.48, 3.5, .4);
      c.lineWidth = .075; c.strokeStyle = '#ffd860'; c.beginPath();
      for (let j = x + 4.15; j < x + 5.36; j += .44) {
        c.moveTo(j, -.44); c.lineTo(j + .18, -.28); c.lineTo(j, -.12);
      }
      c.stroke();
    }
    c.restore();
  }

  drawScenery(map, home) {
    if (map === 'straight') return this.drawCircuit();
    if (map === 'street') return this.drawStreet();
    const c = this.ctx;
    this.drawVerge(map);
    const first = Math.floor(this.cameraX / 5) - 1;
    const last = Math.ceil((this.cameraX + this.width / this.scale) / 5) + 1;
    for (let i = first; i <= last; i++) {
      const wx = i * 5 + Math.sin(i * 7) * 1.2;
      const p = this.project(wx, this.roadHeight(wx, map, this.difficulty));
      const seed = Math.abs(Math.sin(i * 12.731));
      if (p.x < -this.scale || p.x > this.width + this.scale || p.y < -8 || p.y > this.height + this.scale * 4) continue;
      const showTree = !home || wx < this.cameraX + 5;
      if (map === 'meadow' || map === 'forest' || map === 'alpine') {
        const tree = map === 'meadow' ? i % 5 === 2 : map === 'forest' ? i % 2 === 0 : i % 3 === 0;
        if (tree && showTree) {
          this.pine(p.x, p.y + 4, this.scale * ((map === 'forest' ? 2.42 : 1.7) + seed), this.palette.trees);
        } else if (map === 'alpine') {
          c.fillStyle = '#d7f0f3'; c.beginPath(); c.ellipse(p.x, p.y + 1, this.scale * .32, this.scale * .15, 0, 0, TAU); c.fill();
        } else if (this.quality !== 'lite') {
          c.strokeStyle = '#487a42'; c.lineWidth = 1.6; c.beginPath();
          for (let j = -1; j <= 1; j++) {
            c.moveTo(p.x, p.y + 3); c.quadraticCurveTo(p.x + j * 3, p.y - 9, p.x + j * 8, p.y - 12 - seed * 4);
          }
          c.stroke();
          if (i % 3 === 1) {
            c.fillStyle = '#ffe097'; c.beginPath(); c.arc(p.x, p.y - 12 - seed * 4, 2.5, 0, TAU); c.fill();
          }
        }
      } else if (map === 'canyon') {
        const top = p.y - 18 - seed * 17;
        c.fillStyle = '#aa6244'; c.beginPath(); c.moveTo(p.x - 17, p.y + 16); c.lineTo(p.x - 9, top); c.lineTo(p.x + 7, top); c.lineTo(p.x + 16, p.y + 16); c.closePath(); c.fill();
        c.fillStyle = '#cf8661'; c.beginPath(); c.moveTo(p.x - 17, p.y + 16); c.lineTo(p.x - 9, top); c.lineTo(p.x + 1, top); c.lineTo(p.x - 3, p.y + 16); c.fill();
        c.strokeStyle = '#ecb58c'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x - 9, top + 5); c.lineTo(p.x + 8, top + 5); c.stroke();
      } else if (map === 'coast') {
        if (i % 3 === 0 && showTree) this.palm(p.x, p.y + 3, this.scale * (1.7 + seed));
        else {
          c.strokeStyle = '#508768'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, p.y + 3); c.quadraticCurveTo(p.x - 3, p.y - 9, p.x + 4, p.y - 14); c.stroke();
          c.fillStyle = '#e9dcba'; c.beginPath(); c.ellipse(p.x, p.y, 7, 3, 0, 0, TAU); c.fill();
        }
      } else if (map === 'desert' && i % 3 === 0) {
        const s = this.scale * .88;
        c.strokeStyle = '#638353'; c.lineWidth = s * .19; c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.x, p.y + 3); c.lineTo(p.x, p.y - s * 1.2);
        c.moveTo(p.x, p.y - s * .48); c.lineTo(p.x - s * .35, p.y - s * .48); c.lineTo(p.x - s * .35, p.y - s * .85);
        c.moveTo(p.x, p.y - s * .68); c.lineTo(p.x + s * .3, p.y - s * .68); c.lineTo(p.x + s * .3, p.y - s * 1.02); c.stroke();
      } else if (map === 'moon' && i % 2 === 0) {
        c.fillStyle = '#899397'; c.beginPath(); c.ellipse(p.x, p.y, this.scale * .25, this.scale * .1, 0, 0, TAU); c.fill();
      } else if (map === 'volcano' && i % 2 === 0) {
        c.fillStyle = '#3b3940'; c.beginPath(); c.moveTo(p.x - 14, p.y + 12); c.lineTo(p.x - 3, p.y - 23); c.lineTo(p.x + 16, p.y + 12); c.closePath(); c.fill();
        c.strokeStyle = '#f69649'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(p.x - 2, p.y - 21); c.lineTo(p.x + 3, p.y - 12); c.lineTo(p.x, p.y + 2); c.stroke();
      }
    }
  }

  drawMilestones(map, home, startX = START_X, finishDistance = null) {
    const c = this.ctx;
    const min = this.cameraX, max = min + this.width / this.scale;
    const flagSpacing = home ? 20 : 100;
    const origin = home ? 0 : startX;
    for (let distance = Math.max(0, Math.floor((min - origin) / flagSpacing) * flagSpacing); distance + origin < max; distance += flagSpacing) {
      if (finishDistance && distance >= finishDistance - 3) break;
      const x = distance + origin;
      if (x < min - 2 || (!home && distance === 0 && !isPavedTrack(map))) continue;
      if (home && x < min + 7) continue;
      const p = this.project(x, this.roadHeight(x, map, this.difficulty));
      if (isPavedTrack(map)) {
        const end = map === 'street' && distance === STREET_STRAIGHT;
        c.save();
        c.fillStyle = end ? '#ffca56' : '#fff8df'; c.fillRect(p.x - 3, p.y, 6, this.scale * 1.22);
        // Leave the starting grid clear for the stacked multiplayer name tags.
        if (this.cameraTargetId && distance === 0) { c.restore(); continue; }
        const label = distance + ' m';
        const y = p.y - (this.cameraTargetId ? clamp(this.scale * 4.1, 112, 204) : clamp(this.scale * 3.2, 83, 158));
        c.fillStyle = '#253250'; c.fillRect(p.x - 3, y, 6, p.y - y);
        c.fillStyle = end ? '#ffca56' : '#126a73'; c.strokeStyle = '#ffefc8'; c.lineWidth = 2;
        rounded(c, p.x - 38, y - 15, 76, 30, 4); c.fill(); c.stroke();
        c.fillStyle = end ? '#252842' : '#fff7dc'; c.font = '900 14px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(label, p.x, y + 1);
        c.restore(); continue;
      }
      c.strokeStyle = map === 'moon' ? '#d6dad4' : '#e7dfbf'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(p.x, p.y + 2); c.lineTo(p.x, p.y - 68); c.stroke();
      c.fillStyle = '#e5784b'; c.beginPath(); c.moveTo(p.x, p.y - 68); c.lineTo(p.x + 30, p.y - 62); c.lineTo(p.x, p.y - 51); c.closePath(); c.fill();
      if (!home) {
        c.font = 'bold 12px Arial'; c.fillStyle = '#172934'; c.textAlign = 'center';
        rounded(c, p.x - 28, p.y + 15, 56, 18, 4); c.fill(); c.fillStyle = '#fff6dc';
        c.fillText(distance + ' m', p.x, p.y + 28);
      }
    }
  }

  palm(x, y, height) {
    const c=this.ctx;
    c.save();c.lineCap='round';c.strokeStyle='#8a7553';c.lineWidth=height*.075;
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+height*.13,y-height*.6,x,y-height);c.stroke();
    c.strokeStyle='#426f50';c.lineWidth=height*.07;
    for(let i=0;i<5;i++){
      const angle=-Math.PI+i*Math.PI/4;const dx=Math.cos(angle)*height*.5,dy=Math.sin(angle)*height*.21;
      c.beginPath();c.moveTo(x,y-height);c.quadraticCurveTo(x+dx*.7,y-height+dy-height*.2,x+dx,y-height+dy+height*.14);c.stroke();
    }
    c.restore();
  }

  drawFinishLine(distance, startX = START_X) {
    if (!Number.isFinite(distance) || distance <= 0) return;
    const x = (Number.isFinite(startX) ? startX : START_X) + distance;
    const screenX = (x - this.cameraX) * this.scale;
    if (screenX < -160 || screenX > this.width + 30) return;
    const c = this.ctx, ground = this.project(x, this.roadHeight(x));
    const poleHeight = clamp(this.scale * 3.4, 92, 145);
    const flagWidth = clamp(this.scale * 3.3, 108, 140);
    const top = ground.y - poleHeight, square = flagWidth / 10;
    c.save();
    // The post is exactly where the server's travelled distance reaches the target.
    c.strokeStyle = '#182e29'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(ground.x, ground.y + 8); c.lineTo(ground.x, top - 5); c.stroke();
    c.strokeStyle = '#fff3cb'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(ground.x, ground.y + 8); c.lineTo(ground.x, top - 5); c.stroke();
    c.fillStyle = '#172c29'; rounded(c, ground.x + 1, top - 1, flagWidth + 2, square * 2 + 28, 3); c.fill();
    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < 10; column++) {
        c.fillStyle = (row + column) % 2 ? '#172c29' : '#fff8df';
        c.fillRect(ground.x + 2 + column * square, top + row * square, square, square);
      }
    }
    c.fillStyle = '#ffe397'; c.font = '800 12px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`ĐÍCH · ${distance} m`, ground.x + flagWidth / 2 + 2, top + square * 2 + 13);
    // A road stripe makes the crossing visible even when the flag is above the car.
    c.translate(ground.x, ground.y); c.rotate(-Math.atan(this.slope(x)));
    c.fillStyle = '#fff8df'; c.fillRect(-6, -3, 12, 15);
    c.fillStyle = '#172c29'; c.fillRect(-6, -3, 6, 7.5); c.fillRect(0, 4.5, 6, 7.5);
    c.restore();
  }

  drawPlayerLabels(players) {
    const c = this.ctx, placed = [];
    const fontSize = this.width < 700 ? 11 : 13, height = fontSize + 12;
    c.save(); c.globalAlpha = 1;
    c.font = `700 ${fontSize}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const player of players) {
      const car = player?.state;
      if (!car || !Number.isFinite(car.x) || !Number.isFinite(car.y)) continue;
      const point = this.project(car.x, car.y);
      if (point.x < -this.scale * 2 || point.x > this.width + this.scale * 2 || point.y > this.height + this.scale * 2) continue;
      const angle = car.angle || 0;
      let roof = point.y - (Math.abs(Math.sin(angle)) * 2 + Math.abs(Math.cos(angle)) * 1.35) * this.scale;
      for (const wheel of car.wheels || []) {
        if (!Number.isFinite(wheel.x) || !Number.isFinite(wheel.y)) continue;
        roof = Math.min(roof, this.project(wheel.x, wheel.y).y - (wheel.radius || car.wheelRadius || 0.5) * this.scale);
      }
      const suffix = player.self ? ' (bạn)' : '';
      let name = String(player.name || 'Tay đua');
      const maxText = Math.min(180, this.width - 24) - 30;
      if (c.measureText(name + suffix).width > maxText) {
        while (name.length > 1 && c.measureText(name + '…' + suffix).width > maxText) name = name.slice(0, -1);
        name += '…';
      }
      const text = name + suffix, width = c.measureText(text).width + 30;
      const baseX = clamp(point.x - width / 2, 8, this.width - width - 8);
      const baseY = Math.max(8, roof - height - 10);
      let bounds;
      // Cars share the same road and can overlap; keep all four badges readable.
      for (let row = 0; row < players.length + 1 && !bounds; row++) {
        const y = Math.max(8, baseY - row * (height + 5));
        for (const offset of [0, width + 8, -width - 8, (width + 8) * 2, -(width + 8) * 2]) {
          const candidate = { x: clamp(baseX + offset, 8, this.width - width - 8), y, width, height };
          const overlaps = placed.some(other => candidate.x < other.x + other.width + 4 && candidate.x + width + 4 > other.x && candidate.y < other.y + other.height + 4 && candidate.y + height + 4 > other.y);
          if (!overlaps) { bounds = candidate; break; }
        }
      }
      bounds ||= { x: baseX, y: Math.max(8, baseY - placed.length * (height + 5)), width, height };
      placed.push(bounds);
      const color = /^#[0-9a-f]{6}$/i.test(player.style?.paint || '') ? player.style.paint : player.self ? '#ec7249' : '#65b9d2';
      const center = bounds.x + width / 2, bottom = bounds.y + height;
      c.strokeStyle = color; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(center, bottom); c.lineTo(point.x, roof + 5); c.stroke();
      c.fillStyle = '#122722ed'; rounded(c, bounds.x, bounds.y, width, height, 6); c.fill();
      c.strokeStyle = color; c.lineWidth = player.self ? 2 : 1; c.stroke();
      c.fillStyle = color; c.beginPath(); c.arc(bounds.x + 11, bounds.y + height / 2, 3, 0, TAU); c.fill();
      c.fillStyle = '#fff8e4'; c.fillText(text, center + 5, bounds.y + height / 2);
    }
    c.restore();
  }

  drawShadows(car, map) {
    const c = this.ctx, p = this.project(car.x, this.roadHeight(car.x, map, this.difficulty));
    const dist = Math.max(0, car.y - this.roadHeight(car.x, map, this.difficulty) - 1.15);
    c.save(); c.translate(p.x, p.y + 1); c.rotate(-Math.atan(this.slope(car.x, map, this.difficulty)));
    const width = this.scale * (2.1 + Math.min(dist, 8) * 0.08);
    c.globalAlpha = 0.3 / (1 + dist * 0.55);
    const shadow = c.createRadialGradient(0, 0, width * 0.15, 0, 0, width);
    shadow.addColorStop(0, '#1d3027'); shadow.addColorStop(1, '#1d302700');
    c.scale(1, 0.1 + Math.min(dist, 8) * 0.008); c.fillStyle = shadow;
    c.beginPath(); c.arc(0, 0, width, 0, TAU); c.fill(); c.restore();
    for (const wheel of car.wheels) {
      const ground = this.roadHeight(wheel.x, map, this.difficulty);
      const gap = Math.max(0, wheel.y - wheel.radius - ground);
      if (gap > 2.5) continue;
      const shadowX = wheel.contactX ?? wheel.x;
      const contact = this.project(shadowX, this.roadHeight(shadowX, map, this.difficulty));
      c.save(); c.translate(contact.x, contact.y); c.rotate(-Math.atan(this.slope(wheel.x, map, this.difficulty)));
      c.globalAlpha = 0.38 / (1 + gap * 4); c.fillStyle = '#1c3027';
      c.beginPath(); c.ellipse(0, 0, wheel.radius * this.scale * 0.8, this.scale * 0.065, 0, 0, TAU); c.fill(); c.restore();
    }
  }

  isVehicleVisible(car) {
    // Include the rotated roof, long wheelbase, tyres and suspension travel.
    const extent = Math.max(3, (car.wheelbase || 2.7) / 2 + (car.wheelRadius || 0.7) + 0.8) * this.scale;
    const x = (car.x - this.cameraX) * this.scale;
    // A car above the screen can still cast a visible shadow onto the road.
    return x + extent >= 0 && x - extent <= this.width;
  }

  clearVehicleLayer() {
    this.vehicleLayerChecked = false;
    if (!this.vehicleLayer) return;
    this.vehicleLayer = null;
    this.vehicleCanvas.classList.add('hidden');
    this.vehicleCanvas.width = this.vehicleCanvas.height = 1;
  }

  // Spend extra pixels on the car alone when the scene resolution is capped.
  // The square covers the longest chassis and suspension, even mid-flip.
  setupVehicleLayer() {
    this.vehicleLayerChecked = true;
    const screen = this.screenDpr;
    if (screen < this.dpr * 1.2) return;
    const side = Math.ceil(6.6 * this.scale / this.zoom);
    const pixels = Math.min(this.detail.vehicleSize, Math.ceil(side * screen));
    if (pixels < side * this.dpr * 1.2) return;
    this.vehicleLayer = { side, density: pixels / side, screen };
    const canvas = this.vehicleCanvas;
    canvas.width = canvas.height = pixels;
    canvas.style.width = canvas.style.height = side + 'px';
    canvas.classList.remove('hidden');
  }

  drawPlayerLayer(car, vehicle, time, shakeX, shakeY) {
    const { side, density, screen } = this.vehicleLayer;
    const canvas = this.vehicleCanvas, c = this.vehicleCtx;
    const p = this.project(car.x, car.y);
    const left = Math.round((p.x + shakeX - side / 2) * screen) / screen;
    const top = Math.round((p.y + shakeY - side / 2) * screen) / screen;
    const position = 'translate(' + left + 'px,' + top + 'px)';
    if (position !== this.vehicleLayer.position) {
      this.vehicleLayer.position = position;
      canvas.style.transform = position;
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height);
    c.setTransform(density, 0, 0, density, (shakeX - left) * density, (shakeY - top) * density);
    c.lineJoin = c.lineCap = 'round';
    const scene = this.ctx;
    this.ctx = c;
    try { this.drawVehicle(car, vehicle, time); }
    finally { this.ctx = scene; }
  }

  vehicleBodySprites(vehicle, color) {
    if (!this.bodySprites || typeof document === 'undefined') return null;
    // Bucket at the unzoomed resolution: camera breathing must not rebuild the
    // artwork. Round upwards so small panel lines stay sharp on HiDPI screens.
    const base = this.scale / (this.zoom || 1) * (this.vehicleLayer?.density || this.dpr);
    const density = Math.min(112, Math.max(32, Math.ceil((base * 1.4 - 1e-6) / 8) * 8));
    const key = `${vehicle}:${color}:${this.quality}:${density}`;
    let sprites = this.bodySprites.get(key);
    if (sprites) {
      this.bodySprites.delete(key); this.bodySprites.set(key, sprites);
      return sprites;
    }
    const width = Math.ceil(BODY_BOUNDS.width * density), height = Math.ceil(BODY_BOUNDS.height * density);
    const portraitBytes = 4 * (Math.ceil(density * 1.22) * Math.ceil(density * 1.21) + Math.ceil(density * .91) * Math.ceil(density * .82));
    const bytes = width * height * 8 + portraitBytes;
    const byteLimit = this.economy ? MAX_BODY_BYTES / (this.quality === 'lite' ? 3 : 2) : MAX_BODY_BYTES;
    while (this.bodySprites.size && (this.bodySprites.size >= MAX_BODY_SPRITES || this.bodySpriteBytes + bytes > byteLimit)) {
      const oldest = this.bodySprites.keys().next().value;
      this.bodySpriteBytes -= this.bodySprites.get(oldest).bytes;
      this.bodySprites.delete(oldest);
    }
    const layer = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const brush = canvas.getContext('2d');
      if (!brush) return null;
      brush.setTransform(density, 0, 0, density, -BODY_BOUNDS.x * density, -BODY_BOUNDS.y * density);
      return { canvas, brush };
    };
    const rear = layer(), front = layer();
    if (!rear || !front) return null;
    sprites = { bytes, density, portrait: { density }, width: width / density, height: height / density, rear: rear.canvas, front: front.canvas };
    const quality = this.economy ? 'low' : this.quality;
    if (vehicle === 'jeep') {
      drawJeepBodyLayer(rear.brush, color, quality, 'rear');
      drawJeepBodyLayer(front.brush, color, quality, 'front');
      sprites.seat = { x: -.17, y: -.13, scale: 1, shirt: '#d86642' };
    } else {
      sprites.seat = drawAlternateLayers(rear.brush, front.brush, vehicle, color, quality);
    }
    this.bodySprites.set(key, sprites); this.bodySpriteBytes += bytes;
    return sprites;
  }

  drawBody(c, vehicle, time, color, motion, appearance) {
    const sprites = this.vehicleBodySprites(vehicle, color);
    const quality = this.economy ? 'low' : this.quality;
    if (!sprites) {
      if (vehicle === 'jeep') drawJeepBody(c, time, color, quality, motion, appearance);
      else drawAlternateBody(c, vehicle, time, color, quality, motion, appearance);
      return;
    }
    const { x, y } = BODY_BOUNDS;
    // The final row/column may include a fraction of a transparent pixel.
    c.drawImage(sprites.rear, x, y, sprites.width, sprites.height);
    drawCabinDriver(c, sprites.seat, time, { quality, motion, driver: appearance, portrait: sprites.portrait });
    c.drawImage(sprites.front, x, y, sprites.width, sprites.height);
  }

  drawVehicle(car, vehicle, time) {
    const c = this.ctx, s = this.scale, p = this.project(car.x, car.y);
    const color = /^#[0-9a-f]{6}$/i.test(this.style.paint || '') ? this.style.paint : vehicleColors[vehicle] || vehicleColors.jeep;
    // Coil springs are anchored to the body and visibly compress with landings.
    for (const [index, wheel] of car.wheels.entries()) {
      const wp = this.project(wheel.x, wheel.y);
      const localSide = index === 0 ? -1 : 1;
      const mx = car.x + localSide * car.wheelbase / 2 * Math.cos(car.angle);
      const my = car.y + localSide * car.wheelbase / 2 * Math.sin(car.angle);
      const mount = this.project(wheel.mountX ?? mx, wheel.mountY ?? my);
      const dx = wp.x - mount.x, dy = wp.y - mount.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      // Trailing control arm and polished damper shaft move with each hub.
      c.strokeStyle = '#263b32'; c.lineWidth = s * 0.065;
      c.beginPath(); c.moveTo(mount.x - Math.cos(car.angle) * s * 0.38, mount.y + Math.sin(car.angle) * s * 0.38); c.lineTo(wp.x, wp.y); c.stroke();
      c.strokeStyle = '#33463c'; c.lineWidth = s * 0.1;
      c.beginPath(); c.moveTo(mount.x, mount.y); c.lineTo(wp.x, wp.y); c.stroke();
      c.strokeStyle = '#d0d7c6'; c.lineWidth = s * 0.04;
      c.beginPath(); c.moveTo(mount.x + dx * 0.4, mount.y + dy * 0.4); c.lineTo(wp.x, wp.y); c.stroke();
      c.strokeStyle = '#e7c990'; c.lineWidth = s * 0.045;
      c.beginPath();
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const coil = i === 0 || i === 10 ? 0 : (i % 2 ? 1 : -1) * s * 0.09;
        const x = mount.x + dx * t + dy / length * coil;
        const y = mount.y + dy * t - dx / length * coil;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    }
    c.save(); c.translate(p.x, p.y); c.rotate(-car.angle); c.scale(s, s);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const motion = this.reducedMotion ? 0 : Math.min(1, Math.abs(car.vx || 0) / 20);
    this.drawBody(c, vehicle, time, color, motion, this.style.driver);
    this.drawDecal(c, vehicle);
    if (this.style.companion && this.style.companion !== 'none') {
      const seat = PET_SEATS[vehicle] || PET_SEATS.jeep;
      c.save(); c.translate(seat[0], seat[1]); c.scale(.0057, .0057);
      drawCompanion(c, this.style.companion); c.restore();
    }
    c.restore();
    for (const wheel of car.wheels) this.drawWheel(wheel, vehicle);
  }

  drawWheel(wheel, vehicle) {
    const c = this.ctx, p = this.project(wheel.x, wheel.y), r = wheel.radius * this.scale;
    const roadAngle = wheel.onGround ? Math.atan2(-(wheel.normalX || 0), wheel.normalY || 1) : 0;
    const squash = wheel.onGround ? clamp((wheel.load ?? 1) * 0.019, 0, 0.075) : 0;
    c.save(); c.translate(p.x, p.y); c.rotate(-roadAngle);
    c.translate(0, r * squash); c.scale(1 + squash * 0.5, 1 - squash);
    // Wheel artwork is already clipped to the tyre in the sprite cache.
    c.rotate(-wheel.angle + roadAngle);
    drawWheelArt(c, r, { rim: this.style.rims || 'classic',
      track: Boolean(VEHICLE_TUNING[vehicle]?.gears) && vehicle !== 'expedition', formula: vehicle === 'scuderia',
      paint: this.style.paint || vehicleColors[vehicle] || '#ec7249',
      quality: this.economy ? 'low' : this.quality, tires: this.parts?.tires || 'allterrain',
      cache: this.wheelSprites, diameter: 2 * r * (this.vehicleLayer?.density || this.dpr || 1) / (this.zoom || 1) });
    c.restore();
  }

  drawDecal(c, vehicle) {
    const decal = this.style.decal;
    if (!decal || decal === 'none') return;
    c.save();
    if (vehicle === 'dirtbike') { c.translate(.44, -.46); c.scale(.36, .36); }
    if (vehicle === 'scuderia') { c.translate(-.05, .035); c.scale(.67, .67); }
    if (vehicle === 'tractor') { c.translate(.62, -.07); c.scale(.72, .72); }
    if (vehicle === 'snowcat' || vehicle === 'firetruck') c.translate(0, -.24);
    if (decal === 'stripes') {
      c.strokeStyle = '#f5ebce'; c.lineWidth = .065;
      c.beginPath(); c.moveTo(-.58, .03); c.lineTo(.53, .03); c.moveTo(-.55, .15); c.lineTo(.56, .15); c.stroke();
    } else if (decal === 'flames') {
      c.fillStyle = '#f8cd61'; c.beginPath(); c.moveTo(-.65,.24); c.quadraticCurveTo(-.31,-.1,-.2,.09); c.lineTo(-.07,-.2); c.quadraticCurveTo(.08,.02,.25,-.14); c.lineTo(.15,.18); c.lineTo(.58,.03); c.lineTo(.44,.24); c.closePath(); c.fill();
    } else if (decal === 'number') {
      c.fillStyle='#f3ead5'; rounded(c,-.42,-.21,.65,.4,.04); c.fill(); c.fillStyle='#294438'; c.font='bold .28px Arial'; c.textAlign='center'; c.textBaseline='middle'; c.fillText(RACE_NUMBER,-.095,0);
    }
    c.restore();
  }

  // Two small sprites cover every denomination, including the embossed star.
  // Animate the projected width and height without re-rasterizing text per coin.
  pickupSprite(type, value) {
    const key = type === 'coin' ? value : type;
    let sprite = this.pickupSprites.get(key);
    if (sprite) return sprite;
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = this.economy ? 48 : 112;
    const c = sprite.getContext('2d');
    c.scale(sprite.width / 64, sprite.height / 64);
    c.lineJoin = c.lineCap = 'round';
    if (type === 'coin') {
      const special = value >= 25;
      const disc = (y, radius, color) => {
        c.fillStyle = color; c.beginPath(); c.arc(32, y, radius, 0, TAU); c.fill();
      };
      disc(33, 30.5, '#693115'); disc(33, 27.5, '#c46908');
      const gold = c.createLinearGradient(0, 1, 0, 59);
      gold.addColorStop(0, '#fffbb5'); gold.addColorStop(.34, '#ffde35'); gold.addColorStop(.95, '#ffa00a');
      disc(30.8, 27, gold); disc(31.5, 21.7, '#df8308'); disc(32.7, 20.3, special ? '#ffac04' : '#ffcf18');
      c.lineWidth = 3; c.strokeStyle = '#fffabd';
      c.beginPath(); c.arc(32, 31, 24, 3.56, 4.79); c.stroke();
      c.font = value > 99 ? '900 22px Arial' : '900 30px Arial';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffed8c'; c.fillText(String(value), 32, 36, 38);
      c.fillStyle = special ? '#832d0a' : '#8c440a'; c.fillText(String(value), 32, 34, 38);
    } else if (type === 'gem') {
      c.beginPath(); c.moveTo(3, 23); c.lineTo(17, 6); c.lineTo(47, 6); c.lineTo(61, 23); c.lineTo(32, 58); c.closePath();
      c.fillStyle = '#179fe6'; c.fill(); c.strokeStyle = '#10334c'; c.lineWidth = 5; c.stroke();
      c.fillStyle = '#1062b6'; c.beginPath(); c.moveTo(5, 23); c.lineTo(20, 23); c.lineTo(32, 56); c.fill();
      c.fillStyle = '#6df6ff'; c.beginPath(); c.moveTo(20, 23); c.lineTo(44, 23); c.lineTo(32, 56); c.fill();
      c.fillStyle = '#e1ffff'; c.beginPath(); c.moveTo(9, 21); c.lineTo(18, 9); c.lineTo(20, 21); c.lineTo(32, 8); c.lineTo(44, 21); c.fill();
      c.strokeStyle = '#baffff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(7, 23); c.lineTo(57, 23); c.stroke();
    } else if (type === 'gift') {
      c.translate(32, 34); c.scale(1.24, 1.24);
      c.lineWidth = 3; c.strokeStyle = '#611b34'; c.fillStyle = '#eb2744';
      rounded(c, -19, -7, 38, 28, 3); c.fill(); c.stroke();
      c.fillStyle = '#ff4e56'; rounded(c, -22, -14, 44, 11, 2); c.fill(); c.stroke();
      c.fillStyle = '#ffdc44'; c.fillRect(-5, -14, 10, 34); c.fillStyle = '#fff995'; c.fillRect(-5, -14, 2, 33);
      c.lineWidth = 4; c.strokeStyle = '#ffc023'; c.beginPath(); c.moveTo(0, -15);
      c.bezierCurveTo(-6, -36, -34, -21, 0, -15); c.bezierCurveTo(6, -36, 34, -21, 0, -15); c.stroke();
    } else {
      c.strokeStyle = '#321b26'; c.lineWidth = 6;
      rounded(c, 15, 6, 24, 17, 5); c.stroke();
      c.strokeStyle = '#ed4b3a'; c.lineWidth = 2.5; c.stroke();
      c.save(); c.translate(48, 14); c.rotate(.72); rounded(c, -8, -6, 16, 12, 2);
      c.fillStyle = '#5c5664'; c.fill(); c.strokeStyle = '#261d28'; c.lineWidth = 4; c.stroke(); c.restore();
      const red = c.createLinearGradient(0, 14, 0, 59);
      red.addColorStop(0, '#ff6350'); red.addColorStop(.4, '#f3222f'); red.addColorStop(1, '#ae081f');
      c.fillStyle = red; c.strokeStyle = '#351724'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(15, 14); c.lineTo(39, 14); c.lineTo(54, 26); c.lineTo(56, 52);
      c.quadraticCurveTo(56, 59, 48, 59); c.lineTo(15, 59); c.quadraticCurveTo(7, 59, 8, 51);
      c.lineTo(10, 21); c.quadraticCurveTo(10, 14, 15, 14); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = '#ff9990'; c.lineWidth = 3; c.beginPath(); c.moveTo(14, 34); c.lineTo(15, 20); c.lineTo(34, 20); c.stroke();
      c.beginPath(); c.moveTo(32, 25); c.bezierCurveTo(29, 31, 22, 38, 22, 42); c.bezierCurveTo(22, 55, 42, 55, 42, 42);
      c.quadraticCurveTo(42, 37, 32, 25); c.fillStyle = '#ffefbf'; c.fill();
    }
    this.pickupSprites.set(key, sprite);
    return sprite;
  }

  drawCoin(x, y, time, phase = 0, value = 10) {
    const p = this.project(x, y), r = this.scale * .43;
    const rx = r * (this.reducedMotion ? 1 : .96 + Math.sin(time * 2.2 + phase) * .04);
    const bounce = this.reducedMotion ? 0 : Math.sin(time * 2.8 + phase) * 2;
    this.ctx.drawImage(this.pickupSprite('coin', value), p.x - rx, p.y - r + bounce, rx * 2, r * 2);
  }

  drawPickups(pickups, time, multiplier = 1) {
    const min = this.cameraX - 1, max = this.cameraX + this.width / this.scale + 1;
    for (const item of pickups) {
      if (item.collected || item.x < min || item.x > max) continue;
      if (item.type === 'coin') this.drawCoin(item.x, item.y, time, item.x, Math.round((item.value ?? 10) * multiplier));
      else {
        const p = this.project(item.x, item.y);
        const r = this.scale * (item.type === 'fuel' ? .63 : .55);
        const dy = this.reducedMotion ? 0 : Math.sin(time * 2 + item.x) * 2;
        this.ctx.drawImage(this.pickupSprite(item.type), p.x - r, p.y - r + dy, r * 2, r * 2);
      }
    }
  }

  drawHomeCoins(car, time, map) {
    for (let i = 0; i < 5; i++) {
      const x = car.x + 4.5 + i * 1.1;
      this.drawCoin(x, this.roadHeight(x, map, this.difficulty) + 1.5 + Math.sin(i / 4 * Math.PI) * 0.8, time, i);
    }
  }

  drawParticles(dt) {
    const c = this.ctx;
    c.save();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const part = this.particles[i]; part.age += dt; part.x += part.vx * dt; part.y += part.vy * dt;
      part.vy -= (part.gravity ?? (part.dust ? 0.3 : 7)) * dt;
      if (part.dust) part.vx *= Math.exp(-dt * 0.8);
      if (part.gravity > 1) {
        const ground = this.roadHeight(part.x, this.map, this.difficulty) + part.size;
        if (part.y < ground && part.vy < 0) { part.y = ground; part.vy *= -0.22; part.vx *= 0.65; part.age += dt; }
      }
      if (part.age > part.life) { this.particles.splice(i, 1); continue; }
      const pt = this.project(part.x, part.y);
      if (pt.x < -30 || pt.x > this.width + 30 || pt.y < -30 || pt.y > this.height + 30) continue;
      c.globalAlpha = (1 - part.age / part.life) * (part.dust ? 0.5 : 1); c.fillStyle = part.color;
      const radius = part.size * this.scale * (part.dust ? 1.5 + part.age * 3.3 : 1);
      if (part.dust) {
        let sprite = this.dustSprites.get(part.color);
        if (!sprite) {
          sprite = document.createElement('canvas'); sprite.width = 64; sprite.height = 64;
          const brush = sprite.getContext('2d');
          const glow = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
          glow.addColorStop(0, part.color + 'd0'); glow.addColorStop(0.4, part.color + '88'); glow.addColorStop(1, part.color + '00');
          brush.fillStyle = glow; brush.fillRect(0, 0, 64, 64); this.dustSprites.set(part.color, sprite);
        }
        c.drawImage(sprite, pt.x - radius, pt.y - radius * 0.7, radius * 2, radius * 1.4);
      } else { c.beginPath(); c.arc(pt.x, pt.y, radius, 0, TAU); c.fill(); }
    }
    c.restore();
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]; f.age += dt; if (f.age > 1.35) { this.floaters.splice(i, 1); continue; }
      const pt = this.project(f.x, f.y + f.age);
      c.save(); c.globalAlpha = Math.min(1, (1.35 - f.age) * 2); c.font = '800 16px Arial'; c.textAlign = 'center'; c.fillStyle = '#2b4837'; c.fillText(f.text, pt.x + 1, pt.y + 1); c.fillStyle = f.color; c.fillText(f.text, pt.x, pt.y); c.restore();
    }
  }

  drawHomeForeground(map) {
    const c = this.ctx;
    const gradient = c.createLinearGradient(0, 0, this.width * 0.68, 0);
    const rgb = map === 'moon' ? '30,43,59' : map === 'desert' ? '241,220,189' : map === 'alpine' ? '218,233,237' : map === 'volcano' ? '76,65,64' : map === 'forest' ? '190,217,187' : map === 'canyon' ? '236,194,159' : map === 'coast' ? '204,235,231' : '222,235,218';
    gradient.addColorStop(0, `rgba(${rgb},.95)`); gradient.addColorStop(0.6, `rgba(${rgb},.57)`); gradient.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = gradient; c.fillRect(0, 0, this.width * 0.7, this.height);
  }
}

/** Original vector silhouettes share the paint/rim/decal choices with race art. */
export function vehicleSVG(type = 'jeep', style = {}) {
  const color = /^#[0-9a-f]{6}$/i.test(style.paint || '') ? style.paint : vehicleColors[type] || vehicleColors.jeep;
  const silhouettes = {
    scuderia: {
      body: 'M29 35L61 38L59 49L33 51ZM48 78L80 57L91 37H102L109 62H133L140 57L211 76L219 71L222 88H43Z',
      glass: '', radius: 18, seat: [118,52,.82], openFrame: true,
      extra: '<path d="M43 49L44 78M105 54Q130 48 135 52L141 60M43 87H221" stroke="#131821" stroke-width="4"/>' +
        '<path d="M32 37L60 40M88 45L83 56L95 78L133 80M97 66L102 73M103 65L108 72M109 65L114 72" stroke="white" stroke-width="3"/>' +
        '<path d="M145 65L151 62L155 64L150 74L145 73L149 66ZM194 79L204 75L210 80Z" fill="white"/>',
    },
    jeep: { body:'M37 61H76L91 39H145L164 61H199V83H37Z', glass:'M83 59L97 44H141L155 59Z', extra:'<path d="M78 36H147" stroke="#ebe5cc" stroke-width="7" stroke-linecap="round"/>', radius:19 },
    buggy: { body:'M25 76L51 65L84 68L101 76H146L170 64L198 70L215 82H32Z', glass:'', extra:'<path d="M56 72L79 25L98 20H144L177 72M79 30L153 76" stroke="#344e41" stroke-width="5" stroke-linecap="round"/>', radius:18 },
    truck: { body:'M23 57H94L99 26H144L164 58H211V83H23Z', glass:'M105 32H140L153 57H102Z', extra:'<path d="M30 54V45H87V54" stroke="#344e41" stroke-width="4"/>', radius:22 },
    rally: { body:'M25 65L60 58L90 24H143L173 57L208 64L214 85H24Z', glass:'M73 57L96 30H139L161 57Z', extra:'<path d="M28 56H58M34 56V64" stroke="#344e41" stroke-width="5"/>', radius:17 },
    monster: { body:'M33 47L63 42L83 20H141L161 44H201V69H33Z', glass:'M67 41L89 25H137L148 42Z', extra:'<path d="M83 17H142" stroke="#344e41" stroke-width="8"/><path d="M71 69L95 82H144L170 69" stroke="#596f58" stroke-width="5"/>', radius:27 },
    crawler: { body:'M24 77L58 64L91 73H146L171 62L210 75L204 84H29Z', glass:'', extra:'<path d="M39 75L81 24H133L187 75M81 24L148 78M134 24L73 77" stroke="#344e41" stroke-width="5"/>', radius:24 },
    rover: { body:'M26 68H211V85H26Z', glass:'M65 66V51A52 36 0 0 1 169 51V66Z', extra:'<path d="M55 64L45 23M165 42V64M110 19V64" stroke="#8bada2" stroke-width="3"/><path d="M32 52H58V65H32Z" fill="#5a7580"/>', radius:21 },
    hotrod: { body:'M29 65L62 57L82 29H116L141 61L208 65L216 85H27Z', glass:'M72 57L87 34H112L129 59Z', extra:'<path d="M151 60V45H183V61" fill="#9caa9a" stroke="#344e41" stroke-width="3"/><path d="M154 46V37M165 46V37M178 46V37" stroke="#344e41" stroke-width="6"/>', radius:19 },
    atv: { body:'M35 76L48 59H80L94 74H141L158 58L194 62L208 78L180 83L153 75H87L61 84Z', glass:'', extra:'<path d="M76 72H122" stroke="#293c40" stroke-width="8" stroke-linecap="round"/><path d="M140 72L149 45H166M45 55H76" stroke="#344e41" stroke-width="4" stroke-linecap="round"/>', radius:20 },
    pickup: { body:'M24 56H93L99 25H137L158 58L207 64L216 83H24Z', glass:'M104 31H134L147 56H101Z', extra:'<path d="M28 54H89" stroke="#dce6d2" stroke-width="5"/><path d="M96 61V79H151V61" stroke="#344e41" stroke-width="2"/>', radius:21 },
    supercar: { body:'M21 71L58 62L92 38H136L174 65L218 72V87H22Z', glass:'M73 63L97 43H132L158 63Z', extra:'<path d="M20 62H52M27 62V73" stroke="#344e41" stroke-width="5"/><path d="M25 86H218" stroke="#253641" stroke-width="5"/><path d="M62 73L79 69L76 82H61Z" fill="#253641"/>', radius:17 },
    safari: { body:'M23 83V33L32 25H145L167 59L211 65L218 83Z', glass:'M34 32H63V56H34ZM69 32H96V56H69ZM102 32H141L155 56H102Z', extra:'<path d="M31 21H148M39 21V27M139 21V27" stroke="#344e41" stroke-width="5"/><path d="M45 17H81M88 17H117" stroke="#b19b6d" stroke-width="8"/><circle cx="25" cy="62" r="14" fill="#344e41" stroke="#a9b49a" stroke-width="3"/>', radius:22 },
    rallyvan: { body:'M25 82V36Q25 24 36 24H186Q204 24 211 49L214 82Z', glass:'M34 31H71V54H34ZM77 31H113V54H77ZM119 31H155V54H119ZM161 31H193L202 54H161Z', extra:'<path d="M26 59H209" stroke="#fff5d7" stroke-width="5"/><path d="M62 26V16H168V26" stroke="#344e41" stroke-width="4"/><path d="M32 17L51 12H169L205 17L173 20H44Z" fill="#f4ad51" stroke="#344e41" stroke-width="2"/>', radius:19, seat:[174,41,.8] },
    snowcat: { body:'M21 81V47H68L78 21H138L159 52L192 56V81Z', glass:'M83 27H134L148 50H76Z', extra:'<path d="M21 65H192M177 72H213" stroke="#304959" stroke-width="8"/><path d="M221 52L207 55L214 86H230Z" fill="#f0b246" stroke="#344e41" stroke-width="3"/><path d="M82 16H97" stroke="#cf5149" stroke-width="6"/>', radius:24 },
    tractor: { body:'M30 77V56H83L95 75H118L123 48H197V77Z', glass:'', extra:'<path d="M74 58V15M63 15H137M163 48V20H170" stroke="#344e41" stroke-width="5"/><path d="M124 54H197M63 15H137" stroke="#f4c659" stroke-width="4"/><path d="M149 61V70M156 61V70M163 61V70M170 61V70" stroke="#344e41" stroke-width="3"/>', radius:25, seat:[96,55,1], lamp:[183,58] },
    deserttruck: { body:'M19 82V42L42 24H110V18H178L204 33L221 81Z', glass:'M118 25H173L196 39L201 53H118Z', extra:'<path d="M22 59H96L128 49H213" stroke="#fff0b9" stroke-width="4"/><g fill="#273c4f" stroke="#b39857" stroke-width="3"><circle cx="49" cy="41" r="14"/><circle cx="84" cy="41" r="14"/></g>', radius:23, seat:[139,36,.85] },
    speedster: { body:'M27 83Q20 48 71 49Q90 71 127 50Q215 43 214 83Z', glass:'M121 31H132L140 52H128Z', extra:'<path d="M147 57V66M153 57V66M159 57V66M165 57V66" stroke="#344e41" stroke-width="3"/><circle cx="203" cy="61" r="6" fill="#fff2cb" stroke="#344e41" stroke-width="3"/>', radius:19, seat:[97,43,1], lamp:null },
    formula: { body:'M30 82L85 38H96L106 64H149L224 81L170 87H41Z', glass:'', extra:'<path d="M31 84L27 45H57M93 60H136L144 67M190 79H227V86H200" stroke="#283f48" stroke-width="5"/><path d="M20 43L53 45M77 61L91 46" stroke="#7be6da" stroke-width="4"/>', radius:18, seat:[119,51,.8], lamp:null },
    dirtbike: { body:'M28 50L140 47L133 76H94L86 59H45ZM157 50H190L207 56H159Z', glass:'', extra:'<path d="M69 84L105 57L95 75H128L148 42L177 84M147 42L144 33H128M61 48H113" stroke="#344e41" stroke-width="5" stroke-linecap="round"/><circle cx="107" cy="71" r="9" stroke="#354652" stroke-width="4" fill="#cbd5d4"/>', radius:20, seat:[104,28,1], openFrame:true },
    ev: { body:'M32 82V53L56 24H140L171 53L203 59L210 82Z', glass:'M41 53L59 30H94V53ZM100 30H137L161 53H100Z', extra:'<path d="M57 25H140M96 82H143" stroke="#83eee1" stroke-width="5"/><circle cx="80" cy="61" r="5" fill="#27414b" stroke="#81ede2" stroke-width="2"/>', radius:20 },
    amphibian: { body:'M15 53L140 59L227 46L195 77L166 84H46Z', glass:'M143 33H155L173 56H158Z', extra:'<path d="M60 54L84 22H105M23 61L139 66L208 56" stroke="#344e41" stroke-width="4"/><circle cx="44" cy="51" r="11" stroke="#dd6940" stroke-width="7" fill="#ffefc9"/>', radius:23, seat:[119,41,1], lamp:[193,58] },
    firetruck: { body:'M19 81V28H139V24H205L219 81Z', glass:'M145 30H198L207 54H145Z', extra:'<path d="M27 35H62V57H27ZM68 35H103V57H68Z" fill="#a0b3b8" stroke="#344e41" stroke-width="2"/><path d="M20 62H217" stroke="#fff4b6" stroke-width="4"/><path d="M25 14H174V22H25ZM40 14V22M60 14V22M80 14V22M100 14V22M120 14V22M140 14V22M160 14V22" stroke="#405968" stroke-width="3"/><path d="M183 20H198" stroke="#e06148" stroke-width="7"/>', radius:22, seat:[162,39,.84] },
  };
  const art = silhouettes[type] || trackSilhouette(type) || silhouettes.jeep;
  const rim = style.rims || (type === 'expedition' ? 'beadlock' : type === 'scuderia' ? 'sport' : 'classic');
  const radius = art.radius;
  const wheels = [67,174].map(x => `<g><circle cx="${x}" cy="84" r="${radius}" fill="#293f34" stroke="#4b604d" stroke-width="4"/><circle cx="${x}" cy="84" r="${radius*.53}" fill="${rim === 'beadlock' ? '#baa46c' : '#c7ccb6'}"/><circle cx="${x}" cy="84" r="${radius*.36}" fill="#586e5c"/>${Array.from({length:rim === 'sport' ? 8 : 5},(_,i)=>{const a=i/(rim === 'sport' ? 8 : 5)*Math.PI*2;return `<path d="M${x+Math.cos(a)*2} ${84+Math.sin(a)*2}L${x+Math.cos(a)*radius*.33} ${84+Math.sin(a)*radius*.33}" stroke="#d1d5bc" stroke-width="2"/>`;}).join('')}<circle cx="${x}" cy="84" r="3" fill="${color}"/></g>`).join('');
  const decal = style.decal === 'stripes' ? '<path d="M94 74H143M94 79H143" stroke="#fff0c8" stroke-width="2"/>' : style.decal === 'flames' ? '<path d="M93 80L106 66L109 75L122 64L121 78L144 70L137 80Z" fill="#f4d06d"/>' : style.decal === 'number' ? `<rect x="104" y="65" width="25" height="18" rx="2" fill="#f5ecd1"/><text x="116.5" y="78" fill="#344e41" text-anchor="middle" font-family="Arial" font-size="12" font-weight="bold">${RACE_NUMBER}</text>` : '';
  const sidewalls = type === 'scuderia' ? '<g stroke="#ffda44" stroke-width="2"><circle cx="67" cy="84" r="16"/><circle cx="174" cy="84" r="16"/></g>' : '';
  const a=driverAppearance(style.driver);
  const [seatX, seatY, seatSize] = art.seat || (type === 'atv' ? [102, 32, 1] : type === 'supercar' ? [112, 48, .7] : [112, 38, 1]);
  const driver=style.driver ? `<g transform="translate(${seatX} ${seatY}) scale(${seatSize})"><path d="M-5 18L-7 7H6L10 18" fill="${a.color}"/><circle cy="0" r="7" fill="${a.skin}"/><path d="M-8 0Q-9-12 0-12Q10-11 9 0H-1L-6 3Z" fill="${a.helmet}" stroke="#344e41" stroke-width="1.3"/><path d="M-1-11L2-1" stroke="${a.accent}" stroke-width="3"/><path d="M4 10L13 12L18 7" stroke="${a.color}" stroke-width="4" stroke-linecap="round"/></g>` : '';
  const [lampX, lampY] = art.lamp || [196, 66];
  const headlight = art.lamp === null ? '' : `<rect x="${lampX}" y="${lampY}" width="12" height="7" rx="2" fill="#f8e4a8"/>`;
  const sill = art.openFrame ? '' : '<path d="M32 83H211" stroke="#2f483d" stroke-width="5" stroke-linecap="round"/>' + headlight;
  return `<svg viewBox="0 0 240 116" fill="none" aria-hidden="true"><ellipse cx="120" cy="107" rx="98" ry="6" fill="#233d3310"/><path d="${art.body}" fill="${color}" stroke="#344e41" stroke-width="2" stroke-linejoin="round"/>${art.glass ? `<path d="${art.glass}" fill="#bfdcd2" stroke="#344e41" stroke-width="2"/>` : ''}${driver}${art.extra}${sill}${decal}${wheels}${sidewalls}</svg>`;
}

export function mapSVG(map) {
  if (map === 'straight') return straightLandscape();
  if (map === 'street') return streetLandscape();
  const p = palettes[map] || palettes.meadow;
  const details = {
    meadow: '<path d="M62 113V70M46 94L62 62L78 94ZM50 105L62 82L74 105Z" fill="#507b65" stroke="#507b65" stroke-width="3"/>',
    alpine: '<path d="M48 54L74 28L105 57L82 48L74 56L64 46Z" fill="#edf5ef"/>',
    volcano: '<path d="M64 47L74 28L88 47L81 44L78 58L70 46Z" fill="#df9b6e"/>',
    forest: '<path d="M0 112L20 50L40 112ZM27 111L51 32L75 111ZM65 112L90 47L115 112ZM190 118L219 36L248 118ZM233 121L268 45L302 121Z" fill="#345e48"/><path d="M50 113V61M219 119V61" stroke="#325441" stroke-width="5"/>',
    canyon: '<path d="M0 100L16 53H55L64 30H103L119 102ZM164 108L179 55H220L232 42H261L280 108Z" fill="#ac6c52"/><path d="M17 64H112M8 84H117M180 70H269M173 88H273" stroke="#db9a70" stroke-width="5"/>',
    coast: '<path d="M0 72H320V124H0Z" fill="#77bccb"/><path d="M22 87H66M100 96H157M224 84H286" stroke="#dbefe2" stroke-width="3"/><path d="M245 81V48L270 78H234L240 84H265" fill="#fff0cd"/><path d="M67 120Q79 80 67 61" stroke="#917754" stroke-width="6"/><path d="M67 61Q44 40 28 62M67 61Q93 39 110 65M67 61Q48 62 43 82M67 61Q90 64 93 82" stroke="#4a805d" stroke-width="7" stroke-linecap="round"/>',
  };
  return `<svg viewBox="0 0 320 140" fill="none" aria-hidden="true"><rect width="320" height="140" fill="${p.sky}"/><circle cx="251" cy="33" r="18" fill="${p.sun}"/><path d="M0 93L74 28L148 94L217 54L320 107V140H0Z" fill="${p.far}"/>${details[map] || ''}<path d="M0 114Q69 62 123 108T246 91T320 101V140H0Z" fill="${p.near}" fill-opacity="${map==='coast'?.42:1}"/><path d="M0 125Q53 100 109 123T219 113T320 107V140H0Z" fill="${p.dirt}"/><path d="M0 125Q53 100 109 123T219 113T320 107" stroke="${p.grass}" stroke-width="8"/></svg>`;
}
