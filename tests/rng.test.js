import { describe, expect, it } from "vitest";
import { mulberry32, hashString, dailySeed, dailyStamp, randInt } from "../src/engine/rng.js";

describe("seeded RNG", () => {
  it("is deterministic for the same seed", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const seqA = Array.from({ length: 8 }, () => a());
    const seqB = Array.from({ length: 8 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it("diverges for different seeds", () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    expect(a()).not.toBe(b());
  });

  it("hashes strings stably", () => {
    expect(hashString("snake")).toBe(hashString("snake"));
    expect(hashString("snake")).not.toBe(hashString("neon"));
  });

  it("builds a UTC daily seed and stamp", () => {
    const date = new Date(Date.UTC(2026, 11, 24, 15, 0, 0));
    expect(dailyStamp(date)).toBe("20261224");
    expect(dailySeed(date)).toBe(dailySeed(new Date(Date.UTC(2026, 11, 24, 1, 0, 0))));
  });

  it("randInt stays in range", () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 50; i += 1) {
      const n = randInt(rng, 7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
    }
  });
});
