# Prax Systems

> Ship code with the specs and prompts to rebuild it.

<p align="center"><img src="explainers/readme-flow.svg" alt="A repo keeps its blueprint, tests and recorded data. The code can be replaced: llm-proxy-log was written in Python and rebuilt in TypeScript, and the same checks passed on both." width="100%"></p>

Code is written with today's model and is out of date within months. What it was supposed to do, and
why, usually stays in a chat history that nobody keeps. Prax Systems is a small method for keeping
that part: every repo ships a [`blueprint/`](blueprint/) folder (goal, numbered requirements,
decisions, the prompts that built it) next to its code, plus tests and recorded data that can judge
any other version of the code. A checker of one file tells you whether a repo really does it.

It is meant for systems of several parts, such as agents, proxies, services and consoles, where most
of the behaviour happens between the parts.

**See it explained:** [one-minute video](explainers/prax-explainer.mp4) · animated page:
[explainers/index.html](explainers/index.html) (open it from a clone)

## Does it work? We tried it

In December 2026 a newer model rebuilt [llm-proxy-log](https://github.com/claudiucalomfirescu/llm-proxy-log),
a Python logging proxy, in TypeScript from its blueprint. The code is in
[rebuilds/llm-proxy-log-ts](rebuilds/llm-proxy-log-ts/). The numbers are for the
[version that was rebuilt](https://github.com/claudiucalomfirescu/llm-proxy-log/tree/7c95502); the original has gained
features and requirements since.

| Check | Result |
|---|---|
| Requirements in the spec that the rebuild meets | 34 of 34 |
| Original tests that can run against another language | 35 of 35 pass, the first time they were run |
| Original tests that cannot, because they import Python code | 6, rewritten for the rebuild |
| Recorded calls that both versions log identically | 130 of 130 |
| Unusual requests that both versions log identically | 8 of 13 |

Three of the five differences are places where the **original** breaks its own spec. The other two
are questions the spec does not answer. The rebuild also had to guess twelve default settings,
because the spec pointed to the code for them. [What we learned, and how fair the test was](rebuilds/llm-proxy-log-ts/README.md).

## Quickstart (no install, no key)

```bash
git clone https://github.com/claudiucalomfirescu/prax-systems && cd prax-systems
python3 tools/prax_check.py examples/minimal --level silver   # the smallest repo that passes
./demo/check_ecosystem.sh                                     # check the four published systems
```

Start your own system from the templates, and let the checker list what is missing:

```bash
cp -r templates ../my-system && mkdir ../my-system/tools && cp tools/prax_check.py ../my-system/tools/
cd ../my-system && python3 tools/prax_check.py . --level silver
```

## What a repo contains

```
blueprint/     GOAL.md          why it exists, for whom, what success looks like
               SPEC.md          the source of truth: contracts (K-…@1) and requirements (R-001…)
               DECISIONS.md     every choice, with the alternatives
               PROMPTS.md       the prompts that built it, plus one to rebuild it and one to verify
               ARCHITECTURE.md  the parts, and which code meets which requirement
               ROADMAP.md       done and next
tests/         each test names the requirement it proves
demo/          recorded data, so a clone shows something real without a key
explainers/    an animated page that works offline
prax.yaml      the manifest: what this is and how to run it
<code>         one version of the system; the part you may replace
```

| Level | Means |
|---|---|
| **Bronze** | the files exist and are filled in |
| **Silver** | and every requirement has a test or a manual check, with recorded data and an offline explainer |
| **Gold** | and the system was rebuilt from its blueprint, with proof for every requirement |

The method is one read: [METHOD.md](METHOD.md). Every file has a [template](templates/).

## Systems built with it

| Repo | What it is |
|---|---|
| [llm-proxy-log](https://github.com/claudiucalomfirescu/llm-proxy-log) | A proxy that logs every LLM call per user |
| [llm-proxy-firewall](https://github.com/claudiucalomfirescu/llm-proxy-firewall) | The same proxy with a policy firewall |
| [vxc-motors-sim](https://github.com/claudiucalomfirescu/vxc-motors-sim) | A car dealership whose 12 employees are LLM agents |
| [llm-session-console](https://github.com/claudiucalomfirescu/llm-session-console) | Browse and replay the sessions those systems log |

They share no code, only [versioned contracts](ecosystem/CONTRACTS.md); [ecosystem/](ecosystem/README.md)
shows how they connect. This repo follows its own method: see its [blueprint](blueprint/SPEC.md), and run
its tests with `python3 -m unittest discover -s tests`.

## License

Apache License 2.0, see [LICENSE](LICENSE).
