import { z } from "zod";

/**
 * Open Shot Format v0.1: one launch monitor shot, normalized.
 * Field names carry their units so files from any device read the same way.
 */
export const ShotSchema = z.object({
  club: z.string().min(1).describe("Club identifier, such as `7i` or `driver`."),
  ball_speed_mph: z.number().positive(),
  launch_angle_deg: z.number(),
  spin_rpm: z.number().nonnegative(),
  spin_axis_deg: z.number().optional(),
  carry_yd: z.number().nonnegative().optional().describe("Measured carry, if the device reports it."),
  total_yd: z.number().nonnegative().optional(),
  offline_yd: z.number().optional().describe("Right (+) or left (-) of the target line."),
  timestamp: z.string().datetime({ offset: true }).optional(),
});
export type Shot = z.infer<typeof ShotSchema>;

export const SessionSchema = z.object({
  id: z.string(),
  source: z.string().describe("Importer that produced the session, such as `looper-csv`."),
  imported_at: z.string(),
  name: z.string().optional(),
  shots: z.array(ShotSchema),
});
export type Session = z.infer<typeof SessionSchema>;
