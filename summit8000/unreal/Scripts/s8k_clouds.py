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

float s1 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(3100.0, 3100.0, 2300.0), 0).r;
float s2 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(1150.0, 1150.0, 900.0) + 0.31, 0).r;
float shape = s1 * 0.68 + s2 * 0.32;

// Soft base; the top height varies from place to place so the bank billows instead of ending at a flat lid
float topH = lerp(0.50, 1.0, saturate(wx * 0.9 + (s1 - 0.5) * 0.9 + 0.15 * amt));
float profile = smoothstep(0.0, 0.22, n) * (1.0 - smoothstep(topH * 0.62, topH, n));

float cover = amt * where * lerp(0.75, 1.15, wx);
float body = saturate((shape * lerp(0.55, 1.0, profile) + cover - 1.0) / max(cover, 0.05)) * profile;
float e = Texture3DSampleLevel(Erosion, ErosionSampler, p / 610.0, 0).r;
float ragged = 0.55 * (1.0 - smoothstep(0.0, 0.55, body));     // thin cloud is torn, thick cloud stays smooth
body = saturate((body - e * ragged) / (1.0 - ragged + 1e-3));
return Density * smoothstep(0.0, 0.45, body);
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
               ("SummitXM", "SummitXM", 0.0), ("SummitYM", "SummitYM", 0.0), ("Density", "Density", 0.022), ("DriftMps", "DriftMps", 4.0))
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
