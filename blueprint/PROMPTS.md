# Rebuild prompts · Prax Systems

These prompts rebuild this methodology repo. Give the model `prax.yaml`, `blueprint/GOAL.md` and
`blueprint/SPEC.md` first. The method text itself (METHOD.md) is prose: a rebuild may reword it but must keep every
layer, file, rule and level it names.

## P-REBUILD — one shot
```text
You are rebuilding "Prax Systems", a methodology repository, from GOAL.md and SPEC.md (attached).
Produce:
1. METHOD.md explaining: what counts as a system; the six layers (Intent/GOAL, Contract/SPEC,
   Proof/tests+demo, Recipe/PROMPTS, Shape/ARCHITECTURE, Rendering/code) plus DECISIONS, ROADMAP,
   explainers; the exact content of each required file; the 6-step workflow
   (Frame, Spec, Prove, Render, Show, Seal); the 8 rules (incl. "publish the blueprint"); ecosystems
   with versioned contracts and one owner each, code copied between repos rather than imported; how to
   rebuild with a newer model and record it; Bronze/Silver/Gold levels; the README diagram, the
   optional short video and dated maintenance prompts. Under 300 lines.
2. templates/ laid out like a repo (blueprint files under templates/blueprint/, demo/DEMO.md) with
   one template per file in K-prax-repo@0.2, plus EXPLAINER_GUIDE.md.
3. tools/prax_check.py in <LANGUAGE, default Python stdlib only> implementing R-001…R-013 and R-015.
4. examples/minimal: the smallest repo that passes --level silver.
5. tests/ proving each R-id, named test_R0xx.
6. demo/check_ecosystem.sh (R-014) and its recorded output in demo/data/; one rebuilt system in
   rebuilds/ with its record (R-016).
7. ecosystem/CONTRACTS.md: a registry of the shared contracts, each linking to its owner's SPEC.
8. explainers/index.html: a self-contained animated explainer (see templates/EXPLAINER_GUIDE.md),
   and explainers/readme-flow.svg for the top of the README.
Keep K-prax-repo@0.2, K-prax-manifest@0.1 and K-prax-rebuild@0.1 exactly as in SPEC.md.
```

## P-VERIFY
```text
Run `python3 -m unittest discover -s tests`, `python3 tools/prax_check.py examples/minimal
--level silver` and `./demo/check_ecosystem.sh` (the checker on every sibling repo). List each R-id
in SPEC.md with pass/fail/manual and evidence. Do not edit SPEC.md to make something pass.
```

## Step-by-step prompts (as actually used, 2026-10-30)

### P-01 · Frame the method
- **Delivers:** GOAL.md, README.md, D-001…D-002
- **Read first:** the user's brief (split the project into repos; every repo ships code AND
  specifications, goals and prompts so a future model can rebuild it, possibly in another language;
  methodology like Prax Analytics / Prax App but for systems)

```text
Our Prax family has Prax Analytics (pipelines) and Prax App (apps). We now build systems: agents,
a proxy, a firewall, local services, a console, recorded traffic, split across repos that may be
recombined. Name the new method "Prax Systems". Write README.md that contrasts it with the other
two in a table, states the hard rule "code is one rendering; the spec is the system", and lists the
repository contract. Write GOAL.md (pitch, problem, audience, success criteria, non-goals).
```

### P-02 · Write the method
- **Delivers:** METHOD.md, R-101, D-003…D-007

```text
Write METHOD.md: when to use it; six layers ordered by durability with a table of what survives a
rewrite; each required file precisely (prax.yaml, GOAL, SPEC with glossary/components/contracts/
R-ids with acceptance checks, ARCHITECTURE with requirement→code map, PROMPTS with P-xx entries
and P-REBUILD/P-VERIFY, ROADMAP, DECISIONS, demo/ with recorded data + generator + DEMO.md,
explainers/index.html scenes, tests tagged with R-ids); a 6-step workflow diagram; 8 rules;
ecosystems (versioned contracts K-name@v with one owner, consumers cite by version and test
against the owner's fixture); rebuilding with a future model; Bronze/Silver/Gold.
```

### P-03 · Templates
- **Delivers:** R-010

```text
Create templates/ with prax.yaml, README.md, GOAL.md, SPEC.md, ARCHITECTURE.md, PROMPTS.md,
ROADMAP.md, DECISIONS.md, DEMO.md, EXPLAINER_GUIDE.md. Use angle-bracket placeholders such as the repo name the checker
can detect.
```

### P-04 · Checker, example and tests
- **Delivers:** R-001…R-006, R-009, R-011
- **Done when:** `python3 -m unittest discover -s tests` passes

```text
Write tools/prax_check.py (stdlib only): bronze checks required files, non-trivial size, leftover
placeholders, manifest keys, P-REBUILD/P-VERIFY/P-01 in PROMPTS, R-ids in SPEC, a quickstart code
block in README; silver adds demo/DEMO.md, non-empty demo/data, explainers/index.html, tests/, and
every R-id cited in tests (R004 or R-004) or marked manual in its SPEC row. Exit 0/1, --json.
Build examples/minimal (echo + JSONL log) that passes silver. Write tests/test_checker.py with one
test per R-id that mutates a copy of the example.
```

### P-05 · Explainer
- **Delivers:** R-007

```text
Build explainers/index.html per templates/EXPLAINER_GUIDE.md: scenes What (the Prax family and a
system as a graph of parts), Problem (code outlives nothing; knowledge lost in chat), How (the six
layers stacking; the 6-step workflow animating; a rebuild: a new model reads GOAL+SPEC+tests and
renders new code that passes the same tests), Ecosystem (4 repos sharing versioned contracts),
Replicate (copy templates, run the checker). Self-contained, light/dark, reduced motion, keyboard.
```

### P-06 · Blueprint folder and README callout (2026-11-02)
- **Delivers:** R-012, R-013 (K-prax-repo@0.2)

```text
Move GOAL, SPEC, ARCHITECTURE, PROMPTS, ROADMAP and DECISIONS of every Prax repo (and the templates
and the minimal example) from the root into blueprint/, fixing every relative link. Update the
checker: require the six files in blueprint/, report any left in the root, and require the README
to point to blueprint/. Near the top of every README add a short callout: this repo publishes the
blueprint (goal, spec, decisions, prompts), not only the code, so a more capable future model can
regenerate it from scratch and prove the result with the same tests and demo data.
```

### P-07 · Write the method down from practice (2026-11-13)
- **Delivers:** method 0.3, SPEC 0.3, R-007 (now tested), R-008 (registry), R-014, D-010…D-014
- **Read first:** the four sibling repos (prax.yaml, blueprint/, explainers/, demo/), METHOD.md, SPEC.md
- **Done when:** tests pass, this repo and all four siblings pass Silver, the video renders

```text
The four systems built with Prax Systems have been in use for two weeks. Compare what they actually
do with what METHOD.md and SPEC.md say, and change the method, not the systems: document what they
all do (an animated readme-flow.svg at the top of the README; an optional short video with its
source committed; maintenance passes appended to PROMPTS.md as dated prompts; optional manifest keys
such as run.live and explainer.video; code copied between repos, not imported). Do not add rules
nobody follows. Simplify the checker without changing its verdicts, and turn R-007 into a test (no
script, style, font or image loaded from the network). Replace the copied contract definitions in
ecosystem/ with a registry that links to each owner's SPEC, and move the dated split documents to
ecosystem/history/. Add demo/check_ecosystem.sh that runs Silver on every published sibling, and
record its output. Fix stale statements (license, roadmap status, paths). Make a ~60 s explainer
video from the method's own diagrams and the recorded checker results, source in explainers/video/.
```

### P-08 · Test the claim (2026-12-23)
- **Delivers:** R-015, R-016, method 0.4, D-015…D-020
- **Read first:** METHOD.md; from llm-proxy-log at a pinned commit: `prax.yaml`, `blueprint/`, `tests/`, `demo/data/`
- **Done when:** `python3 -m unittest discover -s tests`, `rebuilds/llm-proxy-log-ts/verify.py` and
  `compare.py` run, and the README states the result, whatever it is

```text
Rebuild llm-proxy-log in TypeScript from its blueprint, pinned to one commit, inside this repo. Do not
read the original proxy until the rebuild has been scored. Score it with the original's own tests,
unchanged, through adapters. Then send the recorded traffic and unusual requests through both versions
and explain every difference. Report the result honestly even if the claim fails, including what the
blueprint left out and what made the test less than fair. Turn the lessons into rules in METHOD.md and
lines in the templates. Make Gold checkable from the record. Simplify the checker, the README and its
picture, and remove what no longer earns its place.
```
