# <name>

> <one-liner from prax.yaml>

<p align="center"><img src="explainers/readme-flow.svg" alt="Animated diagram of how <name> works" width="100%"></p>

## The problem it solves
One short paragraph: the world without this system, in words a stranger understands.

## What it is
Two or three sentences, then the screenshots that matter.

**Animated explainer:** [explainers/index.html](explainers/index.html) · [published](<artifact link>) ·
**Video (≈60 s, optional):** [explainers/<name>-explainer.mp4](explainers/<name>-explainer.mp4)

## 60-second quickstart (no API key)
```bash
git clone <url> && cd <name>
pip install -r requirements.txt
python3 demo/run_demo.py         # opens on recorded demo data
```

## Run it live
```bash
export <KEY>=...
...
```

## How it works
One Mermaid diagram, five bullets. Details: [ARCHITECTURE.md](blueprint/ARCHITECTURE.md).

## Rebuild it from the blueprint
This repo ships its [`blueprint/`](blueprint/), not only its code: the goal, the numbered
requirements, the decisions and the prompts that built it. Give that folder to a newer model with the
**P-REBUILD** prompt in [PROMPTS.md](blueprint/PROMPTS.md), and check the result with the same tests and
recorded data. The method is [Prax Systems](https://github.com/claudiucalomfirescu/prax-systems).

## Tests
```bash
python3 -m unittest discover -s tests    # offline, fake upstream
```
