import { cellKey } from "./grid.js";
import { randInt, shuffle } from "../engine/rng.js";

export function generateObstacles({ rng, cols, rows, reserved, count }) {
  const blocked = new Set(reserved);
  const candidates = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      const key = cellKey(x, y);
      if (!blocked.has(key)) candidates.push({ x, y });
    }
  }
  const shuffled = shuffle(rng, candidates);
  const obstacles = [];
  for (const cell of shuffled) {
    if (obstacles.length >= count) break;
    const key = cellKey(cell.x, cell.y);
    if (blocked.has(key)) continue;
    obstacles.push(cell);
    blocked.add(key);
    // grow a short wall segment sometimes
    if (rng() < 0.55) {
      const horiz = rng() < 0.5;
      const len = 1 + randInt(rng, 3);
      for (let i = 1; i <= len; i += 1) {
        const nx = horiz ? cell.x + i : cell.x;
        const ny = horiz ? cell.y : cell.y + i;
        if (nx <= 0 || ny <= 0 || nx >= cols - 1 || ny >= rows - 1) break;
        const nkey = cellKey(nx, ny);
        if (blocked.has(nkey)) break;
        obstacles.push({ x: nx, y: ny });
        blocked.add(nkey);
        if (obstacles.length >= count) break;
      }
    }
  }
  return obstacles;
}

export function survivalHazards(cols, rows, inset) {
  const hazards = [];
  if (inset <= 0) return hazards;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (x < inset || y < inset || x >= cols - inset || y >= rows - inset) {
        hazards.push({ x, y });
      }
    }
  }
  return hazards;
}

export function maxSurvivalInset(cols, rows) {
  return Math.max(0, Math.floor(Math.min(cols, rows) / 2) - 3);
}
