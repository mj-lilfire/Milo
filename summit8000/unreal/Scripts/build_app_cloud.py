"""Build S8K_M_CloudApp: the cloud material the running app uses, with no film's placed banks or plume in it."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.pop("S8K_CLOUD_LAYERS", None); os.environ.pop("S8K_CLOUD_PLUME", None)
import s8k_common as c
import s8k_clouds
s8k_clouds.NAME = "S8K_M_CloudApp"
c.run("build_app_cloud", s8k_clouds.build_material)
