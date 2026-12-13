import { terrainHeight, VEHICLE_TUNING } from './physics.js';
import { RACE_NUMBER } from './catalog.js';
import { drawAlternateBody } from './vehicle-art.js';
import { drawJeepBody, drawJeepBodyLayer } from './jeep-art.js';
import { drawDriver, driverAppearance } from './driver-art.js';
import { drawWheelArt } from './wheel-art.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const QUALITY = Object.freeze({
  low: { dpr: 1, pixels: 480000, terrainStep: 10, detailStep: 2.1, mountainStep: 18, rockRows: 2, strata: 2, treeStep: 80, particles: 48, tracks: 72, dustInterval: 0.12, backgroundInterval: 1 / 20 },
  medium: { dpr: 1.25, pixels: 1100000, terrainStep: 8, detailStep: 1.55, mountainStep: 14, rockRows: 2, strata: 3, treeStep: 64, particles: 96, tracks: 144, dustInterval: 0.08, backgroundInterval: 1 / 25 },
  high: { dpr: 2, pixels: 3000000, terrainStep: 5, detailStep: 1, mountainStep: 8, rockRows: 4, strata: 5, treeStep: 43, particles: 220, tracks: 300, dustInterval: 0.045, backgroundInterval: 1 / 40 },
});
const QUALITY_NAMES = ['low', 'medium', 'high'];
const BODY_BOUNDS = Object.freeze({ x: -2.3, y: -1.85, width: 4.7, height: 2.6 });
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
  meadow: { sky: '#e9ebd5', skyTop: '#b7d7d7', sun: '#fff0bd', far: '#bdcfc3', middle: '#8eb4a1', near: '#5e9076', trees: '#3d7059', grass: '#637c42', edge: '#b9c878', dirt: '#a98a61', strata: '#7f6b50', rock: '#82715a', cloud: '#fff6df' },
  desert: { sky: '#f0dcc0', skyTop: '#edcfac', sun: '#ffe7a5', far: '#e5bf96', middle: '#d3a27c', near: '#b97b5f', trees: '#90725b', grass: '#dbb16c', edge: '#f4d294', dirt: '#bf8b5e', strata: '#a87450', rock: '#a87554', cloud: '#fff1d7' },
  moon: { sky: '#263244', skyTop: '#172335', sun: '#ece9ca', far: '#3c4a60', middle: '#4c5b70', near: '#617080', trees: '#7a8790', grass: '#a2a8a4', edge: '#cbd0c5', dirt: '#7b858b', strata: '#626f79', rock: '#64707b', cloud: '#bfcbd1' },
  alpine: { sky: '#dce9ed', skyTop: '#b9d5e1', sun: '#f7edc5', far: '#bacfd9', middle: '#93b0bf', near: '#6f929f', trees: '#4e757b', grass: '#e3e9df', edge: '#fbfff6', dirt: '#809190', strata: '#687c7d', rock: '#a7b9b4', cloud: '#f6faf6' },
  volcano: { sky: '#805d57', skyTop: '#3b3c42', sun: '#eaa06e', far: '#755a58', middle: '#614e50', near: '#4c4948', trees: '#3f4440', grass: '#65554a', edge: '#df8a51', dirt: '#5e5750', strata: '#454a48', rock: '#a97151', cloud: '#c4a18b' },
  forest: { sky: '#d6e7ce', skyTop: '#7eaea2', sun: '#f6e0a2', far: '#a4bda0', middle: '#698f76', near: '#3a6755', trees: '#244e40', grass: '#80a35b', edge: '#b9d088', dirt: '#806c4c', strata: '#554b38', rock: '#84917a', cloud: '#e9efd4' },
  canyon: { sky: '#f2ccaf', skyTop: '#c69492', sun: '#ffe3a1', far: '#d9a185', middle: '#ba7862', near: '#905442', trees: '#6a7050', grass: '#ad874e', edge: '#f0c189', dirt: '#b67450', strata: '#774b3d', rock: '#cb966e', cloud: '#ffe6ca' },
  coast: { sky: '#d8eff0', skyTop: '#8bc5da', sun: '#fff0ba', far: '#96c9d1', middle: '#64aebc', near: '#3a899b', trees: '#437d62', grass: '#b1be7b', edge: '#f2dfaa', dirt: '#c0aa7d', strata: '#8d8064', rock: '#9ca79b', cloud: '#f5fae9' },
};
export const vehicleColors = { jeep: '#ec7249', buggy: '#e4b33b', truck: '#75a5a0', rally: '#cd6154', monster: '#8da352', crawler: '#bc8b54', rover: '#c9d5ca', hotrod: '#a86b9f', atv: '#dd7f9d', pickup: '#568faa', supercar: '#cb4d42', safari: '#60856b' };

function rounded(ctx, x, y, w, h, r = 6) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

// Offset the grass-band path along the road normal. A vertical pixel shift
// makes the stroke creep above the road on steep slopes and hide wheel treads.
export function traceRoadBand(ctx, points, offset) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const previous = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - previous.x, dy = next.y - previous.y, length = Math.hypot(dx, dy) || 1;
    const point = points[i], x = point.x - dy / length * offset, y = point.y + dx / length * offset;
    if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = 0; this.height = 0; this.cameraX = 0; this.cameraY = 0;
    this.scale = 40; this.initialized = false; this.shake = 0;
    this.particles = []; this.floaters = []; this.lastDust = 0;
    this.tracks = []; this.lastContacts = [null, null]; this.lastLandingId = 0;
    this.landingContacts = [false, false];
    this.cameraVelocityX = 0; this.cameraVelocityY = 0; this.zoom = 1;
    this.cameraTargetId = null;
    this.impactOffset = 0; this.impactVelocity = 0;
    this.dustSprites = new Map();
    this.bodySprites = new Map(); this.bodySpriteBytes = 0;
    this.terrainSamples = new Float64Array(2048);
    this.terrainSampleKeys = new Float64Array(2048).fill(NaN);
    this.terrainPoints = [];
    this.ridgePoints = [];
    this.terrainCacheMap = null; this.terrainCacheDifficulty = null;
    this.background = null; this.backgroundAge = Infinity; this.backgroundX = NaN;
    this.qualityMode = 'auto';
    const hardware = globalThis.navigator || {};
    const smallDevice = hardware.userAgentData?.mobile || /Android|iPhone|iPad/i.test(hardware.userAgent || '');
    this.initialQuality = hardware.hardwareConcurrency <= 2 || hardware.deviceMemory <= 2 ? 'low'
      : hardware.hardwareConcurrency <= 4 || hardware.deviceMemory <= 4 || smallDevice ? 'medium' : 'high';
    this.quality = this.initialQuality; this.detail = QUALITY[this.quality];
    this.renderMs = 0; this.frameMs = 16.67; this.performanceSamples = 0;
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
    this.dpr = Math.min(window.devicePixelRatio || 1, this.detail.dpr,
      Math.sqrt(this.detail.pixels / Math.max(1, rect.width * rect.height)));
    const width = Math.max(1, Math.round(rect.width * this.dpr));
    const height = Math.max(1, Math.round(rect.height * this.dpr));
    // Reassigning a canvas dimension destroys its backing store and drawing state.
    const backingChanged = this.canvas.width !== width || this.canvas.height !== height;
    if (backingChanged) {
      this.canvas.width = width; this.canvas.height = height;
    }
    if (this.background && (this.background.width !== width || this.background.height !== height)) {
      this.background.width = width; this.background.height = height;
    }
    if (backingChanged || previousWidth !== this.width || previousHeight !== this.height || previousDpr !== this.dpr) {
      this.backgroundAge = Infinity;
      this.onInvalidate?.();
    }
  }

  setQuality(mode = 'auto') {
    if (mode !== 'auto' && !QUALITY[mode]) throw new RangeError('Unknown graphics quality');
    this.qualityMode = mode;
    this.pendingQuality = null;
    this._applyQuality(mode === 'auto' ? this.initialQuality : mode);
    this.slowTime = 0; this.fastTime = 0; this.qualityCooldown = 3;
    return this.getPerformanceStats();
  }

  _applyQuality(tier) {
    if (tier === this.quality) return;
    this.quality = tier; this.detail = QUALITY[tier];
    this.bodySprites.clear(); this.bodySpriteBytes = 0;
    this.resize();
    if (this.particles.length > this.detail.particles) this.particles.splice(0, this.particles.length - this.detail.particles);
    if (this.tracks.length > this.detail.tracks) this.tracks.splice(0, this.tracks.length - this.detail.tracks);
  }

  getPerformanceStats() {
    return { mode: this.qualityMode, tier: this.quality, renderMs: Number(this.renderMs.toFixed(2)),
      frameMs: Number(this.frameMs.toFixed(2)), dpr: Number(this.dpr.toFixed(2)),
      pixels: this.canvas.width * this.canvas.height,
      canvasBytes: 4 * (this.canvas.width * this.canvas.height + (this.background ? this.background.width * this.background.height : 0)) + this.bodySpriteBytes,
      bodySpriteBytes: this.bodySpriteBytes,
      particles: this.particles.length, tracks: this.tracks.length };
  }

  _recordPerformance(renderMs, dt, active) {
    if (!active || dt <= 0 || dt > 0.12 || document.hidden) return;
    const elapsed = Math.min(dt, 0.05);
    const ease = this.performanceSamples++ ? 1 - Math.exp(-elapsed * 2) : 1;
    this.renderMs += (renderMs - this.renderMs) * ease;
    this.frameMs += (dt * 1000 - this.frameMs) * ease;
    if (this.qualityMode !== 'auto') return;
    this.qualityCooldown = Math.max(0, this.qualityCooldown - elapsed);
    // Require sustained pressure; a single landing, resize or tab switch does not lower quality.
    const slow = this.renderMs > 8 || this.frameMs > 23;
    this.slowTime = slow ? this.slowTime + elapsed : Math.max(0, this.slowTime - elapsed * 2);
    this.fastTime = this.renderMs < 4 && this.frameMs < 18.5 ? this.fastTime + elapsed : 0;
    const index = QUALITY_NAMES.indexOf(this.quality);
    if (!this.qualityCooldown && this.slowTime > 1.5 && index > 0) {
      this.pendingQuality = QUALITY_NAMES[index - 1];
      this.qualityCooldown = 6; this.slowTime = 0; this.fastTime = 0;
    } else if (!this.qualityCooldown && this.fastTime > 18 && index < QUALITY_NAMES.indexOf(this.initialQuality)) {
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
    count = Math.max(3, Math.round(count * (this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.75 : 1)));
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

  updateDrivingEffects(car, map, dt, gas) {
    const dustColor = map === 'alpine' ? '#e4efee' : map === 'moon' ? '#a7b1b6' : this.palette.dirt;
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
        const count = Math.round((6 + strength * 10) * (this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.75 : 1));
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
      if (previous && Math.abs(x - previous.x) > (this.quality === 'low' ? 0.26 : 0.13)) {
        if (Math.abs(x - previous.x) < 2) this.tracks.push({ x1: previous.x, y1: previous.y, x2: x, y2: y,
          age: 0, load: clamp(wheel.load ?? 1, 0.35, 2.2) });
        this.lastContacts[i] = { x, y };
      } else if (!previous) this.lastContacts[i] = { x, y };
      if (!emit || car.speed < 2) continue;
      const slope = this.slope(x, map, this.difficulty), normal = Math.hypot(1, slope);
      const scatter = -car.vx * 0.12 - Math.sign(car.vx) * Math.random();
      const lift = 0.4 + Math.random() * 0.6;
      this.particles.push({ x, y: y + 0.05, vx: scatter / normal - slope / normal * lift,
        vy: slope / normal * scatter + lift / normal, age: 0, life: 0.55 + Math.random() * 0.25,
        size: 0.055 + Math.random() * 0.09, color: dustColor, dust: true, gravity: gravity * 0.06 });
    }
    if (emit && gas && car.speed > 3) {
      const c = Math.cos(car.angle), sn = Math.sin(car.angle);
      this.particles.push({ x: car.x - 1.7 * c + 0.12 * sn, y: car.y - 1.7 * sn - 0.12 * c,
        vx: car.vx * 0.25 - 1.6 * c, vy: 0.3 - 1.6 * sn, age: 0, life: 0.4,
        size: 0.055, color: '#d7ded4', dust: true, gravity: -0.4 });
      if (this.boosting) for (let i = 0; i < 2; i++) this.particles.push({
        x: car.x - 1.8 * c, y: car.y - 1.8 * sn - 0.12,
        vx: car.vx * 0.2 - (5 + Math.random() * 3) * c, vy: -(5 + Math.random() * 3) * sn,
        age: 0, life: 0.16 + Math.random() * 0.1, size: 0.07 + Math.random() * 0.1,
        color: i ? '#f7d28a' : '#a3e5ef', gravity: 0 });
    }
    if (this.tracks.length > this.detail.tracks) this.tracks.splice(0, this.tracks.length - this.detail.tracks);
    if (this.particles.length > this.detail.particles) this.particles.splice(0, this.particles.length - this.detail.particles);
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
      this.backgroundAge = Infinity;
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
    this.scale = home ? Math.min(clamp(w / 23, 28, 53), h / 7.8) : Math.min(clamp(w / 27, 26, 44), h / 8.5) * this.zoom;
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
      const targetX = state.x + lookAhead - w * (w < 650 ? 0.33 : 0.31) / this.scale;
      const roadY = (this.roadHeight(state.x + 2, map, this.difficulty) + this.roadHeight(state.x + 5, map, this.difficulty)) * 0.5;
      const targetY = state.y * 0.78 + (roadY + 1.2) * 0.22 + clamp((state.vy || 0) * 0.045, -0.3, 0.5);
      if (!this.initialized) { this.cameraX = targetX; this.cameraY = targetY; this.initialized = true; }
      [this.cameraX, this.cameraVelocityX] = followSpring(this.cameraX, this.cameraVelocityX, targetX, 11, effectDt);
      [this.cameraY, this.cameraVelocityY] = followSpring(this.cameraY, this.cameraVelocityY, targetY, 7.5, effectDt);
    }
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.palette = palettes[map] || palettes.meadow;
    if (!home && effectDt > 0) this.updateDrivingEffects(car, map, effectDt, gas);
    [this.impactOffset, this.impactVelocity] = followSpring(this.impactOffset, this.impactVelocity, 0, 15, effectDt);
    c.save();
    if (!this.reducedMotion) c.translate(0, this.impactOffset * this.scale);
    if (this.shake > 0.01 && !this.reducedMotion) {
      const phase = (car.time || 0) * 91;
      c.translate(Math.sin(phase) * this.shake * 0.5, Math.sin(phase * 1.73) * this.shake * 0.5);
    }
    this.shake *= Math.exp(-effectDt * 9);
    this.drawBackground(map, time, effectDt);
    this.drawTerrain(map);
    this.drawTracks(effectDt);
    this.drawScenery(map, home);
    if (!home) this.drawFinishLine(options.finishDistance, state.startX);
    if (!home) this.drawPickups(pickups, time);
    else this.drawHomeCoins(car, time, map);
    this.drawShadows(car, map);
    this.drawVehicle(car, vehicle, time);
    if (!home && opponents.length) {
      const ownStyle = this.style, ownParts = this.parts;
      for (const opponent of opponents) {
        if (!opponent?.state || !Number.isFinite(opponent.state.x)) continue;
        if (!this.isVehicleVisible(opponent.state)) continue;
        this.style = opponent.style || { paint: '#65b9d2' };
        this.parts = opponent.parts || ownParts;
        c.save(); c.globalAlpha = opponent.status === 'crashed' ? 0.42 : 0.78;
        this.drawShadows(opponent.state, map);
        this.drawVehicle(opponent.state, Object.hasOwn(VEHICLE_TUNING, opponent.vehicle) ? opponent.vehicle : 'jeep', time);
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
    const shade = c.createLinearGradient(0, h - 65, 0, h);
    shade.addColorStop(0, 'rgba(19,44,34,0)'); shade.addColorStop(1, map === 'moon' ? 'rgba(10,20,35,.28)' : 'rgba(34,49,30,.18)');
    c.fillStyle = shade; c.fillRect(0, h - 65, w, 65);
    c.restore();
    this._recordPerformance(performance.now() - renderStarted, displayDt, mode === 'playing' || home);
  }

  drawBackground(map, time, dt) {
    const c = this.ctx;
    this.backgroundAge += dt;
    if (!this.background || this.backgroundMap !== map ||
      this.backgroundAge >= this.detail.backgroundInterval || Math.abs(this.cameraX - this.backgroundX) > 0.6) {
      if (!this.background) {
        this.background = document.createElement('canvas');
        this.background.width = this.canvas.width; this.background.height = this.canvas.height;
      }
      const backgroundContext = this.background.getContext('2d', { alpha: false });
      backgroundContext.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx = backgroundContext;
      try { this.drawSky(map, time); this.drawMountains(map, time); }
      finally { this.ctx = c; }
      this.backgroundMap = map; this.backgroundX = this.cameraX; this.backgroundAge = 0;
    }
    c.drawImage(this.background, 0, 0, this.width, this.height);
  }

  drawSky(map, time) {
    const c = this.ctx, w = this.width, h = this.height, p = this.palette;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, p.skyTop); g.addColorStop(0.8, p.sky);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const sunX = w * 0.78 - this.cameraX * 0.05, sunY = h * 0.22;
    const halo = c.createRadialGradient(sunX, sunY, h * 0.025, sunX, sunY, h * 0.66);
    halo.addColorStop(0, map === 'moon' ? '#c6d3df25' : '#ffe8ac8a');
    halo.addColorStop(0.3, map === 'moon' ? '#b5cad518' : '#ffedbb45');
    halo.addColorStop(1, '#fff0cc00');
    c.fillStyle = halo; c.fillRect(0, 0, w, h);
    if (map !== 'moon' && map !== 'volcano') {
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
    if (map === 'moon') {
      for (let i = 0; i < (this.quality === 'low' ? 30 : 55); i++) {
        const sx = ((i * 149.7 + 18) % w), sy = ((i * 63.4) % (h * 0.57));
        c.fillStyle = `rgba(236,242,231,${0.25 + 0.35 * Math.sin(time * 0.8 + i) ** 2})`;
        c.beginPath(); c.arc(sx, sy, i % 5 ? 1 : 1.6, 0, TAU); c.fill();
      }
      c.fillStyle = '#d2dbbd'; c.beginPath(); c.arc(w * 0.28, h * 0.18, 15, 0, TAU); c.fill();
      c.fillStyle = '#779b94'; c.beginPath(); c.ellipse(w * 0.28 - 3, h * 0.18, 7, 12, 0.5, 0, TAU); c.fill();
    } else {
      this.cloud(w * 0.15 - (this.cameraX * 0.4 % (w + 180)), h * 0.19, 1);
      this.cloud(w * 0.53 - (this.cameraX * 0.2 % (w + 180)), h * 0.12, 0.75);
      this.cloud(w * 0.98 - (this.cameraX * 0.3 % (w + 180)), h * 0.29, 0.8);
      c.strokeStyle = '#658778'; c.lineWidth = 1.5; c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const bx = w * 0.55 + i * 17 - this.cameraX * 0.12, by = h * 0.25 + Math.sin(i * 2) * 12;
        const wing = 3 + Math.sin(time * 2 + i) * 1.4;
        c.beginPath(); c.moveTo(bx - 5, by - wing); c.quadraticCurveTo(bx - 2, by - wing - 1, bx, by); c.quadraticCurveTo(bx + 2, by - wing - 1, bx + 5, by - wing); c.stroke();
      }
    }
    if (map === 'volcano') {
      for (let i = 0; i < (this.quality === 'low' ? 12 : 22); i++) {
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

  drawMountains(map) {
    const c = this.ctx, w = this.width, h = this.height, p = this.palette;
    for (let layer = 0; layer < 3; layer++) {
      const baseline = h * (0.54 + layer * 0.105);
      const period = layer === 0 ? 620 : layer === 1 ? 480 : 350;
      const shift = this.cameraX * (0.5 + layer * 0.85);
      const mountain = c.createLinearGradient(0, baseline - h * 0.2, 0, baseline + h * 0.24);
      mountain.addColorStop(0, layer === 0 ? p.far : layer === 1 ? p.middle : p.near);
      mountain.addColorStop(1, layer === 0 ? p.sky : layer === 1 ? p.far : p.middle);
      c.fillStyle = mountain;
      const ridge = this.ridgePoints;
      let ridgeCount = 0;
      c.beginPath(); c.moveTo(-20, h);
      for (let sx = -20; sx <= w + 20; sx += this.detail.mountainStep) {
        const x = sx + shift;
        const wave = Math.sin(x / period * TAU) * 0.55 + Math.sin(x / (period * 0.58) * TAU + layer) * 0.23;
        const profile = map === 'desert' ? Math.abs(wave) : map === 'canyon' ? Math.round(wave * 3) / 3 : wave;
        const yy = baseline - profile * h * (map === 'coast' ? 0.07 - layer * 0.015 : 0.18 - layer * 0.025);
        const point = ridge[ridgeCount] || (ridge[ridgeCount] = { x: 0, y: 0 });
        point.x = sx; point.y = yy; ridgeCount++;
        c.lineTo(sx, yy);
      }
      c.lineTo(w + 20, h); c.closePath(); c.fill();
      c.save(); c.clip();
      c.strokeStyle = map === 'moon' || map === 'volcano' ? '#d9d9cb0c' : '#f5efce16'; c.lineWidth = 1.2;
      for (let i = 4; i < ridgeCount; i += 12) {
        const point = ridge[i];
        c.beginPath(); c.moveTo(point.x, point.y); c.bezierCurveTo(point.x - 18, point.y + 12, point.x - 24, point.y + 40, point.x - 65, baseline + h * 0.15); c.stroke();
      }
      const mist = c.createLinearGradient(0, baseline - h * 0.01, 0, baseline + h * 0.22);
      mist.addColorStop(0, p.sky + '00'); mist.addColorStop(1, p.sky + (layer === 2 ? '18' : '59'));
      c.fillStyle = mist; c.fillRect(0, baseline - h * 0.01, w, h * 0.3);
      if (map === 'alpine' && layer < 2) {
        // Keep the snow inside the ridge clip and move it with this mountain layer.
        const snowLine = baseline - h * (layer ? .07 : .09);
        c.fillStyle = layer ? '#e4efee' : '#dbe8e9'; c.globalAlpha = .72;
        c.beginPath(); c.moveTo(-64, 0);
        for (let x = -(shift % 64) - 64; x <= w; x += 64) {
          c.lineTo(x, snowLine); c.lineTo(x + 18, snowLine + h * .02);
          c.lineTo(x + 33, snowLine - h * .01); c.lineTo(x + 45, snowLine + h * .012);
          c.lineTo(x + 64, snowLine);
        }
        c.lineTo(w + 64, 0); c.closePath(); c.fill();
      }
      c.restore();
      if (layer === 1 && map === 'meadow') {
        c.save(); c.globalAlpha = 0.42; c.fillStyle = '#c2d5bc';
        c.beginPath(); c.moveTo(w * 0.39, h * 0.59); c.bezierCurveTo(w * 0.52, h * 0.36, w * 0.55, h * 0.42, w * 0.64, h * 0.52); c.bezierCurveTo(w * 0.55, h * 0.51, w * 0.47, h * 0.63, w * 0.39, h * 0.59); c.fill(); c.restore();
      }
    }
    if (map === 'meadow' || map === 'alpine' || map === 'forest') {
      for (let i = -1; i <= Math.ceil(w / this.detail.treeStep) + 1; i++) {
        const shift = (this.cameraX * 2) % this.detail.treeStep;
        const x = i * this.detail.treeStep - shift;
        const y = h * 0.66 + Math.sin((x + this.cameraX * 2) / 115) * 14;
        this.pine(x, y, (map === 'forest' ? 65 : 34) + Math.sin(i * 4.1) * 16, p.trees, map === 'forest' ? .67 : .5);
      }
    }
    if (map === 'coast') {
      const sea = c.createLinearGradient(0,h*.5,0,h*.83);
      sea.addColorStop(0,'#62b4c8');sea.addColorStop(1,'#aed8cd');
      c.fillStyle=sea;c.fillRect(0,h*.53,w,h*.36);
      c.strokeStyle='#e7f8e677';c.lineWidth=2;
      for(let i=0;i<(this.quality==='low'?5:10);i++){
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

  pine(x, y, height, color, opacity = 1) {
    const c = this.ctx;
    c.save(); c.globalAlpha = opacity; c.fillStyle = color;
    c.fillRect(x - height * 0.027, y - height * 0.4, height * 0.054, height * 0.4);
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const top = y - height + i * height * 0.2;
      const half = height * (0.19 + i * 0.04);
      c.moveTo(x, top); c.lineTo(x + half, top + height * 0.47); c.lineTo(x - half, top + height * 0.47); c.closePath();
    }
    c.fill(); c.restore();
  }

  drawTerrain(map) {
    const c = this.ctx, w = this.width, h = this.height, p = this.palette;
    const points = this.terrainPoints;
    let pointCount = 0;
    for (let sx = -20; sx <= w + 20; sx += this.detail.terrainStep) {
      const x = this.cameraX + sx / this.scale;
      const point = points[pointCount] || (points[pointCount] = { x: 0, y: 0 });
      point.x = sx; point.y = h * 0.66 - (this.roadHeight(x, map, this.difficulty) - this.cameraY) * this.scale;
      pointCount++;
    }
    points.length = pointCount;
    c.beginPath(); c.moveTo(points[0].x, h + 30);
    for (const point of points) c.lineTo(point.x, point.y);
    c.lineTo(w + 20, h + 30); c.closePath();
    const dirt = c.createLinearGradient(0, h * 0.58, 0, h);
    dirt.addColorStop(0, p.dirt); dirt.addColorStop(1, p.strata);
    c.fillStyle = dirt; c.fill();
    c.save(); c.clip();
    c.strokeStyle = p.strata; c.lineWidth = 1; c.globalAlpha = 0.45;
    for (let j = 0; j < this.detail.strata; j++) {
      c.beginPath();
      for (let i = 0; i < points.length; i++) {
        const pt = points[i]; const y = pt.y + 26 + j * 33 + Math.sin((pt.x + this.cameraX * this.scale) / 85 + j * 2) * 9;
        if (!i) c.moveTo(pt.x, y); else c.lineTo(pt.x, y);
      }
      c.stroke();
    }
    const start = Math.floor(this.cameraX / 1.8) - 2;
    c.globalAlpha = 0.3;
    for (let i = start; i < start + w / this.scale / 1.8 + 5; i++) {
      const x = i * 1.8 + Math.sin(i * 3.1) * 0.4;
      const ground = this.roadHeight(x, map, this.difficulty);
      for (let row = 0; row < this.detail.rockRows; row++) {
        const y = ground - 0.7 - row * 0.9 - Math.cos(i * 5.4 + row) * 0.3;
        const pt = this.project(x, y);
        c.fillStyle = row % 2 ? p.rock : '#dfc69a';
        c.beginPath(); c.ellipse(pt.x, pt.y, 2 + (Math.sin(i + row) + 1) * 2, 1.7, Math.sin(i), 0, TAU); c.fill();
      }
    }
    c.restore();
    c.lineCap = 'round'; c.lineJoin = 'round';
    // Keep the solid surface below the exact collision profile. A thick band
    // centered on that profile makes correctly grounded tyres look buried.
    const surfaceWidth = map === 'moon' ? 12 : 16;
    traceRoadBand(c, points, surfaceWidth / 2);
    c.strokeStyle = p.grass; c.lineWidth = surfaceWidth; c.stroke();
    traceRoadBand(c, points, 1.5);
    c.strokeStyle = p.edge; c.lineWidth = 3; c.stroke();
    // Small world-anchored details make speed legible without a scrolling texture.
    const step = (map === 'meadow' ? 0.48 : 0.7) * this.detail.detailStep;
    for (let i = Math.floor(this.cameraX / step) - 1; i < (this.cameraX + w / this.scale) / step + 1; i++) {
      const x = i * step, slope = this.slope(x, map, this.difficulty);
      const pt = this.project(x, this.roadHeight(x, map, this.difficulty));
      const seed = Math.abs(Math.sin(i * 17.17));
      c.save(); c.translate(pt.x, pt.y); c.rotate(-Math.atan(slope));
      // Lit and shaded faces follow the actual road normal.
      c.strokeStyle = slope < 0 ? '#fff0b846' : '#263e3524'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(-step * this.scale * 0.35, 1); c.lineTo(step * this.scale * 0.35, 1); c.stroke();
      if (map === 'meadow') {
        c.strokeStyle = i % 3 ? p.grass : '#d2d492'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, -5); c.lineTo(-2 + seed * 4, -8 - seed * 5); c.stroke();
      } else if (seed > 0.42) {
        c.fillStyle = map === 'alpine' ? '#f8fff4a0' : p.rock;
        c.beginPath(); c.moveTo(-3, -3); c.lineTo(-1, -5 - seed * 3); c.lineTo(3, -4); c.lineTo(4, -2); c.closePath(); c.fill();
        c.strokeStyle = '#fff3d23b'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(-3, -3); c.lineTo(-1, -5 - seed * 3); c.lineTo(3, -4); c.stroke();
      }
      c.restore();
    }
  }

  drawScenery(map, home) {
    const c = this.ctx;
    const first = Math.floor(this.cameraX / 5) - 1;
    const last = Math.ceil((this.cameraX + this.width / this.scale) / 5) + 1;
    for (let i = first; i <= last; i++) {
      const wx = i * 5 + Math.sin(i * 7) * 1.2;
      const p = this.project(wx, this.roadHeight(wx, map, this.difficulty));
      const seed = Math.abs(Math.sin(i * 12.731));
      const showTree = !home || wx < this.cameraX + 5;
      if (map === 'meadow') {
        // A few wildflowers and grass clumps, measured in world space.
        c.strokeStyle = '#587345'; c.lineWidth = 1.4;
        for (let j = 0; j < (this.quality === 'low' ? 2 : 4); j++) {
          c.beginPath(); c.moveTo(p.x + j * 5, p.y - 5); c.quadraticCurveTo(p.x + j * 5 - 1, p.y - 12, p.x + j * 5 + (j % 2 ? -4 : 3), p.y - 16 - seed * 4); c.stroke();
        }
        if (i % 3 === 1) {
          c.fillStyle = '#f4dda5'; c.beginPath(); c.arc(p.x + 4, p.y - 16, 2.5, 0, TAU); c.fill();
        }
        if (i % 5 === 2 && showTree) this.pine(p.x, p.y - 8, this.scale * (1.6 + seed), this.palette.trees);
      } else if (map === 'forest') {
        if (i % 2 === 0 && showTree) {
          this.pine(p.x, p.y - 7, this.scale * (2.3 + seed), this.palette.trees);
        } else {
          c.fillStyle = '#507447'; c.beginPath(); c.ellipse(p.x, p.y - 9, this.scale * .4, this.scale * .18, 0, Math.PI, 0); c.fill();
          c.fillStyle = '#e5bd8b'; c.fillRect(p.x + 8, p.y - 13, 3, 6);
          c.fillStyle = '#cd684b'; c.beginPath(); c.ellipse(p.x + 9, p.y - 13, 5, 3, 0, Math.PI, 0); c.fill();
        }
      } else if (map === 'canyon') {
        const top = p.y - 18 - seed * 17;
        c.fillStyle = '#ac7657'; c.beginPath(); c.moveTo(p.x - 14, p.y - 5); c.lineTo(p.x - 9, top); c.lineTo(p.x + 7, top); c.lineTo(p.x + 13, p.y - 5); c.closePath(); c.fill();
        c.strokeStyle = '#e2b182'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x - 9, p.y - 13); c.lineTo(p.x + 8, p.y - 13); c.stroke();
        if (i % 3 === 0) {
          c.strokeStyle = '#8b925e'; c.beginPath(); c.moveTo(p.x + 21, p.y - 4); c.lineTo(p.x + 16, p.y - 17); c.moveTo(p.x + 21, p.y - 4); c.lineTo(p.x + 27, p.y - 15); c.stroke();
        }
      } else if (map === 'coast') {
        if (i % 3 === 0 && showTree) {
          this.palm(p.x, p.y - 7, this.scale * (1.7 + seed));
        } else {
          c.fillStyle = '#e9dcba'; c.beginPath(); c.ellipse(p.x, p.y - 6, 7, 3, 0, Math.PI, 0); c.fill();
          c.strokeStyle = '#77a284'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(p.x + 15, p.y - 5); c.quadraticCurveTo(p.x + 12, p.y - 14, p.x + 17, p.y - 18); c.stroke();
        }
      } else if (map === 'desert' && i % 3 === 0) {
        const s = this.scale * 0.8;
        c.strokeStyle = '#7c8760'; c.lineWidth = s * 0.19; c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.x, p.y - 5); c.lineTo(p.x, p.y - s * 1.2); c.moveTo(p.x, p.y - s * 0.48); c.lineTo(p.x - s * 0.35, p.y - s * 0.48); c.lineTo(p.x - s * 0.35, p.y - s * 0.85); c.moveTo(p.x, p.y - s * 0.68); c.lineTo(p.x + s * 0.3, p.y - s * 0.68); c.lineTo(p.x + s * 0.3, p.y - s * 1.02); c.stroke();
      } else if (map === 'moon' && i % 2 === 0) {
        c.fillStyle = '#899397'; c.beginPath(); c.ellipse(p.x, p.y - 5, this.scale * 0.25, this.scale * 0.1, 0, Math.PI, 0); c.fill();
      } else if (map === 'alpine') {
        if (i % 3 === 0 && showTree) {
          this.pine(p.x, p.y - 7, this.scale * (1.5 + seed), '#476e72');
          this.pine(p.x, p.y - 7, this.scale * (1.5 + seed), '#e1ece4', .25);
        } else {
          c.fillStyle = '#c7d8d3'; c.beginPath(); c.ellipse(p.x, p.y - 6, this.scale * .23, this.scale * .11, 0, Math.PI, 0); c.fill();
        }
      } else if (map === 'volcano' && i % 2 === 0) {
        c.fillStyle = '#3b4440'; c.beginPath(); c.moveTo(p.x - 12, p.y - 5); c.lineTo(p.x - 3, p.y - 23); c.lineTo(p.x + 11, p.y - 5); c.closePath(); c.fill();
        c.strokeStyle = '#dc9055'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(p.x - 2, p.y - 21); c.lineTo(p.x + 3, p.y - 12); c.lineTo(p.x, p.y - 5); c.stroke();
      }
    }
    const min = this.cameraX, max = min + this.width / this.scale;
    const flagSpacing = home ? 20 : 100;
    for (let x = Math.floor(min / flagSpacing) * flagSpacing; x < max; x += flagSpacing) {
      if (x < 0) continue;
      if (home && x < min + 7) continue;
      const p = this.project(x, this.roadHeight(x, map, this.difficulty));
      c.strokeStyle = map === 'moon' ? '#d6dad4' : '#e7dfbf'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(p.x, p.y - 6); c.lineTo(p.x, p.y - 68); c.stroke();
      c.fillStyle = '#e5784b'; c.beginPath(); c.moveTo(p.x, p.y - 68); c.lineTo(p.x + 30, p.y - 62); c.lineTo(p.x, p.y - 51); c.closePath(); c.fill();
      if (!home) {
        c.font = 'bold 10px monospace'; c.fillStyle = '#365a45'; c.textAlign = 'center';
        c.fillText(x === 0 ? 'START' : x + 'm', p.x, p.y + 28);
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

  drawFinishLine(distance, startX = 6) {
    if (!Number.isFinite(distance) || distance <= 0) return;
    const x = (Number.isFinite(startX) ? startX : 6) + distance;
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
    c.save(); c.translate(p.x, p.y - 5); c.rotate(-Math.atan(this.slope(car.x, map, this.difficulty)));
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
      c.save(); c.translate(contact.x, contact.y - 1); c.rotate(-Math.atan(this.slope(wheel.x, map, this.difficulty)));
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

  jeepBodySprites(color) {
    if (!this.bodySprites || typeof document === 'undefined') return null;
    // Bucket at the unzoomed resolution: camera breathing must not rebuild the
    // artwork. Round upwards so small panel lines stay sharp on HiDPI screens.
    const density = Math.max(16, Math.ceil(this.scale / (this.zoom || 1) * this.dpr / 16) * 16);
    const key = `${color}:${this.quality}:${density}`;
    let sprites = this.bodySprites.get(key);
    if (sprites) {
      this.bodySprites.delete(key); this.bodySprites.set(key, sprites);
      return sprites;
    }
    const width = Math.ceil(BODY_BOUNDS.width * density), height = Math.ceil(BODY_BOUNDS.height * density);
    const bytes = width * height * 8;
    while (this.bodySprites.size && (this.bodySprites.size >= MAX_BODY_SPRITES || this.bodySpriteBytes + bytes > MAX_BODY_BYTES)) {
      const oldest = this.bodySprites.keys().next().value;
      this.bodySpriteBytes -= this.bodySprites.get(oldest).bytes;
      this.bodySprites.delete(oldest);
    }
    sprites = { bytes, width: width / density, height: height / density };
    for (const layer of ['rear', 'front']) {
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const brush = canvas.getContext('2d');
      brush.setTransform(density, 0, 0, density, -BODY_BOUNDS.x * density, -BODY_BOUNDS.y * density);
      drawJeepBodyLayer(brush, color, this.quality, layer);
      sprites[layer] = canvas;
    }
    this.bodySprites.set(key, sprites); this.bodySpriteBytes += bytes;
    return sprites;
  }

  drawJeep(c, time, color, motion, appearance) {
    const sprites = this.jeepBodySprites(color);
    if (!sprites) { drawJeepBody(c, time, color, this.quality, motion, appearance); return; }
    const { x, y } = BODY_BOUNDS;
    // The final row/column may include a fraction of a transparent pixel.
    c.drawImage(sprites.rear, x, y, sprites.width, sprites.height);
    drawDriver(c, -.17, -.13, time, '#d86642', { quality: this.quality, motion, driver: appearance });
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
    if (vehicle === 'jeep') this.drawJeep(c, time, color, motion, this.style.driver);
    else drawAlternateBody(c, vehicle, time, color, this.quality, motion, this.style.driver);
    this.drawDecal(c, vehicle);
    c.restore();
    for (const wheel of car.wheels) this.drawWheel(wheel, vehicle);
  }

  drawWheel(wheel, vehicle) {
    const c = this.ctx, p = this.project(wheel.x, wheel.y), r = wheel.radius * this.scale;
    const roadAngle = wheel.onGround ? Math.atan2(-(wheel.normalX || 0), wheel.normalY || 1) : 0;
    const squash = wheel.onGround ? clamp((wheel.load ?? 1) * 0.019, 0, 0.075) : 0;
    c.save(); c.translate(p.x, p.y); c.rotate(-roadAngle);
    c.translate(0, r * squash); c.scale(1 + squash * 0.5, 1 - squash);
    // The collision circle clips the rotating shoulder lugs and rim highlights.
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
    c.rotate(-wheel.angle + roadAngle);
    drawWheelArt(c, r, { rim: this.style.rims || 'classic',
      paint: this.style.paint || vehicleColors[vehicle] || '#ec7249',
      quality: this.quality, tires: this.parts?.tires || 'allterrain' });
    c.restore();
  }

  drawDecal(c, vehicle) {
    const decal = this.style.decal;
    if (!decal || decal === 'none') return;
    c.save();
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

  drawCoin(x, y, time, phase = 0, value = 5) {
    const c = this.ctx, p = this.project(x, y), r = this.scale * 0.26;
    const sx = 0.7 + Math.sin(time * 2.2 + phase) * 0.2;
    c.save(); c.translate(p.x, p.y + Math.sin(time * 2.8 + phase) * 2); c.scale(sx, 1);
    c.fillStyle = '#c78e29'; c.beginPath(); c.arc(0, 2, r, 0, TAU); c.fill();
    c.fillStyle = '#f2c85b'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.strokeStyle = '#ffe5a0'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, Math.max(0, r - 2.5), 0, TAU); c.stroke();
    c.fillStyle = '#ac7b2c'; c.font = `bold ${Math.round(r * 1.05)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(value === 25 ? '★' : '$', 0, 1);
    c.restore();
  }

  drawPickups(pickups, time) {
    const c = this.ctx;
    for (const item of pickups) {
      if (item.collected || item.x < this.cameraX - 2 || item.x > this.cameraX + this.width / this.scale + 2) continue;
      if (item.type === 'coin') this.drawCoin(item.x, item.y, time, item.x, item.value);
      else {
        const p = this.project(item.x, item.y), s = this.scale;
        c.save(); c.translate(p.x, p.y + Math.sin(time * 2 + item.x) * 2); c.scale(s, s);
        c.fillStyle = '#e85f43'; rounded(c, -0.26, -0.34, 0.52, 0.68, 0.065); c.fill();
        c.strokeStyle = '#a74131'; c.lineWidth = 0.06; c.stroke();
        c.strokeStyle = '#e9d7b5'; c.lineWidth = 0.06; rounded(c, -0.12, -0.48, 0.24, 0.17, 0.04); c.stroke();
        c.fillStyle = '#f5deb5'; c.beginPath(); c.moveTo(0, -0.15); c.bezierCurveTo(-0.28, 0.12, -0.1, 0.24, 0, 0.24); c.bezierCurveTo(0.18, 0.24, 0.19, 0.09, 0, -0.15); c.fill();
        c.restore();
        c.save(); c.globalAlpha = 0.8; c.fillStyle = '#fff3c9'; c.font = 'bold 9px monospace'; c.textAlign = 'center'; c.fillText('TIẾP XĂNG', p.x, p.y - s * 0.7); c.restore();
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
  };
  const art = silhouettes[type] || silhouettes.jeep;
  const rim = style.rims || 'classic';
  const radius = art.radius;
  const wheels = [67,174].map(x => `<g><circle cx="${x}" cy="84" r="${radius}" fill="#293f34" stroke="#4b604d" stroke-width="4"/><circle cx="${x}" cy="84" r="${radius*.53}" fill="${rim === 'beadlock' ? '#baa46c' : '#c7ccb6'}"/><circle cx="${x}" cy="84" r="${radius*.36}" fill="#586e5c"/>${Array.from({length:rim === 'sport' ? 8 : 5},(_,i)=>{const a=i/(rim === 'sport' ? 8 : 5)*Math.PI*2;return `<path d="M${x+Math.cos(a)*2} ${84+Math.sin(a)*2}L${x+Math.cos(a)*radius*.33} ${84+Math.sin(a)*radius*.33}" stroke="#d1d5bc" stroke-width="2"/>`;}).join('')}<circle cx="${x}" cy="84" r="3" fill="${color}"/></g>`).join('');
  const decal = style.decal === 'stripes' ? '<path d="M94 74H143M94 79H143" stroke="#fff0c8" stroke-width="2"/>' : style.decal === 'flames' ? '<path d="M93 80L106 66L109 75L122 64L121 78L144 70L137 80Z" fill="#f4d06d"/>' : style.decal === 'number' ? `<rect x="104" y="65" width="25" height="18" rx="2" fill="#f5ecd1"/><text x="116.5" y="78" fill="#344e41" text-anchor="middle" font-family="Arial" font-size="12" font-weight="bold">${RACE_NUMBER}</text>` : '';
  const a=driverAppearance(style.driver);
  const driver=style.driver ? `<g transform="translate(${type==='atv'?102:112} ${type==='supercar'?48:type==='atv'?32:38}) scale(${type==='supercar'?.7:1})"><path d="M-5 18L-7 7H6L10 18" fill="${a.color}"/><circle cy="0" r="7" fill="${a.skin}"/><path d="M-8 0Q-9-12 0-12Q10-11 9 0H-1L-6 3Z" fill="${a.helmet}" stroke="#344e41" stroke-width="1.3"/><path d="M-1-11L2-1" stroke="${a.accent}" stroke-width="3"/><path d="M4 10L13 12L18 7" stroke="${a.color}" stroke-width="4" stroke-linecap="round"/></g>` : '';
  return `<svg viewBox="0 0 240 116" fill="none" aria-hidden="true"><ellipse cx="120" cy="107" rx="98" ry="6" fill="#233d3310"/><path d="${art.body}" fill="${color}" stroke="#344e41" stroke-width="2" stroke-linejoin="round"/>${art.glass ? `<path d="${art.glass}" fill="#bfdcd2" stroke="#344e41" stroke-width="2"/>` : ''}${driver}${art.extra}<path d="M32 83H211" stroke="#2f483d" stroke-width="5" stroke-linecap="round"/>${decal}<rect x="196" y="66" width="12" height="7" rx="2" fill="#f8e4a8"/>${wheels}</svg>`;
}

export function mapSVG(map) {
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
