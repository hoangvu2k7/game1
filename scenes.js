// Self-contained landscape illustrations. Local ids allow the same route in
// the daily panel, the selected route and the round dock badge simultaneously.
export const badge = name => `<svg class="sticker" aria-hidden="true" viewBox="0 0 64 64"><use href="./icons/menu.svg#${name}"/></svg>`;
let serial = 0;
const palettes = {
  meadow: ['#63bafa','#fffbd1','#91c7de','#699ab8','#4b907a','#307466','#add553','#678933','#88613d'],
  forest: ['#5898ad','#fbeabc','#85bcb3','#649d96','#35766f','#185346','#8fbe4f','#527331','#754f3a'],
  coast: ['#43bfea','#fff2bf','#79c1d3','#489fab','#27a0c4','#1d745c','#fff0aa','#e5b565','#ac7750'],
  canyon: ['#69adc9','#ffe8b4','#eab47d','#b86b50','#bc6947','#75434c','#f6d085','#dc8049','#9e4939'],
  desert: ['#42b8eb','#ffedc7','#f4bd76','#cf8347','#f7bd69','#ba5f43','#ffdd8c','#eb9e46','#af6442'],
  moon: ['#151538','#58447a','#857da6','#5c5f89','#524c79','#36355c','#d2d1df','#9995b2','#63617d'],
  alpine: ['#5db6ef','#eafaff','#b0d9ed','#81b7d7','#6396bd','#416592','#fbfffb','#bce6f9','#6e9bc3'],
  volcano: ['#2e1f4a','#ff996b','#b7645e','#723951','#4a3148','#2d273c','#ff9254','#ae473e','#46324a'],
};
const range = (length, fn) => Array.from({length}, (_,i) => fn(i)).join('');
function peaks(p, id) {
  const rocky = id === 'desert' || id === 'canyon';
  if (rocky) return [0,76,185,338,439,567].map((x,i) => `<g transform="translate(${x-42} ${58+(i*57)%97})">
    <path fill="${p[2]}" d="M-44 171 1 91 16 77 31 3 81 3 92 76 118 92 166 171Z"/>
    <path fill="${p[3]}" d="M32 6 54 4 68 78 95 93 151 171H29L47 82Z"/>
    <path fill="none" stroke="#ffdb95" stroke-width="5" d="M28 12H83M23 42H86M10 86H110"/></g>`).join('');
  if (id === 'volcano') return `<path d="M0 180 78 117 145 157 329 102 423 52 456 52 573 141 600 120V239H0Z" fill="${p[3]}"/>
    <path fill="#ff8941" d="M369 87 423 52H456L526 109 481 88 471 112 449 69 396 123 407 75Z"/><path fill="#f44232" d="M416 55 434 53 407 102 337 144 396 95Z"/>
    <g fill="#28223c" opacity=".85">${range(10,i=>`<circle cx="${441-9*i}" cy="${42-i*7}" r="${13+i*3}"/>`)}</g>`;
  return [[44,99,1.1],[153,id==='alpine'?19:53,1.45],[306,89,1],[401,61,1.24],[535,85,1],[609,29,1.38]].map(([x,y,s])=>`<g transform="translate(${x} ${y}) scale(${s})">
   <path fill="${p[2]}" d="m-120 125 60-73 9-2L0 0l27 26 13 4 81 96Z"/>
   <path fill="${p[3]}" d="M0 0 27 26 40 30 115 122 29 118 10 81 9 48-17 76-9 33Z"/>
   <path fill="#f5fbf7" opacity="${id==='alpine'?1:.8}" d="m-50 50 49-50 29 26 13 5 11 14-30-15-4 8L4 21-9 41-17 32Z"/>
   <path fill="#d5edfc" d="m-1 0-4 23 7-5 16 20 4-8 30 15-12-15-13-4Z"/></g>`).join('');
}

function details(id, p, key) {
  if (id==='moon') return `<g fill="#c0b9c8">${range(17, i=>`<ellipse cx="${i*43%605}" cy="${154+i*57%61}" rx="${6+i%7*2}" ry="3"/>`)}</g>
      <path d="M63 233L81 105l19 128M72 172h19M67 210h29" stroke="#4e4b6a" stroke-width="6" fill="none"/>
      <path d="M32 54Q6 123 102 116Z" stroke="#353652" stroke-width="4" fill="#c7d7e2"/><path stroke="#c0e6ee" stroke-width="3" d="M57 83 91 52"/><circle fill="#ef9778" cx="91" cy="52" r="6"/>`;
  if (id==='coast') return `<path fill="#31acd2" d="M0 139H600V244H0Z"/><path stroke="#abfbfb" d="${range(29,i=>`M${i*113%600} ${151+i*25%78}h${14+i*27%30}`)}" stroke-width="3"/>
    <path fill="#fff6d7" d="M121 175v-72l32 72ZM116 175v-57l-27 57Z"/><path fill="#de6544" d="M87 180h71l-10 11h-49Z"/>
    <g transform="translate(25 247) rotate(9)"><path d="M0 0Q32-100 0-155" stroke="#9c6440" stroke-width="14" fill="none"/>
    ${range(7,i=>`<path transform="translate(4 -147) rotate(${i*45})" d="M0 0Q47-71 89-10Q68-31 56-18L51-28 46-17 36-26 35-14Z" fill="${i%2?'#397a5e':'#59954c'}"/>`)}</g>`;
  if (id==='desert'||id==='canyon') return [[40,217,1],[139,234,.53],[501,192,.72],[585,183,1.3]].map(([x,y,s])=>`<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linecap="round"><path stroke="#3e7356" stroke-width="16" d="M0 12V-80M0-25Q-27-21-27-37V-49M0-45Q23-42 23-59V-66"/><path stroke="#7ba959" stroke-width="5" d="M-3 0V-80M-27-44v-5M20-60v-7"/></g>`).join('');
  if (id==='volcano') return `<path fill="#fc7042" d="M0 155 240 202 600 154V245H0Z"/><path d="M0 135 84 161 126 215 522 178 600 106V274H0Z" fill="#342d49"/>${range(18,i=>`<circle cx="${21+i*97%590}" cy="${60+i*23%100}" r="2" fill="#ffc572"/>`)}`;
  return `<defs><g id="pine${key}"><path fill="#543942" d="M-4-18h8V2h-8z"/>
    <path fill="${id==='alpine'?'#285169':'#205747'}" d="M0-100 17-62 10-62 26-36 17-36 33-10 0-14-33-10-17-36-26-36-10-62-18-62Z"/>
    <path fill="${id==='alpine'?'#f5ffff':'#519761'}" d="M0-104 18-68 1-76-17-66ZM-12-60 1-65 12-60 23-43 0-52-24-42ZM-16-37 0-42 18-37 29-21 3-29-30-18Z"/>
    <path fill="#0c3553" opacity=".14" d="M0-103 18-65 10-62 26-36 17-36 33-10 0-14Z"/></g></defs>
    ${range(25,i=>`<use href="#pine${key}" transform="translate(${i*27} ${196-26*Math.cos(i/3)}) scale(${.3+i*21%41/100})" opacity=".64"/>`)}
    ${[[14,242,1.96],[75,240,1.18],[109,238,.7],[568,202,1.27],[598,201,1.88]].map(([x,y,s])=>`<use href="#pine${key}" transform="translate(${x} ${y}) scale(${s})"/>`).join('')}
    <g transform="translate(${id==='alpine'?107:122} 233)"><path d="M0 0V-118" stroke="#3a4153" stroke-width="7"/><path d="M0 0V-118" stroke="#ffe0a1" stroke-width="3"/><path d="M3-114Q26-123 55-112L40-99 55-85Q24-98 3-88Z" fill="#e23b37" stroke="#713c35" stroke-width="2"/><path d="M4-108l26-2-7 6 7 5H4Z" fill="#fed84e"/></g>`;
}

// A level deck keeps the same horizon in the carousel, map cards and dock.
export function streetLandscape() {
  const key = 'city' + serial++;
  return `<svg class="route-scene level-scene street-scene" aria-hidden="true" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="${key}" x2="0" y2="1"><stop stop-color="#524797"/><stop offset=".31" stop-color="#f27a87"/><stop offset=".58" stop-color="#ffbf76"/></linearGradient>
      <pattern id="${key}glass" width="13" height="18" patternUnits="userSpaceOnUse">
        <path fill="#6482ba" d="M1 0h8v4H1Z"/><path fill="#fdb689" d="M1 9h8v4H1Z"/>
      </pattern>
      <g id="${key}lamp"><path d="M0 0v-115q0-18 19-18h14" fill="none" stroke="#252642" stroke-width="5"/>
        <path fill="#ffebaa" stroke="#282741" stroke-width="3" d="M19-136h31l8 9H18Z"/><path fill="#ffdd9340" d="M20-125h35l42 119H-17Z"/></g>
    </defs>
    <path fill="url(#${key})" d="M0 0H600V300H0Z"/>
    <circle fill="#ffdb7940" cx="443" cy="86" r="79"/><circle fill="#ffed9b" cx="443" cy="86" r="53"/>
    <path fill="#ffb09b" opacity=".65" d="M0 43h127l48 4H0ZM60 58h238l-75 5H77ZM329 78h195l-27 4H352ZM361 90h154l-51 5h-73Z"/>
    <path fill="#b26989" d="M0 185V77h32V60h25v57h48V82h43v32h41V49h23V30h8v19h14v54h28V74h37v56h45v-26h68V87h27v39h64V66h64v72h33v47Z"/>
    ${[[0,59,53],[56,106,40],[101,78,44],[162,121,34],[234,96,62],[305,128,24],[334,58,40],[376,115,37],[454,107,52],[510,41,46],[562,82,43]].map(([x,y,w],i)=>`<g transform="translate(${x} ${y})">
      <path stroke="#35335d" stroke-width="4" d="M14 0V-23"/><rect x="7" y="-8" width="${w-13}" height="10" fill="#35335d"/>
      <rect width="${w}" height="162" fill="${i%2?'#35335d':'#49437b'}"/><rect x="4" y="6" width="${w-9}" height="144" fill="url(#${key}glass)" opacity=".78"/>
      <path stroke="#ffae78" stroke-width="3" d="M${w-2} 0v138"/></g>`).join('')}
    <path fill="#232b51" d="M0 170h86v-31h39v32h106v-26h75v15h118v-29h45v43h67v-21h64v78H0Z"/>
    <path stroke="#60cddd" stroke-width="4" d="M0 179h102m283-9h86m27 11h102"/>
    <use href="#${key}lamp" transform="translate(44 218) scale(1.25)"/><use href="#${key}lamp" transform="translate(563 218) scale(-1.13 1.13)"/>
    <path stroke="#141f38" stroke-width="9" d="M0 197h600M0 218h600"/><path stroke="#869abb" stroke-width="4" d="M0 193h600"/>
    <path stroke="#303958" stroke-width="5" d="M6 207h593"/><path stroke="#697495" stroke-dasharray="8 30" stroke-width="21" d="M0 210h600"/>
    <path fill="#384361" d="M0 219h600v81H0Z"/><path stroke="#fff2cd" stroke-width="4" d="M0 220h600"/>
    <path stroke="#ffe2ac" stroke-width="6" stroke-dasharray="45 30" d="M-17 236h640"/>
    <path stroke="#ffa549" stroke-width="4" d="M0 253h600M0 261h600"/><path fill="#242944" d="M0 269h600v31H0Z"/>
    <path d="M54 218V148H140V218" fill="none" stroke="#202842" stroke-width="6"/>
    <rect x="34" y="111" width="130" height="55" rx="6" fill="#12233d"/><rect x="38" y="115" width="122" height="47" rx="4" fill="#116c70" stroke="#97f3de" stroke-width="2"/>
    <text fill="#fff9d1" x="48" y="147" style="text-transform:none" font-family="Arial,sans-serif" font-weight="900" font-size="22">500 m</text>
    <path fill="none" d="M124 139h24m-10-10 10 10-10 10" stroke="#ffdd60" stroke-width="5"/>
  </svg>`;
}

export function straightLandscape() {
  const key = 'circuit' + serial++;
  return `<svg class="route-scene level-scene straight-scene" aria-hidden="true" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="${key}" x2="0" y2="1"><stop stop-color="#46afe8"/><stop offset=".63" stop-color="#ddf7f5"/></linearGradient>
      <pattern id="${key}seats" width="43" height="12" patternUnits="userSpaceOnUse">
        <path fill="#185174" d="M0 0h43v12H0Z"/><path stroke="#77bbd3" stroke-width="4" d="M0 4h43"/>
        <path stroke="#ffdb69" stroke-width="5" d="M6 3h4m19 0h7"/><path stroke="#ed6653" stroke-width="6" d="M16 3h8m16 0h3"/>
      </pattern>
      <pattern id="${key}flag" width="22" height="22" patternUnits="userSpaceOnUse">
        <path fill="#fff9e9" d="M0 0h22v22H0Z"/><path fill="#202c41" d="M0 0h11v11H0Zm11 11h11v11H11Z"/>
      </pattern>
    </defs>
    <path fill="url(#${key})" d="M0 0h600v300H0Z"/>
    <circle fill="#fff8c5" cx="472" cy="67" r="39"/>
    <path fill="#ffffffd9" d="M-10 54h72q18-25 45-10 13-2 21 10h42v4H-10Zm220-21h51q21-25 47-6 12-2 27 6h44v3H210Z"/>
    <path fill="#85c2d5" d="M0 155V91L78 62l78 52 48-22 36 12 77-48 85 53 75-26 123 69v69H0Z"/>
    <path fill="#4f96ad" d="M0 160l122-45 44 4 69-31 92 50 69-29 41 12 111-64 52 28v132H0Z"/>
    <path fill="#306283" d="M245 110h315v90H245Z"/>
    <path fill="url(#${key}seats)" d="M250 139h302v54H250Z"/>
    <path stroke="#1a3f61" stroke-width="6" d="M259 112v79m96-79v79m96-79v79m96-79v79"/>
    <path fill="#183754" d="M220 100h365l-29 18H244Z"/><path stroke="#faf6e8" stroke-width="6" d="M219 99h366"/>
    <path stroke="#ed4a44" stroke-width="6" d="M239 106h326"/>
    <path fill="#25445d" d="M0 193h600v31H0Z"/><path stroke="#b5d7e1" stroke-width="6" d="M0 193h600"/>
    <path stroke="#31c1cc" stroke-width="13" stroke-dasharray="80 55" d="M0 206h600"/>
    <path stroke="#192f49" stroke-width="7" d="M77 218V50m84 168V79"/>
    <path fill="url(#${key}flag)" stroke="#15273c" stroke-width="3" d="M81 54h88v44H81Z"/>
    <path fill="#173551" stroke="#e5f6ff" stroke-width="3" d="M36 117h139v48H36Z"/>
    <path fill="none" stroke="#ffcd4a" stroke-width="10" d="M64 126l15 15-15 15m31-30 15 15-15 15m31-30 15 15-15 15"/>
    <path fill="#414e61" d="M0 219h600v81H0Z"/><path stroke="#ef5044" stroke-width="10" d="M0 224h600M0 259h600"/>
    <path stroke="#fff8e6" stroke-width="10" stroke-dasharray="42 42" d="M0 224h600M0 259h600"/>
    <path stroke="#d7e3ec" stroke-width="4" stroke-dasharray="56 40" d="M0 242h600"/>
    <path fill="#19273a" d="M0 264h600v36H0Z"/><path stroke="#46c3ca" stroke-width="6" d="M0 268h600"/>
  </svg>`;
}

export function landscape(id) {
  if (id === 'straight') return straightLandscape();
  if (id === 'street') return streetLandscape();
  const p = palettes[id] || palettes.meadow, k = serial++;
  const night = id === 'moon' || id === 'volcano';
  const track = 'M-15 213Q50 228 145 247L475 191Q535 176 620 179';
  return `<svg class="route-scene" aria-hidden="true" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice">
   <defs><linearGradient id="sky${k}" x2="0" y2="1"><stop stop-color="${p[0]}"/><stop offset=".68" stop-color="${p[1]}"/></linearGradient>
   <radialGradient id="sun${k}"><stop stop-color="#fff8b3"/><stop offset="1" stop-color="#ffeca0" stop-opacity="0"/></radialGradient></defs>
   <path fill="url(#sky${k})" d="M0 0h600v300H0z"/>
   ${night?range(52,i=>`<circle fill="#f3e0ff" cx="${i*149%600}" cy="${i*43%168}" r="${.6+i%4*.3}"/>`):
   `<circle cx="481" cy="61" r="107" fill="url(#sun${k})"/><circle cx="481" cy="61" r="34" fill="#fffbcf"/>
    ${[[61,48,1.3],[242,37,.6],[579,54,1.1],[323,82,1]].map(([x,y,s])=>`<path transform="translate(${x} ${y}) scale(${s})" fill="#ffffff" opacity=".81" d="M-65 6q0-14 26-12 8-30 36-12 25-8 29 12 33-4 37 12Z"/>`).join('')}`}
   ${id==='moon'?'<circle fill="#6ac3e5" cx="454" cy="56" r="39"/><path fill="#d5e8d2" d="M415 52q6-39 52-31l14 9-44 10 20 5-37 26Zm60 0 18 2q-3 32-32 40Z"/>': ''}
   ${peaks(p,id)}
   <path fill="${p[4]}" d="M-5 113Q55 116 130 165T262 159T390 175Q512 115 618 123V270H-5Z"/>
   <path fill="${p[5]}" d="M-5 149Q114 142 206 201T435 186T620 133V278H-5Z"/>
   ${details(id,p,k)}
   <path d="${track}V330H-15Z" fill="${p[8]}"/>
   <path d="${track}" transform="translate(0 26)" fill="none" stroke="#2b233b" stroke-opacity=".21" stroke-width="19"/>
   <path d="${track}" transform="translate(0 16)" fill="none" stroke="${p[7]}" stroke-width="23"/>
   <path d="${track}" transform="translate(0 6)" fill="none" stroke="${p[6]}" stroke-width="14"/>
   <path d="${track}" transform="translate(0 1)" fill="none" stroke="#fffad3" stroke-opacity=".78" stroke-width="3"/>
   ${range(26,i=>`<path d="M${(i*83)%591} ${239+((i*31)%59)}l7-5 8 6-5 4Z" fill="#301735" opacity="${i%3?.12:.2}"/>`)}
  </svg>`;
}

// A common snow line lets the miniature wheels sit on the trail at any size.
export function winterLandscape(stage) {
  const key = 'frost' + serial++;
  const flying = stage === 'flight', harbor = stage === 'delivery';
  const trail = flying ? 'M0 165Q72 170 147 144L180 151Q290 206 372 173T610 156' : 'M0 164H333Q420 164 488 151T610 143';
  const tree = (x, y, scale) => `<use href="#${key}fir" transform="translate(${x} ${y}) scale(${scale})"/>`;
  const cabin = (x, y, scale) => `<use href="#${key}cabin" transform="translate(${x} ${y}) scale(${scale})"/>`;
  const horizon = harbor ? `<path d="M0 104H600V187H0Z" fill="#416691"/>
    <path stroke="#94d7db" stroke-width="2" d="${range(20, i => `M${i*31} ${112+i*13%60}h${14+i*11%27}`)}"/>
    <path d="M0 159 176 143 250 155 313 142 426 153 491 127 570 135 600 128V200H0Z" fill="#284463"/>
    <g transform="translate(500 125)"><path fill="#bd4246" d="M-19 14-10-81H10L19 14Z"/>
    <path fill="#fffada" d="M-16-22L13-43L16-23L-18 2ZM-12-62 9-78 11-60-14-40Z"/>
    <path d="M-15-78V-97L0-108 15-97V-78Z" fill="#341d35"/><path fill="#ffe892" d="M-11-82V-95H11V-82Z"/>
    <path d="M-11-95-155-115-159-70-11-82Z" fill="#ffdda3" opacity=".25"/></g>
    ${cabin(443,147,.62)}${cabin(548,142,.86)}` :
    `<path fill="#2b3657" d="M0 115 97 70 225 140 350 91 451 120 600 54V200H0Z"/>
    ${range(20, i => tree(29*i+4,142+(i*21%24), (flying ? .55 : .21) + (i*31%39)/100))}
    ${flying ? tree(303,180,1.28) + tree(497,160,1.05) : cabin(312,162,.59) + cabin(516,149,1.1)}`;
  return `<svg class="route-scene" aria-hidden="true" viewBox="0 0 600 200" preserveAspectRatio="none">
    <defs>
      <linearGradient id="${key}" x2="0" y2="1"><stop stop-color="${harbor ? '#17204b' : '#16133a'}"/><stop offset=".7" stop-color="${flying ? '#307087' : harbor ? '#89588c' : '#bc667d'}"/></linearGradient>
      <g id="${key}fir"><path fill="#103c50" d="M0-120-21-67H-13L-31-41H-20L-40 0H40L20-41H31L13-67H21Z"/>
        <path fill="#bfe2ef" d="M0-120-19-75 1-82 19-75ZM-13-67-29-46 0-56 28-46 12-67 0-75ZM-20-39-36-11 1-26 35-11 20-39 0-47Z"/>
        <path fill="#ffdc68" d="M0-130 3-124 10-123 5-118 6-111 0-114-6-111-5-118-10-123-3-124Z"/>
        <circle fill="#e44753" cx="10" cy="-31" r="4"/><circle fill="#ffd74f" cx="-6" cy="-68" r="4"/><circle fill="#feac36" cx="-16" cy="-22" r="4"/></g>
      <g id="${key}cabin"><path fill="#97374a" d="M-35 0V-52L0-82 33-52H62V0Z"/><path fill="#612846" d="M33 0V-52H62V0Z"/>
        <path fill="#5d7698" stroke="#e9fdff" stroke-width="6" d="M-40-48 0-85H31L69-49H31L0-80Z"/>
        <path fill="#ffe078" d="M-24-38H-9V-18H-24ZM6-38H19V-18H6ZM42-36H53V-19H42Z"/>
        <path stroke="#fff2c0" stroke-width="2" d="M-30-42H29M-20-46H18"/></g>
    </defs>
    <path fill="url(#${key})" d="M0 0H600V200H0Z"/>
    <path fill="#fff6eb" d="${range(41, i => `M${(i*127+7)%598} ${i*23%111}h2v2h-2Z`)}"/>
    <circle cx="366" cy="34" r="34" fill="#ffdb93" opacity=".14"/><circle cx="366" cy="34" r="20" fill="#fff0b1"/>
    <path fill="#554f80" d="M0 65 79 42 201 122 280 58 349 106 422 65 531 115 600 29V178H0Z"/>
    <path fill="#f4b5c5" d="M44 52 79 42 110 62 86 56 77 63 70 52ZM248 84 280 58 320 86 288 76 276 85 272 72Z"/>
    ${horizon}${tree(28,169,1.12)}${tree(585,158,1.23)}
    <path fill="#38718e" d="${trail}V212H0Z"/>
    <path stroke="#81bfd3" stroke-width="14" transform="translate(0 10)" fill="none" d="${trail}"/>
    <path stroke="#e3ffff" stroke-width="6" fill="none" d="${trail}"/>
    <path fill="#254f7d" d="${range(19, i => `M${i*31} ${188+(i*27%18)}l8-4 10 4-11 5Z`)}"/>
  </svg>`;
}

// Keep the pointer on the original target for simple taps. Capture only once
// the user drags, so swiping across a locked item never purchases it.
export function enableSwipe(element, onStep) {
  let drag, suppressClick = false;
  element.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  element.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId || !event.buttons) return;
    const dx = event.clientX - drag.x;
    if (!suppressClick && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(event.clientY - drag.y)) {
      element.setPointerCapture(event.pointerId);
      suppressClick = true;
    }
    if (suppressClick) element.style.setProperty('--drag', Math.max(-58, Math.min(58, dx * .36)) + 'px');
  });
  const release = event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    drag = null;
    element.style.removeProperty('--drag');
    if (event.type === 'pointerup' && suppressClick && Math.abs(dx) >= 32) onStep(dx < 0 ? 1 : -1);
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
  element.addEventListener('click', event => {
    if (suppressClick && event.detail) { event.preventDefault(); event.stopImmediatePropagation(); }
    suppressClick = false;
  }, true);
}
