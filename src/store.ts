import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Session } from "./shots/schema.js";

/** Sessions live in a JSON file under LOOPER_DATA_DIR (default ~/.looper). */
export class SessionStore {
  private file: string;

  constructor(dataDir = process.env.LOOPER_DATA_DIR ?? join(homedir(), ".looper")) {
    mkdirSync(dataDir, { recursive: true });
    this.file = join(dataDir, "sessions.json");
  }

  list(): Session[] {
    try {
      return JSON.parse(readFileSync(this.file, "utf8")) as Session[];
    } catch {
      return [];
    }
  }

  get(id: string): Session | undefined {
    return this.list().find((s) => s.id === id);
  }

  add(session: Session): Session {
    writeFileSync(this.file, JSON.stringify([...this.list(), session], null, 2));
    return session;
  }

  /** Removes a session. Returns false if there was no session with that id. */
  delete(id: string): boolean {
    const sessions = this.list();
    const remaining = sessions.filter((s) => s.id !== id);
    if (remaining.length === sessions.length) return false;
    writeFileSync(this.file, JSON.stringify(remaining, null, 2));
    return true;
  }
}
