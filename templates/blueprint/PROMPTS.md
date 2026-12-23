# Rebuild prompts · <name>

These prompts rebuilt this repository from an empty folder. They are written for a capable coding
model; they say *what* and cite the spec, and say *how* only where the how is a contract.

**Always give the model first:** `prax.yaml`, `GOAL.md`, `SPEC.md`, and for later steps the files
it already produced.

## P-REBUILD — one shot
```text
You are rebuilding the system described in GOAL.md and SPEC.md (attached), whose current shape is
in ARCHITECTURE.md. Target language/runtime: <LANGUAGE>. Implement every requirement R-xxx in
SPEC.md and every contract K-… exactly as specified (routes, headers, schemas, file formats are not
negotiable; internal structure is yours). Keep demo/data/ byte-compatible. The tests in
tests/ start the system as a process: run them against your version through small adapters, and rewrite
in <LANGUAGE> only those that import the old code. Finish with a README quickstart that works offline
from demo/data/. Report every place where the documents left you guessing, and what you chose.
```

## P-VERIFY
```text
Run the acceptance tests and the walkthrough in demo/DEMO.md against the rebuild. Write result.json
(contract K-prax-rebuild@0.1): for every R-id in SPEC.md, pass or fail and the evidence. Then send the
recorded demo data through both versions and explain every difference. Do not change SPEC.md to make a
test pass.
```

## Step-by-step prompts

### P-01 · <title>
- **Goal:** what exists after this step
- **Delivers:** R-001, R-002
- **Read first:** GOAL.md, SPEC.md §2–3
- **Done when:** `python3 -m unittest tests.test_x`

```text
<the exact prompt>
```

### P-02 · …
