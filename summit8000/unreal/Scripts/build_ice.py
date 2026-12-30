"""Import the procedural icefall mesh as a Nanite static mesh with an ice material and place it.

The mesh comes from Tools/ice_features.py. Its crevasses and seracs are procedural:
plausible, not surveyed."""
import json, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

GEN = os.path.join(c.UNREAL_DIR, "Generated")
MESH_PATH = "/Game/Generated/S8K_SM_Everest_Icefall"
MAT_DIR, MAT_NAME = "/Game/Materials", "S8K_M_Ice"
USE_NANITE = False   # diagnosing: the Nanite build drew a 10k-vertex fallback

ICE_HLSL = r"""
struct S8KI {
  static float hash(float3 p){ p = frac(p*0.3183099+0.1); p *= 17.0; return frac(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  static float vnoise(float3 x){
    float3 i = floor(x); float3 f = frac(x); f = f*f*(3.0-2.0*f);
    return lerp(lerp(lerp(hash(i+float3(0,0,0)),hash(i+float3(1,0,0)),f.x),
                     lerp(hash(i+float3(0,1,0)),hash(i+float3(1,1,0)),f.x),f.y),
                lerp(lerp(hash(i+float3(0,0,1)),hash(i+float3(1,0,1)),f.x),
                     lerp(hash(i+float3(0,1,1)),hash(i+float3(1,1,1)),f.x),f.y),f.z);
  }
  static float fbm(float3 p, int oct){ float a=0.5, s=0.0; for(int i=0;i<oct;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
};
float3 pm = WorldPos / 100.0;
float depth = UV.x;                       // 0 at the surface, 1 at 40 m down a crevasse
float up = saturate(N.z);
float nA = S8KI::fbm(pm/30.0, 4);
float nB = S8KI::fbm(pm/2.5, 4);
// Annual layering shows as faint horizontal bands on fracture walls
float bands = S8KI::fbm(float3(pm.x/40.0, pm.y/40.0, pm.z/0.9), 3);
float3 iceShallow = lerp(float3(0.72,0.84,0.90), float3(0.88,0.93,0.96), bands);
float3 iceDeep = float3(0.10,0.36,0.56);
float3 ice = lerp(iceShallow, iceDeep, smoothstep(0.05, 0.75, depth));
ice = lerp(ice, float3(0.30,0.29,0.28), smoothstep(0.62,0.72,nA) * 0.5 * (1.0-depth));   // dirt streaks
// Snow lies on anything flatter than about 40 degrees and fades down into the crevasses
float snow = smoothstep(0.52, 0.72, up + 0.10*(nB-0.5)) * smoothstep(0.60, 0.20, depth);
float3 snowCol = lerp(float3(0.82,0.85,0.90), float3(0.92,0.93,0.95), nB);
float3 col = lerp(ice, snowCol, snow);
float rough = lerp(lerp(0.12, 0.30, nB), lerp(0.60, 0.45, nB), snow);
return float4(col, rough);
"""


def build_material(log):
    mel = unreal.MaterialEditingLibrary
    path = MAT_DIR + "/" + MAT_NAME
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            MAT_NAME, MAT_DIR, unreal.Material, unreal.MaterialFactoryNew())
    wp = mel.create_material_expression(mat, unreal.MaterialExpressionWorldPosition, -900, 0)
    nrm = mel.create_material_expression(mat, unreal.MaterialExpressionVertexNormalWS, -900, 200)
    uv = mel.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -900, 400)
    cu = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -500, 0)
    cu.set_editor_property("code", ICE_HLSL)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT4)
    ins = []
    for nm in ("WorldPos", "N", "UV"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    cu.set_editor_property("inputs", ins)
    mel.connect_material_expressions(wp, "", cu, "WorldPos")
    mel.connect_material_expressions(nrm, "", cu, "N")
    mel.connect_material_expressions(uv, "", cu, "UV")
    rgb = mel.create_material_expression(mat, unreal.MaterialExpressionComponentMask, -150, 0)
    a = mel.create_material_expression(mat, unreal.MaterialExpressionComponentMask, -150, 200)
    for k in "rgba":
        rgb.set_editor_property(k, k != "a")
        a.set_editor_property(k, k == "a")
    mel.connect_material_expressions(cu, "", rgb, "")
    mel.connect_material_expressions(cu, "", a, "")
    mel.connect_material_property(rgb, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(a, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    log("ice material built")
    return mat


def main(log):
    info = json.load(open(os.path.join(GEN, "everest_icefall.json")))
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    mat = build_material(log)

    task = unreal.AssetImportTask()
    task.set_editor_property("filename", os.path.join(GEN, "everest_icefall.obj"))
    task.set_editor_property("destination_path", "/Game/Generated")
    task.set_editor_property("destination_name", "S8K_SM_Everest_Icefall")
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    log("imported: %s" % [str(p) for p in task.get_editor_property("imported_object_paths")])
    mesh = unreal.EditorAssetLibrary.load_asset(MESH_PATH)
    assert mesh, "icefall mesh import failed"

    sms = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    log("imported LOD0: %d vertices, %d LODs" % (sms.get_number_verts(mesh, 0), sms.get_lod_count(mesh)))
    ns = mesh.get_editor_property("nanite_settings")
    ns.set_editor_property("enabled", USE_NANITE)
    for prop, val in (("keep_percent_triangles", 1.0), ("trim_relative_error", 0.0),
                      ("fallback_percent_triangles", 1.0), ("fallback_relative_error", 0.0)):
        try:
            ns.set_editor_property(prop, val)
        except Exception as e:
            log("nanite setting %s not set: %s" % (prop, e))
    sms.set_nanite_settings(mesh, ns, True)        # applies and rebuilds
    log("nanite enabled: %s; LOD0 now %d vertices, %d triangles" % (
        mesh.get_editor_property("nanite_settings").get_editor_property("enabled"),
        sms.get_number_verts(mesh, 0), mesh.get_num_triangles(0)))
    mesh.set_material(0, mat)
    unreal.EditorAssetLibrary.save_asset(MESH_PATH)

    b = mesh.get_bounding_box()
    log("mesh bounds min %s max %s" % (b.min, b.max))
    log("expected footprint km %s, z range m %s" % (info["footprintKm"], info["zRangeM"]))
    log(info["note"])

    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for a in eas.get_all_level_actors():
        if a.get_actor_label() == "S8K_Icefall":
            eas.destroy_actor(a)
    assert info.get("absolute"), "icefall mesh is from the old generator; rerun Tools/ice_features.py"
    # The OBJ is right-handed with y north in absolute centimetres; the importer negates Y, so no mirroring.
    actor = eas.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    actor.set_actor_label("S8K_Icefall")
    actor.static_mesh_component.set_static_mesh(mesh)
    ob, ext = actor.get_actor_bounds(False)
    log("actor world bounds centre %s extent %s" % (ob, ext))
    assert les.save_current_level(), "save failed"


c.run("build_ice", main)
