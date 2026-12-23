"""Acceptance tests for the checker and its scripts. Each test cites the R-id it proves."""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import prax_check  # noqa: E402

MINIMAL = ROOT / "examples" / "minimal"
BLUEPRINT = ["GOAL.md", "SPEC.md", "ARCHITECTURE.md", "PROMPTS.md", "ROADMAP.md", "DECISIONS.md"]
BRONZE = ["prax.yaml", "README.md"] + [f"blueprint/{f}" for f in BLUEPRINT]


class CheckerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = self.tmp / "repo"
        shutil.copytree(MINIMAL, self.repo)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def problems(self, level="silver", record=None):
        return prax_check.check(self.repo, level, record)[0]

    def add_requirement(self, row):
        spec = self.repo / "blueprint" / "SPEC.md"
        spec.write_text(spec.read_text() + row + "\n")

    def test_minimal_example_passes_silver(self):
        self.assertEqual(self.problems(), [])

    def test_R001_missing_bronze_file_fails(self):
        for f in BRONZE:
            with self.subTest(f=f):
                shutil.rmtree(self.repo); shutil.copytree(MINIMAL, self.repo)
                (self.repo / f).unlink()
                self.assertIn(f"missing {f}", self.problems("bronze"))

    def test_R002_spec_without_requirements_fails(self):
        (self.repo / "blueprint" / "SPEC.md").write_text("# Spec\n\n" + "No numbered requirements here. " * 10)
        self.assertIn("SPEC.md defines no requirements (R-001…)", self.problems("bronze"))

    def test_R003_prompts_need_rebuild_verify_and_steps(self):
        (self.repo / "blueprint" / "PROMPTS.md").write_text("# Prompts\n\n" + "Just prose about prompts. " * 10)
        p = self.problems("bronze")
        self.assertIn("PROMPTS.md has no P-REBUILD", p)
        self.assertIn("PROMPTS.md has no P-VERIFY", p)
        self.assertIn("PROMPTS.md has no step-by-step prompts (P-01…)", p)

    def test_R004_manifest_keys_required(self):
        (self.repo / "prax.yaml").write_text('prax: "0.1"\nname: x\n')
        self.assertIn("prax.yaml has no 'one_liner'", self.problems("bronze"))

    def test_R005_uncovered_requirement_fails_silver(self):
        self.add_requirement("| R-042 | something new | test_R042 |")
        self.assertIn("silver: requirements with no test or manual check: R-042", self.problems())
        self.assertEqual(self.problems("bronze"), [])

    def test_R005_only_a_manual_check_counts_as_manual(self):
        self.add_requirement("| R-042 | the manual MUST be printable | test_R042 |")
        self.assertIn("silver: requirements with no test or manual check: R-042", self.problems())
        self.add_requirement("| R-042 | the manual MUST be printable | manual: print it |")
        self.assertEqual(self.problems(), [])

    def test_R006_empty_demo_data_fails_silver(self):
        for f in (self.repo / "demo" / "data").iterdir():
            f.unlink()
        self.assertIn("silver: demo/data/ has no recorded demo data", self.problems())

    def test_R007_explainer_must_not_load_from_network(self):
        page = self.repo / "explainers" / "index.html"
        ok = page.read_text() + '<a href="https://example.com">a plain link is fine</a>'
        page.write_text(ok)
        self.assertEqual(self.problems(), [])
        for bad in ('<script src="https://cdn.example/x.js"></script>',
                    '<link rel="stylesheet" href="//fonts.example/css">',
                    '<style>@import "https://fonts.example/a.css";</style>'):
            with self.subTest(bad=bad):
                page.write_text(ok + bad)
                self.assertIn("silver: explainers/index.html loads something from the network", self.problems())
                self.assertEqual(self.problems("bronze"), [])

    def test_R009_checker_imports_only_stdlib(self):
        src = (ROOT / "tools" / "prax_check.py").read_text()
        imports = {l.split()[1].split(".")[0] for l in src.splitlines()
                   if l.startswith(("import ", "from "))}
        self.assertLessEqual(imports, {"argparse", "json", "re", "sys", "pathlib"})

    def test_R010_templates_exist(self):
        names = {str(p.relative_to(ROOT / "templates")) for p in (ROOT / "templates").rglob("*")}
        self.assertLessEqual(set(BRONZE) | {"demo/DEMO.md", "EXPLAINER_GUIDE.md"}, names)

    def test_R011_placeholders_reported(self):
        (self.repo / "blueprint" / "GOAL.md").write_text((ROOT / "templates" / "blueprint" / "GOAL.md").read_text())
        self.assertIn("blueprint/GOAL.md still contains template placeholders", self.problems("bronze"))

    def test_R012_blueprint_files_in_root_fail(self):
        (self.repo / "blueprint" / "SPEC.md").rename(self.repo / "SPEC.md")
        p = self.problems("bronze")
        self.assertIn("SPEC.md is in the repo root; move it to blueprint/", p)
        self.assertIn("missing blueprint/SPEC.md", p)

    def test_R013_readme_must_point_to_blueprint(self):
        readme = self.repo / "README.md"
        readme.write_text(readme.read_text().replace("blueprint/", "docs/"))
        self.assertIn("README.md does not point readers to blueprint/", self.problems("bronze"))

    def record(self, **changes):
        requirements = {f"R-00{n}": {"result": "pass", "evidence": ["a test"]} for n in (1, 2, 3)}
        return {"system": "echo-log", "commit": "abc", "requirements": requirements, **changes}

    def test_R015_gold_needs_a_rebuild_record(self):
        self.assertEqual(self.problems("gold"), ["gold: needs --record, the result.json of a rebuild"])
        self.assertEqual(self.problems("gold", self.record()), [])

    def test_R015_gold_needs_every_requirement_to_pass_with_evidence(self):
        for bad in ({"result": "fail", "evidence": ["x"]}, {"result": "pass", "evidence": []}, {}):
            with self.subTest(bad=bad):
                record = self.record()
                record["requirements"]["R-002"] = bad
                self.assertEqual(self.problems("gold", record), ["gold: the rebuild does not prove R-002"])

    def test_R015_gold_lapses_when_the_spec_grows(self):
        self.add_requirement("| R-042 | something new | manual: demo step 9 |")
        self.assertEqual(self.problems(), [])
        self.assertEqual(self.problems("gold", self.record()), ["gold: the rebuild does not prove R-042"])

    def test_R015_the_record_must_be_for_this_system(self):
        self.assertEqual(self.problems("gold", self.record(system="other")), ["gold: the record is for other, not for this repo"])


class ScriptsTest(unittest.TestCase):
    def test_R014_ecosystem_check_fails_when_one_system_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            here = Path(tmp) / "prax-systems"
            for part in ("tools", "demo"):
                shutil.copytree(ROOT / part, here / part)
            for name in ("llm-proxy-log", "llm-proxy-firewall", "vxc-motors-sim", "llm-session-console"):
                shutil.copytree(MINIMAL, Path(tmp) / name)

            def run():
                return subprocess.run([str(here / "demo" / "check_ecosystem.sh")], capture_output=True, text=True)
            ok = run()
            self.assertEqual((ok.returncode, ok.stdout.count("PASS (silver)")), (0, 4), ok.stdout + ok.stderr)
            (Path(tmp) / "llm-proxy-firewall" / "README.md").unlink()
            broken = run()
            self.assertEqual(broken.returncode, 1)
            self.assertIn("llm-proxy-firewall: FAIL (silver)", broken.stdout)

    def test_R016_the_recorded_rebuild_is_complete(self):
        rebuild = ROOT / "rebuilds" / "llm-proxy-log-ts"
        result = json.loads((rebuild / "result.json").read_text())
        self.assertEqual(result["passed"], result["total"])
        self.assertEqual(len(result["requirements"]), result["total"])
        self.assertTrue(all(r["result"] == "pass" and r["evidence"] for r in result["requirements"].values()))
        comparison = json.loads((rebuild / "comparison.json").read_text())
        self.assertEqual((comparison["recorded_calls"], comparison["recorded_calls_logged_differently"]), (130, 0))
        self.assertEqual(comparison["commit"], result["commit"])

    def test_R101_the_method_fits_in_one_read(self):
        self.assertLess(len((ROOT / "METHOD.md").read_text().splitlines()), 300)


if __name__ == "__main__":
    unittest.main()
