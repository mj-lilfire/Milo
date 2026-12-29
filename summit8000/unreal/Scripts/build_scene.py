"""Sky, sun, atmosphere, cloud and the slope/altitude terrain material for the Everest level."""
import os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

MAT_DIR = "/Game/Materials"
MAT_NAME = "M_S8K_Terrain"

# One HLSL block computes colour (rgb) and roughness (a) from world position and normal.
TERRAIN_HLSL = r"""
struct S8K {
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
float3 pm = WorldPos / 100.0;                 // metres
float alt = pm.z;
float slope = saturate(N.z);                  // 1 flat, 0 vertical
float snowM = Mask.r, glacier = Mask.g, cav = Mask.b;
float nLarge = S8K::fbm(pm/1100.0, 4);
float nMid   = S8K::fbm(pm/90.0, 4);
float nFine  = S8K::fbm(pm/7.0, 4);
// Rock units follow bedding that dips about 10 degrees down to the north-north-east
// (+Y is south), so the same band sits lower on faces further south.
float bedZ = pm.z - 0.176*pm.y + 0.05*pm.x + 120.0*(nLarge-0.5);
float strata = S8K::fbm(float3(pm.x/3000.0, pm.y/3000.0, bedZ/26.0), 4);
float thin = S8K::fbm(float3(pm.x/900.0, pm.y/900.0, bedZ/6.0), 3);
// Rongbuk Formation (below about 7,000 m): dark gneiss cut by pale leucogranite sheets
float3 gneiss = lerp(float3(0.030,0.029,0.030), float3(0.095,0.088,0.082), smoothstep(0.30,0.72,strata));
float sheets = smoothstep(0.60,0.68,S8K::fbm(float3(pm.x/2200.0, pm.y/2200.0, bedZ/90.0), 4)) ;
float3 granite = lerp(float3(0.40,0.37,0.32), float3(0.52,0.50,0.46), thin);
float3 rock = lerp(gneiss, granite, sheets * smoothstep(7250.0,6850.0,bedZ) * 0.85);
// North Col Formation (7,000 to 8,200 m): dark grey to black-brown phyllite and schist, thin pale bands low down
float3 phyl = lerp(float3(0.028,0.026,0.026), float3(0.085,0.074,0.064), strata);
phyl = lerp(phyl, float3(0.20,0.18,0.15), smoothstep(0.70,0.78,thin) * smoothstep(7700.0,7200.0,bedZ) * 0.5);
rock = lerp(rock, phyl, smoothstep(6900.0,7100.0,bedZ));
// Yellow Band (8,200 to 8,600 m): tan marble with thin dark interbeds, ragged top and bottom
float ybN = 70.0*(nMid-0.5);
float yb = smoothstep(8170.0,8240.0,bedZ+ybN) * smoothstep(8620.0,8560.0,bedZ+ybN);
float3 yellow = lerp(float3(0.20,0.150,0.085), float3(0.33,0.26,0.15), strata);
yellow = lerp(yellow, float3(0.07,0.06,0.05), smoothstep(0.62,0.72,thin)*0.7);
rock = lerp(rock, yellow, yb);
// Qomolangma Formation (above about 8,600 m): mid-grey thin-bedded limestone
float3 lime = lerp(float3(0.11,0.11,0.115), float3(0.24,0.235,0.23), thin);
rock = lerp(rock, lime, smoothstep(8560.0,8630.0,bedZ+ybN));
rock *= lerp(0.70, 1.20, nFine) * lerp(0.80, 1.10, nMid);
// Scree and moraine on gentler ground below the snow line
float3 scree = lerp(float3(0.13,0.12,0.11), float3(0.24,0.22,0.20), nMid) * lerp(0.8,1.15,nFine);
rock = lerp(rock, scree, smoothstep(0.62,0.85,slope) * smoothstep(6200.0,5500.0,alt));
// Debris-covered glacier tongues, cleaner ice higher up
float3 debris = lerp(float3(0.16,0.155,0.15), float3(0.30,0.30,0.31), nMid) * lerp(0.8,1.1,nFine);
float3 gice = lerp(float3(0.52,0.62,0.68), float3(0.80,0.86,0.90), nMid);
float clean = smoothstep(5150.0, 5500.0, alt + 250.0*(nLarge-0.5));
rock = lerp(rock, lerp(debris, gice, clean), glacier);
rock *= lerp(0.55, 1.0, cav);
// Snow: baked mask with a broken, noisy edge; thin dusting on rock near the edge
// Jet-stream westerlies strip west and north-west facing ground above about 7,500 m
float strip = smoothstep(7300.0,8000.0,alt) * saturate(0.25 - 1.4*N.x - 0.5*N.y) * smoothstep(0.90,0.60,slope);
float edge = snowM - 0.45*strip + 0.55*(nMid-0.5) + 0.35*(nFine-0.5);
float snow = smoothstep(0.42, 0.58, edge);
float dust = smoothstep(0.22, 0.45, edge) * 0.14 * (1.0 - snow);
float ice = snow * smoothstep(0.80, 0.62, slope) * smoothstep(0.50, 0.72, nMid) * 0.45;
// West-facing ice walls between 6,700 and 7,800 m (the Lhotse Face) show hard blue ice
ice = max(ice, snow * smoothstep(6600.0,6900.0,alt) * smoothstep(7900.0,7600.0,alt) * saturate(-1.6*N.x) * smoothstep(0.86,0.72,slope) * smoothstep(0.30,0.60,nMid) * 0.8);
float3 snowCol = lerp(float3(0.82,0.85,0.90), float3(0.92,0.93,0.95), nFine) * lerp(0.88, 1.0, cav);
snowCol = lerp(snowCol, float3(0.50,0.68,0.80), ice);
float3 col = lerp(lerp(rock, snowCol, dust), snowCol, snow);
float rough = lerp(lerp(0.90, 0.75, nFine), lerp(0.62, 0.28, ice), snow);
return float4(col, rough);
"""


def import_masks(log):
    src = os.path.join(c.UNREAL_DIR, "Generated", "everest_masks.png")
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", src)
    task.set_editor_property("destination_path", "/Game/Generated")
    task.set_editor_property("destination_name", "T_Everest_Masks")
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    tex = unreal.EditorAssetLibrary.load_asset("/Game/Generated/T_Everest_Masks")
    assert tex, "mask texture import failed"
    tex.set_editor_property("srgb", False)
    tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
    unreal.EditorAssetLibrary.save_asset("/Game/Generated/T_Everest_Masks")
    log("mask texture imported")
    return tex


def build_material(log):
    mel = unreal.MaterialEditingLibrary
    path = MAT_DIR + "/" + MAT_NAME
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            MAT_NAME, MAT_DIR, unreal.Material, unreal.MaterialFactoryNew())
    tex = import_masks(log)
    wp = mel.create_material_expression(mat, unreal.MaterialExpressionWorldPosition, -900, 0)
    nrm = mel.create_material_expression(mat, unreal.MaterialExpressionVertexNormalWS, -900, 200)
    cu = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -500, 0)
    cu.set_editor_property("code", TERRAIN_HLSL)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT4)
    ins = []
    for nm in ("WorldPos", "N", "Mask"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    cu.set_editor_property("inputs", ins)
    mel.connect_material_expressions(wp, "", cu, "WorldPos")
    mel.connect_material_expressions(nrm, "", cu, "N")
    # Mask UV: world XY mapped over the 32 km square centred on the summit
    half_cm = c.terrain_meta()["extentKm"] * 50000.0
    uv = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -1100, 400)
    uv.set_editor_property("code", "return (WorldPos.xy + %.1f) / %.1f;" % (half_cm, 2.0 * half_cm))
    uv.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT2)
    ci = unreal.CustomInput(); ci.set_editor_property("input_name", "WorldPos")
    uv.set_editor_property("inputs", [ci])
    mel.connect_material_expressions(wp, "", uv, "WorldPos")
    ts = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -850, 400)
    ts.set_editor_property("texture", tex)
    ts.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_MASKS)
    mel.connect_material_expressions(uv, "", ts, "UVs")
    mel.connect_material_expressions(ts, "RGB", cu, "Mask")
    rgb = mel.create_material_expression(mat, unreal.MaterialExpressionComponentMask, -150, 0)
    for k, v in (("r", True), ("g", True), ("b", True), ("a", False)):
        rgb.set_editor_property(k, v)
    a = mel.create_material_expression(mat, unreal.MaterialExpressionComponentMask, -150, 200)
    for k, v in (("r", False), ("g", False), ("b", False), ("a", True)):
        a.set_editor_property(k, v)
    mel.connect_material_expressions(cu, "", rgb, "")
    mel.connect_material_expressions(cu, "", a, "")
    mel.connect_material_property(rgb, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(a, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    log("material built: " + path)
    return mat


def spawn(cls, label, loc=None, rot=None):
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for a in eas.get_all_level_actors():
        if a.get_actor_label() == label:
            eas.destroy_actor(a)
    a = eas.spawn_actor_from_class(cls, loc or unreal.Vector(0, 0, 0), rot or unreal.Rotator(0, 0, 0))
    a.set_actor_label(label)
    return a


def main(log):
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    mat = build_material(log)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    land = [a for a in eas.get_all_level_actors() if isinstance(a, unreal.Landscape)][0]
    land.set_editor_property("landscape_material", mat)
    for prop, val in (("lod0_screen_size", 0.08), ("lod0_distribution_setting", 1.1), ("lod_distribution_setting", 1.5)):
        try:
            land.set_editor_property(prop, val)
        except Exception as e:
            log("landscape LOD property %s not set: %s" % (prop, e))

    # Early-afternoon sun from the south-south-west, 40 degrees up, so valley glaciers are lit.
    # +X east, +Y south: light travelling north-north-east has yaw about -68.
    sun = spawn(unreal.DirectionalLight, "S8K_Sun", rot=unreal.Rotator(roll=0.0, pitch=-40.0, yaw=-75.0))
    lc = sun.get_component_by_class(unreal.DirectionalLightComponent)
    lc.set_editor_property("atmosphere_sun_light", True)
    lc.set_editor_property("intensity", 110000.0)          # lux, clear high-altitude sun
    for prop, val in (("light_source_angle", 0.53), ("cast_cloud_shadows", True), ("cloud_shadow_extent", 60.0),
                      ("cast_shadows_on_clouds", True), ("cast_shadows_on_atmosphere", True)):
        try:
            lc.set_editor_property(prop, val)
        except Exception as e:
            log("sun property %s not set: %s" % (prop, e))
    lc.set_editor_property("dynamic_shadow_distance_movable_light", 6000000.0)

    spawn(unreal.SkyAtmosphere, "S8K_Atmosphere")
    sky = spawn(unreal.SkyLight, "S8K_SkyLight")
    sc = sky.get_component_by_class(unreal.SkyLightComponent)
    sc.set_editor_property("real_time_capture", True)
    sc.set_mobility(unreal.ComponentMobility.MOVABLE)

    cloud = spawn(unreal.VolumetricCloud, "S8K_Cloud")
    cc = cloud.get_component_by_class(unreal.VolumetricCloudComponent)
    cc.set_editor_property("layer_bottom_altitude", 4.9)
    cc.set_editor_property("layer_height", 1.3)

    ppv = spawn(unreal.PostProcessVolume, "S8K_PostProcess")
    ppv.set_editor_property("unbound", True)
    s = ppv.get_editor_property("settings")
    # Manual, physically based exposure: with the physical camera off, EV100 = -bias.
    s.set_editor_property("override_auto_exposure_method", True)
    s.set_editor_property("auto_exposure_method", unreal.AutoExposureMethod.AEM_MANUAL)
    s.set_editor_property("override_auto_exposure_apply_physical_camera_exposure", True)
    s.set_editor_property("auto_exposure_apply_physical_camera_exposure", False)
    s.set_editor_property("override_auto_exposure_bias", True)
    s.set_editor_property("auto_exposure_bias", -14.15)
    ppv.set_editor_property("settings", s)

    assert les.save_current_level(), "save failed"
    log("scene built")


c.run("build_scene", main)
