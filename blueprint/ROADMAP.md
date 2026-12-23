# Roadmap · Prax Systems

Status: ✅ done · 🔜 in progress · ⏳ planned · 💤 parked

| Milestone | Delivers | Status |
|---|---|---|
| M1 · v0.1 method, templates, checker | R-001…R-011 | ✅ 2026-10-30 |
| M2 · Applied to 4 repos (proxy-log, proxy-firewall, motors-sim, session-console) | Silver for each | ✅ 2026-10-31, published 2026-11-01 |
| M3 · Animated explainer of the method, published | R-007 | ✅ 2026-10-31 |
| M4 · Blueprint folder (K-prax-repo@0.2) + README callout in all 5 repos | R-012, R-013 | ✅ 2026-11-02 |
| M5 · Method 0.3: written down from practice (README diagram, video, maintenance prompts, copies not imports), R-007 automated, ecosystem check, contract registry, 60 s video | R-007, R-008, R-014, D-010…D-014 | ✅ 2026-11-13 |
| M6 · First Gold: llm-proxy-log rebuilt in TypeScript from its blueprint, scored with its own tests | R-015, R-016, method 0.4 | ✅ 2026-12-23 |
| M7 · Fix what the rebuild found: settings, session id format and test portability in the blueprints of the four systems | | ⏳ |
| M8 · A blind rebuild by another vendor's model, with no access to the original code | | ⏳ |

## Next
M8 is the stronger test. The first rebuild was done by a model of the same family as the original's
author, and it had read some of the original files
([details](../rebuilds/llm-proxy-log-ts/README.md#how-fair-was-the-test)). A larger system such as
llm-proxy-firewall (58 requirements) would also say more than the smallest one does.

## Ideas, not commitments
- A catalogue page generated from every repo's prax.yaml.
- Ship `compare.py` as a general tool: two commands, one recorded log, one table of differences.
