/** Air conditions that affect ball flight. */
export interface Conditions {
  /** Air temperature in degrees Fahrenheit. Default 70. */
  temperatureF?: number;
  /** Elevation above sea level in feet. Default 0. */
  altitudeFt?: number;
  /** Wind speed in mph. Default 0. */
  windMph?: number;
  /**
   * Direction the wind blows from, in degrees relative to the target line.
   * 0 is a headwind, 90 is from the right, 180 is a tailwind, 270 is from the left. Default 0.
   */
  windFromDeg?: number;
}

export const STANDARD_TEMPERATURE_F = 70;
export const STANDARD_ALTITUDE_FT = 0;

const SEA_LEVEL_PRESSURE_PA = 101_325;
const DRY_AIR_GAS_CONSTANT = 287.05;

/**
 * Air density in kg/m³ from temperature and altitude, using the
 * international standard atmosphere for pressure. Humidity is ignored:
 * its effect on carry is under a yard.
 */
export function airDensity(conditions: Conditions = {}): number {
  const temperatureF = conditions.temperatureF ?? STANDARD_TEMPERATURE_F;
  const altitudeFt = conditions.altitudeFt ?? STANDARD_ALTITUDE_FT;
  const altitudeM = altitudeFt * 0.3048;
  const pressure = SEA_LEVEL_PRESSURE_PA * Math.pow(1 - 2.25577e-5 * altitudeM, 5.25588);
  const kelvin = ((temperatureF - 32) * 5) / 9 + 273.15;
  return pressure / (DRY_AIR_GAS_CONSTANT * kelvin);
}

const MPH_TO_MS = 0.44704;

/** Wind as a velocity vector in m/s: x downrange, y up, z right of the target line. */
export function windVector(conditions: Conditions = {}): [number, number, number] {
  const speed = (conditions.windMph ?? 0) * MPH_TO_MS;
  const fromRad = ((conditions.windFromDeg ?? 0) * Math.PI) / 180;
  // Wind from the target (0°) blows back toward the golfer; wind from the right (90°) blows left.
  return [-speed * Math.cos(fromRad), 0, -speed * Math.sin(fromRad)];
}
