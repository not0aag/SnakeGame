import {
  COLS,
  ROWS,
  STATUS,
  DIFFICULTY,
  POWERUP_DURATION_MS,
  POWERUP_LIFETIME_MS,
  TIME_ATTACK_MS,
  GOLDEN_TIME_BONUS_MS,
  SURVIVAL_SHRINK_MS,
  INPUT_QUEUE_LIMIT,
  MIN_SNAKE_LENGTH,
  START_LENGTH,
} from "../engine/constants.js";
import { mulberry32, dailySeed, randomSeed } from "../engine/rng.js";
import { DIRS, isOpposite, cloneDir } from "./directions.js";
import { cellKey, cloneCell, cellsEqual } from "./grid.js";
import { getMode } from "./modes.js";
import { collectOccupied, spawnOnFreeCell, createFood } from "./food.js";
import { generateObstacles, survivalHazards, maxSurvivalInset } from "./obstacles.js";
import { resolveHead, hitsSelf, hitsCells, hitsOtherSnake } from "./collision.js";
import {
  POWERUP_IDS,
  POWERUP_TYPES,
  createEmptyEffects,
  tickEffects,
} from "./powerups.js";
import {
  createScoreState,
  tickCombo,
  applyFoodScore,
  applyBonusScore,
  levelFromFood,
} from "./scoring.js";
import { chooseAiMove } from "../ai/autopilot.js";

function makeSnake({ id, body, dir, color, name }) {
  return {
    id,
    name,
    color,
    body: body.map(cloneCell),
    prevBody: body.map(cloneCell),
    dir: cloneDir(dir),
    queued: [],
    grow: 0,
    alive: true,
    started: false,
    effects: createEmptyEffects(),
    score: createScoreState(),
    cause: null,
  };
}

function startingBodies(mode, cols, rows) {
  const midY = Math.floor(rows / 2);
  if (mode.twoPlayer) {
    return [
      {
        id: 0,
        name: "P1",
        color: "p1",
        dir: DIRS.right,
        body: [
          { x: 4, y: midY - 3 },
          { x: 3, y: midY - 3 },
          { x: 2, y: midY - 3 },
        ],
      },
      {
        id: 1,
        name: "P2",
        color: "p2",
        dir: DIRS.left,
        body: [
          { x: cols - 5, y: midY + 3 },
          { x: cols - 4, y: midY + 3 },
          { x: cols - 3, y: midY + 3 },
        ],
      },
    ];
  }
  const cx = Math.floor(cols / 2);
  const cy = Math.floor(rows / 2);
  const body = [];
  for (let i = 0; i < START_LENGTH; i += 1) {
    body.push({ x: cx - i, y: cy });
  }
  return [{ id: 0, name: "P1", color: "p1", dir: DIRS.right, body }];
}

function reservedKeys(snakes) {
  const keys = [];
  for (const snake of snakes) {
    for (const part of snake.body) keys.push(cellKey(part.x, part.y));
    // keep a runway in front of each head
    const head = snake.body[0];
    for (let i = 1; i <= 3; i += 1) {
      keys.push(cellKey(head.x + snake.dir.x * i, head.y + snake.dir.y * i));
    }
  }
  return keys;
}

export function createSession(options = {}) {
  const mode = getMode(options.mode);
  const difficulty = DIFFICULTY[options.difficulty] || DIFFICULTY.classic;
  const cols = options.cols || COLS;
  const rows = options.rows || ROWS;
  const seed = mode.daily ? dailySeed(options.now || new Date()) : options.seed ?? randomSeed();
  const rng = mulberry32(seed);

  const snakes = startingBodies(mode, cols, rows).map(makeSnake);
  let obstacles = [];
  if (mode.obstacles) {
    obstacles = generateObstacles({
      rng,
      cols,
      rows,
      reserved: reservedKeys(snakes),
      count: mode.daily ? 18 : 10,
    });
  }

  const state = {
    mode,
    difficulty,
    cols,
    rows,
    seed,
    rng,
    snakes,
    foods: [],
    powerups: [],
    obstacles,
    hazards: [],
    status: STATUS.READY,
    tickMs: difficulty.startTickMs,
    elapsedMs: 0,
    remainingMs: mode.timeAttack ? TIME_ATTACK_MS : null,
    survivalInset: 0,
    survivalTimer: SURVIVAL_SHRINK_MS,
    events: [],
    winner: null,
    level: 1,
    ai: Boolean(mode.ai || options.ai),
  };

  spawnFood("apple");
  if (mode.timeAttack) spawnFood("golden");

  function occupied(extra = []) {
    return collectOccupied({
      snakes: state.snakes,
      obstacles: state.obstacles,
      foods: state.foods,
      powerups: state.powerups,
      hazards: [...state.hazards, ...extra],
    });
  }

  function spawnFood(kind) {
    const cell = spawnOnFreeCell(state.rng, cols, rows, occupied());
    if (!cell) return null;
    const food = createFood(cell, kind);
    state.foods.push(food);
    return food;
  }

  function spawnPowerup() {
    if (!mode.powerups) return;
    if (state.powerups.length >= 1) return;
    if (state.rng() > 0.38) return;
    const cell = spawnOnFreeCell(state.rng, cols, rows, occupied());
    if (!cell) return;
    const id = POWERUP_IDS[Math.floor(state.rng() * POWERUP_IDS.length)];
    state.powerups.push({
      x: cell.x,
      y: cell.y,
      type: id,
      ttl: POWERUP_LIFETIME_MS,
    });
    state.events.push({ type: "powerup-spawn", powerup: id, x: cell.x, y: cell.y });
  }

  function currentTickMs() {
    let ms = state.tickMs;
    const p1 = state.snakes[0];
    if (p1.effects.speed > 0) ms *= 0.72;
    if (p1.effects.slow > 0) ms *= 1.38;
    if (state.snakes[1]?.effects.speed > 0) ms *= 0.86;
    if (state.snakes[1]?.effects.slow > 0) ms *= 1.12;
    return Math.max(difficulty.minTickMs * 0.7, ms);
  }

  function refreshSpeed() {
    const eaten = state.snakes.reduce((sum, s) => sum + s.score.foodEaten, 0);
    const steps = Math.floor(eaten / difficulty.rampEvery);
    state.tickMs = Math.max(difficulty.minTickMs, difficulty.startTickMs - steps * difficulty.rampMs);
    state.level = levelFromFood(eaten);
  }

  function queueTurn(playerIndex, dir) {
    const snake = state.snakes[playerIndex];
    if (!snake || !snake.alive) return false;
    if (state.status === STATUS.GAMEOVER || state.status === STATUS.PAUSED) return false;
    if (!dir) return false;

    if (state.status === STATUS.READY) state.status = STATUS.PLAYING;

    const last = snake.queued.length ? snake.queued[snake.queued.length - 1] : snake.dir;
    if (!snake.started) {
      snake.dir = cloneDir(dir);
      snake.started = true;
      snake.queued = [];
      state.events.push({ type: "start", player: playerIndex });
      return true;
    }
    if (isOpposite(dir, last) || (dir.x === last.x && dir.y === last.y)) return false;
    if (snake.queued.length >= INPUT_QUEUE_LIMIT) return false;
    snake.queued.push(cloneDir(dir));
    return true;
  }

  function applyQueued(snake) {
    if (!snake.queued.length) return;
    const next = snake.queued.shift();
    if (!isOpposite(next, snake.dir)) snake.dir = next;
  }

  function killSnake(snake, cause) {
    if (!snake.alive) return;
    if (snake.effects.shield > 0 && cause !== "timeout") {
      snake.effects.shield = 0;
      state.events.push({ type: "shield", player: snake.id, cause });
      return "shield";
    }
    if (mode.zen) return "zen";
    snake.alive = false;
    snake.cause = cause;
    state.events.push({ type: "death", player: snake.id, cause });
    return "dead";
  }

  function eatAt(snake, head) {
    const foodIndex = state.foods.findIndex((f) => f.x === head.x && f.y === head.y);
    if (foodIndex >= 0) {
      const food = state.foods[foodIndex];
      state.foods.splice(foodIndex, 1);
      if (food.kind === "golden") {
        const bonus = applyBonusScore(snake.score, 50, snake.effects);
        snake.score = bonus.state;
        snake.score.goldenEaten += 1;
        snake.score.foodEaten += 1;
        if (mode.timeAttack) {
          state.remainingMs += GOLDEN_TIME_BONUS_MS;
        }
        state.events.push({
          type: "eat",
          player: snake.id,
          kind: "golden",
          gained: bonus.gained,
          x: head.x,
          y: head.y,
        });
      } else {
        const result = applyFoodScore(snake.score, food.value, snake.effects);
        snake.score = result.state;
        state.events.push({
          type: "eat",
          player: snake.id,
          kind: "apple",
          gained: result.gained,
          combo: result.combo,
          multiplier: result.multiplier,
          x: head.x,
          y: head.y,
        });
      }
      spawnFood(food.kind === "golden" ? "golden" : "apple");
      if (mode.timeAttack && !state.foods.some((f) => f.kind === "golden") && state.rng() < 0.45) {
        spawnFood("golden");
      }
      spawnPowerup();
      refreshSpeed();
      maybeRebuildObstacles();
    }

    const pIndex = state.powerups.findIndex((p) => p.x === head.x && p.y === head.y);
    if (pIndex >= 0) {
      const item = state.powerups[pIndex];
      state.powerups.splice(pIndex, 1);
      applyPowerup(snake, item.type);
    }
  }

  function applyPowerup(snake, type) {
    const def = POWERUP_TYPES[type];
    snake.score.powerupsTaken += 1;
    if (type === "golden") {
      const bonus = applyBonusScore(snake.score, def.score, snake.effects);
      snake.score = bonus.state;
      snake.score.goldenEaten += 1;
    } else if (type === "shrink") {
      const nextLen = Math.max(MIN_SNAKE_LENGTH, snake.body.length - 3);
      snake.body = snake.body.slice(0, nextLen);
      snake.grow = 0;
      const bonus = applyBonusScore(snake.score, def.score, snake.effects);
      snake.score = bonus.state;
    } else if (type === "shield") {
      snake.effects.shield = 1;
      const bonus = applyBonusScore(snake.score, def.score, snake.effects);
      snake.score = bonus.state;
    } else {
      snake.effects[type] = POWERUP_DURATION_MS[type];
      const bonus = applyBonusScore(snake.score, def.score, snake.effects);
      snake.score = bonus.state;
    }
    state.events.push({ type: "powerup", player: snake.id, powerup: type });
  }

  function maybeRebuildObstacles() {
    if (!mode.obstacles || mode.daily) return;
    const eaten = state.snakes[0].score.foodEaten;
    if (eaten > 0 && eaten % 5 === 0) {
      state.obstacles = generateObstacles({
        rng: state.rng,
        cols,
        rows,
        reserved: reservedKeys(state.snakes),
        count: 10 + Math.min(16, eaten),
      });
      state.events.push({ type: "level", level: state.level });
    }
  }

  function magnetPull() {
    for (const snake of state.snakes) {
      if (!snake.alive || snake.effects.magnet <= 0) continue;
      const head = snake.body[0];
      for (const food of state.foods) {
        const dx = Math.sign(head.x - food.x);
        const dy = Math.sign(head.y - food.y);
        const tryCells = [];
        if (Math.abs(head.x - food.x) >= Math.abs(head.y - food.y)) {
          if (dx) tryCells.push({ x: food.x + dx, y: food.y });
          if (dy) tryCells.push({ x: food.x, y: food.y + dy });
        } else {
          if (dy) tryCells.push({ x: food.x, y: food.y + dy });
          if (dx) tryCells.push({ x: food.x + dx, y: food.y });
        }
        const occ = occupied();
        occ.delete(cellKey(food.x, food.y));
        for (const cell of tryCells) {
          if (cell.x < 0 || cell.y < 0 || cell.x >= cols || cell.y >= rows) continue;
          if (occ.has(cellKey(cell.x, cell.y))) continue;
          food.x = cell.x;
          food.y = cell.y;
          break;
        }
      }
    }
  }

  function planAi() {
    if (!state.ai) return;
    const snake = state.snakes[0];
    if (!snake.alive) return;
    const move = chooseAiMove(state, 0);
    if (move) queueTurn(0, move);
  }

  function stepSnake(snake, pendingHeads) {
    snake.prevBody = snake.body.map(cloneCell);
    if (!snake.alive) return;
    if (!snake.started && !state.ai) return;
    if (state.ai && !snake.started) {
      snake.started = true;
      state.status = STATUS.PLAYING;
    }

    applyQueued(snake);
    const rawX = snake.body[0].x + snake.dir.x;
    const rawY = snake.body[0].y + snake.dir.y;
    const resolved = resolveHead({
      x: rawX,
      y: rawY,
      cols,
      rows,
      wrap: mode.wrap || snake.effects.ghost > 0,
    });

    let head = { x: resolved.x, y: resolved.y };
    const eating = state.foods.some((f) => f.x === head.x && f.y === head.y);
    const growing = snake.grow > 0 || eating;

    const ghost = snake.effects.ghost > 0 || mode.zen;
    let lethal = null;

    if (resolved.hitWall && mode.wallsKill && snake.effects.ghost <= 0) {
      lethal = "wall";
    } else if (!ghost && hitsSelf(head, snake.body, growing)) {
      lethal = "self";
    } else if (hitsCells(head, state.obstacles) && snake.effects.ghost <= 0) {
      lethal = "obstacle";
    } else if (hitsCells(head, state.hazards)) {
      lethal = "hazard";
    } else {
      for (let i = 0; i < state.snakes.length; i += 1) {
        const other = state.snakes[i];
        if (other.id === snake.id) continue;
        const otherHead = pendingHeads[other.id];
        if (otherHead && otherHead.x === head.x && otherHead.y === head.y) {
          lethal = "headon";
          break;
        }
        const otherWillGrow =
          other.grow > 0 || state.foods.some((f) => otherHead && f.x === otherHead.x && f.y === otherHead.y);
        if (hitsOtherSnake(head, other, otherWillGrow)) {
          lethal = "opponent";
          break;
        }
      }
    }

    pendingHeads[snake.id] = head;

    if (lethal) {
      const result = killSnake(snake, lethal);
      if (result === "shield") {
        // stay put this tick
        snake.prevBody = snake.body.map(cloneCell);
        return;
      }
      if (result === "dead") return;
      // zen: bounce by skipping the move into a lethal self cell
      if (lethal === "self" || lethal === "wall" || lethal === "obstacle" || lethal === "hazard") {
        return;
      }
    }

    const newBody = [head, ...snake.body.map(cloneCell)];
    if (eating) {
      // Grow immediately so length and collision match the bite.
    } else if (snake.grow > 0) {
      snake.grow -= 1;
    } else {
      newBody.pop();
    }
    snake.body = newBody;
    eatAt(snake, head);
  }

  function checkEnd() {
    const alive = state.snakes.filter((s) => s.alive);
    if (mode.timeAttack && state.remainingMs <= 0) {
      state.status = STATUS.GAMEOVER;
      state.events.push({ type: "gameover", reason: "time" });
      return;
    }
    if (mode.twoPlayer) {
      if (alive.length <= 1) {
        state.status = STATUS.GAMEOVER;
        state.winner = alive.length === 1 ? alive[0].id : null;
        state.events.push({ type: "gameover", reason: "duel", winner: state.winner });
      }
      return;
    }
    if (!alive.length) {
      state.status = STATUS.GAMEOVER;
      state.events.push({ type: "gameover", reason: state.snakes[0].cause || "dead" });
    }
  }

  function tick(dtMs = currentTickMs()) {
    state.events = [];
    if (state.status !== STATUS.PLAYING) return snapshot();

    planAi();

    const anyStarted = state.snakes.some((s) => s.started) || state.ai;
    if (!anyStarted) return snapshot();

    state.elapsedMs += dtMs;
    if (mode.timeAttack) state.remainingMs = Math.max(0, state.remainingMs - dtMs);

    for (const snake of state.snakes) {
      snake.effects = tickEffects(snake.effects, dtMs);
      snake.score = tickCombo(snake.score, dtMs);
    }

    for (const p of state.powerups) p.ttl -= dtMs;
    state.powerups = state.powerups.filter((p) => p.ttl > 0);

    if (mode.survival) {
      state.survivalTimer -= dtMs;
      if (state.survivalTimer <= 0) {
        const maxInset = maxSurvivalInset(cols, rows);
        if (state.survivalInset < maxInset) {
          state.survivalInset += 1;
          state.hazards = survivalHazards(cols, rows, state.survivalInset);
          state.events.push({ type: "shrink-arena", inset: state.survivalInset });
        }
        state.survivalTimer = SURVIVAL_SHRINK_MS;
      }
    }

    magnetPull();

    const pendingHeads = {};
    // compute intended heads first for head-on detection
    for (const snake of state.snakes) {
      if (!snake.alive || (!snake.started && !state.ai)) continue;
      const dir = snake.queued.length ? snake.queued[0] : snake.dir;
      const resolved = resolveHead({
        x: snake.body[0].x + dir.x,
        y: snake.body[0].y + dir.y,
        cols,
        rows,
        wrap: mode.wrap || snake.effects.ghost > 0,
      });
      pendingHeads[snake.id] = { x: resolved.x, y: resolved.y };
    }

    for (const snake of state.snakes) {
      stepSnake(snake, pendingHeads);
    }

    checkEnd();
    return snapshot();
  }

  function pause() {
    if (state.status === STATUS.PLAYING || state.status === STATUS.READY) {
      state.status = STATUS.PAUSED;
      return true;
    }
    return false;
  }

  function resume() {
    if (state.status === STATUS.PAUSED) {
      const started = state.snakes.some((s) => s.started) || state.ai;
      state.status = started ? STATUS.PLAYING : STATUS.READY;
      return true;
    }
    return false;
  }

  function snapshot() {
    return {
      mode: state.mode,
      difficulty: state.difficulty,
      cols,
      rows,
      seed,
      snakes: state.snakes.map((s) => ({
        ...s,
        body: s.body.map(cloneCell),
        prevBody: s.prevBody.map(cloneCell),
        queued: s.queued.map(cloneDir),
        effects: { ...s.effects },
        score: { ...s.score },
        dir: cloneDir(s.dir),
      })),
      foods: state.foods.map((f) => ({ ...f })),
      powerups: state.powerups.map((p) => ({ ...p })),
      obstacles: state.obstacles.map(cloneCell),
      hazards: state.hazards.map(cloneCell),
      status: state.status,
      tickMs: currentTickMs(),
      elapsedMs: state.elapsedMs,
      remainingMs: state.remainingMs,
      survivalInset: state.survivalInset,
      events: state.events.slice(),
      winner: state.winner,
      level: state.level,
      ai: state.ai,
    };
  }

  function forceStart() {
    if (state.status === STATUS.READY) {
      state.status = STATUS.PLAYING;
      if (state.ai) state.snakes[0].started = true;
    }
  }

  return {
    queueTurn,
    tick,
    pause,
    resume,
    snapshot,
    forceStart,
    getTickMs: currentTickMs,
    _state: state,
  };
}

export function totalScore(snapshot) {
  return snapshot.snakes.reduce((sum, s) => sum + s.score.score, 0);
}

export function primaryStats(snapshot) {
  const snake = snapshot.snakes[0];
  return {
    score: snake.score.score,
    length: snake.body.length,
    foodEaten: snake.score.foodEaten,
    goldenEaten: snake.score.goldenEaten,
    powerupsTaken: snake.score.powerupsTaken,
    maxCombo: snake.score.maxCombo,
    elapsedMs: snapshot.elapsedMs,
    winner: snapshot.winner,
    mode: snapshot.mode.id,
  };
}

export function foodOnSnake(snapshot) {
  for (const food of snapshot.foods) {
    for (const snake of snapshot.snakes) {
      if (snake.body.some((part) => cellsEqual(part, food))) return true;
    }
  }
  return false;
}
