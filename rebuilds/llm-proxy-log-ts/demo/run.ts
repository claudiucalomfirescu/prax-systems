/** The whole demo in one command: start the proxy, run the team through it, leave the log for the dashboard.
 *
 *    node demo/run.ts --offline            # no key: a local fake LLM answers
 *    node demo/run.ts --live [--pace 15]   # the real provider, OPENROUTER_API_KEY, a free model
 *    ... --only 4                          # just the first four sessions */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { startFakeLlm } from "./fake-llm.ts";
import { runTeam } from "./team.ts";

const { values: opt } = parseArgs({
  options: {
    offline: { type: "boolean" }, live: { type: "boolean" }, only: { type: "string" }, pace: { type: "string" },
    model: { type: "string", default: process.env.LLM_MODEL ?? "nvidia/nemotron-3.5-lightning:free" },
    port: { type: "string", default: process.env.PROXY_PORT ?? "8080" },
  },
});
if (!opt.offline === !opt.live) {
  console.error("choose one: --offline (no key) or --live (needs OPENROUTER_API_KEY)");
  process.exit(2);
}

const fake = opt.offline ? await startFakeLlm() : null;
const address = fake?.address() as { port: number } | undefined;
const offline = address && {
  UPSTREAM_BASE_URL: `http://127.0.0.1:${address.port}/v1`, OPENROUTER_API_KEY: "offline-demo",
  GATEWAY_CACHE: "off", GATEWAY_FREE_RPM: "10000", GATEWAY_DB: "logs/gateway-offline.db",
};
const proxy = spawn(process.execPath, [join(import.meta.dirname, "../src/proxy.ts")], {
  env: { ...process.env, PROXY_PORT: opt.port, ...offline }, stdio: ["ignore", "ignore", "inherit"],
});
const base = `http://127.0.0.1:${opt.port}`;
try {
  for (let i = 0; !(await fetch(`${base}/healthz`).then((r) => r.ok, () => false)); i++) {
    if (proxy.exitCode !== null || i > 100) throw new Error("the proxy did not start");
    await sleep(50);
  }
  await runTeam(`${base}/v1`, opt.model, Number(opt.pace ?? (opt.live ? 15 : 0)), opt.only ? Number(opt.only) : undefined);
  console.log(`\nlog: ${process.env.PROXY_LOG_DB ?? "logs/proxy.db"}   view it: node src/dashboard.ts`);
} finally {
  proxy.kill();
  fake?.close();
}
