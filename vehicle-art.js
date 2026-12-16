import { roundRect } from './app-platform.js';
import { drawDriver } from './driver-art.js';
import { VEHICLE_TUNING } from './physics.js';

const TAU = Math.PI * 2;
const INK = '#20313a';

function tint(hex, amount) {
  const rgb = hex.match(/[\da-f]{2}/gi).map(value => parseInt(value, 16));
  return `rgb(${rgb.map(value => Math.round(amount > 0 ? value + (255 - value) * amount : value * (1 + amount))).join(',')})`;
}

function paintFinish(c, color) {
  const paint = /^#[\da-f]{6}$/i.test(color) ? color : '#e4b33b';
  const finish = c.createLinearGradient(-0.3, -1.65, 0.15, 0.43);
  finish.addColorStop(0, tint(paint, 0.48));
  finish.addColorStop(0.40, tint(paint, 0.19));
  finish.addColorStop(0.61, paint);
  finish.addColorStop(0.72, tint(paint, -0.12));
  finish.addColorStop(1, tint(paint, -0.45));
  return finish;
}

function metal(c, x, y, width, height, radius = 0.025) {
  const finish = c.createLinearGradient(0, y, 0, y + height);
  finish.addColorStop(0, '#d9e4d7');
  finish.addColorStop(0.24, '#8faaa0');
  finish.addColorStop(0.52, '#b8c9bd');
  finish.addColorStop(1, '#3b534c');
  box(c, x, y, width, height, radius, finish);
}

function glassReflection(c, points) {
  c.save();
  shape(c, points);
  c.clip();
  const reflection = c.createLinearGradient(-0.8, -1.5, 0.7, -0.4);
  reflection.addColorStop(0, '#d8f4ed40');
  reflection.addColorStop(0.46, '#c3ebe509');
  reflection.addColorStop(1, '#132f3b33');
  c.fillStyle = reflection; c.fillRect(-2, -2, 4, 2);
  shape(c, [[-1.35, -1.8], [-0.91, -1.8], [0.46, -0.32], [0.23, -0.32]], '#f3fff127');
  shape(c, [[-0.8, -1.8], [-0.68, -1.8], [0.71, -0.32], [0.62, -0.32]], '#f3fff138');
  c.restore();
}

function rivets(c, points) {
  for (const [x, y] of points) {
    c.fillStyle = '#192f2e88'; c.beginPath(); c.arc(x, y, 0.035, 0, TAU); c.fill();
    c.fillStyle = '#e1e6c6bb'; c.beginPath(); c.arc(x - 0.008, y - 0.008, 0.017, 0, TAU); c.fill();
  }
}

function shape(c, points, fill, stroke, width = 0.06) {
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}

function box(c, x, y, width, height, radius, fill) {
  c.fillStyle = fill; c.beginPath(); roundRect(c, x, y, width, height, radius); c.fill();
}

function line(c, points, color, width = 0.06) {
  c.strokeStyle = color; c.lineWidth = width; c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.stroke();
}

export function drawCabinDriver(c, seat, time, options) {
  const { x, y, shirt, scale, window } = seat;
  c.save();
  if (window === 'dome') {
    c.beginPath(); c.ellipse(-.13,-.66,1.11,.91,0,Math.PI,TAU); c.lineTo(.98,-.2); c.lineTo(-1.24,-.2); c.closePath(); c.clip();
    c.globalAlpha *= .92;
  } else if (window) {
    shape(c, window); c.clip();
  }
  c.translate(x, y); c.scale(scale, scale);
  drawDriver(c, 0, 0, time, shirt, options);
  c.restore();
}

function disc(c, x, y, radius, fill, stroke, width = .02) {
  c.beginPath(); c.arc(x, y, radius, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}

function lamp(c, x, y, width, height, quality = 'high', red = false) {
  box(c, x - .025, y - .025, width + .05, height + .05, .035, '#172934');
  metal(c, x, y, width, height, .028);
  const lens = c.createLinearGradient(x, y, x + width, y + height);
  lens.addColorStop(0, red ? '#ffe4aa' : '#fffde4');
  lens.addColorStop(.35, red ? '#ef7152' : '#fff2b1');
  lens.addColorStop(1, red ? '#8e342d' : '#bda366');
  box(c, x + .025, y + .025, width - .05, height - .05, .018, lens);
  if (quality === 'low') return;
  for (let i = 1; i < 4; i++) line(c, [[x + width * i / 4, y + .035], [x + width * i / 4, y + height - .035]], red ? '#ffd3aa88' : '#fffef8b3', .012);
  line(c, [[x + .04, y + .04], [x + width - .04, y + .04]], '#ffffffbb', .018);
}

function roundLamp(c, x, y, radius, quality = 'high') {
  disc(c, x, y, radius + .025, '#182936', '#748a91', .025);
  const lens = c.createRadialGradient(x - radius * .3, y - radius * .4, radius * .05, x, y, radius);
  lens.addColorStop(0, '#fffff5'); lens.addColorStop(.45, '#fff0bd'); lens.addColorStop(1, '#b7a06a');
  disc(c, x, y, radius * .81, lens, '#f4edce', .018);
  if (quality !== 'low') {
    line(c, [[x - radius * .6, y], [x + radius * .6, y]], '#fffefbcc', .014);
    line(c, [[x, y - radius * .6], [x, y + radius * .6]], '#8f8f7655', .012);
  }
}

function fuelCap(c, x, y, radius = .09) {
  disc(c, x, y, radius, '#263d46', '#a5b6b4', .018);
  line(c, [[x - radius * .55, y - radius * .15], [x + radius * .55, y - radius * .15]], '#c5d0c6', .025);
}

function mirror(c, x, y, direction = 1) {
  line(c, [[x, y + .2], [x + .08 * direction, y + .035]], INK, .045);
  box(c, x + .02 * direction, y - .05, .25, .15, .045, '#1c3038');
  metal(c, x + .06 * direction, y - .025, .18, .045, .015);
}

function vents(c, x, y, count, height, quality = 'high') {
  for (let i = 0; i < count; i++) {
    line(c, [[x + i * .09, y], [x + i * .09 - .02, y + height]], '#152b35bb', .035);
    if (quality !== 'low') line(c, [[x + .022 + i * .09, y + .015], [x + .002 + i * .09, y + height]], '#f6e6c95c', .012);
  }
}

function buggy(c, paint, quality, cabin) {
  // Rear engine block and slender exhaust distinguish the open-frame buggy.
  box(c, -1.76, -0.36, 0.79, 0.57, 0.07, '#526056');
  metal(c, -1.58, -0.52, 0.48, 0.16, 0.045);
  for (let i = 0; i < 4; i++) line(c, [[-1.64 + i * 0.16, -0.27], [-1.64 + i * 0.16, 0.07]], '#a8ac91', 0.045);
  line(c, [[-1.59, -0.46], [-1.78, -0.68], [-1.95, -0.68]], INK, 0.105);
  // The driver remains visible through the unglazed cage.
  c = cabin(-.23, -.06, '#a86c44');
  line(c, [[-1.48, 0.23], [-1.09, -1.19], [-0.78, -1.47], [0.29, -1.47], [1.19, 0.12]], INK, 0.105);
  line(c, [[-1.04, -1.18], [-0.77, -1.41], [0.28, -1.41], [1.13, 0.12]], paint, 0.045);
  line(c, [[-1.05, -1.15], [0.55, 0.17]], '#63735b', 0.065);
  line(c, [[-1.42, 0.15], [-1.05, -1.15], [-0.77, -1.43], [0.27, -1.43]], '#cbd4ad55', 0.023);
  // Low, angular bodywork sits over the independent wheel renderer.
  shape(c, [[-1.94, 0.13], [-1.52, -0.12], [-0.88, -0.18], [-0.44, 0.01], [0.55, 0.01], [0.93, -0.27], [1.52, -0.18], [1.94, 0.13], [1.67, 0.39], [-1.69, 0.39]], paint, INK, 0.055);
  shape(c, [[-1.7, 0.29], [-0.68, 0.15], [0.56, 0.16], [1.7, 0.28], [1.57, 0.4], [-1.59, 0.4]], '#293e3433');
  line(c, [[-1.78, -0.01], [-1.46, -0.12], [-1.1, -0.14]], '#f7d977', 0.055);
  line(c, [[0.98, -0.21], [1.46, -0.13], [1.72, 0.06]], '#f7d977', 0.055);
  box(c, -0.57, 0.13, 1.12, 0.16, 0.035, '#f1cf65');
  rivets(c, [[-1.62, 0.15], [-0.63, 0.15], [0.68, 0.15], [1.61, 0.13]]);
  line(c, [[-1.92, 0.43], [-0.95, 0.43], [0.89, 0.43], [1.96, 0.32]], INK, 0.105);
  // Small race plate, off-road lamps, and rear brake light.
  box(c, -0.43, -0.02, 0.58, 0.31, 0.04, '#f5eccb');
  c.fillStyle = INK; c.font = 'bold 0.23px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('02', -0.14, 0.15);
  for (const x of [0.97, 1.35]) roundLamp(c, x, -.34, .105, quality);
  lamp(c, -1.9, .035, .15, .16, quality, true);
  if (quality !== 'low') {
    // Exposed finned motor, intake and reinforced cage joints.
    metal(c, -1.73, -.39, .59, .2, .025);
    for (let i = 0; i < 6; i++) line(c, [[-1.67 + i * .085, -.38], [-1.67 + i * .085, -.2]], '#293c46', .018);
    disc(c, -1.24, -.34, .12, '#23353f', '#b0b8a5', .028);
    line(c, [[-1.24, -.45], [-1.1, -.62], [-.97, -.62]], '#d49a54', .055);
    line(c, [[-1.72, -.5], [-1.87, -.67], [-2.04, -.67]], '#c3cdc8', .032);
    line(c, [[-1.37, -.08], [-1.18, .07], [-.77, .09]], '#c66b47', .026);
    for (const [x,y] of [[-1.08,-1.15],[-.78,-1.44],[.28,-1.44],[1.05,-.1]]) {
      disc(c, x, y, .065, '#566b72', '#a6b4b4', .018);
      disc(c, x, y, .023, '#d7dac8');
    }
    line(c, [[-.49, .34], [.59, .34]], '#0e283c99', .03);
    vents(c, -1.04, -.06, 3, .14, quality);
    mirror(c, .48, -.69);
    rivets(c, [[-.56,.2],[.49,.2],[-1.62,-.02],[1.57,.04]]);
  }
}

function truck(c, paint, quality, cabin) {
  const light = '#ffffff44', dark = '#20383244';
  // Broad pickup bed and a separate tall, glazed cab.
  box(c, -2.12, 0.15, 4.35, 0.31, 0.07, INK);
  box(c, -2.07, -0.5, 1.48, 0.25, 0.04, '#466b61');
  line(c, [[-1.97, -0.46], [-1.97, -0.69], [-0.76, -0.69], [-0.76, -0.44]], INK, 0.07);
  box(c, -1.98, -0.52, 1.2, 0.08, 0.025, '#abbd9d');
  shape(c, [[-0.7, -0.4], [-0.63, -1.49], [-0.44, -1.62], [0.5, -1.62], [0.91, -0.61], [1.83, -0.59], [2.12, -0.34], [2.12, 0.27], [-2.1, 0.27], [-2.1, -0.44]], paint, INK, 0.055);
  // Rear window and front windshield reveal the tiny driver.
  shape(c, [[-0.49, -1.42], [-0.39, -0.7], [0.67, -0.7], [0.38, -1.42]], '#b8d6c8');
  shape(c, [[-0.47, -1.4], [-0.4, -0.72], [0.66, -0.72], [0.36, -1.4]], '#36584c');
  c = cabin(-.14, -.12, '#c38957', .9, [[-.47,-1.4],[-.4,-.72],[.66,-.72],[.36,-1.4]]);
  // Tint leaves the face legible while the pillar defines a pickup silhouette.
  shape(c, [[-0.47, -1.4], [-0.4, -0.72], [0.66, -0.72], [0.36, -1.4]], '#cce5d322');
  line(c, [[0.38, -1.44], [0.69, -0.66]], light, 0.095);
  line(c, [[-0.47, -1.47], [0.43, -1.47]], '#c6d6bd', 0.055);
  box(c, -0.65, -1.65, 1.22, 0.13, 0.04, light);
  // Painted door and horizontal two-tone sill; wheels overlap the arches.
  shape(c, [[-0.58, -0.66], [0.75, -0.66], [0.82, 0.23], [-0.58, 0.23]], paint);
  line(c, [[-0.55, -0.52], [-0.55, 0.17], [0.71, 0.17], [0.71, -0.52]], dark, 0.028);
  box(c, -0.38, -0.44, 0.28, 0.065, 0.025, '#e6dcb7');
  glassReflection(c, [[-0.47, -1.4], [-0.4, -0.72], [0.66, -0.72], [0.36, -1.4]]);
  box(c, -2.08, -0.36, 1.38, 0.1, 0.025, light);
  box(c, 0.93, -0.57, 0.94, 0.09, 0.025, light);
  box(c, -2.1, 0.17, 4.2, 0.15, 0.025, dark);
  for (const x of [-1.55, 1.55]) {
    c.fillStyle = INK; c.beginPath(); c.arc(x, 0.61, 0.78, Math.PI, TAU); c.fill();
    c.strokeStyle = paint; c.lineWidth = 0.12; c.beginPath(); c.arc(x, 0.61, 0.79, Math.PI + 0.08, TAU - 0.08); c.stroke();
  }
  box(c, 1.95, -0.39, 0.2, 0.25, 0.035, '#eee3b9');
  box(c, 2, -0.35, 0.13, 0.16, 0.025, '#fae5a2');
  for (let i = 0; i < 3; i++) line(c, [[1.66 + i * 0.075, -0.31], [1.66 + i * 0.075, -0.12]], dark, 0.035);
  box(c, -2.13, -0.3, 0.12, 0.18, 0.02, '#d26a49');
  box(c, -2.24, 0.28, 0.36, 0.15, 0.035, '#43574b');
  box(c, 2, 0.28, 0.34, 0.15, 0.035, '#43574b');
  metal(c, -2.2, 0.28, 0.29, 0.065);
  metal(c, 2.03, 0.28, 0.26, 0.065);
  box(c, 0.66, -0.91, 0.26, 0.14, 0.04, INK);
  line(c, [[0.69, -0.89], [0.86, -0.89]], '#d3e1c666', 0.025);
  line(c, [[0.76, -0.8], [0.7, -0.63]], INK, 0.05);
  c.fillStyle = '#e5e2bc'; c.font = 'bold 0.18px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('03', -1.11, -0.05);
  lamp(c, 1.96, -.37, .19, .23, quality);
  lamp(c, -2.12, -.31, .13, .19, quality, true);
  if (quality !== 'low') {
    // Folded bed panels, cab hardware and the separate steel running board.
    line(c, [[-2.03, -.35], [-.76, -.35]], '#152b3d66', .035);
    line(c, [[-2.02, -.28], [-.76, -.28]], '#ecf8e447', .022);
    line(c, [[-2.02, -.48], [-2.02, .05]], '#112d3a88', .024);
    metal(c, -1.98, -.6, 1.18, .045, .015);
    for (const x of [-1.88,-.9]) {
      box(c, x, -.6, .05, .16, .01, '#aabbb5');
      rivets(c, [[x + .025,-.49]]);
    }
    fuelCap(c, -1.79, -.13, .085);
    line(c, [[-.52, -.62], [-.52, .15], [.66, .15], [.66, -.59]], '#1c3e4b99', .022);
    line(c, [[-.49, -.59], [-.49, .12], [.63, .12]], '#d8e6dc66', .012);
    metal(c, -.35, -.48, .28, .07, .025);
    box(c, -.53, -.24, .05, .13, .012, '#839b9b');
    box(c, -.53, .01, .05, .11, .012, '#839b9b');
    metal(c, -.63, .26, 1.51, .095, .023);
    for (let i = 0; i < 8; i++) line(c, [[-.55 + i * .17,.29],[-.48 + i * .17,.29]], '#3e5961', .018);
    vents(c, 1.36, -.4, 5, .18, quality);
    mirror(c, .69, -.94);
    line(c, [[.94,-.58],[1.8,-.58]], '#f3f4dbbb', .035);
    rivets(c, [[-.59,-.57],[.75,-.57],[1.89,-.45],[-2.02,.18]]);
  }
}

function rally(c, paint, quality, cabin) {
  shape(c, [[-2.08, 0.29], [-2.02, -0.58], [-1.43, -0.64], [-0.85, -1.46], [0.52, -1.46], [1.12, -0.68], [1.93, -0.51], [2.11, 0.27]], paint, INK);
  shape(c, [[-1.16, -0.68], [-0.71, -1.31], [0.44, -1.31], [0.91, -0.68]], '#345d55');
  c = cabin(-.2, -.05, '#d6d3bb', .9, [[-1.16,-.68],[-.71,-1.31],[.44,-1.31],[.91,-.68]]);
  shape(c, [[-1.16, -0.68], [-0.71, -1.31], [0.44, -1.31], [0.91, -0.68]], '#c5e2dd22');
  glassReflection(c, [[-1.16, -0.68], [-0.71, -1.31], [0.44, -1.31], [0.91, -0.68]]);
  line(c, [[-0.07, -1.31], [-0.07, -0.67]], paint, 0.095);
  line(c, [[-0.84, -1.43], [0.5, -1.43]], '#fff6df66', 0.04);
  line(c, [[-0.9, -0.58], [-0.9, 0.09], [0.53, 0.09], [0.53, -0.57]], '#183d394d', 0.025);
  metal(c, 0.21, -0.55, 0.24, 0.055, 0.018);
  for (let i = 0; i < 3; i++) line(c, [[1.21 + i * 0.13, -0.51], [1.17 + i * 0.13, -0.31]], '#283c3a99', 0.045);
  box(c, -2.13, -0.73, 0.64, 0.11, 0.02, INK);
  line(c, [[-1.86, -0.64], [-1.86, -0.82]], INK, 0.08);
  box(c, -2.09, 0.17, 4.21, 0.23, 0.04, INK);
  for (const x of [-1.4, 1.4]) { c.fillStyle = INK; c.beginPath(); c.arc(x, 0.47, 0.64, Math.PI, TAU); c.fill(); }
  box(c, -0.52, -0.44, 0.7, 0.52, 0.035, '#f5ecd4');
  c.fillStyle = INK; c.font = 'bold .29px Arial'; c.textAlign = 'center'; c.fillText('04', -0.17, -0.07);
  box(c, 1.82, -0.37, 0.25, 0.18, 0.025, '#faedbc');
  line(c, [[0.96, -0.54], [1.75, -0.44]], '#fff2d655', 0.07);
  lamp(c, 1.83, -.38, .24, .2, quality);
  lamp(c, -2.04, -.45, .16, .16, quality, true);
  if (quality !== 'low') {
    // A deep front splitter, spoiler end plates and race-bred side hardware.
    shape(c, [[1.59,.24],[2.14,.2],[2.23,.34],[1.64,.36]], '#172c3c', '#708b92', .025);
    line(c, [[-2.1,-.75],[-1.43,-.75]], '#8ba2a6', .035);
    box(c, -2.16, -.84, .09, .25, .018, '#263c47');
    box(c, -1.54, -.79, .07, .18, .014, '#263c47');
    line(c, [[-.88,-.54],[-.88,.07],[.5,.07],[.5,-.55]], '#1c384488', .02);
    metal(c, .18, -.55, .28, .065, .02);
    fuelCap(c, -1.22, -.35, .075);
    mirror(c, .67, -.79);
    vents(c, 1.1, -.5, 5, .15, quality);
    box(c, .65, -.14, .44, .1, .015, '#253b48');
    c.fillStyle = '#e7eee6'; c.font = 'bold .07px Arial'; c.textAlign = 'center'; c.fillText('RALLY', .87, -.065);
    line(c, [[-.79,-.12],[-.79,.07]], '#d49e4d', .035);
    line(c, [[-1.67,.17],[-1.62,.43]], '#d9684c', .05);
    line(c, [[1.67,.17],[1.62,.43]], '#d9684c', .05);
    line(c, [[1.72,.17],[1.67,.43]], '#263b45', .014);
    box(c, -1.91, -.1, .29, .06, .015, '#d6dec9');
    rivets(c, [[-.82,-.49],[.47,-.49],[-.8,.04],[.48,.04],[1.95,.05]]);
  }
}

function monster(c, paint, quality, cabin) {
  // Lifted short-wheelbase SUV: the large wheels are supplied by physics.
  shape(c, [[-1.94, 0.03], [-1.85, -0.89], [-0.95, -1.5], [0.46, -1.5], [0.92, -0.75], [1.85, -0.64], [2.03, 0.15]], paint, INK, 0.085);
  shape(c, [[-1.62, -0.89], [-0.85, -1.34], [0.36, -1.34], [0.68, -0.8]], '#395a52');
  c = cabin(-.27, -.2, '#a5986c', .82, [[-1.62,-.89],[-.85,-1.34],[.36,-1.34],[.68,-.8]]);
  glassReflection(c, [[-1.62, -0.89], [-0.85, -1.34], [0.36, -1.34], [0.68, -0.8]]);
  line(c, [[-0.53, -1.34], [-0.53, -0.8]], paint, 0.11);
  line(c, [[-0.91, -1.47], [0.43, -1.47]], '#fff7de66', 0.05);
  line(c, [[-0.48, -0.69], [-0.48, -0.06], [0.68, -0.06], [0.68, -0.66]], '#203c3544', 0.03);
  metal(c, -0.28, -0.61, 0.24, 0.055, 0.018);
  box(c, -2.08, 0.03, 4.22, 0.32, 0.055, INK);
  metal(c, -1.94, -0.02, 4, 0.12, 0.02);
  box(c, 1.76, -0.49, 0.31, 0.2, 0.03, '#f3e3a4');
  box(c, -1.05, -1.63, 1.65, 0.13, 0.03, INK);
  for (let i=0;i<4;i++) box(c,-0.92+i*.43,-1.8,.22,.17,.03,'#e8e0b8');
  line(c, [[-1.3, .25], [-.7,.6], [.7,.6], [1.3,.25]], '#92a58d',.1);
  rivets(c, [[-1.62, -0.32], [-0.61, -0.32], [0.81, -0.32], [1.61, -0.32]]);
  lamp(c, 1.78, -.5, .29, .2, quality);
  if (quality !== 'low') {
    for (let i=0;i<4;i++) roundLamp(c, -.81 + i * .43, -1.73, .095, quality);
    line(c, [[-.42,-.67],[-.42,-.11],[.62,-.11],[.62,-.65]], '#17334099', .025);
    line(c, [[-.38,-.61],[-.38,-.15],[.58,-.15]], '#f3eadb44', .015);
    metal(c, -.26, -.64, .27, .07, .022);
    mirror(c, .65, -.96);
    fuelCap(c, -1.49, -.55, .09);
    vents(c, 1.03, -.59, 5, .18, quality);
    box(c, -1.01, -.61, .14, .34, .02, '#1d3440');
    line(c, [[-.94,-.58],[-.94,-.29]], '#6a8a95', .02);
    metal(c, -.67, .24, 1.41, .09, .02);
    for (const x of [-1.12,1.13]) {
      box(c, x, .29, .12, .26, .025, '#a37743');
      line(c, [[x+.06,.3],[x+.06,.58]], '#c7d5d3', .035);
    }
    line(c, [[1.68,-.2],[2.01,-.2]], '#172a34', .055);
    line(c, [[-1.81,-.13],[-1.4,-.13]], '#eddfbd88', .04);
    rivets(c, [[-.42,-.55],[.61,-.55],[-.44,-.2],[.61,-.2]]);
  }
}

function crawler(c, paint, quality, cabin) {
  // Exposed triangulated tube chassis and short upright cab.
  box(c, -1.93, -0.1, 0.55, 0.46, 0.055, '#637365');
  c = cabin(-.27, -.1, '#9aa789');
  line(c, [[-1.84,.26],[-1.18,-.45],[-.85,-1.51],[.31,-1.51],[1.1,-.4],[1.98,.22]], INK,.135);
  line(c, [[-1.18,-.45],[-.85,-1.51],[.31,-1.51],[1.1,-.4]],paint,.07);
  line(c,[[-1.83,.26],[-.87,-.24],[.83,.26],[1.1,-.4],[-.9,.26],[.31,-1.51]],'#657e62',.075);
  line(c,[[-1.17,-.45],[-.84,-1.48],[.3,-1.48],[1.08,-.4]],'#ebd7ad77',.025);
  shape(c,[[-1.88,.1],[-1.12,-.15],[-.55,.08],[.62,.08],[1.05,-.2],[1.92,.06],[1.83,.29],[-1.85,.29]],paint,INK,.06);
  box(c,-.64,.02,1.1,.22,.03,'#ffffff33');
  box(c,1.77,-.18,.25,.18,.03,'#f7e4a4');
  line(c,[[-2,.35],[-1.7,.54],[-.7,.43],[.7,.43],[1.67,.54],[2.05,.29]],INK,.13);
  // Recovery winch and tow hook.
  metal(c,1.79,.26,.31,.18,.03);
  for (let i = 0; i < 3; i++) line(c, [[1.84 + i * 0.075, 0.29], [1.84 + i * 0.075, 0.4]], '#263f3a', 0.025);
  rivets(c, [[-1.51, 0.16], [-0.79, 0.15], [0.66, 0.16], [1.55, 0.14]]);
  line(c,[[2.08,.32],[2.24,.32],[2.24,.48]],'#e38e59',.06);
  lamp(c, 1.77, -.2, .25, .19, quality);
  if (quality !== 'low') {
    // Braided winch spool, recovery hook, gusset plates and open alloy floor.
    box(c, 1.71, .23, .38, .23, .025, '#263b47');
    metal(c, 1.77, .27, .27, .15, .016);
    for (let i=0;i<7;i++) line(c, [[1.79+i*.033,.28],[1.81+i*.033,.4]], '#485d67', .013);
    line(c, [[2.03,.33],[2.2,.33],[2.2,.49],[2.15,.53]], '#bdc9c4', .018);
    line(c, [[2.15,.53],[2.25,.53],[2.25,.45]], '#d38a41', .042);
    for (const [x,y] of [[-1.17,-.45],[-.85,-1.49],[.3,-1.49],[1.08,-.4]]) {
      shape(c, [[x-.09,y+.02],[x+.1,y+.02],[x,y+.14]], '#526971', '#9faeaa', .012);
      disc(c,x,y+.05,.022,'#d9ddce');
    }
    line(c, [[-.62,.03],[.49,.03]], '#dbe7cebb', .022);
    box(c, -.62, .05, 1.1, .14, .01, '#748d88');
    for (let i=0;i<10;i++) {
      const x=-.57+i*.1;
      line(c, [[x,.08],[x+.04,.13]], '#d4dec99c', .012);
    }
    box(c, -1.78, -.2, .4, .22, .02, '#4c635e');
    metal(c, -1.72, -.19, .27, .05, .014);
    fuelCap(c,-1.53,-.02,.055);
    mirror(c,.56,-.7);
    line(c,[[-1.73,-.04],[-1.58,.18],[-1.27,.17]],'#a9beb5',.025);
    rivets(c,[[-.52,.08],[.37,.08],[1.69,.18]]);
  }
}

function rover(c, paint, quality, cabin) {
  // Rounded pressurised cockpit, solar panel and communications aerial.
  box(c,-1.94,-.15,3.98,.5,.1,paint);
  const dome = c.createLinearGradient(0, -1.57, 0, -0.2);
  dome.addColorStop(0, '#e0f2e8'); dome.addColorStop(0.35, '#a6ced0'); dome.addColorStop(1, '#58898f');
  c.fillStyle = dome; c.beginPath(); c.ellipse(-.13,-.66,1.11,.91,0,Math.PI,TAU); c.lineTo(.98,-.2);c.lineTo(-1.24,-.2);c.closePath();c.fill();
  c = cabin(-.34, -.05, '#eee8d2', .9, 'dome');
  c.save(); c.beginPath(); c.ellipse(-.13,-.66,1.11,.91,0,Math.PI,TAU); c.lineTo(.98,-.2);c.lineTo(-1.24,-.2);c.closePath(); c.clip();
  shape(c, [[-1.17, -1.6], [-0.87, -1.6], [0.45, -0.2], [0.21, -0.2]], '#f7fff43b');
  c.restore();
  c.strokeStyle=INK;c.lineWidth=.09;c.beginPath();c.ellipse(-.13,-.66,1.11,.91,0,Math.PI,TAU);c.stroke();
  line(c,[[-1.2,-.64],[-1.2,-.22],[.95,-.22],[.95,-.62]],INK,.08);
  line(c,[[-.26,-1.55],[-.26,-.28]],'#dbebe3',.07);
  box(c,-1.96,-.51,.64,.28,.03,'#556d75');
  for(let i=0;i<4;i++)line(c,[[-1.89+i*.14,-.49],[-1.89+i*.14,-.25]],'#a8c5bf',.025);
  line(c, [[-1.91, -0.38], [-1.35, -0.38]], '#a7cccb', 0.025);
  line(c,[[-1.6,-.51],[-1.82,-1.58]],'#93a59a',.04);
  c.strokeStyle='#c9d5bd';c.lineWidth=.05;c.beginPath();c.arc(-1.82,-1.66,.2,Math.PI*.1,Math.PI*.85);c.stroke();
  for(const x of[-1.4,1.4])box(c,x-.4,.2,.8,.14,.04,INK);
  box(c,1.84,-.12,.25,.18,.03,'#f1e9b6');
  box(c,-.7,-.01,1.2,.13,.02,'#354f6033');
  rivets(c, [[-1.76, 0.05], [-0.94, 0.05], [0.73, 0.05], [1.74, 0.05]]);
  lamp(c,1.84,-.13,.25,.2,quality);
  if (quality !== 'low') {
    // Blue solar cells, pressure seal clamps and instrument access panels.
    box(c,-2.02,-.53,.76,.32,.02,'#cad7d2');
    box(c,-1.97,-.49,.66,.24,.012,'#214b6d');
    for(let i=0;i<5;i++)line(c,[[-1.94+i*.13,-.48],[-1.94+i*.13,-.26]],'#9ac8ddaa',.012);
    line(c,[[-1.95,-.37],[-1.33,-.37]],'#bedde19c',.012);
    for(let i=0;i<7;i++){
      const a=Math.PI+i/6*Math.PI;
      const x=-.13+Math.cos(a)*1.1,y=-.66+Math.sin(a)*.91;
      disc(c,x,y,.043,'#c9d9d4','#536e77',.012);
    }
    line(c,[[-1.1,-.19],[.91,-.19]],'#e8f3e8',.025);
    box(c,-.91,-.03,.74,.23,.025,'#64818b');
    box(c,.01,-.03,.5,.23,.025,'#506d7d');
    for(const [x,y] of [[-.85,.02],[-.23,.02],[.07,.02],[.45,.02]])disc(c,x,y,.023,'#d9e7dc');
    box(c,-.61,.03,.21,.07,.015,'#a5c7c2');
    disc(c,.26,.08,.061,'#2c657c','#c4ddd9',.014);
    disc(c,.26,.08,.022,'#8ed6c4');
    for(const x of[-1.39,1.38]){
      line(c,[[x-.2,.24],[x-.1,.41],[x+.17,.41]],'#bdcfce',.035);
      disc(c,x-.1,.41,.04,'#7a99a2');
    }
    line(c,[[-1.8,-1.59],[-1.71,-1.42]],'#e8eade',.025);
    disc(c,-1.71,-1.42,.035,'#c2dbe1');
    box(c,.85,-.03,.66,.15,.025,'#d8d4b3');
    c.fillStyle='#486572';c.font='bold .085px monospace';c.textAlign='center';c.fillText('LUNAR 07',1.18,.073);
  }
}

function hotrod(c, paint, quality, cabin) {
  // Low coupe cabin, long bonnet and a visible supercharger.
  shape(c,[[-2.04,.24],[-1.97,-.46],[-1.25,-.58],[-.88,-1.36],[.05,-1.36],[.55,-.57],[1.95,-.38],[2.1,.24]],paint,INK,.065);
  shape(c,[[-1.08,-.64],[-.78,-1.23],[-.05,-1.23],[.36,-.62]],'#304f49');
  c = cabin(-.47, .02, '#bfa77c', .9, [[-1.08,-.64],[-.78,-1.23],[-.05,-1.23],[.36,-.62]]);
  glassReflection(c, [[-1.08,-.64],[-.78,-1.23],[-.05,-1.23],[.36,-.62]]);
  line(c,[[-.58,-1.22],[-.58,-.64]],paint,.06);
  line(c, [[-0.84, -1.32], [0.03, -1.32]], '#f0deeb66', 0.04);
  line(c, [[-1.05, -0.51], [-1.05, 0.12], [0.31, 0.12], [0.31, -0.48]], '#251e3c44', 0.025);
  metal(c,-0.86,-0.48,.24,.05,.015);
  metal(c,.66,-.76,.86,.27,.04);
  for(let i=0;i<3;i++)box(c,.75+i*.24,-.93,.17,.22,.025,INK);
  line(c,[[-1.9,.18],[-1.9,.4],[1.92,.4],[2.13,.23]],INK,.12);
  line(c,[[-1.88,.37],[1.91,.37],[2.09,.23]],'#c9d0bb',.035);
  line(c,[[.8,-.09],[.94,.14],[1.15,-.08],[1.3,.15],[1.51,-.05],[1.66,.18]],'#d5c6a1',.075);
  box(c,1.92,-.29,.22,.15,.03,'#f9e7ad');
  box(c,-2.01,-.33,.14,.15,.03,'#c36a4b');
  lamp(c,1.92,-.3,.23,.17,quality);
  lamp(c,-2.03,-.34,.15,.16,quality,true);
  if (quality !== 'low') {
    // A polished blower with individual intake butterflies and heat-stained pipes.
    metal(c,.65,-.76,.89,.27,.035);
    line(c,[[.7,-.57],[1.49,-.57]],'#455862',.022);
    for(let i=0;i<3;i++){
      const x=.83+i*.24;
      disc(c,x,-.86,.1,'#192d39','#b8c6c4',.023);
      line(c,[[x-.067,-.86],[x+.067,-.86]],'#a78a57',.025);
      disc(c,x,-.85,.022,'#d6be82');
    }
    disc(c,.66,-.51,.102,'#243945','#b5c9c5',.023);
    disc(c,.66,-.51,.034,'#aabcb7');
    line(c,[[.67,-.42],[.74,-.16],[1.28,-.11]],'#2b3843',.045);
    line(c,[[.72,-.42],[.8,-.2],[1.28,-.16]],'#bd865a',.018);
    for(let i=0;i<4;i++){
      const x=.77+i*.22;
      line(c,[[x,-.14],[x+.08,.04],[x+.26,.16]],'#30434c',.095);
      line(c,[[x,-.14],[x+.08,.04],[x+.26,.16]],'#b8c4be',.055);
      line(c,[[x+.06,-.04],[x+.13,.08]],'#b28763',.023);
    }
    line(c,[[-1.02,-.5],[-1.02,.08],[.27,.08],[.27,-.47]],'#172d3b99',.025);
    metal(c,-.87,-.5,.25,.065,.02);
    mirror(c,.13,-.71);
    fuelCap(c,-1.3,-.32,.075);
    metal(c,-1.03,.2,1.6,.08,.018);
    line(c,[[-1.94,-.4],[-1.38,-.47]],'#f4e7da55',.027);
    rivets(c,[[.71,-.7],[1.46,-.7],[-.98,-.43],[.25,-.43]]);
  }
}

function atv(c, paint, quality, cabin) {
  // Narrow quad frame, exposed motor, raised front rack and an upright rider.
  line(c, [[-1.55,.29],[-.9,-.18],[.68,-.18],[1.58,.27]], INK, .16);
  box(c,-.8,-.48,1.05,.31,.1,'#293c40');
  metal(c,-.5,-.1,.76,.38,.05);
  line(c,[[-1.48,.01],[-1.32,-.42],[-.93,-.42]], INK,.09);
  line(c,[[.61,-.43],[1.44,-.43],[1.62,-.01]], INK,.09);
  shape(c,[[-1.71,.01],[-1.48,-.37],[-.94,-.42],[-.71,-.11],[.48,-.11],[.83,-.46],[1.45,-.38],[1.75,.01],[1.24,.14],[.77,.03],[-.89,.03],[-1.35,.16]],paint,INK,.055);
  box(c,-.66,-.53,.9,.16,.07,'#26343c');
  line(c,[[.35,-.3],[.63,-.82],[.94,-.78]],INK,.07);
  c = cabin(-.36, -.29, '#ca637a', .9);
  line(c,[[-1.56,-.5],[-.95,-.5]],'#667d80',.055);
  lamp(c,1.38,-.31,.22,.14,quality);
  lamp(c,-1.51,-.28,.12,.12,quality,true);
  if (quality !== 'low') {
    for (let i=0;i<4;i++)line(c,[[-.44+i*.17,-.02],[-.44+i*.17,.21]],'#435c61',.035);
    line(c,[[-.2,.3],[.35,.3],[.68,.1]],'#abbab5',.07);
    rivets(c,[[-1.29,-.22],[1.2,-.22]]);
  }
}

function pickup(c, paint, quality, cabin) {
  shape(c,[[-2.16,.3],[-2.16,-.6],[-.72,-.6],[-.6,-1.43],[.39,-1.49],[.83,-.62],[1.98,-.51],[2.16,-.2],[2.16,.3]],paint,INK,.055);
  const window=[[-.49,-1.32],[.29,-1.36],[.61,-.67],[-.54,-.67]];
  shape(c,window,'#36596a','#aec6cd',.035);
  c = cabin(-.25, -.03, '#6589a9', .9, window);
  glassReflection(c,window);
  line(c,[[-2.02,-.58],[-.82,-.58]],'#d2d9c1',.07);
  box(c,-2.12,.16,4.25,.24,.035,INK);
  line(c,[[-.63,-.6],[-.63,.13],[.7,.13],[.7,-.56]],'#18384777',.025);
  metal(c,.23,-.56,.24,.055,.018);
  line(c,[[-2.14,-.31],[-.82,-.31]],'#d9e4dc66',.025);
  lamp(c,1.94,-.44,.2,.21,quality);
  lamp(c,-2.16,-.45,.13,.21,quality,true);
  metal(c,-2.25,.25,.38,.15);metal(c,1.9,.25,.35,.15);
  if(quality!=='low'){
    for(let i=0;i<4;i++)line(c,[[-1.97+i*.3,-.5],[-1.97+i*.3,-.36]],'#283f4855',.025);
    mirror(c,.63,-.83);fuelCap(c,-1.23,-.12,.085);
    line(c,[[-.48,-1.45],[.36,-1.45]],'#e2f3eb88',.035);
    box(c,.86,-.54,.93,.07,.025,'#d8e7d36b');
    rivets(c,[[-2.04,-.17],[-.79,-.17],[1.83,-.16]]);
  }
}

function supercar(c, paint, quality, cabin) {
  shape(c,[[-2.14,.23],[-2.12,-.48],[-1.31,-.58],[-.75,-1.14],[.42,-1.14],[1.14,-.56],[2.15,-.35],[2.2,.22]],paint,INK,.05);
  const window=[[-1.15,-.6],[-.67,-1.03],[.36,-1.03],[.89,-.58]];
  shape(c,window,'#264a59','#9dc6c6',.03);
  c = cabin(-.31, .04, '#ce6261', .72, window);
  glassReflection(c,window);
  line(c,[[-.19,-1.03],[-.19,-.59]],paint,.065);
  shape(c,[[-2.17,.18],[-.94,.28],[1.8,.28],[2.2,.12],[2.2,.36],[-2.2,.36]],INK);
  line(c,[[-2.14,-.53],[-2.14,-.78],[-1.67,-.78]],INK,.06);
  box(c,-2.2,-.83,.81,.09,.025,'#243946');
  lamp(c,1.86,-.29,.29,.12,quality);lamp(c,-2.1,-.39,.18,.12,quality,true);
  shape(c,[[-.97,-.35],[-.7,-.17],[-.96,.03],[-1.15,.03]],'#203640');
  line(c,[[.2,-.48],[.65,-.32],[1.71,-.26]],'#ffe0c566',.03);
  if(quality!=='low'){
    line(c,[[-.92,-.48],[-.92,.08],[.63,.08],[.82,-.42]],'#18354577',.022);
    metal(c,.15,-.41,.25,.035,.012);
    for(let i=0;i<4;i++)line(c,[[-1.88+i*.14,-.48],[-1.92+i*.14,-.25]],'#263c45',.04);
    mirror(c,.65,-.64);line(c,[[-1.65,.31],[1.67,.31]],'#bf5b47',.02);
  }
}

const EXPEDITION_BODY = [[-2.17,.3],[-2.19,-.71],[-1.99,-1.48],[-1.8,-1.56],[.6,-1.56],[.99,-.73],[1.79,-.65],[2.18,-.47],[2.26,-.12],[2.23,.3]];
const EXPEDITION_REAR_WINDOW = [[-1.99,-1.36],[-1.19,-1.36],[-1.19,-.78],[-2.07,-.78]];
const EXPEDITION_MIDDLE_WINDOW = [[-1.08,-1.36],[-.27,-1.36],[-.27,-.76],[-1.08,-.76]];
const EXPEDITION_FRONT_WINDOW = [[-.15,-1.36],[.49,-1.36],[.81,-.76],[-.15,-.76]];

function expedition(c, paint, quality, cabin) {
  const detailed = quality !== 'low';
  const dark = '#222b29', edge = '#141e20', steel = '#69746b';
  const chassis = VEHICLE_TUNING.expedition;
  const halfAxle = chassis.wheelbase / 2, hubY = chassis.drop - .09;

  // Rear spare is viewed edge-on, just behind the squared expedition cabin.
  box(c,-2.42,-1.02,.32,1.03,.11,edge);
  box(c,-2.38,-.97,.17,.93,.06,'#3d463e');
  if (detailed) {
    for (let i=0;i<8;i++) line(c,[[-2.41,-.93+i*.116],[-2.18,-.88+i*.116]],'#111b1c',.038);
    line(c,[[-2.33,-.94],[-2.33,-.09]],'#788271',.016);
  }
  shape(c,[[-2.26,.15],[-1.99,-.03],[1.98,-.03],[2.29,.2],[2.16,.44],[-2.25,.44]],edge);
  line(c,[[-1.85,.35],[1.9,.35]],steel,.045);
  shape(c,EXPEDITION_BODY,paint,edge,.045);
  shape(c,[[-2.09,-.65],[-1.7,-.73],[.9,-.69],[2.14,-.43],[2.19,-.24],[.87,-.49],[-2.1,-.46]],'#e4ebc315');
  line(c,[[-2.06,-1.45],[-1.77,-1.51],[.55,-1.51],[.93,-.7],[1.79,-.63]],'#e3e4c766',.025);
  line(c,[[.99,-.7],[1.8,-.61],[2.1,-.48]],'#dde0bb9c',.03);

  const glass = c.createLinearGradient(0,-1.43,.15,-.72);
  glass.addColorStop(0,'#8b9c94'); glass.addColorStop(.16,'#4f6569');
  glass.addColorStop(.68,'#304347'); glass.addColorStop(1,'#202f34');
  for (const window of [EXPEDITION_REAR_WINDOW,EXPEDITION_MIDDLE_WINDOW,EXPEDITION_FRONT_WINDOW]) {
    shape(c,window,glass,edge,.055);
    line(c,window.slice(0,2),'#87978b',.018);
  }
  c = cabin(.21,-.2,'#b49058',.72,EXPEDITION_FRONT_WINDOW);
  shape(c,EXPEDITION_FRONT_WINDOW,'#263d4059',edge,.022);
  for (const window of [EXPEDITION_REAR_WINDOW,EXPEDITION_MIDDLE_WINDOW,EXPEDITION_FRONT_WINDOW]) glassReflection(c,window);

  // Four-door seams, external hinges and armor plates below the glass.
  for (const [left,right] of [[-1.13,-.22],[-.19,.84]]) {
    line(c,[[left,-.7],[left,.17],[right,.17],[right,-.66]],'#172523bd',.022);
    shape(c,[[left+.04,-.56],[right-.08,-.56],[right-.05,.11],[left+.06,.11]],'#b8c69a0d');
    box(c,left+.13,-.59,.29,.065,.026,edge);
    line(c,[[left+.17,-.58],[left+.35,-.58]],'#849186',.018);
    for (const y of [-.49,.025]) {
      box(c,right-.035,y,.09,.13,.018,dark);
      if (detailed) {
        line(c,[[right+.01,y+.02],[right+.01,y+.11]],'#8b9482',.018);
        rivets(c,[[right+.01,y+.027],[right+.01,y+.103]]);
      }
    }
  }
  box(c,-2.12,-.59,.1,.25,.025,edge);
  box(c,-2.105,-.565,.065,.17,.017,'#bc5145');
  line(c,[[-2.1,-.54],[-2.055,-.54],[-2.055,-.43]],'#f18a68',.02);
  fuelCap(c,-1.86,-.49,.085);
  shape(c,[[-1.6,-.47],[-1.55,-.44],[-1.3,-.05],[-1.38,-.04]],'#d39d47');
  shape(c,[[1.65,-.62],[1.72,-.6],[1.66,-.47],[1.59,-.49]],'#e1b15e');
  shape(c,[[1.76,-.6],[1.83,-.58],[1.77,-.45],[1.7,-.47]],'#e1b15e');

  // Angular, bolt-on black arches leave space for the independent suspension.
  for (const x of [-halfAxle,halfAxle]) {
    const r = chassis.radius + .14;
    const arch = [[x-r,hubY+.14],[x-r,hubY-r*.46],[x-r*.65,hubY-r*.97],
      [x+r*.58,hubY-r*.97],[x+r*.96,hubY-r*.46],[x+r,hubY+.13]];
    shape(c,arch,'#111c20',edge,.04);
    line(c,arch.slice(0,6),'#303a36',.11);
    line(c,arch.slice(0,6),'#5d6858',.016);
    if (detailed) rivets(c,[[x-r*.91,hubY-r*.42],[x-r*.58,hubY-r*.91],
      [x,hubY-r*.94],[x+r*.53,hubY-r*.91],[x+r*.88,hubY-r*.41]]);
  }

  // Sliders and triangular braces protect the doors on rocks.
  line(c,[[-1.01,.3],[-.84,.46],[.84,.46],[1.04,.31]],edge,.13);
  line(c,[[-1.01,.28],[-.83,.41],[.82,.41],[1.03,.29]],'#6c786a',.026);
  for (const x of [-.67,.48]) line(c,[[x,.21],[x+.15,.44]],dark,.07);
  line(c,[[-.84,.32],[.85,.32]],edge,.075);

  // The snorkel follows the passenger-side A-pillar to a forward-facing intake.
  line(c,[[1.04,-.55],[.91,-.85],[.82,-1.44],[.9,-1.52],[1.02,-1.52]],edge,.125);
  line(c,[[1.065,-.57],[.94,-.87],[.85,-1.43]],'#69766b',.029);
  shape(c,[[.84,-1.58],[1.01,-1.6],[1.07,-1.54],[1.01,-1.47],[.86,-1.47]],dark,edge,.025);
  for (let i=0;i<3;i++) line(c,[[.97+i*.026,-1.57],[.96+i*.026,-1.51]],'#141d1c',.015);
  line(c,[[.75,-.79],[.94,-.89]],edge,.055);
  box(c,.69,-1.03,.27,.19,.04,edge);
  box(c,.72,-1,.2,.14,.025,'#596b69');
  line(c,[[.75,-.98],[.84,-.95]],'#d5e7d157',.022);

  // LED headlight, winch, skid plate, bull bar and amber recovery shackles.
  box(c,2.015,-.45,.22,.23,.045,edge);
  box(c,2.045,-.419,.16,.13,.026,'#cee5dd');
  line(c,[[2.065,-.394],[2.17,-.394]],'#f5fff3',.03);
  box(c,2.12,-.18,.075,.085,.015,'#d99d42');
  shape(c,[[1.98,.12],[2.36,.12],[2.32,.39],[2.07,.43]],dark,edge,.03);
  box(c,2.06,.17,.27,.12,.02,'#5d6961');
  box(c,2.13,.18,.09,.07,.015,'#1c2927');
  line(c,[[2.04,.23],[2.28,.23],[2.44,-.14],[2.4,-.26],[2.3,-.23]],edge,.09);
  line(c,[[2.055,.21],[2.265,.21],[2.41,-.13]],'#778273',.023);
  line(c,[[2.26,.13],[2.35,-.02],[2.18,-.1]],dark,.08);
  for (const x of [-2.25,2.25]) {
    line(c,[[x,.31],[x-.025,.46],[x+.005,.5],[x+.038,.47],[x+.038,.37]],'#d6aa58',.035);
    line(c,[[x+.004,.34],[x+.014,.44]],'#fff0a366',.01);
  }
  line(c,[[-2.25,.2],[-2.06,.2]],'#394941',.12);
  line(c,[[-2.15,.3],[-2.05,.3]],'#b8beb0',.067);

  // Low roof rack with a horizontal spare, strapped fuel cans and LED bars.
  for (const x of [-1.87,.49]) line(c,[[x,-1.55],[x,-1.73]],edge,.055);
  line(c,[[-2.02,-1.64],[.64,-1.64],[.57,-1.79],[-1.97,-1.79],[-2.02,-1.64]],edge,.055);
  line(c,[[-1.97,-1.71],[.59,-1.71]],'#768271',.022);
  box(c,-1.72,-1.94,.94,.21,.09,edge);
  box(c,-1.68,-1.925,.85,.15,.065,'#404a40');
  if (detailed) for (let i=0;i<9;i++) line(c,[[-1.66+i*.09,-1.92],[-1.69+i*.09,-1.78]],'#17231f',.024);
  for (const [x,w] of [[-.7,.31],[-.32,.3]]) {
    box(c,x,-1.91,w,.18,.025,'#788060');
    box(c,x+.045,-1.94,w*.55,.04,.012,'#b1b18b');
    line(c,[[x+.03,-1.88],[x+w-.03,-1.77],[x+w-.03,-1.88],[x+.03,-1.77]],'#4c5945',.016);
    line(c,[[x+w*.6,-1.94],[x+w*.6,-1.73]],'#c5ab65',.022);
  }
  for (const x of [-1.92,.015]) {
    box(c,x,-1.79,.53,.095,.018,edge);
    box(c,x+.025,-1.775,.48,.052,.012,'#c7dbd4');
    if (detailed) for (let i=0;i<9;i++) line(c,[[x+.05+i*.049,-1.768],[x+.05+i*.049,-1.732]],'#f5fff2',.018);
  }
  if (detailed) {
    // Recovery board and roof ladder on the rear quarter.
    shape(c,[[-2,-1.19],[-1.57,-1.19],[-1.51,-.98],[-2.03,-.98]],'#848b73',edge,.02);
    for (let row=0;row<3;row++) for (let col=0;col<5;col++) {
      box(c,-1.96+col*.075,-1.16+row*.05,.044,.019,.006,'#2a362e');
    }
    line(c,[[-2.05,-1.58],[-2.1,-.73],[-1.62,-.73],[-1.52,-1.58]],edge,.048);
    for (const y of [-1.46,-.85]) line(c,[[-2.03,y],[-1.58,y]],'#65725f',.026);
    line(c,[[1.08,-.57],[1.13,-.32]],'#24332a',.035);
    for (let i=0;i<4;i++) line(c,[[1.17+i*.075,-.52],[1.19+i*.075,-.48]],'#16251e',.026);
    line(c,[[-1.04,.13],[-.31,.13]],'#d1d4b63d',.015);
    rivets(c,[[1.91,-.48],[2.09,.33],[-2.16,.19]]);
  }
}

function expeditionSilhouette() {
  const chassis = VEHICLE_TUNING.expedition, scale = 107 / chassis.wheelbase;
  const base = 84 - (chassis.drop - .09) * scale;
  const path = points => 'M' + points.map(([x,y]) => Math.round(120.5 + x * scale) + ' ' + Math.round(base + y * scale)).join('L') + 'Z';
  const panel = (points,fill,stroke='#182620',width=1) => `<path d="${path(points)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const rail = (points,color='#182620',width=2) => `<path d="${path(points).slice(0,-1)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
  const extra = '<g stroke-linejoin="round">' +
    panel([[-2.42,-1.02],[-2.1,-1.02],[-2.1,.01],[-2.42,.01]],'#27352d') +
    rail([[-2.37,-.9],[-2.17,-.84],[-2.37,-.7],[-2.17,-.64],[-2.37,-.5],[-2.17,-.44]],'#60715c',1) +
    rail([[-1.87,-1.55],[-1.87,-1.73],[.49,-1.73],[.49,-1.55]]) +
    panel([[-2.02,-1.64],[.64,-1.64],[.57,-1.79],[-1.97,-1.79]],'#364139') +
    panel([[-1.72,-1.74],[-1.72,-1.94],[-.78,-1.94],[-.78,-1.74]],'#253029') +
    [-1.62,-1.44,-1.26,-1.08,-.9].map(x=>rail([[x,-1.92],[x-.04,-1.77]],'#56614f',1)).join('') +
    [-.7,-.32].map(x=>panel([[x,-1.91],[x+.31,-1.91],[x+.31,-1.73],[x,-1.73]],'#79835f')).join('') +
    [-.5,-.12].map(x=>rail([[x,-1.93],[x,-1.73]],'#c9ad62',1)).join('') +
    [-1.92,.015].map(x=>rail([[x,-1.75],[x+.5,-1.75]],'#ecfff3',1.8)).join('') +
    [[-1.13,-.22],[-.19,.84]].map(([left,right])=>rail([[left,-.7],[left,.17],[right,.17],[right,-.66]],'#24342a',1)).join('') +
    [-1,-.06].map(x=>rail([[x,-.56],[x+.25,-.56]],'#182620',2)).join('') +
    rail([[1.04,-.55],[.91,-.85],[.82,-1.44],[.9,-1.52],[1.02,-1.52]],'#182620',3.5) +
    panel([[.69,-1.03],[.96,-1.03],[.96,-.84],[.69,-.84]],'#53675f') +
    panel([[-2,-1.19],[-1.57,-1.19],[-1.51,-.98],[-2.03,-.98]],'#738269') +
    rail([[-2.05,-1.58],[-2.1,-.73],[-1.62,-.73],[-1.52,-1.58]],'#182620',1.5) +
    rail([[-1.01,.3],[-.84,.46],[.84,.46],[1.04,.31]],'#182620',3) +
    rail([[-1.01,.28],[-.83,.41],[.82,.41],[1.03,.29]],'#738269',1) +
    rail([[2.04,.23],[2.28,.23],[2.44,-.14],[2.4,-.26],[2.3,-.23]],'#182620',3) +
    [-chassis.wheelbase/2,chassis.wheelbase/2].map(x=>{
      const y=chassis.drop-.09,r=chassis.radius+.14;
      return rail([[x-r,y+.14],[x-r,y-r*.46],[x-r*.65,y-r*.97],
        [x+r*.58,y-r*.97],[x+r*.96,y-r*.46],[x+r,y+.13]],'#303c31',4);
    }).join('') +
    rail([[2.05,-.37],[2.19,-.37]],'#ecfff3',2) +
    rail([[1.65,-.62],[1.62,-.49]],'#e2b45d',2) +
    rail([[1.76,-.6],[1.73,-.47]],'#e2b45d',2) + '</g>';
  return { body: path(EXPEDITION_BODY),
    glass: [EXPEDITION_REAR_WINDOW,EXPEDITION_MIDDLE_WINDOW,EXPEDITION_FRONT_WINDOW].map(path).join(''),
    extra, radius: Math.round(chassis.radius * scale), seat: [129,35,.7], lamp: null };
}

function safari(c, paint, quality, cabin) {
  shape(c,[[-2.12,.31],[-2.12,-1.36],[-1.86,-1.58],[.6,-1.58],[1.08,-.66],[1.94,-.58],[2.15,-.32],[2.15,.31]],paint,INK,.055);
  box(c,-1.93,-1.44,.72,.64,.045,'#345249');
  box(c,-1.13,-1.44,.61,.64,.045,'#345249');
  const window=[[-.4,-1.44],[.49,-1.44],[.86,-.72],[-.4,-.72]];
  shape(c,window,'#345249','#c8d5ac',.03);
  c = cabin(-.19, -.15, '#9d9c63', .86, window);
  glassReflection(c,window);
  box(c,-2.04,-1.75,2.71,.12,.025,INK);
  box(c,-1.69,-1.85,.91,.12,.03,'#b59b6e');
  box(c,-.69,-1.85,.68,.12,.025,'#6f8171');
  line(c,[[-1.91,-1.73],[-1.91,-1.55],[.49,-1.55],[.49,-1.73]],INK,.05);
  box(c,-2.12,.21,4.28,.23,.035,INK);
  disc(c,-2.1,-.78,.32,'#263634','#6b7b68',.04);
  disc(c,-2.1,-.78,.15,'#bfc3a8');
  line(c,[[.95,-.39],[1.08,-1.35],[1.31,-1.35]],'#23392f',.08);
  lamp(c,1.94,-.48,.2,.22,quality);
  for(const x of[-.14,.3])roundLamp(c,x,-1.8,.09,quality);
  if(quality!=='low'){
    line(c,[[-.47,-.6],[-.47,.12],[.87,.12],[.87,-.58]],'#253d335c',.025);
    metal(c,.16,-.57,.25,.06,.015);mirror(c,.69,-.86);
    for(let i=0;i<3;i++)line(c,[[1.37+i*.15,-.49],[1.37+i*.15,-.29]],'#283b33',.035);
    fuelCap(c,-1.16,-.4);rivets(c,[[-1.92,-.56],[-.56,-.56],[1.8,-.17]]);
  }
}

// Paint the window surround on the back layer, leaving the reflections and
// trim in front of the live driver, both in the garage and on the road.
function windshield(c, cabin, window, x, y, scale) {
  const glass = c.createLinearGradient(0, -1.5, 0, -.6);
  glass.addColorStop(0, '#6b98a7'); glass.addColorStop(1, '#243c48');
  shape(c, window, glass, INK, .06);
  c = cabin(x, y, '#c37550', scale, window);
  glassReflection(c, window);
  line(c, window, '#dcf9ed88', .017);
  return c;
}

function fenders(c, halfAxle, drop, radius, trim = '#90a7ac') {
  for (const x of [-halfAxle, halfAxle]) {
    c.beginPath(); c.arc(x, drop, radius, Math.PI + .25, TAU - .25);
    c.fillStyle = '#192a34'; c.fill(); c.strokeStyle = INK; c.lineWidth = .095; c.stroke();
    c.strokeStyle = trim; c.lineWidth = .043; c.stroke();
  }
}

function rallyvan(c, paint, quality, cabin) {
  // A split-tone camper with a striped surfboard tied to the roof.
  box(c, -2.18, -1.56, 4.3, 1.9, .29, INK);
  box(c, -2.12, -1.51, 4.18, 1.8, .25, '#fcf1cf');
  for (const x of [-1.96, -1.02, -.08]) {
    box(c, x, -1.36, .82, .67, .085, INK);
    box(c, x + .04, -1.32, .74, .59, .07, '#436374');
    line(c, [[x + .19, -1.28], [x + .59, -.8]], '#caf4ed45', .14);
  }
  c = windshield(c, cabin, [[.87, -1.33], [1.76, -1.33], [1.99, -.69], [.87, -.69]], 1.14, -.11, .86);
  shape(c, [[-2.15, -.56], [1.16, -.56], [2.1, -.42], [2.16, .26], [-2.15, .26]], paint, INK, .04);
  line(c, [[-2.11, -.48], [1.17, -.48], [2.06, -.35]], '#fff2bd', .055);
  box(c, -2.25, .23, 4.52, .17, .065, INK);
  metal(c, -2.22, .24, 4.44, .09);
  fenders(c, 1.58, .52, .59, '#fcf1cf');
  lamp(c, -2.18, -.35, .14, .22, quality, true); roundLamp(c, 2.04, -.15, .114, quality);
  for (const x of [-1.2, .93]) box(c, x, -1.77, .09, .23, .03, INK);
  shape(c, [[-2, -1.73], [-1.72, -1.85], [1.29, -1.85], [1.88, -1.77], [1.41, -1.67], [-1.81, -1.67]], '#f9ae50', INK, .045);
  line(c, [[-1.82, -1.75], [1.59, -1.75]], '#fff3cc', .037);
  for (const x of [-1.2, .93]) box(c, x, -1.88, .09, .23, .02, '#c55739');
  if (quality !== 'low') {
    for (const x of [-1.08, .79]) {
      line(c, [[x, -1.36], [x, .19]], '#102d3c88', .024);
      metal(c, x + .07, -.39, .23, .055);
    }
    mirror(c, 1.86, -.95); vents(c, -1.93, -.38, 6, .17, quality);
    line(c, [[-1.82, -1.47], [1.65, -1.47]], '#ffffffaa', .028);
  }
}

function snowcat(c, paint, quality, cabin) {
  box(c, -2.11, -.87, 1.22, .95, .09, INK);
  metal(c, -2.04, -.8, 1.04, .6, .06);
  vents(c, -1.89, -.71, 9, .41, quality);
  shape(c, [[-1.24, .2], [-.91, -1.57], [.5, -1.57], [.93, -.66], [1.72, -.52], [1.86, .2]], paint, INK);
  c = windshield(c, cabin, [[-.79, -1.41], [.4, -1.41], [.75, -.67], [-.92, -.67]], -.16, -.1, .93);
  box(c, -1, -1.67, 1.61, .15, .05, INK);
  lamp(c, -.77, -1.82, .32, .17, quality, true);
  for (const x of [.08, .39]) roundLamp(c, x, -1.69, .106, quality);
  box(c, -2.12, -.13, 4.04, .53, .055, '#2b4051');
  fenders(c, 1.485, .76, .775);
  metal(c, -.72, .3, 1.44, .1);
  line(c, [[-.86, -.53], [.81, -.53]], '#bdeefa', .083);
  lamp(c, 1.5, -.46, .24, .18, quality);
  // The blade rides just ahead of the front tyre.
  line(c, [[1.63, -.09], [2.18, .16], [2.23, .43]], INK, .16);
  line(c, [[1.63, -.09], [2.18, .16]], '#a0bdce', .066);
  shape(c, [[2.3, -.58], [2.09, -.47], [2, .11], [2.18, .56], [2.42, .56], [2.26, .1]], '#ee962c', INK, .064);
  line(c, [[2.25, -.48], [2.14, .07], [2.31, .52]], '#ffe887', .05);
  metal(c, 2.16, .51, .29, .1);
  if (quality !== 'low') {
    mirror(c, .64, -.99); metal(c, -.8, -.42, .25, .066);
    for (let i = 0; i < 5; i++) line(c, [[-.63 + i * .26, .23], [-.5 + i * .26, .01]], '#e8a748', .085);
    rivets(c, [[-.81, -.16], [.66, -.16], [2.14, .05]]);
  }
}

function tractor(c, paint, quality, cabin) {
  // Sun canopy on an open frame, upright stack and pressed-steel mudguards.
  box(c, -1.06, -1.64, .11, 1.65, .02, INK);
  box(c, -1.23, -1.75, 1.63, .14, .045, INK);
  box(c, -1.19, -1.74, 1.55, .085, .045, '#f2c45e');
  box(c, -1.95, -.26, 3.93, .65, .08, '#374d42');
  line(c, [[-.93, -.3], [-.81, -.78]], '#503622', .17);
  c = cabin(-.55, -.25, '#dd8555', 1);
  box(c, .88, -1.49, .13, 1.03, .03, INK);
  metal(c, .83, -1.37, .22, .55, .045);
  line(c, [[.94, -1.39], [.94, -1.55], [1.1, -1.55]], INK, .11);
  shape(c, [[.04, .31], [.13, -.67], [1.78, -.67], [1.94, -.45], [1.94, .31]], paint, INK, .064);
  line(c, [[.16, -.52], [1.84, -.52]], '#ffda66', .09);
  vents(c, .76, -.39, 8, .27, quality);
  metal(c, -.56, .25, 1.13, .13);
  shape(c, [[-2.07, -.15], [-1.9, -.45], [-.89, -.45], [-.56, -.04], [-.7, .14], [-1.83, .14]], paint, INK);
  line(c, [[-2.04, -.2], [-1.89, -.41], [-.92, -.41], [-.64, -.1]], '#f1ca6e', .05);
  roundLamp(c, 1.86, -.34, .14, quality); lamp(c, -2.04, -.25, .17, .13, quality, true);
  if (quality !== 'low') {
    line(c, [[-.98, -1.58], [-.98, -.83]], '#dceac1', .022);
    line(c, [[-.51, .15], [-.4, .05], [.42, .05]], '#d8bc6a', .04);
    fuelCap(c, .4, -.29, .12); rivets(c, [[.22, -.05], [1.65, -.19], [-1.83, -.23]]);
  }
}

function deserttruck(c, paint, quality, cabin) {
  shape(c, [[-2.27, .25], [-2.22, -.98], [-1.78, -1.5], [-.13, -1.5], [-.09, .25]], '#343f4b', INK);
  for (const x of [-1.5, -.62]) {
    disc(c, x, -.83, .43, '#192b36', '#65727b', .05);
    disc(c, x, -.83, .23, '#bd925b', INK, .055);
    disc(c, x, -.83, .09, INK);
    line(c, [[x - .31, -1.2], [x + .3, -.44]], '#d6a95e', .056);
  }
  shape(c, [[-.17, .29], [-.17, -1.66], [1.32, -1.66], [1.94, -1.33], [2.24, -.44], [2.19, .29]], paint, INK);
  c = windshield(c, cabin, [[0, -1.5], [1.32, -1.5], [1.72, -1.28], [1.91, -.72], [0, -.72]], .43, -.15, .95);
  line(c, [[1.26, -1.53], [1.46, -.67]], INK, .085);
  box(c, -.26, -1.77, 1.65, .124, .034, INK);
  box(c, -.19, -1.75, 1.49, .06, .02, '#fff1bc');
  box(c, -2.3, .07, 4.57, .34, .07, INK);
  shape(c, [[-2.23, -.27], [-.53, -.27], [.33, -.62], [2.1, -.62], [2.2, -.35], [.52, -.35], [-.39, .04], [-2.22, .04]], paint, INK, .028);
  line(c, [[-2.17, -.21], [-.5, -.21], [.36, -.55], [2.12, -.55]], '#fff7d4', .055);
  fenders(c, 1.715, .75, .76, '#d28a45');
  lamp(c, 1.94, -.42, .28, .19, quality); lamp(c, -2.23, -.53, .12, .2, quality, true);
  metal(c, -.87, .25, 1.73, .12);
  if (quality !== 'low') {
    mirror(c, 1.94, -1.05); metal(c, .06, -.44, .24, .065);
    vents(c, 1.23, -.32, 6, .17, quality);
    line(c, [[-2.18, -.91], [-1.72, -1.42], [-.25, -1.42]], '#db9257', .048);
    rivets(c, [[-.25, -.15], [.8, .02], [1.02, -.48]]);
  }
}

function speedster(c, paint, quality, cabin) {
  box(c, -.92, -.77, .27, .92, .125, '#673f32');
  line(c, [[-.88, -.67], [-.8, -.27]], '#da976c', .05);
  c = cabin(-.51, -.07, '#af6948', .96);
  shape(c, [[.11, -1.07], [.36, -1.07], [.51, -.51], [.25, -.5]], '#8bc2ce77', INK, .045);
  line(c, [[.18, -1.02], [.31, -.62]], '#fff7e1', .024);
  c.beginPath(); c.moveTo(-2.12, .14);
  c.bezierCurveTo(-2.19, -.54, -1.34, -.66, -.97, -.64);
  c.quadraticCurveTo(-.72, -.19, -.11, -.31);
  c.lineTo(.27, -.61); c.lineTo(1.54, -.58); c.quadraticCurveTo(2.09, -.57, 2.11, .09);
  c.lineTo(1.93, .34); c.lineTo(-1.88, .34); c.closePath();
  c.fillStyle = paint; c.fill(); c.strokeStyle = INK; c.lineWidth = .058; c.stroke();
  box(c, -2.15, .23, 4.3, .14, .05, INK);
  metal(c, -2.12, .25, 4.24, .065);
  fenders(c, 1.455, .47, .61, '#f1d1a4');
  line(c, [[.32, -.54], [1.54, -.51], [1.76, -.46]], '#fff0d5a6', .045);
  vents(c, .61, -.42, 7, .25, quality);
  roundLamp(c, 1.9, -.32, .15, quality); lamp(c, -2.09, -.21, .16, .17, quality, true);
  if (quality !== 'low') {
    fuelCap(c, -1.28, -.37); metal(c, -.58, -.21, .22, .045);
    line(c, [[-.77, -.31], [-.68, .16], [.27, .16], [.34, -.4]], '#1d34447d', .025);
    line(c, [[.27, -.61], [.21, -.81]], INK, .035);
    disc(c, .19, -.82, .074, '#99c8c5', INK, .022);
    rivets(c, [[.49, -.38], [1.37, -.36]]);
  }
}

function formula(c, paint, quality, cabin) {
  // Raised intake, cockpit hoop and separate front/rear wings.
  line(c, [[-1.67, .08], [-2.13, .08], [-2.05, -.79]], INK, .09);
  shape(c, [[-2.34, -.94], [-1.61, -.88], [-1.54, -.64], [-2.27, -.71]], paint, INK);
  line(c, [[-2.25, -.84], [-1.7, -.79]], '#83f3db', .045);
  shape(c, [[-1.94, -.13], [-.97, -1.06], [-.65, -1.06], [-.42, -.39], [.53, -.39], [1.94, .05], [-1.94, .18]], INK);
  shape(c, [[-.61, -.89], [-.67, -1.05], [-.93, -1.05], [-1.64, -.36], [-1.05, -.34]], paint);
  line(c, [[-1.42, -.39], [-.86, -.94], [-.71, -.94]], '#95fff0', .046);
  c = cabin(-.19, -.03, '#7658b0', .78);
  line(c, [[-.57, -.56], [.34, -.56], [.51, -.29]], INK, .069);
  shape(c, [[-1.72, .26], [-1.45, -.25], [-.79, -.37], [.85, -.38], [2.35, .13], [2.39, .26]], paint, INK, .045);
  shape(c, [[-1.35, -.23], [-.66, -.22], [-.82, .15], [-1.39, .15]], '#142937');
  shape(c, [[-1.39, .21], [1.04, .21], [1.45, .09], [2.39, .09], [2.39, .31], [-1.51, .31]], INK);
  line(c, [[-1.12, .22], [.75, .22], [1.03, .05]], '#62eadf', .046);
  shape(c, [[1.92, .22], [2.03, -.07], [2.31, -.07], [2.36, .23]], paint, INK, .03);
  if (quality !== 'low') {
    line(c, [[.48, -.31], [.51, -.52], [.62, -.52]], '#b4cdcc', .027);
    box(c, .51, -.61, .26, .125, .045, INK);
    vents(c, -1.22, -.14, 4, .218, quality);
    line(c, [[-.63, -.29], [.8, -.29], [1.62, -.03]], '#fff4d699', .03);
    rivets(c, [[-2.21, -.77], [-1.74, -.74], [2.25, .13]]);
  }
}

function scuderia(c, paint, quality, cabin) {
  const carbon = '#131821', white = '#fbfaf6';
  // Two rear wing planes on a narrow pylon, above the exposed rear axle.
  line(c, [[-1.64,.28],[-2.07,.05],[-2.02,-.76]], carbon, .096);
  line(c, [[-2.08,-.05],[-2.04,-.7]], '#56606a', .022);
  shape(c, [[-2.33,-.91],[-1.63,-.84],[-1.69,-.57],[-2.26,-.47]], paint, carbon, .044);
  shape(c, [[-2.29,-.87],[-1.65,-.81],[-1.68,-.73],[-2.15,-.76]], white);
  line(c, [[-2.3,-.78],[-2.07,-.71],[-1.71,-.69]], carbon, .024);
  shape(c, [[-2.34,-.9],[-2.22,-.84],[-2.08,-.51],[-2.29,-.45]], paint, carbon, .029);

  // Engine cover, airbox and seat behind the driver.
  shape(c, [[-2.2,.12],[-1.88,-.2],[-1.54,-.39],[-.92,-.98],[-.78,-1.09],[-.52,-1.09],[-.37,-.56],[.48,-.48],[.68,.37],[-1.87,.4]], carbon, carbon, .042);
  shape(c, [[-1.97,-.08],[-1.5,-.39],[-.85,-1.02],[-.91,-.54],[-1.13,.04]], '#39424e');
  shape(c, [[-1.2,-.71],[-.84,-1.04],[-.52,-1.08],[-.38,-.51],[-.15,-.27],[-.85,.2],[-1.16,-.13]], paint);
  shape(c, [[-1.3,-.62],[-.9,-.98],[-1.08,-.64],[-.87,.11],[-1.04,.14]], white);
  shape(c, [[-.83,-1.05],[-.54,-1.06],[-.5,-.88],[-.76,-.79]], white);
  line(c, [[-.53,-1.03],[-.49,-.9]], carbon, .083);
  shape(c, [[-.77,-.7],[-.61,-.73],[-.6,-.61],[-.65,-.54],[-.75,-.6]], '#ffcb32', carbon, .015);
  c = cabin(-.16, -.015, '#d02d2a', .75);

  // Carbon halo and the low monocoque, tapering into a long pointed nose.
  const halo = [[-.48,-.66],[-.34,-.87],[.26,-.92],[.4,-.86],[.61,-.38]];
  line(c, halo, carbon, .073);
  line(c, halo, '#555d67', .018);
  shape(c, [[-1.46,.17],[-.75,-.39],[.12,-.37],[.43,-.5],[.71,-.47],[2.22,.09],[2.27,.24],[1.78,.22],[.66,.08],[.51,.41],[-1.39,.4]], paint, carbon, .038);
  shape(c, [[.3,-.41],[.6,-.45],[2.16,.09],[.73,-.3]], '#fff2dc58');
  shape(c, [[.5,.03],[.65,-.12],[1.86,.13],[1.84,.23],[.7,.13]], carbon);
  // The white 1 on the nose stays clear of the player's sidepod decals.
  shape(c, [[.74,-.31],[.86,-.364],[.96,-.335],[.86,-.12],[.76,-.15],[.83,-.282],[.75,-.255]], white, '#15182254', .009);
  shape(c, [[-1.64,.18],[-1.31,.05],[-.81,-.29],[.18,-.35],[.47,-.24],[.43,.21],[.03,.32],[-.75,.28]], paint, '#521d284f', .026);
  shape(c, [[-1.43,.13],[-1.04,-.09],[-.93,-.24],[-.77,.09],[-.54,.19],[-.1,.23],[.41,.16],[.38,.27],[-.62,.33]], white);
  shape(c, [[.08,-.31],[.45,-.21],[.4,-.06],[.26,-.09]], carbon);
  for (let i = 0; i < 3; i++) {
    const x = -.71 + i * .119;
    shape(c, [[x,-.15],[x+.09,-.19],[x+.15,-.015],[x+.056,.029]], white);
  }
  shape(c, [[-2.26,.23],[-1.23,.18],[-.55,.29],[.39,.24],[.58,.09],[.72,.1],[.78,.4],[1.24,.43],[1.26,.5],[-1.74,.5],[-2.29,.37]], carbon);
  line(c, [[-1.2,.42],[.38,.41],[.67,.29]], '#53606d', .033);

  // Wishbones and the layered front wing extend beyond the moving wheels.
  line(c, [[.78,.1],[1.61,.34],[.69,.34]], carbon, .069);
  shape(c, [[1.94,.37],[2.06,.03],[2.23,.12],[2.36,.38],[2.39,.48],[1.97,.48]], white, carbon, .034);
  shape(c, [[2.03,.32],[2.37,.17],[2.4,.43],[2.01,.46]], paint, carbon, .031);
  line(c, [[2.07,.48],[2.4,.46]], carbon, .047);
  if (quality !== 'low') {
    line(c, [[-2.24,-.84],[-2.12,-.812]], '#fffdf9a3', .019);
    line(c, [[-1.9,-.09],[-1.56,-.32],[-1.35,-.35]], '#606672', .026);
    line(c, [[-1.28,-.61],[-1.05,-.08],[-.86,-.28]], '#ffffff80', .019);
    line(c, [[-.88,-.97],[-.76,-.79],[-.7,-.79]], '#fee4dd8c', .023);
    shape(c, [[-.72,.09],[-.26,.085],[.33,-.024],[.15,.086],[-.35,.165]], '#fff7ed1a');
    shape(c, [[.11,-.29],[.39,-.215],[.24,-.193]], '#666d79');
    line(c, [[.45,-.21],[.4,.16],[.09,.2]], '#30122280', .015);
    line(c, [[.54,-.45],[.7,-.412],[1.65,-.07]], '#fff6e495', .017);
    line(c, [[.98,-.25],[1.09,-.21]], '#ffdb4b', .052);
    line(c, [[.27,-.32],[.25,-.55],[.32,-.57]], carbon, .036);
    box(c, .17, -.61, .25, .109, .036, carbon);
    box(c, .175, -.6, .22, .062, .027, paint);
    line(c, [[-.83,-.27],[-.05,-.32],[.21,-.3]], '#fffaf68c', .023);
    line(c, [[2.1,.4],[2.23,.37],[2.33,.29]], carbon, .024);
    for (let i = 0; i < 4; i++) line(c, [[-2.06+i*.08,-.54],[-2.1+i*.08,-.62]], carbon, .018);
    line(c, [[.83,.098],[1.55,.3]], '#788491', .014);
  }
}

function dirtbike(c, paint, quality, cabin) {
  // Tubular frame and exposed chain case run between the moving forks.
  line(c, [[-1.21, .45], [-.43, -.36], [.63, -.62], [.28, .26], [-.27, .26], [-.43, -.36]], INK, .105);
  line(c, [[-1.18, .49], [-.08, .2]], '#718792', .11);
  line(c, [[-1.16, .47], [-.14, .21]], '#d4d6b8', .029);
  line(c, [[.54, -.86], [1.18, .53]], INK, .15);
  line(c, [[.54, -.86], [1.18, .53]], '#efbc50', .081);
  line(c, [[.94, .02], [1.17, .52]], '#ebedda', .047);
  line(c, [[.67, -.67], [.52, -.92], [.22, -.82]], INK, .083);
  line(c, [[-.67, -.12], [-1.42, -.31]], '#525d63', .16);
  line(c, [[-.76, -.16], [-1.46, -.34]], '#d0dedc', .066);
  box(c, -.42, -.19, .71, .52, .085, INK);
  metal(c, -.33, -.14, .54, .43, .07);
  shape(c, [[-1.62, -.55], [-.65, -.49], [.36, -.59], [.41, -.36], [-.49, -.24], [-1.46, -.36]], paint, INK);
  box(c, -1.06, -.54, 1.2, .15, .067, INK);
  c = cabin(-.31, -.29, '#d67537', .97);
  shape(c, [[.14, -.34], [.22, -.68], [.66, -.73], [.54, -.27], [.27, -.11]], paint, INK, .047);
  shape(c, [[.78, -.34], [1.11, -.44], [1.63, -.32], [1.61, -.2], [.8, -.22]], paint, INK, .04);
  shape(c, [[.56, -.94], [.77, -.99], [.95, -.57], [.73, -.51]], '#fbebc4', INK, .045);
  line(c, [[.66, -.82], [.76, -.63]], '#cf5c36', .044);
  disc(c, -.1, .12, .186, '#4c6272', INK, .035);
  disc(c, -.1, .12, .1, '#a8b7b8', INK, .02);
  if (quality !== 'low') {
    line(c, [[.27, -.59], [.54, -.64], [.4, -.43]], '#ffd983', .047);
    for (let i = 0; i < 4; i++) line(c, [[-.5 + i * .077, -.3], [-.63 + i * .077, -.03]], '#847862', .034);
    rivets(c, [[.31, -.33], [-.11, .12], [1.06, -.32]]);
  }
}

function ev(c, paint, quality, cabin) {
  shape(c, [[-1.67, .21], [-1.65, -.76], [-1.18, -1.43], [-.81, -1.53], [.48, -1.53], [1.11, -.66], [1.65, -.51], [1.74, .24]], paint, INK);
  shape(c, [[-1.58, -.7], [-1.16, -1.35], [-.85, -1.43], [-.49, -1.43], [-.52, -.7]], '#355366', INK);
  line(c, [[-1.07, -1.28], [-.68, -.81]], '#a5edf455', .13);
  c = windshield(c, cabin, [[-.36, -1.39], [.4, -1.39], [.92, -.69], [-.4, -.69]], -.13, -.1, .89);
  box(c, -.98, -1.57, 1.51, .13, .055, INK);
  line(c, [[-.89, -1.51], [.4, -1.51]], '#88f7e4', .031);
  shape(c, [[-1.7, -.51], [-1.15, -.51], [-1, -.29], [-1.58, -.29], [-1.66, .19]], INK);
  box(c, -1.73, .17, 3.5, .2, .068, INK);
  fenders(c, 1.175, .46, .552, '#4e6270');
  line(c, [[-.69, .26], [.69, .26]], '#90fbec', .05);
  box(c, 1.26, -.44, .47, .24, .09, INK);
  box(c, 1.33, -.375, .35, .1, .046, '#affff9');
  lamp(c, -1.69, -.47, .19, .26, quality, true);
  line(c, [[-.47, -.58], [-.47, .11], [.46, .11], [.71, -.57]], '#162b435e', .024);
  metal(c, -.35, -.49, .26, .055);
  if (quality !== 'low') {
    mirror(c, .69, -.89);
    disc(c, -.9, -.41, .13, INK, '#83f7ef', .028);
    line(c, [[-.88, -.5], [-.95, -.4], [-.86, -.42], [-.92, -.33]], '#b0f7ec', .029);
    line(c, [[.84, -.59], [1.22, -.51]], '#ffeaea99', .035);
  }
}

function amphibian(c, paint, quality, cabin) {
  // Tapered boat hull, a folded canopy and a lifebuoy at the stern.
  box(c, -1.89, -.66, 1.32, .55, .14, '#446370');
  line(c, [[-1.25, -.42], [-.94, -1.31], [-.22, -1.31], [.11, -.64]], INK, .108);
  line(c, [[-1.21, -.52], [-.91, -1.31], [-.32, -1.31]], '#bdcfcd', .034);
  c = cabin(-.02, -.09, '#ec7950', .95);
  shape(c, [[.56, -1.02], [.78, -.99], [1.23, -.38], [.79, -.39]], '#85c7d099', INK, .045);
  line(c, [[.66, -.94], [.84, -.57]], '#e1ffef', .033);
  shape(c, [[-2.27, -.47], [.65, -.37], [2.34, -.64], [1.57, .14], [1.05, .4], [-1.47, .4], [-2.15, .05]], paint, INK, .068);
  line(c, [[-2.21, -.37], [.68, -.28], [2.12, -.5]], '#fff7d1', .072);
  line(c, [[-2.09, .02], [-1.38, .29], [1.09, .29], [1.7, .02], [2.23, -.54]], '#295266', .109);
  disc(c, -1.7, -.53, .334, '#e05d39', INK, .046);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    line(c, [[-1.7 + .2 * Math.cos(a), -.53 + .2 * Math.sin(a)], [-1.7 + .3 * Math.cos(a), -.53 + .3 * Math.sin(a)]], '#fff1c4', .1);
  }
  disc(c, -1.7, -.53, .163, '#354e59', INK, .019);
  roundLamp(c, 1.69, -.64, .13, quality);
  if (quality !== 'low') {
    for (const x of [-.96, .92, 1.28]) disc(c, x, -.08, .091, '#29576a', '#eedcac', .036);
    metal(c, -.67, -.22, .22, .055); rivets(c, [[-1.23, -.25], [1.68, -.3], [1.91, -.33]]);
  }
}

function firetruck(c, paint, quality, cabin) {
  box(c, -2.31, -1.44, 2.8, 1.77, .075, INK);
  box(c, -2.25, -1.38, 2.68, 1.64, .059, paint);
  for (const x of [-2.16, -1.25]) {
    box(c, x, -1.28, .82, .87, .04, INK);
    metal(c, x + .04, -1.24, .74, .79);
    for (let i = 0; i < 6; i++) line(c, [[x + .08, -1.17 + i * .105], [x + .73, -1.17 + i * .105]], '#384d59a6', .029);
    metal(c, x + .31, -.59, .21, .063);
  }
  box(c, -.33, -1.26, .66, .83, .042, '#344d5b');
  for (const x of [-.14, .14]) {
    disc(c, x, -1.04, .096, '#f7f4d4', INK, .018);
    line(c, [[x, -1.04], [x + .04, -1.09]], '#a34634', .021);
    disc(c, x, -.69, .115, '#b46049', '#e0dcc0', .03);
  }
  shape(c, [[.45, .34], [.45, -1.52], [2.01, -1.52], [2.27, -.62], [2.27, .32]], paint, INK);
  c = windshield(c, cabin, [[.6, -1.38], [1.88, -1.38], [2.07, -.71], [.6, -.71]], .88, -.1, .89);
  line(c, [[1.74, -1.4], [1.85, -.68]], INK, .077);
  box(c, -2.31, -.36, 4.58, .14, .025, '#f7ebbb');
  box(c, -2.33, .18, 4.72, .23, .06, INK);
  metal(c, -2.29, .24, 4.63, .092);
  fenders(c, 1.75, .64, .69, '#e8ecdb');
  // Telescopic ladder, beacons and running light strip.
  for (const x of [-1.95, -.36, 1.1]) box(c, x, -1.67, .12, .29, .01, INK);
  for (let i = 0; i < 14; i++) box(c, -2.15 + i * .25, -1.82, .051, .22, .014, '#6e858b');
  for (const y of [-1.9, -1.64]) {
    box(c, -2.23, y, 3.48, .115, .02, INK);
    metal(c, -2.19, y + .013, 3.4, .075);
  }
  lamp(c, 1.43, -1.77, .39, .21, quality, true);
  lamp(c, 2.09, -.48, .18, .23, quality); lamp(c, -2.34, -.53, .13, .22, quality, true);
  if (quality !== 'low') {
    mirror(c, 2.09, -1.04); metal(c, .63, -.55, .25, .06);
    line(c, [[.54, -.63], [.54, .12], [1.18, .12]], '#112d4370', .023);
    for (let i = 0; i < 4; i++) line(c, [[-.87 + .26 * i, .09], [-.75 + .26 * i, -.12]], '#ffcf66', .081);
    rivets(c, [[-.22, -1.2], [.22, -1.2], [.84, .04]]);
  }
}

// Profiles face right, in the same local metres as the moving axles. The
// lightweight paint swatches use these outlines before their canvases load.
const trackProfiles = {
  tecnica: {
    body: [[-2.19,.16],[-2.19,-.43],[-2.07,-.52],[-1.52,-.56],[-.88,-.93],[-.59,-1.04],[-.21,-1.07],[.16,-1.05],[.43,-.95],[1.1,-.53],[1.63,-.42],[2.18,-.19],[2.25,-.09],[2.23,.26],[2.29,.44],[1.8,.48],[-1.73,.48],[-2.16,.34]],
    window: [[-.93,-.57],[-.72,-.88],[-.52,-.97],[-.05,-1],[.19,-.97],[.95,-.52],[.11,-.5]],
    intake: [[-1.02,.14],[-.65,-.17],[-.32,-.04],[-.46,.18],[-.99,.28]],
    lamp: [[1.54,-.39],[2.15,-.18],[2.01,-.075],[1.73,-.18]],
    sill: [[-.97,.32],[-.24,.23],[.87,.34],[1.14,.21],[1.17,.46],[-1.1,.46]],
  },
  sto: {
    body: [[-2.19,.12],[-2.21,-.49],[-1.74,-.57],[-1.23,-.74],[-.8,-1.03],[-.47,-1.08],[.14,-1.07],[.43,-.96],[1.12,-.55],[1.84,-.37],[2.24,-.16],[2.19,.12],[2.3,.45],[1.95,.48],[-1.96,.47],[-2.24,.32]],
    window: [[-1.02,-.61],[-.67,-.94],[-.41,-1.01],[.11,-.99],[.91,-.54],[-.1,-.54]],
    intake: [[-1.03,.02],[-.71,-.3],[-.27,-.04],[-.46,.15],[-1.01,.28]],
    lamp: [[1.62,-.37],[2.19,-.18],[2.01,-.06],[1.78,-.12]],
    sill: [[-1.19,.09],[-.49,.28],[.63,.27],[1.02,.05],[1.1,.47],[-1.09,.47]],
  },
  revuelto: {
    body: [[-2.31,.08],[-2.35,-.43],[-2.21,-.57],[-1.61,-.62],[-1.27,-.75],[-.84,-1.03],[-.51,-1.1],[.1,-1.1],[.38,-1.01],[1.17,-.53],[1.76,-.39],[2.29,-.2],[2.34,.06],[2.26,.19],[2.4,.47],[1.65,.49],[-1.97,.49],[-2.29,.28]],
    window: [[-.9,-.57],[-.66,-.97],[-.47,-1.02],[.06,-1.02],[.28,-.95],[1,-.53],[.36,-.49],[-.04,-.49]],
    intake: [[-1.26,-.42],[-.72,-.53],[-.34,-.12],[-.53,.21],[-.98,.3],[-.92,-.15]],
    lamp: [[1.65,-.38],[2.28,-.2],[2.33,.16],[2.02,-.06],[1.88,-.055]],
    sill: [[-1.1,.31],[-.44,.22],[.75,.25],[1.17,-.015],[1.19,.49],[-1.15,.49]],
  },
  urus: {
    body: [[-2.27,.3],[-2.35,.06],[-2.35,-.48],[-2.28,-.77],[-1.6,-1.19],[-1.23,-1.32],[-.64,-1.37],[.22,-1.36],[.55,-1.26],[1.2,-.76],[1.99,-.62],[2.26,-.51],[2.35,-.21],[2.31,.1],[2.37,.4],[1.88,.48],[-1.98,.46]],
    window: [[-1.98,-.85],[-1.47,-1.17],[-1.18,-1.25],[-.57,-1.29],[.22,-1.27],[.48,-1.17],[1.02,-.75],[.19,-.71],[-1.07,-.75]],
    intake: [[.79,-.57],[1.09,-.61],[.91,-.34],[.78,-.34]],
    lamp: [[1.63,-.56],[2.21,-.51],[2.27,-.39],[1.98,-.32],[1.8,-.37]],
    sill: [[-1.16,.17],[-.63,.27],[.82,.2],[1.18,.02],[1.16,.47],[-1.15,.46]],
  },
  aventador: {
    body: [[-2.26,.27],[-2.33,-.45],[-2.22,-.54],[-1.68,-.6],[-1.2,-.74],[-.76,-1.04],[-.37,-1.08],[.16,-1.06],[.46,-.95],[1.16,-.51],[1.76,-.36],[2.27,-.16],[2.3,.16],[2.37,.44],[2.14,.49],[-1.89,.47]],
    window: [[-1.01,-.58],[-.69,-.98],[-.36,-1],[.17,-.985],[.99,-.5],[.38,-.46],[-.09,-.48]],
    intake: [[-1.12,-.34],[-.54,-.52],[-.61,.04],[-.83,.27],[-1.08,.24]],
    lamp: [[1.65,-.34],[2.21,-.17],[2.1,-.03],[1.85,-.12]],
    sill: [[-1.06,.29],[-.77,.23],[.33,.32],[.99,.17],[1.15,.46],[-1.14,.46]],
  },
  countach: {
    body: [[-2.22,.36],[-2.32,-.28],[-2.28,-.54],[-1.7,-.6],[-1.15,-.69],[-.68,-1.03],[.04,-1.03],[1.17,-.49],[2.31,-.12],[2.34,.15],[2.26,.21],[2.35,.46],[2.1,.48],[-1.98,.47]],
    window: [[-.82,-.53],[-.59,-.96],[.02,-.96],[.99,-.49],[.07,-.47]],
    intake: [[-1.21,-.4],[-.82,-.44],[-.19,-.15],[-.68,.14],[-1.03,.15]],
    lamp: [[1.67,-.3],[2.18,-.15],[2.13,-.045],[1.78,-.14]],
    sill: [[-1.07,.31],[.45,.27],[1.02,.2],[1.12,.46],[-1.03,.46]],
  },
};

const WING = [[-2.31,-1.06],[-1.64,-1.03],[-1.72,-.94],[-2.29,-.94]];

// Reuse the body, glass and side scoops at the small SVG preview scale.
export function trackSilhouette(id) {
  if (id === 'expedition') return expeditionSilhouette();
  const profile = trackProfiles[id];
  if (!profile) return null;
  const chassis = VEHICLE_TUNING[id], scale = 107 / chassis.wheelbase;
  const base = 84 - (chassis.drop - .09) * scale;
  const path = points => 'M' + points.map(([x,y]) => Math.round(120.5 + x * scale) + ' ' + Math.round(base + y * scale)).join('L') + 'Z';
  const spoiler = id === 'sto' ? `<path d="${path(WING)}M45 35L55 57" fill="#1b283a" stroke="#1b283a" stroke-width="3"/>` : '';
  return { body: path(profile.body), glass: path(profile.window), lamp: null,
    seat: id === 'urus' ? [130,32,.85] : [120,44,.67], radius: Math.round(chassis.radius * scale),
    extra: `${spoiler}<path d="${path(profile.intake)}${path(profile.sill)}" fill="#1a2736"/><path d="${path(profile.lamp)}" fill="#f0ffff"/>` };
}

function trackTrim(c, id, paint, quality) {
  const dark = '#101927';
  switch (id) {
    case 'tecnica':
      shape(c,[[-2.16,-.49],[-1.85,-.59],[-1.5,-.56],[-1.76,-.48]],dark);
      shape(c,[[-1.69,-.55],[-.85,-.87],[-1.02,-.62],[-1.36,-.54]],'#233447');
      shape(c,[[-2.21,-.13],[-1.86,-.22],[-1.93,.1],[-2.15,.29]],dark);
      line(c,[[-.9,.35],[.42,.33],[.9,.38]],'#ffdd44',.034);
      line(c,[[1.88,.13],[2.05,.34],[2.24,.36]],paint,.08);
      break;
    case 'sto':
      // Tall swan-neck wing, roof scoop and louvres on the front arches.
      shape(c,[[-2.12,-.52],[-2.17,-.95],[-2.05,-.95],[-1.91,-.55]],dark);
      shape(c,WING,'#293745',dark,.038);
      shape(c,[[-2.35,-1.12],[-2.23,-1.1],[-2.22,-.91],[-2.34,-.88]],paint,dark,.026);
      shape(c,[[-1.4,-.75],[-.74,-1.16],[-.41,-1.15],[-.4,-1.07],[-.8,-1.01]],dark);
      shape(c,[[-1.64,-.58],[-.89,-.93],[-1.05,-.58]],'#222d3b');
      for (let i=0;i<3;i++) line(c,[[1.16+i*.1,-.44],[1.12+i*.1,-.3]],dark,.045);
      line(c,[[-.97,.28],[-.51,.37],[.74,.37],[.99,.22]],'#fae0c1',.03);
      line(c,[[1.86,.16],[2.02,.34],[2.25,.38]],'#fe5437',.075);
      if (quality !== 'low') {
        c.save(); c.translate(.19,-.025); c.transform(1,0,-.18,1,0,0);
        c.font = '900 italic .22px Arial'; c.fillStyle = '#f9f1df'; c.textAlign = 'center'; c.fillText('STO',0,0); c.restore();
      }
      break;
    case 'revuelto':
      shape(c,[[-2.32,-.53],[-1.85,-.66],[-1.47,-.58],[-2.06,-.46]],dark);
      shape(c,[[-1.54,-.56],[-.86,-.98],[-1.01,-.6],[-1.18,-.45]],'#162534');
      line(c,[[-1.03,-.29],[-.72,-.46],[-.42,-.12],[-.59,.16]],'#58677c',.035);
      shape(c,[[-.35,-.11],[.92,-.35],[.44,-.16],[-.51,.22]],'#ffffff40');
      line(c,[[1.78,-.3],[2.07,-.15],[2.28,-.18]],'#d2ffff',.042);
      line(c,[[2.07,-.15],[2.32,.19]],'#cefaff',.048);
      line(c,[[-2.32,-.38],[-2.12,-.32],[-1.99,-.42]],'#ff7b6b',.045);
      line(c,[[-.8,.39],[.83,.34],[1.04,.2]],'#aab8d5',.026);
      break;
    case 'urus':
      shape(c,[[-2.19,-.88],[-1.72,-1.2],[-1.4,-1.21],[-2.02,-.84]],dark);
      shape(c,[[-2.29,-1.21],[-1.46,-1.27],[-1.54,-1.15],[-2.13,-1.1]],paint,dark,.028);
      line(c,[[-1.21,-1.24],[-1.46,-.78]],dark,.082);
      line(c,[[-.29,-1.29],[-.35,-.74]],dark,.1);
      line(c,[[-.35,-.72],[-.38,-.18],[-.33,.23]],'#172331a3',.023);
      line(c,[[-1.51,-.69],[-1.12,-.32],[-.9,.19],[-.33,.23],[.78,.15],[.93,-.67]],'#172331a3',.021);
      for (const x of [-1.08,-.24]) line(c,[[x,-.58],[x+.19,-.58]],'#203039',.043);
      shape(c,[[1.96,-.24],[2.35,-.27],[2.3,.14],[2.37,.38],[1.97,.34]],dark);
      for (let i=0;i<3;i++) line(c,[[2.06,-.15+i*.1],[2.29,-.15+i*.1]],'#4d5c6e',.025);
      line(c,[[2.03,.12],[2.19,.33],[2.34,.32]],paint,.075);
      line(c,[[-1.06,.34],[.79,.32],[1.08,.21]],'#a6b1b6',.041);
      break;
    case 'aventador':
      shape(c,[[-1.59,-.52],[-.8,-.97],[-1.02,-.61]],dark);
      shape(c,[[-1.03,-.29],[-.63,-.44],[-.75,-.18],[-.91,-.07]],'#40536b');
      shape(c,[[-.61,.11],[.98,-.37],[.61,-.12],[-.71,.24]],'#ffffff38');
      line(c,[[-.59,-.46],[-.32,-.23],[.54,-.37]],'#0a1c3b75',.028);
      line(c,[[1.78,-.27],[2.02,-.12],[2.17,-.14]],'#edfaff',.052);
      line(c,[[2.02,-.12],[1.94,-.23]],'#edfaff',.039);
      line(c,[[-.88,.34],[-.07,.41],[.79,.33]],paint,.052);
      break;
    case 'countach':
      shape(c,[[-1.85,-.58],[-1.16,-.69],[-.74,-.99],[-.98,-.56]],dark);
      for (let i=0;i<4;i++) line(c,[[-1.43+i*.127,-.59],[-1.4+i*.127,-.63-i*.032]],'#7e92a3',.021);
      line(c,[[-.62,-.64],[.63,-.64]],'#121e2c',.024);
      line(c,[[-.49,-.64],[-.46,-.5]],'#121e2c',.034);
      shape(c,[[-1.04,-.35],[-.8,-.34],[-.36,-.15],[-.7,-.18]],'#38495c');
      line(c,[[1.86,.08],[2.3,.08]],dark,.07);
      line(c,[[1.94,.37],[2.19,.37],[2.26,.28]],paint,.065);
      break;
  }
}

function drawTrackBody(c, id, color, quality, cabin) {
  const { body, window, lamp, intake, sill } = trackProfiles[id];
  const { wheelbase, radius, drop } = VEHICLE_TUNING[id];
  const suv = id === 'urus', retro = id === 'countach';
  const carbon = '#101a28', edge = '#182437';
  const paint = c.createLinearGradient(0, suv ? -1.33 : -1.08, 0, .49);
  for (const [at, shade] of [[0,.5],[.24,.03],[.39,.27],[.48,.04],[.58,-.11],[.76,-.28],[.91,.01],[1,-.46]]) {
    paint.addColorStop(at, tint(color, shade));
  }
  shape(c,body,paint,edge,.044);
  c.save(); shape(c,body); c.clip();
  const belt = suv ? -.71 : -.48;
  shape(c,[[-2.4,belt-.09],[-.88,belt-.04],[.18,belt+.04],[1.77,belt+.02],[.09,belt+.19],[-1.7,belt+.14]],'#ffffff33');
  shape(c,[[-2.4,.02],[-1.3,-.21],[-.6,.07],[1.12,-.31],[.75,.15],[-.98,.35]],'#10203532');
  shape(c,[[-1.08,.29],[.77,.06],[1.11,-.22],[1.06,.23],[-.69,.35]],'#ffffff34');
  line(c,[[-2.28,belt+.08],[-1.55,belt+.01],[-.86,belt+.06],[.42,belt+.14],[1.59,belt+.09]],'#fffdfa8a',.021);
  line(c,[[1.11,belt-.06],[1.71,belt+.12],[2.31,belt+.3]],'#ffffff94',.037);
  const glass = c.createLinearGradient(.1,-1.25,.28,-.46);
  glass.addColorStop(0,'#7093ab'); glass.addColorStop(.43,'#284158'); glass.addColorStop(1,'#0c1624');
  shape(c,window,glass,edge,.049);
  c.restore();
  c = cabin(suv ? .16 : -.12, suv ? -.25 : -.17, '#db7249', suv ? .69 : .565, window);
  // Tint the windscreen over the animated driver, leaving the body cacheable.
  shape(c,window,'#081d3760',carbon,.025);
  glassReflection(c,window);
  if (!suv) {
    line(c,[[-.48,-.97],[-.61,-.55]],edge,.048);
    line(c,[[.11,-.98],[.89,-.54]],'#d7eeff99',.023);
    line(c,[[-.59,-.49],[-.37,.21],[.71,.2],[.9,-.42]],'#11203485',.017);
    line(c,[[-.37,-.37],[-.2,-.36]],'#152630c9',.034);
    shape(c,[[1.83,.32],[2,-.01],[2.21,-.07],[2.37,.45],[1.78,.46]],carbon);
  }
  shape(c,intake,'#0a1320',edge,.03);
  line(c,intake.slice(0,3),'#e9faff72',.021);
  shape(c,sill,carbon);
  const tail = suv ? -.59 : -.35;
  shape(c,[[-2.18,.02],[-1.82,.09],[-1.65,.47],[-1.95,.47],[-2.27,.32]],carbon);
  line(c,[[-2.21,.06],[-1.99,.07]],'#8290a1',.1);
  line(c,[[-2.23,.06],[-2.04,.07]],'#101926',.056);
  shape(c,lamp,carbon);
  line(c,lamp.slice(0,2),'#f1ffff',.038);
  line(c,[[-2.18,tail],[-1.81,tail+.025]],carbon,.116);
  line(c,[[-2.2,tail],[-1.81,tail+.025]],'#fd424b',.062);
  line(c,[[-2.17,tail-.01],[-1.88,tail]],'#ffca98',.015);
  trackTrim(c,id,paint,quality);
  // Subtle rim lips over dark wheel wells. The tyres themselves are animated
  // by the suspension solver, so leave room for their compression travel.
  for (const x of [-wheelbase / 2, wheelbase / 2]) {
    const y = drop - .09, r = radius + .066;
    c.beginPath();
    if (retro || suv) {
      c.moveTo(x-r,y+.07); c.lineTo(x-r*.93,y-r*.48); c.lineTo(x-r*.55,y-r*.91);
      c.lineTo(x+r*.5,y-r*.91); c.lineTo(x+r*.95,y-r*.48); c.lineTo(x+r,y+.07);
    } else c.arc(x,y,r,Math.PI-.16,TAU+.16);
    c.fillStyle='#0c1422'; c.fill();
    c.strokeStyle=suv ? '#242b36' : tint(color,-.34); c.lineWidth=suv ? .089 : .042; c.stroke();
    if (quality !== 'low') {
      c.strokeStyle=suv ? '#647280' : tint(color,.39); c.lineWidth=.012; c.stroke();
    }
  }
  line(c,[[1.94,.454],[Math.max(...body.map(([x]) => x)),.454]],carbon,.065);
  const x = suv ? .77 : .67, y = suv ? -.87 : -.62;
  line(c,[[x+.07,y+.19],[x-.04,y+.01]],carbon,.046);
  shape(c,[[x-.21,y-.036],[x-.12,y-.074],[x+.025,y-.058],[x+.08,y+.014],[x-.035,y+.066],[x-.18,y+.041]],paint,carbon,.028);
  line(c,[[x-.16,y-.034],[x-.038,y-.045]],'#ffffffad',.021);
}

const artists = {
  buggy, truck, rally, monster, crawler, rover, hotrod, atv, pickup, supercar, safari,
  rallyvan, snowcat, tractor, deserttruck, speedster, formula, scuderia, dirtbike, ev, amphibian, firetruck, expedition,
};

// Each artist switches brushes at the seat. The race stores two static layers
// and the window geometry. The garage can paint directly on a single canvas.
export function drawAlternateLayers(rear, front, vehicle, paint, quality, drawOccupant) {
  rear.save(); rear.lineCap = rear.lineJoin = 'round';
  if (front !== rear) { front.save(); front.lineCap = front.lineJoin = 'round'; }
  let seat;
  const cabin = (x, y, shirt, scale = 1, window = null) => {
    seat = { x, y, shirt, scale, window };
    drawOccupant?.(seat);
    return front;
  };
  if (trackProfiles[vehicle]) drawTrackBody(rear, vehicle, /^#[0-9a-f]{6}$/i.test(paint) ? paint : '#e4b33b', quality, cabin);
  else (artists[vehicle] || buggy)(rear, paintFinish(rear, paint), quality, cabin);
  if (front !== rear) front.restore();
  rear.restore();
  return seat;
}

export function drawAlternateBody(ctx, vehicle, time = 0, paint, quality = 'high', motion = 0, appearance) {
  drawAlternateLayers(ctx, ctx, vehicle, paint, quality, seat => {
    drawCabinDriver(ctx, seat, time, { quality, motion, driver: appearance });
  });
}
