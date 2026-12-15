import { Hono, type Context } from "hono";
import { z } from "zod";
import { CLUBS, describeClub, getClub } from "../core/clubs.js";
import { distancesByClub } from "../core/distances.js";
import { InvalidLaunchError, simulateFlight } from "../core/flight.js";
import { playsLike } from "../core/playsLike.js";
import { recommendClub } from "../core/recommend.js";
import { IMPORT_FORMATS, ImportError, importSession } from "../importers/index.js";
import type { Session } from "../shots/schema.js";
import { SessionStore } from "../store.js";
import { VERSION } from "../version.js";

export const ConditionsSchema = z.object({
  wind_mph: z.number().min(0).max(60).optional(),
  wind_from_deg: z.number().min(0).max(360).optional(),
  temperature_f: z.number().min(-20).max(120).optional(),
  altitude_ft: z.number().min(-1500).max(15000).optional(),
});

const SimulateBody = z.object({
  ball_speed: z.number(),
  launch_angle: z.number(),
  spin: z.number(),
  spin_axis: z.number().optional(),
  conditions: ConditionsSchema.optional(),
});

const PlaysLikeBody = z.object({
  distance_yd: z.number(),
  wind_mph: z.number().nonnegative().optional(),
  wind_from_deg: z.number().min(0).max(360).optional(),
  elevation_change_ft: z.number().optional(),
  temperature_f: z.number().optional(),
  altitude_ft: z.number().optional(),
});

const RecommendClubBody = PlaysLikeBody.extend({
  session_id: z.string().optional(),
});

const ImportBody = z.object({
  format: z.enum(IMPORT_FORMATS),
  data: z.string().min(1),
  name: z.string().optional(),
});

function error(c: Context, status: 400 | 401 | 404, code: string, message: string) {
  return c.json({ error: { code, message } }, status);
}

function clubJson(club: ReturnType<typeof describeClub>) {
  return {
    id: club.id,
    name: club.name,
    loft_deg: club.loftDeg,
    ball_speed: club.ballSpeed,
    launch_angle: club.launchAngle,
    spin: club.spin,
    typical_carry_yd: club.typicalCarryYd,
    typical_total_yd: club.typicalTotalYd,
  };
}

function sessionSummary(s: Session) {
  return { id: s.id, name: s.name ?? null, source: s.source, imported_at: s.imported_at, shot_count: s.shots.length };
}

export function createApp(options: { apiKey?: string; store?: SessionStore } = {}) {
  const apiKey = options.apiKey ?? process.env.LOOPER_API_KEY;
  const store = options.store ?? new SessionStore();
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok", version: VERSION }));

  // Bearer auth on /v1, enabled when LOOPER_API_KEY is set.
  app.use("/v1/*", async (c, next) => {
    if (!apiKey) return next();
    if (c.req.header("Authorization") !== `Bearer ${apiKey}`) {
      return error(c, 401, "unauthorized", "Missing or invalid API key. Send `Authorization: Bearer <key>`.");
    }
    return next();
  });

  app.post("/v1/shots/simulate", async (c) => {
    const body = SimulateBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return error(c, 400, "invalid_request", z.prettifyError(body.error));
    try {
      const r = simulateFlight({
        ballSpeed: body.data.ball_speed,
        launchAngle: body.data.launch_angle,
        spin: body.data.spin,
        spinAxis: body.data.spin_axis,
      }, {
        windMph: body.data.conditions?.wind_mph,
        windFromDeg: body.data.conditions?.wind_from_deg,
        temperatureF: body.data.conditions?.temperature_f,
        altitudeFt: body.data.conditions?.altitude_ft,
      });
      return c.json({
        carry_yd: r.carryYd,
        total_yd: r.totalYd,
        roll_yd: r.rollYd,
        apex_ft: r.apexFt,
        descent_angle_deg: r.descentAngleDeg,
        flight_time_s: r.flightTimeS,
        lateral_yd: r.lateralYd,
      });
    } catch (e) {
      if (e instanceof InvalidLaunchError) return error(c, 400, "invalid_launch", e.message);
      throw e;
    }
  });

  app.post("/v1/plays-like", async (c) => {
    const body = PlaysLikeBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return error(c, 400, "invalid_request", z.prettifyError(body.error));
    try {
      const r = playsLike({
        distanceYd: body.data.distance_yd,
        windMph: body.data.wind_mph,
        windFromDeg: body.data.wind_from_deg,
        elevationChangeFt: body.data.elevation_change_ft,
        temperatureF: body.data.temperature_f,
        altitudeFt: body.data.altitude_ft,
      });
      return c.json({
        distance_yd: r.distanceYd,
        plays_like_yd: r.playsLikeYd,
        adjustments: {
          wind_yd: r.adjustments.windYd,
          elevation_yd: r.adjustments.elevationYd,
          temperature_yd: r.adjustments.temperatureYd,
          altitude_yd: r.adjustments.altitudeYd,
        },
        crosswind_mph: r.crosswindMph,
      });
    } catch (e) {
      if (e instanceof RangeError) return error(c, 400, "invalid_request", e.message);
      throw e;
    }
  });

  app.post("/v1/recommend-club", async (c) => {
    const body = RecommendClubBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return error(c, 400, "invalid_request", z.prettifyError(body.error));
    const { session_id } = body.data;
    const sessions = session_id ? [store.get(session_id)].filter((s): s is Session => !!s) : store.list();
    if (session_id && sessions.length === 0) return error(c, 404, "not_found", `No session with id '${session_id}'.`);
    try {
      const r = recommendClub(
        {
          distanceYd: body.data.distance_yd,
          windMph: body.data.wind_mph,
          windFromDeg: body.data.wind_from_deg,
          elevationChangeFt: body.data.elevation_change_ft,
          temperatureF: body.data.temperature_f,
          altitudeFt: body.data.altitude_ft,
        },
        distancesByClub(sessions.flatMap((s) => s.shots)),
      );
      return c.json({
        plays_like_yd: r.playsLikeYd,
        club: r.club,
        carry_yd: r.carryYd,
        difference_yd: r.differenceYd,
        source: r.source,
      });
    } catch (e) {
      if (e instanceof RangeError) return error(c, 400, "invalid_request", e.message);
      throw e;
    }
  });

  app.get("/v1/clubs", (c) => c.json({ data: CLUBS.map((club) => clubJson(describeClub(club))) }));

  app.get("/v1/clubs/:club_id", (c) => {
    const club = getClub(c.req.param("club_id"));
    if (!club) return error(c, 404, "not_found", `No club with id \`${c.req.param("club_id")}\`.`);
    return c.json(clubJson(describeClub(club)));
  });

  app.post("/v1/sessions", async (c) => {
    const body = ImportBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return error(c, 400, "invalid_request", z.prettifyError(body.error));
    try {
      const session = store.add(importSession(body.data.format, body.data.data, body.data.name));
      return c.json(session, 201);
    } catch (e) {
      if (e instanceof ImportError) return error(c, 400, "import_failed", e.message);
      throw e;
    }
  });

  app.get("/v1/sessions", (c) => c.json({ data: store.list().map(sessionSummary) }));

  app.get("/v1/sessions/:session_id", (c) => {
    const session = store.get(c.req.param("session_id"));
    if (!session) return error(c, 404, "not_found", `No session with id \`${c.req.param("session_id")}\`.`);
    return c.json(session);
  });

  app.get("/v1/distances", (c) => {
    const sessionId = c.req.query("session_id");
    const sessions = sessionId ? [store.get(sessionId)].filter((s): s is Session => !!s) : store.list();
    if (sessionId && sessions.length === 0) return error(c, 404, "not_found", `No session with id \`${sessionId}\`.`);
    const distances = distancesByClub(sessions.flatMap((s) => s.shots));
    return c.json({
      data: distances.map((d) => ({
        club: d.club,
        shots: d.shots,
        carry_yd: d.carryYd,
        carry_std_dev_yd: d.carryStdDevYd,
        min_carry_yd: d.minCarryYd,
        max_carry_yd: d.maxCarryYd,
      })),
    });
  });

  app.notFound((c) => error(c, 404, "not_found", "Route not found."));
  return app;
}
