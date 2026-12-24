import { getTheme, COLORBLIND_FOOD } from "./themes.js";
import { POWERUP_TYPES } from "../game/powerups.js";

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpCell(prev, next, t) {
  if (!prev) return { x: next.x, y: next.y };
  let dx = next.x - prev.x;
  let dy = next.y - prev.y;
  if (Math.abs(dx) > 1) dx = 0;
  if (Math.abs(dy) > 1) dy = 0;
  return { x: lerp(prev.x, prev.x + dx, t), y: lerp(prev.y, prev.y + dy, t) };
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawShape(ctx, shape, cx, cy, size) {
  const s = size * 0.38;
  ctx.beginPath();
  if (shape === "star") {
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const b = a + Math.PI / 5;
      ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s);
      ctx.lineTo(cx + Math.cos(b) * s * 0.45, cy + Math.sin(b) * s * 0.45);
    }
    ctx.closePath();
  } else if (shape === "triangle") {
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s, cy + s);
    ctx.lineTo(cx - s, cy + s);
    ctx.closePath();
  } else if (shape === "diamond") {
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s, cy);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s, cy);
    ctx.closePath();
  } else if (shape === "hex") {
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i;
      const x = cx + Math.cos(a) * s;
      const y = cy + Math.sin(a) * s;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else if (shape === "plus") {
    const t = s * 0.38;
    ctx.rect(cx - t, cy - s, t * 2, s * 2);
    ctx.rect(cx - s, cy - t, s * 2, t * 2);
  } else if (shape === "square") {
    ctx.rect(cx - s * 0.8, cy - s * 0.8, s * 1.6, s * 1.6);
  } else if (shape === "shield") {
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s, cy - s * 0.3);
    ctx.lineTo(cx + s * 0.7, cy + s);
    ctx.lineTo(cx, cy + s * 0.55);
    ctx.lineTo(cx - s * 0.7, cy + s);
    ctx.lineTo(cx - s, cy - s * 0.3);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, s, 0, Math.PI * 2);
  }
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  let cssSize = 500;
  let shake = 0;
  let time = 0;

  function resize() {
    const parent = canvas.parentElement;
    const maxW = parent ? parent.clientWidth : 500;
    const maxH = parent ? parent.clientHeight : 500;
    cssSize = Math.max(240, Math.floor(Math.min(maxW, maxH)));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.style.width = `${cssSize}px`;
    canvas.style.height = `${cssSize}px`;
    canvas.width = Math.floor(cssSize * dpr);
    canvas.height = Math.floor(cssSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cellSize(snapshot) {
    return cssSize / snapshot.cols;
  }

  function addShake(amount) {
    shake = Math.max(shake, amount);
  }

  function drawBackground(theme, snapshot, reducedMotion) {
    const g = ctx.createLinearGradient(0, 0, cssSize, cssSize);
    g.addColorStop(0, theme.bg);
    g.addColorStop(1, theme.bgAlt);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cssSize, cssSize);

    const size = cellSize(snapshot);
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= snapshot.cols; i += 1) {
      ctx.moveTo(i * size, 0);
      ctx.lineTo(i * size, cssSize);
      ctx.moveTo(0, i * size);
      ctx.lineTo(cssSize, i * size);
    }
    ctx.stroke();

    if (!reducedMotion) {
      ctx.fillStyle = theme.glow;
      ctx.globalAlpha = 0.04 + Math.sin(time / 700) * 0.02;
      ctx.fillRect(0, 0, cssSize, cssSize);
      ctx.globalAlpha = 1;
    }
  }

  function drawHazards(theme, snapshot) {
    const size = cellSize(snapshot);
    ctx.fillStyle = theme.hazard;
    ctx.globalAlpha = 0.55;
    for (const h of snapshot.hazards) {
      ctx.fillRect(h.x * size, h.y * size, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawObstacles(theme, snapshot) {
    const size = cellSize(snapshot);
    for (const o of snapshot.obstacles) {
      ctx.fillStyle = theme.obstacle;
      ctx.shadowColor = theme.obstacle;
      ctx.shadowBlur = 8;
      roundRect(ctx, o.x * size + 2, o.y * size + 2, size - 4, size - 4, 4);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  function drawFood(theme, snapshot, colorblind, reducedMotion) {
    const size = cellSize(snapshot);
    for (const food of snapshot.foods) {
      const cx = food.x * size + size / 2;
      const cy = food.y * size + size / 2;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(time / 180) * 0.08;
      const color = food.kind === "golden"
        ? (colorblind ? COLORBLIND_FOOD.golden : theme.golden)
        : (colorblind ? COLORBLIND_FOOD.food : theme.food);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      if (food.kind === "golden") {
        drawShape(ctx, "star", cx, cy, size * pulse);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.32 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#3ddc84";
        ctx.fillRect(cx - 1.5, cy - size * 0.42, 3, 6);
      }
    }
    ctx.shadowBlur = 0;
  }

  function drawPowerups(snapshot) {
    const size = cellSize(snapshot);
    for (const item of snapshot.powerups) {
      const def = POWERUP_TYPES[item.type];
      const cx = item.x * size + size / 2;
      const cy = item.y * size + size / 2;
      ctx.fillStyle = def.color;
      ctx.shadowColor = def.color;
      ctx.shadowBlur = 12;
      drawShape(ctx, def.shape, cx, cy, size);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#081018";
      ctx.font = `700 ${Math.max(8, size * 0.28)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(def.short, cx, cy + size * 0.42);
    }
  }

  function drawSnake(theme, snapshot, snake, alpha, reducedMotion) {
    if (!snake.body.length) return;
    const size = cellSize(snapshot);
    const palette = snake.color === "p2" ? theme.snake2 : theme.snake;
    const ghost = snake.effects.ghost > 0;
    ctx.globalAlpha = snake.alive ? (ghost ? 0.55 : 1) : 0.25;

    for (let i = snake.body.length - 1; i >= 0; i -= 1) {
      const prev = snake.prevBody[i] || snake.body[i];
      const pos = lerpCell(prev, snake.body[i], snake.started ? alpha : 1);
      const t = i / Math.max(1, snake.body.length - 1);
      ctx.fillStyle = i === 0 ? theme.head : palette[t > 0.5 ? 1 : 0];
      ctx.shadowColor = palette[0];
      ctx.shadowBlur = reducedMotion ? 0 : 10;
      const pad = i === 0 ? 1.2 : 1.6;
      roundRect(ctx, pos.x * size + pad, pos.y * size + pad, size - pad * 2, size - pad * 2, size * 0.34);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    const headPrev = snake.prevBody[0] || snake.body[0];
    const head = lerpCell(headPrev, snake.body[0], snake.started ? alpha : 1);
    const hx = head.x * size + size / 2;
    const hy = head.y * size + size / 2;
    const dir = snake.dir;
    const eyeOffset = size * 0.16;
    const eyeForward = size * 0.12;
    const ex = dir.x * eyeForward;
    const ey = dir.y * eyeForward;
    const px = -dir.y * eyeOffset;
    const py = dir.x * eyeOffset;
    ctx.fillStyle = "#081018";
    ctx.beginPath();
    ctx.arc(hx + ex + px, hy + ey + py, size * 0.08, 0, Math.PI * 2);
    ctx.arc(hx + ex - px, hy + ey - py, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(hx + ex + px + dir.x, hy + ey + py + dir.y, size * 0.035, 0, Math.PI * 2);
    ctx.arc(hx + ex - px + dir.x, hy + ey - py + dir.y, size * 0.035, 0, Math.PI * 2);
    ctx.fill();

    if (!reducedMotion && Math.sin(time / 140) > 0.55) {
      ctx.strokeStyle = "#ff5d73";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx + dir.x * size * 0.38, hy + dir.y * size * 0.38);
      ctx.lineTo(hx + dir.x * size * 0.62, hy + dir.y * size * 0.62);
      ctx.stroke();
    }

    if (snake.effects.shield > 0) {
      ctx.strokeStyle = POWERUP_TYPES.shield.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, size * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCrt() {
    ctx.fillStyle = "rgba(0, 0, 0, 0.12)";
    for (let y = 0; y < cssSize; y += 3) {
      ctx.fillRect(0, y, cssSize, 1);
    }
    const vignette = ctx.createRadialGradient(
      cssSize / 2,
      cssSize / 2,
      cssSize * 0.3,
      cssSize / 2,
      cssSize / 2,
      cssSize * 0.72,
    );
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, cssSize, cssSize);
  }

  function render(snapshot, options = {}) {
    const theme = getTheme(options.theme);
    const alpha = options.alpha ?? 1;
    const reducedMotion = Boolean(options.reducedMotion);
    time += options.dt || 16;
    if (shake > 0 && !reducedMotion) {
      const mag = shake;
      ctx.save();
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      shake *= 0.86;
      if (shake < 0.3) shake = 0;
    }

    drawBackground(theme, snapshot, reducedMotion);
    drawHazards(theme, snapshot);
    drawObstacles(theme, snapshot);
    drawFood(theme, snapshot, options.colorblind, reducedMotion);
    drawPowerups(snapshot);
    for (const snake of snapshot.snakes) {
      drawSnake(theme, snapshot, snake, alpha, reducedMotion);
    }
    if (options.particles) {
      options.particles.update(options.dt || 16);
      options.particles.draw(ctx);
    }
    if (options.crt) drawCrt();

    if (shake > 0 && !reducedMotion) ctx.restore();
  }

  function cellToPixel(snapshot, cell) {
    const size = cellSize(snapshot);
    return { x: cell.x * size + size / 2, y: cell.y * size + size / 2 };
  }

  resize();
  return { resize, render, addShake, cellToPixel, getSize: () => cssSize };
}

const DEMO_PATH = (() => {
  const path = [];
  for (let x = 3; x <= 16; x += 1) path.push({ x, y: 4 });
  for (let y = 5; y <= 15; y += 1) path.push({ x: 16, y });
  for (let x = 15; x >= 3; x -= 1) path.push({ x, y: 15 });
  for (let y = 14; y >= 5; y -= 1) path.push({ x: 3, y });
  return path;
})();

function dirFromTo(a, b) {
  if (b.x > a.x) return { x: 1, y: 0, name: "right" };
  if (b.x < a.x) return { x: -1, y: 0, name: "left" };
  if (b.y > a.y) return { x: 0, y: 1, name: "down" };
  return { x: 0, y: -1, name: "up" };
}

export function createDemoSnake() {
  const cursor = 7;
  const body = [];
  for (let i = 0; i < 8; i += 1) {
    body.push({ ...DEMO_PATH[(cursor - i + DEMO_PATH.length) % DEMO_PATH.length] });
  }
  return {
    cols: 20,
    rows: 20,
    cursor,
    snakes: [
      {
        id: 0,
        color: "p1",
        body,
        prevBody: body.map((c) => ({ ...c })),
        dir: { x: 1, y: 0, name: "right" },
        started: true,
        alive: true,
        effects: { ghost: 0, shield: 0 },
      },
    ],
    foods: [{ x: 10, y: 10, kind: "apple", value: 10 }],
    powerups: [],
    obstacles: [],
    hazards: [],
  };
}

export function stepDemoSnake(demo) {
  const snake = demo.snakes[0];
  snake.prevBody = snake.body.map((c) => ({ ...c }));
  demo.cursor = (demo.cursor + 1) % DEMO_PATH.length;
  const body = [];
  for (let i = 0; i < snake.body.length; i += 1) {
    const idx = (demo.cursor - i + DEMO_PATH.length * 4) % DEMO_PATH.length;
    body.push({ ...DEMO_PATH[idx] });
  }
  snake.body = body;
  snake.dir = dirFromTo(body[1], body[0]);
}
