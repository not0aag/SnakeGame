/**
 * Fixed-timestep loop. Simulation ticks at `getTickMs()`, rendering every frame.
 * `onFrame(alpha, dtMs)` receives interpolation alpha in [0, 1].
 */
export function createLoop({ tick, render, getTickMs, shouldTick }) {
  let raf = 0;
  let last = 0;
  let acc = 0;
  let running = false;

  function frame(now) {
    if (!running) return;
    if (!last) last = now;
    const dt = Math.min(100, now - last);
    last = now;
    acc += dt;

    const tickMs = Math.max(16, getTickMs());
    let steps = 0;
    while (shouldTick() && acc >= tickMs && steps < 5) {
      tick();
      acc -= tickMs;
      steps += 1;
    }
    if (!shouldTick()) acc = 0;

    const alpha = shouldTick() ? Math.min(1, acc / tickMs) : 1;
    render(alpha, dt);
    raf = requestAnimationFrame(frame);
  }

  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      acc = 0;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
    isRunning() {
      return running;
    },
  };
}
