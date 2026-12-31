"""Shared helpers for the Summit 8000 editor scripts."""
import json, os, traceback
import unreal

UNREAL_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SUMMIT_DIR = os.path.dirname(UNREAL_DIR)
TERRAIN_DIR = os.path.join(SUMMIT_DIR, "terrain", "unreal")
OUT_DIR = os.path.join(UNREAL_DIR, "Saved", "S8K")
# Which peak the scripts work on: the id used in summit8000/data/peaks.json, from S8K_PEAK.
PEAK = os.environ.get("S8K_PEAK", "everest")
PASCAL = "".join(w.capitalize() for w in PEAK.split("-"))      # everest -> Everest, nanga-parbat -> NangaParbat
MAP_PATH = "/Game/Maps/" + (os.environ.get("S8K_MAP") or PASCAL)      # S8K_MAP: a test copy of the level, so that the app's own stays as it is


def terrain_meta(peak=None):
    peak = peak or PEAK
    with open(os.path.join(TERRAIN_DIR, peak + "_unreal.json")) as f:
        return json.load(f)


def km_to_world(x_east_km, y_north_km, alt_m):
    """Project local km (x east, y north, origin at summit) to Unreal cm.
    Unreal +X is east and +Y is south; Z is altitude above sea level."""
    return unreal.Vector(x_east_km * 100000.0, -y_north_km * 100000.0, alt_m * 100.0)


_summit = {}


def summit_km(peak=None):
    """(x east km, y north km, height m) of the highest built terrain within 1.5 km of the square's centre.
    The whole-square maximum can belong to a neighbour (K2 inside the Broad Peak square), so never use that."""
    peak = peak or PEAK
    if peak not in _summit:
        import struct
        n, r = 4033, 190
        # Broad Peak: sources disagree about the true summit (30 December 2026), and the highest built cell within 1.5 km
        # is on another top. Until it is settled, centre on the point that carries the label: the square's centre.
        hint = {"broad-peak": (0.0, 0.0, 2)}.get(peak)
        half = terrain_meta(peak)["extentKm"] / 2.0
        best = (-1e9, 0, 0)
        with open(os.path.join(UNREAL_DIR, "Generated", peak + "_4033.f32"), "rb") as f:
            half0 = terrain_meta(peak)["extentKm"] / 2.0
            cr, cc = n // 2, n // 2
            if hint:
                cc = int(round((hint[0] + half0) / (2.0 * half0) * (n - 1))); cr = int(round((half0 - hint[1]) / (2.0 * half0) * (n - 1))); r = hint[2]
            for row in range(cr - r, cr + r + 1):
                f.seek((row * n + cc - r) * 4)
                vals = struct.unpack("<%df" % (2 * r + 1), f.read(4 * (2 * r + 1)))
                m = max(vals)
                if m > best[0]:
                    best = (m, row, cc - r + vals.index(m))
        cell = 2.0 * half / (n - 1)
        _summit[peak] = (best[2] * cell - half, half - best[1] * cell, best[0])
    return _summit[peak]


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
