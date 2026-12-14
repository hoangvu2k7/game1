import { gameModes, MAX_UPGRADE_LEVEL } from './catalog.js';
import { eventScore } from './events.js';
import { terrainHeight, nitroKit } from './physics.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Each 18 m section contains one arch. Keep the original fuel stops, moving
// only arches that would obscure a can. A gem fits in every 14th gap.
export function populatePickups(run, carX) {
  const ahead = carX + 110;
  if (run.spawnX >= ahead) return;
  const items = run.pickups;
  const add = (type, x, offset, value = 0) => {
    const y = terrainHeight(x, run.map, run.difficulty) + offset;
    items.push({ type, x, y, value, collected: false });
  };
  while (run.spawnX < ahead) {
    const start = run.spawnX;
    const fuel = run.nextFuel;
    const clearance = fuel - start;
    const shift = clearance < -2 || clearance > 7 ? 0 : clearance < 2.5 ? clearance + 2 : clearance - 7;
    for (let i = 0; i < 5; i++) {
      const x = start + shift + i * 1.25;
      if (run.event?.id === 'gifts' && i === 2) add('gift', x, 1.16);
      else add('coin', x, 1.45 + Math.sin(i / 4 * Math.PI) * 0.45, run.group % 5 === 4 ? 25 : 10);
    }
    if (run.group % 14 === 7) {
      const x = start + (Math.abs(clearance - 11) < 2 ? 8 : 11);
      add('gem', x, 1.55);
    }
    // Include the next section's two-metre approach in its clearance check.
    if (fuel < start + 16) {
      add('fuel', fuel, 1.2);
      run.fuelIndex++;
      run.nextFuel += 95 + Math.min(run.fuelIndex * 10, 100);
    }
    run.spawnX += 18;
    run.group++;
  }
  items.sort((a, b) => a.x - b.x);
  let expired = 0;
  while (expired < items.length && items[expired].x < carX - 60) expired++;
  if (expired) items.splice(0, expired);
}

// The HUD and the simulation share the same ordered list, even in reverse.
export function nextFuelDistance(run, x) {
  const next = run.pickups.find(item => item.type === 'fuel' && !item.collected && item.x >= x - (run.effects?.fuelRadius ?? 1.65));
  return Math.max(0, Math.round((next?.x ?? run.nextFuel) - x));
}

/** Equipment effects shared by the race and garage descriptions. */
export function loadoutEffects(parts = {}, upgrades = {}) {
  const level = key => clamp(Number(upgrades[key]) || 0, 0, MAX_UPGRADE_LEVEL);
  const cooling = level('cooling');
  const motor = { electric: 0.8, racing: 1.2, hybrid: 0.88, sprint: 1.3 }[parts.engine] || 1;
  const tank = { endurance: 0.7, economy: 0.82 }[parts.tank] || 1;
  const coinRadius = { magnet: 4.8, collector: 2.7, radar: 3 }[parts.utility] || 1.45;
  const kit = nitroKit(parts.boost);
  return {
    fuelDrain: motor * tank / (1 + level('fuel') * 0.16),
    reserveFuel: parts.tank === 'reserve' ? 35 : 0,
    hasNitro: !!kit,
    nitroDrain: (kit || nitroKit('nitro')).drain / (1 + cooling * 0.075),
    nitroRecovery: 8 + cooling * 0.8,
    coinRadius: coinRadius + level('pickup') * 0.2,
    fuelRadius: 1.65 + level('siphon') * 0.25,
    gemRadius: parts.utility === 'radar' ? 5 : 1.65,
    coinMultiplier: parts.utility === 'collector' ? 1.5 : 1,
    recoveries: parts.protection === 'rollcage' ? 1 : 0,
  };
}

// Holding both controls after depletion must not alternate between tiny
// boosts and refills on consecutive physics steps. Release either to recharge.
export function advanceNitro(racer, requested, dt) {
  if (!requested) {
    racer.nitro = Math.min(100, racer.nitro + dt * racer.effects.nitroRecovery);
    return false;
  }
  if (racer.nitro <= 0) return false;
  racer.nitro = Math.max(0, racer.nitro - dt * racer.effects.nitroDrain);
  return true;
}

/** Timers use simulation time, so pausing and hidden tabs consume no time. */
export function challengeProgress(run, state) {
  const challenge = run.event || gameModes.find(item => item.id === run.gameMode) || gameModes[0];
  const timed = challenge.timeLimit > 0;
  const elapsed = Math.max(0, Number(state.time) || 0);
  const value = run.event ? eventScore(run, state) : challenge.id === 'stunt' ? run.stuntScore || 0 : state.distance || 0;
  const complete = timed && !state.crashed && elapsed <= challenge.timeLimit + 1e-7 && value >= challenge.target;
  return { challenge, value, elapsed, complete,
    remaining: timed ? Math.max(0, challenge.timeLimit - elapsed) : null,
    fraction: timed ? clamp(value / challenge.target, 0, 1) : 0,
    expired: timed && elapsed >= challenge.timeLimit && !complete,
  };
}

/** A cage rescues one stationary rollover, preserving race time and distance. */
export function recoverRollover(physics, run) {
  const old = physics.state;
  if (!old.crashed || old.crashReason !== 'rollover' || !(run.recoveries > 0)) return false;
  const preserved = { time: old.time, startX: old.startX, distance: old.distance,
    totalAirtime: old.totalAirtime, landingId: old.landingId };
  const state = physics.reset({ x: old.x });
  Object.assign(state, preserved);
  run.recoveries--;
  run.airborne = false;
  run.lastLandingId = state.landingId;
  return true;
}
