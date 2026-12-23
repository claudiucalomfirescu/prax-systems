/** The budget layer for chat completions: rate limit, retry, fall back, cap spend, cache (R-020 to R-025).
 *
 *  A model id ending in ":free" is free; any other model costs money. There is no default fallback:
 *  without GATEWAY_FALLBACK_MODEL the gateway never moves a free call to a paid model. */
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { exchange, jsonReply, parseJson, TimeoutError, type Headers, type Reply } from "./upstream.ts";

export type Route = "primary" | "fallback" | "direct" | "cache" | "refused";
export interface Outcome {
  reply: Reply;
  route: Route;
  model: string | null;
  attempts: number;
  cost: number | null;
}

export function configFromEnv(env = process.env) {
  const num = (name: string, fallback: number) => Number(env[`GATEWAY_${name}`] ?? fallback);
  return {
    primaryModel: env.GATEWAY_PRIMARY_MODEL ?? "nvidia/nemotron-3.5-lightning:free",
    fallbackModel: env.GATEWAY_FALLBACK_MODEL || null,
    freeRpm: num("FREE_RPM", 16),
    paidRpm: num("PAID_RPM", 60),
    maxWaitS: num("MAX_WAIT_S", 120),
    retries: num("RETRIES", 4),
    backoffS: num("BACKOFF_S", 2),
    freeTimeoutS: num("FREE_TIMEOUT_S", 90),
    freeReserve: num("FREE_RESERVE", 0),
    keyRefreshS: num("KEY_REFRESH_S", 60),
    spendCapUsd: num("SPEND_CAP_USD", 1),
    priceIn: num("PRICE_IN", 0),    // USD per million tokens, used when the provider reports no cost
    priceOut: num("PRICE_OUT", 0),
    cache: env.GATEWAY_CACHE ?? "record",  // off | record | replay | strict
    dbPath: env.GATEWAY_DB ?? "logs/gateway.db",
  };
}
export type Config = ReturnType<typeof configFromEnv>;

/** At most `limit` calls in any sliding window; the rest wait their turn. */
export class RateLimiter {
  readonly limit: number;
  #windowMs: number;
  #taken: number[] = [];
  constructor(limit: number, windowMs = 60_000) {
    this.limit = limit;
    this.#windowMs = windowMs;
  }
  load(): number {
    const now = performance.now();
    this.#taken = this.#taken.filter((t) => now - t < this.#windowMs);
    return this.#taken.length;
  }
  async acquire(maxWaitMs: number): Promise<boolean> {
    const deadline = performance.now() + maxWaitMs;
    while (this.load() >= this.limit) {
      const free = (this.#taken[0] ?? performance.now()) + this.#windowMs;
      if (free > deadline) return false;
      await sleep(Math.max(1, free - performance.now()));
    }
    this.#taken.push(performance.now());
    return true;
  }
}

/** The provider's error code. OpenRouter also reports errors inside a 200. */
const statusOf = (r: Reply): number => (r.status === 200 ? Number(parseJson(r.body)?.error?.code) || 200 : r.status);
const hitDailyCap = (r: Reply) => statusOf(r) === 429 && /per-day|daily/i.test(r.body.toString());
const nextUtcMidnight = () => new Date().setUTCHours(24, 0, 0, 0);
const isFree = (model: string) => model.endsWith(":free");
const refusal = (status: number, gateway: string, message: string) =>
  jsonReply(status, { error: { code: status, message, metadata: { gateway } } });

/** What a cached answer is an answer to. `stream` stays in: a streamed body is no use to a caller who did not ask for one. */
function cacheKey({ user, ...request }: any): string {
  const sorted = (_: string, v: any) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v;
  return createHash("sha256").update(JSON.stringify(request, sorted)).digest("hex");
}

export class Gateway {
  #upstream: string;
  #cfg: Config;
  #free: RateLimiter;
  #paid: RateLimiter;
  #db: DatabaseSync;
  #cappedUntil = 0;
  #key: { at: number; usage: number; atStart: number; remaining: number | null } | null = null;
  #keyHeaders: Headers;

  constructor(upstream: string, key: string, cfg: Config) {
    this.#upstream = upstream;
    this.#keyHeaders = { authorization: `Bearer ${key}` };
    this.#cfg = cfg;
    this.#free = new RateLimiter(cfg.freeRpm);
    this.#paid = new RateLimiter(cfg.paidRpm);
    mkdirSync(dirname(cfg.dbPath), { recursive: true });
    this.#db = new DatabaseSync(cfg.dbPath);
    this.#db.exec(`PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, ts TEXT, model TEXT, response TEXT);
      CREATE TABLE IF NOT EXISTS spend (ts TEXT, model TEXT, tokens INTEGER, cost_usd REAL)`);
  }

  async chat(path: string, headers: Headers, body: Buffer): Promise<Outcome> {
    const request = parseJson(body);
    if (typeof request?.model !== "string") {  // nothing to decide on: let the provider say what is wrong
      return { reply: await exchange(this.#upstream + path, "POST", headers, body), route: "direct", model: null, attempts: 1, cost: null };
    }
    const model: string = request.model;
    const { cache, fallbackModel } = this.#cfg;
    const key = cacheKey(request);

    if (cache === "replay" || cache === "strict") {
      const hit = this.#db.prepare("SELECT model, response FROM cache WHERE key = ?").get(key);
      if (hit) return this.#own(jsonReply(200, JSON.parse(String(hit.response))), "cache", String(hit.model));
      if (cache === "strict") return this.#own(refusal(504, "cache_miss", "strict replay: this request was never recorded"));
    }

    await this.#refreshKey();
    const send = async (m: string, route: Route, changes = {}) => {
      const out = await this.#send(path, headers, { ...request, model: m, ...changes }, m, route);
      if (cache !== "off" && out.reply.status === 200 && parseJson(out.reply.body)?.choices) {
        this.#db.prepare("INSERT OR REPLACE INTO cache VALUES (?, ?, ?, ?)")
          .run(key, new Date().toISOString(), out.model, out.reply.body.toString());
      }
      return out;
    };

    if (!isFree(model)) return send(model, "direct");
    let tried: Outcome | null = null;
    if (!this.#dailyCapReached()) {
      tried = await send(model, "primary");
      if (hitDailyCap(tried.reply)) this.#cappedUntil = nextUtcMidnight();
      else if (statusOf(tried.reply) !== 504) return tried;
    }
    if (fallbackModel) {
      // The fallback model cannot switch reasoning off; ask for the least instead.
      const out = await send(fallbackModel, "fallback", request.reasoning?.enabled === false ? { reasoning: { effort: "low" } } : {});
      return { ...out, attempts: out.attempts + (tried?.attempts ?? 0) };
    }
    return tried ?? this.#own(refusal(429, "daily_cap", "free calls for today are used up and no GATEWAY_FALLBACK_MODEL is set"));
  }

  /** One model: wait for a slot, send, retry while the provider is busy. */
  async #send(path: string, headers: Headers, request: any, model: string, route: Route): Promise<Outcome> {
    const { spendCapUsd, retries, backoffS, freeTimeoutS, maxWaitS } = this.#cfg;
    const free = isFree(model);
    if (!free && this.#spent() >= spendCapUsd) {
      return this.#own(refusal(429, "spend_cap", `spend cap of $${spendCapUsd} reached`));
    }
    const body = Buffer.from(JSON.stringify(request));
    for (let attempt = 1; ; attempt++) {
      if (!(await (free ? this.#free : this.#paid).acquire(maxWaitS * 1000))) {
        return this.#own(refusal(429, "rate_limit", `no free slot within ${maxWaitS} s`));
      }
      let reply: Reply;
      try {
        reply = await exchange(this.#upstream + path, "POST", headers, body, free ? freeTimeoutS * 1000 : undefined);
      } catch (e) {
        if (!(e instanceof TimeoutError)) throw e;
        reply = jsonReply(504, { error: { code: 504, message: `${model}: ${e.message}` } });
      }
      const busy = [429, 502, 503].includes(statusOf(reply)) && !hitDailyCap(reply);
      if (!busy || attempt > retries) return { reply, route, attempts: attempt, ...this.#account(model, reply) };
      await sleep((Number(reply.headers["retry-after"]) || backoffS * 2 ** (attempt - 1)) * 1000);
    }
  }

  /** An answer the gateway gives itself, without calling the provider. */
  #own(reply: Reply, route: Route = "refused", model: string | null = null): Outcome {
    return { reply, route, model, attempts: 0, cost: null };
  }

  #account(asked: string, reply: Reply): { model: string; cost: number | null } {
    const answer = parseJson(reply.body);
    const model = answer?.model ?? asked;
    const usage = answer?.usage;
    if (isFree(asked) || !usage) return { model, cost: null };
    const cost = usage.cost ?? ((usage.prompt_tokens ?? 0) * this.#cfg.priceIn + (usage.completion_tokens ?? 0) * this.#cfg.priceOut) / 1e6;
    this.#db.prepare("INSERT INTO spend VALUES (?, ?, ?, ?)").run(new Date().toISOString(), model, usage.total_tokens ?? null, cost);
    return { model, cost };
  }

  #ledger = () => Number(this.#db.prepare("SELECT COALESCE(SUM(cost_usd), 0) AS usd FROM spend").get()!.usd);
  #spent = () => Math.max(this.#ledger(), this.#key ? this.#key.usage - this.#key.atStart : 0);
  #dailyCapReached = () =>
    Date.now() < this.#cappedUntil || (this.#key?.remaining != null && this.#key.remaining <= this.#cfg.freeReserve);

  /** What the provider says about our key: money used so far and free calls left today. */
  async #refreshKey(): Promise<void> {
    if (this.#key && Date.now() - this.#key.at < this.#cfg.keyRefreshS * 1000) return;
    try {
      const r = await exchange(`${this.#upstream}/key`, "GET", this.#keyHeaders, Buffer.alloc(0), 10_000);
      const data = parseJson(r.body)?.data;
      if (!data) return;
      const usage = Number(data.usage) || 0;
      this.#key = { at: Date.now(), usage, atStart: this.#key?.atStart ?? usage, remaining: data.free_model_daily_requests?.remaining ?? null };
    } catch {
      // Not every provider has /key; the local ledger still counts.
    }
  }

  async status() {
    await this.#refreshKey();
    const c = this.#cfg;
    return {
      primary_model: c.primaryModel,
      fallback_model: c.fallbackModel,
      free: { rpm: c.freeRpm, in_last_minute: this.#free.load(), remaining_today: this.#key?.remaining ?? null, daily_cap_reached: this.#dailyCapReached() },
      paid: { rpm: c.paidRpm, in_last_minute: this.#paid.load(), spent_usd: this.#spent(), cap_usd: c.spendCapUsd },
      cache: { mode: c.cache, entries: Number(this.#db.prepare("SELECT COUNT(*) AS n FROM cache").get()!.n) },
    };
  }
}
