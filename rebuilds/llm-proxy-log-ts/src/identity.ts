/** Who is calling: the X-Agent-* headers and their fallbacks (contract K-agent-headers@1). */
import { createHash } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

export interface Identity {
  user: string;
  agent: string;
  dept: string | null;
  session: string | null;
  key_id: string | null;
  labels: string | null;
}

export const isIdentityHeader = (name: string) => name.startsWith("x-agent-") || name === "x-session-id";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const bearerToken = (h: IncomingHttpHeaders) => /^Bearer\s+(.+)$/i.exec(h.authorization ?? "")?.[1].trim();

/** JSON as Python's json.dumps(value, sort_keys=True) writes it. The derived session id is a hash of
 *  this text, so another language has to produce the same bytes to give a conversation the same id. */
function pythonJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(pythonJson).join(", ")}]`;
  if (v && typeof v === "object") {
    return `{${Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${pythonJson(k)}: ${pythonJson(x)}`).join(", ")}}`;
  }
  return JSON.stringify(v ?? null).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

function derivedSession(agent: string, body: any): string | null {
  if (!Array.isArray(body?.messages)) return null;
  const first = body.messages.find((m: any) => m?.role === "user");
  return first ? "auto-" + sha256(`${agent}\0${pythonJson(first.content)}`).slice(0, 12) : null;
}

export function identify(headers: IncomingHttpHeaders, body: unknown): Identity {
  const get = (name: string) => (headers[name] as string | undefined) || null;
  const token = bearerToken(headers);
  const key_id = token ? sha256(token).slice(0, 8) : null;
  const user = get("x-agent-user") ?? (key_id ? `key:${key_id}` : "anonymous");
  const agent = get("x-agent-id") ?? user;
  const labels = Object.entries(headers)
    .filter(([n]) => n.startsWith("x-agent-") && !["x-agent-user", "x-agent-id", "x-agent-dept"].includes(n))
    .map(([n, v]) => [n.slice("x-agent-".length), v]);
  return {
    user, agent, key_id,
    dept: get("x-agent-dept"),
    session: get("x-session-id") ?? derivedSession(agent, body),
    labels: labels.length ? JSON.stringify(Object.fromEntries(labels)) : null,
  };
}
