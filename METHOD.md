# The Prax Systems method

Version 0.4 · 2026-12-23. It adds what the [first rebuild](rebuilds/llm-proxy-log-ts/README.md) taught us:
the spec never points at the code, tests run the system from outside, and Gold has a record the
checker can read. Earlier versions are in [ROADMAP.md](blueprint/ROADMAP.md).

## 1. What counts as a "system"

Use Prax Systems when what you are building has **more than one moving part and the behaviour that
matters happens between them**. Typical signs:

- several processes or actors (a proxy, agents, local services, a console) talk over a protocol;
- some parts are *non-deterministic* (LLMs, simulated people), so "it works" means "the recorded
  traffic looks right", not "the function returned 4";
- other systems will plug into yours later, so its **contracts** (HTTP shapes, headers, DB schemas,
  file formats) matter more than its internals;
- you expect to **rebuild** it: with a better model, in another language, or split and recombined
  with sibling systems.

If it is one screen over one API, use Prax App. If it is a data flow ending in a report, use Prax
Analytics. A Prax System can contain an app (its console) and a pipeline (its log aggregation); the
method wraps them.

## 2. The six layers

Every Prax System is described in six layers, from most durable to least. A rewrite may replace a
lower layer completely as long as the layers above it still hold.

| # | Layer | File(s) | Changes when… | Survives a rewrite? |
|---|---|---|---|---|
| 1 | **Intent** | `GOAL.md` | the problem or audience changes | always |
| 2 | **Contract** | `SPEC.md` | behaviour or interfaces change | always (it *is* the system) |
| 3 | **Proof** | `tests/`, `demo/` | the spec changes | yes: tests target contracts, not internals; demo data is plain files |
| 4 | **Recipe** | `PROMPTS.md` | the spec changes, or we learn a better way to build | yes, re-run by a new model |
| 5 | **Shape** | `ARCHITECTURE.md` | the implementation changes | partly: the component graph survives, file paths do not |
| 6 | **Rendering** | `src/` (code) | any time | no: this is what gets regenerated |

Two cross-cutting records sit beside the layers: **`DECISIONS.md`** (memory: why things are the way
they are) and **`ROADMAP.md`** (direction: what is done, what is next). And one outward-facing
layer: **`explainers/`** (story: the system told visually to a newcomer).

The documents of layers 1, 2, 4 and 5 plus DECISIONS and ROADMAP live together in one folder,
**`blueprint/`**, never in the repo root. The root stays the front door (README, manifest, code),
and the folder is the single thing to hand a future model: "here is the blueprint, rebuild it".
Every README says so near the top, because publishing the blueprint, not only the code, is the
point of the method.

## 3. The files, precisely

### prax.yaml — the manifest
Machine-readable front page. Tools (the checker, a future catalogue site, a model rebuilding the
repo) start here. Required: `prax`, `name`, `kind: system`, `one_liner`, `status`, `run` (`demo`,
`tests`), `docs`, `explainer`. Usual: `components`, `contracts` (`provides`, `depends_on`),
`built_with` (`model`, `date`, `language`). Optional, as the systems needed them: `run.install`,
`run.live`, `run.offline`, `explainer.video`, `built_with.demo_data_model`, extra `docs` entries.
See [templates/prax.yaml](templates/prax.yaml).

### GOAL.md — intent
Problem (one paragraph a stranger understands), who it is for, what success looks like (3–5
observable criteria), non-goals, and the **one-sentence pitch**. No implementation words.

### SPEC.md — the contract (source of truth)
1. **Glossary** — the nouns, so every later sentence is unambiguous.
2. **Components** — each part with its responsibility, inputs, outputs (C-01, C-02…).
3. **Contracts** — every interface another part or system depends on, exactly: HTTP routes with
   request/response examples, headers, DB tables with columns and types, file formats, CLI flags,
   env vars. Contracts get versioned ids (`K-log-schema@1`).
4. **Requirements** — numbered `R-001…`, one behaviour each, written as *Given / When / Then* or a
   single "The proxy MUST…" sentence, each with an **acceptance check** (how a test or a person
   proves it).
5. **Quality bars** — performance, limits, security, privacy (as requirements too).
6. **Out of scope.**

Two rules:

- **If it is not in SPEC.md, a rebuild is allowed to drop it.** Anything you care about goes in.
- **SPEC.md never points at the code for a definition.** "Settings: see gateway.py" is useless to a
  rebuild, which does not have that file. List every setting with its default. Give the exact bytes when
  another program must compute the same value (a hash of "the JSON" differs between languages).

### ARCHITECTURE.md — shape
A Mermaid diagram of components and flows, a runtime view (processes, ports, files), the data
model, a **requirement → code map** (`R-004 → proxy/logstore.py:write_call`), and the extension
points.

### PROMPTS.md — the recipe
An ordered list of prompts (`P-01…`) that took a capable coding model from an empty folder to
this repo. Each prompt has:

- **Goal** — what exists after this step;
- **Delivers** — the R-ids it implements;
- **Inputs** — which docs/files the model must read first (always GOAL + SPEC);
- **Prompt** — the exact text to paste;
- **Done when** — the tests / demo commands that must pass.

It ends with two special prompts: **P-REBUILD** (one-shot: "here are GOAL, SPEC, ARCHITECTURE and
tests; rebuild the system in `<language>`") and **P-VERIFY** ("run the acceptance tests and the
demo against the rebuild and report every R-id that fails"). The prompts are written for a
*future, more capable* model: say what, not how, unless the how is a contract.

Later work is appended as a new dated prompt (`P-08 · Maintenance pass (2026-11-13)`) that names the
R-ids it added or changed. P-REBUILD and P-VERIFY are the exception: keep them current, because they
are what a rebuild actually runs.

### ROADMAP.md — direction
Milestones `M1…` with status (✅ done · 🔜 in progress · ⏳ planned · 💤 parked), each listing the
R-ids it delivers, plus a "Next" section and "Ideas, not commitments".

### DECISIONS.md — memory
Short entries `D-001…`: date, context, decision, alternatives considered, consequences, who
decided. Includes decisions the user delegated ("decided autonomously overnight; review").

### demo/ — proof you can watch
- `demo/data/` — **recorded** output committed to the repo (e.g. a small SQLite log of a demo
  team's day), so a clone shows something meaningful with **zero setup and no API key**;
- a script that produces fresh live traffic (needs a key, or runs against a fake upstream); its
  command goes in `prax.yaml` as `run.live`;
- `demo/DEMO.md` — a 5-minute walkthrough: commands, what you should see, what to click.

### explainers/ — the story
`explainers/index.html`, a single self-contained HTML file (inline SVG/CSS/JS, no network, works
from `file://`) that animates, in order:

1. **What** it is (one picture);
2. **Goal / problem** (the pain before it existed);
3. **How it works** (the request/data flowing through the components, step by step, with play /
   pause / step controls);
4. **Try it / replicate it** (the exact commands, and how to build your own variant).

It respects `prefers-reduced-motion` and works in light and dark. If you also publish it
somewhere, put the link in `prax.yaml` and keep the page up to date. The checker refuses a Silver explainer
that loads any script, style or image from the network.

Two smaller visuals sit beside it:

- `explainers/readme-flow.svg` — one animated SVG (CSS or SMIL, no script, so GitHub renders it)
  at the top of the README: the system's parts and one request moving through them.
- optionally a **short video** (about a minute, silent, captioned) built from real screenshots and
  real demo data, for people who will not click through an explainer. Commit the MP4 and its
  source (e.g. a Remotion project in `explainers/video/`) so the video, too, can be re-rendered
  when the system changes. Link it from README and as `explainer.video`.

See [templates/EXPLAINER_GUIDE.md](templates/EXPLAINER_GUIDE.md).

### tests/ — the proof you can run
Acceptance tests named or tagged with the R-ids they prove (`test_R004_logs_every_call`, or a
docstring line `Proves: R-004, R-005`). **Start the system as a process and talk to it from outside**
(HTTP in, HTTP and database out). A test that imports the code cannot judge a rebuild in another
language: in the first rebuild that was 6 tests of 41. Tests must run offline (fake upstream LLM).

## 4. The workflow

```
  ┌─────────┐   ┌─────────┐   ┌──────────┐   ┌───────────┐   ┌──────────┐   ┌──────────┐
  │ 1 FRAME │ → │ 2 SPEC  │ → │ 3 PROVE  │ → │ 4 RENDER  │ → │ 5 SHOW   │ → │ 6 SEAL   │
  │ GOAL    │   │ SPEC    │   │ tests +  │   │ code via  │   │ demo +   │   │ prompts  │
  │ prax    │   │ contracts│  │ demo data│   │ PROMPTS   │   │ explainer│   │ replayed │
  └─────────┘   └─────────┘   └──────────┘   └───────────┘   └──────────┘   └──────────┘
        ▲                                                                         │
        └──────────────── ROADMAP next milestone · DECISIONS logged throughout ───┘
```

1. **Frame** — write GOAL.md and `prax.yaml`. Agree the pitch and non-goals.
2. **Spec** — glossary, components, contracts, R-ids. Contracts shared with sibling systems are
   copied *by version* (see §6).
3. **Prove** — write acceptance tests and the demo scenario *before or alongside* the code. The demo
   is a test you can watch.
4. **Render** — build the code, one prompt per step, recording each prompt in PROMPTS.md as you go
   (not afterwards from memory).
5. **Show** — record demo data, write DEMO.md, build the animated explainer, publish it.
6. **Seal** — run `tools/prax_check.py` (each repo vendors a copy, so it checks itself after it
   leaves the ecosystem); update ROADMAP and DECISIONS; tag the release with the
   model and date in `prax.yaml: built_with`. Optionally run **P-REBUILD** in a scratch folder to
   prove the prompts still work.

## 5. Rules (the ones that keep you honest)

1. **No code without spec.** A pull request that adds behaviour adds or changes an R-id.
2. **No R-id without proof.** Every requirement is covered by a test, or its row says `manual:` with
   the demo step that shows it.
3. **No repo without rebuild prompts.** PROMPTS.md exists and ends with P-REBUILD and P-VERIFY.
4. **Clone-and-see.** A fresh clone shows the system working from recorded demo data with one
   command and no secrets.
5. **Publish the blueprint, not just the code.** GOAL, SPEC, ARCHITECTURE, PROMPTS, DECISIONS and
   ROADMAP live in `blueprint/`, and the README says so near the top, in a sentence.
6. **Secrets stay out.** Keys are env vars; demo data is scrubbed; the explainer works offline.
7. **Decisions are written down the day they are made**, including autonomous ones.
8. **Contracts are versioned.** Breaking a contract other systems use means a new version id.

## 6. Ecosystems: several systems that plug together

When a system is split into sibling repos, the shared surface is a set of **contracts**, such as
`K-log-schema@1`, the table the proxies write and the console reads. Each has one owner; the registry
is [ecosystem/CONTRACTS.md](ecosystem/CONTRACTS.md). The owner's SPEC.md defines the contract in full. Each consumer's SPEC.md has a **"Contracts we
depend on"** section naming the id and version and copying the minimum it relies on. A consumer's
tests include a fixture produced by the owner (e.g. a demo SQLite file), so a broken contract fails
the build of the consumer. This is how independent repos can be recombined later without a monster
monorepo.

When a repo needs another repo's code, it **copies** it (llm-proxy-firewall began as a copy of
llm-proxy-log; vxc-motors-sim vendors the firewall proxy) and keeps its own tests, instead of
depending on a shared package. Each repo stays clonable and runnable alone; the contract version is
what says two copies still agree. The checker is vendored the same way: copy the latest
`tools/prax_check.py` from prax-systems when you touch a repo.

## 7. Rebuilding with a newer model

1. **Pin** the commit you rebuild from, and write it down.
2. **Rebuild.** Give the model `prax.yaml`, `blueprint/`, `tests/` and `demo/data/`, but not the code.
   Paste **P-REBUILD** with the target language. If one prompt drifts, replay P-01… in order.
3. **Score it with the original's own tests.** Small adapters, with the names of the original programs,
   start the rebuild instead ([example](rebuilds/llm-proxy-log-ts/adapters/)). Keep the first score.
   Rewrite only the tests that cannot run from outside.
4. **Compare the two versions** on the recorded traffic and on unusual requests
   ([example](rebuilds/llm-proxy-log-ts/compare.py)). Each difference is a bug in one of them or a gap
   in the spec.
5. **Record it**: a result for every R-id with its evidence (`result.json`), every place where the
   model had to guess, and anything that made the test less than fair. Fix the gaps in the blueprint.

## 8. Levels

| Level | Means | Check |
|---|---|---|
| **Bronze** | The required files exist and are filled in; the README has a quickstart | `prax_check.py <repo>` |
| **Silver** | Bronze, and every R-id has a test or a `manual:` check; recorded demo data; an offline explainer | `--level silver` |
| **Gold** | Silver, and a rebuild in another language or by another model passed every R-id, with evidence | `--level gold --record result.json` |

Silver is the bar for publishing. Gold belongs to a version of the spec: when the spec gains a
requirement that the record does not prove, the check fails until the system is rebuilt again.
llm-proxy-log reached Gold at commit `7c95502`.
