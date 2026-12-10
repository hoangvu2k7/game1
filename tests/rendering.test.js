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

test('arena finish marker follows the race target measured from the starting position', () => {
  const posts = [], captions = [], sampled = [];
  const context = {
    save() {}, restore() {}, beginPath() {}, roundRect() {}, fill() {}, stroke() {},
    lineTo() {}, fillRect() {}, translate() {}, rotate() {},
    moveTo(x, y) { posts.push({ x, y }); },
    fillText(text) { captions.push(text); },
  };
  const renderer = Object.assign(Object.create(GameRenderer.prototype), {
    ctx: context, width: 640, height: 360, scale: 1, cameraX: 0, cameraY: 0,
    roadHeight(x) { sampled.push(x); return 0; }, slope: () => 0,
  });
  renderer.drawFinishLine(300, 12);
  assert.equal(sampled[0], 312, 'finish must use the same origin as physics distance');
  assert.equal(posts[0].x, 312);
  assert.deepEqual(captions, ['ĐÍCH · 300 m']);

  posts.length = 0; sampled.length = 0;
  renderer.drawFinishLine(500, 12);
  assert.equal(sampled[0], 512);
  assert.equal(posts[0].x, 512, 'a new race target must move the visible finish');
  const count = captions.length;
  renderer.drawFinishLine(null, 12);
  renderer.drawFinishLine(10000, 12);
  assert.equal(captions.length, count, 'solo races and distant markers should not draw a finish');
});

test('arena names remain opaque and separate when four cars overlap', () => {
  const badges = [], names = [];
  const context = {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {},
    roundRect(x, y, width, height) { badges.push({ x, y, width, height }); },
    measureText(text) { return { width: text.length * 6 }; },
    fillText(text) { names.push({ text, alpha: this.globalAlpha }); },
  };
  const renderer = Object.assign(Object.create(GameRenderer.prototype), {
    ctx: context, width: 568, height: 320, scale: 30, cameraX: 0, cameraY: 0,
  });
  renderer.drawPlayerLabels(['Bạn Một', 'Đối Thủ Hai', 'Đối Thủ Ba', 'Đối Thủ Bốn'].map((name, index) => ({
    name, self: index === 0, state: { x: 6, y: 0, angle: 0, wheels: [] },
  })));
  assert.equal(names.length, 4);
  assert.equal(names[0].text, 'Bạn Một (bạn)');
  assert.ok(names.every(name => name.alpha === 1), 'ghost-car transparency must not fade names');
  for (const [index, badge] of badges.entries()) {
    assert.ok(badge.x >= 8 && badge.x + badge.width <= renderer.width - 8);
    assert.ok(badge.y >= 8, 'badges must remain inside the viewport');
    for (const previous of badges.slice(0, index)) {
      const overlaps = badge.x < previous.x + previous.width && badge.x + badge.width > previous.x && badge.y < previous.y + previous.height && badge.y + badge.height > previous.y;
      assert.equal(overlaps, false, 'names must remain readable when cars occupy the same position');
    }
  }
});
