export const DIRS = {
  up: { x: 0, y: -1, name: "up" },
  down: { x: 0, y: 1, name: "down" },
  left: { x: -1, y: 0, name: "left" },
  right: { x: 1, y: 0, name: "right" },
};

export const DIR_LIST = [DIRS.up, DIRS.down, DIRS.left, DIRS.right];

export function isOpposite(a, b) {
  if (!a || !b) return false;
  return a.x === -b.x && a.y === -b.y;
}

export function sameDir(a, b) {
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y;
}

export function dirFromName(name) {
  return DIRS[name] || null;
}

export function cloneDir(dir) {
  return dir ? { x: dir.x, y: dir.y, name: dir.name } : null;
}
