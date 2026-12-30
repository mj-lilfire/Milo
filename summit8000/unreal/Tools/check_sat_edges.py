"""Find satellite maps whose edge pixels were repeated because the scene ended inside the square.
Usage: check_sat_edges.py [peak ...]    Prints the width in metres of any smeared strip on each side."""
import glob, json, os, sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
G = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Generated")
for f in sorted(glob.glob(G + "/*_sat.png")):
    p = os.path.basename(f)[:-8]
    if sys.argv[1:] and p not in sys.argv[1:]: continue
    a = np.asarray(Image.open(f)); m = json.load(open(G + "/../../terrain/unreal/%s_unreal.json" % p))["extentKm"] * 1000 / a.shape[1]
    out = {}
    for side, v in (("west", a), ("east", a[:, ::-1]), ("north", a.transpose(1, 0, 2)), ("south", a[::-1].transpose(1, 0, 2))):
        same = (np.abs(v[:, 1:600].astype(np.int16) - v[:, :599]).max((0, 2)) == 0); n = int(np.argmin(same)) if not same.all() else 599
        flat = float((v[:, :40].reshape(-1, v.shape[2]).std(0) < 1).all())
        if n > 2 or flat: out[side] = "%.0f m%s" % (n * m, " (blank)" if flat else "")
    print("%-15s %s" % (p, out or "ok"))
