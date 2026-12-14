import { ShotSchema, type Shot } from "../shots/schema.js";

export const LOOPER_CSV_COLUMNS = [
  "club",
  "ball_speed_mph",
  "launch_angle_deg",
  "spin_rpm",
  "spin_axis_deg",
  "carry_yd",
  "total_yd",
  "offline_yd",
  "timestamp",
] as const;

const REQUIRED = ["club", "ball_speed_mph", "launch_angle_deg", "spin_rpm"];
const NUMERIC = new Set(LOOPER_CSV_COLUMNS.filter((c) => c !== "club" && c !== "timestamp"));

export class ImportError extends Error {}

/** Parse a Looper CSV file: a header row of Open Shot Format field names, then one shot per row. */
export function parseLooperCsv(text: string): Shot[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "" && !l.startsWith("#"));
  if (lines.length === 0) throw new ImportError("CSV is empty");

  const header = splitRow(lines[0]).map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) throw new ImportError(`Missing required columns: ${missing.join(", ")}`);

  return lines.slice(1).map((line, i) => {
    const cells = splitRow(line);
    const raw: Record<string, unknown> = {};
    header.forEach((col, j) => {
      const value = cells[j]?.trim();
      if (value === undefined || value === "") return;
      raw[col] = NUMERIC.has(col as never) ? Number(value) : value;
    });
    const parsed = ShotSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ImportError(`Row ${i + 2}: ${parsed.error.issues.map((e) => `${e.path.join(".")} ${e.message}`).join("; ")}`);
    }
    return { ...parsed.data, club: parsed.data.club.toLowerCase() };
  });
}

/** Split one CSV row, honoring double-quoted fields. */
function splitRow(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
