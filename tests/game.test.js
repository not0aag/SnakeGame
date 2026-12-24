import { describe, expect, it } from "vitest";
import { createSession, foodOnSnake } from "../src/game/session.js";
import { DIRS } from "../src/game/directions.js";
import { STATUS } from "../src/engine/constants.js";
import { resolveHead } from "../src/game/collision.js";
import { collectOccupied, isValidFoodCell, spawnOnFreeCell } from "../src/game/food.js";
import { mulberry32 } from "../src/engine/rng.js";
import { applyFoodScore, createScoreState, comboMultiplier, tickCombo } from "../src/game/scoring.js";
import { createEmptyEffects, tickEffects } from "../src/game/powerups.js";
import { chooseAiMove, findPathToFood, pathIsWalkable } from "../src/ai/autopilot.js";

function started(mode = "classic", extra = {}) {
  const session = createSession({ mode, seed: 42, difficulty: "classic", ...extra });
  session.queueTurn(0, DIRS.right);
  return session;
}

describe("original bug fixes", () => {
  it("does not move until the first input", () => {
    const session = createSession({ mode: "classic", seed: 1 });
    const before = session.snapshot();
    expect(before.status).toBe(STATUS.READY);
    expect(before.snakes[0].started).toBe(false);
    session.tick();
    const after = session.snapshot();
    expect(after.snakes[0].body[0]).toEqual(before.snakes[0].body[0]);
  });

  it("treats the right and bottom edges as walls", () => {
    expect(resolveHead({ x: 20, y: 5, cols: 20, rows: 20, wrap: false }).hitWall).toBe(true);
    expect(resolveHead({ x: 5, y: 20, cols: 20, rows: 20, wrap: false }).hitWall).toBe(true);
    expect(resolveHead({ x: 19, y: 19, cols: 20, rows: 20, wrap: false }).hitWall).toBe(false);
    expect(resolveHead({ x: -1, y: 0, cols: 20, rows: 20, wrap: false }).hitWall).toBe(true);
  });

  it("kills the snake when the head steps onto the last valid cell plus one", () => {
    const session = started("classic");
    const state = session._state;
    state.snakes[0].body = [
      { x: 19, y: 4 },
      { x: 18, y: 4 },
      { x: 17, y: 4 },
    ];
    state.snakes[0].dir = DIRS.right;
    state.foods = [{ x: 0, y: 0, kind: "apple", value: 10 }];
    session.tick();
    const snap = session.snapshot();
    expect(snap.snakes[0].alive).toBe(false);
    expect(snap.status).toBe(STATUS.GAMEOVER);
  });

  it("never spawns food on the snake", () => {
    const session = createSession({ mode: "classic", seed: 7 });
    for (let i = 0; i < 40; i += 1) {
      const snap = session.snapshot();
      expect(foodOnSnake(snap)).toBe(false);
      session.queueTurn(0, i % 2 === 0 ? DIRS.right : DIRS.down);
      if (snap.status === STATUS.READY) session.queueTurn(0, DIRS.right);
      session._state.status = STATUS.PLAYING;
      session._state.snakes[0].started = true;
      session.tick();
      if (session.snapshot().status === STATUS.GAMEOVER) break;
    }
    expect(foodOnSnake(session.snapshot())).toBe(false);
  });
});

describe("food placement", () => {
  it("only chooses free cells", () => {
    const occupied = collectOccupied({
      snakes: [{ alive: true, body: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }],
      obstacles: [{ x: 2, y: 0 }],
      foods: [],
      powerups: [],
      hazards: [],
    });
    const rng = mulberry32(3);
    for (let i = 0; i < 30; i += 1) {
      const cell = spawnOnFreeCell(rng, 4, 4, occupied);
      expect(isValidFoodCell(cell, 4, 4, occupied)).toBe(true);
    }
  });
});

describe("input buffering and reversal", () => {
  it("rejects an immediate 180-degree reverse", () => {
    const session = started("classic");
    expect(session.queueTurn(0, DIRS.left)).toBe(false);
  });

  it("buffers up to two turns and applies them on later ticks", () => {
    const session = started("classic");
    expect(session.queueTurn(0, DIRS.up)).toBe(true);
    expect(session.queueTurn(0, DIRS.left)).toBe(true);
    expect(session.queueTurn(0, DIRS.down)).toBe(false);
    session.tick();
    expect(session.snapshot().snakes[0].dir.name).toBe("up");
    session.tick();
    expect(session.snapshot().snakes[0].dir.name).toBe("left");
  });
});

describe("growth, wrap, and scoring", () => {
  it("grows when eating food", () => {
    const session = started("classic");
    const state = session._state;
    const head = state.snakes[0].body[0];
    state.foods = [{ x: head.x + 1, y: head.y, kind: "apple", value: 10 }];
    const len = state.snakes[0].body.length;
    session.tick();
    expect(session.snapshot().snakes[0].body.length).toBe(len + 1);
    expect(session.snapshot().snakes[0].score.score).toBeGreaterThan(0);
  });

  it("wraps across edges in wrap mode", () => {
    const session = started("wrap");
    const state = session._state;
    state.snakes[0].body = [
      { x: 19, y: 8 },
      { x: 18, y: 8 },
      { x: 17, y: 8 },
    ];
    state.snakes[0].dir = DIRS.right;
    state.foods = [{ x: 3, y: 3, kind: "apple", value: 10 }];
    session.tick();
    const snap = session.snapshot();
    expect(snap.snakes[0].alive).toBe(true);
    expect(snap.snakes[0].body[0]).toEqual({ x: 0, y: 8 });
  });

  it("raises combo multipliers inside the window", () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(5)).toBe(3);
    let score = createScoreState();
    score = applyFoodScore(score, 10, {}).state;
    score = applyFoodScore(score, 10, {}).state;
    score = applyFoodScore(score, 10, {}).state;
    expect(score.combo).toBe(3);
    expect(score.multiplier).toBe(2);
    score = tickCombo(score, 5000);
    expect(score.combo).toBe(0);
  });
});

describe("power-up timers", () => {
  it("counts timed effects down to zero", () => {
    const effects = createEmptyEffects();
    effects.ghost = 1000;
    effects.magnet = 400;
    const next = tickEffects(effects, 400);
    expect(next.ghost).toBe(600);
    expect(next.magnet).toBe(0);
  });

  it("applies a collected power-up", () => {
    const session = started("classic");
    const state = session._state;
    const head = state.snakes[0].body[0];
    state.foods = [{ x: 0, y: 0, kind: "apple", value: 10 }];
    state.powerups = [{ x: head.x + 1, y: head.y, type: "ghost", ttl: 5000 }];
    session.tick();
    expect(session.snapshot().snakes[0].effects.ghost).toBeGreaterThan(0);
  });
});

describe("modes", () => {
  it("starts time attack with a countdown and golden food", () => {
    const session = createSession({ mode: "timeattack", seed: 9 });
    const snap = session.snapshot();
    expect(snap.remainingMs).toBe(60000);
    expect(snap.foods.some((f) => f.kind === "golden")).toBe(true);
  });

  it("creates two snakes in 2-player mode", () => {
    const session = createSession({ mode: "twoplayer", seed: 9 });
    expect(session.snapshot().snakes).toHaveLength(2);
  });

  it("places obstacles in daily mode from a date seed", () => {
    const a = createSession({ mode: "daily", now: new Date(Date.UTC(2026, 11, 24)) });
    const b = createSession({ mode: "daily", now: new Date(Date.UTC(2026, 11, 24)) });
    expect(a.snapshot().obstacles).toEqual(b.snapshot().obstacles);
    expect(a.snapshot().seed).toBe(b.snapshot().seed);
  });

  it("does not kill in zen mode", () => {
    const session = started("zen");
    const state = session._state;
    state.snakes[0].body = [
      { x: 19, y: 4 },
      { x: 18, y: 4 },
      { x: 17, y: 4 },
    ];
    state.snakes[0].dir = DIRS.right;
    session.tick();
    expect(session.snapshot().snakes[0].alive).toBe(true);
    expect(session.snapshot().snakes[0].body[0].x).toBe(0);
  });
});

describe("AI autopilot", () => {
  it("finds a walkable path toward food", () => {
    const session = createSession({ mode: "aidemo", seed: 11 });
    session.forceStart();
    const snap = session.snapshot();
    const path = findPathToFood(snap, 0);
    expect(path).toBeTruthy();
    expect(pathIsWalkable(path, snap)).toBe(true);
  });

  it("survives the opening and seeks food", () => {
    const session = createSession({ mode: "aidemo", seed: 11 });
    session.forceStart();
    const start = session.snapshot().snakes[0].body[0];
    for (let i = 0; i < 25; i += 1) {
      session.tick();
      if (session.snapshot().status === STATUS.GAMEOVER) break;
    }
    const snap = session.snapshot();
    expect(snap.snakes[0].alive).toBe(true);
    const moved = snap.snakes[0].body[0];
    expect(moved.x !== start.x || moved.y !== start.y || snap.snakes[0].score.foodEaten > 0).toBe(true);
    const move = chooseAiMove(snap, 0);
    expect(move).toBeTruthy();
  });
});
