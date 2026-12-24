export { POWERUP_DURATION_MS } from "../engine/constants.js";

export const POWERUP_TYPES = {
  golden: {
    id: "golden",
    label: "Golden Apple",
    short: "GOLD",
    color: "#ffd166",
    shape: "star",
    instant: true,
    score: 50,
  },
  speed: {
    id: "speed",
    label: "Speed Up",
    short: "SPD",
    color: "#ff6b6b",
    shape: "triangle",
    instant: false,
    score: 15,
  },
  slow: {
    id: "slow",
    label: "Slow Down",
    short: "SLO",
    color: "#4cc9f0",
    shape: "diamond",
    instant: false,
    score: 15,
  },
  ghost: {
    id: "ghost",
    label: "Ghost",
    short: "GHO",
    color: "#c77dff",
    shape: "circle",
    instant: false,
    score: 20,
  },
  shrink: {
    id: "shrink",
    label: "Shrink",
    short: "SHR",
    color: "#80ed99",
    shape: "hex",
    instant: true,
    score: 10,
  },
  magnet: {
    id: "magnet",
    label: "Magnet",
    short: "MAG",
    color: "#f72585",
    shape: "plus",
    instant: false,
    score: 20,
  },
  double: {
    id: "double",
    label: "Double Points",
    short: "x2",
    color: "#fee440",
    shape: "square",
    instant: false,
    score: 20,
  },
  shield: {
    id: "shield",
    label: "Shield",
    short: "SHD",
    color: "#90e0ef",
    shape: "shield",
    instant: true,
    score: 20,
  },
};

export const POWERUP_IDS = Object.keys(POWERUP_TYPES);

export const TIMED_POWERUPS = ["speed", "slow", "ghost", "magnet", "double"];

export function getPowerup(id) {
  return POWERUP_TYPES[id] || null;
}

export function createEmptyEffects() {
  return {
    speed: 0,
    slow: 0,
    ghost: 0,
    magnet: 0,
    double: 0,
    shield: 0,
  };
}

export function tickEffects(effects, dtMs) {
  const next = { ...effects };
  for (const key of TIMED_POWERUPS) {
    next[key] = Math.max(0, (next[key] || 0) - dtMs);
  }
  return next;
}

export function activeEffectList(effects) {
  const list = [];
  for (const key of TIMED_POWERUPS) {
    if (effects[key] > 0) {
      list.push({ id: key, remaining: effects[key], ...POWERUP_TYPES[key] });
    }
  }
  if (effects.shield > 0) {
    list.push({ id: "shield", remaining: null, charges: effects.shield, ...POWERUP_TYPES.shield });
  }
  return list;
}
