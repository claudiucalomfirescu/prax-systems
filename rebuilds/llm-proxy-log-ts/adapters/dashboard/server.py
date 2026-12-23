import os
import sys

os.execvp("node", ["node", "--no-warnings", os.path.join(os.environ["REBUILD"], "src/dashboard.ts"), *sys.argv[1:]])
