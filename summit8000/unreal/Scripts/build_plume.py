"""Summit plume: wind-blown snow and ice crystals streaming east off the summit.

Three nested translucent shells with a noise-driven opacity. It is a visual stand-in, not a
simulation. S8K_PLUME=0 removes it; any other value (or unset) builds it."""
import os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

MAT_DIR, MAT_NAME = "/Game/Materials", "S8K_M_Plume"
LENGTH_M = 4200.0

PLUME_HLSL = r"""
struct S8KP {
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
float3 p = (WorldPos - Origin) / 100.0;          // metres from the summit; +x is east (downwind)
float t = saturate(p.x / LENGTH);
float rise = 60.0 + 260.0 * t;                    // the plume lifts a little as it streams away
float r = length(float2(p.y, p.z - rise));
float rad = lerp(110.0, 520.0, t);
float prof = exp(-1.6 * (r*r) / (rad*rad)) * smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.50, 1.0, t));
float n = S8KP::fbm(float3(p.x/420.0, p.y/110.0, p.z/110.0), 5);   // streaks stretched along the wind
float fres = pow(saturate(abs(dot(normalize(N), normalize(CamVec)))), 1.6);   // hide the shell silhouettes
return saturate(prof * smoothstep(0.28, 0.70, n) * 1.4) * fres * 0.55;
"""


def build_material(origin):
    mel = unreal.MaterialEditingLibrary
    path = MAT_DIR + "/" + MAT_NAME
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            MAT_NAME, MAT_DIR, unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    mat.set_editor_property("two_sided", True)
    try:
        mat.set_editor_property("translucency_lighting_mode", unreal.TranslucencyLightingMode.TLM_VOLUMETRIC_NON_DIRECTIONAL)
    except Exception:
        pass
    wp = mel.create_material_expression(mat, unreal.MaterialExpressionWorldPosition, -900, 0)
    nrm = mel.create_material_expression(mat, unreal.MaterialExpressionVertexNormalWS, -900, 200)
    cam = mel.create_material_expression(mat, unreal.MaterialExpressionCameraVectorWS, -900, 400)
    cu = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -500, 0)
    code = PLUME_HLSL.replace("Origin", "float3(%.1f, %.1f, %.1f)" % (origin.x, origin.y, origin.z)).replace("LENGTH", "%.1f" % LENGTH_M)
    cu.set_editor_property("code", code)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT1)
    ins = []
    for nm in ("WorldPos", "N", "CamVec"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    cu.set_editor_property("inputs", ins)
    mel.connect_material_expressions(wp, "", cu, "WorldPos")
    mel.connect_material_expressions(nrm, "", cu, "N")
    mel.connect_material_expressions(cam, "", cu, "CamVec")
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -300, -200)
    col.set_editor_property("constant", unreal.LinearColor(0.92, 0.94, 0.97, 1.0))
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(cu, "", unreal.MaterialProperty.MP_OPACITY)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    return mat


def main(log):
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for a in eas.get_all_level_actors():
        if a.get_actor_label().startswith("S8K_Plume"):
            eas.destroy_actor(a)
    if os.environ.get("S8K_PLUME", "1") == "0":
        log("plume removed")
        assert les.save_current_level(), "save failed"
        return
    # Highest terrain point, from the terrain metadata written by Tools/hma_terrain.py
    import json
    hma = json.load(open(os.path.join(c.UNREAL_DIR, "Generated", "everest_hma.json")))
    top = c.km_to_world(hma["highestPointKm"]["x"], hma["highestPointKm"]["y"], hma["zMaxM"])
    mat = build_material(top)
    sphere = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Sphere")
    for i, k in enumerate((0.55, 0.8, 1.05)):
        loc = unreal.Vector(top.x + LENGTH_M * 50.0, top.y, top.z + 19000.0)
        a = eas.spawn_actor_from_class(unreal.StaticMeshActor, loc, unreal.Rotator(0, 0, 0))
        a.set_actor_label("S8K_Plume_%d" % i)
        comp = a.static_mesh_component
        comp.set_static_mesh(sphere)
        comp.set_material(0, mat)
        comp.set_editor_property("cast_shadow", False)
        a.set_actor_scale3d(unreal.Vector(LENGTH_M * 1.05, 1150.0 * k, 1150.0 * k))   # the sphere is 1 m across
    log("plume built from the summit at %s, %.0f m long, blowing east" % (top, LENGTH_M))
    assert les.save_current_level(), "save failed"


c.run("build_plume", main)
