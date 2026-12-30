"""Place the route overlay in the peak's level: camp and feature markers, link lines and labels.

The mesh and its JSON come from Tools/route_mesh.py. Positions are the route records' own, mostly
unverified; waypoints that disagree with the terrain by more than 150 m are not drawn. The line is a
schematic link between waypoints, not the climbed line.

S8K_ROUTE=1 builds it; anything else removes it from the level (so clean stills stay clean)."""
import json, math, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

GEN = os.path.join(c.UNREAL_DIR, "Generated")
MESH_PATH = "/Game/Generated/S8K_SM_%s_Route" % c.PASCAL
MAT_DIR, MAT_NAME = "/Game/Materials", "S8K_M_Route"
GLOW = float(os.environ.get("S8K_ROUTE_GLOW", "9000"))      # nits; daylight snow is about this bright

ROUTE_HLSL = r"""
// UV.y: 0 mapped route line, 0.2 schematic straight link (dim), 0.5 feature marker, 1 camp or summit marker.
float3 linkCol = UV.y < 0.1 ? float3(1.0, 0.72, 0.10) : float3(0.55, 0.60, 0.68) * 0.45;
float3 markCol = float3(1.0, 1.0, 1.0);
float3 col = UV.y < 0.3 ? linkCol : markCol * (UV.y < 0.75 ? 0.75 : 1.0);
return col * Glow;
"""


def build_material():
    mel = unreal.MaterialEditingLibrary
    path = MAT_DIR + "/" + MAT_NAME
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            MAT_NAME, MAT_DIR, unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
    uv = mel.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -900, 0)
    glow = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -900, 200)
    glow.set_editor_property("r", GLOW)
    cu = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -500, 0)
    cu.set_editor_property("code", ROUTE_HLSL)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    ins = []
    for nm in ("UV", "Glow"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    cu.set_editor_property("inputs", ins)
    mel.connect_material_expressions(uv, "", cu, "UV")
    mel.connect_material_expressions(glow, "", cu, "Glow")
    mel.connect_material_property(cu, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    return mat


def main(log):
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for a in eas.get_all_level_actors():
        if a.get_actor_label().startswith("S8K_Route"):
            eas.destroy_actor(a)
    obj = os.path.join(GEN, c.PEAK + "_route.obj")
    if os.environ.get("S8K_ROUTE") != "1" or not os.path.exists(obj):
        assert les.save_current_level(), "save failed"
        log("route overlay removed" if os.path.exists(obj) else "no route mesh for this peak; nothing placed")
        return
    info = json.load(open(os.path.join(GEN, c.PEAK + "_route.json"), encoding="utf-8"))
    mat = build_material()
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", obj)
    task.set_editor_property("destination_path", "/Game/Generated")
    task.set_editor_property("destination_name", "S8K_SM_%s_Route" % c.PASCAL)
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    mesh = unreal.EditorAssetLibrary.load_asset(MESH_PATH)
    assert mesh, "route mesh import failed"
    mesh.set_material(0, mat)
    unreal.EditorAssetLibrary.save_asset(MESH_PATH)
    actor = eas.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    actor.set_actor_label("S8K_Route")
    actor.static_mesh_component.set_static_mesh(mesh)
    actor.static_mesh_component.set_editor_property("cast_shadow", False)
    actor.set_editor_property("tags", ["S8KRoute"])                # the fly camera shows and hides layers by tag
    ob, ext = actor.get_actor_bounds(False)
    log("route mesh: %d triangles, bounds centre %s extent %s" % (mesh.get_num_triangles(0), ob, ext))

    # Labels face the main still's camera.
    import s8k_views
    rv = s8k_views.route_view()
    if rv:
        cam = (rv[0], rv[1])                               # the route viewpoint the fly-through ends on
    elif c.PEAK == "everest":
        cam = (-14.0, -8.0)
    else:
        b = math.radians(s8k_views.SHOTS[c.PEAK][0][0]); sx, sy, _ = c.summit_km()
        cam = (sx + 12.0 * math.sin(b), sy + 12.0 * math.cos(b))
    drawn = skipped = 0
    for r in info["routes"]:
        for w in r["waypoints"]:
            if not w["drawn"]:
                skipped += 1
                continue
            if w["kind"] == "feature" and os.environ.get("S8K_ROUTE_FEATURES") != "1":
                continue                                             # features get a marker; labels only on camps and summit
            loc = c.km_to_world(w["xKm"], w["yKm"], w["terrainAltM"] + 230.0)
            yaw = math.degrees(math.atan2(-(cam[1] - w["yKm"]), cam[0] - w["xKm"]))
            t = eas.spawn_actor_from_class(unreal.TextRenderActor, loc, unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw))
            t.set_actor_label("S8K_Route_Label_%s_%s" % (r["id"], w["id"]))
            tc = t.text_render
            alt = w["listedAltM"]
            name = w["name"].split("(")[0].strip()
            tc.set_text(name if alt is None else "%s  %s m" % (name, format(int(round(alt)), ",")))
            tc.set_world_size(float(os.environ.get("S8K_ROUTE_TEXT", "15000")))
            tc.set_horizontal_alignment(unreal.HorizTextAligment.EHTA_CENTER)
            tc.set_text_render_color(unreal.Color(255, 255, 255, 255))
            tc.set_editor_property("cast_shadow", False)
            t.set_editor_property("tags", ["S8KRouteLabel"])
            drawn += 1
    log("labels: %d; waypoints not drawn because their position disagrees with the terrain: %d" % (drawn, skipped))
    log(info["note"])
    assert les.save_current_level(), "save failed"


c.run("build_route", main)
