import { DIRS } from "../game/directions.js";

const SWIPE_MIN = 24;

export function createInput({ canvas, keymap, onDir, onPause, onRestart, onMute, onAny }) {
  const keys = keymap;
  let touchStart = null;
  let lastPad = { 0: null, 1: null };

  function dirFromCode(code, playerHint = null) {
    const maps = playerHint === 1 ? [["p2", 1]] : playerHint === 0 ? [["p1", 0]] : [["p1", 0], ["p2", 1]];
    for (const [slot, player] of maps) {
      const map = keys[slot];
      if (code === map.up) return { player, dir: DIRS.up };
      if (code === map.down) return { player, dir: DIRS.down };
      if (code === map.left) return { player, dir: DIRS.left };
      if (code === map.right) return { player, dir: DIRS.right };
    }
    // always allow arrows for p1 and WASD for p2 as fallbacks
    if (playerHint !== 1) {
      if (code === "ArrowUp") return { player: 0, dir: DIRS.up };
      if (code === "ArrowDown") return { player: 0, dir: DIRS.down };
      if (code === "ArrowLeft") return { player: 0, dir: DIRS.left };
      if (code === "ArrowRight") return { player: 0, dir: DIRS.right };
    }
    if (playerHint !== 0) {
      if (code === "KeyW") return { player: 1, dir: DIRS.up };
      if (code === "KeyS") return { player: 1, dir: DIRS.down };
      if (code === "KeyA") return { player: 1, dir: DIRS.left };
      if (code === "KeyD") return { player: 1, dir: DIRS.right };
    }
    return null;
  }

  function onKey(e) {
    if (e.repeat) return;
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    onAny?.();
    if (e.code === keys.pause || e.code === "Escape") {
      e.preventDefault();
      onPause?.();
      return;
    }
    if (e.code === keys.restart) {
      e.preventDefault();
      onRestart?.();
      return;
    }
    if (e.code === keys.mute) {
      e.preventDefault();
      onMute?.();
      return;
    }
    const hit = dirFromCode(e.code);
    if (hit) {
      e.preventDefault();
      onDir?.(hit.player, hit.dir);
    }
  }

  function swipeDir(dx, dy) {
    if (Math.abs(dx) < SWIPE_MIN && Math.abs(dy) < SWIPE_MIN) return null;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? DIRS.right : DIRS.left;
    return dy > 0 ? DIRS.down : DIRS.up;
  }

  function onTouchStart(e) {
    const t = e.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
    onAny?.();
  }

  function onTouchEnd(e) {
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dir = swipeDir(t.clientX - touchStart.x, t.clientY - touchStart.y);
    touchStart = null;
    if (dir) {
      e.preventDefault();
      onDir?.(0, dir);
    }
  }

  function pollGamepads(twoPlayer) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    pads.forEach((pad, index) => {
      if (!pad) return;
      const player = twoPlayer && index === 1 ? 1 : 0;
      const ax = pad.axes[0] || 0;
      const ay = pad.axes[1] || 0;
      let dir = null;
      if (pad.buttons[12]?.pressed || ay < -0.5) dir = DIRS.up;
      else if (pad.buttons[13]?.pressed || ay > 0.5) dir = DIRS.down;
      else if (pad.buttons[14]?.pressed || ax < -0.5) dir = DIRS.left;
      else if (pad.buttons[15]?.pressed || ax > 0.5) dir = DIRS.right;
      if (dir && lastPad[player] !== dir.name) {
        lastPad[player] = dir.name;
        onAny?.();
        onDir?.(player, dir);
      }
      if (!dir) lastPad[player] = null;
      if (pad.buttons[9]?.pressed) onPause?.();
    });
  }

  window.addEventListener("keydown", onKey);
  canvas.addEventListener("touchstart", onTouchStart, { passive: true });
  canvas.addEventListener("touchend", onTouchEnd, { passive: false });

  return {
    setKeymap(next) {
      Object.assign(keys, next);
    },
    pollGamepads,
    destroy() {
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("touchstart", onTouchStart);
      canvas.removeEventListener("touchend", onTouchEnd);
    },
  };
}
