import { STANDARD_ALTITUDE_FT, STANDARD_TEMPERATURE_F } from "./air.js";

export interface PlaysLikeInput {
  /** Measured distance to the target, in yards. */
  distanceYd: number;
  /** Wind speed, in mph. Default 0. */
  windMph?: number;
  /**
   * Direction the wind blows from, in degrees relative to your target line.
   * 0 is straight into your face (headwind), 90 is from your right,
   * 180 is straight behind you (tailwind), 270 is from your left. Default 0.
   */
  windFromDeg?: number;
  /** Target height minus your height, in feet. Positive is uphill. Default 0. */
  elevationChangeFt?: number;
  /** Air temperature, in degrees Fahrenheit. Default 70. */
  temperatureF?: number;
  /** Course elevation above sea level, in feet. Default 0. */
  altitudeFt?: number;
}

export interface PlaysLikeResult {
  distanceYd: number;
  playsLikeYd: number;
  /** Yards each factor adds (+) or removes (-). */
  adjustments: {
    windYd: number;
    elevationYd: number;
    temperatureYd: number;
    altitudeYd: number;
  };
  /** Crosswind component, in mph. Positive blows the ball left to right. */
  crosswindMph: number;
}

// Rules of thumb used by caddies and rangefinders with slope mode.
/** Headwind adds this fraction of the distance per mph. */
const HEADWIND_PER_MPH = 0.01;
/** Tailwind removes this fraction of the distance per mph. */
const TAILWIND_PER_MPH = 0.005;
/** Yards added per foot of elevation gain. */
const YARDS_PER_FOOT_ELEVATION = 1 / 3;
/** Fraction of distance added per degree F below standard. */
const TEMPERATURE_PER_DEG_F = 0.001;
/** Fraction of distance removed per foot of altitude. */
const ALTITUDE_PER_FT = 0.00002;

/** How far a shot effectively plays once wind, slope, temperature, and altitude are accounted for. */
export function playsLike(input: PlaysLikeInput): PlaysLikeResult {
  const d = input.distanceYd;
  if (!(d > 0 && d <= 400)) throw new RangeError("distanceYd must be between 0 and 400");

  const windMph = input.windMph ?? 0;
  const fromRad = ((input.windFromDeg ?? 0) * Math.PI) / 180;
  const headwindMph = windMph * Math.cos(fromRad);
  // Wind from the right (90°) blows the ball to the left, so negate.
  const crosswindMph = -windMph * Math.sin(fromRad);

  const windYd = headwindMph >= 0 ? d * HEADWIND_PER_MPH * headwindMph : d * TAILWIND_PER_MPH * headwindMph;
  const elevationYd = (input.elevationChangeFt ?? 0) * YARDS_PER_FOOT_ELEVATION;
  const temperatureYd = d * TEMPERATURE_PER_DEG_F * (STANDARD_TEMPERATURE_F - (input.temperatureF ?? STANDARD_TEMPERATURE_F));
  const altitudeYd = -d * ALTITUDE_PER_FT * ((input.altitudeFt ?? STANDARD_ALTITUDE_FT) - STANDARD_ALTITUDE_FT);

  const r = (n: number) => Math.round(n * 10) / 10;
  return {
    distanceYd: d,
    playsLikeYd: r(d + windYd + elevationYd + temperatureYd + altitudeYd),
    adjustments: { windYd: r(windYd), elevationYd: r(elevationYd), temperatureYd: r(temperatureYd), altitudeYd: r(altitudeYd) },
    crosswindMph: r(crosswindMph),
  };
}
