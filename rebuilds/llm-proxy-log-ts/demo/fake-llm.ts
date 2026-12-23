/** An offline stand-in for the provider: no key, no network, the same answer every time.
 *  Offered tools and an unanswered message, it calls the tool that shares the most words with the
 *  message; otherwise it quotes the tool result. Usage is characters / 4. */
import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{3,}/g) ?? []);
const tokens = (v: unknown) => Math.floor(JSON.stringify(v).length / 4);

/** An argument the parameter's description knows about, or else anything in the message that looks like an id. */
function pickArgument(description: string, text: string): string {
  const seen = text.match(/[\w-]+(?:\/[\w.-]+)?/g) ?? [];
  const known = new Set(description.split(/[\s,]+/));
  return seen.find((w) => known.has(w) && /\d|\/|-|^[a-z]+$/.test(w)) ?? seen.find((w) => /\d|\//.test(w)) ?? "";
}

export function answer({ messages = [], tools = [] }: any) {
  const lastUser = messages.findLastIndex((m: any) => m.role === "user");
  const text = String(messages[lastUser]?.content ?? "");
  const results = messages.slice(lastUser + 1).filter((m: any) => m.role === "tool");
  if (results.length) return { role: "assistant", content: `Here is what I found: ${results.map((r: any) => r.content).join(" ").slice(0, 300)}` };
  const score = (t: any) => words(`${t.function.name.replaceAll("_", " ")} ${t.function.description}`).intersection(words(text)).size;
  const tool = [...tools].sort((a, b) => score(b) - score(a))[0]?.function;
  const args = Object.entries(tool?.parameters.properties ?? {}).map(([name, p]: any) => [name, pickArgument(p.description, text)]);
  if (!tool || args.some(([, v]) => !v)) return { role: "assistant", content: `Here is a short draft on "${text.slice(0, 120)}".` };
  const id = createHash("sha256").update(JSON.stringify(messages)).digest("hex").slice(0, 16);
  return {
    role: "assistant", content: "",
    tool_calls: [{ id: `call_${id}`, type: "function", function: { name: tool.name, arguments: JSON.stringify(Object.fromEntries(args)) } }],
  };
}

export function startFakeLlm(port = Number(process.env.FAKE_LLM_PORT ?? 8099)): Promise<Server> {
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const send = (status: number, v: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(v));
    if (req.method !== "POST") return send(404, { error: { code: 404, message: "fake LLM: only POST /chat/completions" } });
    await sleep(Number(process.env.FAKE_LLM_LATENCY_MS ?? 300));
    const request = JSON.parse(body);
    const message = answer(request);
    const [p, c] = [tokens(request.messages), tokens(message)];
    send(200, {
      id: "gen-offline", object: "chat.completion", model: request.model,
      choices: [{ index: 0, message, finish_reason: "tool_calls" in message ? "tool_calls" : "stop" }],
      usage: { prompt_tokens: p, completion_tokens: c, total_tokens: p + c },
    });
  });
  return new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", () => resolve(server)));
}
