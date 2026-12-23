# Adapters

The original tests are Python and start `proxy/proxy.py`, `dashboard/server.py` and `demo/run.py`. These
files have the same names and hand over to the TypeScript rebuild, so `verify.py` can run the original
test files without changing a line of them. They contain no behaviour of their own.

- `proxy/proxy.py`, `dashboard/server.py`, `demo/run.py`: replace themselves with `node <the .ts file>`.
- `proxy/gateway.py`: the gateway tests import a Python class. This one starts the rebuilt proxy with
  the same settings as `GATEWAY_*` variables, sends the request over HTTP and reads the route, attempts
  and cost back from the log row.
- `proxy/logstore.py`, `demo/recording.py`: call the rebuild from the command line.
