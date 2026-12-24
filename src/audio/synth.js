export function createAudio() {
  let ctx = null;
  let musicTimer = null;
  let musicStep = 0;
  let settings = { musicVolume: 0.35, sfxVolume: 0.7, muted: false };
  let started = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    started = true;
    return ctx;
  }

  function envGain(duration, volume) {
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    g.connect(ctx.destination);
    return g;
  }

  function tone({ freq, duration = 0.12, type = "square", volume = 0.08, slide = 0 }) {
    if (!ensure() || settings.muted) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + duration);
    const gain = envGain(duration, volume * settings.sfxVolume);
    osc.connect(gain);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  function noise({ duration = 0.18, volume = 0.08 }) {
    if (!ensure() || settings.muted) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    const gain = envGain(duration, volume * settings.sfxVolume);
    src.connect(filter);
    filter.connect(gain);
    src.start();
  }

  const sfx = {
    eat() {
      tone({ freq: 520, duration: 0.08, type: "square", volume: 0.07, slide: 180 });
      tone({ freq: 780, duration: 0.1, type: "triangle", volume: 0.05 });
    },
    golden() {
      tone({ freq: 660, duration: 0.1, type: "square", volume: 0.07 });
      tone({ freq: 990, duration: 0.16, type: "triangle", volume: 0.06, slide: 120 });
    },
    power() {
      tone({ freq: 340, duration: 0.12, type: "sawtooth", volume: 0.05, slide: 260 });
    },
    turn() {
      tone({ freq: 240, duration: 0.04, type: "triangle", volume: 0.025 });
    },
    die() {
      noise({ duration: 0.28, volume: 0.1 });
      tone({ freq: 180, duration: 0.35, type: "sawtooth", volume: 0.07, slide: -120 });
    },
    select() {
      tone({ freq: 440, duration: 0.07, type: "square", volume: 0.05 });
    },
    combo() {
      tone({ freq: 600, duration: 0.08, type: "square", volume: 0.06 });
      tone({ freq: 900, duration: 0.12, type: "square", volume: 0.05 });
    },
    pause() {
      tone({ freq: 300, duration: 0.08, type: "triangle", volume: 0.05 });
    },
    shield() {
      tone({ freq: 520, duration: 0.18, type: "sine", volume: 0.07, slide: 80 });
    },
  };

  const SCALE = [196, 233, 262, 311, 349, 392, 466, 523];

  function musicTick(speed = 1) {
    if (!ensure() || settings.muted || settings.musicVolume <= 0) return;
    const note = SCALE[musicStep % SCALE.length];
    const bass = SCALE[(musicStep * 3) % SCALE.length] / 2;
    musicStep += 1;
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.value = note;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    const vol = 0.035 * settings.musicVolume;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16 / speed);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(now + 0.18 / speed);

    if (musicStep % 2 === 0) {
      const b = ctx.createOscillator();
      b.type = "triangle";
      b.frequency.value = bass;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.exponentialRampToValueAtTime(0.05 * settings.musicVolume, now + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      b.connect(bg);
      bg.connect(ctx.destination);
      b.start();
      b.stop(now + 0.24);
    }
  }

  function startMusic(getSpeed) {
    stopMusic();
    musicTimer = window.setInterval(() => {
      const speed = typeof getSpeed === "function" ? getSpeed() : 1;
      musicTick(speed);
    }, 180);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function applySettings(next) {
    settings = { ...settings, ...next };
    if (settings.muted) stopMusic();
  }

  function unlock() {
    ensure();
  }

  return { sfx, startMusic, stopMusic, applySettings, unlock, isStarted: () => started };
}
