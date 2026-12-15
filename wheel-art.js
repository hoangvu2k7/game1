import { roundRect } from './app-platform.js';
import { partSlots } from './catalog.js';

const TAU = Math.PI * 2;
const wheelSprites = new Map();
const MAX_SPRITES = 12;
const tireLabels = new Map(partSlots.find(slot => slot.id === 'tires').items.map(item => [item.id, item.name.toUpperCase()]));

function disc(c, x, y, radius, fill, stroke, width = .015) {
  c.beginPath(); c.arc(x, y, radius, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}

function stroke(c, points, color, width) {
  c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

function radial(c, stops) {
  const g = c.createRadialGradient(-.23,-.3,.03,0,0,1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

function arcLabel(c, label, radius, angle) {
  const spacing = .104;
  c.save(); c.fillStyle = '#95a29e'; c.font = 'bold .095px Arial';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < label.length; i++) {
    const a = angle + (i - (label.length - 1) / 2) * spacing;
    c.save(); c.rotate(a); c.fillText(label[i],0,-radius); c.restore();
  }
  c.restore();
}

// Low-profile sport wheels for the track chassis. The outside radius stays
// identical to the tyre in the simulation, including after a tyre change.
function trackRim(c, paint, low) {
  const edge = low ? '#8d989d' : radial(c,[[0,'#354656'],[.48,'#141c2c'],[.76,'#566577'],[.81,'#19212e'],[1,'#667481']]);
  disc(c,0,0,.818,'#11151d','#111722',.036);
  disc(c,0,0,.768,'#0a111b',edge,.05);
  disc(c,0,0,.643,'#505b65','#222936',.032);
  disc(c,0,0,.49,'#373f47','#77818d',.018);
  if (!low) for (let i=0;i<24;i++) {
    const angle=i*TAU/24;
    disc(c,.564*Math.cos(angle),.564*Math.sin(angle),.026,'#1a2633');
  }
  c.save(); c.rotate(-.26); c.beginPath(); roundRect(c,.42,-.25,.19,.5,.072);
  c.fillStyle=paint; c.fill(); c.restore();
  for (let i=0;i<5;i++) {
    c.save(); c.rotate(i*TAU/5);
    for(const direction of [-1,1]) {
      const fork=[[0,-.14],[direction*.056,-.39],[direction*.23,-.713]];
      stroke(c,fork,'#080f18',.111);
      if (!low) stroke(c,fork,'#445466',.028);
    }
    c.restore();
  }
  disc(c,0,0,.207,'#0a121c',edge,.038);
  disc(c,0,0,.099,'#ecb64d','#111619',.029);
  if (!low) {
    for (let i=0;i<5;i++) disc(c,.15*Math.cos(i*TAU/5),.15*Math.sin(i*TAU/5),.019,'#8e969e');
    c.beginPath(); c.arc(0,0,.79,3.4,5.54); c.strokeStyle='#aebacd'; c.lineWidth=.016; c.stroke();
  }
}

function paintWheel(c, rim, paint, quality, tires, formula) {
  const detailed = quality === 'high';
  const low = quality === 'low';
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  disc(c,0,0,1, low ? '#263336' : radial(c,[[0,'#68736c'],[.38,'#3b4947'],[.79,'#243338'],[1,'#111e25']]));
  c.clip();
  // Shoulder lugs stay strictly inside the physical tyre circle.
  const slick = formula && (tires === 'allterrain' || tires === 'road');
  const lugs = slick ? 0 : low ? 10 : tires === 'road' ? 24 : tires === 'rock' ? 16 : 20;
  for (let i = 0; i < lugs; i++) {
    c.save(); c.rotate(i / lugs * TAU);
    c.beginPath();
    if (tires === 'paddle') {
      c.moveTo(-.15,-.86); c.lineTo(.08,-.84); c.lineTo(.15,-1.005); c.lineTo(-.08,-1.005);
    } else if (tires === 'rock') {
      c.moveTo(-.17,-.82); c.lineTo(.09,-.83); c.lineTo(.16,-1.005); c.lineTo(-.12,-1.005);
    } else {
      c.moveTo(-.115,-.87); c.lineTo(.055,-.85); c.lineTo(.12,-1.005); c.lineTo(-.08,-1.005);
    }
    c.closePath(); c.fillStyle = i % 2 ? '#17242b' : '#1b2a2e'; c.fill();
    if (!low) stroke(c,[[-.09,-.9],[-.055,-.973],[.063,-.971]],'#53615a',.018);
    if (tires === 'studded' && !low) disc(c,.02,-.94,.018,'#b7bdb1','#657776',.008);
    c.restore();
  }
  disc(c,0,0,.856,null,'#65716a',.025);
  if (formula) {
    // Broad sidewalls with a broken yellow band that spins with the hub.
    disc(c, 0, 0, slick ? 1 : .86, low ? '#1e2229' : radial(c, [[0,'#151721'],[.71,'#32343d'],[.89,'#25272c'],[1,'#0d1116']]));
    for (const start of [.14, Math.PI + .14]) {
      c.beginPath(); c.arc(0, 0, slick ? .836 : .814, start, start + 2.84);
      c.strokeStyle = '#ffda44'; c.lineWidth = .062; c.stroke();
    }
    const scale = rim === 'track' ? .79 : .89;
    c.scale(scale, scale);
  }
  if (rim === 'track') { trackRim(c, paint, low); c.restore(); return; }
  disc(c,0,0,.815,null,'#172b31',.055);
  disc(c,0,0,.655,null,'#6a766d',.023);
  disc(c,0,0,.616,null,'#11262f',.037);
  if (detailed) {
    arcLabel(c, tireLabels.get(tires) || tireLabels.get('allterrain'), .739, 0);
    arcLabel(c,'HILL RUSH',.738,Math.PI);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + .15;
      stroke(c,[[Math.cos(a)*.875,Math.sin(a)*.875],[Math.cos(a)*.9,Math.sin(a)*.9]],'#89918055',.013);
    }
  }
  // Machined outer lip and the brake assembly behind the spokes.
  const metal = low ? '#c1c9c2' : radial(c,[[0,'#c7d1ca'],[.23,'#f6f2da'],[.48,'#9baeb1'],[.58,'#f1f0d8'],[.62,'#496573'],[1,'#627c7c']]);
  disc(c,0,0,.582,metal,'#182e38',.022);
  disc(c,0,0,.519,'#1c3039','#e2dfc3',.018);
  disc(c,0,0,.459,low?'#71837f':'#879694','#243d43',.018);
  disc(c,0,0,.386,null,'#bec3ad77',.026);
  if (!low) {
    for (let i = 0; i < 14; i++) {
      const a = i/14*TAU;
      disc(c,Math.cos(a)*.392,Math.sin(a)*.392,.013,'#3d555b');
      if (detailed) disc(c,Math.cos(a+.075)*.34,Math.sin(a+.075)*.34,.01,'#536769');
    }
    c.save(); c.rotate(-.35); c.fillStyle = '#ba6540';
    c.beginPath(); roundRect(c, .32,-.18,.12,.29,.04); c.fill();
    stroke(c,[[.35,-.12],[.35,.03]],'#edb478',.016); c.restore();
  }
  if (rim === 'steel') {
    disc(c,0,0,.465,metal,'#455e66',.024);
    for (let i = 0; i < 6; i++) {
      const a=i/6*TAU;
      disc(c,Math.cos(a)*.331,Math.sin(a)*.331,.067,'#1e343d','#748d90',.015);
    }
  } else {
    const spokes = rim === 'sport' ? 10 : rim === 'beadlock' ? 6 : 5;
    for (let i = 0; i < spokes; i++) {
      c.save(); c.rotate(i/spokes*TAU);
      const w = rim === 'sport' ? .031 : .067;
      c.beginPath(); c.moveTo(-w,-.12); c.lineTo(-w*.65,-.47);
      c.lineTo(w*1.3,-.496); c.lineTo(w*1.5,-.4); c.lineTo(w*.7,-.12); c.closePath();
      c.fillStyle=metal; c.fill(); c.strokeStyle='#24404c'; c.lineWidth=.014; c.stroke();
      if (!low) stroke(c,[[-w*.35,-.18],[-w*.2,-.425]],'#f6f2d7',.014);
      c.restore();
    }
  }
  if (rim === 'beadlock') {
    disc(c,0,0,.553,null,'#bc9853',.077);
    for (let i=0;i<(low?8:14);i++) {
      const a=i/(low?8:14)*TAU,x=Math.cos(a)*.551,y=Math.sin(a)*.551;
      disc(c,x,y,.022,'#e4ddbd','#605b42',.011);
      if (detailed) stroke(c,[[x-.008,y],[x+.008,y]],'#424e50',.007);
    }
  }
  disc(c,0,0,.204,metal,'#3a535d',.018);
  for(let i=0;i<5;i++) {
    const a=i/5*TAU;
    disc(c,Math.cos(a)*.151,Math.sin(a)*.151,.027, '#e0e3d2','#46606a',.012);
  }
  disc(c,0,0,.107,paint,'#233943',.018);
  disc(c,-.015,-.02,.045,'#c9d5cc','#799595',.01);
  if (detailed) {
    disc(c,-.024,-.03,.016,'#f9f2d8');
    // A valve stem and a fine lip glint finish the wheel at garage scale.
    stroke(c,[[.28,-.462],[.295,-.492]],'#162d37',.029);
    stroke(c,[[.287,-.475],[.296,-.488]],'#bac9c5',.012);
    c.beginPath(); c.arc(0,0,.568,Math.PI*1.12,Math.PI*1.8); c.strokeStyle='#ffffda99'; c.lineWidth=.011; c.stroke();
  }
  c.restore();
}

/** Wheel sprites retain their exact collision radius while rotating/squashing. */
export function drawWheelArt(c, radius, { rim = 'classic', paint = '#ec7249', quality = 'high', tires = 'allterrain',
  track = false, formula = false, cache = wheelSprites, diameter = 2 * radius } = {}) {
  if (track && rim === 'sport') rim = 'track';
  // Keep small moving wheels close to display size while retaining fine garage lettering.
  const limit = quality === 'high' ? 192 : quality === 'medium' ? 128 : 80;
  const size = Math.min(limit, Math.max(48, Math.ceil((diameter * 1.4 - 1e-6) / 16) * 16));
  const key = `${rim}:${paint}:${quality}:${tires}:${size}:${formula}`;
  let sprite = cache.get(key);
  if (!sprite && typeof document !== 'undefined') {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = size;
    const brush = sprite.getContext('2d');
    brush.translate(size/2,size/2); brush.scale(size/2,size/2);
    paintWheel(brush,rim,paint,quality,tires,formula);
    if (cache.size >= MAX_SPRITES) cache.delete(cache.keys().next().value);
  }
  if (sprite) {
    cache.delete(key); cache.set(key, sprite);
    c.drawImage(sprite,-radius,-radius,radius*2,radius*2);
  } else {
    c.save(); c.scale(radius,radius); paintWheel(c,rim,paint,quality,tires,formula); c.restore();
  }
}
