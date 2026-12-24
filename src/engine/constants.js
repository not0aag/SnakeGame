export const COLS = 20;
export const ROWS = 20;

export const STATUS = {
  READY: "ready",
  PLAYING: "playing",
  PAUSED: "paused",
  GAMEOVER: "gameover",
};

export const DIFFICULTY = {
  chill: {
    id: "chill",
    label: "Chill",
    startTickMs: 150,
    minTickMs: 90,
    rampEvery: 8,
    rampMs: 3,
  },
  classic: {
    id: "classic",
    label: "Classic",
    startTickMs: 120,
    minTickMs: 62,
    rampEvery: 5,
    rampMs: 4,
  },
  insane: {
    id: "insane",
    label: "Insane",
    startTickMs: 88,
    minTickMs: 42,
    rampEvery: 3,
    rampMs: 4,
  },
};

export const POWERUP_DURATION_MS = {
  speed: 6000,
  slow: 6000,
  ghost: 5000,
  magnet: 7000,
  double: 8000,
};

export const COMBO_WINDOW_MS = 2800;
export const POWERUP_LIFETIME_MS = 9000;
export const TIME_ATTACK_MS = 60000;
export const GOLDEN_TIME_BONUS_MS = 5000;
export const SURVIVAL_SHRINK_MS = 8000;
export const INPUT_QUEUE_LIMIT = 2;
export const MIN_SNAKE_LENGTH = 3;
export const START_LENGTH = 3;
