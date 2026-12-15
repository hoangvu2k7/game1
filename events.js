// All boundaries follow the device's local calendar. A run keeps the challenge
// it started with so changing day or season cannot credit the next one.
const HOUR = 3600000;
const DAY = 24 * HOUR;
export const TICKET_LIMIT = 5;
// Keep gift tickets separate so a full refill bar never discards a gift.
export const availableTickets = events => events.winter.tickets + events.bonusTickets;
const REFILL = 4 * HOUR;
export const winterStages = [
  { id: 'gifts', name: 'Săn quà tuyết', map: 'alpine', opens: 8, target: 60, timeLimit: 90, unit: 'điểm', description: 'Nhặt 6 hộp quà trong 90 giây. Mỗi hộp được 10 điểm.' },
  { id: 'flight', name: 'Bay qua rừng', map: 'forest', opens: 15, target: 85, timeLimit: 90, unit: 'điểm', description: 'Đạt 85 điểm biểu diễn trong 90 giây. Bay xa và tiếp đất an toàn để ghi điểm.' },
  { id: 'delivery', name: 'Giao quà đêm', map: 'coast', opens: 22, target: 85, timeLimit: 75, unit: 'điểm', description: 'Đi 340 m trong 75 giây để giao quà. Mỗi 4 m được 1 điểm.' },
];
export const chests = [
  { target: 60, coins: 500, gems: 2, paint: 15 },
  { target: 180, coins: 1000, gems: 4, paint: 30 },
  { target: 400, coins: 2500, gems: 8, paint: 55 },
];
export const dailyTasks = [
  { id: 'coins', name: 'Nhặt 20 đồng xu', target: 20, coins: 150, gems: 1, paint: 5 },
  { id: 'distance', name: 'Đi tổng cộng 500 m', target: 500, coins: 250, gems: 2, paint: 10 },
  { id: 'daily', name: 'Về đích thử thách ngày', target: 1, coins: 450, gems: 5, paint: 20 },
];
const count = (v, limit = 9999999) => Number.isFinite(v) ? Math.min(limit, Math.max(0, Math.floor(v))) : 0;

export function calendar(now = Date.now()) {
  const date = new Date(now);
  const year = date.getFullYear(), month = date.getMonth(), day = date.getDate();
  const season = month === 0 && day <= 13 ? year - 1 : year;
  const start = new Date(season, 11, 8).getTime(), end = new Date(season + 1, 0, 14).getTime();
  return { day: Math.floor(Date.UTC(year, month, day) / DAY), midnight: new Date(year, month, day + 1).getTime(),
    season, start, end, active: now >= start && now < end, unlocks: winterStages.map(stage => new Date(season, 11, stage.opens).getTime()) };
}

export function dailyRace(today) {
  const routes = ['meadow', 'coast', 'forest', 'desert', 'alpine', 'canyon', 'moon', 'volcano'];
  const target = 200 + today.day % 3 * 50;
  return { id: 'daily', name: 'Thử thách ngày', map: routes[today.day % routes.length], target, unit: 'm', timeLimit: 90,
    description: `Vượt ${target} m trong 90 giây. Nhận thưởng trong mục Nhiệm vụ.`, period: today.day };
}

export function normalizeEvents(raw = {}, now = Date.now()) {
  const today = calendar(now);
  const daily = raw?.daily?.day === today.day ? raw.daily : {};
  const winter = raw?.winter?.season === today.season ? raw.winter : {};
  const events = {
    gems: count(raw?.gems, 999_999_999_999), paint: count(raw?.paint, 999_999_999_999),
    bonusTickets: count(raw?.bonusTickets, 999_999_999_999),
    daily: { day: today.day, best: count(daily.best), coins: count(daily.coins), distance: count(daily.distance),
      daily: daily.daily === 1 ? 1 : 0, claimed: dailyTasks.filter(t => Array.isArray(daily.claimed) && daily.claimed.includes(t.id)).map(t => t.id) },
    winter: { season: today.season, tickets: Number.isFinite(winter.tickets) ? count(winter.tickets, TICKET_LIMIT) : TICKET_LIMIT,
      refillAt: count(winter.refillAt, now + REFILL), score: count(winter.score, 999_999_999_999),
      best: Object.fromEntries(winterStages.map(s => [s.id, count(winter.best?.[s.id], s.target)])),
      claimed: chests.filter(c => Array.isArray(winter.claimed) && winter.claimed.includes(c.target)).map(c => c.target) },
  };
  refillTickets(events.winter, now);
  return events;
}

function refillTickets(winter, now) {
  if (winter.tickets >= TICKET_LIMIT) { winter.refillAt = 0; return; }
  if (!winter.refillAt) winter.refillAt = now + REFILL;
  if (now < winter.refillAt) return;
  const periods = 1 + Math.floor((now - winter.refillAt) / REFILL);
  winter.tickets = Math.min(TICKET_LIMIT, winter.tickets + periods * 2);
  winter.refillAt = winter.tickets < TICKET_LIMIT ? winter.refillAt + periods * REFILL : 0;
}

export function syncEvents(save, now = Date.now()) {
  const today = calendar(now);
  const events = save.events;
  if (events.daily.day !== today.day || events.winter.season !== today.season) save.events = normalizeEvents(events, now);
  else refillTickets(events.winter, now);
  return today;
}

export function enterEvent(save, id, now = Date.now()) {
  const today = syncEvents(save, now);
  if (id === 'daily') return dailyRace(today);
  const winter = save.events.winter;
  const index = winterStages.findIndex(stage => stage.id === id);
  if (index < 0 || !today.active || now < today.unlocks[index] || !availableTickets(save.events)) return null;
  if (winter.tickets) winter.tickets--;
  else save.events.bonusTickets--;
  refillTickets(winter, now);
  return { ...winterStages[index], period: today.season };
}

export function eventScore(run, state) {
  switch (run.event?.id) {
    case 'gifts': return (run.gifts || 0) * 10;
    case 'flight': return run.stuntScore;
    case 'delivery': return Math.floor(state.distance / 4);
    default: return Math.floor(state.distance);
  }
}

// Bank only the change since the last autosave, including a partial run on exit.
export function bankProgress(save, run, state, now = Date.now()) {
  if (!run || run.arena) return;
  const today = syncEvents(save, now);
  const { daily, winter } = save.events;
  const distance = Math.floor(state.distance), picked = run.coinsPicked || 0;
  if (run.day === today.day) {
    daily.distance += Math.max(0, distance - (run.bankedDistance || 0));
    daily.coins += Math.max(0, picked - (run.bankedPickups || 0));
    run.bankedDistance = distance;
    run.bankedPickups = picked;
  }
  if (!run.event) return;
  if (run.event.id === 'daily') {
    if (run.event.period !== today.day) return;
    daily.best = Math.max(daily.best, distance);
    if (run.reason === 'complete') daily.daily = 1;
  } else if (today.active && run.event.period === today.season) {
    const points = Math.min(run.event.target, eventScore(run, state));
    winter.best[run.event.id] = Math.max(winter.best[run.event.id], points);
    winter.score += Math.max(0, points - (run.bankedScore || 0));
    run.bankedScore = points;
  }
}

export function claimPrize(save, group, id, now = Date.now()) {
  const today = syncEvents(save, now);
  const daily = group === 'daily';
  if (!daily && (group !== 'winter' || !today.active)) return false;
  const reward = daily ? dailyTasks.find(t => t.id === id) : chests.find(c => c.target === id);
  const progress = save.events[group];
  if (!reward || progress.claimed.includes(id) || (daily ? progress[id] : progress.score) < reward.target) return false;
  progress.claimed.push(id);
  save.coins += reward.coins;
  save.events.gems += reward.gems;
  save.events.paint += reward.paint;
  return true;
}

export function exchangeGems(save, item, now = Date.now()) {
  const today = syncEvents(save, now);
  const { winter } = save.events;
  if (item === 'ticket' && today.active && winter.tickets < TICKET_LIMIT && save.events.gems >= 3) {
    save.events.gems -= 3;
    winter.tickets++;
    refillTickets(winter, now);
    return true;
  }
  if (item === 'paint' && save.events.gems >= 2) {
    save.events.gems -= 2;
    save.events.paint += 10;
    return true;
  }
  return false;
}
