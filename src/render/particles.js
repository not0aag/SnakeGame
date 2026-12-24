export function createParticleSystem() {
  const particles = [];
  const pops = [];

  function burst(x, y, color, count = 14, speed = 2.4) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const mag = speed * (0.4 + Math.random());
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        life: 1,
        decay: 0.02 + Math.random() * 0.03,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function popup(x, y, text, color) {
    pops.push({ x, y, text, color, life: 1 });
  }

  function update(dt) {
    const step = dt / 16.67;
    for (const p of particles) {
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += 0.04 * step;
      p.life -= p.decay * step;
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    for (const p of pops) {
      p.y -= 0.45 * step;
      p.life -= 0.018 * step;
    }
    for (let i = pops.length - 1; i >= 0; i -= 1) {
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
  }

  function draw(ctx) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = "700 16px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function clear() {
    particles.length = 0;
    pops.length = 0;
  }

  return { burst, popup, update, draw, clear };
}
