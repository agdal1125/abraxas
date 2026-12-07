# T031 partial build entry: agy cannot set environment variables, so this fixed script picks the keys.
# Claude edits the key list per stage (pilot, then rollout); agy only runs it.
import os
import runpy

os.environ["ABRAXAS_ENV_TARGETS"] = "tree-round,tree-layered,tree-slender,tree-young,bush,rock-large,rock-small,pebbles"
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_environment.py"), run_name="__main__")
