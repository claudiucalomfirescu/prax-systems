# llm-proxy-log, rebuilt in TypeScript

The claim behind Prax Systems is that a repo's blueprint is enough to build its code again. This folder
tests that claim on [llm-proxy-log](https://github.com/claudiucalomfirescu/llm-proxy-log) at commit
[`7c95502`](https://github.com/claudiucalomfirescu/llm-proxy-log/tree/7c95502), written in Python in
October 2026. Claude Opus 5.6 rebuilt it in TypeScript on 23 December 2026.

**The claim held for this system, with gaps in the blueprint that are listed below.** Every requirement passes, and
the two versions log all 130 recorded calls identically.

## Try it

Needs Node 22.18 or newer. Nothing to install.

```bash
node src/dashboard.ts --demo        # http://127.0.0.1:8091, the recorded week
node demo/run.ts --offline          # new traffic from a stand-in LLM, no key
node --test test/*.test.ts          # the rebuild's own tests
```

Repeat the experiment (also needs git and Python 3.12):

```bash
python3 verify.py                   # the original's own tests, against the rebuild
python3 compare.py                  # the same requests through both versions
```

## Results

| Check | Result | Recorded in |
|---|---|---|
| Requirements met | 34 of 34 (3 of them checked by hand) | [result.json](result.json) |
| Original tests, not a line changed | 35 of 35 pass | [result.json](result.json) |
| Original tests that only Python can run | 6, rewritten in [test/](test/) | [verify.py](verify.py) |
| Recorded calls logged identically | 130 of 130 | [comparison.json](comparison.json) |
| Unusual requests logged identically | 8 of 13 | [comparison.json](comparison.json) |

The 35 tests passed the first time they were run. One fix came later, from the comparison: the rebuild
only recognised `Bearer` with a capital B when it removed secrets from the log.

## Where the two versions differ

| Request | Original | Rebuild | Who follows the spec |
|---|---|---|---|
| `DELETE /v1/...` | 501, not logged | forwarded and logged | the rebuild (R-001, "every request") |
| The client's key inside a message | written to the log | removed | the rebuild (R-013) |
| Another model answers than the one asked for | logs the model asked for | logs the model that answered | the rebuild (`upstream_model`) |
| `GET /v1/models` | `route` empty | `route` is `passthrough` | the spec does not say |
| A body that is not JSON | `passthrough` | `direct` | the spec does not say |

The original's tests miss all five. Comparing two versions found bugs that testing one did not.

## What the blueprint left out

- **Settings.** The spec sends the reader to `proxy/gateway.py` for the `GATEWAY_*` settings. A rebuild
  does not have that file. Twelve defaults had to be guessed, and eight of the guesses were different.
- **A Python detail in a contract.** A session id is a hash of the first message "as JSON". Python and
  JavaScript write accents and spaces differently, so the ids only match if you copy Python's format.
  A later prompt says so; the spec does not.
- **A bug in a prompt.** P-04 asks for a cache key without the `stream` field. That can hand a streamed
  answer to a caller who did not ask for one. The rebuild keeps the field.
- **A stale number.** P-VERIFY expects 125 calls. The data has 130.
- **Things nobody specified.** The original's `view_log.py` is not in the spec, so it was not rebuilt.

These became rules in [METHOD.md](../../METHOD.md) and lines in the [templates](../../templates/).

## How fair was the test

- The rebuild used the blueprint, the tests and the demo data, as P-REBUILD asks. The original's proxy,
  gateway and dashboard page were read only after the first full test run.
- It was not blind. The model had read four kinds of original file before it started: the dashboard
  server, the log store, the fake LLM and the demo scripts.
- Both versions were written by models of the same family. A different vendor's model would be a
  stronger test.
- `compare.py` uses a stand-in provider that returns the recorded answers. The live provider was tried
  once, with four calls on a free model.

## One deliberate difference

The original falls back to a paid model by default. The rebuild has no default fallback: it never moves
a free call to a paid model unless you set `GATEWAY_FALLBACK_MODEL`.
