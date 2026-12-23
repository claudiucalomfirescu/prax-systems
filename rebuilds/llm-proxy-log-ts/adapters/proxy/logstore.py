import json
import os
import sqlite3
import subprocess


def open_db(path):
    module = os.path.join(os.environ["REBUILD"], "src", "logstore.ts")
    code = f"import({json.dumps(module)}).then((m) => m.openLog({json.dumps(path)}).close())"
    subprocess.run(["node", "--no-warnings", "-e", code], check=True)
    return sqlite3.connect(path)
