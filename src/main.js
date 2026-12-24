import { createLoop } from "./engine/loop.js";
import { STATUS } from "./engine/constants.js";
import { createSession, primaryStats } from "./game/session.js";
import { MODE_LIST, getMode } from "./game/modes.js";
import { DIRS } from "./game/directions.js";
import { activeEffectList, POWERUP_DURATION_MS } from "./game/powerups.js";
import { createRenderer, createDemoSnake, stepDemoSnake } from "./render/renderer.js";
import { createParticleSystem } from "./render/particles.js";
import { THEME_LIST } from "./render/themes.js";
import { createAudio } from "./audio/synth.js";
import { createInput } from "./input/input.js";
import {
  loadSettings,
  saveSettings,
  recordScore,
  highScoreFor,
  loadScores,
  loadStats,
  saveStats,
  applyRunStats,
  evaluateAchievements,
  loadAchievements,
  ACHIEVEMENTS,
  dailyShareString,
} from "./persist/storage.js";
import { dailyStamp } from "./engine/rng.js";

const canvas = document.getElementById("board");
const wrap = document.getElementById("canvas-wrap");
const renderer = createRenderer(canvas);
const particles = createParticleSystem();
const audio = createAudio();

let settings = loadSettings();
let selectedMode = "classic";
let session = null;
let snap = null;
let demo = createDemoSnake();
let demoTick = 0;
let awaitingRemap = null;
let recorded = false;
let musicOn = false;

const els = {
  hudScore: document.getElementById("hud-score"),
  hudBest: document.getElementById("hud-best"),
  hudCombo: document.getElementById("hud-combo"),
  hudMode: document.getElementById("hud-mode"),
  hudTime: document.getElementById("hud-time"),
  hudTimeWrap: document.getElementById("hud-time-wrap"),
  hudEffects: document.getElementById("hud-effects"),
  overlayReady: document.getElementById("overlay-ready"),
  overlayPause: document.getElementById("overlay-pause"),
  overlayOver: document.getElementById("overlay-over"),
  overTitle: document.getElementById("over-title"),
  overStats: document.getElementById("over-stats"),
  overShare: document.getElementById("over-share"),
  modeGrid: document.getElementById("mode-grid"),
  scoreMode: document.getElementById("score-mode"),
  scoreList: document.getElementById("score-list"),
  lifeStats: document.getElementById("life-stats"),
  achieveList: document.getElementById("achieve-list"),
  theme: document.getElementById("set-theme"),
  music: document.getElementById("set-music"),
  sfx: document.getElementById("set-sfx"),
  mute: document.getElementById("set-mute"),
  crt: document.getElementById("set-crt"),
  motion: document.getElementById("set-motion"),
  colorblind: document.getElementById("set-colorblind"),
  dpad: document.getElementById("set-dpad"),
  remap: document.getElementById("remap"),
  muteBtn: document.getElementById("btn-mute"),
};

function reducedMotion() {
  return settings.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function persistSettings() {
  saveSettings(settings);
  audio.applySettings(settings);
  const themeClass = `theme-${settings.theme}${settings.showDpad ? "" : " hide-dpad"}`;
  document.documentElement.className = themeClass;
  document.body.className = themeClass;
  els.muteBtn.setAttribute("aria-pressed", settings.muted ? "true" : "false");
  els.muteBtn.textContent = settings.muted ? "Unmute" : "Mute";
}

function fillMenus() {
  els.modeGrid.innerHTML = "";
  els.scoreMode.innerHTML = "";
  for (const mode of MODE_LIST) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mode-card${mode.id === selectedMode ? " is-active" : ""}`;
    btn.dataset.mode = mode.id;
    btn.innerHTML = `<strong>${mode.label}</strong><span>${mode.blurb}</span>`;
    btn.addEventListener("click", () => {
      selectedMode = mode.id;
      audio.unlock();
      audio.sfx.select();
      fillMenus();
    });
    els.modeGrid.appendChild(btn);

    const opt = document.createElement("option");
    opt.value = mode.id;
    opt.textContent = mode.label;
    els.scoreMode.appendChild(opt);
  }

  els.theme.innerHTML = "";
  for (const theme of THEME_LIST) {
    const opt = document.createElement("option");
    opt.value = theme.id;
    opt.textContent = theme.label;
    els.theme.appendChild(opt);
  }
}

function renderScores() {
  const mode = els.scoreMode.value || selectedMode;
  const list = loadScores()[mode] || [];
  els.scoreList.innerHTML = list.length
    ? list.map((row) => `<li><strong>${row.score}</strong> · ${new Date(row.date).toLocaleString()}</li>`).join("")
    : "<li>No scores yet. Start a run.</li>";
}

function renderStats() {
  const stats = loadStats();
  const rows = [
    ["Games", stats.games],
    ["Food eaten", stats.food],
    ["Golden apples", stats.golden],
    ["Best length", stats.bestLength],
    ["Power-ups", stats.powerups],
    ["2P wins", stats.wins2p],
  ];
  els.lifeStats.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  const unlocked = loadAchievements();
  els.achieveList.innerHTML = ACHIEVEMENTS.map((a) => {
    const on = Boolean(unlocked[a.id]);
    return `<li class="${on ? "is-on" : ""}"><strong>${a.label}</strong> — ${a.hint}${on ? " ✓" : ""}</li>`;
  }).join("");
}

function renderRemap() {
  const labels = { up: "Up", down: "Down", left: "Left", right: "Right" };
  els.remap.innerHTML = "";
  for (const dir of Object.keys(labels)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn";
    btn.textContent = `${labels[dir]}: ${settings.keymap.p1[dir]}`;
    btn.addEventListener("click", () => {
      awaitingRemap = dir;
      btn.textContent = `${labels[dir]}: press a key`;
    });
    els.remap.appendChild(btn);
  }
}

function applySettingsToForm() {
  els.theme.value = settings.theme;
  els.music.value = String(settings.musicVolume);
  els.sfx.value = String(settings.sfxVolume);
  els.mute.checked = settings.muted;
  els.crt.checked = settings.crt;
  els.motion.checked = settings.reducedMotion;
  els.colorblind.checked = settings.colorblind;
  els.dpad.checked = settings.showDpad;
  const diff = document.querySelector(`input[name="difficulty"][value="${settings.difficulty}"]`);
  if (diff) diff.checked = true;
  renderRemap();
}

function currentDifficulty() {
  return document.querySelector('input[name="difficulty"]:checked')?.value || settings.difficulty;
}

function showScreen(name) {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.screen === name);
  });
  document.querySelectorAll(".screen").forEach((screen) => {
    const on = screen.dataset.screen === name;
    screen.classList.toggle("is-active", on);
    screen.hidden = !on;
  });
  if (name === "scores") renderScores();
  if (name === "stats") renderStats();
}

function startRun() {
  audio.unlock();
  settings.difficulty = currentDifficulty();
  persistSettings();
  const mode = getMode(selectedMode);
  session = createSession({
    mode: selectedMode,
    difficulty: settings.difficulty,
    ai: mode.ai,
  });
  if (mode.ai) session.forceStart();
  snap = session.snapshot();
  recorded = false;
  particles.clear();
  updateHud();
  if (!musicOn) {
    audio.startMusic(() => (session ? 120 / Math.max(50, session.getTickMs()) : 1));
    musicOn = true;
  }
}

function handleEvents(events, snapshot) {
  for (const ev of events) {
    if (ev.type === "eat") {
      audio.sfx[ev.kind === "golden" ? "golden" : "eat"]();
      if (ev.combo >= 3) audio.sfx.combo();
      if (!reducedMotion()) {
        const pix = renderer.cellToPixel(snapshot, ev);
        particles.burst(pix.x, pix.y, ev.kind === "golden" ? "#ffd166" : "#ff4d6d");
        particles.popup(pix.x, pix.y - 8, `+${ev.gained}`, "#ffd166");
      }
    } else if (ev.type === "powerup") {
      audio.sfx.power();
    } else if (ev.type === "death") {
      audio.sfx.die();
      if (!reducedMotion()) renderer.addShake(10);
    } else if (ev.type === "shield") {
      audio.sfx.shield();
    } else if (ev.type === "gameover") {
      finishRun(snapshot);
    }
  }
}

function finishRun(snapshot) {
  if (recorded) return;
  recorded = true;
  const stats = primaryStats(snapshot);
  const mode = snapshot.mode.id;
  recordScore(mode, { score: stats.score, date: Date.now(), length: stats.length });
  const life = applyRunStats(loadStats(), {
    ...stats,
    won2p: mode === "twoplayer" && snapshot.winner === 0,
  });
  saveStats(life);
  evaluateAchievements(
    {
      ...stats,
      mode,
      survivalInset: snapshot.survivalInset,
      won2p: mode === "twoplayer" && snapshot.winner === 0,
    },
    life,
  );
  renderStats();
  renderScores();
}

function updateHud() {
  if (!snap) return;
  const snake = snap.snakes[0];
  els.hudScore.textContent = String(snake.score.score);
  els.hudBest.textContent = String(Math.max(highScoreFor(snap.mode.id), snake.score.score));
  els.hudCombo.textContent = `x${snake.score.multiplier || 1}`;
  els.hudMode.textContent = snap.mode.label;
  const timed = snap.mode.timeAttack;
  els.hudTimeWrap.hidden = !timed;
  if (timed) els.hudTime.textContent = String(Math.ceil((snap.remainingMs || 0) / 1000));

  const effects = activeEffectList(snake.effects);
  els.hudEffects.innerHTML = effects
    .map((fx) => {
      if (fx.id === "shield") {
        return `<span class="chip">${fx.short} ${fx.label}</span>`;
      }
      const max = POWERUP_DURATION_MS[fx.id] || 1;
      const pct = Math.max(0, Math.min(100, (fx.remaining / max) * 100));
      return `<span class="chip">${fx.short} ${fx.label}<span class="bar"><i style="width:${pct}%"></i></span><b>${Math.ceil(fx.remaining / 1000)}s</b></span>`;
    })
    .join("");

  const playing = snap.status === STATUS.PLAYING || snap.status === STATUS.READY;
  const stageStart = document.getElementById("btn-start-stage");
  if (stageStart) stageStart.textContent = session ? "Restart" : "Start run";
  els.overlayReady.hidden = !(session && snap.status === STATUS.READY && !snap.mode.ai);
  els.overlayPause.hidden = snap.status !== STATUS.PAUSED;
  els.overlayOver.hidden = snap.status !== STATUS.GAMEOVER;
  wrap.parentElement.classList.toggle("is-playing", playing);

  if (snap.status === STATUS.GAMEOVER) {
    const stats = primaryStats(snap);
    if (snap.mode.twoPlayer) {
      els.overTitle.textContent = snap.winner === null ? "Draw" : `${snap.snakes[snap.winner].name} wins`;
    } else if (snap.mode.timeAttack) {
      els.overTitle.textContent = "Time!";
    } else {
      els.overTitle.textContent = "Game Over";
    }
    const seconds = (stats.elapsedMs / 1000).toFixed(1);
    els.overStats.innerHTML = [
      ["Score", stats.score],
      ["Length", stats.length],
      ["Food", stats.foodEaten],
      ["Time", `${seconds}s`],
    ]
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
      .join("");
    if (snap.mode.daily) {
      els.overShare.hidden = false;
      els.overShare.textContent = dailyShareString(dailyStamp(), stats.score);
    } else {
      els.overShare.hidden = true;
    }
  }
}

function onDir(player, dir) {
  audio.unlock();
  if (!session) startRun();
  if (!session) return;
  const mode = session.snapshot().mode;
  const target = mode.twoPlayer ? player : 0;
  if (session.queueTurn(target, dir)) audio.sfx.turn();
}

function togglePause() {
  if (!session) return;
  const status = session.snapshot().status;
  if (status === STATUS.PAUSED) session.resume();
  else session.pause();
  audio.sfx.pause();
  snap = session.snapshot();
  updateHud();
}

function toggleMute() {
  settings.muted = !settings.muted;
  persistSettings();
  applySettingsToForm();
}

const input = createInput({
  canvas,
  keymap: settings.keymap,
  onDir,
  onPause: togglePause,
  onRestart: () => startRun(),
  onMute: toggleMute,
  onAny: () => audio.unlock(),
});

document.getElementById("btn-start").addEventListener("click", startRun);
document.getElementById("btn-start-stage").addEventListener("click", startRun);
document.getElementById("btn-retry").addEventListener("click", startRun);
document.getElementById("btn-resume").addEventListener("click", togglePause);
document.getElementById("btn-menu").addEventListener("click", () => {
  session = null;
  snap = null;
  els.overlayOver.hidden = true;
  els.overlayReady.hidden = true;
  const stageStart = document.getElementById("btn-start-stage");
  if (stageStart) stageStart.textContent = "Start run";
  showScreen("play");
});
document.getElementById("btn-pause").addEventListener("click", togglePause);
els.muteBtn.addEventListener("click", toggleMute);

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    audio.sfx.select();
    showScreen(tab.dataset.screen);
  });
});

document.querySelectorAll("#dpad .pad").forEach((btn) => {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    onDir(0, DIRS[btn.dataset.dir]);
  });
});

els.scoreMode.addEventListener("change", renderScores);
els.theme.addEventListener("change", () => {
  settings.theme = els.theme.value;
  persistSettings();
});
els.music.addEventListener("input", () => {
  settings.musicVolume = Number(els.music.value);
  persistSettings();
});
els.sfx.addEventListener("input", () => {
  settings.sfxVolume = Number(els.sfx.value);
  persistSettings();
});
els.mute.addEventListener("change", () => {
  settings.muted = els.mute.checked;
  persistSettings();
});
els.crt.addEventListener("change", () => {
  settings.crt = els.crt.checked;
  persistSettings();
});
els.motion.addEventListener("change", () => {
  settings.reducedMotion = els.motion.checked;
  persistSettings();
});
els.colorblind.addEventListener("change", () => {
  settings.colorblind = els.colorblind.checked;
  persistSettings();
});
els.dpad.addEventListener("change", () => {
  settings.showDpad = els.dpad.checked;
  persistSettings();
});
document.querySelectorAll('input[name="difficulty"]').forEach((inputEl) => {
  inputEl.addEventListener("change", () => {
    settings.difficulty = currentDifficulty();
    persistSettings();
  });
});

window.addEventListener("keydown", (e) => {
  if (!awaitingRemap) return;
  e.preventDefault();
  settings.keymap.p1[awaitingRemap] = e.code;
  awaitingRemap = null;
  persistSettings();
  input.setKeymap(settings.keymap);
  renderRemap();
});

window.addEventListener("resize", () => renderer.resize());

fillMenus();
applySettingsToForm();
persistSettings();
renderScores();
renderStats();
showScreen("play");
renderer.resize();

const loop = createLoop({
  getTickMs: () => (session ? session.getTickMs() : 140),
  shouldTick: () => Boolean(session && session.snapshot().status === STATUS.PLAYING),
  tick: () => {
    if (!session) return;
    snap = session.tick();
    handleEvents(snap.events, snap);
    updateHud();
  },
  render: (alpha, dt) => {
    input.pollGamepads(Boolean(session?.snapshot().mode.twoPlayer));
    if (!session) {
      demoTick += 1;
      if (demoTick % 8 === 0) stepDemoSnake(demo);
      renderer.render(demo, {
        theme: settings.theme,
        alpha: 1,
        dt,
        crt: settings.crt,
        colorblind: settings.colorblind,
        reducedMotion: reducedMotion(),
        particles,
      });
      return;
    }
    snap = session.snapshot();
    renderer.render(snap, {
      theme: settings.theme,
      alpha,
      dt,
      crt: settings.crt,
      colorblind: settings.colorblind,
      reducedMotion: reducedMotion(),
      particles,
    });
  },
});

loop.start();
