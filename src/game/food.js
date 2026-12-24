import { cellKey } from "./grid.js";
import { randInt } from "../engine/rng.js";

export function occupiedSet(cells) {
  const set = new Set();
  for (const cell of cells) {
    if (!cell) continue;
    set.add(cellKey(cell.x, cell.y));
  }
  return set;
}

export function collectOccupied({ snakes = [], obstacles = [], foods = [], powerups = [], hazards = [] }) {
  const cells = [];
  for (const snake of snakes) {
    if (!snake.alive) continue;
    for (const part of snake.body) cells.push(part);
  }
  for (const o of obstacles) cells.push(o);
  for (const f of foods) cells.push(f);
  for (const p of powerups) cells.push(p);
  for (const h of hazards) cells.push(h);
  return occupiedSet(cells);
}

export function listFreeCells(cols, rows, occupied) {
  const free = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!occupied.has(cellKey(x, y))) free.push({ x, y });
    }
  }
  return free;
}

export function spawnOnFreeCell(rng, cols, rows, occupied) {
  const free = listFreeCells(cols, rows, occupied);
  if (!free.length) return null;
  return free[randInt(rng, free.length)];
}

export function isValidFoodCell(cell, cols, rows, occupied) {
  if (!cell) return false;
  if (cell.x < 0 || cell.y < 0 || cell.x >= cols || cell.y >= rows) return false;
  return !occupied.has(cellKey(cell.x, cell.y));
}

export function createFood(cell, kind = "apple") {
  return {
    x: cell.x,
    y: cell.y,
    kind,
    value: kind === "golden" ? 50 : 10,
  };
}
