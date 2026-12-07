"""T032 partial build entry: builds only the T032 architecture keys and leaves environment_kit.blend untouched.

agy cannot pass environment variables, so the target list lives here. Claude edits the list per stage (pilot, rollout).
"""
import os
import runpy

os.environ["ABRAXAS_ENV_TARGETS"] = "plaza-hall,library,memory-gate,lake-pavilion"
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_environment.py"), run_name="__main__")
