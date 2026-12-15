import { CLUBS, describeClub } from "./clubs.js";
import type { ClubDistance } from "./distances.js";
import { playsLike, type PlaysLikeInput } from "./playsLike.js";

export type RecommendationSource = "your_distances" | "tour_averages";

export interface ClubRecommendation {
  /** The distance the shot plays after adjusting for conditions, in yards. */
  playsLikeYd: number;
  /** The club whose carry is closest to the plays-like distance. */
  club: string;
  /** That club's carry, in yards. */
  carryYd: number;
  /** Carry minus plays-like distance, in yards. Positive means the club flies past the target. */
  differenceYd: number;
  /** Whether carries came from the golfer's sessions or from tour-average profiles. */
  source: RecommendationSource;
}

/**
 * Pick a club for a shot. Uses the golfer's own carries when `distances` has
 * any, otherwise the tour-average club profiles. Between two clubs, picks the
 * one whose carry is closest to the plays-like distance; on a tie, the longer one.
 */
export function recommendClub(input: PlaysLikeInput, distances: ClubDistance[] = []): ClubRecommendation {
  const { playsLikeYd } = playsLike(input);
  const source: RecommendationSource = distances.length > 0 ? "your_distances" : "tour_averages";
  const carries =
    source === "your_distances"
      ? distances.map((d) => ({ club: d.club, carryYd: d.carryYd }))
      : CLUBS.map((c) => ({ club: c.id, carryYd: describeClub(c).typicalCarryYd }));

  let best = carries[0]!;
  for (const c of carries) {
    const gap = Math.abs(c.carryYd - playsLikeYd);
    const bestGap = Math.abs(best.carryYd - playsLikeYd);
    if (gap < bestGap || (gap === bestGap && c.carryYd > best.carryYd)) best = c;
  }

  return {
    playsLikeYd,
    club: best.club,
    carryYd: best.carryYd,
    differenceYd: Math.round((best.carryYd - playsLikeYd) * 10) / 10,
    source,
  };
}
