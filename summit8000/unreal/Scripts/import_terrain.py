"""Create the Everest level and its Landscape at true scale.

Uses the detailed 8 m terrain from Tools/detail_terrain.py when Generated/<peak>_4033.f32
exists, otherwise the 30 m .r16 from summit8000/terrain/unreal. Heights are written as
world-space centimetres, so Z in the level is altitude above sea level. +X east, +Y south."""
import array, json, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

PEAK = "everest"
GEN = os.path.join(c.UNREAL_DIR, "Generated")


def load_heights(log):
    meta = c.terrain_meta(PEAK)
    f32 = os.path.join(GEN, PEAK + "_4033.f32")
    sunk = os.path.join(GEN, PEAK + "_4033_sunk.f32")   # Landscape lowered under separate ice meshes
    if os.path.exists(sunk):
        f32 = sunk
        log("using the terrain sunk under the ice meshes")
    if os.path.exists(f32):
        d = json.load(open(os.path.join(GEN, PEAK + "_detail.json")))
        a = array.array("f")
        with open(f32, "rb") as f:
            a.frombytes(f.read())
        log("source: detailed terrain, synthetic detail below 30 m")
        return d["size"], meta["extentKm"], min(a), max(a), [v * 100.0 for v in a]
    raw = array.array("H")
    with open(os.path.join(c.TERRAIN_DIR, meta["heightmap"]), "rb") as f:
        raw.frombytes(f.read())
    zmin, zmax = meta["zMinM"], meta["zMaxM"]
    log("source: 30 m heightmap")
    return meta["size"][0], meta["extentKm"], zmin, zmax, [(zmin + h / 65536.0 * (zmax - zmin)) * 100.0 for h in raw]


def main(log):
    n, extent_km, zmin, zmax, heights_cm = load_heights(log)
    assert len(heights_cm) == n * n
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    old_material = None
    if unreal.EditorAssetLibrary.does_asset_exist(c.MAP_PATH):
        # Replace the terrain in place so the sky, lights and cameras in the level survive.
        assert les.load_level(c.MAP_PATH), "could not load level"
        for a in eas.get_all_level_actors():
            if isinstance(a, unreal.LandscapeProxy):
                old_material = old_material or a.get_editor_property("landscape_material")
                eas.destroy_actor(a)
    else:
        assert les.new_level(c.MAP_PATH), "could not create level"

    xy = extent_km * 100000.0 / (n - 1)                 # cm per quad
    z_scale = (zmax - zmin + 200.0) * 100.0 / 512.0     # 100 m of headroom each way
    z_mid = (zmax + zmin) * 50.0
    sections = 2 if n > 2017 else 1
    comps = (n - 1) // (63 * sections)
    sub = unreal.get_editor_subsystem(unreal.LandscapeEditorSubsystem)
    land = sub.create_landscape(
        unreal.Vector(0.0, 0.0, z_mid), unreal.Rotator(0.0, 0.0, 0.0),
        unreal.Vector(xy, xy, z_scale), unreal.IntPoint(comps, comps), sections, 63, old_material)
    land.set_actor_label("Everest_Landscape")
    layer = land.get_edit_layers()[0].get_layer_name()
    sub.set_heightmap_data(land, layer, heights_cm)

    back = sub.get_heightmap_data(land, "None")
    mid = (n // 2) * n + (n // 2)
    log("resolution %d, %d x %d components, %d section(s), %.2f cm per quad, z scale %.3f" % (n, comps, comps, sections, xy, z_scale))
    log("merged centre sample: %.1f m" % (back[mid] / 100.0))
    log("merged max %.1f m, min %.1f m" % (max(back) / 100.0, min(back) / 100.0))
    assert les.save_current_level(), "save failed"


c.run("import_terrain", main)
