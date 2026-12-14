import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { distancesByClub, parseLooperCsv, playsLike, simulateFlight } from "../src/index.js";

describe("simulateFlight", () => {
  it("lands a tour-average driver near 275 yards", () => {
    const r = simulateFlight({ ballSpeed: 167, launchAngle: 10.9, spin: 2686 });
    expect(r.carryYd).toBeGreaterThan(265);
    expect(r.carryYd).toBeLessThan(285);
    expect(r.lateralYd).toBe(0);
  });

  it("curves right with a positive spin axis", () => {
    expect(simulateFlight({ ballSpeed: 150, launchAngle: 12, spin: 3000, spinAxis: 10 }).lateralYd).toBeGreaterThan(5);
  });

  it("rejects impossible launch data", () => {
    expect(() => simulateFlight({ ballSpeed: 400, launchAngle: 12, spin: 3000 })).toThrow(/ballSpeed/);
  });
});

describe("playsLike", () => {
  it("adds distance into the wind and uphill", () => {
    const r = playsLike({ distanceYd: 150, windMph: 10, windFromDeg: 0, elevationChangeFt: 15 });
    expect(r.adjustments.windYd).toBe(15);
    expect(r.adjustments.elevationYd).toBe(5);
    expect(r.playsLikeYd).toBe(170);
  });

  it("plays shorter downwind and at altitude", () => {
    const r = playsLike({ distanceYd: 150, windMph: 10, windFromDeg: 180, altitudeFt: 5000 });
    expect(r.playsLikeYd).toBeLessThan(150);
  });
});

describe("Looper CSV", () => {
  it("imports the example session and averages carries", () => {
    const shots = parseLooperCsv(readFileSync("examples/range-session.csv", "utf8"));
    expect(shots).toHaveLength(8);
    const distances = distancesByClub(shots);
    expect(distances.map((d) => d.club)).toEqual(["driver", "7i", "pw"]);
    expect(distances[1].carryYd).toBe(157.7);
  });

  it("reports missing columns", () => {
    expect(() => parseLooperCsv("club,carry_yd\n7i,150")).toThrow(/ball_speed_mph/);
  });
});

describe("simulateFlight conditions", () => {
  const driver = { ballSpeed: 167, launchAngle: 10.9, spin: 2686 };
  const still = simulateFlight(driver).carryYd;

  it("carries shorter into a headwind and longer downwind", () => {
    expect(simulateFlight(driver, { windMph: 15, windFromDeg: 0 }).carryYd).toBeLessThan(still - 10);
    expect(simulateFlight(driver, { windMph: 15, windFromDeg: 180 }).carryYd).toBeGreaterThan(still + 5);
  });

  it("pushes the ball left in wind from the right", () => {
    expect(simulateFlight(driver, { windMph: 15, windFromDeg: 90 }).lateralYd).toBeLessThan(-5);
  });

  it("carries farther at altitude and in heat", () => {
    expect(simulateFlight(driver, { altitudeFt: 5280 }).carryYd).toBeGreaterThan(still + 5);
    expect(simulateFlight(driver, { temperatureF: 95 }).carryYd).toBeGreaterThan(still);
  });
});
