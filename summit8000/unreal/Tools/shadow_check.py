"""Which ground is right? Real shadows in a winter Sentinel-2 picture against the shadows each ground would cast.
shadow_check.py <peak> <scene id, e.g. S2A_43SFV_20231228_0_L2A> <km east> <km north> <half width km> <out.jpg> [name=heights.f32 ...]
Always compares the first filling, the repaired ground and plain Copernicus 30 m. Red outline: edge of sun and shadow by that ground. Loads one band (about 260 MB) and deletes it unless S8K_KEEP=1.
Ids: Earth Search, collection sentinel-2-l2a, late November to January. Credit: "Contains modified Copernicus Sentinel data <year>". Sun place from the scene's own record.
Limit: the picture itself was straightened with a coarse ground, so edges on steep walls may be some 15 m out; differences in height under about 20 m cannot be judged."""
import json, math, os, sys
import cv2, numpy as np, requests, scipy.ndimage as nd
from PIL import Image
Image.MAX_IMAGE_PIXELS = None; P, ID, E0, N0, R, OUT = sys.argv[1:7]; E0, N0, R = float(E0) * 1000, float(N0) * 1000, float(R) * 1000; U = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..") + "/"; G = U + "Generated/"; n, c = 4033, 2016
src = open(U + "Tools/satellite_auto.py", encoding="utf-8").read(); i = src.index("def utm_forward"); exec(src[i:src.index("def in_ring")])
J = json.load(open(U + "../terrain/unreal/%s_unreal.json" % P)); s = J["extentKm"] * 1000 / (n - 1); rd = lambda p: np.fromfile(p, "<f4").reshape(n, n)
it = requests.get("https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/" + ID, timeout=90).json(); pr = it["properties"]; az, el = pr["view:sun_azimuth"], pr["view:sun_elevation"]; zone = int(ID.split("_")[1][:2]); f = G + "shadow_%s.tif" % ID
if not os.path.exists(f):
    with requests.get(it["assets"]["red"]["href"], stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(f + ".part", "wb") as o:
            for ch in r.iter_content(1 << 20): o.write(ch)
    os.replace(f + ".part", f)
w = (slice(int(c - (N0 + R) / s), int(c - (N0 - R) / s)), slice(int(c + (E0 - R) / s), int(c + (E0 + R) / s))); y, x = np.mgrid[w]; lat = J["lat0"] - (y - c) * s / 110950.0; lon = J["lon0"] + (x - c) * s / (math.cos(math.radians(J["lat0"])) * 111320.0)
im = Image.open(f); px = im.tag_v2[33550][0]; e0, n0 = im.tag_v2[33922][3], im.tag_v2[33922][4]; e, nn = utm_forward(lat, lon, zone * 6 - 183); co, ro = (e - e0) / px - .5, (n0 - nn) / px - .5; c0, r0 = int(co.min()) - 2, int(ro.min()) - 2
red = nd.map_coordinates(np.asarray(im.crop((c0, r0, int(co.max()) + 3, int(ro.max()) + 3)), np.float32), [ro - r0, co - c0], order=1) / 1e4; im.close()
if os.environ.get("S8K_KEEP") != "1": os.remove(f)
g = np.load(G + "gapcheck/%s.npz" % P); V = {"first filling": rd(G + P + "_4033.f32"), "repaired": rd(G + P + "_4033_gap.f32"), "Copernicus": g["base"]}
for a in sys.argv[7:]: k, p = a.split("=", 1); V[k] = rd(p)
dx, dy = math.sin(math.radians(az)), -math.cos(math.radians(az)); I, K = np.meshgrid(np.arange(n, dtype=np.float32), np.arange(n, dtype=np.float32)); I, K = I[w], K[w]; dark, sure = red < .30, (red < .24) | (red > .45); tiles = []
print("%s: sun from %.1f, %.1f degrees high; %.0f%% of the window clearly light or dark" % (ID, az, el, 100 * sure.mean()))
def panel(t, L=None):
    b = cv2.cvtColor(np.uint8(np.clip(red, 0, 1) ** .5 * 255), cv2.COLOR_GRAY2BGR); k = max(1, round(760 / len(red))); b = cv2.resize(b, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    if L is not None: ct, _ = cv2.findContours(cv2.resize(L.astype(np.uint8), None, fx=k, fy=k, interpolation=cv2.INTER_NEAREST), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE); cv2.drawContours(b, [q for q in ct if len(q) > 30 * k], -1, (0, 0, 255), 2)
    cv2.putText(b, t, (10, 32), 0, .9, (0, 255, 0), 2); tiles.append(b)
panel("satellite " + pr["datetime"][:10])
for t, z in V.items():
    z = z.astype(np.float32); L = np.ones(red.shape, bool); h = z[w]
    for k in range(2, 700): L &= h + k * s * math.tan(math.radians(el)) > cv2.remap(z, I + np.float32(dx * k), K + np.float32(dy * k), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    print("  %-14s shadow in the right place %.0f%%, sun in the right place %.0f%%" % (t, 100 * (~L)[sure & dark].mean(), 100 * L[sure & ~dark].mean())); panel(t, L)
cv2.imwrite(OUT, np.hstack(tiles), [1, 90])
