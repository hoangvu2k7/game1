import { roundRect } from './app-platform.js';
import { characters } from './catalog.js';
const TAU = Math.PI * 2;
const INK = '#303a38';
const driverIds = new Set(characters.map(character => character.id));
const safeColor = (value, fallback) => /^#[\da-f]{6}$/i.test(value || '') ? value : fallback;

/** Only validated appearance fields reach canvas/SVG; characters remain cosmetic. */
export function driverAppearance(character = {}) {
  return {
    id: driverIds.has(character?.id) ? character.id : 'rookie',
    color: safeColor(character?.color, '#d76c47'),
    helmet: safeColor(character?.helmet, '#ddd6ae'),
    skin: safeColor(character?.skin, '#edbd89'),
    accent: safeColor(character?.accent, '#c26444'),
  };
}

function tint(hex, amount) {
  const color = /^#[\da-f]{6}$/i.test(hex || '') ? hex : '#d76c47';
  const values = color.match(/[\da-f]{2}/gi).map(value => parseInt(value, 16));
  return `rgb(${values.map(value => Math.round(amount > 0 ? value + (255 - value) * amount : value * (1 + amount))).join(',')})`;
}

function stroke(c, points, color, width) {
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function disc(c, x, y, rx, ry, fill, outline, width = 0.018) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fillStyle = fill;
  c.fill();
  if (outline) { c.strokeStyle = outline; c.lineWidth = width; c.stroke(); }
}

function finish(c, x0, y0, x1, y1, stops, detailed) {
  if (!detailed) return stops[1][1];
  const gradient = c.createLinearGradient(x0, y0, x1, y1);
  for (const [position, color] of stops) gradient.addColorStop(position, color);
  return gradient;
}

/**
 * Rally driver in body-local metres (x forward, y down). The anchor and occupied
 * cabin match the original driver; only the scarf and boots extend past it.
 * Headgear fits the cached head layer, up to 1.46 m above the anchor.
 */
export function drawDriver(c, x = 0, y = 0, time = 0, shirt = '#d76c47', options = {}) {
  const appearance = options.driver ? driverAppearance(options.driver) : null;
  if (appearance) shirt = appearance.color;
  const skin = appearance?.skin || '#edbd89';
  const helmet = appearance?.helmet || '#ddd6ae';
  const accent = appearance?.accent || '#c26444';
  const detailed = options.quality !== 'low';
  const fine = detailed && options.quality !== 'medium';
  const motion = Number.isFinite(options.motion) ? Math.max(0, Math.min(1, options.motion)) : 0.25;
  const flutter = Math.sin(time * 7) * 0.026 * motion;
  const lean = Math.sin(time * 3.4) * 0.008 * motion;
  c.save(); c.translate(x, y);
  c.lineJoin = 'round'; c.lineCap = 'round';

  // Scarf tails flutter behind the neck, with a separate shadow fold.
  c.beginPath(); c.moveTo(-.06, -.78); c.bezierCurveTo(-.22, -.79, -.33, -.92, -.47, -.88);
  c.lineTo(-.59, -.81 + flutter); c.quadraticCurveTo(-.39, -.81 + flutter, -.31, -.74);
  c.lineTo(-.08, -.7); c.closePath(); c.fillStyle = tint(accent, -.15); c.fill();
  c.beginPath(); c.moveTo(-.07, -.76); c.lineTo(-.30, -.84); c.lineTo(-.48, -.84 + flutter);
  c.lineTo(-.37, -.77 + flutter); c.lineTo(-.12, -.69); c.closePath();
  c.fillStyle = tint(accent, .3); c.fill();
  if (fine) stroke(c, [[-.33, -.8], [-.45, -.815 + flutter]], '#ffb674', .014);

  // The scarf remains live. At race scale draw two transparent layers for
  // the stationary seat and the head that moves with throttle and speed.
  const palette = { appearance, shirt, skin, helmet, accent, fine, detailed };
  const layers = options.portrait ? portraitLayers(options.portrait, palette) : null;
  if (layers) c.drawImage(layers.seat, -.36, -.88, 1.22, 1.21);
  else drawSeat(c, palette);
  c.save(); c.translate(lean, -Math.abs(lean) * .7); c.rotate(lean * .6);
  if (layers) c.drawImage(layers.head, -.39, -1.46, .91, .82);
  else drawHead(c, palette);
  c.restore();
  c.restore();
}

function portraitLayers(cache, palette) {
  const { appearance, shirt, skin, helmet, accent, fine, detailed } = palette;
  const key = [appearance?.id, shirt, skin, helmet, accent, fine, detailed].join(':');
  if (cache.key === key) return cache;
  const layer = (left, top, width, height, paint) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * cache.density);
    canvas.height = Math.ceil(height * cache.density);
    const brush = canvas.getContext('2d');
    brush.scale(canvas.width / width, canvas.height / height);
    brush.translate(-left, -top);
    brush.lineJoin = 'round'; brush.lineCap = 'round';
    paint(brush, palette);
    return canvas;
  };
  cache.seat = layer(-.36, -.88, 1.22, 1.21, drawSeat);
  cache.head = layer(-.39, -1.46, .91, .82, drawHead);
  cache.key = key;
  return cache;
}

function drawSeat(c, { shirt, skin, accent, fine, detailed }) {
  const coat = finish(c, -.13, -.68, .28, -.2, [
    [0, tint(shirt, .27)], [.46, shirt], [1, tint(shirt, -.30)],
  ], detailed);
  // Leather seat and the far leg sit behind the jacket and steering column.
  c.beginPath(); c.moveTo(-.22, .12); c.lineTo(-.29, -.4);
  c.quadraticCurveTo(-.29, -.52, -.19, -.51); c.lineTo(-.13, -.49);
  c.lineTo(-.07, -.01); c.lineTo(.16, .07); c.lineTo(.13, .17); c.closePath();
  c.fillStyle = '#34423e'; c.fill();
  if (detailed) stroke(c, [[-.245, -.43], [-.18, .055], [.11, .13]], '#788578', .016);
  stroke(c, [[.02, -.19], [.28, -.04], [.37, .18]], '#2e4c5b', .13);
  stroke(c, [[.33, .19], [.49, .22]], '#3c332c', .105);

  // Jeans use a shaped thigh, visible knee and a tucked boot rather than a stick.
  c.beginPath(); c.moveTo(-.12, -.28); c.lineTo(.18, -.24);
  c.quadraticCurveTo(.27, -.21, .41, -.095); c.quadraticCurveTo(.47, -.04, .47, .025);
  c.lineTo(.50, .19); c.lineTo(.39, .23); c.lineTo(.32, .055);
  c.lineTo(.04, -.02); c.lineTo(-.1, -.09); c.closePath();
  c.fillStyle = finish(c, -.1, -.24, .43, .18, [[0, '#63899a'], [.42, '#3f6b80'], [1, '#294e60']], detailed);
  c.fill(); c.strokeStyle = INK; c.lineWidth = .021; c.stroke();
  if (detailed) {
    stroke(c, [[-.055, -.20], [.14, -.16], [.345, -.035], [.415, .13]], '#89a6ad', .018);
    stroke(c, [[.32, -.005], [.405, -.01], [.425, .03]], '#233e4d', .015);
    stroke(c, [[-.03, -.085], [.02, -.12], [.11, -.07]], '#273f4d', .014);
    if (fine) stroke(c, [[.40, .07], [.447, .055]], '#a0b4b7', .011);
  }
  c.beginPath(); c.moveTo(.395, .15); c.lineTo(.51, .13); c.lineTo(.53, .19);
  c.lineTo(.63, .22); c.quadraticCurveTo(.68, .235, .665, .28);
  c.lineTo(.41, .28); c.lineTo(.39, .24); c.closePath();
  c.fillStyle = finish(c, .42, .14, .57, .28, [[0, '#6d5842'], [.45, '#493c30'], [1, '#2e2d28']], detailed);
  c.fill(); c.strokeStyle = '#29332f'; c.lineWidth = .02; c.stroke();
  stroke(c, [[.415, .269], [.65, .269]], '#9c8e70', .018);
  if (fine) { stroke(c, [[.49, .19], [.53, .18], [.53, .22]], '#b3a58c', .012); }

  // Fitted jacket: curved back, broad collar, hem, front seam and pocket.
  c.beginPath(); c.moveTo(-.12, -.69); c.quadraticCurveTo(-.22, -.61, -.20, -.42);
  c.lineTo(-.13, -.20); c.quadraticCurveTo(.055, -.12, .26, -.205);
  c.lineTo(.215, -.45); c.lineTo(.185, -.68); c.lineTo(.075, -.755);
  c.closePath(); c.fillStyle = coat; c.fill(); c.strokeStyle = INK; c.lineWidth = .023; c.stroke();
  c.beginPath(); c.moveTo(-.16, -.59); c.quadraticCurveTo(-.12, -.30, -.065, -.23);
  c.lineTo(.20, -.235); c.lineTo(.26, -.205); c.quadraticCurveTo(.04, -.12, -.13, -.20);
  c.lineTo(-.20, -.42); c.closePath(); c.fillStyle = tint(shirt, -.25); c.fill();
  c.beginPath(); c.moveTo(-.055, -.735); c.lineTo(.045, -.65); c.lineTo(.12, -.735);
  c.lineTo(.18, -.68); c.lineTo(.09, -.60); c.lineTo(-.11, -.69); c.closePath();
  c.fillStyle = tint(shirt, .38); c.fill();
  stroke(c, [[.09, -.61], [.155, -.29]], '#523a32', .015);
  if (detailed) {
    stroke(c, [[.103, -.60], [.17, -.30]], '#e0b989', .009);
    stroke(c, [[-.115, -.41], [-.02, -.39], [-.035, -.33], [-.105, -.345]], tint(shirt, -.45), .014);
    stroke(c, [[-.135, -.255], [.175, -.26]], '#efbd9355', .014);
    disc(c, .118, -.51, .014, .014, '#d4bd8c');
    if (fine) {
      stroke(c, [[-.16, -.49], [-.12, -.44]], '#edb28e55', .012);
      stroke(c, [[-.11, -.30], [-.085, -.285]], '#f0c49f66', .01);
    }
  }

  // Forearm, glove and far hand converge on an angled, three-spoke wheel.
  c.save(); c.translate(.68, -.46); c.rotate(-.39);
  c.beginPath(); c.ellipse(0, 0, .058, .18, 0, 0, TAU); c.fillStyle = '#172e32'; c.fill();
  c.beginPath(); c.ellipse(0, 0, .033, .151, 0, 0, TAU); c.fillStyle = '#728984'; c.fill();
  c.beginPath(); c.ellipse(0, 0, .021, .128, 0, 0, TAU); c.fillStyle = '#263d3e'; c.fill();
  stroke(c, [[-.016, -.12], [.017, .12]], '#a0aaa0', .013);
  disc(c, 0, 0, .031, .039, '#bbb9a4', '#263a38', .012);
  c.restore();
  stroke(c, [[.63, -.40], [.51, -.20]], '#253b36', .045);
  stroke(c, [[.22, -.56], [.405, -.47], [.615, -.575]], '#a85c3e', .085);
  disc(c, .62, -.565, .062, .044, '#493d31', INK, .015);
  c.beginPath(); c.moveTo(.04, -.63); c.quadraticCurveTo(.135, -.66, .2, -.58);
  c.lineTo(.35, -.45); c.lineTo(.58, -.505); c.lineTo(.61, -.425);
  c.lineTo(.34, -.34); c.quadraticCurveTo(.28, -.33, .245, -.36);
  c.lineTo(.07, -.47); c.quadraticCurveTo(-.01, -.54, .04, -.63); c.closePath();
  c.fillStyle = coat; c.fill(); c.strokeStyle = INK; c.lineWidth = .022; c.stroke();
  if (detailed) {
    stroke(c, [[.085, -.595], [.17, -.55], [.29, -.41]], tint(shirt, .39), .025);
    stroke(c, [[.325, -.36], [.38, -.39], [.51, -.43]], tint(shirt, -.36), .015);
    stroke(c, [[.536, -.485], [.565, -.416]], '#e5bb86', .018);
  }
  c.beginPath(); c.moveTo(.575, -.50); c.lineTo(.642, -.52); c.quadraticCurveTo(.68, -.51, .68, -.47);
  c.lineTo(.66, -.427); c.lineTo(.606, -.41); c.lineTo(.58, -.43); c.closePath();
  c.fillStyle = '#5a4936'; c.fill(); c.strokeStyle = INK; c.lineWidth = .018; c.stroke();
  if (fine) {
    stroke(c, [[.62, -.478], [.65, -.475]], '#a08b63', .012);
    stroke(c, [[.62, -.45], [.645, -.448]], '#a08b63', .012);
  }

  // Neck and scarf knot remain between jacket and the subtly moving head.
  c.beginPath(); c.moveTo(-.035, -.82); c.lineTo(.11, -.81); c.lineTo(.13, -.72);
  c.lineTo(.045, -.67); c.lineTo(-.02, -.73); c.closePath(); c.fillStyle = tint(skin, -.12); c.fill();
  c.beginPath(); c.moveTo(-.09, -.765); c.quadraticCurveTo(.035, -.70, .15, -.765);
  c.lineTo(.18, -.705); c.quadraticCurveTo(.055, -.64, -.075, -.71); c.closePath();
  c.fillStyle = accent; c.fill();
  stroke(c, [[-.07, -.745], [.04, -.70], [.14, -.737]], '#f39b66', .023);
}

function drawHead(c, { appearance, skin, helmet, accent, fine, detailed }) {
  const id = appearance?.id;
  if (id === 'phantom') {
    // The dark full-face shell replaces the entire face, including the chin.
    c.beginPath(); c.moveTo(-.19, -.91); c.bezierCurveTo(-.36, -1.27, .08, -1.53, .296, -1.19);
    c.lineTo(.395, -.85); c.lineTo(.28, -.729); c.lineTo(.065, -.755); c.closePath();
    c.fillStyle = finish(c, -.1, -1.36, .06, -.78, [[0, tint(helmet, .37)], [.48, helmet], [1, tint(helmet, -.4)]], detailed);
    c.fill(); c.strokeStyle = INK; c.lineWidth = .026; c.stroke();
    c.beginPath(); c.moveTo(-.032, -1.092); c.lineTo(.29, -1.166); c.lineTo(.364, -.943);
    c.lineTo(.13, -.957); c.closePath(); c.fillStyle = accent; c.fill();
    stroke(c, [[-.154, -1.142], [-.069, -1.175], [.049, -1.165]], accent, .022);
    stroke(c, [[.14, -1.104], [.239, -1.127]], '#fff0ff', .023);
    disc(c, -.071, -1.015, .039, .039, INK, accent, .016);
    if (detailed) stroke(c, [[.244, -.87], [.336, -.857]], tint(helmet, .48), .026);
    return;
  }
  const cleanShaven = id === 'snowboarder' || id === 'dj';
  if (cleanShaven) {
    // A swept ponytail behind the ear stays within the moving head layer.
    c.beginPath(); c.moveTo(-.105, -1.008); c.quadraticCurveTo(-.349, -1.054, -.361, -.811);
    c.quadraticCurveTo(-.258, -.892, -.181, -.865); c.lineTo(-.058, -.943); c.closePath();
    c.fillStyle = id === 'dj' ? '#603779' : '#4b3032'; c.fill();
    c.strokeStyle = INK; c.lineWidth = .018; c.stroke();
    stroke(c, [[-.233, -1.003], [-.197, -.904]], accent, .031);
  }
  // Profile silhouette includes a distinct nose, lip, chin and shaded jaw.
  c.beginPath(); c.moveTo(-.115, -.91); c.bezierCurveTo(-.19, -1.04, -.12, -1.19, .055, -1.20);
  c.quadraticCurveTo(.23, -1.195, .25, -1.03); c.lineTo(.295, -.96);
  if (cleanShaven) c.quadraticCurveTo(.352, -.931, .296, -.895);
  else c.quadraticCurveTo(.405, -.93, .36, -.885);
  c.lineTo(.293, -.87);
  c.lineTo(.30, -.835); c.lineTo(.277, -.815); c.quadraticCurveTo(.265, -.735, .17, -.73);
  c.quadraticCurveTo(.045, -.725, -.025, -.82); c.closePath();
  c.fillStyle = finish(c, -.11, -1.06, .29, -.79, [[0, tint(skin, .28)], [.46, skin], [1, tint(skin, -.22)]], detailed);
  c.fill(); c.strokeStyle = '#674c3b'; c.lineWidth = .02; c.stroke();
  c.beginPath(); c.moveTo(-.075, -.95); c.lineTo(.015, -.88); c.quadraticCurveTo(.05, -.79, .18, -.78);
  c.lineTo(.25, -.80); c.lineTo(.27, -.766); c.quadraticCurveTo(.22, -.715, .15, -.73);
  c.quadraticCurveTo(.02, -.73, -.045, -.83); c.closePath(); c.fillStyle = cleanShaven ? tint(skin, -.2) : '#8d6546'; c.fill();
  disc(c, -.055, -.945, .069, .09, tint(skin, -.04), tint(skin, -.4), .014);
  if (detailed) {
    c.beginPath(); c.moveTo(-.07, -.98); c.quadraticCurveTo(-.015, -1.0, -.035, -.93);
    c.quadraticCurveTo(-.075, -.92, -.047, -.89); c.strokeStyle = '#ab7453'; c.lineWidth = .014; c.stroke();
    c.beginPath(); c.moveTo(.21, -.851); c.quadraticCurveTo(.244, -.831, .289, -.846);
    c.strokeStyle = cleanShaven ? '#87373f' : '#6a4939'; c.lineWidth = .014; c.stroke();
    if (cleanShaven) {
      disc(c, .151, -.912, .046, .024, '#fa706959');
    } else {
      stroke(c, [[.307, -.916], [.328, -.913]], '#9f6c4a', .013);
      c.beginPath(); c.moveTo(.17, -.859); c.quadraticCurveTo(.227, -.897, .282, -.86);
      c.quadraticCurveTo(.238, -.846, .212, -.86); c.closePath(); c.fillStyle = '#79553c'; c.fill();
      if (fine) {
        for (const [sx, sy] of [[.08, -.797], [.108, -.775], [.15, -.766], [.19, -.76]]) stroke(c, [[sx, sy], [sx + .007, sy + .017]], '#634b3c', .009);
        disc(c, .20, -.935, .045, .025, '#f4c28d');
      }
    }
  }

  // Open eye behind a narrow goggle rim: readable at preview scale, not a black bar.
  c.beginPath(); c.moveTo(.104, -1.015); c.quadraticCurveTo(.16, -1.047, .217, -1.009);
  c.quadraticCurveTo(.166, -.975, .11, -1.0); c.closePath(); c.fillStyle = '#f8edda'; c.fill();
  disc(c, .179, -1.008, .017, .025, '#28433e');
  disc(c, .184, -1.014, .006, .009, '#fff9df');
  c.beginPath(); c.moveTo(.108, -1.018); c.quadraticCurveTo(.168, -1.057, .218, -1.014);
  c.strokeStyle = '#513d31'; c.lineWidth = .014; c.stroke();
  stroke(c, [[.112, -1.065], [.161, -1.078], [.208, -1.061]], '#694a33', .019);
  c.beginPath(); roundRect(c, .085, -1.078, .166, .111, .031); c.strokeStyle = '#7c8170'; c.lineWidth = .015; c.stroke();
  if (fine) stroke(c, [[.104, -1.065], [.151, -1.065]], '#ebf9e8aa', .012);
  stroke(c, [[-.095, -1.025], [.078, -1.036]], '#695a43', .047);

  if (id === 'snowboarder') {
    // Ribbed beanie and a one-piece mirrored ski lens.
    c.beginPath(); c.moveTo(-.197, -.996); c.bezierCurveTo(-.31, -1.35, .187, -1.51, .28, -1.097);
    c.closePath(); c.fillStyle = helmet; c.fill(); c.strokeStyle = INK; c.lineWidth = .022; c.stroke();
    disc(c, -.057, -1.349, .078, .079, accent, INK, .016);
    stroke(c, [[-.184, -1.062], [-.03, -1.114], [.244, -1.145]], tint(helmet, -.19), .112);
    stroke(c, [[-.184, -1.076], [-.03, -1.128], [.244, -1.159]], helmet, .081);
    stroke(c, [[-.175, -1.004], [.079, -1.043]], accent, .073);
    c.beginPath(); roundRect(c, .036, -1.109, .271, .163, .052);
    c.fillStyle = finish(c, .065, -1.106, .28, -.94, [[0, '#c2f5eb'], [.48, '#3591a9'], [1, '#23466f']], detailed);
    c.fill(); c.lineWidth = .025; c.strokeStyle = '#28374d'; c.stroke();
    stroke(c, [[.135, -1.077], [.094, -.992]], '#defaff', .023);
    if (detailed) for (let i = 0; i < 5; i++) {
      const x = -.105 + i * .068, y = -1.1 - i * .014;
      stroke(c, [[x, y - .033], [x + .009, y + .014]], tint(helmet, -.17), .012);
    }
    return;
  }

  // The open-face racers share a shaped shell, rolled rim and metal rivet.
  c.beginPath(); c.moveTo(-.205, -1.015); c.bezierCurveTo(-.25, -1.21, -.13, -1.335, .035, -1.325);
  c.bezierCurveTo(.205, -1.32, .274, -1.218, .27, -1.10); c.lineTo(.33, -1.082);
  c.quadraticCurveTo(.35, -1.057, .30, -1.044); c.lineTo(.075, -1.067);
  c.lineTo(-.057, -1.015); c.lineTo(-.105, -.926); c.lineTo(-.18, -.957); c.closePath();
  c.fillStyle = finish(c, -.13, -1.32, .1, -1.0, [[0, tint(helmet, .4)], [.48, helmet], [1, tint(helmet, -.26)]], detailed);
  c.fill(); c.strokeStyle = '#5b604c'; c.lineWidth = .021; c.stroke();
  c.beginPath(); c.moveTo(-.04, -1.324); c.quadraticCurveTo(.044, -1.22, .026, -1.08);
  c.lineTo(.072, -1.07); c.quadraticCurveTo(.106, -1.22, .018, -1.326); c.closePath();
  c.fillStyle = accent; c.fill();
  stroke(c, [[-.188, -1.014], [-.095, -1.035], [.076, -1.081], [.302, -1.065]], '#e8e0bb', .028);
  if (detailed) {
    c.beginPath(); c.moveTo(-.175, -1.16); c.quadraticCurveTo(-.13, -1.277, -.045, -1.285);
    c.strokeStyle = '#fffbe6'; c.lineWidth = .018; c.stroke();
    stroke(c, [[-.09, -.95], [-.037, -.865], [.062, -.809]], '#675a43', .018);
    disc(c, -.113, -1.032, .025, .025, '#b5b69e', '#727863', .009);
    disc(c, -.118, -1.038, .007, .007, '#f2efce');
    if (fine) {
      stroke(c, [[.172, -1.168], [.215, -1.158]], '#888e72', .013);
      stroke(c, [[.173, -1.14], [.216, -1.13]], '#888e72', .013);
    }
  }
  if (id === 'aviator') {
    stroke(c, [[-.172, -1.151], [.174, -1.218]], '#543627', .063);
    disc(c, .255, -1.191, .052, .075, '#698c93', '#e4b55c', .024);
    disc(c, .097, -1.199, .103, .083, '#234f58', '#efbb64', .026);
    stroke(c, [[.049, -1.188], [.085, -1.231]], '#c7f8ec', .021);
    disc(c, -.116, -.986, .099, .118, helmet, '#51352a', .02);
    disc(c, -.116, -.984, .061, .078, '#744128', '#f3cc87', .014);
  } else if (id === 'miner') {
    stroke(c, [[-.24, -1.064], [.19, -1.095], [.389, -1.066]], '#a24e1f', .059);
    stroke(c, [[-.24, -1.074], [.19, -1.105], [.389, -1.076]], helmet, .045);
    stroke(c, [[-.17, -1.18], [.231, -1.199]], INK, .047);
    disc(c, .25, -1.208, .085, .095, INK, '#586563', .022);
    disc(c, .28, -1.208, .054, .073, '#fffce2', accent, .02);
  } else if (id === 'dj') {
    for (const x of [-.115, .135]) {
      c.beginPath(); c.moveTo(x - .094, -1.204); c.lineTo(x - .054, -1.406);
      c.lineTo(x + .082, -1.269); c.closePath(); c.fillStyle = helmet; c.fill();
      c.strokeStyle = '#513454'; c.lineWidth = .02; c.stroke();
      stroke(c, [[x - .046, -1.277], [x - .035, -1.332], [x, -1.298]], accent, .024);
    }
    stroke(c, [[.007, -1.314], [-.069, -1.186], [-.1, -1.036]], '#513454', .075);
    disc(c, -.109, -1.005, .11, .13, '#513454', helmet, .02);
    disc(c, -.109, -1.005, .069, .084, helmet, accent, .023);
  } else if (id === 'astronaut') {
    disc(c, .09, -1.06, .27, .26, '#b3e9e646', '#eff9e4', .045);
    stroke(c, [[.19, -1.25], [.29, -1.15]], '#ffffffb3', .035);
  } else if (id === 'mechanic' || id === 'explorer') {
    stroke(c, [[-.24, -1.1], [.13, -1.1], [.41, -1.075]], helmet, id === 'explorer' ? .11 : .065);
    if (id === 'mechanic') disc(c, -.14, -1.025, .07, .1, accent, INK, .018);
  } else if (id === 'stunt') {
    stroke(c, [[-.08, -1.31], [-.04, -1.39], [.015, -1.32], [.07, -1.39], [.11, -1.30]], accent, .045);
  }
}

function portraitGear(a) {
  switch (a.id) {
    case 'aviator':
      return `<path d="M39 79V52Q38 15 80 15Q122 15 121 52V79Q119 91 108 80L103 52H57L52 80Q42 91 39 79Z" fill="${a.helmet}" stroke="#392f27" stroke-width="3"/>
        <path d="M41 40H119" stroke="#492f26" stroke-width="10"/><g fill="#234f58" stroke="#efbb64" stroke-width="4"><rect x="47" y="29" width="30" height="22" rx="9"/><rect x="83" y="29" width="30" height="22" rx="9"/></g>
        <path d="M55 43L61 36M91 43L97 36" stroke="#d7fcf5" stroke-linecap="round" stroke-width="3"/>`;
    case 'snowboarder':
      return `<path d="M43 55Q45 21 80 19Q115 21 117 55Z" fill="${a.helmet}" stroke="#253b3e" stroke-width="3"/>
        <circle cx="80" cy="16" r="12" fill="${a.accent}" stroke="#253b3e" stroke-width="3"/><rect x="38" y="43" width="84" height="15" rx="6" fill="${a.helmet}" stroke="#253b3e" stroke-width="3"/>
        <path d="M53 47V54M66 47V54M80 47V54M94 47V54M107 47V54" stroke="#c49230" stroke-width="3"/>
        <path d="M43 59Q80 51 117 59L114 75Q109 88 85 78Q80 73 75 78Q51 88 46 75Z" fill="#245581" stroke="${a.accent}" stroke-width="5"/>
        <path d="M57 73L66 62M91 72L100 61" stroke="#86f2ff" stroke-linecap="round" stroke-width="5"/>`;
    case 'miner':
      return `<path d="M42 54Q42 19 80 19Q118 19 118 54Z" fill="${a.helmet}" stroke="#523821" stroke-width="3"/>
        <path d="M43 41H117" stroke="#384955" stroke-width="8"/><rect x="34" y="49" width="92" height="9" rx="4" fill="${a.helmet}" stroke="#523821" stroke-width="3"/>
        <circle cx="80" cy="38" r="16" fill="#354350"/><circle cx="80" cy="38" r="10" fill="#fffde7" stroke="${a.accent}" stroke-width="4"/>`;
    case 'dj':
      return `<path d="M42 64Q39 21 80 21Q121 21 118 64L105 66L101 48H59L55 66Z" fill="${a.helmet}" stroke="#513454" stroke-width="3"/>
        <path d="M42 58Q42 20 80 20Q118 20 118 58" stroke="#513454" stroke-width="8"/>
        <path d="M38 42L42 9L69 24ZM122 42L118 9L91 24Z" fill="${a.helmet}" stroke="#513454" stroke-width="4" stroke-linejoin="round"/>
        <path d="M46 30L48 20L56 24M114 30L112 20L104 24" stroke="${a.accent}" stroke-width="4"/>
        <g fill="${a.helmet}" stroke="#513454" stroke-width="4"><rect x="32" y="49" width="20" height="37" rx="9"/><rect x="108" y="49" width="20" height="37" rx="9"/></g>
        <path d="M42 60V75M118 60V75" stroke="${a.accent}" stroke-width="6" stroke-linecap="round"/>`;
    case 'phantom':
      return `<path d="M39 72V53Q39 13 80 13Q121 13 121 53V72L106 103L80 111L54 103Z" fill="${a.helmet}" stroke="#181e29" stroke-width="4"/>
        <path d="M44 50L80 57L116 50L109 74L80 79L51 74Z" fill="${a.accent}"/><path d="M62 71L70 61M95 68L103 58" stroke="#f9ecff" stroke-width="4"/>
        <path d="M53 33L80 44L107 33M66 92H94" stroke="${a.accent}" stroke-width="4" stroke-linecap="round"/>`;
  }
  return a.id === 'astronaut'
    ? `<circle cx="80" cy="68" r="40" fill="#b4e8e22e" stroke="${a.helmet}" stroke-width="9"/><path d="M102 39L113 54" stroke="#fff9df" stroke-width="5" stroke-linecap="round"/>`
    : a.id === 'explorer'
      ? `<path d="M43 60L51 31Q80 22 109 31L117 60Z" fill="${a.helmet}" stroke="#253b3e" stroke-width="3"/><path d="M31 61Q80 52 129 61" stroke="${a.helmet}" stroke-width="13" stroke-linecap="round"/><path d="M48 48H112" stroke="${a.accent}" stroke-width="7"/>`
      : `<path d="M42 62Q37 18 80 18Q123 18 118 62L104 64L101 48H59L57 64Z" fill="${a.helmet}" stroke="#253b3e" stroke-width="3"/><path d="M75 20V47H86V20" fill="${a.accent}"/>${a.id === 'stunt' ? `<path d="M64 21L69 8L79 19L90 8L96 24" fill="${a.accent}"/>` : ''}`;
}

/** Compact portrait shared by the character selector and garage. */
export function characterSVG(character = {}) {
  const a = driverAppearance(character);
  const headgear = portraitGear(a);
  return `<svg viewBox="0 0 160 160" fill="none" aria-hidden="true"><circle cx="80" cy="80" r="74" fill="${a.color}" fill-opacity=".12"/><path d="M23 155V135Q25 107 63 103H97Q135 107 137 135V155Z" fill="${a.color}" stroke="#253b3e" stroke-width="3"/><path d="M60 105L80 121L100 105" stroke="${a.accent}" stroke-width="10" stroke-linejoin="round"/><path d="M80 122V155" stroke="#fff3ce" stroke-width="3"/><path d="M61 87V108Q80 124 99 108V87" fill="${a.skin}"/><ellipse cx="80" cy="69" rx="32" ry="38" fill="${a.skin}" stroke="#253b3e" stroke-width="3"/><path d="M56 67Q65 57 77 65M84 65Q96 57 106 66" stroke="#253b3e" stroke-width="4" stroke-linecap="round"/><circle cx="68" cy="68" r="3" fill="#253b3e"/><circle cx="95" cy="68" r="3" fill="#253b3e"/><path d="M71 89Q81 96 92 88" stroke="#81533f" stroke-width="3" stroke-linecap="round"/>${headgear}<path d="M40 140H61M101 140H120" stroke="${a.accent}" stroke-width="5" stroke-linecap="round"/></svg>`;
}
