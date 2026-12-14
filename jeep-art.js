import { roundRect } from './app-platform.js';
import { drawDriver } from './driver-art.js';

const TAU = Math.PI * 2;
const INK = '#243137';

function tint(hex, amount) {
  return `rgb(${hex.match(/[\da-f]{2}/gi).map(value => {
    const n = parseInt(value, 16);
    return Math.round(amount > 0 ? n + (255 - n) * amount : n * (1 + amount));
  }).join(',')})`;
}

function path(c, points, fill, stroke = INK, width = .035) {
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}

function box(c, x, y, w, h, r, fill, stroke, width = .025) {
  c.beginPath(); roundRect(c, x, y, w, h, r);
  c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}

function line(c, points, color, width = .025) {
  c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

function circle(c, x, y, r, fill, stroke, width = .025) {
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}

function bolt(c, x, y, size = .024) {
  circle(c, x, y, size, '#b3c0b8', '#243333', .012);
  line(c, [[x - size * .45, y], [x + size * .45, y]], '#596b68', .008);
}

/** Painted body only: the physics renderer draws the moving axles and tyres. */
export function drawJeepBody(c, time = 0, paint = '#ec7249', quality = 'high', motion = 0, appearance) {
  drawJeepBodyLayer(c, paint, quality, 'rear');
  drawDriver(c, -.17, -.13, time, '#d86642', { quality, motion, driver: appearance });
  drawJeepBodyLayer(c, paint, quality, 'front');
}

// Separate static panels from the driver so the game can reuse sharp body
// sprites while the scarf/head, suspension and wheels keep moving every frame.
export function drawJeepBodyLayer(c, paint = '#ec7249', quality = 'high', layer = 'front') {
  const detailed = quality !== 'low';
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  if (layer === 'rear') {
    drawRear(c, detailed);
    c.restore();
    return;
  }
  const dark = tint(paint, -.38), light = tint(paint, .48);
  const finish = c.createLinearGradient(0, -.59, 0, .39);
  finish.addColorStop(0, light); finish.addColorStop(.27, tint(paint, .13));
  finish.addColorStop(.6, paint); finish.addColorStop(1, dark);
  const metal = c.createLinearGradient(0, .22, 0, .47);
  metal.addColorStop(0, '#c5d2cd'); metal.addColorStop(.3, '#7e9392');
  metal.addColorStop(.55, '#d4ded5'); metal.addColorStop(1, '#344951');

  drawFront(c, detailed, paint, dark, light, finish, metal);
  c.restore();
}

function drawRear(c, detailed) {
  // Rear spare, frame rail and the dark footwell sit behind the painted tub.
  box(c, -2.11, -.38, .36, 1.02, .14, '#1d292d', '#101d24', .04);
  box(c, -2.08, -.32, .16, .87, .06, '#47534e');
  if (detailed) {
    for (let i = 0; i < 7; i++) line(c, [[-2.1, -.27 + i * .12], [-1.92, -.23 + i * .12]], '#101f24', .047);
    line(c, [[-2.05, -.31], [-2.05, .49]], '#8c9b8b', .022);
  }
  path(c, [[-1.97,.22],[-1.77,.1],[1.87,.1],[2.09,.25],[1.99,.48],[-1.96,.48]], '#26353b', '#14242c', .05);
  line(c, [[-1.86,.36],[1.91,.36]], '#5c7071', .045);
  box(c, -.81, -.34, 1.8, .6, .06, '#273a3d');

  // Upholstery, a visible instrument binnacle and the driver's seated pose.
  box(c, -.73, -.81, .22, .92, .08, '#25333a', '#17242b', .035);
  box(c, -.7, -.77, .09, .64, .03, '#67756b');
  box(c, -.7, -.12, .83, .23, .07, '#3f514d', '#223238');
  if (detailed) {
    line(c, [[-.66,-.69],[-.66,-.23]], '#99a18a', .013);
    line(c, [[-.57,-.075],[-.02,-.075]], '#93a18c', .015);
  }
  path(c, [[.67,-.53],[.91,-.67],[1.1,-.48],[1.1,-.22],[.76,-.24]], '#34464a');
  circle(c, .8, -.49, .075, '#162930', '#92a7a6', .017);
  line(c, [[.8,-.49],[.83,-.53]], '#f5d580', .012);
}

function drawFront(c, detailed, paint, dark, light, finish, metal) {
  // Roll bar and canvas top have separate lit faces, stitching and brackets.
  line(c, [[-1.43,-.22],[-1.37,-1.44],[-1.23,-1.54],[.72,-1.54],[1.09,-.48]], '#172b31', .13);
  line(c, [[-1.4,-.26],[-1.34,-1.42],[-1.22,-1.5],[.7,-1.5]], '#718b82', .039);
  const canvas = c.createLinearGradient(0, -1.73, 0, -1.46);
  canvas.addColorStop(0, '#fff6d5'); canvas.addColorStop(.45, '#e9d8a8'); canvas.addColorStop(1, '#a99c73');
  box(c, -1.51, -1.69, 2.32, .22, .075, canvas, '#5e6757', .025);
  line(c, [[-1.45,-1.635],[.71,-1.635]], '#fff9df', .025);
  if (detailed) {
    for (let i = 0; i < 15; i++) line(c, [[-1.43 + i * .145,-1.52],[-1.38 + i * .145,-1.52]], '#a99c76', .012);
    line(c, [[-1.12,-1.64],[-1.09,-1.51]], '#a69e794d', .018);
    line(c, [[.31,-1.64],[.34,-1.51]], '#a69e794d', .018);
  }
  path(c, [[.72,-1.46],[1.01,-.61],[.66,-.61],[.55,-1.46]], '#a5d7d93b', '#344e54', .025);
  path(c, [[.61,-1.43],[.73,-1.43],[.95,-.66],[.86,-.66]], '#edfdf343', null);
  line(c, [[.73,-1.47],[1.04,-.58]], '#c2d5c7', .07);
  line(c, [[.78,-.75],[.92,-.93]], '#284049', .025);
  bolt(c, .79, -1.29); bolt(c, 1.0, -.64);

  // A curved side shell, shoulder highlights and a darker recessed door.
  c.beginPath(); c.moveTo(-1.84,-.47); c.lineTo(-.66,-.47);
  c.quadraticCurveTo(-.49,-.43,-.37,-.09); c.lineTo(.61,-.09);
  c.lineTo(.8,-.55); c.lineTo(1.67,-.52);
  c.quadraticCurveTo(1.96,-.47,1.99,-.16); c.lineTo(1.93,.3);
  c.lineTo(-1.87,.3); c.closePath(); c.fillStyle = finish; c.fill();
  c.strokeStyle = INK; c.lineWidth = .045; c.stroke();
  path(c, [[-1.77,-.4],[-.72,-.4],[-.65,-.29],[-1.78,-.28]], '#ffe9bc55', null);
  path(c, [[.87,-.5],[1.65,-.47],[1.82,-.36],[.85,-.38]], '#fff4d959', null);
  line(c, [[-1.81,-.43],[-.72,-.43]], light, .025);
  line(c, [[.88,-.51],[1.64,-.48]], light, .032);
  box(c, -.55, -.015, 1.17, .315, .035, dark, '#723e312f', .02);
  path(c, [[-.52,.005],[.58,.005],[.56,.23],[-.49,.23]], finish, '#ffd8a452', .016);
  line(c, [[-.48,.255],[.55,.255]], '#25343d88', .018);
  box(c, -.21, .025, .32, .068, .026, '#26373c');
  box(c, -.19, .02, .28, .045, .018, metal);
  for (const x of [-.48,.54]) { bolt(c, x, .16, .026); }
  box(c, .62, -.03, .09, .18, .014, dark, '#273c3f', .018);
  if (detailed) {
    line(c, [[.665,-.005],[.665,.12]], '#e6b17f', .017);
    bolt(c, .665, .025, .012); bolt(c, .665, .105, .012);
  }

  // Deep wheel wells and rolled fender edges follow the original wheel centres.
  for (const x of [-1.35,1.35]) {
    c.beginPath(); c.arc(x,.43,.72,Math.PI,TAU); c.closePath(); c.fillStyle = '#192d34'; c.fill();
    c.beginPath(); c.arc(x,.43,.73,Math.PI + .1,TAU - .1); c.strokeStyle = dark; c.lineWidth = .19; c.stroke();
    c.beginPath(); c.arc(x,.405,.75,Math.PI + .14,TAU - .17); c.strokeStyle = finish; c.lineWidth = .12; c.stroke();
    c.beginPath(); c.arc(x,.402,.79,Math.PI + .26,Math.PI * 1.83); c.strokeStyle = light; c.lineWidth = .02; c.stroke();
    if (detailed) {
      for (let i = 0; i < 5; i++) { const a = Math.PI + .28 + i * .64; bolt(c, x + Math.cos(a) * .755, .43 + Math.sin(a) * .755, .015); }
    }
  }

  // Rear quarter hardware and the front bonnet's pressed louvers.
  circle(c, -1.03, -.27, .105, dark, '#fff0ca6b', .016);
  circle(c, -1.03, -.27, .064, '#4b5751', '#c0c5aa', .018);
  line(c, [[-1.07,-.27],[-.99,-.27]], '#d9d7b4', .021);
  if (detailed) {
    box(c, -1.71, -.405, .2, .1, .015, '#6c7060', '#283f41', .018);
    bolt(c, -1.66, -.355, .017); bolt(c, -1.56, -.355, .017);
    for (let i = 0; i < 4; i++) {
      box(c, 1.17 + i * .105, -.385, .045, .18, .018, '#3a3431', '#f6bb9144', .014);
      line(c, [[1.18 + i * .105,-.36],[1.18 + i * .105,-.225]], '#152b32', .012);
    }
    line(c, [[1.03,-.47],[1.05,-.22]], dark, .023);
    box(c, .91, -.32, .065, .13, .013, '#414a43', '#e2c5a2', .014);
  }
  // Mirror has a dark housing, bevelled glass and a tiny sky glint.
  line(c, [[.98,-.64],[1.12,-.87],[1.22,-.88]], '#263942', .045);
  box(c, 1.1, -.99, .27, .18, .045, '#253b42', '#668b94', .02);
  box(c, 1.15, -.965, .17, .115, .026, '#92bbbd');
  line(c, [[1.18,-.95],[1.27,-.91]], '#e0f5e3', .02);

  // A warm ribbed headlamp, amber indicator and layered steel bumpers.
  box(c, 1.71, -.38, .26, .27, .06, '#293b3c', '#a4b4a3', .035);
  const lamp = c.createRadialGradient(1.83,-.28,.015,1.83,-.24,.17);
  lamp.addColorStop(0,'#ffffe4'); lamp.addColorStop(.6,'#ffeab1'); lamp.addColorStop(1,'#d2a35d');
  box(c, 1.745, -.35, .2, .21, .04, lamp, '#fff7cb', .015);
  if (detailed) {
    for (let i = 0; i < 4; i++) line(c, [[1.77 + i * .045,-.32],[1.77 + i * .045,-.17]], '#ccad7666', .008);
  }
  box(c, 1.91, -.06, .075, .085, .02, '#efb345', '#633f28', .015);
  box(c, -1.94, -.16, .115, .18, .025, '#9c3a30', '#25363b', .02);
  box(c, -1.925, -.145, .08, .075, .015, '#ed775a');
  for (const x of [-2.08,1.8]) {
    box(c, x, .23, .4, .21, .045, '#293b44', '#172a35', .025);
    box(c, x + .025, .25, .35, .09, .025, metal);
    if (detailed) { bolt(c, x + .08, .295, .017); bolt(c, x + .3, .295, .017); }
  }
  box(c, -.55, .32, 1.18, .12, .025, '#273a41', '#80918a', .017);
  if (detailed) {
    for (let i = 0; i < 6; i++) line(c, [[-.45 + i * .17,.345],[-.4 + i * .17,.4]], '#5b6b63', .025);
    line(c, [[-1.78,.02],[-1.7,-.01]], '#e9c5a333', .016);
    line(c, [[.91,-.14],[1.04,-.13]], '#f5d2af38', .014);
  }
}
