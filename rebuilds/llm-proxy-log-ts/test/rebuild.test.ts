/** What the original's own tests cannot check from outside Python, or do not check at all.
 *  Names start with the R-id they prove. Run: node --test test/*.test.ts */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { builtinModules } from "node:module";
import { createServer as createSocket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { Pacer } from "../demo/team.ts";
import { RateLimiter } from "../src/gateway.ts";

const ROOT = join(import.meta.dirname, "..");
const tmp = mkdtempSync(join(tmpdir(), "rebuild-"));
const children: ChildProcess[] = [];
const servers: Server[] = [];
after(() => {
  children.forEach((c) => c.kill());
  servers.forEach((s) => s.close());
  rmSync(tmp, { recursive: true, force: true });
});

const freePort = () => new Promise<number>((resolve) => {
  const s = createSocket().listen(0, "127.0.0.1", () => {
    const { port } = s.address() as { port: number };
    s.close(() => resolve(port));
  });
});

async function start(script: string, portName: string, path: string, env: Record<string, string>, args: string[] = []) {
  const port = await freePort();
  children.push(spawn(process.execPath, ["--no-warnings", join(ROOT, script), ...args], { env: { ...process.env, [portName]: String(port), ...env }, stdio: "ignore" }));
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100 && !(await fetch(url + path).then((r) => r.ok, () => false)); i++) await sleep(50);
  return url;
}

/** A provider that keeps what it received; `reply` decides what it answers. */
async function provider(reply: (request: any) => [number, unknown] | null = () => null) {
  const seen: any[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    if (req.method === "GET") return res.writeHead(404).end("{}");
    const request = JSON.parse(body);
    seen.push(request);
    const [status, answer] = reply(request) ?? [200, { model: request.model, choices: [{ message: { role: "assistant", content: "pong" }, finish_reason: "stop" }] }];
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(answer));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  servers.push(server);
  return { seen, url: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1` };
}

let n = 0;
async function proxy(upstream: string, env: Record<string, string> = {}) {
  const db = join(tmp, `${n++}.db`);
  const url = await start("src/proxy.ts", "PROXY_PORT", "/healthz", {
    OPENROUTER_API_KEY: "sk-real-provider-key", UPSTREAM_BASE_URL: upstream, PROXY_LOG_DB: db, GATEWAY_DB: `${db}.gateway`, GATEWAY_BACKOFF_S: "0.01", ...env,
  });
  const chat = async (body: object, headers: Record<string, string> = {}) => {
    const r = await fetch(`${url}/v1/chat/completions`, { method: "POST", headers, body: JSON.stringify({ model: "m:free", messages: [{ role: "user", content: "hi" }], ...body }) });
    return { status: r.status, body: (await r.json()) as any };
  };
  const rows = () => new DatabaseSync(db, { readOnly: true }).prepare("SELECT * FROM calls ORDER BY id").all() as any[];
  return { chat, rows };
}

test("R007 a derived session id does not depend on the language that computed it", async () => {
  const p = await proxy((await provider()).url);
  await p.chat({ messages: [{ role: "user", content: "Rückerstattung für Zoë?" }] }, { "X-Agent-User": "omar" });
  // hashlib.sha256(("omar" + "\0" + json.dumps("Rückerstattung für Zoë?")).encode()).hexdigest()[:12]
  assert.equal(p.rows()[0].session, "auto-839e30aec78f");
});

test("R013 the client's own key is redacted from bodies too", async () => {
  const p = await proxy((await provider()).url);
  await p.chat({ messages: [{ role: "user", content: "is client-key-12345 valid?" }] }, { Authorization: "Bearer client-key-12345" });
  assert.ok(!JSON.stringify(p.rows()).includes("client-key-12345"));
});

test("R020 a call that finds no slot in time is refused", async () => {
  const p = await proxy((await provider()).url, { GATEWAY_FREE_RPM: "1", GATEWAY_MAX_WAIT_S: "0.1" });
  assert.equal((await p.chat({})).status, 200);
  const second = await p.chat({});
  assert.deepEqual([second.status, second.body.error.metadata.gateway, p.rows()[1].route], [429, "rate_limit", "refused"]);
});

test("R020 the limiter waits for the window to move", async () => {
  const limiter = new RateLimiter(2, 300);
  const started = performance.now();
  for (let i = 0; i < 3; i++) assert.ok(await limiter.acquire(5000));
  assert.ok(performance.now() - started >= 290);
});

test("R022 the fallback is asked for the least reasoning, never for none", async () => {
  const up = await provider((r) => (r.model === "m:free" ? [504, { error: { code: 504, message: "timeout" } }] : null));
  const p = await proxy(up.url, { GATEWAY_FALLBACK_MODEL: "paid" });
  await p.chat({ reasoning: { enabled: false } });
  assert.deepEqual(up.seen.map((r) => [r.model, r.reasoning]), [["m:free", { enabled: false }], ["paid", { effort: "low" }]]);
});

test("R022 without a configured fallback a free call never becomes a paid one", async () => {
  const up = await provider(() => [429, { error: { code: 429, message: "Rate limit exceeded: free-models-per-day" } }]);
  const p = await proxy(up.url);
  assert.equal((await p.chat({})).status, 429);
  const second = await p.chat({});
  assert.deepEqual([second.status, second.body.error.metadata.gateway], [429, "daily_cap"]);
  assert.deepEqual(up.seen.map((r) => r.model), ["m:free"]);
});

test("R024 replay does not hand a streamed answer to a caller who did not ask for one", async () => {
  const up = await provider();
  const p = await proxy(up.url, { GATEWAY_CACHE: "replay" });
  await p.chat({ stream: true });
  await p.chat({});
  await p.chat({});
  assert.deepEqual(p.rows().map((r) => r.route), ["primary", "primary", "cache"]);
});

test("R042 the dashboard opens the original demo.db unchanged", async () => {
  const url = await start("src/dashboard.ts", "DASHBOARD_PORT", "/", {}, ["--demo"]);
  const calls: any = await (await fetch(`${url}/api/calls`)).json();
  assert.equal(calls.length, 130);
  assert.equal(new Set(calls.map((c: any) => c.session)).size, 48);
  assert.equal(new Set(calls.map((c: any) => c.user)).size, 4);
});

test("R043 the pacer leaves the asked-for gap between calls", async () => {
  const pacer = new Pacer(0.2);
  const started = performance.now();
  for (let i = 0; i < 3; i++) await pacer.wait();
  assert.ok(performance.now() - started >= 380);
});

test("R100 R101 every import is a Node built-in or a file of this rebuild", () => {
  for (const file of ["src", "demo"].flatMap((d) => readdirSync(join(ROOT, d)).map((f) => join(ROOT, d, f))).filter((f) => f.endsWith(".ts"))) {
    for (const [, name] of readFileSync(file, "utf8").matchAll(/\bfrom "([^"]+)"/g)) {
      const local = name.startsWith(".") && join(file, "..", name);
      assert.ok(local ? local.startsWith(ROOT) && existsSync(local) : builtinModules.includes(name.replace("node:", "")) || name.startsWith("node:"), `${file}: ${name}`);
    }
  }
});

test("R103 the proxy listens on 127.0.0.1 unless told otherwise", () => {
  assert.match(readFileSync(join(ROOT, "src/proxy.ts"), "utf8"), /PROXY_HOST \?\? "127\.0\.0\.1"/);
});
