import atexit
import os
import socket
import sqlite3
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

ENV_NAMES = {"db_path": "GATEWAY_DB"}


class Config(dict):
    def __init__(self, **settings):
        super().__init__({ENV_NAMES.get(k, f"GATEWAY_{k.upper()}"): str(v) for k, v in settings.items()})


class Gateway:
    def __init__(self, upstream, key, config):
        self.log = os.path.join(tempfile.mkdtemp(), "proxy.db")
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        self.url = f"http://127.0.0.1:{port}"
        env = {**os.environ, "UPSTREAM_BASE_URL": upstream, "OPENROUTER_API_KEY": key, "PROXY_PORT": str(port), "PROXY_LOG_DB": self.log, **config}
        proxy = subprocess.Popen(["node", "--no-warnings", os.path.join(os.environ["REBUILD"], "src", "proxy.ts")], env=env, stdout=subprocess.DEVNULL)
        atexit.register(proxy.kill)
        for _ in range(200):
            try:
                return urllib.request.urlopen(self.url + "/healthz", timeout=1).close()
            except OSError:
                time.sleep(0.05)
        raise RuntimeError("the rebuilt proxy did not start")

    def chat(self, path, body, headers):
        request = urllib.request.Request(self.url + "/v1" + path, data=body, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=30) as r:
                status, sent, data = r.status, dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            status, sent, data = e.code, dict(e.headers), e.read()
        db = sqlite3.connect(self.log)
        row = db.execute("SELECT route, upstream_model, attempts, cost_usd FROM calls ORDER BY id DESC LIMIT 1").fetchone()
        db.close()
        return status, sent, data, dict(zip(("route", "upstream_model", "attempts", "cost_usd"), row))


class RateLimiter:
    def __init__(self, *args, **kwargs):
        raise NotImplementedError("a Python class inside the original; a rebuild has its own")
