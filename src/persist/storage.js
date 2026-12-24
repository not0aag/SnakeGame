const KEYS = {
  settings: "snake-neon-settings-v2",
  scores: "snake-neon-scores-v2",
  stats: "snake-neon-stats-v2",
  achievements: "snake-neon-achievements-v2",
};

export const DEFAULT_SETTINGS = {
  theme: "neon",
  difficulty: "classic",
  musicVolume: 0.35,
  sfxVolume: 0.7,
  muted: false,
  crt: false,
  reducedMotion: false,
  colorblind: false,
  showDpad: true,
  keymap: {
    p1: { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" },
    p2: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" },
    pause: "KeyP",
    restart: "KeyR",
    mute: "KeyM",
  },
};

export const ACHIEVEMENTS = [
  { id: "first-bite", label: "First Bite", hint: "Eat your first apple." },
  { id: "length-10", label: "Getting Longer", hint: "Reach length 10." },
  { id: "length-25", label: "Length 25", hint: "Reach length 25." },
  { id: "combo-5", label: "On a Roll", hint: "Hit a 5x combo streak." },
  { id: "golden-5", label: "Midas", hint: "Eat 5 golden apples across runs." },
  { id: "survivor", label: "Closing In", hint: "Survive 3 arena shrinks." },
  { id: "daily-win", label: "Daily Victor", hint: "Score 150+ in a Daily Challenge." },
  { id: "wrap-master", label: "Portal Hopper", hint: "Score 100 in Wrap mode." },
  { id: "duelist", label: "Duelist", hint: "Win a 2-player match." },
  { id: "power-user", label: "Power User", hint: "Collect 3 power-ups in one run." },
];

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage may be unavailable
  }
}

export function loadSettings() {
  const stored = read(KEYS.settings, DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    keymap: {
      ...DEFAULT_SETTINGS.keymap,
      ...(stored.keymap || {}),
      p1: { ...DEFAULT_SETTINGS.keymap.p1, ...(stored.keymap?.p1 || {}) },
      p2: { ...DEFAULT_SETTINGS.keymap.p2, ...(stored.keymap?.p2 || {}) },
    },
  };
}

export function saveSettings(settings) {
  write(KEYS.settings, settings);
}

export function loadScores() {
  try {
    const raw = localStorage.getItem(KEYS.scores);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveScores(scores) {
  write(KEYS.scores, scores);
}

export function recordScore(mode, entry) {
  const scores = loadScores();
  const list = Array.isArray(scores[mode]) ? scores[mode] : [];
  list.push(entry);
  list.sort((a, b) => b.score - a.score || b.date - a.date);
  scores[mode] = list.slice(0, 10);
  saveScores(scores);
  return scores[mode];
}

export function highScoreFor(mode) {
  const list = loadScores()[mode];
  return list?.[0]?.score || 0;
}

export function loadStats() {
  return read(KEYS.stats, {
    games: 0,
    food: 0,
    golden: 0,
    bestLength: 0,
    timeMs: 0,
    powerups: 0,
    wins2p: 0,
  });
}

export function saveStats(stats) {
  write(KEYS.stats, stats);
}

export function loadAchievements() {
  try {
    const raw = localStorage.getItem(KEYS.achievements);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function unlockAchievement(id) {
  const current = loadAchievements();
  if (current[id]) return false;
  current[id] = Date.now();
  write(KEYS.achievements, current);
  return true;
}

export function applyRunStats(stats, run) {
  return {
    games: stats.games + 1,
    food: stats.food + (run.foodEaten || 0),
    golden: stats.golden + (run.goldenEaten || 0),
    bestLength: Math.max(stats.bestLength, run.length || 0),
    timeMs: stats.timeMs + (run.elapsedMs || 0),
    powerups: stats.powerups + (run.powerupsTaken || 0),
    wins2p: stats.wins2p + (run.won2p ? 1 : 0),
  };
}

export function evaluateAchievements(run, stats) {
  const unlocked = [];
  const tryUnlock = (id, cond) => {
    if (cond && unlockAchievement(id)) unlocked.push(id);
  };
  tryUnlock("first-bite", (stats.food || 0) >= 1 || (run.foodEaten || 0) >= 1);
  tryUnlock("length-10", (run.length || 0) >= 10);
  tryUnlock("length-25", (run.length || 0) >= 25);
  tryUnlock("combo-5", (run.maxCombo || 0) >= 5);
  tryUnlock("golden-5", (stats.golden || 0) >= 5);
  tryUnlock("survivor", (run.survivalInset || 0) >= 3);
  tryUnlock("daily-win", run.mode === "daily" && (run.score || 0) >= 150);
  tryUnlock("wrap-master", run.mode === "wrap" && (run.score || 0) >= 100);
  tryUnlock("duelist", Boolean(run.won2p));
  tryUnlock("power-user", (run.powerupsTaken || 0) >= 3);
  return unlocked;
}

export function dailyShareString(stamp, score) {
  return `SNAKE-NEON ${stamp} ${score} pts`;
}
