import { randomUUID } from "node:crypto";
import type { Session } from "../shots/schema.js";
import { parseLooperCsv } from "./looperCsv.js";

export { ImportError, LOOPER_CSV_COLUMNS, parseLooperCsv } from "./looperCsv.js";

/** Supported import formats. Device-specific importers will be added here. */
export const IMPORT_FORMATS = ["looper-csv"] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];

export function importSession(format: ImportFormat, data: string, name?: string): Session {
  const shots = parseLooperCsv(data);
  return { id: `ses_${randomUUID().slice(0, 8)}`, source: format, imported_at: new Date().toISOString(), name, shots };
}
