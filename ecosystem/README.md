# The ecosystem

Four systems were built with Prax Systems in October and November 2026, first as folders of one
learning project (`agent-session-inspector`), then published as standalone repositories. Each one
clones and runs alone; they fit together only through the [contracts](CONTRACTS.md).

```mermaid
flowchart LR
  A[vxc-motors-sim<br/>12 employee agents] -- K-agent-headers@1 --> F[llm-proxy-firewall<br/>proxy + log + firewall]
  L[llm-proxy-log<br/>proxy + log + dashboard] -. copied into .-> F
  L -- K-log-schema@1 --> C[llm-session-console<br/>drill-down, replay, galaxy]
  F -- K-log-schema@2 --> C
```

| Repo | What it is | Checker | Explainer video |
|---|---|---|---|
| [llm-proxy-log](https://github.com/claudiucalomfirescu/llm-proxy-log) | LLM proxy that logs every call per user | ✅ Silver | [watch](https://github.com/claudiucalomfirescu/llm-proxy-log/blob/main/explainers/proxy-log-explainer.mp4) |
| [llm-proxy-firewall](https://github.com/claudiucalomfirescu/llm-proxy-firewall) | LLM logging proxy with a policy firewall | ✅ Silver | [watch](https://github.com/claudiucalomfirescu/llm-proxy-firewall/blob/main/explainers/firewall-explainer.mp4) |
| [vxc-motors-sim](https://github.com/claudiucalomfirescu/vxc-motors-sim) | Simulated BMW dealership run by LLM agents | ✅ Silver | [watch](https://github.com/claudiucalomfirescu/vxc-motors-sim/blob/main/explainers/vxc-explainer.mp4) |
| [llm-session-console](https://github.com/claudiucalomfirescu/llm-session-console) | Drill down into and replay LLM agent sessions | ✅ Silver | [watch](https://github.com/claudiucalomfirescu/llm-session-console/blob/main/explainers/console-explainer.mp4) |

The full results, with the number of requirements each repo covers, are recorded in
[demo/data/check_ecosystem.txt](../demo/data/check_ecosystem.txt) (23 December 2026). Run
[demo/check_ecosystem.sh](../demo/check_ecosystem.sh) to check them again. Each repo also has an animated
explainer, `explainers/index.html`, to open from a clone.

llm-proxy-log has also been [rebuilt in TypeScript](../rebuilds/llm-proxy-log-ts/README.md) from its
blueprint, and is the first to reach Gold (at commit `7c95502`).
