export function cellKey(x, y) {
  return `${x},${y}`;
}

export function inBounds(x, y, cols, rows) {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

export function wrapCoord(value, size) {
  return ((value % size) + size) % size;
}

export function wrapPos(x, y, cols, rows) {
  return { x: wrapCoord(x, cols), y: wrapCoord(y, rows) };
}

export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function torusManhattan(a, b, cols, rows) {
  const dx = Math.min(Math.abs(a.x - b.x), cols - Math.abs(a.x - b.x));
  const dy = Math.min(Math.abs(a.y - b.y), rows - Math.abs(a.y - b.y));
  return dx + dy;
}

export function neighbors(x, y, cols, rows, wrap) {
  const deltas = [
    { x: 0, y: -1 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 1, y: 0 },
  ];
  const out = [];
  for (const d of deltas) {
    let nx = x + d.x;
    let ny = y + d.y;
    if (wrap) {
      nx = wrapCoord(nx, cols);
      ny = wrapCoord(ny, rows);
      out.push({ x: nx, y: ny, dir: d });
    } else if (inBounds(nx, ny, cols, rows)) {
      out.push({ x: nx, y: ny, dir: d });
    }
  }
  return out;
}

export function cloneCell(cell) {
  return { x: cell.x, y: cell.y };
}

export function cellsEqual(a, b) {
  return a && b && a.x === b.x && a.y === b.y;
}
