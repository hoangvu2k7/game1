import test from 'node:test';
import assert from 'node:assert/strict';
import { GameRenderer, traceRoadBand } from '../renderer.js';

test('terrain bands stay below the collision profile on steep and uneven slopes', () => {
  const road = [
    { x: 0, y: 220 }, { x: 8, y: 213 }, { x: 16, y: 199 },
    { x: 24, y: 204 }, { x: 32, y: 187 },
  ];
  const path = [];
  const context = { beginPath() {}, moveTo(x, y) { path.push({ x, y }); }, lineTo(x, y) { path.push({ x, y }); } };

  const width = 16;
  traceRoadBand(context, road, width / 2);
  assert.equal(path.length, road.length);
  for (let i = 0; i < road.length; i++) {
    const previous = road[Math.max(0, i - 1)], next = road[Math.min(road.length - 1, i + 1)];
    const dx = next.x - previous.x, dy = next.y - previous.y, length = Math.hypot(dx, dy);
    const nx = -dy / length, ny = dx / length;
    const displacement = { x: path[i].x - road[i].x, y: path[i].y - road[i].y };
    const normalOffset = displacement.x * nx + displacement.y * ny;
    assert.ok(Math.abs(normalOffset - width / 2) < 1e-9, `surface band must follow the lower road normal at point ${i}`);
    assert.ok(Math.abs(displacement.x * dx + displacement.y * dy) < 1e-9, `band offset must not slide along the road at point ${i}`);
  }
});

test('low graphics bounds canvas memory on a high resolution display and reuses the background', () => {
  const originalWindow = globalThis.window, originalObserver = globalThis.ResizeObserver;
  globalThis.window = { devicePixelRatio: 3, matchMedia: () => ({ matches: false }) };
  globalThis.ResizeObserver = class { observe() {} };
  try {
    const canvas = { width: 0, height: 0, getContext: () => ({}), getBoundingClientRect: () => ({ width: 3840, height: 2160 }) };
    const renderer = new GameRenderer(canvas);
    renderer.setQuality('high');
    const highPixels = renderer.getPerformanceStats().pixels;
    const background = { width: canvas.width, height: canvas.height };
    renderer.background = background;
    renderer.setQuality('low');
    const stats = renderer.getPerformanceStats();
    assert.ok(stats.pixels < 482000, 'large displays must not create a large canvas in low graphics');
    assert.ok(stats.pixels < highPixels / 5, 'low mode must reduce the backing store materially');
    assert.ok(stats.canvasBytes < 3900000, 'the two RGBA stores must remain below 3.9 MB');
    assert.equal(renderer.background, background, 'quality changes must reuse the cached canvas');
    assert.equal(background.width, canvas.width);
    assert.equal(background.height, canvas.height);
    assert.ok(stats.dpr <= 1);
    renderer.resize();
    assert.equal(renderer.background, background, 'repeated resize notifications cannot allocate a new background');
  } finally {
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalObserver === undefined) delete globalThis.ResizeObserver; else globalThis.ResizeObserver = originalObserver;
  }
});
