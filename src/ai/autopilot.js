import { DIRS, DIR_LIST } from "../game/directions.js";
import { cellKey, neighbors, wrapPos } from "../game/grid.js";
import { resolveHead } from "../game/collision.js";

function cloneBodies(snakes) {
  return snakes.map((s) => ({
    ...s,
    body: s.body.map((c) => ({ x: c.x, y: c.y })),
  }));
}

function blockedSet(state, snakeIndex, ignoreTail = true) {
  const blocked = new Set();
  for (const o of state.obstacles) blocked.add(cellKey(o.x, o.y));
  for (const h of state.hazards) blocked.add(cellKey(h.x, h.y));
  state.snakes.forEach((snake, idx) => {
    if (!snake.alive) return;
    const body = snake.body;
    const last = ignoreTail && idx === snakeIndex ? body.length - 1 : body.length;
    const start = idx === snakeIndex ? 0 : 0;
    for (let i = start; i < last; i += 1) {
      if (idx === snakeIndex && i === 0) continue;
      blocked.add(cellKey(body[i].x, body[i].y));
    }
    if (idx !== snakeIndex) {
      for (const part of body) blocked.add(cellKey(part.x, part.y));
    }
  });
  return blocked;
}

function bfs(start, goal, blocked, cols, rows, wrap) {
  const key = (c) => cellKey(c.x, c.y);
  const queue = [start];
  const prev = new Map();
  prev.set(key(start), null);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) {
      const path = [];
      let node = cur;
      while (node) {
        path.push(node);
        node = prev.get(key(node));
      }
      path.reverse();
      return path;
    }
    for (const n of neighbors(cur.x, cur.y, cols, rows, wrap)) {
      const nk = key(n);
      if (prev.has(nk)) continue;
      if (blocked.has(nk) && !(n.x === goal.x && n.y === goal.y)) continue;
      prev.set(nk, cur);
      queue.push({ x: n.x, y: n.y });
    }
  }
  return null;
}

function simulatePath(snake, path, growOnLast) {
  const body = snake.body.map((c) => ({ x: c.x, y: c.y }));
  for (let i = 1; i < path.length; i += 1) {
    body.unshift({ x: path[i].x, y: path[i].y });
    const isLast = i === path.length - 1;
    if (!(isLast && growOnLast)) body.pop();
  }
  return body;
}

function canReachTail(body, state) {
  if (body.length < 2) return true;
  const head = body[0];
  const tail = body[body.length - 1];
  const blocked = new Set();
  for (const o of state.obstacles) blocked.add(cellKey(o.x, o.y));
  for (const h of state.hazards) blocked.add(cellKey(h.x, h.y));
  for (let i = 1; i < body.length - 1; i += 1) blocked.add(cellKey(body[i].x, body[i].y));
  const wrap = state.mode.wrap;
  const path = bfs(head, tail, blocked, state.cols, state.rows, wrap);
  return Boolean(path);
}

function legalMoves(state, snake) {
  const moves = [];
  const wrap = state.mode.wrap || snake.effects.ghost > 0;
  for (const dir of DIR_LIST) {
    if (dir.x === -snake.dir.x && dir.y === -snake.dir.y && snake.body.length > 1) continue;
    const resolved = resolveHead({
      x: snake.body[0].x + dir.x,
      y: snake.body[0].y + dir.y,
      cols: state.cols,
      rows: state.rows,
      wrap,
    });
    if (resolved.hitWall && snake.effects.ghost <= 0 && !state.mode.zen) continue;
    const head = { x: resolved.x, y: resolved.y };
    const blocked = blockedSet(state, snake.id, true);
    if (blocked.has(cellKey(head.x, head.y)) && snake.effects.ghost <= 0 && !state.mode.zen) continue;
    if (state.hazards.some((h) => h.x === head.x && h.y === head.y)) continue;
    moves.push({ dir, head });
  }
  return moves;
}

function floodCount(start, blocked, cols, rows, wrap, limit = 80) {
  const seen = new Set([cellKey(start.x, start.y)]);
  const queue = [start];
  while (queue.length && seen.size < limit) {
    const cur = queue.shift();
    for (const n of neighbors(cur.x, cur.y, cols, rows, wrap)) {
      const nk = cellKey(n.x, n.y);
      if (seen.has(nk) || blocked.has(nk)) continue;
      seen.add(nk);
      queue.push({ x: n.x, y: n.y });
    }
  }
  return seen.size;
}

function nearestFood(state, head) {
  if (!state.foods.length) return null;
  let best = state.foods[0];
  let bestD = Infinity;
  for (const food of state.foods) {
    const d = Math.abs(food.x - head.x) + Math.abs(food.y - head.y);
    if (d < bestD) {
      best = food;
      bestD = d;
    }
  }
  return best;
}

function dirBetween(from, to, cols, rows, wrap) {
  let dx = to.x - from.x;
  let dy = to.y - from.y;
  if (wrap) {
    if (dx > 1) dx -= cols;
    if (dx < -1) dx += cols;
    if (dy > 1) dy -= rows;
    if (dy < -1) dy += rows;
  }
  if (dx === 1) return DIRS.right;
  if (dx === -1) return DIRS.left;
  if (dy === 1) return DIRS.down;
  if (dy === -1) return DIRS.up;
  return null;
}

export function chooseAiMove(state, snakeIndex = 0) {
  const snake = state.snakes[snakeIndex];
  if (!snake?.alive) return null;
  const wrap = state.mode.wrap || snake.effects.ghost > 0;
  const head = snake.body[0];
  const food = nearestFood(state, head);
  const moves = legalMoves(state, snake);
  if (!moves.length) return snake.dir;

  if (food) {
    const blocked = blockedSet(state, snakeIndex, true);
    const path = bfs(head, food, blocked, state.cols, state.rows, wrap);
    if (path && path.length >= 2) {
      const nextBody = simulatePath(snake, path, true);
      if (canReachTail(nextBody, state) || state.mode.zen) {
        const dir = dirBetween(path[0], path[1], state.cols, state.rows, wrap);
        if (dir && moves.some((m) => m.dir.name === dir.name)) return dir;
      }
    }
  }

  // Follow tail / maximize space
  let best = null;
  let bestScore = -Infinity;
  const tail = snake.body[snake.body.length - 1];
  for (const move of moves) {
    const blocked = blockedSet(state, snakeIndex, true);
    blocked.delete(cellKey(move.head.x, move.head.y));
    const space = floodCount(move.head, blocked, state.cols, state.rows, wrap);
    const tailPath = bfs(move.head, tail, blocked, state.cols, state.rows, wrap);
    const score = space * 3 + (tailPath ? 25 : 0) - (food ? Math.abs(move.head.x - food.x) + Math.abs(move.head.y - food.y) : 0);
    if (score > bestScore) {
      bestScore = score;
      best = move.dir;
    }
  }
  return best || moves[0].dir;
}

export function pathIsWalkable(path, state) {
  if (!path || path.length < 2) return false;
  const wrap = state.mode.wrap;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    let dx = Math.abs(a.x - b.x);
    let dy = Math.abs(a.y - b.y);
    if (wrap) {
      dx = Math.min(dx, state.cols - dx);
      dy = Math.min(dy, state.rows - dy);
    }
    if (dx + dy !== 1) return false;
    if (b.x < 0 || b.y < 0 || b.x >= state.cols || b.y >= state.rows) {
      if (!wrap) return false;
      const w = wrapPos(b.x, b.y, state.cols, state.rows);
      if (w.x !== b.x || w.y !== b.y) return false;
    }
  }
  return true;
}

export function findPathToFood(state, snakeIndex = 0) {
  const snake = state.snakes[snakeIndex];
  const food = nearestFood(state, snake.body[0]);
  if (!food) return null;
  const blocked = blockedSet(state, snakeIndex, true);
  return bfs(snake.body[0], food, blocked, state.cols, state.rows, state.mode.wrap);
}

// silence unused clone helper if tree-shaken; kept for debugging snapshots
export function debugClone(state) {
  return cloneBodies(state.snakes);
}
