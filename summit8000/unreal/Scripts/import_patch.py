"""Quality test: lay the finer ground of Tools/fine_patch.py over the middle of a TEST copy of a level (S8K_MAP is required) and lower the 8 m ground under it."""
import array, json, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c
GEN = os.path.join(c.UNREAL_DIR, "Generated", c.PEAK)


def floats(path):
    a = array.array("f")
    with open(path, "rb") as f:
        a.frombytes(f.read())
    return a


def main(log):
    assert os.environ.get("S8K_MAP") and os.environ["S8K_MAP"] != c.PASCAL, "only for a test copy"
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem); eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    label = c.PASCAL + "_Patch"; base = None
    for a in eas.get_all_level_actors():
        if isinstance(a, unreal.LandscapeProxy):
            if a.get_actor_label() == label:
                eas.destroy_actor(a)
            else:
                base = a
    assert base, "no ground in this level"
    sub = unreal.get_editor_subsystem(unreal.LandscapeEditorSubsystem)
    low = floats(GEN + "_patch_base.f32"); sub.set_heightmap_data(base, base.get_edit_layers()[0].get_layer_name(), [v * 100.0 for v in low])
    m = json.load(open(GEN + "_patch.json")); z = floats(GEN + "_patch.f32"); lo, hi = min(z), max(z); n = m["n"]; comps = (n - 1) // 126
    land = sub.create_landscape(unreal.Vector(0.0, 0.0, (hi + lo) * 50.0), unreal.Rotator(0.0, 0.0, 0.0), unreal.Vector(m["cellM"] * 100.0, m["cellM"] * 100.0, (hi - lo + 200.0) * 100.0 / 512.0),
                                unreal.IntPoint(comps, comps), 2, 63, base.get_editor_property("landscape_material"))
    land.set_actor_label(label); sub.set_heightmap_data(land, land.get_edit_layers()[0].get_layer_name(), [v * 100.0 for v in z])
    back = sub.get_heightmap_data(land, "None"); o = land.get_actor_location()
    log("patch at %.1f, %.1f: %d x %d components, top %.1f m (file %.1f), middle %.1f m (file %.1f)" % (o.x, o.y, comps, comps, max(back) / 100.0, hi, back[(n // 2) * n + n // 2] / 100.0, z[(n // 2) * n + n // 2]))
    assert abs(max(back) / 100.0 - hi) < 0.5
    assert les.save_current_level(), "save failed"


c.run("import_patch", main)
