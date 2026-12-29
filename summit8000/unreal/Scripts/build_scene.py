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
float glacier = Mask.g, cav = Mask.b;
// Snow cover comes from Sentinel-2 (a dry winter scene); the terrain-derived mask only adds
// a little snow in gullies the 10 m imagery cannot resolve.
float snowM = saturate(Sat.a + 0.12 * (Mask.r - 0.5));   // 10 m satellite snow map, nudged by 8 m slope and gullies
float3 satTint = lerp(float3(1.0,1.0,1.0), saturate(Sat.rgb * 2.0), 0.45);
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
rock = lerp(rock, lerp(debris, gice, clean), glacier * 0.6);
rock *= lerp(0.55, 1.0, cav);
rock *= satTint;
// Snow: baked mask with a broken, noisy edge; thin dusting on rock near the edge
// Jet-stream westerlies strip west and north-west facing ground above about 7,500 m
float strip = smoothstep(7300.0,8000.0,alt) * saturate(0.25 - 1.4*N.x - 0.5*N.y) * smoothstep(0.90,0.60,slope);
// Break the smooth 10 m satellite edge up with slope (snow sheds from steep rock) and fine noise.
float nTiny = S8K::fbm(pm/2.2, 3);
float edge = 0.5 + 1.0*(snowM-0.5) - 0.30*strip + 0.06*(nMid-0.5) + 0.14*(nFine-0.5) + 0.14*(nTiny-0.5) + 0.35*(slope-0.66);
float snow = smoothstep(0.46, 0.54, edge);
float dust = smoothstep(0.22, 0.45, edge) * 0.14 * (1.0 - snow);
float ice = snow * smoothstep(0.80, 0.62, slope) * smoothstep(0.50, 0.72, nMid) * 0.45;
// West-facing ice walls between 6,700 and 7,800 m (the Lhotse Face) show hard blue ice
ice = max(ice, snow * smoothstep(6600.0,6900.0,alt) * smoothstep(7900.0,7600.0,alt) * saturate(-1.6*N.x) * smoothstep(0.86,0.72,slope) * smoothstep(0.30,0.60,nMid) * 0.8);
float3 snowCol = lerp(float3(0.80,0.83,0.88), float3(0.90,0.91,0.93), nFine) * lerp(0.78, 1.0, cav);
snowCol *= lerp(0.93, 1.0, S8K::fbm(pm/35.0, 3));           // wind crust and drift patches
snowCol = lerp(snowCol, snowCol * float3(0.80,0.78,0.74), smoothstep(0.62,0.80,nMid) * smoothstep(6500.0,5400.0,alt) * 0.5);  // dirty bands low down
snowCol = lerp(snowCol, float3(0.50,0.68,0.80), ice);
float3 col = lerp(lerp(rock, snowCol, dust), snowCol, snow);
float rough = lerp(lerp(0.90, 0.75, nFine), lerp(0.62, 0.28, ice), snow);
WorldN = N;
#if S8K_MEGASCANS
{
  // Scanned rock and snow relief, projected along the three world axes so cliffs do not stretch.
  // Tile sizes are far larger than the 4 m scans: at 5 to 10 km the scans supply rock structure, not pebbles.
  float3 w = pow(abs(N), 4.0); w /= (w.x + w.y + w.z);
  float3 rc = float3(0,0,0); float3 rn = float3(0,0,0); float3 sn = float3(0,0,0);
  float scales[2] = { 170.0, 1150.0 };
  float amps[2] = { 0.6, 0.4 };
  for (int k = 0; k < 2; k++) {
    float2 ux = pm.yz / scales[k], uy = pm.xz / scales[k], uz = pm.xy / scales[k];
    rc += amps[k] * (w.x*Texture2DSample(RockC, RockCSampler, ux).rgb + w.y*Texture2DSample(RockC, RockCSampler, uy).rgb + w.z*Texture2DSample(RockC, RockCSampler, uz).rgb);
    float2 tx = Texture2DSample(RockN, RockNSampler, ux).rg*2.0-1.0, ty = Texture2DSample(RockN, RockNSampler, uy).rg*2.0-1.0, tz = Texture2DSample(RockN, RockNSampler, uz).rg*2.0-1.0;
    rn += amps[k] * (w.x*float3(0.0, tx.y, tx.x) + w.y*float3(ty.x, 0.0, ty.y) + w.z*float3(tz.x, tz.y, 0.0));
    float2 sx = Texture2DSample(SnowN, SnowNSampler, ux*2.3).rg*2.0-1.0, sy = Texture2DSample(SnowN, SnowNSampler, uy*2.3).rg*2.0-1.0, sz = Texture2DSample(SnowN, SnowNSampler, uz*2.3).rg*2.0-1.0;
    sn += amps[k] * (w.x*float3(0.0, sx.y, sx.x) + w.y*float3(sy.x, 0.0, sy.y) + w.z*float3(sz.x, sz.y, 0.0));
  }
  float lum = dot(rc, float3(0.3, 0.5, 0.2));
  float3 hue = lerp(float3(1.0,1.0,1.0), rc / max(lum, 0.02), 0.3);                      // keep only a third of the scan's own colour
  float3 detail = clamp(hue * clamp(lum / 0.16, 0.45, 1.9), 0.3, 2.2);                  // contrast around 1.0
  float rockAmt = 1.0 - saturate(snow + dust);
  col = lerp(col, col * detail, 0.85 * rockAmt);
  WorldN = normalize(N + rockAmt * 1.6 * rn + snow * 0.55 * sn);
  rough = saturate(rough + rockAmt * (0.5 - lum) * 0.25);
}
#endif
return float4(col, rough);
"""


def import_texture(log, filename, asset_name, compression):
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", os.path.join(c.UNREAL_DIR, "Generated", filename))
    task.set_editor_property("destination_path", "/Game/Generated")
    task.set_editor_property("destination_name", asset_name)
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    tex = unreal.EditorAssetLibrary.load_asset("/Game/Generated/" + asset_name)
    assert tex, filename + " import failed"
    tex.set_editor_property("srgb", False)
    tex.set_editor_property("compression_settings", compression)
    unreal.EditorAssetLibrary.save_asset("/Game/Generated/" + asset_name)
    log(asset_name + " imported")
    return tex


MEGA = {  # Megascans surfaces (Fab Standard License), unpacked under Megascans/ by hand or script
    "RockC": ("layered_rock_cliff_tlonbisya", "Layered_Rock_Cliff_tlonbisya_4K_BaseColor.jpg", "color"),
    "RockN": ("layered_rock_cliff_tlonbisya", "Layered_Rock_Cliff_tlonbisya_4K_Normal.jpg", "normal"),
    "SnowN": ("fresh_windswept_snow_uekmbi2dy", "Fresh_Windswept_Snow_uekmbi2dy_4K_Normal.jpg", "normal"),
}


def import_megascans(log):
    """Import the Megascans maps the terrain material samples. Returns {input name: texture} or None."""
    out = {}
    for key, (folder, fname, kind) in MEGA.items():
        src = os.path.join(c.UNREAL_DIR, "Megascans", folder, fname)
        if not os.path.exists(src):
            log("Megascans map missing, terrain detail layer skipped: " + src)
            return None
        name = "T_MS_" + os.path.splitext(fname)[0]
        path = "/Game/Megascans/" + name
        if not unreal.EditorAssetLibrary.does_asset_exist(path):
            task = unreal.AssetImportTask()
            task.set_editor_property("filename", src)
            task.set_editor_property("destination_path", "/Game/Megascans")
            task.set_editor_property("destination_name", name)
            task.set_editor_property("automated", True)
            task.set_editor_property("save", False)
            unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
            tex = unreal.EditorAssetLibrary.load_asset(path)
            assert tex, "import failed: " + src
            if kind == "normal":
                tex.set_editor_property("srgb", False)
                tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            unreal.EditorAssetLibrary.save_asset(path)
        out[key] = (unreal.EditorAssetLibrary.load_asset(path), kind)
    log("Megascans maps ready: " + ", ".join(sorted(out)))
    return out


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
    sat = import_texture(log, "everest_sat.png", "T_Everest_Sat", unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP)
    wp = mel.create_material_expression(mat, unreal.MaterialExpressionWorldPosition, -900, 0)
    nrm = mel.create_material_expression(mat, unreal.MaterialExpressionVertexNormalWS, -900, 200)
    cu = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -500, 0)
    cu.set_editor_property("code", TERRAIN_HLSL)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT4)
    ins = []
    for nm in ("WorldPos", "N", "Mask", "Sat"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    mega = import_megascans(log)
    for nm in (sorted(mega) if mega else []):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    cu.set_editor_property("inputs", ins)
    cu.set_editor_property("code", "#define S8K_MEGASCANS %d\n" % (1 if mega else 0) + TERRAIN_HLSL.replace(
        "#if S8K_MEGASCANS", "#if S8K_MEGASCANS" if mega else "#if 0"))
    wn = unreal.CustomOutput()
    wn.set_editor_property("output_name", "WorldN")
    wn.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    cu.set_editor_property("additional_outputs", [wn])
    mat.set_editor_property("tangent_space_normal", False)
    for i, nm in enumerate(sorted(mega) if mega else []):
        ms_tex, kind = mega[nm]
        to = mel.create_material_expression(mat, unreal.MaterialExpressionTextureObject, -1100, 900 + 180 * i)
        to.set_editor_property("texture", ms_tex)
        to.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL if kind == "normal"
                               else unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
        mel.connect_material_expressions(to, "", cu, nm)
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
    # Satellite layer: RGB = rock tint (0.5 neutral), A = snow cover from Sentinel-2
    st = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -850, 650)
    st.set_editor_property("texture", sat)
    st.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
    mel.connect_material_expressions(uv, "", st, "UVs")
    ap = mel.create_material_expression(mat, unreal.MaterialExpressionAppendVector, -650, 650)
    mel.connect_material_expressions(st, "RGB", ap, "A")
    mel.connect_material_expressions(st, "A", ap, "B")
    mel.connect_material_expressions(ap, "", cu, "Sat")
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
    mel.connect_material_property(cu, "WorldN", unreal.MaterialProperty.MP_NORMAL)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    log("material built: " + path)
    return mat


# Lighting and sky presets. Sun azimuth is a compass bearing, elevation in degrees.
# Cloud coverage is the engine material's Cloud_GlobalCoverage: HIGHER means MORE cloud.
# Measured with Scripts/cloud_sweep.py (Renders/cloud_sweep_001): -1.0 and -0.6 give none,
# -0.2 a few puffs, +0.2 broken cloud, +0.6 a cloud sea. An earlier note here said the reverse;
# that was wrong, confused by fog and a wrong parent material in the same passes.
PRESETS = {
    "clear_morning":   {"elevation": 28.0, "azimuth": 115.0, "ev100": 14.2, "aerial": 1.3, "haze": 0.0040,
                        "cloud_base_km": 3.6, "cloud_depth_km": 1.6, "coverage": 0.55, "density": 0.010},
    "clear_afternoon": {"elevation": 40.0, "azimuth": 195.0, "ev100": 14.2, "aerial": 1.3, "haze": 0.0040,
                        "cloud_base_km": 3.6, "cloud_depth_km": 1.6, "coverage": 0.60, "density": 0.010},
    # Low winter sun from the south-west: side light across west and south-west faces, warm in tone.
    "late_afternoon":  {"elevation": 13.0, "azimuth": 224.0, "ev100": 14.3, "aerial": 2.2, "haze": 0.0060,
                        "cloud_base_km": 3.6, "cloud_depth_km": 1.7, "coverage": 0.65, "density": 0.010},
    "golden_hour":     {"elevation": 5.0, "azimuth": 243.0, "ev100": 13.55, "aerial": 1.6, "haze": 0.0080,
                        "cloud_base_km": 3.6, "cloud_depth_km": 1.7, "coverage": 0.70, "density": 0.010},
}


def cloud_material(log, preset):
    """Instance of the engine's volumetric cloud material tuned as a broken stratocumulus sea."""
    path = MAT_DIR + "/S8K_MI_CloudSea"
    parent = unreal.EditorAssetLibrary.load_asset("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst")
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mi = unreal.EditorAssetLibrary.load_asset(path)
    else:
        mi = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            "S8K_MI_CloudSea", MAT_DIR, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    mel = unreal.MaterialEditingLibrary
    mel.set_material_instance_parent(mi, parent)
    mel.set_material_instance_scalar_parameter_value(mi, "Cloud_GlobalCoverage", preset["coverage"])
    mel.set_material_instance_scalar_parameter_value(mi, "Cloud_GlobalDensity", preset["density"])
    mel.set_material_instance_scalar_parameter_value(mi, "Layout_CloudGlobalScale", 256.0)
    mel.update_material_instance(mi)
    unreal.EditorAssetLibrary.save_asset(path)
    log("cloud material: coverage %.2f density %.3f" % (preset["coverage"], preset["density"]))
    return mi


def far_ground_material():
    mel = unreal.MaterialEditingLibrary
    path = MAT_DIR + "/S8K_M_FarGround"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.EditorAssetLibrary.load_asset(path)
    mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        "S8K_M_FarGround", MAT_DIR, unreal.Material, unreal.MaterialFactoryNew())
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -300, 0)
    col.set_editor_property("constant", unreal.LinearColor(0.16, 0.14, 0.12, 1.0))
    rough = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -300, 200)
    rough.set_editor_property("r", 0.9)
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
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

    preset = PRESETS[os.environ.get("S8K_LIGHT", "clear_afternoon")]
    log("lighting preset: %s" % os.environ.get("S8K_LIGHT", "clear_afternoon"))
    # Sun azimuth is a compass bearing. +X east, +Y south, so light travelling away from the
    # sun has yaw = azimuth + 90.
    sun = spawn(unreal.DirectionalLight, "S8K_Sun",
                rot=unreal.Rotator(roll=0.0, pitch=-preset["elevation"], yaw=preset["azimuth"] + 90.0))
    lc = sun.get_component_by_class(unreal.DirectionalLightComponent)
    lc.set_editor_property("atmosphere_sun_light", True)
    lc.set_editor_property("intensity", 110000.0)          # lux above the atmosphere's lower layers
    lc.set_editor_property("dynamic_shadow_distance_movable_light", 6000000.0)
    for prop, val in (("light_source_angle", 0.53), ("cast_cloud_shadows", True), ("cloud_shadow_extent", 80.0),
                      ("cloud_shadow_strength", 0.25), ("cast_shadows_on_clouds", True),
                      ("cast_shadows_on_atmosphere", True), ("per_pixel_atmosphere_transmittance", True)):
        try:
            lc.set_editor_property(prop, val)
        except Exception as e:
            log("sun property %s not set: %s" % (prop, e))

    atm = spawn(unreal.SkyAtmosphere, "S8K_Atmosphere")
    ac = atm.get_component_by_class(unreal.SkyAtmosphereComponent)
    for prop, val in (("mie_scattering_scale", preset["haze"]), ("aerial_pespective_view_distance_scale", preset["aerial"]),
                      ("multi_scattering_factor", 1.0), ("height_fog_contribution", 1.0),
                      ("ground_albedo", unreal.Color(110, 105, 100, 255))):
        try:
            ac.set_editor_property(prop, val)
        except Exception as e:
            log("atmosphere property %s not set: %s" % (prop, e))

    sky = spawn(unreal.SkyLight, "S8K_SkyLight")
    sc = sky.get_component_by_class(unreal.SkyLightComponent)
    sc.set_editor_property("real_time_capture", True)
    sc.set_mobility(unreal.ComponentMobility.MOVABLE)

    # Cloud sea filling the valleys: tops just under base camp height, so the high peaks stand clear.
    cloud = spawn(unreal.VolumetricCloud, "S8K_Cloud")
    cc = cloud.get_component_by_class(unreal.VolumetricCloudComponent)
    cc.set_editor_property("layer_bottom_altitude", preset["cloud_base_km"])
    cc.set_editor_property("layer_height", preset["cloud_depth_km"])
    cc.set_editor_property("material", cloud_material(log, preset))
    for prop, val in (("view_sample_count_scale", 3.0), ("shadow_view_sample_count_scale", 2.0),
                      ("tracing_max_distance", 250.0), ("shadow_tracing_distance", 6.0),
                      ("use_per_sample_atmospheric_light_transmittance", True)):
        try:
            cc.set_editor_property(prop, val)
        except Exception as e:
            log("cloud property %s not set: %s" % (prop, e))

    # No ExponentialHeightFog: it is a flat slab, and from 9 km up over 150 km of terrain it drew a
    # hard band above the curved horizon. Haze comes from the atmosphere's Mie scattering instead.
    for a_ in eas.get_all_level_actors():
        if a_.get_actor_label() == "S8K_Haze":
            eas.destroy_actor(a_)

    # Ground beyond the terrain square is real: the outer ring built by Scripts/build_outer.py.

    ppv = spawn(unreal.PostProcessVolume, "S8K_PostProcess")
    ppv.set_editor_property("unbound", True)
    s = ppv.get_editor_property("settings")
    # Manual, physically based exposure: with the physical camera off, EV100 = -bias.
    s.set_editor_property("override_auto_exposure_method", True)
    s.set_editor_property("auto_exposure_method", unreal.AutoExposureMethod.AEM_MANUAL)
    s.set_editor_property("override_auto_exposure_apply_physical_camera_exposure", True)
    s.set_editor_property("auto_exposure_apply_physical_camera_exposure", False)
    s.set_editor_property("override_auto_exposure_bias", True)
    s.set_editor_property("auto_exposure_bias", -preset["ev100"])
    # A restrained grade: a little more contrast and saturation, a soft vignette, no added grain.
    for prop, val in (("color_contrast", unreal.Vector4(1.12, 1.12, 1.12, 1.0)),
                      ("color_saturation", unreal.Vector4(1.12, 1.12, 1.12, 1.0)),
                      ("vignette_intensity", 0.25), ("bloom_intensity", 0.35)):
        try:
            s.set_editor_property("override_" + prop, True)
            s.set_editor_property(prop, val)
        except Exception as e:
            log("grade property %s not set: %s" % (prop, e))
    ppv.set_editor_property("settings", s)

    if os.environ.get("S8K_NO_ICEFALL"):
        # The real 8 m terrain carries the true glacier surface; the procedural icefall mesh is left out.
        for a in eas.get_all_level_actors():
            if a.get_actor_label() == "S8K_Icefall":
                eas.destroy_actor(a)
                log("procedural icefall removed")
    assert les.save_current_level(), "save failed"
    log("scene built")


c.run("build_scene", main)
