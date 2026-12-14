import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { SessionStore } from "../src/store.js";

const app = createApp({ apiKey: "test_key", store: new SessionStore(mkdtempSync(join(tmpdir(), "looper-"))) });
const auth = { Authorization: "Bearer test_key", "Content-Type": "application/json" };

describe("API", () => {
  it("requires a bearer token", async () => {
    const res = await app.request("/v1/clubs");
    expect(res.status).toBe(401);
  });

  it("simulates a shot", async () => {
    const res = await app.request("/v1/shots/simulate", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ ball_speed: 165, launch_angle: 12.5, spin: 2600 }),
    });
    expect(res.status).toBe(200);
    expect((await res.json()).carry_yd).toBeGreaterThan(250);
  });

  it("imports a session and returns distances", async () => {
    const data = readFileSync("examples/range-session.csv", "utf8");
    const created = await app.request("/v1/sessions", { method: "POST", headers: auth, body: JSON.stringify({ format: "looper-csv", data }) });
    expect(created.status).toBe(201);
    const res = await app.request("/v1/distances", { headers: auth });
    const body = await res.json();
    expect(body.data[0].club).toBe("driver");
  });

  it("simulates in conditions", async () => {
    const shot = { ball_speed: 165, launch_angle: 12.5, spin: 2600 };
    const post = async (body: object) =>
      (await app.request("/v1/shots/simulate", { method: "POST", headers: auth, body: JSON.stringify(body) })).json();
    const calm = await post(shot);
    const windy = await post({ ...shot, conditions: { wind_mph: 20, wind_from_deg: 0 } });
    expect(windy.carry_yd).toBeLessThan(calm.carry_yd);
  });

  it("rejects out-of-range conditions", async () => {
    const res = await app.request("/v1/shots/simulate", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ ball_speed: 165, launch_angle: 12.5, spin: 2600, conditions: { wind_mph: 90 } }),
    });
    expect(res.status).toBe(400);
  });

  it("reports the version", async () => {
    expect((await (await app.request("/health")).json()).version).toBe("0.2.0");
  });

  it("recommends a club from tour averages, then from your distances", async () => {
    const fresh = createApp({ apiKey: "test_key", store: new SessionStore(mkdtempSync(join(tmpdir(), "looper-"))) });
    const recommend = async (body: object) =>
      (await fresh.request("/v1/recommend-club", { method: "POST", headers: auth, body: JSON.stringify(body) })).json();

    const tour = await recommend({ distance_yd: 157, wind_mph: 10, wind_from_deg: 0, elevation_change_ft: 15 });
    expect(tour.plays_like_yd).toBe(177.7);
    expect(tour.source).toBe("tour_averages");

    const data = readFileSync("examples/range-session.csv", "utf8");
    await fresh.request("/v1/sessions", { method: "POST", headers: auth, body: JSON.stringify({ format: "looper-csv", data }) });
    const mine = await recommend({ distance_yd: 160 });
    expect(mine).toMatchObject({ club: "7i", source: "your_distances" });
  });

  it("404s a recommendation for an unknown session", async () => {
    const res = await app.request("/v1/recommend-club", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ distance_yd: 150, session_id: "ses_missing" }),
    });
    expect(res.status).toBe(404);
  });

  it("404s an unknown club", async () => {
    const res = await app.request("/v1/clubs/12i", { headers: auth });
    expect(res.status).toBe(404);
  });
});
