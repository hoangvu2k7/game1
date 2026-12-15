import { paints, characters, companions, rims, decals } from './catalog.js';
import { characterSVG } from './driver-art.js';
import { lobbyVehicleArt } from './lobby-art.js';
import { drawWheelArt } from './wheel-art.js';
import { drawCompanion, vehicleSVG } from './renderer.js';
import { badge } from './scenes.js';
import { trackCars } from './track-cars.js';

const categories = {
  paint: { name: 'Sơn xe', items: paints },
  character: { name: 'Tay đua', items: characters },
  companion: { name: 'Thú cưng', items: companions },
  rims: { name: 'Mâm xe', items: rims },
  decal: { name: 'Tem xe', items: decals },
};
const globalKeys = { character: 'unlockedCharacters', companion: 'unlockedCompanions' };
const format = amount => amount.toLocaleString('vi-VN');
export function fitting(save) {
  const style = save.styles[save.vehicle];
  return { paint: paints.find(item => item.color === style.paint).id, character: save.character,
    companion: save.companion, rims: style.rims, decal: style.decal };
}
function price(save, kind, item) {
  if (globalKeys[kind] ? save[globalKeys[kind]].includes(item.id) : save.ownedStyles[save.vehicle].includes(`${kind}:${item.id}`)) return null;
  return item.paintCost ? { paint: item.paintCost } : { coins: item.price };
}
export function quote(save, draft) {
  let coins = 0, paint = 0;
  for (const [kind, group] of Object.entries(categories)) {
    const item = group.items.find(i => i.id === draft?.[kind]);
    if (!item) return null;
    const cost = price(save, kind, item);
    coins += cost?.coins || 0;
    paint += cost?.paint || 0;
  }
  return { coins, paint };
}
export function applyFitting(save, draft) {
  const cost = quote(save, draft);
  if (!cost || save.coins < cost.coins || save.events.paint < cost.paint) return false;
  save.coins -= cost.coins;
  save.events.paint -= cost.paint;
  for (const [kind, group] of Object.entries(categories)) {
    const item = group.items.find(i => i.id === draft[kind]);
    const owned = globalKeys[kind] ? save[globalKeys[kind]] : save.ownedStyles[save.vehicle];
    if (price(save, kind, item)) owned.push(globalKeys[kind] ? item.id : `${kind}:${item.id}`);
    if (globalKeys[kind]) save[kind] = item.id;
    else save.styles[save.vehicle][kind] = item.color || item.id;
  }
  return true;
}
const money = cost => (cost.coins ? badge('coin') + format(cost.coins) : '') + (cost.paint ? badge('paint') + format(cost.paint) : '');

export function createWorkshop(save, { onApply, onSound }) {
  const $ = id => document.getElementById(id);
  const dialog = $('workshopModal');
  let category, draft, thumbnailsFrame;
  const appearance = look => ({
    ...look, driver: characters.find(item => item.id === look.character), paint: paints.find(item => item.id === look.paint).color,
  });
  const car = (look, width) => lobbyVehicleArt(save.vehicle, appearance(look), save.parts[save.vehicle], width);
  function preview() {
    const cost = quote(save, draft);
    $('fitPreview').replaceChildren(car(draft, 900));
    $('fitName').textContent = categories[category].items.find(item => item.id === draft[category]).name;
    $('fitCost').innerHTML = money(cost);
    const short = [cost.coins > save.coins ? `${format(cost.coins - save.coins)} xu` : '', cost.paint > save.events.paint ? `${cost.paint - save.events.paint} sơn` : ''].filter(Boolean);
    $('fitNotice').textContent = short.length ? `Thiếu ${short.join(' và ')}` : cost.paint || cost.coins ? 'Tổng giá bản phối' : 'Đã sở hữu';
    $('applyFitBtn').disabled = Boolean(short.length);
    $('applyFitBtn').textContent = cost.paint || cost.coins ? 'Mua & lắp' : 'Áp dụng';
    for (const button of dialog.querySelectorAll('[data-fit]')) button.setAttribute('aria-pressed', String(button.dataset.fit === draft[category]));
  }
  function showCategory(kind) {
    cancelAnimationFrame(thumbnailsFrame);
    category = kind;
    const group = categories[category];
    $('fitTitle').textContent = group.name;
    for (const button of dialog.querySelectorAll('[data-category]')) button.setAttribute('aria-pressed', String(button.dataset.category === category));
    const showCar = kind === 'paint' || kind === 'decal';
    const grid = $('fitGrid');
    grid.classList.toggle('car-thumbs', showCar);
    grid.classList.toggle('paint-grid', kind === 'paint');
    // One shared outline keeps the initial paint grid small while the detailed
    // previews are being rendered. Each use supplies its own paint color.
    const template = kind === 'paint' ? vehicleSVG(save.vehicle, { ...appearance(draft), paint: '#010203' })
      .replaceAll('#010203', 'currentColor').replace('<svg ', '<svg id="sampleCar" ') : '';
    const slots = group.items.map(item => {
      const cost = price(save, category, item);
      const thumb = kind === 'paint' ? `<svg viewBox="0 0 240 116" aria-hidden="true" style="color:${item.color}"><use href="#sampleCar"/></svg>`
        : kind === 'character' ? characterSVG(item) : kind === 'decal' ? vehicleSVG(save.vehicle, appearance({ ...draft, decal: item.id }))
        : item.id === 'none' ? badge('paw') : '<canvas width="144" height="144" aria-hidden="true"></canvas>';
      const label = cost ? `${cost.paint || cost.coins} ${cost.paint ? 'sơn' : 'xu'}` : 'Đã sở hữu';
      return `<button type="button" data-fit="${item.id}" aria-label="${item.name}, ${label}" title="${item.name} · ${label}" class="fit-slot${cost ? ' locked' : ''}"><span>${thumb}</span>${cost ? badge('lock') : ''}<strong>${cost ? money(cost) : '✓'}</strong></button>`;
    });
    const outline = template ? `<svg class="svg-defs" aria-hidden="true"><defs>${template}</defs></svg>` : '';
    const cells = kind === 'paint' ? 20 : 12;
    grid.innerHTML = outline + slots.join('') + '<span class="fit-slot empty"></span>'.repeat(Math.max(0, cells - slots.length));
    for (const canvas of grid.querySelectorAll('canvas')) {
      const id = canvas.closest('button').dataset.fit, ctx = canvas.getContext('2d');
      ctx.translate(72, 72);
      if (kind === 'rims') drawWheelArt(ctx, 66, { rim: id, track: !!trackCars[save.vehicle], formula: save.vehicle === 'scuderia',
        paint: paints.find(item => item.id === draft.paint).color, tires: save.parts[save.vehicle].tires });
      else { ctx.scale(1.05, 1.05); drawCompanion(ctx, id); }
    }
    preview();
    // Show all colors immediately. Fill in the detailed miniatures in small
    // batches so the first tap can change the full-size car without waiting.
    if (showCar) {
      const slots = [...grid.querySelectorAll('[data-fit]')];
      let next = 0;
      function refine() {
        if (dialog.classList.contains('hidden')) return;
        const start = performance.now();
        do {
          const slot = slots[next++];
          slot.firstElementChild.replaceChildren(car({ ...draft, [kind]: slot.dataset.fit }, 216));
        } while (next < slots.length && performance.now() - start < 4);
        if (next < slots.length) thumbnailsFrame = requestAnimationFrame(refine);
        else grid.querySelector('.svg-defs')?.remove();
      }
      thumbnailsFrame = requestAnimationFrame(refine);
    }
  }
  function open(kind = 'paint') {
    draft = fitting(save);
    $('fitBalance').innerHTML = badge('coin') + format(save.coins) + badge('paint') + format(save.events.paint);
    const icons = ['', characterSVG(characters.find(item => item.id === draft.character)), badge('paw'), badge('wheel'), '<b>07</b>'];
    $('fitRail').innerHTML = Object.entries(categories).map(([id, category], i) => `<button type="button" data-category="${id}" title="${category.name}" aria-label="${category.name}">${icons[i]}</button>`).join('');
    $('fitRail').firstElementChild.append(car(draft, 216));
    showCategory(kind);
  }
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.category) { showCategory(button.dataset.category); onSound(); }
    if (button.dataset.fit) { draft[category] = button.dataset.fit; preview(); onSound(); }
    if (button.id === 'applyFitBtn' && applyFitting(save, draft)) onApply();
  });
  function close() {
    cancelAnimationFrame(thumbnailsFrame);
    for (const id of ['fitGrid', 'fitRail', 'fitPreview']) $(id).replaceChildren();
  }
  return { open, close };
}
