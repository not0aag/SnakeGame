import { COMBO_WINDOW_MS } from "../engine/constants.js";

export function createScoreState() {
  return {
    score: 0,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    foodEaten: 0,
    goldenEaten: 0,
    powerupsTaken: 0,
    maxCombo: 0,
  };
}

export function tickCombo(scoreState, dtMs) {
  if (scoreState.comboTimer <= 0) {
    return { ...scoreState, combo: 0, multiplier: 1, comboTimer: 0 };
  }
  const comboTimer = Math.max(0, scoreState.comboTimer - dtMs);
  if (comboTimer === 0) {
    return { ...scoreState, combo: 0, multiplier: 1, comboTimer: 0 };
  }
  return { ...scoreState, comboTimer };
}

export function comboMultiplier(combo) {
  if (combo >= 8) return 4;
  if (combo >= 5) return 3;
  if (combo >= 3) return 2;
  return 1;
}

export function applyFoodScore(scoreState, basePoints, effects) {
  const combo = scoreState.comboTimer > 0 ? scoreState.combo + 1 : 1;
  const multiplier = comboMultiplier(combo);
  const doubled = effects?.double > 0 ? 2 : 1;
  const gained = Math.round(basePoints * multiplier * doubled);
  return {
    state: {
      ...scoreState,
      score: scoreState.score + gained,
      combo,
      comboTimer: COMBO_WINDOW_MS,
      multiplier,
      foodEaten: scoreState.foodEaten + 1,
      maxCombo: Math.max(scoreState.maxCombo, combo),
    },
    gained,
    combo,
    multiplier: multiplier * doubled,
  };
}

export function applyBonusScore(scoreState, points, effects) {
  const doubled = effects?.double > 0 ? 2 : 1;
  const gained = Math.round(points * doubled);
  return {
    state: {
      ...scoreState,
      score: scoreState.score + gained,
    },
    gained,
  };
}

export function levelFromFood(foodEaten) {
  return 1 + Math.floor(foodEaten / 5);
}
