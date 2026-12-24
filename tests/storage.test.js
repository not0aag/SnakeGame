import { describe, expect, it, beforeEach } from "vitest";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  recordScore,
  highScoreFor,
  dailyShareString,
} from "../src/persist/storage.js";

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

describe("persistence", () => {
  beforeEach(() => {
    globalThis.localStorage = memoryStorage();
  });

  it("returns defaults when empty", () => {
    expect(loadSettings().theme).toBe(DEFAULT_SETTINGS.theme);
  });

  it("round-trips settings", () => {
    const next = { ...DEFAULT_SETTINGS, theme: "synthwave", muted: true };
    saveSettings(next);
    expect(loadSettings().theme).toBe("synthwave");
    expect(loadSettings().muted).toBe(true);
  });

  it("keeps a top-10 score board per mode", () => {
    recordScore("classic", { score: 10, date: 1 });
    recordScore("classic", { score: 40, date: 2 });
    recordScore("wrap", { score: 7, date: 3 });
    expect(highScoreFor("classic")).toBe(40);
    expect(highScoreFor("wrap")).toBe(7);
  });

  it("formats a daily share string", () => {
    expect(dailyShareString("20261224", 180)).toBe("SNAKE-NEON 20261224 180 pts");
  });
});
