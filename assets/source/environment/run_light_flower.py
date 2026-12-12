# Plaza light flower build entry (2026-12-12): builds only the `light-flower` key.
import os
import runpy

os.environ["ABRAXAS_ENV_TARGETS"] = "light-flower"
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_environment.py"), run_name="__main__")
