"""Summit plume: wind-blown snow and ice crystals streaming east off the highest point.

Six translucent sheets that all contain the wind axis, fanned around it, each sampling one shared
3D density field (a ragged cone that widens and thins downwind). Seen from any side a few sheets are
broadside, so the field reads as a volume; edge-on sheets vanish. It is a visual stand-in, not a
simulation, and the wind direction (from the west) is the usual jet-stream direction, not a forecast.
S8K_PLUME=0 removes it; S8K_PLUME_LEN sets the length in metres; S8K_PLUME_TO the bearing it blows toward (90 = east)."""
import math, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

MAT_DIR, MAT_NAME = "/Game/Materials", "S8K_M_Plume_" + c.PASCAL
LENGTH_M = float(os.environ.get("S8K_PLUME_LEN", "3000"))
TURN = float(os.environ.get("S8K_PLUME_TO", "90")) - 90.0          # degrees clockwise from east: Unreal yaw, since +Y is south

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
p.xy = float2(p.x * COS_T + p.y * SIN_T, p.y * COS_T - p.x * SIN_T);   // +x now runs downwind
float t = saturate(p.x / LENGTH);
// A banner anchored on the summit crest: thin at the root, widening slowly, level then sinking a little
// in the lee, thinning out downwind. Three sources along the crest so it leaves a ridge, not a point.
float wob = 0.10 * p.x * (S8KP::fbm(float3(p.x/600.0, 3.1, 7.7), 3) - 0.47) * 2.0;
float rad = 30.0 + 0.11 * max(p.x, 0.0);
float rise = 0.04 * max(p.x, 0.0) + 0.12 * p.x * (S8KP::fbm(float3(p.x/450.0, 9.2, 1.3), 3) - 0.47);   // near level, billowing
float prof = 0.0;
for (int k = -1; k <= 1; k++) {
  float2 o = float2(p.y - wob - 110.0*k, p.z - rise + 25.0*abs(k));
  prof = max(prof, exp(-1.8 * dot(o,o) / (rad*rad)));
}
prof *= smoothstep(-10.0, 12.0, p.x) * exp(-max(p.x,0.0)/1100.0) * smoothstep(1.0, 0.7, t);
float n = S8KP::fbm(float3(p.x/520.0, p.y/120.0, p.z/120.0), 5);   // streaks stretched along the wind
float fine = S8KP::fbm(float3(p.x/90.0, p.y/40.0, p.z/40.0), 3);
float d = prof * (0.25 + 2.0 * smoothstep(0.34, 0.66, n)) * lerp(0.35, 1.3, smoothstep(0.30, 0.62, fine));
return saturate(d * 0.22);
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
    code = PLUME_HLSL.replace("Origin", "float3(%.1f, %.1f, %.1f)" % (origin.x, origin.y, origin.z)).replace("LENGTH", "%.1f" % LENGTH_M).replace("COS_T", "%.5f" % math.cos(math.radians(TURN))).replace("SIN_T", "%.5f" % math.sin(math.radians(TURN)))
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
    sx, sy, sz = c.summit_km()                       # the peak's own summit, not the square's highest point
    top = c.km_to_world(sx, sy, sz)
    mat = build_material(top)
    plane = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Plane")       # 1 m square in XY
    for i in range(6):
        loc = unreal.Vector(top.x + LENGTH_M * 50.0 * math.cos(math.radians(TURN)), top.y + LENGTH_M * 50.0 * math.sin(math.radians(TURN)), top.z - 1500.0)
        a = eas.spawn_actor_from_class(unreal.StaticMeshActor, loc, unreal.Rotator(roll=i * 30.0, pitch=0.0, yaw=TURN))
        a.set_actor_label("S8K_Plume_%d" % i)
        comp = a.static_mesh_component
        comp.set_static_mesh(plane)
        comp.set_material(0, mat)
        comp.set_editor_property("cast_shadow", False)
        a.set_actor_scale3d(unreal.Vector(LENGTH_M * 1.02, 800.0, 1.0))
    log("plume built from the summit at %s, %.0f m long, blowing toward bearing %.0f" % (top, LENGTH_M, TURN + 90))
    assert les.save_current_level(), "save failed"


c.run("build_plume", main)
