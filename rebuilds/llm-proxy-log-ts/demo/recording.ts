/** Saves a log as JSON and loads it back, so the dashboard has data without a key.
 *
 *    node demo/recording.ts export logs/proxy.db demo/data/team-day.json
 *    node demo/recording.ts load [files] [--db logs/proxy.db] [--redate-days 7] [--anchor 2026-11-13] */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { COLUMNS, insertCall, JSON_COLUMNS, openLog, timestamp } from "../src/logstore.ts";
import { parseJson } from "../src/upstream.ts";

const DAY = 86_400_000;
const DATA = join(import.meta.dirname, "data");

/** A small seeded generator (mulberry32), so the same recording is always spread the same way. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function exportLog(dbPath: string, outPath: string): number {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const rows = db.prepare(`SELECT ${Object.keys(COLUMNS).map((c) => `"${c}"`)} FROM calls ORDER BY id`).all();
  for (const r of rows) for (const c of JSON_COLUMNS) if (typeof r[c] === "string") r[c] = parseJson(r[c]) ?? r[c];
  writeFileSync(outPath, JSON.stringify(rows, null, 1));
  return rows.length;
}

/** Adds the recorded sessions the log does not have yet; returns how many calls that was. With
 *  redateDays, each session moves as a whole to one of the days ending at `anchor`. */
export function load(files: string[], dbPath: string, redateDays = 0, anchor = timestamp().slice(0, 10)): number {
  const db = openLog(dbPath);
  const present = new Set(db.prepare("SELECT DISTINCT session FROM calls").all().map((r) => r.session));
  const random = seeded(7);
  const shift = new Map<string, number>();
  let added = 0;
  db.exec("BEGIN");
  for (const recorded of files.flatMap((f) => JSON.parse(readFileSync(f, "utf8")))) {
    if (present.has(recorded.session)) continue;
    const row = { ...recorded };
    if (redateDays) {
      if (!shift.has(row.session)) {
        const day = Date.parse(anchor) - Math.floor(random() * redateDays) * DAY;
        shift.set(row.session, day - Date.parse(row.ts.slice(0, 10)));
      }
      row.ts = timestamp(Date.parse(row.ts) + shift.get(row.session)!);
      row.labels = { ...row.labels, redated: true };
    }
    for (const c of JSON_COLUMNS) if (row[c] != null && typeof row[c] !== "string") row[c] = JSON.stringify(row[c]);
    insertCall(db, row);
    added++;
  }
  db.exec("COMMIT");
  db.close();
  return added;
}

if (import.meta.main) {
  const { positionals: [command, ...files], values } = parseArgs({
    allowPositionals: true,
    options: { db: { type: "string" }, "redate-days": { type: "string" }, anchor: { type: "string" } },
  });
  if (command === "export" && files.length === 2) {
    console.log(`${files[1]}: ${exportLog(files[0], files[1])} calls`);
  } else if (command === "load") {
    const recorded = files.length ? files : readdirSync(DATA).filter((f) => f.endsWith(".json")).sort().map((f) => join(DATA, f));
    const db = values.db ?? process.env.PROXY_LOG_DB ?? "logs/proxy.db";
    console.log(`${db}: added ${load(recorded, db, Number(values["redate-days"] ?? 0), values.anchor)} recorded calls`);
  } else {
    console.error("usage: recording.ts export <log.db> <out.json> | load [files] [--db FILE] [--redate-days N] [--anchor DAY]");
    process.exit(2);
  }
}
