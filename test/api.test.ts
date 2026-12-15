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

  it("deletes a session", async () => {
    const data = readFileSync("examples/range-session.csv", "utf8");
    const created = await (
      await app.request("/v1/sessions", { method: "POST", headers: auth, body: JSON.stringify({ format: "looper-csv", data }) })
    ).json();
    const del = await app.request(`/v1/sessions/${created.id}`, { method: "DELETE", headers: auth });
    expect(del.status).toBe(204);
    expect((await app.request(`/v1/sessions/${created.id}`, { headers: auth })).status).toBe(404);
    expect((await app.request(`/v1/sessions/${created.id}`, { method: "DELETE", headers: auth })).status).toBe(404);
  });

  it("404s an unknown club", async () => {
    const res = await app.request("/v1/clubs/12i", { headers: auth });
    expect(res.status).toBe(404);
  });
});
