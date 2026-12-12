import { drawDriver } from './driver-art.js';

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
  c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, width, height, radius); c.fill();
}

function line(c, points, color, width = 0.06) {
  c.strokeStyle = color; c.lineWidth = width; c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.stroke();
}

function driver(c, x, y, time, shirt = '#df7050', quality = 'high', motion = 0, appearance) {
  drawDriver(c, x, y, time, shirt, { quality, motion, driver: appearance });
}

function cabinDriver(c, window, x, y, time, shirt, quality, motion, scale = .9, appearance) {
  c.save();
  shape(c, window);
  c.clip();
  c.translate(x, y); c.scale(scale, scale);
  driver(c, 0, 0, time, shirt, quality, motion, appearance);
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

function buggy(c, time, paint = '#e4b33b', quality = 'high', motion = 0, appearance) {
  // Rear engine block and slender exhaust distinguish the open-frame buggy.
  box(c, -1.76, -0.36, 0.79, 0.57, 0.07, '#526056');
  metal(c, -1.58, -0.52, 0.48, 0.16, 0.045);
  for (let i = 0; i < 4; i++) line(c, [[-1.64 + i * 0.16, -0.27], [-1.64 + i * 0.16, 0.07]], '#a8ac91', 0.045);
  line(c, [[-1.59, -0.46], [-1.78, -0.68], [-1.95, -0.68]], INK, 0.105);
  // The driver remains visible through the unglazed cage.
  driver(c, -0.23, -0.06, time, '#a86c44', quality, motion, appearance);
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

function truck(c, time, paint = '#75a5a0', quality = 'high', motion = 0, appearance) {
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
  cabinDriver(c, [[-.47,-1.4],[-.4,-.72],[.66,-.72],[.36,-1.4]], -.14, -.12, time, '#c38957', quality, motion, .9, appearance);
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

function rally(c, time, paint, quality = 'high', motion = 0, appearance) {
  shape(c, [[-2.08, 0.29], [-2.02, -0.58], [-1.43, -0.64], [-0.85, -1.46], [0.52, -1.46], [1.12, -0.68], [1.93, -0.51], [2.11, 0.27]], paint, INK);
  shape(c, [[-1.16, -0.68], [-0.71, -1.31], [0.44, -1.31], [0.91, -0.68]], '#345d55');
  cabinDriver(c, [[-1.16,-.68],[-.71,-1.31],[.44,-1.31],[.91,-.68]], -.2, -.05, time, '#d6d3bb', quality, motion, .9, appearance);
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

function monster(c, time, paint, quality = 'high', motion = 0, appearance) {
  // Lifted short-wheelbase SUV: the large wheels are supplied by physics.
  shape(c, [[-1.94, 0.03], [-1.85, -0.89], [-0.95, -1.5], [0.46, -1.5], [0.92, -0.75], [1.85, -0.64], [2.03, 0.15]], paint, INK, 0.085);
  shape(c, [[-1.62, -0.89], [-0.85, -1.34], [0.36, -1.34], [0.68, -0.8]], '#395a52');
  cabinDriver(c, [[-1.62,-.89],[-.85,-1.34],[.36,-1.34],[.68,-.8]], -.27, -.2, time, '#a5986c', quality, motion, .82, appearance);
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

function crawler(c, time, paint, quality = 'high', motion = 0, appearance) {
  // Exposed triangulated tube chassis and short upright cab.
  box(c, -1.93, -0.1, 0.55, 0.46, 0.055, '#637365');
  driver(c, -0.27, -0.1, time, '#9aa789', quality, motion, appearance);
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

function rover(c, time, paint, quality = 'high', motion = 0, appearance) {
  // Rounded pressurised cockpit, solar panel and communications aerial.
  box(c,-1.94,-.15,3.98,.5,.1,paint);
  const dome = c.createLinearGradient(0, -1.57, 0, -0.2);
  dome.addColorStop(0, '#e0f2e8'); dome.addColorStop(0.35, '#a6ced0'); dome.addColorStop(1, '#58898f');
  c.fillStyle = dome; c.beginPath(); c.ellipse(-.13,-.66,1.11,.91,0,Math.PI,TAU); c.lineTo(.98,-.2);c.lineTo(-1.24,-.2);c.closePath();c.fill();
  c.save();
  c.beginPath(); c.ellipse(-.13,-.66,1.11,.91,0,Math.PI,TAU); c.lineTo(.98,-.2);c.lineTo(-1.24,-.2);c.closePath(); c.clip();
  c.globalAlpha=.92; c.translate(-.34,-.05); c.scale(.9,.9);
  driver(c,0,0,time,'#eee8d2', quality, motion, appearance);
  c.restore();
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

function hotrod(c, time, paint, quality = 'high', motion = 0, appearance) {
  // Low coupe cabin, long bonnet and a visible supercharger.
  shape(c,[[-2.04,.24],[-1.97,-.46],[-1.25,-.58],[-.88,-1.36],[.05,-1.36],[.55,-.57],[1.95,-.38],[2.1,.24]],paint,INK,.065);
  shape(c,[[-1.08,-.64],[-.78,-1.23],[-.05,-1.23],[.36,-.62]],'#304f49');
  cabinDriver(c, [[-1.08,-.64],[-.78,-1.23],[-.05,-1.23],[.36,-.62]], -.47, .02, time, '#bfa77c', quality, motion, .9, appearance);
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

function atv(c, time, paint, quality, motion, appearance) {
  // Narrow quad frame, exposed motor, raised front rack and an upright rider.
  line(c, [[-1.55,.29],[-.9,-.18],[.68,-.18],[1.58,.27]], INK, .16);
  box(c,-.8,-.48,1.05,.31,.1,'#293c40');
  metal(c,-.5,-.1,.76,.38,.05);
  line(c,[[-1.48,.01],[-1.32,-.42],[-.93,-.42]], INK,.09);
  line(c,[[.61,-.43],[1.44,-.43],[1.62,-.01]], INK,.09);
  shape(c,[[-1.71,.01],[-1.48,-.37],[-.94,-.42],[-.71,-.11],[.48,-.11],[.83,-.46],[1.45,-.38],[1.75,.01],[1.24,.14],[.77,.03],[-.89,.03],[-1.35,.16]],paint,INK,.055);
  box(c,-.66,-.53,.9,.16,.07,'#26343c');
  line(c,[[.35,-.3],[.63,-.82],[.94,-.78]],INK,.07);
  c.save(); c.translate(-.36,-.29); c.scale(.9,.9);
  driver(c,0,0,time,'#ca637a',quality,motion,appearance); c.restore();
  line(c,[[-1.56,-.5],[-.95,-.5]],'#667d80',.055);
  lamp(c,1.38,-.31,.22,.14,quality);
  lamp(c,-1.51,-.28,.12,.12,quality,true);
  if (quality !== 'low') {
    for (let i=0;i<4;i++)line(c,[[-.44+i*.17,-.02],[-.44+i*.17,.21]],'#435c61',.035);
    line(c,[[-.2,.3],[.35,.3],[.68,.1]],'#abbab5',.07);
    rivets(c,[[-1.29,-.22],[1.2,-.22]]);
  }
}

function pickup(c, time, paint, quality, motion, appearance) {
  shape(c,[[-2.16,.3],[-2.16,-.6],[-.72,-.6],[-.6,-1.43],[.39,-1.49],[.83,-.62],[1.98,-.51],[2.16,-.2],[2.16,.3]],paint,INK,.055);
  const window=[[-.49,-1.32],[.29,-1.36],[.61,-.67],[-.54,-.67]];
  shape(c,window,'#36596a','#aec6cd',.035);
  cabinDriver(c,window,-.25,-.03,time,'#6589a9',quality,motion,.9,appearance);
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

function supercar(c, time, paint, quality, motion, appearance) {
  shape(c,[[-2.14,.23],[-2.12,-.48],[-1.31,-.58],[-.75,-1.14],[.42,-1.14],[1.14,-.56],[2.15,-.35],[2.2,.22]],paint,INK,.05);
  const window=[[-1.15,-.6],[-.67,-1.03],[.36,-1.03],[.89,-.58]];
  shape(c,window,'#264a59','#9dc6c6',.03);
  cabinDriver(c,window,-.31,.04,time,'#ce6261',quality,motion,.72,appearance);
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

function safari(c, time, paint, quality, motion, appearance) {
  shape(c,[[-2.12,.31],[-2.12,-1.36],[-1.86,-1.58],[.6,-1.58],[1.08,-.66],[1.94,-.58],[2.15,-.32],[2.15,.31]],paint,INK,.055);
  box(c,-1.93,-1.44,.72,.64,.045,'#345249');
  box(c,-1.13,-1.44,.61,.64,.045,'#345249');
  const window=[[-.4,-1.44],[.49,-1.44],[.86,-.72],[-.4,-.72]];
  shape(c,window,'#345249','#c8d5ac',.03);
  cabinDriver(c,window,-.19,-.15,time,'#9d9c63',quality,motion,.86,appearance);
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

/** Draw body art in local screen coordinates: x forward, y down, units metres. */
export function drawAlternateBody(ctx, vehicle = 'buggy', time = 0, paint, quality = 'high', motion = 0, appearance) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const artists = { buggy, truck, rally, monster, crawler, rover, hotrod, atv, pickup, supercar, safari };
  const defaults = {buggy:'#e4b33b',truck:'#75a5a0',rally:'#cd6154',monster:'#8da352',crawler:'#bc8b54',rover:'#c9d5ca',hotrod:'#a86b9f',atv:'#dd7f9d',pickup:'#568faa',supercar:'#cb4d42',safari:'#60856b'};
  (artists[vehicle] || buggy)(ctx, time, paintFinish(ctx, paint || defaults[vehicle] || defaults.buggy), quality, motion, appearance);
  ctx.restore();
}
