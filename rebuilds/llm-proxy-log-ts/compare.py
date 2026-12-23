#!/usr/bin/env python3
"""Send the same requests through the original proxy and the rebuild, and compare the rows they log.

    python3 compare.py                 # clones llm-proxy-log at the pinned commit
    python3 compare.py --original DIR  # uses an existing clone

The traffic is the 130 calls recorded in demo.db (a stand-in provider returns the recorded answers), then
the edge cases below, which the tests do not cover. Writes comparison.json.
"""
import argparse
import json
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from verify import COMMIT, HERE, REPO

# Different on every run, so not compared.
SKIP = {"id", "ts", "duration_ms"}
JSON_COLUMNS = {"usage", "error", "request", "response", "labels"}
HI = [{"role": "user", "content": "hi"}]
CHAT = "/v1/chat/completions"
# name -> (method, path, headers, body, provider's status, provider's answer; None = the usual "pong")
EDGE_CASES = {
    "non-ASCII first message": ("POST", CHAT, {}, {"messages": [{"role": "user", "content": "Zoë, où est ma facture ? 🙂"}]}, 200, None),
    "message made of parts": ("POST", CHAT, {}, {"messages": [{"role": "user", "content": [{"type": "text", "text": "hi"}]}]}, 200, None),
    "no user message": ("POST", CHAT, {}, {"messages": [{"role": "system", "content": "be brief"}]}, 200, None),
    "no messages": ("POST", CHAT, {}, {}, 200, None),
    "body is not JSON": ("POST", CHAT, {}, "not json", 400, {"error": {"code": 400, "message": "bad body"}}),
    "error inside a 200": ("POST", CHAT, {}, {"messages": HI}, 200, {"error": {"code": 400, "message": "unknown model"}}),
    "provider answers plain text": ("POST", CHAT, {}, {"messages": HI}, 500, "upstream exploded"),
    "another model answers": ("POST", CHAT, {}, {"messages": HI}, 200, {"model": "other", "choices": []}),
    "client key inside the message": ("POST", CHAT, {"Authorization": "Bearer client-key-12345"}, {"messages": [{"role": "user", "content": "client-key-12345"}]}, 200, None),
    "bearer token inside the message": ("POST", CHAT, {}, {"messages": [{"role": "user", "content": "use bearer abcdefgh12345"}]}, 200, None),
    "mixed-case labels": ("POST", CHAT, {"X-Agent-Org": "Brightleaf", "X-Agent-Sim-Time": "09:30"}, {"messages": HI}, 200, None),
    "GET passes through": ("GET", "/v1/models", {}, None, 200, {"data": []}),
    "DELETE passes through": ("DELETE", "/v1/files/1", {}, None, 200, {"deleted": True}),
}


class Provider(BaseHTTPRequestHandler):
    answer = (200, None)

    def reply(self):
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        status, body = (404, {}) if self.path.endswith("/key") else Provider.answer
        if body is None:
            body = {"model": "m:free", "choices": [{"message": {"role": "assistant", "content": "pong"}, "finish_reason": "stop"}]}
        data = (body if isinstance(body, str) else json.dumps(body)).encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = do_DELETE = reply

    def log_message(self, *args):
        pass


class Proxy:
    def __init__(self, command, upstream, folder):
        self.db = os.path.join(folder, "proxy.db")
        self.seen = 0   # rows already compared
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        self.url = f"http://127.0.0.1:{port}"
        env = {**os.environ, "OPENROUTER_API_KEY": "sk-real-provider-key", "UPSTREAM_BASE_URL": upstream, "PROXY_PORT": str(port),
               "PROXY_LOG_DB": self.db, "GATEWAY_DB": self.db + ".gateway", "GATEWAY_FREE_RPM": "100000", "GATEWAY_BACKOFF_S": "0.01"}
        self.process = subprocess.Popen(command, env=env, stdout=subprocess.DEVNULL)
        for _ in range(200):
            try:
                urllib.request.urlopen(self.url + "/healthz", timeout=1).close()
                return
            except OSError:
                time.sleep(0.05)
        raise RuntimeError(f"did not start: {command}")

    def call(self, method, path, headers, body):
        data = None if body is None else (body if isinstance(body, str) else json.dumps(body)).encode()
        request = urllib.request.Request(self.url + path, data=data, headers={"Content-Type": "application/json", **headers}, method=method)
        try:
            urllib.request.urlopen(request, timeout=30).read()
        except urllib.error.HTTPError as e:
            e.read()
        db = sqlite3.connect(self.db)
        db.row_factory = sqlite3.Row
        new = db.execute("SELECT * FROM calls WHERE id > ? ORDER BY id", (self.seen,)).fetchall()
        db.close()
        self.seen += len(new)
        return len(new), {k: decode(new[-1][k]) if k in JSON_COLUMNS else new[-1][k] for k in new[-1].keys() if k not in SKIP} if new else {}


def decode(text):
    try:
        return json.loads(text) if text else text
    except ValueError:
        return text


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--original", type=Path, help="an existing clone of llm-proxy-log")
    a = ap.parse_args()
    provider = ThreadingHTTPServer(("127.0.0.1", 0), Provider)
    threading.Thread(target=provider.serve_forever, daemon=True).start()
    upstream = f"http://127.0.0.1:{provider.server_port}/v1"
    with tempfile.TemporaryDirectory() as tmp:
        original = Path(tmp) / "original"
        subprocess.run(["git", "clone", "-q", a.original or REPO, original], check=True)
        subprocess.run(["git", "-C", original, "checkout", "-q", COMMIT], check=True)
        for name in ("a", "b"):
            os.mkdir(os.path.join(tmp, name))
        proxies = [Proxy([sys.executable, str(original / "proxy/proxy.py")], upstream, os.path.join(tmp, "a")),
                   Proxy(["node", "--no-warnings", str(HERE / "src/proxy.ts")], upstream, os.path.join(tmp, "b"))]

        def both(answer, *request):
            """The columns on which the two logs disagree, as {column: [original, rebuild]}."""
            Provider.answer = answer
            (n1, old), (n2, new) = (p.call(*request) for p in proxies)
            if n1 != n2:
                return {"rows written": [n1, n2]}
            return {c: [old.get(c), new.get(c)] for c in sorted(old.keys() | new.keys()) if old.get(c) != new.get(c)}

        demo = sqlite3.connect(HERE / "demo/data/demo.db")
        recorded = demo.execute("SELECT method, path, user, dept, agent, session, status, request, response FROM calls ORDER BY id").fetchall()
        columns, differing = {}, 0
        for method, path, user, dept, agent, session, status, request, response in recorded:
            who = {"X-Agent-User": user, "X-Agent-Dept": dept, "X-Agent-Id": agent, "X-Session-Id": session}
            diff = both((status, response), method, path, {k: v for k, v in who.items() if v}, request)
            differing += bool(diff)
            for c, values in diff.items():
                columns.setdefault(c, {"calls": 0, "example": values})["calls"] += 1
        edges = {name: both((status, answer), method, path, headers, {"model": "m:free", **body} if isinstance(body, dict) else body)
                 for name, (method, path, headers, body, status, answer) in EDGE_CASES.items()}
        for p in proxies:
            p.process.terminate()
            p.process.wait()
    result = {"commit": COMMIT, "recorded_calls": len(recorded), "recorded_calls_logged_differently": differing, "differing_columns": columns,
              "edge_cases": {name: diff or "same" for name, diff in edges.items()}}
    (HERE / "comparison.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    print(f"recorded calls logged identically: {len(recorded) - differing}/{len(recorded)}")
    print(f"edge cases logged identically: {sum(not d for d in edges.values())}/{len(edges)}")
    for name, diff in edges.items():
        for column, (old, new) in diff.items():
            print(f"  {name}: {column}\n      original {json.dumps(old, ensure_ascii=False)[:150]}\n      rebuild  {json.dumps(new, ensure_ascii=False)[:150]}")


if __name__ == "__main__":
    main()
