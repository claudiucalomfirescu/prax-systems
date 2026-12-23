/** A chat client that says who is calling. Any OpenAI-compatible client can do the same with these headers. */
import { randomUUID } from "node:crypto";

export interface Caller {
  agent: string;
  user?: string;
  dept?: string;
  session?: string;
}

export function makeClient(baseUrl: string, { agent, user, dept, session = randomUUID().slice(0, 12) }: Caller) {
  const who = { "X-Agent-Id": agent, "X-Agent-User": user, "X-Agent-Dept": dept, "X-Session-Id": session };
  const headers = Object.fromEntries(Object.entries(who).filter(([, v]) => v)) as Record<string, string>;
  return async (request: { model: string; messages: any[]; tools?: any[] }): Promise<any> => {
    const r = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer dummy", ...headers },
      body: JSON.stringify(request),
    });
    const answer: any = await r.json();
    if (!answer.choices) throw new Error(`${r.status}: ${answer.error?.message ?? "no answer"}`);
    return answer;
  };
}
