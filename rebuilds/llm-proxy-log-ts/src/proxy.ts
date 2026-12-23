/** The proxy: forwards /v1/... to the provider with the real key and logs every call.
 *
 *    OPENROUTER_API_KEY=... node src/proxy.ts     -> http://127.0.0.1:8080/v1 */
import { createServer, type IncomingMessage } from "node:http";
import { configFromEnv, Gateway, type Outcome } from "./gateway.ts";
import { bearerToken, identify, isIdentityHeader } from "./identity.ts";
import { LogStore, timestamp } from "./logstore.ts";
import { exchange, HOP_BY_HOP, jsonReply, parseJson, type Headers, type Reply } from "./upstream.ts";

const env = process.env;
const KEY = env.OPENROUTER_API_KEY ?? "";
if (!KEY) {
  console.error("Set OPENROUTER_API_KEY: the proxy is the only process that holds the provider key.");
  process.exit(1);
}
const on = (name: string) => !["off", "0", "false", "no"].includes((env[name] ?? "on").toLowerCase());
const UPSTREAM = (env.UPSTREAM_BASE_URL ?? "https://openrouter.ai/api/v1").replace(/\/+$/, "");
const HOST = env.PROXY_HOST ?? "127.0.0.1";
const PORT = Number(env.PROXY_PORT ?? 8080);
const log = on("PROXY_LOGGING") ? new LogStore(env.PROXY_LOG_DB ?? "logs/proxy.db") : null;
const gateway = on("PROXY_GATEWAY") ? new Gateway(UPSTREAM, KEY, configFromEnv()) : null;

type Answer = Omit<Outcome, "route"> & { route: Outcome["route"] | "passthrough" | null };

function forwardedHeaders(req: IncomingMessage): Headers {
  const kept = Object.entries(req.headers).filter(([k, v]) => v !== undefined && !HOP_BY_HOP.has(k) && !isIdentityHeader(k));
  return { ...(Object.fromEntries(kept) as Headers), authorization: `Bearer ${KEY}` };
}

async function answer(req: IncomingMessage, body: Buffer): Promise<Answer> {
  const path = req.url!.slice("/v1".length);
  const headers = forwardedHeaders(req);
  try {
    if (gateway && req.method === "POST" && path.split("?")[0] === "/chat/completions") return await gateway.chat(path, headers, body);
    const reply = await exchange(UPSTREAM + path, req.method!, headers, body);
    return { reply, route: gateway ? "passthrough" : null, model: parseJson(reply.body)?.model ?? null, attempts: 1, cost: null };
  } catch (e) {
    const reply = jsonReply(502, { error: { code: 502, message: `proxy could not reach provider: ${(e as Error).name}` } });
    return { reply, route: null, model: null, attempts: 1, cost: null };
  }
}

function record(req: IncomingMessage, body: Buffer, a: Answer, started: number): void {
  const secrets = [KEY, bearerToken(req.headers) ?? ""].filter((s) => s.length >= 8);
  const redact = (text: string) =>
    secrets.reduce((t, s) => t.replaceAll(s, "[REDACTED]"), text).replace(/Bearer [\w.~+/=-]{8,}/gi, "Bearer [REDACTED]");
  const json = (v: unknown) => (v == null ? null : redact(JSON.stringify(v)));
  const request = parseJson(body);
  const response = parseJson(a.reply.body);
  const { status } = a.reply;
  const error = response?.error ?? (status >= 400 ? { code: status, message: a.reply.body.toString().slice(0, 500) } : null);
  log!.write({
    ts: timestamp(started), duration_ms: Date.now() - started,
    ...identify(req.headers, request),
    method: req.method!, path: req.url!, status,
    model: request?.model ?? null, upstream_model: a.model,
    finish_reason: response?.choices?.[0]?.finish_reason ?? null,
    usage: json(response?.usage),
    prompt_tokens: response?.usage?.prompt_tokens ?? null,
    completion_tokens: response?.usage?.completion_tokens ?? null,
    total_tokens: response?.usage?.total_tokens ?? null,
    cost_usd: a.cost, route: a.route, attempts: a.attempts,
    error: json(error),
    request: redact(body.toString()), response: redact(a.reply.body.toString()),
  });
}

async function respond(req: IncomingMessage): Promise<Reply> {
  const started = Date.now();
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  if (req.url === "/healthz") return jsonReply(200, { ok: true, logging: !!log, gateway: !!gateway });
  if (gateway && req.method === "GET" && req.url === "/v1/gateway/status") return jsonReply(200, await gateway.status());
  if (!req.url!.startsWith("/v1/")) return jsonReply(404, { error: { code: 404, message: "not found: use /v1/..." } });
  const a = await answer(req, body);
  if (log) record(req, body, a, started);
  return a.reply;
}

createServer(async (req, res) => {
  const r = await respond(req).catch((e) => jsonReply(500, { error: { code: 500, message: `proxy error: ${e.name}` } }));
  res.writeHead(r.status, { ...r.headers, "content-length": r.body.length }).end(r.body);
}).listen(PORT, HOST, () => console.log(`proxy on http://${HOST}:${PORT}/v1 -> ${UPSTREAM}`));
