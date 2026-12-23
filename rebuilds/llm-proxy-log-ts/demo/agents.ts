/** Four agents at the made-up Brightleaf Software. Their tools only read company.json and always return data. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const company = JSON.parse(readFileSync(join(import.meta.dirname, "company.json"), "utf8"));

interface Tool {
  description: string;
  param?: [name: string, about: string];
  run: (arg: string) => unknown;
}
export interface Agent {
  user: string;
  does: string;
  tools: Record<string, Tool>;
}

const lookup = (table: string, description: string, param: string, about: string): Tool => ({
  description,
  param: [param, `${about}, one of: ${Object.keys(company[table]).join(", ")}`],
  run: (id) => company[table][id] ?? { error: `no ${param} "${id}"`, known: Object.keys(company[table]) },
});

export const AGENTS: Record<string, Agent> = {
  "support-bot": {
    user: "omar", does: "answer customer tickets",
    tools: {
      get_ticket: lookup("tickets", "Read a support ticket", "ticket_id", "Ticket id"),
      get_order: lookup("orders", "Read a customer order: plan, seats, payment status", "order_id", "Order number"),
      get_policy: lookup("policies", "Read the company policy on a topic, such as a refund", "topic", "Policy topic"),
    },
  },
  "dev-assistant": {
    user: "maya", does: "help with the code base",
    tools: {
      read_file: lookup("repo", "Read a source file from the repository", "path", "File path"),
      run_tests: lookup("tests", "Run a test suite and report failures", "suite", "Suite name"),
    },
  },
  "sales-assistant": {
    user: "lena", does: "prepare sales calls and proposals",
    tools: {
      get_lead: lookup("leads", "Read a sales lead: company, contact, size, interest", "lead_id", "Lead id"),
      get_prices: { description: "Read the price list for every plan", run: () => company.prices },
    },
  },
  "ops-helper": {
    user: "raj", does: "watch the services and write incident updates",
    tools: {
      get_metrics: lookup("metrics", "Read latency and error rate metrics of a service", "service", "Service name"),
      get_incident: lookup("incidents", "Read an incident: status and summary", "incident_id", "Incident id"),
    },
  },
};

export function systemPrompt(agent: Agent): string {
  const p = company.people[agent.user];
  return `You ${agent.does} for ${p.name}, ${p.title} at ${company.company}. ${company.about} Use your tools for facts. Keep answers under 120 words.`;
}

export const toolSpecs = (agent: Agent) =>
  Object.entries(agent.tools).map(([name, { description, param }]) => ({
    type: "function",
    function: {
      name, description,
      parameters: { type: "object", properties: param ? { [param[0]]: { type: "string", description: param[1] } } : {}, required: param ? [param[0]] : [] },
    },
  }));

export function callTool(agent: Agent, name: string, args: string): string {
  try {
    return JSON.stringify(agent.tools[name].run(String(Object.values(JSON.parse(args || "{}"))[0] ?? "")));
  } catch (e) {
    return JSON.stringify({ error: `${name}: ${(e as Error).message}` });
  }
}

export const deptOf = (agent: Agent): string => company.people[agent.user].dept;
