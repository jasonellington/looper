import type { Shot } from "../shots/schema.js";
import { clubOrder } from "./clubs.js";
import { simulateFlight } from "./flight.js";

export interface ClubDistance {
  club: string;
  shots: number;
  /** Average carry, in yards. */
  carryYd: number;
  /** Carry standard deviation, in yards. */
  carryStdDevYd: number;
  /** Shortest and longest carry, in yards. */
  minCarryYd: number;
  maxCarryYd: number;
}

/**
 * Your real carry distance per club. Uses the measured carry when a shot has
 * one and simulates it from launch data when it doesn't.
 */
export function distancesByClub(shots: Shot[]): ClubDistance[] {
  const byClub = new Map<string, number[]>();
  for (const shot of shots) {
    const carry =
      shot.carry_yd ??
      simulateFlight({
        ballSpeed: shot.ball_speed_mph,
        launchAngle: shot.launch_angle_deg,
        spin: shot.spin_rpm,
        spinAxis: shot.spin_axis_deg,
      }).carryYd;
    byClub.set(shot.club, [...(byClub.get(shot.club) ?? []), carry]);
  }

  const r = (n: number) => Math.round(n * 10) / 10;
  return [...byClub.entries()]
    .map(([club, carries]) => {
      const mean = carries.reduce((a, b) => a + b, 0) / carries.length;
      const variance = carries.reduce((a, b) => a + (b - mean) ** 2, 0) / carries.length;
      return {
        club,
        shots: carries.length,
        carryYd: r(mean),
        carryStdDevYd: r(Math.sqrt(variance)),
        minCarryYd: r(Math.min(...carries)),
        maxCarryYd: r(Math.max(...carries)),
      };
    })
    .sort((a, b) => clubOrder(a.club) - clubOrder(b.club));
}
