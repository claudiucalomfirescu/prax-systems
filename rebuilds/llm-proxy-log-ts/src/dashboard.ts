/** The dashboard: one page and two JSON routes over the log, opened read-only.
 *
 *    node src/dashboard.ts          -> http://127.0.0.1:8091, reads logs/proxy.db
 *    node src/dashboard.ts --demo   -> the recorded demo log, no setup */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { COLUMNS, JSON_COLUMNS } from "./logstore.ts";
import { parseJson } from "./upstream.ts";

const env = process.env;
const DB = process.argv.includes("--demo") ? join(import.meta.dirname, "../demo/data/demo.db") : (env.PROXY_LOG_DB ?? "logs/proxy.db");
const HOST = env.DASHBOARD_HOST ?? "127.0.0.1";
const PORT = Number(env.DASHBOARD_PORT ?? 8091);
const BODIES = ["request", "response", "usage"];

/** Every matching call, with the columns an older file lacks as null. No log yet means no calls. */
function calls(where: string, args: string[], skip: string[]) {
  if (!existsSync(DB)) return [];
  const db = new DatabaseSync(DB, { readOnly: true });
  try {
    const have = new Set(db.prepare("PRAGMA table_info(calls)").all().map((c) => c.name));
    if (!have.size) return [];
    const list = ["id", ...Object.keys(COLUMNS)].filter((c) => !skip.includes(c)).map((c) => (have.has(c) ? `"${c}"` : `NULL AS "${c}"`));
    return db.prepare(`SELECT ${list} FROM calls ${where} ORDER BY ts, id`).all(...args).map((row) => {
      for (const c of JSON_COLUMNS) if (typeof row[c] === "string") row[c] = parseJson(row[c]) ?? row[c];
      return row;
    });
  } finally {
    db.close();
  }
}

const unescape = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

createServer((req, res) => {
  const send = (status: number, type: string, body: string | Buffer) =>
    res.writeHead(status, { "content-type": type, "cache-control": "no-store" }).end(body);
  const json = (v: unknown) => send(200, "application/json; charset=utf-8", JSON.stringify(v));
  const pathname = req.url!.split("?")[0];
  if (pathname === "/") return send(200, "text/html; charset=utf-8", readFileSync(join(import.meta.dirname, "page.html")));
  if (pathname === "/api/calls") return json(calls("", [], BODIES));
  if (pathname.startsWith("/api/session/")) return json(calls("WHERE session = ?", [unescape(pathname.slice(13))], []));
  send(404, "text/plain", "not found");
}).listen(PORT, HOST, () => console.log(`dashboard on http://${HOST}:${PORT}/ (${DB})`));
