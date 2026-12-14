/** Air conditions that affect ball flight. */
export interface Conditions {
  /** Air temperature in degrees Fahrenheit. Default 70. */
  temperatureF?: number;
  /** Elevation above sea level in feet. Default 0. */
  altitudeFt?: number;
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
