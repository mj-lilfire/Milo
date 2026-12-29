"""Shared helpers for the Summit 8000 editor scripts."""
import json, os, traceback
import unreal

UNREAL_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SUMMIT_DIR = os.path.dirname(UNREAL_DIR)
TERRAIN_DIR = os.path.join(SUMMIT_DIR, "terrain", "unreal")
OUT_DIR = os.path.join(UNREAL_DIR, "Saved", "S8K")
MAP_PATH = "/Game/Maps/Everest"


def terrain_meta(peak="everest"):
    with open(os.path.join(TERRAIN_DIR, peak + "_unreal.json")) as f:
        return json.load(f)


def km_to_world(x_east_km, y_north_km, alt_m):
    """Project local km (x east, y north, origin at summit) to Unreal cm.
    Unreal +X is east and +Y is south; Z is altitude above sea level."""
    return unreal.Vector(x_east_km * 100000.0, -y_north_km * 100000.0, alt_m * 100.0)


def run(name, fn, quit_editor=True):
    """Run fn, write its report (or traceback) to Saved/S8K/<name>.txt, then quit."""
    os.makedirs(OUT_DIR, exist_ok=True)
    lines = []
    try:
        fn(lines.append)
        lines.append("RESULT: OK")
    except Exception:
        lines.append(traceback.format_exc())
        lines.append("RESULT: FAILED")
    with open(os.path.join(OUT_DIR, name + ".txt"), "w") as f:
        f.write("\n".join(str(l) for l in lines))
    if quit_editor:
        unreal.SystemLibrary.quit_editor()
