# Architecture · Prax Systems

```mermaid
flowchart LR
  M[METHOD.md<br/>layers · files · rules] --> T[templates/]
  T -->|copy & fill| R1[llm-proxy-log]
  T --> R2[llm-proxy-firewall]
  T --> R3[vxc-motors-sim]
  T --> R4[llm-session-console]
  C[tools/prax_check.py] -->|bronze / silver| R1 & R2 & R3 & R4
  E[explainers/<br/>index.html · readme-flow.svg · video] -.explains.-> M
  D[demo/check_ecosystem.sh] -->|clones, runs| C
  R1 -->|blueprint, tests, data| N[rebuilds/llm-proxy-log-ts] -->|result.json, gold| C
```

## Runtime
| Process | Command |
|---|---|
| checker | `python3 tools/prax_check.py <repo> [--level silver] [--json]` |
| ecosystem check | `./demo/check_ecosystem.sh` (uses `../<repo>` if cloned, else a shallow clone in a temp folder) |
| rebuild score | `cd rebuilds/llm-proxy-log-ts && python3 verify.py && python3 compare.py` |
| video | `cd explainers/video && npm i && npx remotion render PraxExplainer ../prax-explainer.mp4` |
| tests | `python3 -m unittest discover -s tests` |

## Requirement → code map
| R-id | Where |
|---|---|
| R-001, R-003, R-004, R-011, R-012, R-013 | `tools/prax_check.py:bronze` |
| R-002 | `tools/prax_check.py:requirements` |
| R-005 | `tools/prax_check.py:uncovered` |
| R-006, R-007 | `tools/prax_check.py:silver` |
| R-015 | `tools/prax_check.py:gold` |
| R-016 | `rebuilds/llm-proxy-log-ts/` |
| R-008 | `ecosystem/CONTRACTS.md` |
| R-009 | `tools/prax_check.py` imports |
| R-014 | `demo/check_ecosystem.sh` |
| R-010 | `templates/` |

## Extension points
Add a level as a function next to `bronze`, `silver` and `gold`; add a rebuild as a folder in
`rebuilds/` with a `result.json`; add a template in `templates/` and a line in METHOD.md §3.
