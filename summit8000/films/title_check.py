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

def film(n, W={"16x9": 640, "9x16": 360}):
    """{shape: (hidden, by its own mountain, by ranges behind, by other ground in front), worst moment, % of the letters}"""
    s = json.load(open(os.path.join(o.HERE, "shots", n + ".json"), encoding="utf-8")); T = Wide(s["peak"]); xy = np.array([float(v) for v in T.t.local(*s["summit"])]); out = {}
    for sh in ("16x9", "9x16"):
        c, _ = m.build(s, sh); p = json.load(open(os.path.join(o.HERE, "shots", f"{n}-{sh}-plan.json"), encoding="utf-8"))
        out[sh] = tuple(round(float(v), 1) for v in np.max([check(c, p, T, xy, t, W[sh])[0][:4] for t in np.linspace(p["title"]["start"] + .5, p["title"]["end"] - 1, 4)], 0))
    return out

if __name__ == "__main__":
    for n in sys.argv[1:]: print(n, "hidden / own mountain / ranges behind / ground in front, %:", film(n))
