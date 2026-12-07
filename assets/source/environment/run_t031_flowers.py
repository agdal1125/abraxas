# T031 flower build entry: agy cannot set environment variables, so this fixed script picks the keys.
# build_flowers.py renders one preview sheet that needs all six keys, so all six are always built.
import os
import runpy

os.environ["ABRAXAS_ENV_TARGETS"] = "flower-cluster-red,flower-cluster-yellow,flower-cluster-white,flower-cluster-pink,flower-cluster-purple,grass-small"
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_flowers.py"), run_name="__main__")
