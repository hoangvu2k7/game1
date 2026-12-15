import { chests, dailyTasks, dailyRace, syncEvents, claimPrize, exchangeGems, winterStages, TICKET_LIMIT, availableTickets } from './events.js';
import { maps } from './catalog.js';
import { badge, landscape, winterLandscape, enableSwipe } from './scenes.js';

const $ = id => document.getElementById(id);
const routeName = id => maps.find(m => m.id === id).name;
const price = reward => `${badge('coin')}${reward.coins} ${badge('gem')}${reward.gems} ${badge('paint')}${reward.paint}`;
const timeLeft = ms => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(number => String(number).padStart(2, '0')).join(':');
};
const days = ms => ms >= 86400000 ? `${Math.ceil(ms / 86400000)} ngày` : timeLeft(ms);
const progress = (value, target) => `<span class="event-meter"><i style="width:${Math.min(100, 100 * value / target)}%"></i><b>${value} / ${target}</b></span>`;
const ready = (status, entry) => status[entry.id] >= entry.target && !status.claimed.includes(entry.id);
const fir = '<span class="festoon" aria-hidden="true"></span>';
const arrow = direction => `<button type="button" class="snow-arrow" data-winter-step="${direction}" aria-label="${direction === 1 ? 'Chặng sau' : 'Chặng trước'}"><svg viewBox="0 0 64 64"><path d="M5 4 35 32 5 60V43L17 32 5 21ZM28 4 58 32 28 60V43L40 32 28 21Z" stroke="#121624" stroke-width="3" fill="white" stroke-linejoin="round"/></svg></button>`;

export function createEventsUI(save, { onSave, onStart, onSound, onRefresh, carArt, visible }) {
  let index = 0, gifts = false, info = false, timer;
  const updateBadge = () => {
    const daily = save.events.daily;
    $('tasksBtn').classList.toggle('reward-ready', dailyTasks.some(task => ready(daily, task)));
  };
  function sides() {
    const now = Date.now(), today = syncEvents(save, now);
    const challenge = dailyRace(today);
    const { daily, winter } = save.events;
    const earned = daily.claimed.includes('daily');
    return [`<button type="button" class="feature daily-card" data-open="tasks" aria-label="Thử thách ngày, ${routeName(challenge.map)}, ${challenge.target} mét">
      <strong>Thử thách ngày</strong>
      <span class="feature-art">${landscape(challenge.map)}<span class="daily-bar"><span id="dailyClock">${timeLeft(today.midnight-now)}</span><b>${routeName(challenge.map)}</b></span>
      <span class="daily-goal"><span>${badge('crown')}${daily.best} m</span><span>${badge('flags')}${challenge.target} m</span></span></span>
      <span class="reward-tag">${earned ? 'Đã nhận ✓' : ('450 ' + badge('coin') + ' 5 ' + badge('gem'))}</span>
    </button>`,
    `<button type="button" class="feature holiday-card" data-open="winter" aria-label="Sự kiện Giáng sinh">
      <strong>Đêm Giáng sinh</strong><span class="feature-art">${fir}<span class="winter-village"></span>
      ${today.active ? progress(winter.score, chests[chests.length - 1].target) : '<span class="next-date">Mở ngày 8/12</span>'}
      <span class="gift-icon">${badge('gift')}</span></span></button>`];
  }
  function showTasks(message = '') {
    const now = Date.now(), today = syncEvents(save, now), challenge = dailyRace(today);
    const { daily, gems, paint, winter } = save.events;
    $('tasksClock').textContent = timeLeft(today.midnight - now);
    $('taskList').innerHTML = `<div class="daily-hero">${landscape(challenge.map)}<span>${routeName(challenge.map)} · ${challenge.target} m / 90 s</span><button class="game-btn green" type="button" data-daily>Đua ngay</button></div>` +
      dailyTasks.map(task => {
        const claimed = daily.claimed.includes(task.id), done = ready(daily, task);
        return `<div class="task-row"><div><strong>${task.name}</strong>${progress(Math.min(daily[task.id], task.target), task.target)}</div><span class="prizes">${price(task)}</span><button type="button" class="game-btn ${done ? 'green' : ''}" data-claim="${task.id}" ${done ? '' : 'disabled'}>${claimed ? 'Đã nhận' : 'Nhận'}</button></div>`;
      }).join('');
    $('taskExchange').innerHTML = `<span class="prizes">${badge('gem')}${gems} ${badge('paint')}${paint} ${today.active ? badge('ticket') + availableTickets(save.events) : ''}</span>
      <button type="button" data-exchange="paint" ${gems < 2 ? 'disabled' : ''}>2 ${badge('gem')} → 10 ${badge('paint')}</button>
      ${today.active ? `<button type="button" data-exchange="ticket" ${gems < 3 || winter.tickets >= TICKET_LIMIT ? 'disabled' : ''}>3 ${badge('gem')} → 1 ${badge('ticket')}</button>` : ''}`;
    $('taskNotice').textContent = message || 'Chơi đơn để làm nhiệm vụ. Nhiệm vụ mới vào nửa đêm.';
  }
  function showWinter(message = '') {
    const now = Date.now(), today = syncEvents(save, now), { winter } = save.events;
    const { refillAt, score, best, claimed } = winter;
    const tickets = availableTickets(save.events);
    const enabled = today.active && today.unlocks[index] <= now;
    $('eventBalance').innerHTML = `<span>${badge('token')}${score}</span><span>${badge('ticket')}${tickets}<small id="ticketClock">${refillAt ? '+2 sau ' + timeLeft(refillAt-now) : 'Đủ vé'}</small></span>`;
    $('winterTime').textContent = today.active ? 'Còn ' + days(today.end-now) : 'Mở sau ' + days(today.start-now);
    $('giftBtn').classList.toggle('reward-ready', today.active && chests.some(c => score >= c.target && !claimed.includes(c.target)));
    $('winterCarousel').classList.toggle('hidden', gifts);
    $('winterGifts').classList.toggle('hidden', !gifts);
    $('giftBtn').classList.toggle('blue', gifts);
    $('winterStagesBtn').classList.toggle('blue', !gifts);
    $('winterStartBtn').disabled = !enabled || tickets === 0;
    const stage = winterStages[index];
    $('winterStartBtn').title = `Đua ${stage.name} · 1 vé`;
    if (gifts) {
      $('winterGifts').innerHTML = chests.map(chest => {
        const claimedAlready = claimed.includes(chest.target), allowed = today.active && !claimedAlready && score >= chest.target;
        return `<article class="snow-card chest">${fir}${badge('gift')}${progress(score, chest.target)}<span class="prizes">${price(chest)}</span>
          <button type="button" class="game-btn ${allowed ? 'green' : ''}" data-chest="${chest.target}" ${allowed ? '' : 'disabled'}>${claimedAlready ? 'Đã nhận' : 'Nhận quà'}</button></article>`;
      }).join('');
    } else {
      $('winterCarousel').innerHTML = [-1, 0, 1].map(offset => {
        const i = (index + offset + winterStages.length) % winterStages.length, s = winterStages[i];
        const locked = today.unlocks[i] > now;
        const label = locked ? `Mở ${s.opens}/12` : 'Đã mở';
        const detail = !offset && info;
        return `<button type="button" class="snow-card ${offset < 0 ? 'left' : offset ? 'right' : 'center'}" data-winter-step="${offset}" aria-label="${s.name}, ${label}. ${offset ? 'Xem chặng' : 'Thể lệ'}">
          ${fir}<strong>${i+1}. ${s.name}<i>i</i></strong>
          <span class="snow-art ${s.id}">${winterLandscape(s.id)}<span class="event-car"></span>${badge(s.id === 'gifts' ? 'gift' : s.id === 'flight' ? 'token' : 'flags')}
          ${locked ? badge('lock') : ''}${detail ? `<span class="stage-rule">${s.description}</span>` : ''}</span>
          <span class="snow-best">Kỷ lục ${best[s.id] || '–'} / ${s.target} điểm</span>
          <span class="stage-time">${locked ? label : routeName(s.map) + ' · ' + s.timeLimit + ' s'}</span></button>`;
      }).join('') + arrow(-1) + arrow(1);
      for (const slot of $('winterCarousel').querySelectorAll('.event-car')) slot.append(carArt(432));
    }
    $('winterHint').textContent = message || (gifts ? 'Điểm từ các lượt đua được cộng dồn để mở quà.' : !enabled ? `Chặng mở ngày ${stage.opens}/12` : !tickets ? 'Hết vé. Đổi ngọc lấy vé trong mục Nhiệm vụ.' : '1 vé / lượt · ' + stage.description);
  }
  function move(step) {
    if (gifts) return;
    if (!step) info = !info;
    else { info = false; index = (index + step + winterStages.length) % winterStages.length; }
    onSound(); showWinter();
  }
  enableSwipe($('winterCarousel'), move);
  $('winterModal').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.winterStep !== undefined) move(Number(button.dataset.winterStep));
    else if (button.id === 'winterStartBtn') onStart(winterStages[index].id);
    else if (button.id === 'giftBtn' || button.id === 'winterStagesBtn') {
      gifts = button.id === 'giftBtn'; info = false; onSound(); showWinter();
    } else if (button.dataset.chest && claimPrize(save, 'winter', Number(button.dataset.chest))) {
      onSave(); onSound(); showWinter('Đã nhận quà Giáng sinh!');
    }
  });
  $('tasksModal').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-daily')) { onStart('daily'); return; }
    if (button.dataset.claim && claimPrize(save, 'daily', button.dataset.claim)) {
      onSave(); onSound(); showTasks('Đã nhận thưởng!');
    } else if (button.dataset.exchange && exchangeGems(save, button.dataset.exchange)) {
      onSave(); onSound(); showTasks(button.dataset.exchange === 'ticket' ? 'Đã đổi 3 ngọc lấy 1 vé.' : 'Đã đổi 2 ngọc lấy 10 sơn.');
    }
  });
  // Wake once a second only while a countdown is actually visible. Ordinary
  // ticks change a text node, never the whole carousel or the car previews.
  function tick() {
    clearTimeout(timer);
    const view = visible();
    if (!view || document.hidden) return;
    const now = Date.now(), before = save.events, previousTickets = before.winter.tickets;
    const today = syncEvents(save, now);
    if (before !== save.events || previousTickets !== save.events.winter.tickets) {
      onSave();
      if (view === 'tasks') showTasks();
      else if (view === 'winter') showWinter();
      else onRefresh();
    }
    const clock = $(view === 'tasks' ? 'tasksClock' : 'dailyClock');
    if (view === 'winter') {
      const t = save.events.winter.refillAt;
      if (t) $('ticketClock').textContent = '+2 sau ' + timeLeft(t - now);
      const text = today.active ? 'Còn ' + days(today.end-now) : 'Mở sau ' + days(today.start-now);
      if ($('winterTime').textContent !== text) $('winterTime').textContent = text;
    } else if (clock) clock.textContent = timeLeft(today.midnight - now);
    timer = setTimeout(tick, 1010 - now % 1000);
  }
  document.addEventListener('visibilitychange', tick);
  return { tick, sides, updateBadge, showTasks, showWinter, move,
    openWinter(id) { index = Math.max(0, winterStages.findIndex(s => s.id === id)); gifts = false; info = false; showWinter(); } };
}
