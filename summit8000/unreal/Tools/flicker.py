"""Frame-to-frame flicker of a rendered plate. Usage: flicker.py <folder> [...]
Second difference |a - 2b + c| cancels steady camera motion, so what is left is mostly noise and boiling.
Lower is steadier. 'sharp' is mean edge strength, to show whether a denoiser won by blurring."""
import glob, sys
import numpy as np
from PIL import Image
for d in sys.argv[1:]:
    f = sorted(glob.glob(d + "/*_fly.*.png"))[8:32]
    a = np.stack([np.asarray(Image.open(p).convert("L").resize((960, 540), Image.BOX), np.float32) for p in f])
    fl = np.abs(a[:-2] - 2 * a[1:-1] + a[2:])
    gy, gx = np.gradient(a[len(a) // 2])
    print("%-22s sky %.2f  mountain %.2f  sharp %.2f  (%d frames)" % (d.split("/")[-1], fl[:, :90].mean(), fl[:, 200:].mean(), np.hypot(gx, gy)[200:].mean(), len(f)))
