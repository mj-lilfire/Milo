"""What hides the title: its own mountain, or other ground?   python title_check.py FILM ...

The detailed ground stops 16 km from a summit, but the PC scene shows ranges out to 150 km. This check has them too (terrain/ring), so it sees a far range
standing in front of the letters, which no other check here does. Own mountain: within 5 km of the summit. Rule: at most 35% hidden, and nothing by other mountains."""
import json, lzma, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
import overlay as o, make_camera as m

class Wide:
    """the detailed square with the 150 km ring round it, as the PC scene has it"""
    def __init__(s,peak): s.t=o.Terrain(peak); s.n = 601; d = np.frombuffer(lzma.decompress(open(os.path.join(o.ROOT, 'terrain', 'ring', peak + '.xz'), 'rb').read()), '<i2').reshape(601, 601); s.z = (np.cumsum(np.cumsum(d.astype(np.int32), 1), 0) * 8 - 2500) / 1000
    def at(s,x,y):
        a=s.t.at(x,y); c,r=(x+150)/300*(s.n-1),(150-y)/300*(s.n-1); ok=(c>=0)&(r>=0)&(c<s.n-1)&(r<s.n-1); c,r=np.where(ok,c,0),np.where(ok,r,0); j,i=c.astype(int),r.astype(int); u,v=r-i,c-j; z=s.z; b=(z[i,j]*(1-v)+z[i,j+1]*v)*(1-u)+(z[i+1,j]*(1-v)+z[i+1,j+1]*v)*u; return np.where(a>-5,a,np.where(ok,b,-9.))
D=np.concatenate([np.arange(.4,40,.02),np.arange(40,160,.12)])
def first(c,T,n=900):
    """directions across the frame, and the running highest angle with distance"""
    co=[c.fw+c.rt*(u*c.W/2/c.f)+c.up*(v*c.H/2/c.f) for u in(-1,1) for v in(-1,1)]; a0=math.atan2(c.fw[1],c.fw[0]); off=[(math.atan2(v[1],v[0])-a0+math.pi)%(2*math.pi)-math.pi for v in co]; az=a0+np.linspace(min(off)*1.02,max(off)*1.02,n); z=T.at(c.p[0]+np.cos(az)[:,None]*D,c.p[1]+np.sin(az)[:,None]*D); e=np.where(z>-5,np.arctan2(z-c.p[2],D),-1.5); return az,np.maximum.accumulate(e,1)
def glyphs(k,W,H):
    st=o.TITLE[k.get('style') or o.LETTERING]; tr=k.get('tracking',st['tr']); ax={q:st[q] for q in('wght','wdth') if q in st}; f=o.font(400,file=st['file'],**ax); im=Image.new('L',(W,H)); d=ImageDraw.Draw(im); size=400*k['width']*W/(sum(d.textlength(q,font=f) for q in k['text'])+tr*400*(len(k['text'])-1)); o.tracked(d,(k.get('x',.5)*W,k['foot']*H),k['text'],o.font(size,file=st['file'],**ax),tr,255,'m'); return np.asarray(im)>127
def check(c0,p,T,summit,sec,W):
    H=round(W*c0['height']/c0['width']); c=o.Camera(c0['frames'][int(sec*24)],c0.get('space','local'),W,H); g=glyphs(p['title'],W,H); az,m=first(c,T); y,x=np.nonzero(g); v=c.fw+((x+.5-W/2)/c.f)[:,None]*c.rt+((H/2-y-.5)/c.f)[:,None]*c.up; a=(np.arctan2(v[:,1],v[:,0])-az[0]+math.pi)%(2*math.pi)-math.pi; e=np.arctan2(v[:,2],np.hypot(v[:,0],v[:,1])); i=np.clip(np.round(a/(az[1]-az[0])).astype(int),0,len(az)-1); hid=m[i,-1]>e; k=np.array([np.searchsorted(m[q],w) if h else 0 for q,w,h in zip(i,e,hid)]); d=D[np.minimum(k,len(D)-1)]; px,py=c.p[0]+np.cos(az[i])*d,c.p[1]+np.sin(az[i])*d; far=np.hypot(px-summit[0],py-summit[1]); ds=np.hypot(*(c.p[:2]-summit)); own=hid&(far<5); back=hid&~own&(d>ds); front=hid&~own&(d<=ds); top=y<y.min()+(y.max()-y.min())/2; return [100*q.mean() for q in(hid,own,back,front)]+[100*(back|front)[~top].mean()],(g,H,c,az,m)

# the part of a letter that tells it from another one: left, top, right, bottom as shares of its box, and how much of that part may be hidden. L without its foot is an I, E an F, R a P, G a C, U two bars
TELLS = {"L": (.34, .78, 1, 1, .3), "E": (.34, .78, 1, 1, .3), "R": (.5, .6, 1, 1, .45), "Q": (.5, .72, 1, 1, .4), "G": (.5, .48, 1, 1, .45), "U": (.22, .8, .78, 1, .5), "B": (.2, .55, 1, 1, .5), "D": (.2, .78, 1, 1, .6), "J": (0, .7, .7, 1, .4)}

def letters(k, masks, W, H):
    """for each letter of title k: (letter with its place in the word, [is it misread in each mask]). A mask is a W x H picture of the hidden pixels. Misread = its telling part is hidden, or more than half of it"""
    st = o.TITLE[k.get("style") or o.LETTERING]; tr = k.get("tracking", st["tr"]); f = o.font(400, file=st["file"]); w = [f.getlength(q) for q in k["text"]]; tot = sum(w) + tr * 400 * (len(w) - 1); s = k["width"] * W / tot; F = o.font(400 * s, file=st["file"]); x = k.get("x", .5) * W - k["width"] * W / 2; out = []
    for n, (c, a) in enumerate(zip(k["text"], w)):
        im = Image.new("L", (W, H)); ImageDraw.Draw(im).text((x, k["foot"] * H), c, font=F, fill=255, anchor="ls"); x += (a + tr * 400) * s; yy, xx = np.nonzero(np.asarray(im) > 127)
        if not len(yy): continue
        z = np.zeros(len(yy), bool)
        if c in TELLS: q = TELLS[c]; x0, y0, dx, dy = xx.min(), yy.min(), np.ptp(xx) + 1, np.ptp(yy) + 1; z = (xx >= x0 + q[0] * dx) & (xx <= x0 + q[2] * dx) & (yy >= y0 + q[1] * dy) & (yy <= y0 + q[3] * dy)
        out.append((f"{c}{n + 1}", [bool(h[yy, xx].mean() > .5 or (z.any() and h[yy[z], xx[z]].mean() > TELLS[c][4])) for h in masks]))
    return out

def misread(k, hidden, W, H):
    """letters of title k that the hidden pixels (a W x H picture of True and False) turn into another letter, or hide more than half: [letter with its place in the word]"""
    return [n for n, b in letters(k, [hidden], W, H) if b[0]]

def ground(c0, T, times, w, h):
    """what the ground covers of the picture at these seconds: [w x h picture of True and False]"""
    out = []
    for t in times:
        c = o.Camera(c0["frames"][int(t * 24)], c0.get("space", "local"), w, h); az, far = first(c, T); x, y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); v = c.fw + ((x - w / 2) / c.f)[..., None] * c.rt + ((h / 2 - y) / c.f)[..., None] * c.up; a = (np.arctan2(v[..., 1], v[..., 0]) - az[0] + math.pi) % (2 * math.pi) - math.pi
        out.append(far[np.clip(np.round(a / (az[1] - az[0])).astype(int), 0, len(az) - 1), -1] > np.arctan2(v[..., 2], np.hypot(v[..., 0], v[..., 1])))
    return out

def clear_times(k):
    """seconds at which the title stands fully drawn, every half second up to the start of its fade; the last three are its last clear second"""
    end = k["end"] - 1.3; return [end - q for q in np.arange(0, end - k["start"] - k["reveal"] + .01, .5)][::-1]

def wrong(k, masks, W, H):
    """letters misread for more than half of the time the title stands, or in its last clear second. In a moving picture a letter may be covered for a moment"""
    return [n for n, b in letters(k, masks, W, H) if np.mean(b) > .5 or np.mean(b[-3:]) > .5 or b[-1]]

def film_misread(n, W={"16x9": 640, "9x16": 360}, shapes=("16x9", "9x16")):
    """{shape: letters of a film's title that read wrongly, see wrong()}"""
    s = json.load(open(os.path.join(o.HERE, "shots", n + ".json"), encoding="utf-8")); T = Wide(s["peak"]); out = {}
    for sh in shapes: c0, _ = m.build(s, sh); k = json.load(open(os.path.join(o.HERE, "shots", f"{n}-{sh}-plan.json"), encoding="utf-8"))["title"]; w, h = W[sh], round(W[sh] * c0["height"] / c0["width"]); out[sh] = wrong(k, ground(c0, T, clear_times(k), w, h), w, h)
    return out

def film(n, W={"16x9": 640, "9x16": 360}):
    """{shape: (hidden, by its own mountain, by ranges behind, by other ground in front), worst moment, % of the letters}"""
    s = json.load(open(os.path.join(o.HERE, "shots", n + ".json"), encoding="utf-8")); T = Wide(s["peak"]); xy = np.array([float(v) for v in T.t.local(*s["summit"])]); out = {}
    for sh in ("16x9", "9x16"):
        c, _ = m.build(s, sh); p = json.load(open(os.path.join(o.HERE, "shots", f"{n}-{sh}-plan.json"), encoding="utf-8"))
        out[sh] = tuple(round(float(v), 1) for v in np.max([check(c, p, T, xy, t, W[sh])[0][:4] for t in np.linspace(p["title"]["start"] + .5, p["title"]["end"] - 1, 4)], 0))
    return out

def cut(n):
    """other summits above 8,000 m that the edge of the picture cuts off while they stand within a third of the width of the subject: [(shape, name, first second, last second)]"""
    P = json.load(open(os.path.join(o.ROOT, "data", "peaks.json"), encoding="utf-8")); P = P if isinstance(P, list) else P["peaks"]
    s = json.load(open(os.path.join(o.HERE, "shots", n + ".json"), encoding="utf-8")); T = Wide(s["peak"]); own = np.array([*(float(v) for v in T.t.local(*s["summit"])), s["summit_m"] / 1000]); out = []
    for sh, W, H in (("16x9", 1600, 900), ("9x16", 900, 1600)):
        c, _ = m.build(s, sh)
        for p in P:
            if p["id"] == s["peak"] or p["elevationM"] < 8000 or not p.get("summit"): continue
            x, y = (float(v) for v in T.t.local(p["summit"]["lat"], p["summit"]["lon"])); far = math.hypot(x, y); top = np.array([x, y, p["elevationM"] / 1000 - far ** 2 / 12742]); bad = []
            if far > 150: continue
            for t in np.arange(0, len(c["frames"]) / c["fps"] - .01, .5):
                k = o.Camera(c["frames"][int(t * c["fps"])], c["space"], W, H); u, v, ok = k.project(np.array([top, own]))
                if not ok[0] or abs(u[0] - u[1]) > W / 3 or (0 < u[0] < W and 0 < v[0] < H): continue
                w = top - k.p; L = float(np.hypot(*w[:2])); d = np.arange(.5, L - 1.2, .06)          # hidden behind nearer ground: nothing of its top would show anyway
                if (T.at(k.p[0] + w[0] / L * d, k.p[1] + w[1] / L * d) < k.p[2] + (w[2] + .03) * d / L).all(): bad.append(float(t))
            if bad: out.append((sh, p["name"], bad[0], bad[-1]))
    return out

if __name__ == "__main__":
    for n in sys.argv[1:]: print(n, "hidden / own mountain / ranges behind / ground in front, %:", film(n))
