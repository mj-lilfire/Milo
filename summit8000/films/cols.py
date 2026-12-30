"""Find the pass between two summits on the terrain: the highest possible low point on any path between them.   from cols import find"""
import heapq, math
import numpy as np
import overlay as o

def top(ter, lat, lon, r=.5):
    x, y = (float(q) for q in ter.local(lat, lon)); g = np.linspace(-r, r, int(r * 130) | 1); X, Y = np.meshgrid(x + g, y + g); Z = ter.at(X, Y); k = np.unravel_index(Z.argmax(), Z.shape); return X[k], Y[k], float(Z[k])

def geo(ter, x, y): return round(ter.lat0 + y / 110.8, 5), round(ter.lon0 + x / (111.32 * math.cos(math.radians(ter.lat0))), 5)

def find(ter, a, b, cell=.03):
    """a, b: (lat, lon) near each summit -> lat, lon, metres of the pass, and the two summit heights"""
    A, B = top(ter, *a), top(ter, *b); pad = 1.5; x0, y0 = min(A[0], B[0]) - pad, min(A[1], B[1]) - pad; nx, ny = int((max(A[0], B[0]) + pad - x0) / cell), int((max(A[1], B[1]) + pad - y0) / cell); X, Y = np.meshgrid(x0 + np.arange(nx) * cell, y0 + np.arange(ny) * cell); Z = ter.at(X, Y)
    s, t = ((int(round((q[1] - y0) / cell)), int(round((q[0] - x0) / cell))) for q in (A, B)); best = np.full(Z.shape, -9.); best[s] = Z[s]; pr = {}; H = [(-Z[s], s)]
    while H:
        v, p = heapq.heappop(H)
        if p == t: break
        if -v < best[p]: continue
        for d in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            q = (p[0] + d[0], p[1] + d[1])
            if 0 <= q[0] < ny and 0 <= q[1] < nx:
                w = min(-v, Z[q])
                if w > best[q]: best[q] = w; pr[q] = p; heapq.heappush(H, (-w, q))
    p, low = t, (9., t)
    while p != s: low = min(low, (Z[p], p)); p = pr[p]
    i, j = low[1]; return (*geo(ter, X[i, j], Y[i, j]), round(low[0] * 1000), round(A[2] * 1000), round(B[2] * 1000))
