/** Runs the demo team's tasks through the proxy: one task, one session. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { AGENTS, callTool, deptOf, systemPrompt, toolSpecs } from "./agents.ts";
import { makeClient } from "./client.ts";

const MAX_CALLS_PER_MESSAGE = 4;

/** Leaves at least `seconds` between the starts of two calls. */
export class Pacer {
  #ms: number;
  #next = 0;
  constructor(seconds: number) {
    this.#ms = seconds * 1000;
  }
  async wait(): Promise<void> {
    await sleep(Math.max(0, this.#next - performance.now()));
    this.#next = performance.now() + this.#ms;
  }
}

export async function runTeam(baseUrl: string, model: string, pace: number, only?: number): Promise<void> {
  const scenarios = JSON.parse(readFileSync(join(import.meta.dirname, "scenarios.json"), "utf8")).slice(0, only);
  const pacer = new Pacer(pace);
  for (const { agent: name, task, followups = [] } of scenarios) {
    const agent = AGENTS[name];
    const chat = makeClient(baseUrl, { agent: name, user: agent.user, dept: deptOf(agent) });
    const messages: any[] = [{ role: "system", content: systemPrompt(agent) }];
    console.log(`\n${name} (${agent.user}): ${task}`);
    try {
      for (const text of [task, ...followups]) {
        messages.push({ role: "user", content: text });
        for (let i = 0; i < MAX_CALLS_PER_MESSAGE; i++) {
          await pacer.wait();
          const { message } = (await chat({ model, messages, tools: toolSpecs(agent) })).choices[0];
          messages.push(message);
          if (!message.tool_calls?.length) {
            console.log(`  -> ${(message.content ?? "").replace(/\s+/g, " ").slice(0, 140)}`);
            break;
          }
          for (const c of message.tool_calls) {
            console.log(`  tool ${c.function.name}(${c.function.arguments})`);
            messages.push({ role: "tool", tool_call_id: c.id, content: callTool(agent, c.function.name, c.function.arguments) });
          }
        }
      }
    } catch (e) {
      console.log(`  failed: ${(e as Error).message}`);
    }
  }
}
