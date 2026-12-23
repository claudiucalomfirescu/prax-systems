#!/usr/bin/env python3
"""Score the rebuild against the original's own tests and write result.json.

    python3 verify.py                 # clones llm-proxy-log at the pinned commit
    python3 verify.py --original DIR  # uses an existing clone

1. Takes tests/ and demo/data/ from the original at the pinned commit, unchanged.
2. Puts adapters/ where the original code would be, so those tests start the TypeScript rebuild.
3. Runs them, then the rebuild's own tests (test/), and records a verdict for every R-id in the SPEC.
"""
import argparse
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = "https://github.com/claudiucalomfirescu/llm-proxy-log"
COMMIT = "7c95502"
R_ID = re.compile(r"R-?(\d{3})")
# Original tests that import or read the Python code itself, so they say nothing about a rebuild in another
# language. test/ has a TypeScript version of each.
PYTHON_ONLY = {"test_R020_waits_for_a_slot", "test_R020_gives_up_after_max_wait", "test_R022_fallback_keeps_reasoning_on",
               "test_R043_pacer_spaces_calls", "test_R100_proxy_and_dashboard_need_only_the_standard_library",
               "test_R101_no_imports_from_outside_the_folder"}
# Checked by a person or a browser, as the SPEC's own "manual:" rows ask. Evidence: README.md.
MANUAL = json.loads((HERE / "manual.json").read_text()) if (HERE / "manual.json").exists() else {}


def original_tree(source, into):
    """The original at the pinned commit: only its tests, demo data and SPEC."""
    if not source:
        source = into / "clone"
        subprocess.run(["git", "clone", "-q", REPO, source], check=True)
    tar = subprocess.run(["git", "-C", source, "archive", COMMIT, "tests", "demo/data", "demo/company.json",
                          "demo/scenarios.json", "blueprint/SPEC.md"], check=True, capture_output=True).stdout
    tree = into / "original"
    tarfile.open(fileobj=io.BytesIO(tar)).extractall(tree, filter="data")
    return tree


def run_original_tests(tree):
    """{test name: passed} for every original test that can judge the rebuild, run through the adapters."""
    shutil.copytree(HERE / "adapters", tree, dirs_exist_ok=True)
    run = subprocess.run([sys.executable, "-m", "unittest", "discover", "-v", "-s", "tests"], cwd=tree, capture_output=True,
                         text=True, env={**os.environ, "REBUILD": str(HERE)})
    # "test_R001_x (module.Class.test_R001_x)", possibly a docstring line, then "... ok"
    seen = re.findall(r"^(test_\w+) \([\w.]+\)(?:\n[^\n]*)?? \.\.\. .*?(ok|FAIL|ERROR|skipped)", run.stderr, re.M | re.S)
    return {name: outcome == "ok" for name, outcome in seen if name not in PYTHON_ONLY}, run.stderr


def run_own_tests():
    run = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", *sorted(map(str, (HERE / "test").glob("*.test.ts")))],
                         cwd=HERE, capture_output=True, text=True)
    return {name: ok == "ok" for ok, name in re.findall(r"^ *(ok|not ok) \d+ - (R\d{3}.*)$", run.stdout, re.M)}, run.stdout


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--original", type=Path, help="an existing clone of llm-proxy-log")
    ap.add_argument("--out", type=Path, default=HERE / "result.json")
    ap.add_argument("--log", type=Path, help="also keep the raw test output here")
    a = ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        tree = original_tree(a.original, Path(tmp))
        spec = (tree / "blueprint" / "SPEC.md").read_text()
        theirs, raw = run_original_tests(tree)
        ours, raw_own = run_own_tests()
    if a.log:
        a.log.write_text(raw + "\n" + raw_own)

    requirements = {}
    for rid in re.findall(r"^\| (R-\d{3}) \|", spec, re.M):
        cites = lambda name: rid[2:] in R_ID.findall(name)  # noqa: E731
        original = {n: ok for n, ok in theirs.items() if cites(n)}
        own = {n: ok for n, ok in ours.items() if cites(n)}
        evidence = [f"original {n}" for n, ok in original.items() if ok] + [f"rebuild {n}" for n, ok in own.items() if ok]
        failed = [f"original {n}" for n, ok in original.items() if not ok] + [f"rebuild {n}" for n, ok in own.items() if not ok]
        if rid in MANUAL:
            evidence.append(f"manual: {MANUAL[rid]}")
        requirements[rid] = {"result": "fail" if failed or not evidence else "pass", "evidence": evidence, **({"failed": failed} if failed else {})}
    node = subprocess.run(["node", "--version"], capture_output=True, text=True).stdout.strip()
    passed = sum(r["result"] == "pass" for r in requirements.values())
    result = {"system": "llm-proxy-log", "commit": COMMIT, "language": f"TypeScript on Node {node}", "model": "Claude Opus 5.6",
              "passed": passed, "total": len(requirements),
              "original_tests": {"passed": sum(theirs.values()), "total": len(theirs), "python_only": len(PYTHON_ONLY)},
              "rebuild_tests": {"passed": sum(ours.values()), "total": len(ours)}, "requirements": requirements}
    a.out.write_text(json.dumps(result, indent=2) + "\n")
    print(f"original tests: {sum(theirs.values())}/{len(theirs)}   rebuild tests: {sum(ours.values())}/{len(ours)}   requirements: {passed}/{len(requirements)}")
    for rid, r in requirements.items():
        if r["result"] == "fail":
            print(f"  ✗ {rid} {', '.join(r.get('failed') or ['no evidence'])}")
    return passed != len(requirements)


if __name__ == "__main__":
    sys.exit(main())
