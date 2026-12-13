import test from 'node:test';
import assert from 'node:assert/strict';
import { maps } from '../catalog.js';
import { GamePhysics } from '../physics.js';
import { GameRenderer, traceRoadBand, vehicleSVG } from '../renderer.js';
import { drawWheelArt } from '../wheel-art.js';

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
    let invalidations = 0;
    renderer.onInvalidate = () => invalidations++;
    renderer.resize();
    assert.equal(invalidations, 0, 'unchanged observer callbacks must not wake the idle render loop');
    assert.equal(renderer.background, background, 'repeated resize notifications cannot allocate a new background');
    canvas.getBoundingClientRect = () => ({ width: 1920, height: 1080 });
    renderer.resize();
    assert.equal(invalidations, 1, 'viewport changes must wake an idle scene');
    renderer.reset();
    assert.equal(invalidations, 2, 'scene resets must wake an idle scene');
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

function spectatorRenderer() {
  const names = [];
  const context = {
    setTransform() {}, save() {}, restore() {}, translate() {}, beginPath() {},
    moveTo() {}, lineTo() {}, stroke() {}, fill() {}, roundRect() {}, arc() {}, fillRect() {},
    createLinearGradient() { return { addColorStop() {} }; },
    measureText(text) { return { width: text.length * 6 }; },
    fillText(text) { names.push(text); },
  };
  const renderer = Object.assign(Object.create(GameRenderer.prototype), {
    ctx: context, width: 568, height: 320, dpr: 1, reducedMotion: true,
    zoom: 1, cameraTargetId: null, cameraX: 0, cameraY: 0,
    cameraVelocityX: 0, cameraVelocityY: 0, initialized: false,
    particles: [], floaters: [], tracks: [], impactOffset: 0, impactVelocity: 0, shake: 0,
    roadHeight: () => 0,
  });
  for (const method of ['drawBackground', 'drawTerrain', 'drawTracks', 'drawScenery', 'drawFinishLine',
    'drawPickups', 'drawShadows', 'drawVehicle', 'drawParticles', 'updateDrivingEffects', '_recordPerformance']) {
    renderer[method] = () => {};
  }
  return { renderer, names };
}

test('spectator switches snap to a distant car and clear the previous vehicle effects', () => {
  const { renderer } = spectatorRenderer();
  const options = { mode: 'playing', dt: 0, state: { x: 12, y: 2, vx: 0, wheels: [] }, cameraTargetId: 'local' };
  renderer.render(options);
  renderer.particles.push({}); renderer.floaters.push({}); renderer.tracks.push({});
  renderer.lastContacts = [{ x: 12, y: 0 }, { x: 14, y: 0 }];
  renderer.cameraVelocityX = 70; renderer.cameraVelocityY = 10;
  renderer.impactOffset = 4; renderer.impactVelocity = 8;
  const rival = { x: 1200, y: 30, vx: 0, landingId: 7, wheels: [] };
  renderer.render({ ...options, state: rival, cameraTargetId: 'rival' });

  const screen = renderer.project(rival.x, rival.y);
  assert.ok(Math.abs(screen.x - renderer.width * 0.33) < 1e-8, 'new target must appear immediately at the camera anchor');
  assert.ok(screen.y > 0 && screen.y < renderer.height, 'a distant target at a different height must be visible');
  assert.equal(renderer.cameraVelocityX, 0);
  assert.equal(renderer.cameraVelocityY, 0);
  assert.equal(renderer.impactOffset, 0);
  assert.equal(renderer.impactVelocity, 0);
  assert.deepEqual(renderer.lastContacts, [null, null]);
  assert.equal(renderer.particles.length + renderer.floaters.length + renderer.tracks.length, 0);
  assert.equal(renderer.lastLandingId, 7, 'switching cannot replay the target’s previous landing');

  renderer.render({ ...options, state: { ...rival, x: 1220 }, cameraTargetId: 'rival' });
  assert.ok(renderer.project(1220, rival.y).x > renderer.width * 0.33 + 1, 'the same target must retain normal camera following');
});

test('spectator labels keep the local identity on its own car', () => {
  const { renderer, names } = spectatorRenderer();
  const state = { x: 12, y: 2, vx: 0, angle: 0, wheels: [] };
  renderer.render({ mode: 'playing', dt: 0, state, cameraTargetId: 'rival',
    playerLabel: 'Đối thủ', playerIsSelf: false,
    opponents: [{ name: 'Tay đua', self: true, state }],
  });
  assert.deepEqual(names, ['Đối thủ', 'Tay đua (bạn)']);

  names.length = 0;
  renderer.render({ mode: 'playing', dt: 0, state, playerLabel: 'Tay đua' });
  assert.deepEqual(names, ['Tay đua (bạn)'], 'existing local rendering keeps its default identity');
});

test('distant arena cars skip body, wheel and shadow work while nearby cars remain visible', () => {
  const { renderer } = spectatorRenderer();
  const bodies = [], shadows = [];
  renderer.drawVehicle = car => bodies.push(car.x);
  renderer.drawShadows = car => shadows.push(car.x);
  const state = { x: 12, y: 2, vx: 0, angle: 0, wheels: [] };
  renderer.render({ mode: 'playing', dt: 0, state,
    opponents: [-500, 14, 1500].map(x => ({ state: { ...state, x } })),
  });
  assert.deepEqual(bodies, [12, 14]);
  assert.deepEqual(shadows, [12, 14]);
  const edge = { ...state, x: renderer.cameraX - 2.5 };
  assert.equal(renderer.isVehicleVisible(edge), true, 'partially visible tyres and rotated roofs must not pop out at the edge');
  assert.equal(renderer.isVehicleVisible({ ...state, y: 100 }), true, 'cars above the viewport can still cast a visible ground shadow');
});

test('arena opponents use their selected bodies and parts without changing the camera car appearance', () => {
  const { renderer } = spectatorRenderer();
  const bodies = [];
  renderer.drawVehicle = function (state, vehicle) { bodies.push({ vehicle, style: this.style, parts: this.parts }); };
  const state = { x: 12, y: 2, vx: 0, angle: 0, wheels: [] };
  const style = { paint: '#cb4d42' }, parts = { tires: 'allterrain', boost: 'nitro' };
  const rivals = ['buggy', 'rally', 'hotrod', undefined, 'unknown'].map(vehicle => ({
    state, vehicle, style: { paint: '#65b9d2' }, parts: { tires: 'mud', boost: 'nitro' },
  }));
  renderer.render({ mode: 'playing', dt: 0, state, vehicle: 'rally', style, parts, opponents: rivals });

  assert.deepEqual(bodies.map(body => body.vehicle), ['rally', 'buggy', 'rally', 'hotrod', 'jeep', 'jeep']);
  assert.equal(bodies[0].style, style);
  assert.equal(bodies[0].parts, parts);
  for (const [index, rival] of rivals.entries()) {
    assert.equal(bodies[index + 1].style, rival.style);
    assert.equal(bodies[index + 1].parts, rival.parts);
  }
  assert.equal(renderer.style, style, 'player labels must retain the camera car paint');
  assert.equal(renderer.parts, parts, 'the next frame must retain the camera car tires');
});

function canvasRenderer(t, height = 360) {
  const originalWindow = globalThis.window, originalObserver = globalThis.ResizeObserver, originalDocument = globalThis.document;
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window; else globalThis.window = originalWindow;
    if (originalObserver === undefined) delete globalThis.ResizeObserver; else globalThis.ResizeObserver = originalObserver;
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  });
  const canvases = [], images = [], driverPaths = [], labels = [];
  const brush = () => new Proxy({}, {
    get(target, name) {
      if (name in target) return target[name];
      if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (name === 'fillText') return text => labels.push(text);
      if (name === 'arc') return (x, y, r) => assert.ok(r >= 0, `invalid arc radius ${r}`);
      if (name === 'moveTo' || name === 'ellipse') return (x, y) => {
        assert.ok(Number.isFinite(x) && Number.isFinite(y), `${name} has invalid coordinates (${x}, ${y})`);
      };
      return () => {};
    },
  });
  const context = brush();
  context.drawImage = (...args) => images.push(args);
  context.lineTo = (...args) => driverPaths.push(args);
  globalThis.window = { devicePixelRatio: 2, matchMedia: () => ({ matches: false }) };
  globalThis.ResizeObserver = class { observe() {} };
  globalThis.document = {
    createElement() {
      const canvas = { width: 0, height: 0, getContext: brush };
      canvases.push(canvas);
      return canvas;
    },
  };
  const canvas = { width: 0, height: 0, getContext: () => context, getBoundingClientRect: () => ({ width: 640, height }) };
  const renderer = new GameRenderer(canvas);
  renderer.setQuality('high');
  return { renderer, context, canvases, images, driverPaths, labels };
}

for (const { id: map } of maps) {
  for (const mode of ['home', 'playing']) {
    test(`full scene draws scenery and an on-screen vehicle on ${map} (${mode})`, t => {
      const { renderer } = canvasRenderer(t);
      const scenery = t.mock.method(renderer, 'drawScenery');
      const vehicle = t.mock.method(renderer, 'drawVehicle');
      const { state } = new GamePhysics({ map });
      renderer.render({ map, mode, state, vehicle: 'jeep' });
      assert.equal(scenery.mock.callCount(), 1, `${mode} must render scenery`);
      assert.equal(vehicle.mock.callCount(), 1, `${mode} must draw the player vehicle`);
      const [car] = vehicle.mock.calls[0].arguments;
      const { x, y } = renderer.project(car.x, car.y);
      assert.ok(x > 0 && x < renderer.width && y > 0 && y < renderer.height, `${mode} car must be on screen`);
    });
  }
}

test('a short viewport during resize can render coins before the vehicle', t => {
  const { renderer } = canvasRenderer(t, 60);
  const vehicle = t.mock.method(renderer, 'drawVehicle');
  renderer.render({ mode: 'home', map: 'coast' });
  assert.equal(vehicle.mock.callCount(), 1);
});

test('race artwork matches the number decal and Mud Claw tire sold in the garage', t => {
  const { renderer, context, labels } = canvasRenderer(t);
  renderer.style = { decal: 'number' };
  renderer.drawDecal(context, 'jeep');
  assert.deepEqual(labels, ['07']);
  assert.match(vehicleSVG('jeep', renderer.style), />07<\/text>/);
  labels.length = 0;
  drawWheelArt(context, 20, { tires: 'mud', paint: '#123456' });
  assert.match(labels.join(''), /^MUD CLAW/);
});

test('Jeep body sprites reuse static panels through zoom and animate the driver every frame', t => {
  const { renderer, context, canvases, images, driverPaths } = canvasRenderer(t);
  renderer.scale = 44;
  renderer.drawJeep(context, 0, '#ec7249', 1);
  const firstPaths = driverPaths.splice(0);
  renderer.zoom = 0.87; renderer.scale = 44 * renderer.zoom;
  renderer.drawJeep(context, 1, '#ec7249', 1);
  assert.equal(canvases.length, 2, 'camera zoom must reuse the same rear/front panels');
  assert.equal(images.length, 4);
  assert.equal(images[0][0], images[2][0]);
  assert.notDeepEqual(driverPaths, firstPaths, 'cached panels must not freeze the scarf/head animation');
  assert.ok(canvases[0].width >= 4.7 * 44 * 2, 'body detail must retain at least the screen pixel density');
  for (let i = 0; i < 20; i++) renderer.jeepBodySprites(`#${(0x123456 + i).toString(16)}`);
  assert.ok(renderer.bodySprites.size <= 8, 'paint changes must not retain unlimited body images');
  assert.ok(renderer.getPerformanceStats().bodySpriteBytes <= 6 * 1024 * 1024);
  renderer.setQuality('low');
  assert.equal(renderer.bodySpriteBytes, 0, 'lower quality must release previously retained high resolution panels');
});
