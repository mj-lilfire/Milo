"""The project's own volumetric cloud material: S8K_M_Cloud.

The engine's stock material can only make one flat sheet across the whole sky. This one can also gather the
cloud round the summit (a collar), with open sky elsewhere. Illustrative weather, not a forecast.

Scalar parameters (AS8KSkyController sets the first five while the level plays):
  Cloud_GlobalCoverage  -0.4 (clear) to 0.75 (full): the same range as the stock material
  Collar                0 = across the whole sky, 1 = only round the summit
  CollarRadiusM         how far the bank reaches from the summit, metres
  SummitXM, SummitYM    summit in Unreal metres (+X east, +Y south)
  Density               extinction per metre at full density
  DriftMps              slow drift toward the east, metres per second"""
import unreal

PATH_DIR, NAME = "/Game/Materials", "S8K_M_Cloud"
TEX = "/Engine/EngineSky/VolumetricClouds/"

HLSL = r"""
float3 p = WorldPos / 100.0;                                  // metres
p.x -= DriftMps * T;
float2 q = WorldPos.xy / 100.0 - float2(SummitXM, SummitYM);
float amt = saturate((Coverage + 0.4) / 1.15);
if (amt < 0.02) return 0.0;
float n = saturate(NormAlt);

// Broad patches (about 11 km), billows (about 3 km) and fine wisps (about 600 m)
float wx  = Texture3DSampleLevel(Shape, ShapeSampler, float3(p.xy / 11000.0, 0.37), 0).r;
float dist = length(q);
float reach = CollarRadiusM * lerp(0.75, 1.15, amt);
float gather = 1.0 - smoothstep(reach * 0.45, reach * 1.15, dist + (wx - 0.5) * reach * 1.1);
float where = lerp(1.0, gather, saturate(Collar));
if (where < 0.01) return 0.0;

float s1 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(5200.0, 3900.0, 2100.0), 0).r;
float s2 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(2100.0, 1500.0, 620.0) + 0.31, 0).r;
float shape = s1 * 0.76 + s2 * 0.24;                           // long layered folds more than round billows

// Soft base; the top height varies from place to place so the bank billows instead of ending at a flat lid
float cloudSide = 1.0;
float topH = lerp(0.50, 1.0, saturate(wx * 0.9 + (s1 - 0.5) * 0.9 + 0.15 * amt));
float botH = 0.42 * saturate(1.25 - wx * 0.8 - s2 * 0.9);          // the underside wanders too, so it is not a ruled line
// Gathered cloud leans on the mountain: its top falls away with distance, so from a low viewpoint the near side of
// the bank does not climb over the summit. Full height at the summit, about 70% at 3 km, 40% at 5 km.
topH *= lerp(1.0, lerp(1.0, 0.25, smoothstep(0.0, 7000.0, dist)), saturate(Collar));
// A gathered bank keeps to the lower two thirds of the layer, taller and heavier on its windward (west) side, with a
// top edge that swells and sinks; the upper third is left for loose wisps.
float windward = saturate(0.5 - q.x / 9000.0);                    // 1 to the west, 0 to the east
float swell = Texture3DSampleLevel(Shape, ShapeSampler, float3(p.xy / 7300.0, 0.71), 0).r;
float gathered = saturate(Collar);
topH *= lerp(1.0, 0.76 * lerp(0.90, 1.25, windward) * lerp(0.80, 1.35, swell), gathered);
cloudSide = lerp(1.0, lerp(0.98, 1.10, windward), gathered);
botH = min(botH, topH * 0.45);
// East and south-east of the summit the base stays about 150 m higher, clear of the lower camps on K2's Abruzzi side.
botH = max(botH, 0.075 * smoothstep(-1200.0, 800.0, q.x) * saturate(Collar));
float profile = smoothstep(botH, botH + lerp(0.26, 0.21, saturate(Collar)), n) * (1.0 - smoothstep(topH * 0.62, topH, n));

float cover = amt * where * lerp(0.75, 1.15, wx);
cover *= cloudSide;
float body = saturate((shape * lerp(0.55, 1.0, profile) + cover - 1.0) / max(cover, 0.05)) * profile;
float e = Texture3DSampleLevel(Erosion, ErosionSampler, p / 610.0, 0).r;
float ragged = 0.72 * (1.0 - smoothstep(0.0, 0.75, body));     // thin cloud is torn, thick cloud stays smooth
body = saturate((body - e * ragged) / (1.0 - ragged + 1e-3));
// Loose wisps, thin and torn, near the mountain above the bank
float wh = smoothstep(0.42, 0.55, n) * (1.0 - smoothstep(0.66, 0.84, n)) * saturate(1.0 - dist / 3000.0) * saturate(Collar);
float wn = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(3600.0, 2400.0, 700.0) + 0.57, 0).r;
float wisp = wh * smoothstep(0.60, 0.90, wn - 0.35 * e + 0.12 * amt) * 0.09;
float inner = lerp(0.60, 1.35, smoothstep(0.30, 0.70, s2));          // denser and thinner parts inside, for soft light and shade
return Density * (body * body * (3.0 - 2.0 * body) * inner + wisp);             // thin edges stay see-through
"""


def build_material(log):
    mel = unreal.MaterialEditingLibrary
    path = PATH_DIR + "/" + NAME
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
    else:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            NAME, PATH_DIR, unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property("material_domain", unreal.MaterialDomain.MD_VOLUME)
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_ADDITIVE)
    mat.set_editor_property("used_with_volumetric_cloud", True)

    def ex(cls, x, y):
        return mel.create_material_expression(mat, cls, x, y)
    cu = ex(unreal.MaterialExpressionCustom, -400, 0)
    cu.set_editor_property("code", HLSL)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT1)
    scalars = (("Coverage", "Cloud_GlobalCoverage", 0.0), ("Collar", "Collar", 0.0), ("CollarRadiusM", "CollarRadiusM", 7000.0),
               ("SummitXM", "SummitXM", 0.0), ("SummitYM", "SummitYM", 0.0), ("Density", "Density", 0.016), ("DriftMps", "DriftMps", 4.0))
    names = ["WorldPos", "NormAlt", "T", "Shape", "Erosion"] + [s[0] for s in scalars]
    ins = []
    for nm in names:
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    cu.set_editor_property("inputs", ins)
    mel.connect_material_expressions(ex(unreal.MaterialExpressionWorldPosition, -900, -300), "", cu, "WorldPos")
    mel.connect_material_expressions(ex(unreal.MaterialExpressionCloudSampleAttribute, -900, -200), "NormAltitudeInLayer", cu, "NormAlt")
    mel.connect_material_expressions(ex(unreal.MaterialExpressionTime, -900, -100), "", cu, "T")
    for i, (nm, tex) in enumerate((("Shape", "VT_PerlinWorley_Balanced"), ("Erosion", "T_VolumeNoiseErosion32"))):
        t = unreal.EditorAssetLibrary.load_asset(TEX + tex)
        assert isinstance(t, unreal.VolumeTexture), "%s is %s, not a volume texture" % (tex, type(t))
        o = ex(unreal.MaterialExpressionTextureObject, -900, i * 150)
        o.set_editor_property("texture", t)
        o.set_editor_property("sampler_type", mel_sampler(t))
        mel.connect_material_expressions(o, "", cu, nm)
    for i, (nm, par, val) in enumerate(scalars):
        s = ex(unreal.MaterialExpressionScalarParameter, -900, 320 + i * 90)
        s.set_editor_property("parameter_name", par)
        s.set_editor_property("default_value", val)
        mel.connect_material_expressions(s, "", cu, nm)
    alb = ex(unreal.MaterialExpressionConstant3Vector, -200, -250)
    alb.set_editor_property("constant", unreal.LinearColor(0.99, 0.99, 0.99, 1.0))
    mel.connect_material_property(alb, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(cu, "", unreal.MaterialProperty.MP_SUBSURFACE_COLOR)      # extinction, in the volume domain
    adv = ex(unreal.MaterialExpressionVolumetricAdvancedMaterialOutput, -200, 300)
    for prop, val in (("const_phase_g", 0.65), ("const_phase_g2", -0.15), ("const_phase_blend", 0.35), ("multi_scattering_approximation_octave_count", 2),
                      ("const_multi_scattering_contribution", 0.65), ("const_multi_scattering_occlusion", 0.45), ("const_multi_scattering_eccentricity", 0.5)):
        try:
            adv.set_editor_property(prop, val)
        except Exception as e:
            log("cloud material property %s not set: %s" % (prop, e))
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    log("cloud material built: " + path)
    return mat


def mel_sampler(tex):
    return unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR if not tex.get_editor_property("srgb") else unreal.MaterialSamplerType.SAMPLERTYPE_COLOR
