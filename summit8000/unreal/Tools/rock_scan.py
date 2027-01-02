"""Pack free photographed rock surfaces for the terrain material: Generated/rock_scan_<a|b>.png
R, G slope of the relief across and down the picture (0.5 = flat, full scale +-2), B shade in the cracks, A height. Slopes stay true when the surface is used enlarged.
Sources (Poly Haven, CC0, not in git): SourceData/polyhaven/SOURCES.md. ILLUSTRATIVE on our mountains: this is not their own rock."""
import cv2, numpy as np, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
for key, name, depth in (("a", "marble_cliff_06", 0.20), ("b", "marble_cliff_05", 0.22)):      # depth: full height range as a share of the picture's width, judged by eye
    h = cv2.imread("SourceData/polyhaven/%s_disp_4k.png" % name, -1).astype(np.float32) / 65535; ao = cv2.imread("SourceData/polyhaven/%s_ao_4k.jpg" % name, 0).astype(np.float32) / 255
    h, ao = [cv2.resize(x, (2048, 2048), interpolation=cv2.INTER_AREA) for x in (h, ao)]
    gx, gy = [(np.roll(h, -1, k) - np.roll(h, 1, k)) * 1024 * depth for k in (1, 0)]
    e = lambda x: np.clip(x * 255 + 0.5, 0, 255).astype(np.uint8); z = (h - h.mean()) / h.std()
    cv2.imwrite("Generated/rock_scan_%s.png" % key, cv2.merge([e(ao), e(gy / 4 + 0.5), e(gx / 4 + 0.5), e(z / 6 + 0.5)]))
    for w in (2048, 512, 128): s = [cv2.resize(x, (w, w), interpolation=cv2.INTER_AREA) for x in (gx, gy)]; print(name, w, "slope rms %.2f" % np.sqrt((s[0]**2 + s[1]**2).mean()), "shade mean %.3f" % ao.mean())
