import { gameModes } from './catalog.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Equipment effects shared by the race and garage descriptions. */
export function loadoutEffects(parts = {}, upgrades = {}) {
  const cooling = clamp(Number(upgrades.cooling) || 0, 0, 8);
  const motor = { electric: 0.8, racing: 1.2, hybrid: 0.88 }[parts.engine] || 1;
  const tank = { endurance: 0.7, economy: 0.82 }[parts.tank] || 1;
  return {
    fuelDrain: motor * tank / (1 + clamp(Number(upgrades.fuel) || 0, 0, 8) * 0.16),
    nitroDrain: 26 / (1 + cooling * 0.075),
    nitroRecovery: 8 + cooling * 0.8,
    coinRadius: parts.utility === 'magnet' ? 4.8 : parts.utility === 'collector' ? 2.7 : 1.45,
    coinMultiplier: parts.utility === 'collector' ? 1.5 : 1,
    recoveries: parts.protection === 'rollcage' ? 1 : 0,
  };
}

/** Timers use simulation time, so pausing and hidden tabs consume no time. */
export function challengeProgress(run, state) {
  const challenge = gameModes.find(item => item.id === run.gameMode) || gameModes[0];
  const timed = challenge.timeLimit > 0;
  const elapsed = Math.max(0, Number(state.time) || 0);
  const value = challenge.id === 'stunt' ? run.stuntScore || 0 : state.distance || 0;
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
