"""The project's own volumetric cloud material: S8K_M_Cloud.

The engine's stock material can only make one flat sheet across the whole sky. This one can also gather the
cloud round the summit (a collar), with open sky elsewhere. Illustrative weather, not a forecast.

Scalar parameters (AS8KSkyController sets the first five while the level plays):
  Cloud_GlobalCoverage  -0.4 (clear) to 0.75 (full): the same range as the stock material
  Collar                0 = across the whole sky, 1 = only round the summit
  CollarRadiusM         how far the bank reaches from the summit, metres
  SummitXM, SummitYM    summit in Unreal metres (+X east, +Y south)
  Density               extinction per metre at full density
  DriftMps              slow drift toward the east, metres per second

Placed cloud, S8K_CLOUD_LAYERS: a JSON list of banks, each a wedge about the summit, as in a film plan's "cloud_layers":
  from, to       compass bearings, degrees clockwise (0 and 360 = all round)
  inner, outer   distance from the summit, km
  base, top      metres above sea level; tops billow between about 60% and 100% of the depth
  amount         0 to 1, how completely it fills (default 0.8)
  density        1 = solid cloud, about 0.04 = see-through mist (default 1)
S8K_CLOUD_PLUME adds wind-blown snow off the summit as real volume (see plume()).
These are baked into the material, added to the main cloud, and gone the next time it is built without them."""
import json
import os
import unreal

PATH_DIR, NAME = "/Game/Materials", os.environ.get("S8K_CLOUD_NAME", "S8K_M_Cloud")      # a name of its own for a test copy
REAL = os.environ.get("S8K_CLOUD_REAL") == "1"               # placed banks heap up in all three directions instead of standing like curtains, and are broken down to small billows
FINE = os.environ.get("S8K_CLOUD_FINE") == "1"               # quality test: firmer, broken edges with detail down to about 25 m
TEX = "/Engine/EngineSky/VolumetricClouds/"

HLSL = r"""
float3 p = WorldPos / 100.0;                                  // metres
p.x -= DriftMps * (T + S8K_T0);
float2 q = WorldPos.xy / 100.0 - float2(SummitXM, SummitYM);
float amt = saturate((Coverage + 0.4) / 1.15);
float deck = 0.0;
//LAYERS
if (amt < 0.02) return deck;
float n = saturate(NormAlt);

// Broad patches (about 11 km), billows (about 3 km) and fine wisps (about 600 m)
float wx  = Texture3DSampleLevel(Shape, ShapeSampler, float3(p.xy / 11000.0, 0.37), 0).r;
float dist = length(q);
float reach = CollarRadiusM * lerp(0.75, 1.15, amt);
float gather = 1.0 - smoothstep(reach * 0.45, reach * 1.15, dist + (wx - 0.5) * reach * 1.1);
float where = lerp(1.0, gather, saturate(Collar));
if (where < 0.01) return deck;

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
#if S8K_FINE
{ // Billows of about 260, 95 and 35 m cut into the edge only; what is left rises to full density in a short distance.
  float3 pf = p + 60.0 * (Texture3DSampleLevel(Shape, ShapeSampler, p / 900.0, 0).rgb - 0.5);
  float f1 = Texture3DSampleLevel(Erosion, ErosionSampler, pf / 260.0, 0).r, f2 = Texture3DSampleLevel(Erosion, ErosionSampler, pf / 95.0 + 0.3, 0).r, f3 = Texture3DSampleLevel(Erosion, ErosionSampler, pf / 35.0 + 0.7, 0).r;
  float fd = f1 * 0.52 + f2 * 0.31 + f3 * 0.17;
  float cut = 0.80 * (1.0 - smoothstep(0.15, 1.00, body));
  body = saturate((body - fd * cut) / (1.0 - cut)); body = smoothstep(0.02, 0.35, body);
}
#endif
// Loose wisps, thin and torn, near the mountain above the bank
float wh = smoothstep(0.42, 0.55, n) * (1.0 - smoothstep(0.66, 0.84, n)) * saturate(1.0 - dist / 3000.0) * saturate(Collar);
float wn = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(3600.0, 2400.0, 700.0) + 0.57, 0).r;
float wisp = wh * smoothstep(0.60, 0.90, wn - 0.35 * e + 0.12 * amt) * 0.09;
float inner = lerp(0.60, 1.35, smoothstep(0.30, 0.70, s2));          // denser and thinner parts inside, for soft light and shade
#if S8K_FINE
return deck + Density * (4.0 * body * body * inner + wisp);      // as dense as real heaped cloud, so edges of 30 m can be seen
#endif
return deck + Density * (body * body * (3.0 - 2.0 * body) * inner + wisp);             // thin edges stay see-through
"""


LAYER_HLSL = r"""
static const int NB = %d;
static const float4 BA[NB] = { %s };          // middle bearing, half width, inner km, outer km
static const float4 BB[NB] = { %s };          // base m, top m, amount, density
float alt = WorldPos.z / 100.0;
float dk = length(q) / 1000.0;
float brg = degrees(atan2(q.x, -q.y));
#if S8K_REAL
float3 pk = p;
float w1 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(9000.0, 9000.0, 3200.0) + 0.13, 0).r;
#else
float w1 = Texture3DSampleLevel(Shape, ShapeSampler, float3(p.xy / 9000.0, 0.13), 0).r;
#endif
float w2 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(3300.0, 2600.0, 1500.0) + 0.23, 0).r;
float w3 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(1100.0, 900.0, 520.0) + 0.61, 0).r;
// Far off, the billows grow larger and less even, with gaps between them
float far = smoothstep(7.0, 18.0, dk);
float b1 = Texture3DSampleLevel(Shape, ShapeSampler, float3(p.xy / 23000.0, 0.45), 0).r;
float b2 = Texture3DSampleLevel(Shape, ShapeSampler, p / float3(8200.0, 6100.0, 2600.0) + 0.37, 0).r;
w2 = lerp(w2, b2 * 0.70 + w2 * 0.30, far);
float de = Texture3DSampleLevel(Erosion, ErosionSampler, p / 540.0, 0).r * 0.65 + Texture3DSampleLevel(Erosion, ErosionSampler, p / 190.0 + 0.4, 0).r * 0.35;
for (int i = 0; i < NB; i++) {
  float4 A = BA[i]; float4 B = BB[i];
  float m = (alt - B.x) / (B.y - B.x);
  if (m <= 0.0 || m >= 1.0) continue;
  float edge = max(A.z - dk, dk - A.w);                                    // km outside the ring, negative inside
  if (A.y < 179.0) edge = max(edge, (abs(frac((brg - A.x) / 360.0 + 0.5) * 360.0 - 180.0) - A.y) * 0.01745 * dk);
  float at = 1.0 - smoothstep(-1.2, 0.6, edge + (w1 - 0.5) * 2.4);         // ragged, soft ends
  if (at < 0.01) continue;
  float tp = saturate(0.38 + 0.80 * (w1 * 0.38 + w2 * 0.44 + w3 * 0.18)) * lerp(0.6, 1.0, at);
  float bt = 0.22 * saturate(1.1 - w2 - 0.4 * w3);
  float pr = smoothstep(bt, bt + 0.14, m) * (1.0 - smoothstep(tp * 0.72, tp, m));
  float bd = saturate(((w1 * 0.30 + w2 * 0.42 + w3 * 0.28) + (B.z + far * (b1 - 0.52) * 0.70) * at * 1.05 - 0.80) / 0.42) * pr;
#if S8K_FINE
  { // Large swells with firm tops, fine billows only on them, and a thin veil along the lower edge.
    float big = saturate((w1 * 0.34 + w2 * 0.50 + w3 * 0.16 + B.z * at * 1.05 - 0.80) / 0.36) * pr;
    float3 pf = p + 60.0 * (Texture3DSampleLevel(Shape, ShapeSampler, p / 900.0, 0).rgb - 0.5);
    float fd = Texture3DSampleLevel(Erosion, ErosionSampler, pf / 330.0, 0).r * 0.52 + Texture3DSampleLevel(Erosion, ErosionSampler, pf / 120.0 + 0.3, 0).r * 0.31 + Texture3DSampleLevel(Erosion, ErosionSampler, pf / 45.0 + 0.7, 0).r * 0.17;
    float cut = lerp(0.35, 0.68, smoothstep(0.15, 0.55, m)) * (1.0 - smoothstep(0.12, 0.85, big));
    float bf = smoothstep(0.02, 0.38, saturate((big - fd * cut) / (1.0 - cut)));
#if S8K_REAL
    { // finer than the swells above: small heaps of about 480, 190, 75 and 30 m, edges soft where the cloud is thin
      float h1 = Texture3DSampleLevel(Erosion, ErosionSampler, pf / 480.0 + 0.11, 0).r, h2 = Texture3DSampleLevel(Erosion, ErosionSampler, pf / 190.0 + 0.53, 0).r, h3 = Texture3DSampleLevel(Erosion, ErosionSampler, pk / 75.0 + 0.29, 0).r, h4 = Texture3DSampleLevel(Erosion, ErosionSampler, pk / 30.0 + 0.83, 0).r;
      float hh = h1 * 0.38 + h2 * 0.28 + h3 * 0.20 + h4 * 0.14, ct = lerp(0.38, 0.74, smoothstep(0.15, 0.55, m)) * (1.0 - smoothstep(0.15, 1.0, big));
      bf = smoothstep(0.02, 0.42, saturate((big - hh * ct) / (1.0 - ct)));
    }
#endif
    float veil = 0.05 * at * B.z * smoothstep(0.0, 0.10, m) * (1.0 - smoothstep(0.22, 0.55, m)) * smoothstep(0.42, 0.70, w2 * 0.6 + de * 0.4);
    deck += Density * B.w * (4.0 * bf * bf * lerp(0.70, 1.30, w2) + veil);
    continue;
  }
#endif
  float rg = B.w < 0.3 ? 0.0 : 0.07 + 0.55 * (1.0 - smoothstep(0.0, 0.6, bd));     // thin cloud is torn, thick cloud keeps a little texture; mist stays smooth
  bd = saturate((bd - de * rg) / (1.0 - rg + 1e-3));
  deck += Density * B.w * bd * bd * (3.0 - 2.0 * bd) * lerp(0.70, 1.30, w2);
}
"""

PLUME_HLSL = r"""
{ // Wind-blown snow off the summit: a ragged banner that widens and thins downwind.
  // Only sines, so Tools/plume_matte.py can work out exactly where it is and let it pass in front of a film's title.
  float3 r = float3(q.x * %(c).5f + q.y * %(s).5f, q.y * %(c).5f - q.x * %(s).5f, WorldPos.z / 100.0 - %(z).1f);      // x runs downwind
  if (r.x > -40.0 && r.x < %(len).1f) {
    float x = max(r.x, 0.0), u = r.x - 14.0 * (T + S8K_T0);
    float a1 = 0.22 * sin(u / 520.0 + 1.3) + 0.13 * sin(u / 210.0 + 4.1);
    float a2 = 0.20 * sin(u / 640.0 + 2.2) + 0.14 * sin(u / 260.0 + 0.4);
    float rad = 50.0 + 0.15 * x;
    float2 o = float2(r.y - 0.22 * x * a1, r.z + 8.0 - 0.05 * x - 0.18 * x * a2);
    float body = exp(-1.7 * dot(o, o) / (rad * rad));
    float3 g = float3(u / 240.0, r.y / 90.0, r.z / 80.0);
    g += 0.9 * sin(g.yzx * 1.7 + float3(0.0, 1.3, 2.1));
    g += 0.6 * sin(g.zxy * 2.9 + float3(0.7, 0.2, 3.3));
    float n1 = 0.5 + 0.25 * (sin(g.x) + sin(g.y + 0.7 * g.z));
    float d = saturate(body * 1.45 - 0.85 * n1 * (1.0 - 0.6 * body)) * (50.0 / rad);
    deck += %(k).5f * d * smoothstep(-40.0, 40.0, r.x) * exp(-x / (%(len).1f * 0.36)) * smoothstep(1.0, 0.75, x / %(len).1f);
  }
}
"""


def plume():
    """S8K_CLOUD_PLUME = "bearing it blows toward, length m, strength" (strength about 1), or None."""
    v = os.environ.get("S8K_CLOUD_PLUME")
    return tuple(float(x) for x in v.split(",")) if v else None


def film_summit():
    """S8K_FILM_SUMMIT = "km east, km north, m": the top a film's banks and plume stand about, when the scene is another
    mountain's (Lhotse in the Everest level). Only the baked cloud moves; the level's own summit stays, as the app uses it."""
    v = os.environ.get("S8K_FILM_SUMMIT")
    return tuple(float(x) for x in v.split(",")) if v else None


def moved(code):
    """Baked banks and plume measured from the film's own summit."""
    if not film_summit() or not code:
        return code
    import re
    import s8k_common as c
    (fx, fy, _), (sx, sy, _) = film_summit(), c.summit_km()
    return "float2 qf = q - float2(%.2f, %.2f);\n" % ((fx - sx) * 1000.0, -(fy - sy) * 1000.0) + re.sub(r"\bq\b", "qf", code)


def plume_hlsl():
    if not plume():
        return ""
    import math
    import s8k_common as c
    to, length, k = plume()
    t = math.radians(to - 90.0)
    return PLUME_HLSL % dict(c=math.cos(t), s=math.sin(t), z=(film_summit() or c.summit_km())[2], len=length, k=0.030 * k)



def layers():
    """The placed banks asked for, or an empty list."""
    return json.loads(os.environ.get("S8K_CLOUD_LAYERS") or "[]")


def layers_hlsl():
    ls = layers()
    if not ls:
        return ""
    f4 = lambda v: "float4(%s)" % ", ".join("%.3f" % x for x in v)
    A = [(l["from"] + ((l["to"] - l["from"]) % 360 or 360) / 2.0, ((l["to"] - l["from"]) % 360 or 360) / 2.0, l["inner"], l["outer"]) for l in ls]
    B = [(l["base"], l["top"], l.get("amount", 0.8), l.get("density", 1.0)) for l in ls]
    return LAYER_HLSL % (len(ls), ", ".join(map(f4, A)), ", ".join(map(f4, B)))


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
    cu.set_editor_property("code", "#define S8K_REAL %d\n" % REAL + "#define S8K_FINE %d\n#define S8K_T0 %.5f\n" % (FINE, float(os.environ.get("S8K_CLOUD_T0", "0"))) + HLSL.replace("//LAYERS", moved(layers_hlsl() + plume_hlsl())))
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
    log("cloud material built: %s, %d placed banks" % (path, len(layers())))
    return mat


def mel_sampler(tex):
    return unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR if not tex.get_editor_property("srgb") else unreal.MaterialSamplerType.SAMPLERTYPE_COLOR
