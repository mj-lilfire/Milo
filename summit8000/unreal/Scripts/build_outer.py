"""Import the outer terrain ring (Tools/outer_terrain.py) and place it around the Landscape.

Real terrain from Copernicus DEM GLO-90 at 250 m, out to about 150 km, lowered by Earth
curvature. Its material is a simple altitude, slope and latitude scheme: it is only ever
seen from tens of kilometres away."""
import json, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

GEN = os.path.join(c.UNREAL_DIR, "Generated")
MESH_PATH = "/Game/Generated/S8K_SM_Everest_Outer"
MAT_DIR, MAT_NAME = "/Game/Materials", "S8K_M_Outer"

OUTER_HLSL = r"""
struct S8KO {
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
float alt = UV.x * 10000.0;                  // true altitude; world Z also carries the curvature drop
float north = UV.y * 2.0 - 1.0;              // -1 at the south edge, +1 at the north edge
float up = saturate(N.z);
float n1 = S8KO::fbm(pm/6000.0, 4);
float n2 = S8KO::fbm(pm/700.0, 4);
// The crest of the range runs roughly east-west: wet and green to the south, dry plateau to the north.
float dry = smoothstep(-0.05, 0.25, north + 0.2*(n1-0.5));
float3 forest = lerp(float3(0.035,0.060,0.030), float3(0.070,0.095,0.045), n2);
float3 lowland = lerp(float3(0.090,0.120,0.060), float3(0.150,0.150,0.090), n2);
float3 alpine = lerp(float3(0.130,0.120,0.090), float3(0.200,0.180,0.140), n2);
float3 plateau = lerp(float3(0.300,0.250,0.180), float3(0.420,0.360,0.270), n2);
float3 rock = lerp(float3(0.090,0.085,0.080), float3(0.200,0.185,0.170), n2);
float3 south = lerp(lowland, forest, smoothstep(600.0, 1800.0, alt));
south = lerp(south, alpine, smoothstep(3400.0, 4300.0, alt + 500.0*(n1-0.5)));
float3 ground = lerp(south, plateau, dry * smoothstep(3200.0, 4300.0, alt));
ground = lerp(ground, rock, smoothstep(4900.0, 5600.0, alt + 400.0*(n1-0.5)) * lerp(1.0, 0.55, dry));
ground = lerp(ground, rock, smoothstep(0.80, 0.55, up) * smoothstep(3000.0, 4500.0, alt));
float snowline = lerp(5450.0, 5950.0, dry) + 450.0*(n1-0.5);
float snow = smoothstep(snowline-250.0, snowline+250.0, alt) * smoothstep(0.45, 0.70, up + 0.25*(n2-0.5));
ground *= 1.8;                                 // these albedos were too dark next to the detailed terrain
float3 col = lerp(ground, float3(0.86,0.88,0.91), snow);
return float4(col, lerp(0.9, 0.6, snow));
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
    cu.set_editor_property("code", OUTER_HLSL)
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
    return mat


def main(log):
    info = json.load(open(os.path.join(GEN, "everest_outer.json")))
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    mat = build_material(log)
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", os.path.join(GEN, "everest_outer.obj"))
    task.set_editor_property("destination_path", "/Game/Generated")
    task.set_editor_property("destination_name", "S8K_SM_Everest_Outer")
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    mesh = unreal.EditorAssetLibrary.load_asset(MESH_PATH)
    assert mesh, "outer mesh import failed"
    sms = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    ns = mesh.get_editor_property("nanite_settings")
    ns.set_editor_property("enabled", False)     # Nanite drew a reduced fallback in earlier tests
    sms.set_nanite_settings(mesh, ns, True)
    mesh.set_material(0, mat)
    unreal.EditorAssetLibrary.save_asset(MESH_PATH)
    log("outer mesh: %d triangles; %s" % (mesh.get_num_triangles(0), info["source"]))

    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for a in eas.get_all_level_actors():
        if a.get_actor_label() in ("S8K_Outer", "S8K_FarGround"):
            eas.destroy_actor(a)
    actor = eas.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    actor.set_actor_label("S8K_Outer")
    actor.static_mesh_component.set_static_mesh(mesh)
    actor.set_actor_scale3d(unreal.Vector(1.0, -1.0, 1.0))     # the OBJ importer negates Y
    ob, ext = actor.get_actor_bounds(False)
    log("outer bounds centre %s extent %s" % (ob, ext))
    assert les.save_current_level(), "save failed"


c.run("build_outer", main)
