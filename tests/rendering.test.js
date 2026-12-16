import test from 'node:test';
import assert from 'node:assert/strict';
import { maps, vehicles, characters } from '../catalog.js';
import { GamePhysics } from '../physics.js';
import { GameRenderer, setRoadNormals, vehicleSVG } from '../renderer.js';
import { drawWheelArt } from '../wheel-art.js';

test('terrain bands stay below the collision profile on steep and uneven slopes', () => {
  const road = [
    { x: 0, y: 220 }, { x: 8, y: 213 }, { x: 16, y: 199 },
    { x: 24, y: 204 }, { x: 32, y: 187 },
  ];
  const width = 16;
  setRoadNormals(road);
  for (let i = 0; i < road.length; i++) {
    const previous = road[Math.max(0, i - 1)], next = road[Math.min(road.length - 1, i + 1)];
    const dx = next.x - previous.x, dy = next.y - previous.y, length = Math.hypot(dx, dy);
    const nx = -dy / length, ny = dx / length;
    const displacement = { x: road[i].nx * width / 2, y: road[i].ny * width / 2 };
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
    assert.equal(background.height, Math.ceil(canvas.height * .7), 'do not reserve memory for sky behind the mountains');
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
  for (const method of ['drawBackground', 'drawTerrain', 'drawTracks', 'drawScenery', 'drawMilestones', 'drawFinishLine',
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

test('the camera keeps track cars and Expedition visible at Nitro speed even on a small screen', () => {
  for (const [vehicle, speed] of [['revuelto', 180], ['expedition', 1200 / 3.6]]) {
    const { renderer } = spectatorRenderer();
    const state = new GamePhysics({ map: 'straight', vehicle }).state;
    for (const fps of [30, 60]) {
      for (let i = 0; i < 2 * fps; i++) {
        state.vx = speed;
        state.x += state.vx / fps;
        renderer.render({ mode: 'playing', map: 'straight', vehicle, dt: 1 / fps, state });
        const { x } = renderer.project(state.x, state.y);
        assert.ok(x > renderer.width * .2 && x < renderer.width * .5, vehicle);
      }
    }
  }
});

test('track car paint swatches use distinct silhouettes with customizable paint and decals', () => {
  const swatches = new Set();
  const trackVehicles = vehicles.filter(car => car.stock);
  for (const { id, stock } of trackVehicles) {
    assert.ok(vehicleSVG(id).includes(stock.paint));
    const svg = vehicleSVG(id, { paint: '#010203', decal: 'number' });
    assert.ok(svg.includes('#010203') && svg.includes('>07</text>'));
    assert.ok(!svg.includes('NaN') && !svg.includes('undefined'));
    swatches.add(svg);
  }
  assert.equal(swatches.size, trackVehicles.length);
});

test('Formula Rossa keeps its yellow sidewalls separate from matching sport rims', t => {
  const { context } = canvasRenderer(t);
  const cache = new Map();
  const wheel = { rim: 'sport', paint: '#ed302b', track: true, cache };
  drawWheelArt(context, 20, wheel);
  drawWheelArt(context, 20, { ...wheel, formula: true });
  assert.equal(cache.size, 2);
  assert.match(vehicleSVG('scuderia'), /#ffda44/);
  assert.doesNotMatch(vehicleSVG('formula'), /#ffda44/);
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

test('lite limits backing pixels, cached terrain, particles and tracks on large displays', t => {
  const { renderer } = canvasRenderer(t);
  renderer.canvas.getBoundingClientRect = () => ({ width: 3840, height: 2160 });
  renderer.particles = Array(80).fill({}); renderer.tracks = Array(100).fill({});
  const stats = renderer.setQuality('lite');
  assert.equal(stats.targetFps, 30);
  assert.ok(stats.pixels <= 261000);
  assert.equal(stats.particles, 20);
  assert.equal(stats.tracks, 24);
  renderer.reset();
  renderer.render({ map: 'meadow', mode: 'playing', state: new GamePhysics().state });
  assert.equal(renderer.mountainLayers.filter(Boolean).length, 2);
  assert.ok(renderer.getPerformanceStats().canvasBytes < 3500000);
});

test('adaptive mode measures actual presentations, steps down first and slowly recovers', t => {
  const { renderer } = canvasRenderer(t);
  renderer.initialQuality = 'high';
  renderer.setQuality('auto');
  const sample = (count, draw, dt, active = true) => {
    for (let i = 0; i < count; i++) renderer._recordPerformance(draw, 1 / 60, active, dt);
  };
  sample(250, 48, .05, false);
  document.hidden = true;
  sample(250, 48, .05);
  document.hidden = false;
  sample(30, 48, .2);
  assert.equal(renderer.performanceSamples, 0);
  sample(30, 2, 1 / 30);
  assert.equal(renderer.pendingQuality, null, 'a brief hitch cannot trigger an immediate downgrade');
  sample(70, 2, 1 / 30);
  assert.equal(renderer.pendingQuality, 'medium', 'slow GPU presentation matters even with cheap JS');
  renderer.render({ mode: 'home', visible: false });
  assert.equal(renderer.quality, 'high');
  renderer.render({ mode: 'home' });
  assert.equal(renderer.quality, 'medium');
  sample(390, 2, 1 / 30);
  assert.equal(renderer.pendingQuality, null, 'healthy 30 FPS should remain stable');
  sample(200, 2, 1 / 30);
  assert.equal(renderer.pendingQuality, 'high');
  renderer.setQuality('low');
  sample(600, 40, .06);
  assert.equal(renderer.pendingQuality, null, 'user selection always wins');
  renderer.initialQuality = 'low';
  renderer.setQuality('auto');
  sample(650, 1, 1 / 30);
  assert.equal(renderer.pendingQuality, null, 'stay within the device’s starting tier');
  sample(180, 32, 1 / 30);
  assert.equal(renderer.pendingQuality, 'lite');
});

test('panoramas reuse strips through short motions and refresh on season, map, size and quality changes', t => {
  const { renderer } = canvasRenderer(t);
  const sky = t.mock.method(renderer, 'drawSky');
  const frame = { map: 'alpine', mode: 'playing', state: new GamePhysics({ map: 'alpine' }).state };
  renderer.render(frame);
  const before = [...renderer.mountainLayers];
  assert.equal(before.length, 3);
  renderer.render(frame);
  assert.equal(sky.mock.callCount(), 1);
  for (let i = 0; i < 3; i++) assert.equal(before[i], renderer.mountainLayers[i]);
  const start = before[2].start;
  renderer.mountainStrip('alpine', 2, start + 300);
  assert.equal(before[2].canvas, renderer.mountainLayers[2].canvas);
  assert.notEqual(before[2].start, start);
  renderer.render({ ...frame, winter: true });
  assert.notEqual(before[0].canvas, renderer.mountainLayers[0].canvas);
  assert.equal(sky.mock.callCount(), 2);
  renderer.render({ ...frame, map: 'coast', winter: true });
  assert.equal(sky.mock.callCount(), 3);
  renderer.canvas.getBoundingClientRect = () => ({ width: 800, height: 400 });
  renderer.resize();
  assert.equal(renderer.mountainLayers.length, 0);
  renderer.render(frame);
  renderer.setQuality('low');
  assert.equal(renderer.mountainLayers.length, 0);
});

test('each pickup and coin denomination is cached once and released with the quality tier', t => {
  const { renderer, images, labels } = canvasRenderer(t);
  renderer.scale = 40;
  const pickups = [5, 10, 25].map((value, x) => ({ x, y: 1, value, type: 'coin' }));
  for (const type of ['gift', 'gem', 'fuel']) pickups.push({ x: pickups.length, y: 2, type });
  renderer.drawPickups(pickups, 0);
  assert.deepEqual([...new Set(labels)], ['5', '10', '25']);
  assert.equal(new Set(images.map(([sprite]) => sprite)).size, pickups.length);
  renderer.drawPickups(pickups, 1);
  assert.equal(images.length, pickups.length * 2);
  assert.equal(renderer.pickupSprites.size, pickups.length);
  for (let i = 0; i < pickups.length; i++) assert.equal(images[i][0], images[i + pickups.length][0]);
  renderer.setQuality('lite');
  assert.equal(renderer.pickupSprites.size, 0);
  assert.equal(renderer.getPerformanceStats().accessoryBytes, 0);
});

test('drivers and pets retain their distinct artwork in bounded caches', t => {
  const { renderer } = canvasRenderer(t);
  renderer.scale = 40;
  for (const [i, { id: vehicle }] of vehicles.entries()) {
    const { state } = new GamePhysics({ vehicle });
    renderer.style = { driver: characters[i % characters.length], companion: ['dog', 'cat', 'fox'][i % 3] };
    renderer.drawVehicle(state, vehicle, 0);
    const sprite = [...renderer.bodySprites.values()].at(-1);
    assert.ok(sprite.portrait.head && sprite.portrait.seat, vehicle);
    assert.ok(renderer.bodySprites.size <= 8 && renderer.bodySpriteBytes <= 6 * 1024 * 1024);
    assert.ok(renderer.wheelSprites.size <= 12);
  }
  renderer.setQuality('lite');
  assert.equal(renderer.getPerformanceStats().accessoryBytes, 0);
});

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
  renderer.drawBody(context, 'jeep', 0, '#ec7249', 1);
  const firstPaths = driverPaths.splice(0);
  renderer.zoom = 0.87; renderer.scale = 44 * renderer.zoom;
  renderer.drawBody(context, 'jeep', 1, '#ec7249', 1);
  assert.equal(canvases.length, 4, 'camera zoom reuses the rear/front panels, driver and head');
  assert.equal(images.length, 8);
  for (let i = 0; i < 4; i++) assert.equal(images[i][0], images[i + 4][0]);
  assert.notDeepEqual(driverPaths, firstPaths, 'cached panels must not freeze the scarf/head animation');
  assert.ok(canvases[0].width >= 4.7 * 44 * 2, 'body detail must retain at least the screen pixel density');
  for (let i = 0; i < 20; i++) renderer.vehicleBodySprites('jeep', `#${(0x123456 + i).toString(16)}`);
  assert.ok(renderer.bodySprites.size <= 8, 'paint changes must not retain unlimited body images');
  assert.ok(renderer.getPerformanceStats().bodySpriteBytes <= 6 * 1024 * 1024);
  renderer.setQuality('low');
  assert.equal(renderer.bodySpriteBytes, 0, 'lower quality must release previously retained high resolution panels');
});

test('exhaust flames follow the camera car on the main canvas across the entire garage', t => {
  const { renderer, context } = canvasRenderer(t);
  const fire = t.mock.method(renderer, 'drawBackfire');
  const backfire = { progress: .25, strength: .9 };
  for (const { id } of vehicles) {
    const { state } = new GamePhysics({ vehicle: id, map: 'straight' });
    renderer.render({ state, mode: 'playing', map: 'straight', vehicle: id, backfire });
    const [car, outlet, burst] = fire.mock.calls.at(-1).arguments;
    assert.equal(car, state);
    assert.ok(outlet.every(Number.isFinite), id);
    assert.equal(burst, backfire);
    assert.equal(renderer.ctx, context);
  }
  renderer.render({ mode: 'paused', state: new GamePhysics().state, backfire });
  assert.equal(fire.mock.callCount(), vehicles.length);
});

test('full-load flames stay visibly larger than moderate pops across graphics and motion settings', t => {
  const { renderer, context } = canvasRenderer(t);
  const scales = [], glows = [];
  context.scale = (...args) => scales.push(args);
  context.createRadialGradient = (...args) => { glows.push(args); return { addColorStop() {} }; };
  const car = { x: 12, y: 2, angle: .1 };
  const sizes = [];
  for (const [quality, reducedMotion] of [['high', false], ['lite', false], ['high', true]]) {
    renderer.setQuality(quality);
    renderer.reducedMotion = reducedMotion;
    const glowBefore = glows.length;
    const flames = [.5, 1].map(strength => {
      renderer.drawBackfire(car, [-1, 0], { strength, progress: .25 });
      return scales.at(-1);
    });
    const [moderate, full] = flames;
    assert.ok(full[0] > moderate[0] * 1.5, `${quality}/${reducedMotion}: a full flame must be substantially longer`);
    assert.ok(full[1] > moderate[1] * 1.5, `${quality}/${reducedMotion}: a full flame must be substantially wider`);
    assert.ok(flames.flat().every(value => Number.isFinite(value) && value > 0));
    assert.equal(glows.length - glowBefore, quality === 'high' && !reducedMotion ? 2 : 0, 'economy and reduced-motion settings skip the glow without losing flame size contrast');
    sizes.push(full);
  }
  assert.deepEqual(sizes[0], sizes[1], 'economy graphics retain the same large flame silhouette');
  assert.ok(sizes[2][0] < sizes[0][0] && sizes[2][1] < sizes[0][1], 'reduced motion softens the burst while retaining distinct sizes');
});

test('the vehicle gets a capped, high-density layer only when it adds detail in solo play', t => {
  const { renderer, context } = canvasRenderer(t);
  const hidden = new Set(['hidden']);
  const layer = { style: {}, classList: { add: name => hidden.add(name), remove: name => hidden.delete(name) } };
  renderer.vehicleCanvas = layer;
  renderer.vehicleCtx = document.createElement('canvas').getContext('2d');
  window.devicePixelRatio = 3;
  renderer.canvas.getBoundingClientRect = () => ({ width: 720, height: 360 });
  const frame = { state: new GamePhysics().state, mode: 'playing', map: 'meadow' };
  for (const [tier, limit] of [['lite', 256], ['low', 320], ['medium', 416]]) {
    renderer.setQuality(tier);
    assert.equal(renderer.getPerformanceStats().vehiclePixels, 0);
    renderer.render(frame);
    const stats = renderer.getPerformanceStats();
    assert.ok(stats.vehicleDpr > stats.dpr);
    assert.equal(stats.vehiclePixels, limit * limit);
    assert.equal(hidden.has('hidden'), false);
    assert.match(layer.style.transform, /^translate\(/);
    assert.equal(renderer.ctx, context);
    const same = renderer.vehicleLayer;
    renderer.render(frame);
    assert.equal(renderer.vehicleLayer, same);
  }
  renderer.render({ ...frame, cameraTargetId: 'spectator' });
  assert.equal(renderer.getPerformanceStats().vehiclePixels, 0);
  assert.equal(layer.width * layer.height, 1);
  assert.ok(hidden.has('hidden'));
  renderer.render(frame);
  assert.ok(renderer.vehicleLayer);
  renderer.reset();
  assert.ok(hidden.has('hidden'));
  renderer.initialQuality = 'lite';
  renderer.setQuality('auto');
  renderer.render(frame);
  for (let i = 0; i < 100; i++) renderer._recordPerformance(40, 1 / 20, true, 1 / 20);
  renderer.render(frame);
  assert.equal(renderer.getPerformanceStats().vehiclePixels, 0, 'slow devices can drop the extra surface');
  renderer.setQuality('lite');
  renderer.render(frame);
  assert.ok(renderer.vehicleLayer, 'manual settings restore the selected detail');
  window.devicePixelRatio = 1;
  renderer.resize();
  renderer.render(frame);
  assert.equal(renderer.vehicleLayer, null);
});

test('road material is reused across frames and replaced on seasonal, route and detail changes', t => {
  const { renderer } = canvasRenderer(t);
  const frame = { state: new GamePhysics().state, mode: 'playing', map: 'meadow' };
  renderer.render(frame);
  const initial = renderer.groundTile;
  const bytes = renderer.getPerformanceStats().groundBytes;
  renderer.render(frame);
  assert.equal(renderer.groundTile, initial);
  renderer.render({ ...frame, map: 'coast' });
  const coastal = renderer.groundTile;
  assert.notEqual(coastal, initial);
  renderer.render({ ...frame, map: 'coast', winter: true });
  assert.notEqual(renderer.groundTile, coastal);
  renderer.setQuality('lite');
  assert.equal(renderer.getPerformanceStats().groundBytes, 0);
  renderer.render(frame);
  assert.ok(renderer.getPerformanceStats().groundBytes <= bytes / 9);
});

test('the 100 m flag follows the starting point and never duplicates the finish line', t => {
  const { renderer, labels } = canvasRenderer(t);
  renderer.cameraX = 100; renderer.scale = 25;
  const samples = t.mock.method(renderer, 'roadHeight', () => 0);
  renderer.drawMilestones('meadow', false, 6);
  assert.equal(samples.mock.calls[0].arguments[0], 106);
  assert.deepEqual(labels, ['100 m']);
  renderer.drawMilestones('meadow', false, 6, 100);
  assert.deepEqual(labels, ['100 m']);
});

test('the straight circuit has 100 m markers past the street test section and a clear finish', t => {
  const { renderer, labels } = canvasRenderer(t);
  renderer.scale = 25;
  renderer.cameraTargetId = 'driver';
  for (const x of [0, 100, 500, 600, 9900, 10000]) {
    renderer.cameraX = x;
    renderer.drawMilestones('straight', false, 6, 10000);
  }
  assert.deepEqual(labels, ['100 m', '500 m', '600 m', '9900 m']);
});

test('the camera keeps the chassis between the HUD and pedals on abrupt jumps and drops', () => {
  const { renderer } = spectatorRenderer();
  renderer.reducedMotion = false;
  for (const y of [1, 9, 15, 2, -9, -12, 8]) {
    const state = { x: 22, y, vx: 16, vy: 12, wheels: [] };
    renderer.render({ mode: 'playing', state, dt: 1 / 30 });
    const ratio = renderer.project(state.x, y).y / renderer.height;
    assert.ok(ratio >= .339 && ratio <= .626);
  }
});

test('collector coin labels match the wallet payout including rounding', t => {
  const { renderer, labels } = canvasRenderer(t);
  renderer.drawPickups([{ x: 1, y: 1, value: 10, type: 'coin' }, { x: 2, y: 1, value: 25, type: 'coin' }], 0, 1.5);
  assert.deepEqual([...new Set(labels)], ['15', '38']);
});
