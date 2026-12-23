/** The log: one SQLite file, one table `calls`, one row per request (contract K-log-schema@1). */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Row = Record<string, string | number | null>;

export const COLUMNS: Record<string, string> = {
  ts: "TEXT", duration_ms: "INTEGER",
  user: "TEXT", agent: "TEXT", dept: "TEXT", session: "TEXT", key_id: "TEXT",
  method: "TEXT", path: "TEXT", status: "INTEGER",
  model: "TEXT", upstream_model: "TEXT", finish_reason: "TEXT",
  usage: "TEXT", prompt_tokens: "INTEGER", completion_tokens: "INTEGER", total_tokens: "INTEGER",
  cost_usd: "REAL", route: "TEXT", attempts: "INTEGER",
  error: "TEXT", request: "TEXT", response: "TEXT", labels: "TEXT", firewall_level: "TEXT",
};
export const JSON_COLUMNS = ["usage", "error", "request", "response", "labels"];

/** UTC, to the second: 2026-11-13T01:37:09Z */
export const timestamp = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 19) + "Z";

/** Open a log, creating it or adding the columns an older file lacks. */
export function openLog(path: string): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY)");
  const have = new Set(db.prepare("PRAGMA table_info(calls)").all().map((c) => c.name));
  for (const [name, type] of Object.entries(COLUMNS)) {
    if (!have.has(name)) db.exec(`ALTER TABLE calls ADD COLUMN "${name}" ${type}`);
  }
  for (const c of ["session", "user", "ts"]) db.exec(`CREATE INDEX IF NOT EXISTS calls_${c} ON calls("${c}")`);
  return db;
}

export function insertCall(db: DatabaseSync, row: Row): void {
  const names = Object.keys(row);
  db.prepare(`INSERT INTO calls (${names.map((n) => `"${n}"`)}) VALUES (${names.map(() => "?")})`).run(...Object.values(row));
}

/** Writes rows for the proxy. Never throws: a failed write must not change what the agent gets back. */
export class LogStore {
  #path: string;
  #db?: DatabaseSync;
  constructor(path: string) {
    this.#path = path;
  }
  write(row: Row): void {
    try {
      this.#db ??= openLog(this.#path);
      insertCall(this.#db, row);
    } catch (e) {
      console.error(`log write failed: ${e}`);
    }
  }
}
