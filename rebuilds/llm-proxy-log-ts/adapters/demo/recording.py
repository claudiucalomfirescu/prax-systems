import os
import re
import subprocess


def load(files, db, redate_days=0, anchor=None):
    command = ["node", "--no-warnings", os.path.join(os.environ["REBUILD"], "demo", "recording.ts"), "load", *files, "--db", db, "--redate-days", str(redate_days)]
    out = subprocess.run(command + (["--anchor", anchor] if anchor else []), check=True, capture_output=True, text=True).stdout
    return int(re.search(r"added (\d+)", out).group(1))
