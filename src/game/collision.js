import { cellKey, inBounds, wrapPos } from "./grid.js";

export function resolveHead({ x, y, cols, rows, wrap }) {
  if (wrap) {
    const wrapped = wrapPos(x, y, cols, rows);
    return { x: wrapped.x, y: wrapped.y, hitWall: false, wrapped: wrapped.x !== x || wrapped.y !== y };
  }
  const hitWall = !inBounds(x, y, cols, rows);
  return { x, y, hitWall, wrapped: false };
}

export function hitsSelf(head, body, growing) {
  const limit = growing ? body.length : body.length - 1;
  for (let i = 1; i < limit; i += 1) {
    if (body[i].x === head.x && body[i].y === head.y) return true;
  }
  return false;
}

export function hitsCells(head, cells) {
  for (const cell of cells) {
    if (cell.x === head.x && cell.y === head.y) return true;
  }
  return false;
}

export function hitsOtherSnake(head, other, otherGrowing) {
  if (!other?.alive) return false;
  const body = other.body;
  const limit = otherGrowing ? body.length : body.length - 1;
  for (let i = 0; i < limit; i += 1) {
    if (body[i].x === head.x && body[i].y === head.y) return true;
  }
  return false;
}

export function occupancyWithoutTails(snakes) {
  const set = new Set();
  for (const snake of snakes) {
    if (!snake.alive) continue;
    const growing = snake.grow > 0;
    const limit = growing ? snake.body.length : snake.body.length - 1;
    for (let i = 0; i < limit; i += 1) {
      set.add(cellKey(snake.body[i].x, snake.body[i].y));
    }
  }
  return set;
}
