"""Sky, sun, atmosphere, cloud and the slope/altitude terrain material for the Everest level."""
import os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

MAT_DIR = "/Game/Materials"
DRY = (os.environ.get("S8K_DRY") == "1") * "_dry"      # snow map of a drier day, test copies only
MAT_NAME = os.environ.get("S8K_MAT") or ("M_S8K_Terrain" if c.PEAK == "everest" else "M_S8K_Terrain_" + c.PASCAL)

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
#if S8K_DETAIL
  // Snow finer than the 2.5 m ground, for the light only (no height is changed): runnels down the fall line, wind ridges, low humps and a few broken steps of mixed size, each in patches. ILLUSTRATIVE, not data. a: weights of the two vertical planes, st: 1 on steep ground.
  static float crest(float q){ q = 2.0*q - 1.0; return 1.0 - sqrt(q*q + 0.03); }
  static float3 bend(float3 p){ return p + 60.0*(float3(fbm(p/61.0,3), fbm(p/61.0+17.3,3), fbm(p/61.0+41.9,3)) - 0.44); }
  static float run(float3 q, float2 a, float w, float l, float k){ return a.x*crest(vnoise(float3(q.y/w, q.z/(w*l), k))) + a.y*crest(vnoise(float3(q.x/w, q.z/(w*l), k+5.0))); }
  static float snowH(float3 p, float2 a, float st){
    float3 q = bend(p); float2 w = float2(0.94*q.x + 0.34*q.y, 0.94*q.y - 0.34*q.x);
    float m1 = smoothstep(0.42,0.64,fbm(p/210.0,3)*1.14), m2 = smoothstep(0.42,0.62,fbm(p/95.0+7.0,3)*1.14), m3 = smoothstep(0.44,0.64,fbm(p/48.0+3.0,3)*1.14);
    float h = st*(1.3*m1*run(q,a,19.0,6.0,1.0) + 0.70*m2*run(q,a,8.3,6.0,2.0) + 0.28*m3*run(q,a,4.1,4.0,3.0));
    h += (1.0-0.5*st)*((1.0-m2)*0.60*crest(vnoise(float3(w.x/30.0,w.y/9.5,p.z/22.0))) + (1.0-m3)*0.30*crest(vnoise(float3(w.x/13.0+9.0,w.y/4.6,p.z/11.0))));
    h += 2.6*fbm(q/37.0+5.0,5); float t = fbm(float3(q.xy/50.0+2.0, q.z/70.0+2.0),3);
    h += 0.55*smoothstep(0.38,0.43,t)*smoothstep(0.50,0.66,fbm(p/55.0+34.0,2)*1.33) + 0.65*smoothstep(0.50,0.55,t)*smoothstep(0.50,0.66,fbm(p/55.0+45.0,2)*1.33);
    return h; }
  static float snowTone(float3 p, float2 a, float st){
    float3 q = bend(p); float s = a.x*fbm(float3(q.y/5.5,q.z/120.0,8.0),3) + a.y*fbm(float3(q.x/5.5,q.z/120.0,9.0),3);
    return 1.0 - 0.07*smoothstep(0.46,0.56,fbm(float3(q.xy/70.0+31.0,q.z/110.0+31.0),5)) + 0.08*(fbm(float3(q.xy/9.0,q.z/15.0),3)*1.14-0.5) - 0.10*st*smoothstep(0.50,0.66,s*1.14); }
#endif
#if S8K_ROCKSCAN
  // Photographed rock (Tools/rock_scan.py) laid in six-sided cells, each shifted and turned a little, so nothing repeats. Returns slope across, slope down, crack shade, height.
  static float2 h2(float2 c, float k){ return frac(sin(float2(dot(c, float2(127.1,311.7)) + 74.7*k, dot(c, float2(269.5,183.3)) + 41.3*k)) * 43758.5453); }
  static float4 cell(Texture2D T, SamplerState Q, float2 u, float2 c, float k, float lod){
    float a = (h2(c, k).x - 0.5)*0.7, cs = cos(a), sn = sin(a); float4 q = T.SampleLevel(Q, float2(cs*u.x - sn*u.y, sn*u.x + cs*u.y) + h2(c, k+1.0), lod); float2 g = (q.rg - 0.5)*4.0;
    return float4(cs*g.x + sn*g.y, -sn*g.x + cs*g.y, q.b, q.a); }
  static float4 scan(Texture2D T, SamplerState Q, float2 u0, float k, float lod, float2 dip){   // dip: cosine and sine of the tilt, so joints do not run level
    float2 u = float2(dip.x*u0.x - dip.y*u0.y, dip.y*u0.x + dip.x*u0.y);
    float2 s = float2(u.x + 0.57735*u.y, 1.1547*u.y) * 1.3, b = floor(s), f = s - b; float z = 1.0 - f.x - f.y, o = step(z, 0.0), o2 = 2.0*o - 1.0;
    float3 w = pow(saturate(float3(-z*o2, o - f.y*o2, o - f.x*o2)), 6.0); w /= w.x + w.y + w.z;
    float4 r = w.x*cell(T,Q,u,b+float2(o,o),k,lod) + w.y*cell(T,Q,u,b+float2(o,1.0-o),k,lod) + w.z*cell(T,Q,u,b+float2(1.0-o,o),k,lod);  return float4(dip.x*r.x + dip.y*r.y, -dip.y*r.x + dip.x*r.y, r.zw); }
#endif
};
float3 pm = WorldPos / 100.0;                 // metres
float alt = pm.z;
#if S8K_FINE
// Full-resolution terrain normal baked from the 8 m heights: the mesh's own normals are smoothed.
{ float2 nb = Fine.ba*2.0-1.0; N = normalize(lerp(N, float3(nb, sqrt(saturate(1.0-dot(nb,nb)))), 0.85)); }
float snowSD = Fine.r, cavF = Fine.g;
#else
float snowSD = Sat.a, cavF = Mask.b;
#endif
float pw = 0.0, pRel = 0.5;
#if S8K_PATCH
// Quality test: inside the finer ground its own normal and relief count (Tools/fine_patch.py). Illustrative below 8 m.
float3 N8 = N;
{ float2 pq = abs(pm.xy); pw = 1.0 - smoothstep(4900.0, 5020.0, max(pq.x, pq.y)); float2 nb = Patch.ba*2.0-1.0; N = normalize(lerp(N, float3(nb, sqrt(saturate(1.0-dot(nb,nb)))), pw)); pRel = Patch.r; }
#if S8K_REAL
// Tools/real_ground.py: relief, snow and colour made for this very ground; PS = R snow, G rib or hollow, A streaks. In the wide square the relief is only seen in the light, it casts no shadow.
float4 PS = lerp(WSnow, PSnow, pw); float toneR = lerp(WSnow.b, Patch.g, pw), pBri = PS.a - 0.5, pRib = PS.g - 0.5;
{ float2 dg = (WRel.rg - 0.5) * 3.0 * (1.0 - pw); N = normalize(float3(N.xy - N.z*dg, N.z)); }
#endif
float slope = saturate(lerp(N.z, N8.z, 0.6*S8K_ALL));   // the broad slope decides snow and rock, the fine one only helps
#else
float slope = saturate(N.z);                  // 1 flat, 0 vertical
#endif
float glacier = Mask.g, cav = Mask.b;
// Snow cover comes from Sentinel-2 (a dry winter scene); the terrain-derived mask only adds
// a little snow in gullies the 10 m imagery cannot resolve.
float3 satTint = lerp(float3(1.0,1.0,1.0), saturate(Sat.rgb * 2.0), S8K_EVEREST ? 0.45 : 0.55);
float nLarge = S8K::fbm(pm/1100.0, 4);
float nMid   = S8K::fbm(pm/90.0, 4);
float nFine  = S8K::fbm(pm/7.0, 4);
#if S8K_EVEREST
// Rock units follow bedding that dips about 10 degrees down to the north-north-east
// (+Y is south), so the same band sits lower on faces further south.
float bedTex = pm.z - 0.176*pm.y + 0.05*pm.x;
float bedZ = bedTex + 120.0*(nLarge-0.5);
float bedded = 1.0;
// Beds of uneven thickness (about 12 to 70 m), gently folded, reading mainly on steep ground.
float bw = bedTex + 220.0*(nLarge-0.47) + 30.0*(nMid-0.47) + 6.0*(nFine-0.47);
float bs = bw + 60.0*(S8K::vnoise(float3(1.7,0.0,bw/210.0))-0.5);
float bId = floor(bs/34.0), bF = frac(bs/34.0);
float strata = lerp(S8K::hash(float3(bId,3.0,7.0)), S8K::hash(float3(bId+1.0,3.0,7.0)), smoothstep(0.80,1.0,bF));
float bt = bs*4.7 + 9.0*(nFine-0.47);
float tId = floor(bt/34.0), tF = frac(bt/34.0);
float thin = lerp(S8K::hash(float3(tId,5.0,2.0)), S8K::hash(float3(tId+1.0,5.0,2.0)), smoothstep(0.70,1.0,tF));
float bedShow = bedded * (S8K_REAL ? 0.35 : 1.0) * smoothstep(0.86,0.55,slope);
// Beds read as broken ledges, not continuous paint stripes: they fade in and out along the face.
bedShow *= 0.18 + 0.42*smoothstep(0.30,0.62,S8K::fbm(float3(pm.x/420.0, pm.y/420.0, pm.z/160.0), 3));
float blotch = S8K::fbm(pm/260.0, 4)*1.6 - 0.25;           // massive rock: joint-bounded patches, no stripes
strata = lerp(saturate(blotch), strata, bedShow);
thin = lerp(saturate(S8K::fbm(pm/38.0, 3)*1.6 - 0.25), thin, bedShow);
// Rongbuk Formation (below about 7,000 m): dark gneiss cut by pale leucogranite sheets
float3 gneiss = lerp(float3(0.030,0.029,0.030), float3(0.095,0.088,0.082), smoothstep(0.30,0.72,strata));
float sheets = smoothstep(0.60,0.68,S8K::fbm(float3(pm.x/2200.0, pm.y/2200.0, bedZ/90.0), 4)) ;
float3 granite = lerp(float3(0.40,0.37,0.32), float3(0.52,0.50,0.46), thin);
float3 rock = lerp(gneiss, granite, sheets * smoothstep(7250.0,6850.0,bedZ) * lerp(0.85, 0.60, pw) * smoothstep(0.38,0.60,S8K::fbm(pm/520.0,3)) * lerp(1.0, smoothstep(0.44, 0.56, 0.5*S8K::fbm(float3(pm.xy/60.0, pm.z/14.0),4) + 0.5*S8K::fbm(pm/22.0,3)), pw));
// North Col Formation (7,000 to 8,200 m): dark grey to black-brown phyllite and schist, thin pale bands low down
float3 phyl = lerp(float3(0.028,0.026,0.026), float3(0.085,0.074,0.064), strata);
phyl = lerp(phyl, float3(0.20,0.18,0.15), smoothstep(0.70,0.78,thin) * smoothstep(7700.0,7200.0,bedZ) * 0.25);
rock = lerp(rock, phyl, smoothstep(6900.0,7100.0,bedZ));
// Yellow Band (8,200 to 8,600 m): tan marble with thin dark interbeds, ragged top and bottom
float ybN = 70.0*(nMid-0.5);
float yb = smoothstep(8170.0,8240.0,bedZ+ybN) * smoothstep(8620.0,8560.0,bedZ+ybN);
float3 yellow = lerp(float3(0.20,0.150,0.085), float3(0.33,0.26,0.15), strata);
yellow = lerp(yellow, float3(0.07,0.06,0.05), smoothstep(0.62,0.72,thin)*0.7);
yellow = lerp(yellow, dot(yellow, float3(0.33,0.34,0.33)).xxx, 0.30);
rock = lerp(rock, yellow, yb * lerp(0.25, 0.75, smoothstep(0.34, 0.62, nMid + 0.25*(nLarge-0.47))));
// Qomolangma Formation (above about 8,600 m): mid-grey thin-bedded limestone
float3 lime = lerp(float3(0.11,0.11,0.115), float3(0.24,0.235,0.23), thin);
rock = lerp(rock, lime, smoothstep(8560.0,8630.0,bedZ+ybN));
#else
//@GEOLOGY@
#endif
#if !S8K_REAL
rock *= lerp(0.70, 1.20, nFine) * lerp(0.80, 1.10, nMid);
#endif
{ // cliffs: darker, with water and rockfall streaks down the fall line
  float2 awr = N.xy*N.xy / max(dot(N.xy,N.xy), 1e-4);
  float streak = awr.x*S8K::fbm(float3(pm.y/8.0, pm.z/220.0, 5.0),3) + awr.y*S8K::fbm(float3(pm.x/8.0, pm.z/220.0, 6.0),3);
  rock *= lerp(1.0, lerp(0.58, 0.95, saturate(streak*1.9-0.4)), smoothstep(0.52, 0.34, slope));
}
// Scree and moraine on gentler ground below the snow line
float3 scree = lerp(float3(0.13,0.12,0.11), float3(0.24,0.22,0.20), nMid) * lerp(0.8,1.15,nFine);
rock = lerp(rock, scree, smoothstep(0.62,0.85,slope) * smoothstep(6200.0,5500.0,alt));
// Unbanded talus on rubble slopes of about 30 to 40 degrees
rock = lerp(rock, float3(0.20,0.185,0.16) * lerp(0.8,1.15,nFine), smoothstep(0.72,0.80,slope) * smoothstep(0.90,0.84,slope) * 0.6);
// Meadow and scrub, then forest, low on gentle ground (illustrative colour; the satellite tint still applies)
float veg = smoothstep(4350.0, 3750.0, alt + 500.0*(nLarge-0.47)) * smoothstep(0.72, 0.86, slope) * float(S8K_VEG);
rock = lerp(rock, lerp(float3(0.085,0.105,0.050), float3(0.045,0.070,0.030), smoothstep(3700.0, 3100.0, alt)) * lerp(0.8,1.2,nMid*1.9-0.4), veg * 0.8);
// Glacier extent: mapped outlines (OpenStreetMap) where available, else the terrain-derived guess.
#if S8K_GLACIER
float gl = Gl.r;
#else
float gl = glacier * 0.6;
#endif
// Debris-covered ice: inside a glacier outline where the satellite shows no snow. Grey-brown rubble
// with a few windows of dirty ice.
float3 debris = lerp(float3(0.13,0.125,0.12), float3(0.27,0.26,0.25), nMid) * lerp(0.8,1.1,nFine);
debris = lerp(debris, float3(0.36,0.42,0.45), smoothstep(0.66,0.78,nFine) * smoothstep(0.50,0.30,cav) * 0.5);
rock = lerp(rock, debris, gl * 0.95 * smoothstep(0.45,0.72,slope));
rock *= lerp(0.55, 1.0, cav) * lerp(0.62, 1.08, smoothstep(0.25,0.62,cavF));
rock *= satTint;
{ // Glacier rubble and moraine on gentle ground is pale grey stone; the satellite tint alone leaves it brown and flat.
  float moraine = smoothstep(0.78, 0.92, slope) * saturate(gl * 1.5) ;
  float stones = S8K::vnoise(pm/1.7) * 0.5 + S8K::vnoise(pm/6.3) * 0.5;
  float g = dot(rock, float3(0.33,0.34,0.33));
  rock = lerp(rock, float3(g*1.02, g, g*0.98) * lerp(0.95, 1.75, stones), moraine * 0.8);
  rock *= lerp(1.0, 0.86, smoothstep(0.75, 0.50, slope));              // steep rock a little darker, so snow and ribs stand out
}
// Snow: baked mask with a broken, noisy edge; thin dusting on rock near the edge
// Jet-stream westerlies strip west and north-west facing ground above about 7,500 m
float strip = smoothstep(7300.0,8000.0,alt) * saturate(0.25 - 1.4*N.x - 0.5*N.y) * smoothstep(0.90,0.60,slope);
strip *= float(S8K_EVEREST);
// Break the smooth 10 m satellite edge up with slope (snow sheds from steep rock) and fine noise.
float nTiny = S8K::fbm(pm/2.2, 3);
// The satellite gives the snow edge to 10 to 20 m (a distance field, 0.1 = 24 m). The 8 m terrain then
// moves it: cliffs shed snow, gullies and ledges hold it, ribs lose it, sunny low slopes melt out.
float cliff = smoothstep(0.68, 0.50, slope);                         // sheds from about 47 to 60 degrees
float gully = smoothstep(0.50, 0.30, cavF), rib = smoothstep(0.56, 0.76, cavF);
float2 aw = N.xy*N.xy / max(dot(N.xy,N.xy), 1e-4);
float steepW = smoothstep(0.90, 0.62, slope);
// Breakup runs down the fall line (25 m across, 200 m down) on steep ground; only fine grain on gentle ground.
float runnel = aw.x*S8K::fbm(float3(pm.y/7.0, pm.z/160.0, 1.0),3) + aw.y*S8K::fbm(float3(pm.x/7.0, pm.z/160.0, 2.0),3);
float flute  = aw.x*S8K::fbm(float3(pm.y/25.0, pm.z/200.0, 3.0),3) + aw.y*S8K::fbm(float3(pm.x/25.0, pm.z/200.0, 4.0),3);
float brk = steepW*(2.2*(flute-0.47) + 1.0*(runnel-0.47)) + 0.5*(nFine-0.47) + 0.5*(nTiny-0.47);
float sunny = saturate(max(N.y, -0.6*N.x)*1.4) * smoothstep(6600.0, 5300.0, alt);     // +Y is south; west a little
float ledge = smoothstep(0.76, 0.92, slope) * 0.22;                  // under about 35 degrees snow stays
// The satellite decides where snow is. The terrain may only move the snow edge by about 20 m either way
// (0.085 of the +/-120 m distance field): it can break a 10 m pixel edge along gullies, ribs and ledges, but it
// cannot put snow where the scene shows none or strip a snowfield the scene shows.
float edgeShift = clamp(0.25*(0.90*brk + 0.22*gully - 0.20*rib - 0.72*cliff
           + ledge - 0.14*sunny - 0.30*strip), -0.085, 0.085);
// The satellite edge is 10 to 20 m data and rounds off close to: break it up at 15 to 80 m with warped noise. Illustrative;
// together with the terms above it can move the edge by about 40 m at most.
float3 wq = pm + 80.0*(float3(S8K::fbm(pm/95.0,3), S8K::fbm(pm/95.0+17.3,3), S8K::fbm(pm/95.0+41.9,3)) - 0.44);
float jag = S8K::fbm(float3(wq.x/52.0, wq.y/52.0, wq.z/95.0), 5) - 0.48;
edgeShift = clamp(edgeShift + smoothstep(0.97, 0.80, slope) * clamp(0.95*jag, -0.14, 0.14), -0.17, 0.17);
// ILLUSTRATIVE, not data: ribs and gullies finer than the 8 m terrain and the 10 m satellite pixel.
// Sharp-crested ribs run down the fall line at three widths, bent so they wander and join like real drainage.
float steepR = smoothstep(0.84, 0.64, slope) * lerp(0.55, 1.0, smoothstep(0.38, 0.58, S8K::fbm(pm/430.0, 3)));   // in places strong, in places faint:                        // from about 33 to 50 degrees
#define S8K_RDG(u,v,k) (1.0 - abs(2.0*S8K::vnoise(float3((u) + 1.7*S8K::vnoise(float3((u)*0.40,(v)*1.3,(k)+9.0)) + 0.5*S8K::vnoise(float3((u)*1.1,(v)*3.1,(k)+17.0)), (v), (k))) - 1.0))
#define S8K_RIBH(q,w) (aw.x*S8K_RDG((q).y/(w), (q).z/((w)*5.0), 1.0) + aw.y*S8K_RDG((q).x/(w), (q).z/((w)*5.0), 2.0))
#define S8K_RIBS(q) (9.0*S8K_RIBH(q,58.0) + 4.0*S8K_RIBH(q,23.0) + 1.6*S8K_RIBH(q,9.0))
float3 rq = lerp(pm, wq, 0.6);                                       // bent ribs, so none runs dead straight
float ribH = S8K_RIBS(rq);                                           // metres of relief, 0 to about 14
float ribN = lerp(ribH / 14.6, saturate(ribH / 14.6 + 0.9*(pRel - 0.5)), pw);      // in the finer ground: moved by the relief that is really there
float3 ribG = float3(0,0,0);
if (steepR > 0.01)
{
  float e = 1.5;
  ribG = float3(S8K_RIBS(rq+float3(e,0,0))-ribH, S8K_RIBS(rq+float3(0,e,0))-ribH, S8K_RIBS(rq+float3(0,0,e))-ribH) / e;
  ribG -= dot(ribG,N)*N; ribG *= 1.0 - pw;
}
float edge = 0.5 + (snowSD - 0.5) + edgeShift;
// Thin ribs stand clear of the snow on steep faces, more of them near the mapped edge, few far inside a snowfield;
// narrow gullies hold snow within about 40 m outside the mapped edge. Both are below what the satellite resolves.
float inside = saturate((snowSD - 0.5) / 0.32), outside = saturate((0.5 - snowSD) / 0.16);
float bareRib = steepR * smoothstep(lerp(0.60, 0.80, inside), lerp(0.66, 0.85, inside), ribN - 0.06*pw + 0.10*(nTiny-0.47) + 0.16*(nLarge-0.47));      // fewer bare spots in snowfields where the finer ground is
float snowGul = steepR * (1.0 - outside) * step(snowSD, 0.5) * smoothstep(0.40, 0.33, ribN + 0.10*(nTiny-0.47)) * smoothstep(S8K_SNOWLINE - 200.0, S8K_SNOWLINE + 300.0, alt);
float snow = smoothstep(0.5 - S8K_EDGE, 0.5 + S8K_EDGE, edge);
snow = max(snow * (1.0 - bareRib), snowGul);
#if S8K_PATCH
{ // Snow lies on the small ledges of rock faces near the mapped snow, and small steep steps in steep snow stand bare. Illustrative.
  float dz = N.z - N8.z + 0.07*(nTiny-0.47);
  float hold = pw * smoothstep(0.055, 0.095, dz) * smoothstep(0.04, 0.34, snowSD) * smoothstep(0.90, 0.75, N8.z) * smoothstep(S8K_SNOWLINE - 300.0, S8K_SNOWLINE + 300.0, alt);
#if S8K_EVEREST
  hold *= smoothstep(0.10, 0.15, dz) * smoothstep(0.50, 0.62, S8K::fbm(pm/140.0, 3)*1.9-0.4) * 0.9;      // few ledges: the Yellow Band and the long snow bands carry these faces
#else
  hold *= smoothstep(0.065, 0.110, dz) * smoothstep(0.30, 0.58, S8K::fbm(pm/120.0, 3)*1.9-0.4);      // in places only, so that rock does not look salted
#endif
  float bare = pw * smoothstep(0.055, 0.095, -dz) * smoothstep(0.72, 0.58, N8.z) * smoothstep(1.0, 0.62, inside) ;
  snow = max(snow * (1.0 - bare), hold);
}
#endif
#if S8K_REAL
// Snow placed on this ground: the satellite's share of it, lying in the gullies and on the ledges that are really lit there. Illustrative below 8 to 10 m.
snow = smoothstep(0.47, 0.53, PS.r + 0.55*(nTiny-0.44) + 0.20*(S8K::fbm(pm/0.9, 2)-0.37) - 0.3*saturate((0.42-snowSD)*8.0)*smoothstep(S8K_SNOWLINE, S8K_SNOWLINE - 400.0, alt));
#endif
float dust = smoothstep(0.43, 0.487, edge) * 0.20 * (1.0 - snow) * lerp(0.4, 1.0, smoothstep(0.35,0.75,nTiny*1.9));
#if S8K_REAL
dust = 0.0;                                                          // no grey rim round the snow
#else
rock *= lerp(1.0, lerp(0.62, 1.12, ribN), steepR);
#endif
#if S8K_PATCH
{ float tn = saturate((Patch.g - 0.5)*1.6 + 0.5); float gy = dot(rock, float3(0.33,0.34,0.33)); rock = lerp(rock, lerp(float3(0.98,1.0,1.04)*gy*1.12, float3(1.16,1.0,0.80)*gy*0.92, tn), 0.7*pw);
#if S8K_REAL
  // layers, streaks down the fall line, dark wet gullies and paler ribs, cracks. Illustrative.
  float lay = saturate((toneR - 0.5)*2.0 + 0.5), jt = smoothstep(0.08, 0.0, abs(S8K::vnoise(float3(pm.xy/5.5, pm.z/9.0)) - 0.5)) * smoothstep(0.45, 0.62, S8K::fbm(pm/24.0, 2)*1.33);
  float v = lerp(0.58, 1.34, lay) * (1.0 + (S8K_ROCKSCAN ? 1.1 : 2.0)*pBri) * (S8K_ROCKSCAN ? lerp(0.66, 1.22, saturate(0.5 + 1.5*pRib)) : lerp(0.48, 1.36, saturate(0.5 + 1.5*pRib))) * lerp(1.0, 0.75, jt);
  float gr = dot(rock, float3(0.33,0.34,0.33)); rock = lerp(rock, gr.xxx * lerp(float3(1.02,1.0,0.98), float3(1.09,1.0,0.89), lay), 0.70) * clamp(v, 0.30, 1.9) * 0.88;
#endif
}
#endif
float ice = snow * smoothstep(0.56, 0.42, slope) * smoothstep(0.50, 0.72, nMid*1.9-0.4) * 0.35;
// West-facing ice walls between 6,700 and 7,800 m (the Lhotse Face) show hard blue ice
ice = max(ice, float(S8K_EVEREST) * snow * smoothstep(6600.0,6900.0,alt) * smoothstep(7900.0,7600.0,alt) * saturate(-1.6*N.x) * smoothstep(0.86,0.72,slope) * smoothstep(0.30,0.60,nMid) * 0.8);
float3 snowCol = lerp(float3(0.60,0.64,0.70), float3(0.73,0.75,0.78), saturate(nFine*1.9-0.4)) * lerp(0.80, 1.0, cav);
snowCol *= lerp(0.88, 1.0, saturate(S8K::fbm(pm/35.0, 3)*1.9-0.4));           // wind crust and drift patches
snowCol *= lerp(float3(0.93,0.96,1.0), float3(1.0,1.0,1.0), smoothstep(0.20,0.45,cavF));   // blue in hollows and runnels
float slab = smoothstep(0.50,0.62,S8K::fbm(pm/160.0,3)*1.9-0.4) * saturate(0.3+N.x);       // wind slab on lee (east) slopes
snowCol *= lerp(1.0, 0.94, slab);
snowCol *= lerp(1.0, lerp(0.86, 0.94, pw), cliff * smoothstep(0.40,0.62,runnel*1.9-0.4));                 // avalanche runnels on steep faces
snowCol = lerp(snowCol, snowCol * float3(0.80,0.78,0.74), smoothstep(0.62,0.80,nMid) * smoothstep(6500.0,5400.0,alt) * 0.5);  // dirty bands low down
snowCol = lerp(snowCol, float3(0.50,0.66,0.74), ice * 0.4 * max(gl, 0.25));
#if S8K_GLACIER
{
  // Bare glacier ice below the snowline: greyer and bluer than snow, with dirt streaks.
  float bare = gl * smoothstep(S8K_SNOWLINE + 150.0, S8K_SNOWLINE - 250.0, alt + 220.0*(nLarge-0.5));
  float3 bareIce = lerp(float3(0.40,0.49,0.54), float3(0.63,0.70,0.74), nMid) * lerp(0.85,1.0,nFine);
  bareIce = lerp(bareIce, float3(0.26,0.26,0.25), smoothstep(0.60,0.74,S8K::fbm(float3(pm.x/40.0, pm.y/400.0, 0.0), 3)) * 0.35);
  snowCol = lerp(snowCol, bareIce, bare * 0.85);
  // Crevasses and bergschrunds: hollows in the real 8 m surface of a glacier read as deep blue shadow.
  float crev = gl * smoothstep(0.34, 0.14, cavF) * smoothstep(0.97, 0.90, slope) * smoothstep(S8K_SNOWLINE + 1400.0, S8K_SNOWLINE + 700.0, alt);
  snowCol = lerp(snowCol, float3(0.20,0.27,0.34), crev * 0.6);
  // Ice cliffs, serac walls and hanging-glacier fronts: steep steps inside a glacier outline.
  float icecliff = gl * smoothstep(0.62, 0.42, slope) * smoothstep(0.25, 0.55, nMid*1.9-0.4);
  snowCol = lerp(snowCol, lerp(float3(0.36,0.50,0.60), float3(0.60,0.71,0.78), nFine) * lerp(0.7,1.0,runnel*1.9-0.4), icecliff * 0.7);
  ice = max(ice, max(max(bare * 0.6, crev), icecliff));
}
#endif
#if S8K_REAL
snowCol *= (1.0 + 0.45*pBri) * lerp(0.90, 1.02, saturate(0.5 + 1.2*pRib));      // wind-packed, drifted, a little greyer in the runnels
#endif
float3 col = lerp(lerp(rock, snowCol, dust), snowCol, snow);
float rough = lerp(lerp(0.90, 0.75, nFine), lerp(lerp(0.70, 0.42, slab), 0.28, ice), snow);
// Wind-cut snow relief (sastrugi, aligned with the westerlies) and runnels on steep faces.
float3 sg;
{
  float e = 2.0;
  #define S8K_HS(q) ((1.0-abs(2.0*S8K::fbm(float3((q).x/70.0,(q).y/9.0,(q).z/70.0),3)-1.0)) + 0.8*steepW*(aw.x*S8K::fbm(float3((q).y/22.0,(q).z/90.0,3.0),3) + aw.y*S8K::fbm(float3((q).x/22.0,(q).z/90.0,4.0),3)))
  float h0 = S8K_HS(pm);
  sg = float3(S8K_HS(pm+float3(e,0,0))-h0, S8K_HS(pm+float3(0,e,0))-h0, S8K_HS(pm+float3(0,0,e))-h0) / e;
  sg -= dot(sg,N)*N;
}
#if !S8K_REAL
N = normalize(N - steepR * lerp(0.85, 0.42, snow) * ribG);
#endif
//                 // illustrative rib relief, lighting only
WorldN = normalize(N - (S8K_REAL ? 0.45 : 1.0) * snow * lerp(1.0, lerp(lerp(0.40, 0.18, smoothstep(0.75, 0.90, slope)), 0.85, 1.0 - smoothstep(180.0, 380.0, length(pm.xy))), pw) * sg);          // the finer ground has runnels of its own
#if S8K_DETAIL
if (snow > 0.01)
{ float e = 1.2, h0 = S8K::snowH(pm, aw, steepW); float3 dg = float3(S8K::snowH(pm+float3(e,0,0),aw,steepW), S8K::snowH(pm+float3(0,e,0),aw,steepW), S8K::snowH(pm+float3(0,0,e),aw,steepW)) - h0; dg /= e; dg -= dot(dg,N)*N;
  WorldN = normalize(N - snow * S8K_DETAIL_AMOUNT * dg); col *= lerp(1.0, S8K::snowTone(pm, aw, steepW), snow * S8K_DETAIL_AMOUNT); }
#endif
float3 Nsnow = WorldN;
#if S8K_MEGASCANS
{
  // Scanned rock and snow relief, projected along the three world axes so cliffs do not stretch.
  // Tile sizes are far larger than the 4 m scans: at 5 to 10 km the scans supply rock structure, not pebbles.
  float3 w = pow(abs(N), 4.0); w /= (w.x + w.y + w.z);
  float3 rc = float3(0,0,0); float3 rn = float3(0,0,0); float3 sn = float3(0,0,0);
  float scales[3] = { 28.0, 170.0, 1150.0 };
  float amps[3] = { 0.45, 0.40, 0.15 };
  float3 sgn = sign(N);
#if S8K_PATCH
  // The scan's own layering shows as even scratches when it runs one way everywhere: lay it a second time turned by about 70 degrees, mixed in uneven patches, the finest size weaker.
  amps[0] = 0.24; amps[1] = 0.46; amps[2] = 0.30;
  for (int t = 0; t < 2; t++) {
  float mixT = smoothstep(0.40, 0.60, S8K::fbm(pm/34.0 + 5.1, 3)*0.6 + S8K::fbm(pm/9.0, 2)*0.4 + 0.03); if (t == 0) mixT = 1.0 - mixT;
  float2 cs = t == 0 ? float2(1.0, 0.0) : float2(0.34, 0.94);
#else
  { float mixT = 1.0; float2 cs = float2(1.0, 0.0);
#endif
  #define S8K_TURN(u) float2(dot(u, cs), dot(u, float2(-cs.y, cs.x)))
  #define S8K_BACK(v) float2(dot(v, float2(cs.x, -cs.y)), dot(v, float2(cs.y, cs.x)))
  for (int k = 0; k < 3; k++) {
    float2 ux = (pm.yz + 0.42*pm.zy*float2(1,-1)) / scales[k], uy = (pm.xz + 0.42*pm.zx*float2(1,-1)) / scales[k], uz = (pm.xy + 0.42*pm.yx*float2(1,-1)) / scales[k];   // rotated so the scan's own layering is not level
    ux = S8K_TURN(ux); uy = S8K_TURN(uy); uz = S8K_TURN(uz);
    rc += mixT * amps[k] * (w.x*Texture2DSample(RockC, RockCSampler, ux).rgb + w.y*Texture2DSample(RockC, RockCSampler, uy).rgb + w.z*Texture2DSample(RockC, RockCSampler, uz).rgb);
    float2 tx = Texture2DSample(RockN, RockNSampler, ux).rg*2.0-1.0, ty = Texture2DSample(RockN, RockNSampler, uy).rg*2.0-1.0, tz = Texture2DSample(RockN, RockNSampler, uz).rg*2.0-1.0;
    tx = S8K_BACK(tx); ty = S8K_BACK(ty); tz = S8K_BACK(tz);
    rn += mixT * amps[k] * (w.x*float3(0.0, tx.y, tx.x)*float3(1,sgn.x,1) + w.y*float3(ty.x, 0.0, ty.y)*float3(sgn.y,1,1) + w.z*float3(tz.x, tz.y, 0.0));
    float2 sx = Texture2DSample(SnowN, SnowNSampler, ux*2.3).rg*2.0-1.0, sy = Texture2DSample(SnowN, SnowNSampler, uy*2.3).rg*2.0-1.0, sz = Texture2DSample(SnowN, SnowNSampler, uz*2.3).rg*2.0-1.0;
    sx = S8K_BACK(sx); sy = S8K_BACK(sy); sz = S8K_BACK(sz);
    sn += mixT * amps[k] * (w.x*float3(0.0, sx.y, sx.x) + w.y*float3(sy.x, 0.0, sy.y) + w.z*float3(sz.x, sz.y, 0.0));
  }
  }
  float lum = dot(rc, float3(0.3, 0.5, 0.2));
  float3 hue = lerp(float3(1.0,1.0,1.0), rc / max(lum, 0.02), 0.3);                      // keep only a third of the scan's own colour
  float3 detail = clamp(hue * clamp(lum / 0.16, 0.45, 1.9), 0.3, 2.2);                  // contrast around 1.0
  float rockAmt = 1.0 - saturate(snow + dust);
  col = lerp(col, col * detail, 0.85 * rockAmt);
  WorldN = normalize(Nsnow + rockAmt * 1.9 * rn + snow * lerp(0.35, 0.60, pw) * sn);
  rough = saturate(rough + rockAmt * (0.5 - lum) * 0.25);
}
#endif
#if S8K_ROCKSCAN
if (snow < 0.99)
{ // Joints and broken blocks of photographed rock, far larger than life because one picture point is 1 to 2 m here. Light and shade only: no height and no snow is changed, the colour stays ours. ILLUSTRATIVE, not this mountain's rock.
  float3 w = pow(abs(N8), 4.0); w /= w.x + w.y + w.z; float3 g = float3(0,0,0); float tone = 1.0;
  const float tile[3] = { 700.0, 230.0, 330.0 }, amp[3] = { 0.95, 0.35, 1.15 }, seed[3] = { 1.0, 5.0, 9.0 }; const float2 dip[3] = { float2(0.93,0.37), float2(0.88,-0.47), float2(0.97,0.24) };
  for (int k = 0; k < 3; k++) {
    float lod = log2(1.1 * 2048.0 / tile[k]), a = amp[k] * (0.35 + 0.65*smoothstep(0.34, 0.62, S8K::fbm(pm/(2.2*tile[k]) + seed[k], 3)*1.14)), mean = k == 2 ? 0.973 : 0.788; float4 rx, ry, rz;
    if (k == 2) { rx = S8K::scan(ScanB, ScanBSampler, float2(pm.y,-pm.z)/tile[k], seed[k], lod, dip[k]); ry = S8K::scan(ScanB, ScanBSampler, float2(pm.x,-pm.z)/tile[k], seed[k]+3.0, lod, dip[k]); rz = S8K::scan(ScanB, ScanBSampler, pm.xy/tile[k], seed[k]+6.0, lod, dip[k]); }
    else        { rx = S8K::scan(ScanA, ScanASampler, float2(pm.y,-pm.z)/tile[k], seed[k], lod, dip[k]); ry = S8K::scan(ScanA, ScanASampler, float2(pm.x,-pm.z)/tile[k], seed[k]+3.0, lod, dip[k]); rz = S8K::scan(ScanA, ScanASampler, pm.xy/tile[k], seed[k]+6.0, lod, dip[k]); }
    g += a * float3(w.y*ry.x + w.z*rz.x, w.x*rx.x + w.z*rz.y, -w.x*rx.y - w.y*ry.y);
    float2 s = w.x*rx.zw + w.y*ry.zw + w.z*rz.zw; tone *= clamp(1.0 + a*(1.5*(s.x/mean - 1.0) + 0.9*(s.y - 0.5)), 0.25, 1.6);
  }
  g -= dot(g, N)*N; float ra = 1.0 - snow; WorldN = normalize(WorldN - ra * 0.6 * S8K_ROCKSCAN_AMOUNT * g); col *= lerp(1.0, tone, ra * min(S8K_ROCKSCAN_AMOUNT, 1.0));
}
#endif
return float4(col, rough);
"""


BEDS_HLSL = r"""// Beds of uneven thickness (about 12 to 70 m), gently folded, reading mainly on steep ground.
float bw = bedTex + 220.0*(nLarge-0.47) + 30.0*(nMid-0.47) + 6.0*(nFine-0.47);
float bs = bw + 60.0*(S8K::vnoise(float3(1.7,0.0,bw/210.0))-0.5);
float bId = floor(bs/34.0), bF = frac(bs/34.0);
float strata = lerp(S8K::hash(float3(bId,3.0,7.0)), S8K::hash(float3(bId+1.0,3.0,7.0)), smoothstep(0.80,1.0,bF));
float bt = bs*4.7 + 9.0*(nFine-0.47);
float tId = floor(bt/34.0), tF = frac(bt/34.0);
float thin = lerp(S8K::hash(float3(tId,5.0,2.0)), S8K::hash(float3(tId+1.0,5.0,2.0)), smoothstep(0.70,1.0,tF));
float bedShow = bedded * (S8K_REAL ? 0.35 : 1.0) * smoothstep(0.86,0.55,slope);
// Beds read as broken ledges, not continuous paint stripes: they fade in and out along the face.
bedShow *= 0.18 + 0.42*smoothstep(0.30,0.62,S8K::fbm(float3(pm.x/420.0, pm.y/420.0, pm.z/160.0), 3));
float blotch = S8K::fbm(pm/260.0, 4)*1.6 - 0.25;           // massive rock: joint-bounded patches, no stripes
strata = lerp(saturate(blotch), strata, bedShow);
thin = lerp(saturate(S8K::fbm(pm/38.0, 3)*1.6 - 0.25), thin, bedShow);
"""


def geology_hlsl(log):
    """HLSL for the peak's rock units, generated from research/geology_units.json.

    Every unit, altitude, dip and colour there is flagged sourced or estimated; this only draws them.
    Units are bands on a dipping plane through the summit. The plane's offset is capped (20 degrees,
    fading beyond 3 km) because real units do not continue as flat sheets across the whole square;
    the bedding texture itself keeps the full dip angle."""
    import json, math
    g = json.load(open(os.path.join(c.UNREAL_DIR, "research", "geology_units.json"), encoding="utf-8"))[c.PEAK]
    summit = c.summit_km()[2] - 60.0   # top of the built terrain
    def v(col):
        r, gg, b = (min(max(float(x), 0.0), 0.55) for x in col)
        m = (r + gg + b) / 3.0
        r, gg, b = (m + (x - m) * 0.6 for x in (r, gg, b))        # the described colours, a little less saturated
        b = min(b, max(r, gg) * 1.03)                             # sunlit rock is never lavender
        r = min(r, gg * 1.14)                                     # nor brick red: iron staining reads as warm brown at this distance
        return "float3(%.3f,%.3f,%.3f)" % (r, gg, b)
    words = (g["base"]["name"] + " " + " ".join(b["name"] for b in g["bands"]) + " " + g.get("summary", "")).lower()
    massive = sum(words.count(w) for w in ("granite", "gneiss", "migmatite", "granodiorite", "diorite"))
    layered = sum(words.count(w) for w in ("limestone", "shale", "slate", "sediment", "marble", "phyllite", "schist", "dolomite", "quartzite", "bedded"))
    bedded = float(g.get("bedded", 0.25 + 0.75 * layered / max(layered + massive, 1)))
    br, tn = math.radians(g["dip"]["towardBearingDeg"]), math.tan(math.radians(min(g["dip"]["deg"], 60.0)))
    L = ["// Rock units from research/geology_units.json (%s confidence)" % g["confidence"],
         "float along = pm.x*%.4f - pm.y*%.4f;" % (math.sin(br), math.cos(br)),
         "float bedTex = pm.z + %.4f*along;" % tn,
         "float bedZ = pm.z + %.4f*3000.0*tanh(along/3000.0) + 650.0*(nLarge-0.47);" % min(tn, 0.36),
         "float bedded = %.2f;" % (bedded * 0.7),
         BEDS_HLSL,
         "float bN = 300.0*(nMid-0.47) + 60.0*(nFine-0.47);",
         "float nearPeak = smoothstep(9000.0, 5500.0, length(pm.xy));   // sourced units belong to this massif, not the whole square",
         "// base: %s" % g["base"]["name"],
         "float3 rock = lerp(%s, %s, smoothstep(0.30,0.72,strata));" % (v(g["base"]["dark"]), v(g["base"]["light"])),
         "rock = lerp(rock, %s, smoothstep(0.68,0.78,thin) * lerp(0.30, 0.12, pw));" % v(g["base"]["light"])]
    sh = g.get("sheets") or {}
    def sheets():
        if not sh.get("present"):
            return []
        lim = "" if sh.get("belowM", 0) >= summit - 5 else " * smoothstep(%.1f,%.1f,bedZ)" % (sh["belowM"] + 250.0, sh["belowM"] - 150.0)
        return ["// pale sheets: %s" % sh.get("rock", ""),
                "float sheetM = smoothstep(0.60,0.68,S8K::fbm(float3(pm.x/2200.0, pm.y/2200.0, bedTex/90.0), 4)) * lerp(1.0, 0.45*smoothstep(0.42, 0.58, 0.5*S8K::fbm(float3(pm.xy/60.0, pm.z/20.0), 4) + 0.5*S8K::fbm(pm/22.0, 3)), pw);   // on the finer ground thin and broken: the rock is known, its place is not",
                "rock = lerp(rock, %s * lerp(0.85,1.10,thin), sheetM * %.2f%s);" % (v(sh["colour"]), min(float(sh.get("strength", 0.5)), 1.0) * 0.85, lim)]
    L += sheets()
    for i, b in enumerate(g["bands"]):
        top = "" if b["zTopM"] >= summit - 5 else " * smoothstep(%.1f,%.1f,bedZ+bN)" % (b["zTopM"] + 45.0, b["zTopM"] - 45.0)
        L += ["// %s (%d to %d m)" % (b["name"], b["zBottomM"], b["zTopM"]),
              "float3 band%d = lerp(%s, %s, strata);" % (i, v(b["dark"]), v(b["light"])),
              "band%d = lerp(band%d, %s * 0.6, smoothstep(0.62,0.72,thin) * 0.45);" % (i, i, v(b["dark"])),
              "rock = lerp(rock, band%d, nearPeak * smoothstep(%.1f,%.1f,bedZ+bN)%s);" % (i, b["zBottomM"] - 45.0, b["zBottomM"] + 45.0, top)]
    log("geology: %s, %d bands, dip %s deg toward %s, bedded %.2f, sheets %s" % (g["base"]["name"], len(g["bands"]), g["dip"]["deg"], g["dip"]["towardBearingDeg"], bedded, bool(sh.get("present"))))
    return "\n".join(L) + "\n"


def snowline_m():
    """Rough altitude below which glaciers show bare ice in the dry season. Design estimate by region."""
    m = c.terrain_meta()
    if c.PEAK == "nanga-parbat":
        return 4800.0
    if m["lon0"] < 78.0:
        return 5200.0
    return 5800.0 if c.PEAK in ("cho-oyu", "shishapangma") else 5500.0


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
    src = os.path.join(c.UNREAL_DIR, "Generated", c.PEAK + "_masks.png")
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", src)
    task.set_editor_property("destination_path", "/Game/Generated")
    task.set_editor_property("destination_name", "T_%s_Masks" % c.PASCAL)
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    tex = unreal.EditorAssetLibrary.load_asset("/Game/Generated/T_%s_Masks" % c.PASCAL)
    assert tex, "mask texture import failed"
    tex.set_editor_property("srgb", False)
    tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
    unreal.EditorAssetLibrary.save_asset("/Game/Generated/T_%s_Masks" % c.PASCAL)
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
    sat = import_texture(log, c.PEAK + "_sat%s.png" % DRY, "T_%s_Sat%s" % (c.PASCAL, DRY), unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP)
    wp = mel.create_material_expression(mat, unreal.MaterialExpressionWorldPosition, -900, 0)
    nrm = mel.create_material_expression(mat, unreal.MaterialExpressionVertexNormalWS, -900, 200)
    cu = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -500, 0)
    cu.set_editor_property("code", TERRAIN_HLSL)
    cu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT4)
    ins = []
    has_gl = os.path.exists(os.path.join(c.UNREAL_DIR, "Generated", c.PEAK + "_glacier.png"))
    has_fine = os.path.exists(os.path.join(c.UNREAL_DIR, "Generated", c.PEAK + "_fine.png"))
    has_patch = os.environ.get("S8K_PATCH") == "1"            # quality test only
    has_real = has_patch and os.environ.get("S8K_REAL") == "1"
    for nm in ("WorldPos", "N", "Mask", "Sat") + (("Gl",) if has_gl else ()) + (("Fine",) if has_fine else ()) + (("Patch",) if has_patch else ()) + (("PSnow", "WSnow", "WRel") if has_real else ()):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    mega = import_megascans(log)
    for nm in (sorted(mega) if mega else []):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    scan = float(os.environ.get("S8K_ROCKSCAN", "0")) if has_real else 0.0       # photographed rock relief, test only (Tools/rock_scan.py)
    for nm in ("ScanA", "ScanB") if scan > 0 else ():
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    cu.set_editor_property("inputs", ins)
    code = TERRAIN_HLSL.replace("#if S8K_MEGASCANS", "#if S8K_MEGASCANS" if mega else "#if 0")
    code = code.replace("//@GEOLOGY@\n", "" if c.PEAK == "everest" else geology_hlsl(log))
    cu.set_editor_property("code", "#define S8K_REAL %d\n#define S8K_ALL %s\n" % (has_real, "1.0" if has_real else "pw") + "#define S8K_DETAIL %d\n#define S8K_DETAIL_AMOUNT %.2f\n" % (has_real and float(os.environ.get("S8K_DETAIL", "0")) > 0, float(os.environ.get("S8K_DETAIL", "0"))) + "#define S8K_ROCKSCAN %d\n#define S8K_ROCKSCAN_AMOUNT %.2f\n" % (scan > 0, scan) + "#define S8K_PATCH %d\n#define S8K_EDGE %.4f\n" % (has_patch, float(os.environ.get("S8K_EDGE", "0.015"))) + "#define S8K_EVEREST %d\n#define S8K_MEGASCANS %d\n#define S8K_GLACIER %d\n#define S8K_FINE %d\n#define S8K_VEG %d\n#define S8K_SNOWLINE %.1f\n" % (
        1 if c.PEAK == "everest" else 0, 1 if mega else 0, 1 if has_gl else 0, 1 if has_fine else 0, 0 if (c.terrain_meta()["lon0"] < 78.0 and c.PEAK != "nanga-parbat") else 1, snowline_m()) + code)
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
    for i, nm in enumerate(("ScanA", "ScanB") if scan > 0 else ()):
        to = mel.create_material_expression(mat, unreal.MaterialExpressionTextureObject, -1100, 1900 + 180 * i)
        to.set_editor_property("texture", import_texture(log, "rock_scan_%s.png" % nm[-1].lower(), "T_Rock" + nm, unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP))
        to.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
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
    if has_gl:
        # Glacier outlines (OpenStreetMap contributors, ODbL), rasterised by Tools/glaciers.py
        gt = import_texture(log, c.PEAK + "_glacier.png", "T_%s_Glacier" % c.PASCAL, unreal.TextureCompressionSettings.TC_GRAYSCALE)
        gs = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -850, 820)
        gs.set_editor_property("texture", gt)
        gs.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE)
        mel.connect_material_expressions(uv, "", gs, "UVs")
        mel.connect_material_expressions(gs, "RGB", cu, "Gl")
    if has_fine:
        # Snow-edge distance, curvature and full-resolution normal (Tools/fine_maps.py)
        ft = import_texture(log, c.PEAK + "_fine%s.png" % DRY, "T_%s_Fine%s" % (c.PASCAL, DRY), unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP)
        fs = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -850, 990)
        fs.set_editor_property("texture", ft)
        fs.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
        mel.connect_material_expressions(uv, "", fs, "UVs")
        fa = mel.create_material_expression(mat, unreal.MaterialExpressionAppendVector, -650, 990)
        mel.connect_material_expressions(fs, "RGB", fa, "A")
        mel.connect_material_expressions(fs, "A", fa, "B")
        mel.connect_material_expressions(fa, "", cu, "Fine")
    if has_patch:
        pt = import_texture(log, c.PEAK + "_patch.png", "T_%s_Patch" % c.PASCAL, unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP)
        pu = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, -1100, 1160)
        pu.set_editor_property("code", "return saturate((WorldPos.xy + 504000.0) / 1008000.0);"); pu.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT2)
        ci = unreal.CustomInput(); ci.set_editor_property("input_name", "WorldPos"); pu.set_editor_property("inputs", [ci]); mel.connect_material_expressions(wp, "", pu, "WorldPos")
        ps = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -850, 1160)
        ps.set_editor_property("texture", pt); ps.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR); mel.connect_material_expressions(pu, "", ps, "UVs")
        pa = mel.create_material_expression(mat, unreal.MaterialExpressionAppendVector, -650, 1160)
        mel.connect_material_expressions(ps, "RGB", pa, "A"); mel.connect_material_expressions(ps, "A", pa, "B"); mel.connect_material_expressions(pa, "", cu, "Patch")
        for k, (nm, file, at) in enumerate((("PSnow", "_psnow", pu), ("WSnow", "_wsnow", uv), ("WRel", "_wrel", uv)) if has_real else ()):
            rs = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -850, 1330 + 170 * k); rs.set_editor_property("texture", import_texture(log, c.PEAK + file + ".png", "T_%s_%s" % (c.PASCAL, nm), unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP))
            rs.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR); mel.connect_material_expressions(at, "", rs, "UVs")
            ra = mel.create_material_expression(mat, unreal.MaterialExpressionAppendVector, -650, 1330 + 170 * k)
            mel.connect_material_expressions(rs, "RGB", ra, "A"); mel.connect_material_expressions(rs, "A", ra, "B"); mel.connect_material_expressions(ra, "", cu, nm)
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
    if os.environ.get("S8K_GROUND_ONLY"):                      # quality test: a new ground material on every ground of a test copy, light and sky untouched
        assert os.environ.get("S8K_MAP") and os.environ.get("S8K_MAT"), "only for a test copy with a material of its own"
        for a in [x for x in eas.get_all_level_actors() if isinstance(x, unreal.Landscape)]:
            a.set_editor_property("landscape_material", mat); log("material on " + a.get_actor_label())
        assert les.save_current_level(), "save failed"
        return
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
    lc.set_mobility(unreal.ComponentMobility.MOVABLE)       # or it cannot turn while the viewer runs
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
    sc.set_editor_property("intensity", 1.5)             # a little more sky fill than physical: shadowed snow and rock keep detail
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
    for prop, val in (("color_contrast", unreal.Vector4(1.04, 1.04, 1.04, 1.0)),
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
