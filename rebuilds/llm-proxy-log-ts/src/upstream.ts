/** One HTTP exchange with the provider. Bytes in, bytes out: nothing is decoded or rewritten. */
import { request as http } from "node:http";
import { request as https } from "node:https";

export type Headers = Record<string, string | string[]>;
export interface Reply {
  status: number;
  headers: Headers;
  body: Buffer;
}

export const HOP_BY_HOP = new Set(["host", "connection", "content-length", "transfer-encoding", "accept-encoding",
  "keep-alive", "proxy-connection", "te", "trailer", "upgrade"]);

export class TimeoutError extends Error {
  name = "TimeoutError";
}

export function exchange(url: string, method: string, headers: Headers, body: Buffer, timeoutMs = 300_000): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const send = url.startsWith("https:") ? https : http;
    const req = send(url, { method, headers: { ...headers, "content-length": String(body.length) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c) => chunks.push(c));
      res.on("error", reject);
      res.on("end", () => {
        clearTimeout(timer);
        const kept = Object.entries(res.headers).filter(([k, v]) => v !== undefined && !HOP_BY_HOP.has(k));
        resolve({ status: res.statusCode ?? 502, headers: Object.fromEntries(kept) as Headers, body: Buffer.concat(chunks) });
      });
    });
    const timer = setTimeout(() => req.destroy(new TimeoutError(`no answer in ${timeoutMs} ms`)), timeoutMs);
    req.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    req.end(body);
  });
}

export const jsonReply = (status: number, value: unknown): Reply =>
  ({ status, headers: { "content-type": "application/json" }, body: Buffer.from(JSON.stringify(value)) });

export function parseJson(body: Buffer | string): any {
  try {
    return JSON.parse(body.toString());
  } catch {
    return undefined;
  }
}
