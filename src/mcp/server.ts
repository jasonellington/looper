#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { CLUBS, describeClub } from "../core/clubs.js";
import { distancesByClub } from "../core/distances.js";
import { simulateFlight } from "../core/flight.js";
import { playsLike } from "../core/playsLike.js";
import { recommendClub } from "../core/recommend.js";
import { IMPORT_FORMATS, importSession } from "../importers/index.js";
import { SessionStore } from "../store.js";
import { VERSION } from "../version.js";

const store = new SessionStore();
const server = new McpServer({ name: "looper", version: VERSION });

/** Tool results use the same snake_case field names as the REST API. */
function snake(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(snake);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), snake(v)]),
    );
  }
  return value;
}
const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(snake(value), null, 2) }] });
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });

server.registerTool(
  "simulate_shot",
  {
    title: "Simulate shot",
    description:
      "Simulate a golf shot's flight from launch monitor numbers, optionally in wind, heat or cold, and at altitude. Returns carry, total, apex, descent angle, and curve.",
    inputSchema: {
      ball_speed: z.number().describe("Ball speed in mph"),
      launch_angle: z.number().describe("Launch angle in degrees"),
      spin: z.number().describe("Total spin in rpm"),
      spin_axis: z.number().optional().describe("Spin axis tilt in degrees; positive curves right"),
      conditions: z
        .object({
          wind_mph: z.number().min(0).max(60).optional().describe("Wind speed in mph"),
          wind_from_deg: z
            .number()
            .min(0)
            .max(360)
            .optional()
            .describe("Where the wind comes from: 0 headwind, 90 from the right, 180 tailwind, 270 from the left"),
          temperature_f: z.number().min(-20).max(120).optional().describe("Air temperature in °F"),
          altitude_ft: z.number().min(-1500).max(15000).optional().describe("Altitude above sea level in feet"),
        })
        .optional()
        .describe("Weather and altitude; omit for 70°F at sea level with no wind"),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    try {
      const { trajectory: _t, ...result } = simulateFlight({
        ballSpeed: args.ball_speed,
        launchAngle: args.launch_angle,
        spin: args.spin,
        spinAxis: args.spin_axis,
      }, {
        windMph: args.conditions?.wind_mph,
        windFromDeg: args.conditions?.wind_from_deg,
        temperatureF: args.conditions?.temperature_f,
        altitudeFt: args.conditions?.altitude_ft,
      });
      return json(result);
    } catch (e) {
      return fail((e as Error).message);
    }
  },
);

server.registerTool(
  "plays_like",
  {
    title: "Plays-like distance",
    description:
      "How far a shot effectively plays after wind, elevation change, temperature, and altitude. Use before recommending a club.",
    inputSchema: {
      distance_yd: z.number().describe("Measured distance to the target in yards"),
      wind_mph: z.number().optional().describe("Wind speed in mph"),
      wind_from_deg: z
        .number()
        .optional()
        .describe("Where the wind comes from relative to the target line: 0 headwind, 90 from the right, 180 tailwind, 270 from the left"),
      elevation_change_ft: z.number().optional().describe("Target height minus player height in feet; positive is uphill"),
      temperature_f: z.number().optional().describe("Air temperature in °F"),
      altitude_ft: z.number().optional().describe("Course altitude above sea level in feet"),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    try {
      return json(
        playsLike({
          distanceYd: args.distance_yd,
          windMph: args.wind_mph,
          windFromDeg: args.wind_from_deg,
          elevationChangeFt: args.elevation_change_ft,
          temperatureF: args.temperature_f,
          altitudeFt: args.altitude_ft,
        }),
      );
    } catch (e) {
      return fail((e as Error).message);
    }
  },
);

server.registerTool(
  "recommend_club",
  {
    title: "Recommend a club",
    description:
      "Pick a club for a shot: adjusts the distance for conditions, then chooses the club whose carry is closest. Uses the golfer's imported distances when there are any, otherwise tour averages.",
    inputSchema: {
      distance_yd: z.number().describe("Measured distance to the target in yards"),
      wind_mph: z.number().optional().describe("Wind speed in mph"),
      wind_from_deg: z
        .number()
        .optional()
        .describe("Where the wind comes from relative to the target line: 0 headwind, 90 from the right, 180 tailwind, 270 from the left"),
      elevation_change_ft: z.number().optional().describe("Target height minus player height in feet; positive is uphill"),
      temperature_f: z.number().optional().describe("Air temperature in °F"),
      altitude_ft: z.number().optional().describe("Course altitude above sea level in feet"),
      session_id: z.string().optional().describe("Use distances from one session only; omit to use every session"),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const sessions = args.session_id ? store.list().filter((s) => s.id === args.session_id) : store.list();
    if (args.session_id && sessions.length === 0) return fail(`No session with id '${args.session_id}'.`);
    try {
      return json(
        recommendClub(
          {
            distanceYd: args.distance_yd,
            windMph: args.wind_mph,
            windFromDeg: args.wind_from_deg,
            elevationChangeFt: args.elevation_change_ft,
            temperatureF: args.temperature_f,
            altitudeFt: args.altitude_ft,
          },
          distancesByClub(sessions.flatMap((s) => s.shots)),
        ),
      );
    } catch (e) {
      return fail((e as Error).message);
    }
  },
);

server.registerTool(
  "list_clubs",
  {
    title: "List clubs",
    description: "Default club profiles with tour-average launch numbers and typical carry. Use as a baseline when the golfer has no data.",
    annotations: { readOnlyHint: true },
  },
  async () => json(CLUBS.map(describeClub)),
);

server.registerTool(
  "import_session",
  {
    title: "Import session",
    description: "Import a range or sim session from a CSV file path or raw CSV text in Looper CSV format.",
    inputSchema: {
      path: z.string().optional().describe("Absolute path to a CSV file"),
      csv: z.string().optional().describe("Raw CSV text, if no path is given"),
      format: z.enum(IMPORT_FORMATS).default("looper-csv"),
      name: z.string().optional().describe("A label for the session, such as 'Tuesday range'"),
    },
  },
  async (args) => {
    try {
      const data = args.path ? readFileSync(args.path, "utf8") : args.csv;
      if (!data) return fail("Provide either `path` or `csv`.");
      const session = store.add(importSession(args.format, data, args.name));
      return json({ id: session.id, name: session.name, shots: session.shots.length });
    } catch (e) {
      return fail((e as Error).message);
    }
  },
);

server.registerTool(
  "list_sessions",
  {
    title: "List sessions",
    description: "List imported sessions with their ids and shot counts.",
    annotations: { readOnlyHint: true },
  },
  async () => json(store.list().map((s) => ({ id: s.id, name: s.name, imported_at: s.imported_at, shots: s.shots.length }))),
);

server.registerTool(
  "get_my_distances",
  {
    title: "Get my distances",
    description:
      "The golfer's real carry distance per club from their imported sessions: average, spread, and range. Prefer this over list_clubs when recommending a club.",
    inputSchema: {
      session_id: z.string().optional().describe("Limit to one session; omit to use every session"),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const sessions = args.session_id ? store.list().filter((s) => s.id === args.session_id) : store.list();
    if (sessions.length === 0) return fail("No sessions found. Import one with import_session first.");
    return json(distancesByClub(sessions.flatMap((s) => s.shots)));
  },
);

await server.connect(new StdioServerTransport());
