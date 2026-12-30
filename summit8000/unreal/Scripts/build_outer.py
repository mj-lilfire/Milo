"""Import the outer terrain ring (Tools/outer_terrain.py) and place it around the Landscape.

Real terrain from Copernicus DEM GLO-90 at 250 m, out to about 150 km, lowered by Earth
curvature. Its material is a simple altitude, slope and latitude scheme: it is only ever
seen from tens of kilometres away."""
import json, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

GEN = os.path.join(c.UNREAL_DIR, "Generated")
MESH_PATH = "/Game/Generated/S8K_SM_%s_Outer" % c.PASCAL
WEST = c.terrain_meta()["lon0"] < 78.0          # Karakoram and Nanga Parbat
MAT_DIR, MAT_NAME = "/Game/Materials", "S8K_M_Outer_West" if WEST else "S8K_M_Outer"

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
float n1 = S8KO::fbm(pm/6000.0, 4);
float n2 = S8KO::fbm(pm/700.0, 4);
// The mesh is real terrain at 250 m, which shades like dunes. Ridge-and-gully shading below that scale is
// added to the normal only (illustrative; the geometry is untouched), stronger on higher, steeper ground.
float3 g3;
{
  float e = 60.0;
  #define S8K_RH(q) (0.62*(1.0-abs(2.0*S8KO::fbm(float3((q).xy/2600.0, 0.3),4)-0.94)) + 0.38*(1.0-abs(2.0*S8KO::fbm(float3((q).xy/620.0, 4.1),3)-0.94)))
  float h0 = S8K_RH(pm);
  g3 = float3(S8K_RH(pm+float3(e,0,0))-h0, S8K_RH(pm+float3(0,e,0))-h0, 0.0) / e;
}
float relief = smoothstep(2500.0, 5200.0, alt) * lerp(0.5, 1.0, saturate((1.0-N.z)*4.0));
WorldN = normalize(N - float3(g3.xy * 520.0 * relief, 0.0));
float up = saturate(WorldN.z);
// The crest of the range runs roughly east-west: wet and green to the south, dry plateau to the north.
#if S8K_WEST
// Karakoram and Nanga Parbat: arid on every side, bare brown valleys, heavy glacier cover higher up.
float dry = 1.0;
#else
float dry = smoothstep(-0.05, 0.25, north + 0.2*(n1-0.5));
#endif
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
#if S8K_WEST
float snowline = lerp(5300.0, 5850.0, smoothstep(-0.2, 0.5, north)) + 900.0*(n1-0.47);   // drier and higher to the north
#else
float snowline = lerp(5450.0, 6050.0, dry) + 900.0*(n1-0.47);
#endif
// Snow cover grows with height above the snowline, lies on gentler and shaded (north-facing, -Y) ground
// first, and is broken into patches; steep ribs stay rock.
float cover = smoothstep(snowline-350.0, snowline+1100.0, alt) * 1.1 - 0.22*saturate(WorldN.y*1.5) + 0.12*saturate(-WorldN.y*1.5);
float patch = saturate(S8KO::fbm(pm/1300.0, 4)*1.9-0.4);
float snow = smoothstep(-0.10, 0.10, cover - patch) * smoothstep(0.50, 0.74, up + 0.3*(n2-0.47));
#if S8K_WEST
ground = lerp(ground, lerp(float3(0.17,0.145,0.115), float3(0.27,0.235,0.19), n2), smoothstep(2500.0, 3600.0, alt));   // bare brown slopes
ground *= 1.15;
#else
ground *= 1.4;
#endif
ground *= lerp(0.72, 1.12, saturate(S8KO::fbm(float3(pm.xy/1800.0, alt/220.0), 3)*1.9-0.4));   // banded and patchy rock, not one tone
float3 col = lerp(ground, float3(0.76,0.79,0.83), snow);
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
    cu.set_editor_property("code", "#define S8K_WEST %d\n" % (1 if WEST else 0) + OUTER_HLSL)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT4)
    wn = unreal.CustomOutput()
    wn.set_editor_property("output_name", "WorldN")
    wn.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    cu.set_editor_property("additional_outputs", [wn])
    mat.set_editor_property("tangent_space_normal", False)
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
    mel.connect_material_property(cu, "WorldN", unreal.MaterialProperty.MP_NORMAL)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    return mat


def main(log):
    info = json.load(open(os.path.join(GEN, c.PEAK + "_outer.json")))
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    mat = build_material(log)
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", os.path.join(GEN, c.PEAK + "_outer.obj"))
    task.set_editor_property("destination_path", "/Game/Generated")
    task.set_editor_property("destination_name", "S8K_SM_%s_Outer" % c.PASCAL)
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
    # No mirroring: Tools/outer_terrain.py writes a standard right-handed OBJ and the importer converts it.
    ob, ext = actor.get_actor_bounds(False)
    log("outer bounds centre %s extent %s" % (ob, ext))
    assert les.save_current_level(), "save failed"


c.run("build_outer", main)
