import { airDensity, windVector, type Conditions } from "./air.js";

/** Launch conditions for a single shot, as a launch monitor reports them. */
export interface LaunchConditions {
  /** Ball speed off the face, in mph. */
  ballSpeed: number;
  /** Vertical launch angle, in degrees above horizontal. */
  launchAngle: number;
  /** Total spin, in rpm. */
  spin: number;
  /**
   * Spin axis tilt, in degrees. Positive tilts the axis right and curves the
   * ball right (a fade or slice for a right-handed golfer). Default 0.
   */
  spinAxis?: number;
}

export interface TrajectoryPoint {
  /** Seconds since impact. */
  t: number;
  /** Yards downrange. */
  x: number;
  /** Feet above the ground. */
  y: number;
  /** Yards right (+) or left (-) of the target line. */
  z: number;
}

export interface FlightResult {
  /** Downrange distance where the ball first lands, in yards. */
  carryYd: number;
  /** Estimated carry plus roll on a normal fairway, in yards. */
  totalYd: number;
  /** Estimated roll after landing, in yards. */
  rollYd: number;
  /** Peak height, in feet. */
  apexFt: number;
  /** Angle of descent at landing, in degrees below horizontal. */
  descentAngleDeg: number;
  /** Time from impact to landing, in seconds. */
  flightTimeS: number;
  /** Distance right (+) or left (-) of the target line at landing, in yards. */
  lateralYd: number;
  /** Sampled flight path, every 0.1 s. */
  trajectory: TrajectoryPoint[];
}

// Ball properties (USGA limits).
const BALL_MASS_KG = 0.04593;
const BALL_RADIUS_M = 0.021335;
const BALL_AREA_M2 = Math.PI * BALL_RADIUS_M ** 2;
const GRAVITY = 9.81;

// Aerodynamic model. Drag and lift scale with the spin factor
// S = (radius × angular velocity) / speed. Coefficients are fitted so that
// tour-average launch data reproduces tour-average carries within a few yards.
const DRAG_BASE = 0.20;
const DRAG_PER_SPIN_FACTOR = 0.28;
const LIFT_SCALE = 0.42;
const LIFT_EXPONENT = 0.4;
/** Spin decays exponentially with this time constant, in seconds. */
const SPIN_DECAY_S = 25;
/** Roll model: fraction of carry that rolls out, scaled by how shallow the landing is. */
const ROLL_FACTOR = 0.32;
const ROLL_CUTOFF_DEG = 52;

const DT = 0.001;
const MAX_TIME_S = 20;
const MPH_TO_MS = 0.44704;
const M_TO_YD = 1.0936133;
const M_TO_FT = 3.2808399;

type Vec = [number, number, number];

function cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function norm(a: Vec): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/**
 * Simulate a shot's flight from launch conditions.
 *
 * Coordinates: x is downrange, y is up, z is right of the target line.
 * The ball starts on the target line; start direction is not modeled yet,
 * so lateral movement comes from spin axis tilt and crosswind.
 * Wind is uniform at every height.
 */
export function simulateFlight(launch: LaunchConditions, conditions: Conditions = {}): FlightResult {
  validateLaunch(launch);

  const rho = airDensity(conditions);
  const wind = windVector(conditions);
  const k = (0.5 * rho * BALL_AREA_M2) / BALL_MASS_KG;

  const speed = launch.ballSpeed * MPH_TO_MS;
  const launchRad = (launch.launchAngle * Math.PI) / 180;
  const axisRad = ((launch.spinAxis ?? 0) * Math.PI) / 180;
  const omega0 = (launch.spin * 2 * Math.PI) / 60;
  // Backspin axis points along +z; tilting it moves the lift force sideways.
  const spinDir: Vec = [0, -Math.sin(axisRad), Math.cos(axisRad)];

  let pos: Vec = [0, 0, 0];
  let vel: Vec = [speed * Math.cos(launchRad), speed * Math.sin(launchRad), 0];
  let t = 0;
  let apex = 0;
  const trajectory: TrajectoryPoint[] = [{ t: 0, x: 0, y: 0, z: 0 }];
  let nextSample = 0.1;

  while (t < MAX_TIME_S) {
    // Aerodynamic forces depend on the ball's velocity relative to the air.
    const rel: Vec = [vel[0] - wind[0], vel[1] - wind[1], vel[2] - wind[2]];
    const v = norm(rel);
    const omega = omega0 * Math.exp(-t / SPIN_DECAY_S);
    const s = v > 0 ? (BALL_RADIUS_M * omega) / v : 0;
    const cd = DRAG_BASE + DRAG_PER_SPIN_FACTOR * s;
    const cl = LIFT_SCALE * Math.pow(s, LIFT_EXPONENT);

    const vHat: Vec = [rel[0] / v, rel[1] / v, rel[2] / v];
    const liftDir = cross(spinDir, vHat);
    const liftNorm = norm(liftDir) || 1;

    const acc: Vec = [
      -k * cd * v * rel[0] + (k * cl * v * v * liftDir[0]) / liftNorm,
      -k * cd * v * rel[1] + (k * cl * v * v * liftDir[1]) / liftNorm - GRAVITY,
      -k * cd * v * rel[2] + (k * cl * v * v * liftDir[2]) / liftNorm,
    ];

    const prev = pos;
    vel = [vel[0] + acc[0] * DT, vel[1] + acc[1] * DT, vel[2] + acc[2] * DT];
    pos = [pos[0] + vel[0] * DT, pos[1] + vel[1] * DT, pos[2] + vel[2] * DT];
    t += DT;
    apex = Math.max(apex, pos[1]);

    if (pos[1] < 0 && vel[1] < 0) {
      // Interpolate back to y = 0 for the landing point.
      const f = prev[1] / (prev[1] - pos[1]);
      const land: Vec = [
        prev[0] + (pos[0] - prev[0]) * f,
        0,
        prev[2] + (pos[2] - prev[2]) * f,
      ];
      const landT = t - DT + DT * f;
      trajectory.push(toPoint(landT, land));

      const horizontal = Math.hypot(vel[0], vel[2]);
      const descentAngleDeg = (Math.atan2(-vel[1], horizontal) * 180) / Math.PI;
      const carryYd = land[0] * M_TO_YD;
      const rollYd = estimateRoll(carryYd, descentAngleDeg);

      return {
        carryYd: round(carryYd, 1),
        totalYd: round(carryYd + rollYd, 1),
        rollYd: round(rollYd, 1),
        apexFt: round(apex * M_TO_FT, 1),
        descentAngleDeg: round(descentAngleDeg, 1),
        flightTimeS: round(landT, 2),
        lateralYd: round(land[2] * M_TO_YD, 1),
        trajectory,
      };
    }

    if (t >= nextSample) {
      trajectory.push(toPoint(t, pos));
      nextSample += 0.1;
    }
  }

  throw new Error("Ball did not land within 20 seconds; check the launch conditions.");
}

function estimateRoll(carryYd: number, descentAngleDeg: number): number {
  const shallowness = Math.min(Math.max((ROLL_CUTOFF_DEG - descentAngleDeg) / ROLL_CUTOFF_DEG, 0), 1);
  return carryYd * shallowness * ROLL_FACTOR;
}

function toPoint(t: number, p: Vec): TrajectoryPoint {
  return { t: round(t, 2), x: round(p[0] * M_TO_YD, 1), y: round(p[1] * M_TO_FT, 1), z: round(p[2] * M_TO_YD, 1) };
}

function round(n: number, places: number): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

export class InvalidLaunchError extends Error {}

function validateLaunch(launch: LaunchConditions): void {
  const checks: [boolean, string][] = [
    [launch.ballSpeed > 0 && launch.ballSpeed <= 250, "ballSpeed must be between 0 and 250 mph"],
    [launch.launchAngle > 0 && launch.launchAngle < 70, "launchAngle must be between 0 and 70 degrees"],
    [launch.spin >= 0 && launch.spin <= 15000, "spin must be between 0 and 15000 rpm"],
    [Math.abs(launch.spinAxis ?? 0) <= 45, "spinAxis must be between -45 and 45 degrees"],
  ];
  for (const [ok, message] of checks) {
    if (!ok) throw new InvalidLaunchError(message);
  }
}
