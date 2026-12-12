# T033 partial build entry: builds only the new bush and tree-young variant keys.
import os
import runpy

os.environ["ABRAXAS_ENV_TARGETS"] = "tree-young-twin,tree-young-lean,bush-tall,bush-spread"
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_environment.py"), run_name="__main__")
