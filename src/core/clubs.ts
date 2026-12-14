import { simulateFlight } from "./flight.js";

export interface ClubProfile {
  /** Stable identifier, such as `7i` or `driver`. */
  id: string;
  name: string;
  /** Typical static loft, in degrees. */
  loftDeg: number;
  /** Tour-average ball speed, in mph. */
  ballSpeed: number;
  /** Tour-average launch angle, in degrees. */
  launchAngle: number;
  /** Tour-average spin, in rpm. */
  spin: number;
}

/** Default club profiles, based on published tour-average launch data. Ordered longest to shortest. */
export const CLUBS: readonly ClubProfile[] = [
  { id: "driver", name: "Driver", loftDeg: 10.5, ballSpeed: 167, launchAngle: 10.9, spin: 2686 },
  { id: "3w", name: "3 wood", loftDeg: 15, ballSpeed: 158, launchAngle: 9.2, spin: 3655 },
  { id: "5w", name: "5 wood", loftDeg: 18, ballSpeed: 152, launchAngle: 9.4, spin: 4350 },
  { id: "hybrid", name: "Hybrid", loftDeg: 21, ballSpeed: 146, launchAngle: 10.2, spin: 4437 },
  { id: "3i", name: "3 iron", loftDeg: 21, ballSpeed: 142, launchAngle: 10.4, spin: 4630 },
  { id: "4i", name: "4 iron", loftDeg: 24, ballSpeed: 137, launchAngle: 11.0, spin: 4836 },
  { id: "5i", name: "5 iron", loftDeg: 27, ballSpeed: 132, launchAngle: 12.1, spin: 5361 },
  { id: "6i", name: "6 iron", loftDeg: 30, ballSpeed: 127, launchAngle: 14.1, spin: 6231 },
  { id: "7i", name: "7 iron", loftDeg: 34, ballSpeed: 120, launchAngle: 16.3, spin: 7097 },
  { id: "8i", name: "8 iron", loftDeg: 38, ballSpeed: 115, launchAngle: 18.1, spin: 7998 },
  { id: "9i", name: "9 iron", loftDeg: 42, ballSpeed: 109, launchAngle: 20.4, spin: 8647 },
  { id: "pw", name: "Pitching wedge", loftDeg: 46, ballSpeed: 102, launchAngle: 24.2, spin: 9304 },
];

export const CLUB_IDS = CLUBS.map((c) => c.id);

export function getClub(id: string): ClubProfile | undefined {
  return CLUBS.find((c) => c.id === id.toLowerCase());
}

/** A club profile with its simulated carry and total distance. */
export function describeClub(club: ClubProfile) {
  const flight = simulateFlight(club);
  return { ...club, typicalCarryYd: flight.carryYd, typicalTotalYd: flight.totalYd };
}

/** Sort key that orders clubs longest to shortest; unknown clubs sort last. */
export function clubOrder(id: string): number {
  const i = CLUB_IDS.indexOf(id.toLowerCase());
  return i === -1 ? CLUB_IDS.length : i;
}
