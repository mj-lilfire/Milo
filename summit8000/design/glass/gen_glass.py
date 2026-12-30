# Summit 8000 glass redesign boards. Same file conventions as ../canvas/gen.py (page() copied from it).
# Writes project/Glass *.dc.html, tokens.css and canvas-add.json. Reads measure.json (from measure.py) if present.
import json, math, os, random
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'project'); os.makedirs(OUT, exist_ok=True)
BG='#0A0D10'; TX='#E8EDF2'; CY='#7FD6FF'
STORM='/_blob/505b58d2579f8091f477b2435cbd956d'   # Everest above a cloud layer, from the west, cool light
HERO='/_blob/86bb611194cf16e5abc6859e339ee849'    # low evening light, looking east
FONT='<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">'
def page(title,body,w=1920,h=1080):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
body{{margin:0;font-family:Inter,system-ui,sans-serif}}
a{{color:{CY}}}a:hover{{color:#fff}}
button{{font:inherit;cursor:pointer}}
.t{{border-collapse:separate;border-spacing:0;overflow:clip;width:100%}}
.t tbody tr:last-child td,.t tbody tr:last-child th{{border-bottom:0}}
</style>
</helmet>
<div style="width: {w}px; height: {h}px; box-sizing: border-box; position: relative; overflow: hidden; background: {BG}; color: {TX}; font-size: 15px; line-height: 1.4">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
H='font-family: Space Grotesk, Inter, sans-serif'
M='font-family: JetBrains Mono, ui-monospace, monospace'

# ---------------------------------------------------------------- tokens (revision 2: shell and wells)
# A panel is a light frosted SHELL (no text on it, ever) holding dark WELLS (all text). The well tint is the
# legibility guarantee and is the same in every mode; nothing depends on the browser dimming the scene.
INK=(10,14,20)
T1='#F4F7FA'; T2='#CDD6DF'; T3='#AEBAC7'
AM='#FFA23A'; AMINK='#1A1206'; ALERT='#FF8E73'
SEL='rgba(232,237,242,0.94)'; SELINK='#0B1017'      # selection is always light: one rule for tabs, chips, segments
HAIR='rgba(255,255,255,0.10)'; HAIR2='rgba(255,255,255,0.18)'; FILL='rgba(255,255,255,0.07)'
CTRL='rgba(255,255,255,0.50)'   # control outline, 3:1 or more on a well
SHELL_A=0.28; SHELL_LITE=0.62; SOLID='#0E131B'
SHELL_F='blur(44px) saturate(170%)'
WELL={'thin':0.542,'regular':0.667,'thick':0.806}      # nominal alpha of the well itself
PLATE_A=0.88
R_S=10; R_M=18; PILL=999                            # the whole radius scale
def rgba(c,a): return f'rgba({c[0]},{c[1]},{c[2]},{a:.3f})' if round(a,2)!=a else f'rgba({c[0]},{c[1]},{c[2]},{a:.2f})'
def eff(w,shell=SHELL_A): return 1-(1-WELL[w])*(1-shell)   # tint actually behind the text: well over shell
def sheen(r): return f'<div aria-hidden="true" style="position: absolute; left: 0; top: 0; right: 0; height: 46%; border-radius: {r}px {r}px 0 0; background: linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0) 100%); pointer-events: none"></div>'
EDGE='border: 1px solid rgba(255,255,255,0.26); box-shadow: inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -1px 0 rgba(0,0,0,0.30), 0 0 0 1px rgba(0,0,0,0.42), 0 2px 4px rgba(0,0,0,0.28), 0 18px 44px rgba(0,0,0,0.34)'
def shellcss(mode='full',r=R_M):
    if mode=='full': bg=f'background: {rgba(INK,SHELL_A)}; backdrop-filter: {SHELL_F}; -webkit-backdrop-filter: {SHELL_F}'
    elif mode=='lite': bg=f'background: {rgba(INK,SHELL_LITE)}'
    else: bg=f'background: {SOLID}'
    return f'{bg}; {EDGE}; border-radius: {r}px; box-sizing: border-box'
def shell(pos,inner,r=R_M,pad=10,gap=8,mode='full',tag='section',attrs='',extra='',row=False):
    return f'<{tag} {attrs} data-cov="1" style="position: absolute; {pos}; padding: {pad}px; display: flex; flex-direction: {"row" if row else "column"}; gap: {gap}px; {shellcss(mode,r)}; {extra}">{sheen(r)}{inner}</{tag}>'
def well(inner,w='regular',pad='14px 16px',r=R_S,extra='',tag='div',attrs=''):
    return f'<{tag} {attrs} style="position: relative; background: {rgba(INK,WELL[w])}; border-radius: {r}px; padding: {pad}; box-shadow: inset 0 1px 0 rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.10); box-sizing: border-box; {extra}">{inner}</{tag}>'
PLATE=f"background: {rgba(INK,PLATE_A)}; border: 1px solid rgba(255,255,255,0.20); box-shadow: 0 0 0 1px rgba(0,0,0,0.40), 0 2px 8px rgba(0,0,0,0.30); box-sizing: border-box"

# ---- WCAG maths for the token table (tint only, over pure white, no blur)
def lin(c): c/=255; return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
def lum(rgb): return 0.2126*lin(rgb[0])+0.7152*lin(rgb[1])+0.0722*lin(rgb[2])
def hexrgb(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
def over(c,a,b=(255,255,255)): return tuple(a*c[i]+(1-a)*b[i] for i in range(3))
def cr(a,b): la,lb=lum(a),lum(b); return (max(la,lb)+0.05)/(min(la,lb)+0.05)
def ratio_on(token,w): return cr(hexrgb(token),over(INK,PLATE_A if w=='plate' else eff(w)))

# ---------------------------------------------------------------- small parts
def lab(t,c=T2,s=12): return f'<div style="{M}; font-size: {s}px; font-weight: 500; letter-spacing: 0.08em; text-transform: uppercase; color: {c}">{t}</div>'
def sec(t,c=T2,s=12.5): return f'<div style="font-size: {s}px; font-weight: 600; color: {c}">{t}</div>'
def ico(d,s=20,sw=1.8): return f'<svg viewBox="0 0 24 24" width="{s}" height="{s}" fill="none" stroke="currentColor" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex: none; display: block">{d}</svg>'
I_CHEV='<path d="M6 9l6 6 6-6"/>'; I_PLUS='<path d="M12 5v14M5 12h14"/>'; I_MINUS='<path d="M5 12h14"/>'
I_NORTH='<path d="M12 3l5 16-5-4-5 4z"/>'; I_TARGET='<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'
I_CHECK='<path d="M5 12.5l4.5 4.5L19 7.5"/>'; I_INFO='<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'
I_PLAY='<path d="M8 5l11 7-11 7z" fill="currentColor"/>'; I_PREV='<path d="M17 6l-8 6 8 6zM7 6v12"/>'; I_NEXT='<path d="M7 6l8 6-8 6zM17 6v12"/>'
I_MORE='<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'
GRAIN='<svg aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 100%; height: 100%; opacity: 0.16; mix-blend-mode: overlay; pointer-events: none"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#grain)"/></svg>'
def img(src,alt,left=0,top=0,w=1920,flt='saturate(0.9) contrast(0.96)'):
    f=f'; filter: {flt}' if flt else ''
    return f'<img src="{src}" alt="{alt}" style="position: absolute; left: {left}px; top: {top}px; width: {w}px; height: {round(w*9/16)}px; max-width: none; display: block{f}">'
def atmos(W=1920,Hh=1080,top=True):
    # air between the camera and the mountain: cool haze low down, a soft vignette, fine grain. Decoration only.
    t=f'<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: {W}px; height: 220px; background: linear-gradient(180deg, rgba(8,11,16,0.46) 0%, rgba(8,11,16,0) 100%)"></div>' if top else ''
    return f'''<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: {W}px; height: {Hh}px; background: linear-gradient(0deg, rgba(150,172,204,0.34) 0%, rgba(150,172,204,0.10) 34%, rgba(150,172,204,0) 60%)"></div>
<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: {W}px; height: {Hh}px; background: radial-gradient(ellipse at 50% 42%, rgba(6,9,14,0) 46%, rgba(6,9,14,0.42) 100%)"></div>{t}
<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: {W}px; height: {Hh}px">{GRAIN}</div>'''
ALT_STORM='Rendered view of Everest, Lhotse and Nuptse above a cloud layer, seen from the west'
ALT_HERO='Rendered view east to Everest, Lhotse and Nuptse in low evening light'
TABS=['Live','Hazards','Weather','3D view','Plan','Replay']
def seltab(t,h=44,px=18,fs=14,tag='a',attrs='href="#" aria-current="page"'):
    return f'<{tag} {attrs} style="display: flex; align-items: center; justify-content: center; height: {h}px; padding: 0 {px}px; border: 0; border-radius: {PILL}px; text-decoration: none; font-size: {fs}px; font-weight: 600; color: {SELINK}; background: {SEL}; box-shadow: inset 0 1px 0 rgba(255,255,255,0.85), 0 1px 3px rgba(0,0,0,0.45); white-space: nowrap; box-sizing: border-box">{t}</{tag}>'
def offtab(t,h=44,px=18,fs=14,tag='a',attrs='href="#"'):
    return f'<{tag} {attrs} style="display: flex; align-items: center; justify-content: center; height: {h}px; padding: 0 {px}px; border: 0; background: transparent; border-radius: {PILL}px; text-decoration: none; font-size: {fs}px; font-weight: 500; color: {T1}; white-space: nowrap; box-sizing: border-box">{t}</{tag}>'
def navpill(active,pos='left: 50%; top: 20px; transform: translateX(-50%)',mode='full',h=44,px=18):
    t=''.join(seltab(n,h,px) if n==active else offtab(n,h,px) for n in TABS)
    return shell(pos,well(t,'thin','0',PILL,'display: flex; gap: 2px'),PILL,6,0,mode,'nav','aria-label="Views"')
def vr(h=22): return f'<span style="width: 1px; height: {h}px; background: {HAIR2}; flex: none"></span>'
def brand(route='Everest · South Col route',pos='left: 24px; top: 20px',mode='full'):
    return shell(pos,well(f'''<span style="{H}; font-weight: 700; font-size: 15px; letter-spacing: 0.14em; white-space: nowrap; color: {T1}">SUMMIT 8000</span>{vr()}
<button style="height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 4px; background: transparent; border: 0; border-radius: {PILL}px; color: {T1}; font-size: 14px; font-weight: 500; white-space: nowrap">{route}{ico(I_CHEV,16)}</button>''','thin','0 6px 0 20px',PILL,'display: flex; align-items: center; gap: 12px; height: 44px'),PILL,6,0,mode,'div')
def safety(t,s=12):
    # flat label: a dot and capitals. No outline, so it never makes a pill inside a pill. Thick well or plate only.
    return f'<span style="display: inline-flex; align-items: center; gap: 8px; {M}; font-size: {s}px; font-weight: 500; letter-spacing: 0.08em; text-transform: uppercase; color: {AM}; white-space: nowrap"><span style="width: 7px; height: 7px; border-radius: 4px; background: {AM}; flex: none"></span>{t}</span>'
def status(chip='Sample data',clock='06:48 NPT',cl='Scenario clock',pos='right: 24px; top: 20px',mode='full'):
    return shell(pos,well(f'''<span title="Synthetic values for rehearsal and demonstration; not observations.">{safety(chip)}</span>{vr()}
<span style="display: flex; flex-direction: column; gap: 0"><span style="font-size: 12px; font-weight: 500; color: {T2}; white-space: nowrap">{cl}</span><span style="{M}; font-size: 14px; font-weight: 500; color: {T1}; white-space: nowrap">{clock}</span></span>''','thick','0 20px',PILL,'display: flex; align-items: center; gap: 14px; height: 44px'),PILL,6,0,mode,'div')
def plate(x,y,name,alt='',anchor='l',extra=''):
    tr={'l':'','r':'transform: translateX(-100%); ','c':'transform: translateX(-50%); '}[anchor]
    a=f'<span style="{M}; font-size: 12px; font-weight: 500; color: {T2}">{alt}</span>' if alt else ''
    return f'<div data-cov="1" style="position: absolute; left: {x}px; top: {y}px; {tr}display: flex; align-items: baseline; gap: 8px; padding: 5px 10px; border-radius: {R_S}px; {PLATE}; white-space: nowrap; {extra}"><span style="font-size: 13px; font-weight: 600; color: {T1}">{name}</span>{a}</div>'
def leader(x0,y0,x1,y1): return f'<path d="M{x0},{y0} L{x1},{y1}" stroke="rgba(8,11,16,0.85)" stroke-width="4" stroke-linecap="round"/><path d="M{x0},{y0} L{x1},{y1}" stroke="{T1}" stroke-width="1.5" stroke-linecap="round"/>'
def chipbtn(t,on=False,icon='',w=None):
    # tint-only control on the terrain. On = light fill with dark text and a tick; off = dark plate.
    ws=f'width: {w}px; justify-content: flex-start; ' if w else ''
    if on: return f'<button aria-pressed="true" data-cov="1" style="{ws}height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 16px 0 12px; border-radius: {PILL}px; border: 1px solid rgba(255,255,255,0.9); background: {SEL}; box-shadow: 0 0 0 1px rgba(0,0,0,0.42), 0 2px 6px rgba(0,0,0,0.30); color: {SELINK}; font-size: 14px; font-weight: 600; white-space: nowrap; box-sizing: border-box">{ico(I_CHECK,16,2.4)}{icon}{t}</button>'
    return f'<button aria-pressed="false" data-cov="1" style="{ws}height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 16px 0 {12 if w else 16}px; border-radius: {PILL}px; border: 1px solid {HAIR2}; background: {rgba(INK,PLATE_A)}; box-shadow: 0 0 0 1px rgba(0,0,0,0.42); color: {T1}; font-size: 14px; font-weight: 500; white-space: nowrap; box-sizing: border-box">{"<span style=&quot;width: 16px; flex: none&quot;></span>".replace("&quot;",chr(34)) if w else ""}{icon}{t}</button>'
def sq(icon,label):
    return f'<button aria-label="{label}" style="width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; background: transparent; border: 0; border-radius: {R_S}px; color: {T1}">{ico(icon)}</button>'
def primary(t,extra=''): return f'<button style="height: 44px; padding: 0 18px; background: {AM}; color: {AMINK}; border: 0; border-radius: {R_S}px; font-weight: 600; font-size: 14px; white-space: nowrap; box-shadow: inset 0 1px 0 rgba(255,255,255,0.35); flex: none; {extra}">{t}</button>'
def ghost(t,extra=''): return f'<button style="height: 44px; padding: 0 14px; background: {FILL}; color: {T1}; border: 1px solid {CTRL}; border-radius: {R_S}px; font-weight: 500; font-size: 14px; white-space: nowrap; box-sizing: border-box; {extra}">{t}</button>'
def caveat(t,c=T2,s=12.5): return f'<div style="display: flex; gap: 8px; align-items: flex-start; font-size: {s}px; line-height: 1.45; color: {c}"><span style="margin-top: 1px; color: {c}">{ico(I_INFO,15,1.8)}</span><span>{t}</span></div>'
def segs(items,on=0,h=44,fs=13.5,px=12):
    return ''.join((seltab(t,h,px,fs,'button','aria-pressed="true"') if i==on else offtab(t,h,px,fs,'button','aria-pressed="false"')).replace('<button','<button data-flex',1).replace('style="','style="flex: 1; ',1) for i,t in enumerate(items))

# ---------------------------------------------------------------- route geometry (verified against both stills)
PTS_STORM={'C1':(0.4719,1.0159),'w1':(0.4773,0.8117),'C2':(0.488,0.656),'l1':(0.5312,0.5635),'C3':(0.5585,0.4217),'l2':(0.5538,0.3436),'C4':(0.4928,0.2658),'s1':(0.4606,0.2528),'Bal':(0.424,0.2257),'s2':(0.3898,0.1642),'SS':(0.3565,0.1433),'Sum':(0.3216,0.1259)}
PTS_HERO={'C1':(0.469,1.053),'w1':(0.4917,0.8874),'C2':(0.5157,0.782),'l1':(0.5801,0.7279),'C3':(0.617,0.5919),'l2':(0.6101,0.5207),'C4':(0.5308,0.4403),'s1':(0.4892,0.4194),'Bal':(0.4422,0.374),'s2':(0.3989,0.2828),'SS':(0.3563,0.2438),'Sum':(0.3121,0.2133)}
ORDER=['C1','w1','C2','l1','C3','l2','C4','s1','Bal','s2','SS','Sum']
def mapper(pts,w=1920,left=0,top=0):
    return lambda k: (round(pts[k][0]*w+left), round(pts[k][1]*w*9/16+top))
def between(f,a,b,t): (xa,ya),(xb,yb)=f(a),f(b); return (round(xa+(xb-xa)*t), round(ya+(yb-ya)*t))
def spline(P,k=0.22):
    # smooth curve through the waypoints (cardinal spline as cubic beziers): no hard elbows
    d=f'M{P[0][0]},{P[0][1]}'
    for i in range(len(P)-1):
        p0=P[max(i-1,0)]; p1=P[i]; p2=P[i+1]; p3=P[min(i+2,len(P)-1)]
        c1=(p1[0]+(p2[0]-p0[0])*k, p1[1]+(p2[1]-p0[1])*k); c2=(p2[0]-(p3[0]-p1[0])*k, p2[1]-(p3[1]-p1[1])*k)
        d+=f' C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]},{p2[1]}'
    return d
def routeline(f,keys=ORDER,color=AM,width=3,dash='',fade=None,mid='rt'):
    d=spline([f(k) for k in keys]); ds=f' stroke-dasharray="{dash}"' if dash else ''
    g=f'<path d="{d}" fill="none" stroke="rgba(8,11,16,0.80)" stroke-width="{width+4}" stroke-linejoin="round" stroke-linecap="round"/><path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"{ds}/>'
    if fade:  # the line fades out before it reaches a panel edge instead of running under it
        y0,y1=fade
        return f'<defs><linearGradient id="{mid}g" gradientUnits="userSpaceOnUse" x1="0" y1="{y0}" x2="0" y2="{y1}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="{mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="4000" height="4000"><rect x="0" y="0" width="4000" height="4000" fill="url(#{mid}g)"/></mask></defs><g mask="url(#{mid})">{g}</g>'
    return g
def campdot(f,k): x,y=f(k); return f'<circle cx="{x}" cy="{y}" r="6" fill="#0A0E14" stroke="{AM}" stroke-width="2.5"/>'
def person(x,y,n,hold=False):
    # people are always cyan circles
    if hold: return f'<circle cx="{x}" cy="{y}" r="11" fill="#0A0E14" stroke="{CY}" stroke-width="2.5"/><text x="{x}" y="{y+4}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" font-weight="500" fill="{CY}">{n}</text>'
    return f'<circle cx="{x}" cy="{y}" r="11.5" fill="{CY}" stroke="#0A0E14" stroke-width="3"/><text x="{x}" y="{y+4}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" font-weight="500" fill="#06202C">{n}</text>'
def secmark(x,y,n,sel=False):
    # route sections are always squares with an S prefix, so they cannot be read as people
    return f'<rect x="{x-15}" y="{y-11}" width="30" height="22" rx="5" fill="{"#E8EDF2" if sel else "#0A0E14"}" stroke="{"#0A0E14" if sel else T1}" stroke-width="1.5"/><text x="{x}" y="{y+4}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" font-weight="500" fill="{SELINK if sel else T1}">S{n}</text>'
def svgwrap(inner,label,W=1920,Hh=1080): return f'<svg viewBox="0 0 {W} {Hh}" role="img" aria-label="{label}" style="position: absolute; left: 0; top: 0; width: {W}px; height: {Hh}px">{inner}</svg>'

# ================================================================ board 2: Live
def band(x0,x1,y0,y1,n,base,amp,seed,spread,top=120):
    random.seed(seed); med=[]; up=[]; lo=[]
    for i in range(n):
        t=i/(n-1); m=base(t)+amp*math.sin(t*9+seed)+random.uniform(-3,3); sp=spread*(0.35+t*1.0)
        med.append(m); up.append(m+sp); lo.append(max(4,m-sp))
    X=lambda i: x0+(x1-x0)*i/(n-1); Y=lambda v: y1-(y1-y0)*min(v,top)/top
    area='M'+' L'.join(f'{X(i):.0f},{Y(up[i]):.0f}' for i in range(n))+' L'+' L'.join(f'{X(i):.0f},{Y(lo[i]):.0f}' for i in reversed(range(n)))+' Z'
    line='M'+' L'.join(f'{X(i):.0f},{Y(med[i]):.0f}' for i in range(n))
    return area,line,Y,med,X,up
wbase=lambda t: 78-52*math.exp(-((t-0.42)/0.16)**2)+18*t
DAYS=['Mon 19','Tue 20','Wed 21','Thu 22','Fri 23']
def windstrip(w,h,now=0.257,note=True):
    ph=h-22  # plot height; the day labels sit under it
    a,l,Y,med,X,up=band(0,w,6,ph-4,60,wbase,5,3,16,104)
    under=[i for i,m in enumerate(med) if m<50]; xa,xb=X(under[0]),X(under[-1])
    xn=round(w*now); yl=Y(50)
    s=f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="Five day summit wind forecast (sample): the median, the spread between four models, and your 50 km/h limit. The hatched stretch is where the median is under your limit; the model spread is still above the limit at both ends of it." style="width: {w}px; height: {h}px; display: block">'
    s+=f'<defs><pattern id="hx" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="7" fill="rgba(244,247,250,0.34)"/></pattern></defs>'
    for v in (25,75,100): s+=f'<line x1="0" x2="{w}" y1="{Y(v):.0f}" y2="{Y(v):.0f}" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>'
    for i in range(1,5): s+=f'<line x1="{w*i/5:.0f}" x2="{w*i/5:.0f}" y1="0" y2="{ph}" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>'
    s+=f'<rect x="{xa:.0f}" y="{yl:.0f}" width="{xb-xa:.0f}" height="{ph-yl:.0f}" fill="url(#hx)"/><path d="M{xa:.0f},{yl:.0f} V{ph} M{xb:.0f},{yl:.0f} V{ph}" stroke="{T2}" stroke-width="1"/>'
    s+=f'<path d="{a}" fill="{T1}" opacity="0.22"/><path d="{l}" fill="none" stroke="{T1}" stroke-width="2"/>'
    s+=f'<line x1="0" x2="{w}" y1="{yl:.0f}" y2="{yl:.0f}" stroke="{T1}" stroke-width="1.5" stroke-dasharray="7 5"/>'
    s+=f'<line x1="{xn}" x2="{xn}" y1="0" y2="{ph}" stroke="{CY}" stroke-width="2"/>'
    s+=f'<text x="4" y="{yl+15:.0f}" font-family="JetBrains Mono, monospace" font-size="12" font-weight="500" fill="{T1}">your limit 50 km/h</text>'
    s+=f'<text x="{xn-7}" y="13" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="12" font-weight="500" fill="{CY}">clock</text>'
    if note:
        tw=418; tx=xb+10
        s+=f'<path d="M{xb:.0f},{ph-12} H{tx}" stroke="{T2}" stroke-width="1"/><rect x="{tx}" y="{ph-23}" width="{tw}" height="21" rx="4" fill="rgba(10,14,20,0.86)" stroke="rgba(255,255,255,0.18)"/>'
        s+=f'<text x="{tx+8}" y="{ph-8}" font-family="Inter, sans-serif" font-size="12.5" font-weight="500" fill="{T1}">Hatched: median only is under 50 km/h. The band still crosses it.</text>'
    for i,dn in enumerate(DAYS): s+=f'<text x="{w*i/5+4:.0f}" y="{h-5}" font-family="JetBrains Mono, monospace" font-size="12" font-weight="500" fill="{T2}">{dn}</text>'
    return s+'</svg>',xa,xb,xn
TEAM=[('1','Lead guide','Above the Balcony','8,610–8,670 m','5 behind to 25 min ahead','median 10 ahead',(38,52),'Est. position ±0.12 km · last fix 06:46',False,False),
      ('2','Climber A','Above the Balcony','8,530–8,590 m','10 behind to 20 min ahead','median 5 ahead',(31,46),'Est. position ±0.12 km · last fix 06:46',False,False),
      ('3','Climber B','Balcony to South Summit','8,450–8,510 m','15 to 60 min behind','median 35 behind',(8,24),'Est. position ±0.15 km · last fix 06:44',False,True),
      ('4','Sherpa support','Camp 4 · reserve oxygen','','holding','',None,'last fix 06:40',True,False),
      ('5','Base camp manager','Camp 2 · radio relay','','holding','',None,'last fix 06:38',True,False)]
def badge(n,hold,s=28):
    if hold: return f'<div style="width: {s}px; height: {s}px; border-radius: {s//2}px; border: 2px solid {CY}; color: {CY}; {M}; font-size: 12px; font-weight: 500; display: flex; align-items: center; justify-content: center; flex: none; box-sizing: border-box">{n}</div>'
    return f'<div style="width: {s}px; height: {s}px; border-radius: {s//2}px; background: {CY}; color: #06202C; {M}; font-size: 12px; font-weight: 500; display: flex; align-items: center; justify-content: center; flex: none">{n}</div>'
def o2bar(r):
    lo,hi=r
    return f'''<div style="display: flex; align-items: center; gap: 10px"><span style="font-size: 12.5px; color: {T2}; white-space: nowrap">O₂ left after climb</span><div style="flex: 1; height: 8px; border-radius: 4px; background: rgba(255,255,255,0.16); position: relative"><div style="position: absolute; left: {lo}%; width: {hi-lo}%; top: 0; height: 8px; border-radius: 4px; background: {T1}"></div></div><span style="{M}; font-size: 12.5px; font-weight: 500; color: {T1}; white-space: nowrap">{lo}–{hi}%</span></div>'''
SELROW=f'box-shadow: inset 3px 0 0 {T1}, inset 0 1px 0 rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.10); '
def member(m,detail=None,pad='9px 14px 9px 12px',w='regular',stack=False):
    n,name,where,alt,dl,med,o2,fix,hold,sel=m
    detail=sel if detail is None else detail
    l2=f'{where} · {fix}' if hold else (where if detail else f'{where} · {med}')
    more=f'<div style="{M}; font-size: 12.5px; font-weight: 500; color: {T1}">{alt} · {med}</div><div style="font-size: 12.5px; color: {T2}">{fix}</div>{o2bar(o2)}' if (detail and o2) else ''
    return well(f'''{badge(n,hold)}
<div style="flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0">
<div style="display: flex; {"flex-direction: column; gap: 2px" if stack else "justify-content: space-between; align-items: baseline; gap: 8px"}"><span style="font-size: 15px; font-weight: 600; color: {T1}; white-space: nowrap">{name}</span><span style="font-size: 13px; font-weight: 500; color: {T1}; white-space: nowrap">{dl}</span></div>
<div style="font-size: 12.5px; color: {T2}">{l2}</div>
{more}</div>''',w,pad,R_S,f'display: flex; gap: 12px; min-height: 44px; {SELROW if sel else ""}')
def holding(ms,pad='9px 14px 9px 12px'):
    r=''.join(f'<div style="display: flex; align-items: center; gap: 12px; min-height: 30px">{badge(m[0],True,24)}<span style="font-size: 13.5px; font-weight: 600; color: {T1}; white-space: nowrap">{m[1]}</span><span style="margin-left: auto; font-size: 12.5px; color: {T2}; white-space: nowrap">{m[2].split(" · ")[0]} · {m[7].replace("last ","")}</span></div>' for m in ms)
    return well(f'<div style="font-size: 12px; font-weight: 600; color: {T2}">Holding · {len(ms)}</div>{r}','regular',pad,R_S,'display: flex; flex-direction: column; gap: 4px')
TH=lambda t,w,al='right',c=T2: f'<th scope="col" style="width: {w}%; text-align: {al}; padding: 0 0 7px; border-bottom: 1px solid {HAIR2}; font-size: 12px; font-weight: 600; color: {c}">{t}</th>'
TURN=[('Lead guide','09:40–10:35','median 10:05','25 to 80 before','median 55 before'),('Climber A','09:50–10:55','median 10:20','5 to 70 before','median 40 before'),('Climber B','10:50–12:10','median 11:25','10 before to 70 after','median 25 after')]
def turntable(rows=TURN):
    td=lambda a,b: f'<td style="text-align: right; padding: 8px 0; border-bottom: 1px solid {HAIR}; vertical-align: top"><div style="{M}; font-size: 12.5px; font-weight: 500; color: {T1}; white-space: nowrap">{a}</div><div style="{M}; font-size: 12px; color: {T2}; white-space: nowrap">{b}</div></td>'
    r=''.join(f'<tr><th scope="row" style="text-align: left; padding: 8px 0; border-bottom: 1px solid {HAIR}; font-size: 13.5px; font-weight: 500; color: {T1}; vertical-align: top; white-space: nowrap">{n}</th>{td(a,ar)}{td(m,mr)}</tr>' for n,a,ar,m,mr in rows)
    return f'<table class="t"><caption style="text-align: left; padding-bottom: 8px; font-size: 12.5px; font-weight: 600; color: {T2}">Projected arrival at the summit, against the turnaround</caption><thead><tr>{TH("Member",22,"left")}{TH("Arrival, range",27)}{TH("Margin in min, range",51)}</tr></thead><tbody>{r}</tbody></table>'
def live_board():
    f=mapper(PTS_STORM)
    px={k:f(k) for k in ORDER}
    c1=between(f,'s2','SS',0.4); c2=between(f,'s2','SS',0.02); c3=between(f,'Bal','s2',0.5); c4=f('C4'); c5=f('C2')
    L=[('Sum',(px['Sum'][0]-22,px['Sum'][1]-22),'r','Summit','8,849 m'),('SS',(px['SS'][0]-34,px['SS'][1]+34),'r','South Summit','8,690–8,750 m'),('Bal',(px['Bal'][0]-36,px['Bal'][1]+38),'r','Balcony','8,382–8,430 m'),
       ('C4',(px['C4'][0]+34,px['C4'][1]-30),'l','Camp 4 · South Col','7,906–8,016 m'),('C3',(px['C3'][0]+34,px['C3'][1]-8),'l','Camp 3','7,162–7,470 m'),('C2',(px['C2'][0]+36,px['C2'][1]-8),'l','Camp 2','6,400–6,500 m')]
    svg=''.join(leader(px[k][0],px[k][1],x+(4 if an=='l' else -4),y+14) for k,(x,y),an,_,_ in L)
    svg+=routeline(f,fade=(724,772))+''.join(campdot(f,k) for k in ['C3','Bal','SS','Sum'])
    svg+=f'<circle cx="{c3[0]}" cy="{c3[1]}" r="24" fill="rgba(127,214,255,0.14)" stroke="{CY}" stroke-width="1.5" stroke-dasharray="4 4"/>'
    svg+=person(c5[0],c5[1],'5',True)+person(c4[0],c4[1],'4',True)+person(*c3,'3')+person(*c2,'2')+person(*c1,'1')
    labels=''.join(plate(x,y,nm,al,an) for k,(x,y),an,nm,al in L)
    CW=876
    chart,xa,xb,xn=windstrip(CW,82)
    layers=''.join(chipbtn(t,on) for t,on in [('Route',1),('Tracks',1),('Hazards',0),('Wind',0),('Camps',1)])
    step=lambda t,lbl: f'<button aria-label="{lbl}" style="height: 44px; min-width: 56px; padding: 0 8px; flex: none; background: {FILL}; color: {T1}; border: 1px solid {CTRL}; border-radius: {R_S}px; {M}; font-size: 13px; font-weight: 500; box-sizing: border-box; white-space: nowrap">{t}</button>'
    team=well(f'<div style="display: flex; justify-content: space-between; align-items: baseline">{lab("Team · 5 tracked")}<span style="font-size: 12px; font-weight: 500; color: {T2}">last fix 2 min before clock</span></div><div style="{H}; font-weight: 600; font-size: 21px; color: {T1}">Summit push, day 2</div>','regular','12px 14px',R_S,'display: flex; flex-direction: column; gap: 2px')
    team+=''.join(member(m) for m in TEAM[:3])+holding(TEAM[3:])
    team+=well(caveat('Sample tracker, a fix every 10 min; between fixes, positions are estimated from pace. Waypoints: unverified in the route data.'),'regular','10px 14px')
    right=well(segs(['Turnaround','Forecast','Forecaster','Log · 3'],0,44,13.5,8),'thin','0',PILL,'display: flex; gap: 2px','div','role="group" aria-label="Right panel section"')
    right+=well(f'''{lab('Turnaround · set by expedition leader')}
<div style="display: flex; align-items: baseline; gap: 12px"><span style="{H}; font-weight: 600; font-size: 50px; line-height: 1; color: {T1}">4:12</span><span style="font-size: 15px; color: {T2}">until 11:00 NPT</span></div>
{turntable()}
{caveat('Projected from pace since the last two fixes. The early end of a range is not a guaranteed floor.',T2)}''','thick','16px 16px 14px',R_S,'display: flex; flex-direction: column; gap: 10px')
    right+=well(f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px"><span style="font-size: 12px; font-weight: 600; color: {T2}">Last log entry (sample) · 06:30</span><span style="font-size: 13.5px; color: {T1}; white-space: nowrap">Leader confirms 11:00</span></div>{primary("Add log entry")}','thick','8px 8px 8px 16px',R_S,'display: flex; align-items: center; gap: 12px')
    dock=well(f'''<div style="display: flex; align-items: center; gap: 10px; height: 44px"><div style="display: flex; flex-direction: column; gap: 1px"><span style="font-size: 12.5px; font-weight: 600; color: {T2}; white-space: nowrap">Summit wind, 5 days (sample) · band = spread of 4 models</span>
<span style="{M}; font-size: 13px; font-weight: 500; color: {T1}; white-space: nowrap">at clock: range 28–46 km/h · median 34 · from 285°</span></div>
<span style="flex: 1"></span><div style="display: flex; gap: 6px">{step('−1 h','Clock back one hour')}{step('−10 min','Clock back ten minutes')}{step('+10 min','Clock forward ten minutes')}{step('+1 h','Clock forward one hour')}</div>{vr(28)}
<span style="font-size: 12.5px; font-weight: 600; color: {T2}; white-space: nowrap">Your limit</span><button style="height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 12px; background: {FILL}; color: {T1}; border: 1px solid {CTRL}; border-radius: {R_S}px; {M}; font-size: 13px; font-weight: 500; box-sizing: border-box; white-space: nowrap">50 km/h{ico(I_CHEV,16)}</button></div>
{chart}
<div role="slider" tabindex="0" aria-label="Scenario clock" aria-valuetext="Tuesday 20 May, 06:48 NPT" style="height: 44px; position: relative"><div style="position: absolute; left: 0; right: 0; top: 20px; height: 4px; border-radius: 2px; background: rgba(255,255,255,0.24)"></div><div style="position: absolute; left: 0; width: {xn}px; top: 20px; height: 4px; border-radius: 2px; background: {CY}"></div><div style="position: absolute; left: {xn-14}px; top: 8px; width: 28px; height: 28px; border-radius: 14px; background: {T1}; box-shadow: 0 0 0 1px rgba(0,0,0,0.5), 0 2px 6px rgba(0,0,0,0.5)"></div>
<span style="position: absolute; left: {xn+24}px; top: 24px; {M}; font-size: 12.5px; font-weight: 500; color: {T1}; white-space: nowrap">Tue 20 May · 06:48 NPT</span></div>''','thick','8px 16px 2px',R_S,'display: flex; flex-direction: column; gap: 4px')
    return f'''{img(STORM,ALT_STORM)}{atmos()}
{svgwrap(svg,'South Col route with camps and five team positions')}
{labels}
{brand()}{navpill('Live')}{status()}
{shell('left: 24px; top: 98px; width: 344px',team,attrs='aria-label="Team"')}
{shell('right: 24px; top: 98px; width: 392px',right,attrs='aria-label="Turnaround"')}
<div role="group" aria-label="Map controls" data-cov="1" style="position: absolute; left: 1430px; top: 98px; width: 50px; padding: 2px; display: flex; flex-direction: column; align-items: center; border-radius: {R_S}px; {PLATE}">{sq(I_PLUS,'Zoom in')}{sq(I_MINUS,'Zoom out')}<span style="width: 28px; height: 1px; background: {HAIR2}"></span>{sq(I_NORTH,'Face north')}{sq(I_TARGET,'Centre on the team')}</div>
<div role="group" aria-label="Map layers" style="position: absolute; left: 392px; top: 780px; display: flex; gap: 8px">{layers}</div>
{shell(f'left: 392px; bottom: 24px; width: {CW+54}px',dock,attrs='aria-label="Summit wind and scenario clock"')}'''

# ================================================================ board 3: Hazards
# Terrain figures are ranges (sample values). "Fall geometry" is a class from slope geometry, never a rating.
SECTIONS=[('1','Khumbu Icefall','5,364–6,065 m','Icefall 3 · Serac 3','not seen','not seen','not computed'),
 ('2','Western Cwm','6,065–6,400 m','Crevasse 2 · Avalanche 2','3–9%','64–78%','low'),
 ('3','Lower Lhotse Face','6,400–7,200 m','Fall 2 · Rockfall 2','52–64%','77–89%','high'),
 ('4','Lhotse Face to Geneva Spur','7,200–7,945 m','Fall 2 · Altitude 2 · Crowding 2','41–53%','60–72%','very high'),
 ('5','South Col to Balcony','7,945–8,382 m','Altitude 3 · Exposure 3 · Crowding 2','33–45%','22–34%','moderate'),
 ('6','Balcony to South Summit','8,382–8,690 m','Altitude 3 · Exposure 3 · Crowding 2','38–50%','8–16%','high'),
 ('7','South Summit to Hillary Step','8,690–8,770 m','Exposure 3 · Crowding 2 · Altitude 3','15–27%','0–4%','very high'),
 ('8','Hillary Step to summit','8,770–8,849 m','Altitude 3 · Exposure 3','11–23%','0–4%','high')]
def profile(w,h):
    # elevation along the route line: listed altitudes with sourced spread, DEM line with its allowance, slope strip with its own axis
    wp=[(0,5364,5334,5400),(2.6,6065,5943,6100),(5.3,6400,6400,6500),(7.6,7200,7162,7470),(9.4,7945,7906,8016),(10.5,8382,8382,8430),(11.2,8690,8690,8750),(11.75,8849,8849,8849)]
    x0,x1,y0,y1=66,w-26,54,h-90
    X=lambda k: x0+(x1-x0)*k/11.75; Y=lambda a: y1-(y1-y0)*(a-5200)/(8900-5200)
    random.seed(7); dem=[]; n=96
    for i in range(n+1):
        k=11.75*i/n
        for j in range(len(wp)-1):
            if wp[j][0]<=k<=wp[j+1][0]:
                t=(k-wp[j][0])/(wp[j+1][0]-wp[j][0]); a=wp[j][1]+(wp[j+1][1]-wp[j][1])*(t*t*(3-2*t)*0.5+t*0.5); break
        dem.append((k,a-60-40*math.sin(k*1.7)+random.uniform(-18,18)))
    F='font-family="JetBrains Mono, monospace" font-size="12" font-weight="500"'
    s=f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="Elevation along the straight route line with listed waypoint altitudes, and below it the ground slope in degrees. Section 4 is selected." style="width: {w}px; height: {h}px; display: block">'
    for a in (6000,7000,8000): s+=f'<line x1="{x0}" x2="{x1}" y1="{Y(a):.0f}" y2="{Y(a):.0f}" stroke="rgba(255,255,255,0.10)"/><text x="{x0-8}" y="{Y(a)+4:.0f}" text-anchor="end" {F} fill="{T2}">{a//1000},{a%1000:03d} m</text>'
    bounds=[0,2.6,5.3,7.6,9.4,10.5,11.2,11.5,11.75]; ys=y1+22; yb=ys+36
    sx0,sx1=X(7.6),X(9.4)
    s+=f'<rect x="{sx0:.0f}" y="{y0-6}" width="{sx1-sx0:.0f}" height="{yb-y0+6:.0f}" fill="rgba(244,247,250,0.10)"/><line x1="{sx0:.0f}" x2="{sx1:.0f}" y1="{y0-6}" y2="{y0-6}" stroke="{T1}" stroke-width="2.5"/>'
    for b in bounds[1:-1]: s+=f'<line x1="{X(b):.0f}" x2="{X(b):.0f}" y1="{y0-6}" y2="{yb}" stroke="rgba(255,255,255,0.18)" stroke-dasharray="3 4"/>'
    up='M'+' L'.join(f'{X(k):.1f},{Y(a+70):.1f}' for k,a in dem)+' L'+' L'.join(f'{X(k):.1f},{Y(a-70):.1f}' for k,a in reversed(dem))+' Z'
    s+=f'<path d="{up}" fill="{T1}" opacity="0.20"/><path d="M'+' L'.join(f'{X(k):.1f},{Y(a):.1f}' for k,a in dem)+f'" fill="none" stroke="{T1}" stroke-width="2"/>'
    for k,a,lo,hi in wp:
        s+=f'<line x1="{X(k):.0f}" x2="{X(k):.0f}" y1="{Y(hi)-3:.0f}" y2="{Y(lo)+3:.0f}" stroke="{AM}" stroke-width="3" stroke-linecap="round"/><circle cx="{X(k):.0f}" cy="{Y(a):.0f}" r="4.5" fill="#0A0E14" stroke="{AM}" stroke-width="2"/>'
    # section labels: the four short sections at the top get staggered labels with leaders
    off={6:(0,13),7:(10,29)}
    for i in range(8):
        xm=(X(bounds[i])+X(bounds[i+1]))/2; dx,ty=off.get(i,(0,29)); sel=i==3
        if i in off:
            s+=f'<line x1="{xm:.0f}" x2="{xm+dx:.0f}" y1="{y0-6}" y2="{ty+7}" stroke="{T2}" stroke-width="1"/>'
        if sel: s+=f'<rect x="{xm-15:.0f}" y="{ty-13}" width="30" height="18" rx="4" fill="#E8EDF2"/>'
        s+=f'<text x="{xm+dx:.0f}" y="{ty}" text-anchor="middle" {F} fill="{SELINK if sel else T1}">S{i+1}</text>'
    # slope strip, own axis
    slope=[18,22,14,9,12,38,46,43,49,44,36,33,41,38,30,34,45,40]
    for v in (30,45): s+=f'<line x1="{x0}" x2="{x1}" y1="{yb-v/50*36:.1f}" y2="{yb-v/50*36:.1f}" stroke="rgba(255,255,255,0.22)" stroke-dasharray="2 3"/>'
    for i,v in enumerate(slope):
        xa=x0+(x1-x0)*i/len(slope); bw=(x1-x0)/len(slope)-2; bh=v/50*36
        s+=f'<rect x="{xa:.1f}" y="{yb-bh:.1f}" width="{bw:.1f}" height="{bh:.1f}" fill="{T2}" opacity="{0.95 if 30<=v<=45 else 0.45}"/>'
    s+=f'<line x1="{x0}" x2="{x1}" y1="{yb}" y2="{yb}" stroke="rgba(255,255,255,0.34)"/>'
    s+=f'<text x="{x0-8}" y="{yb-28}" text-anchor="end" {F} fill="{T2}">45°</text><text x="{x0-8}" y="{yb+1}" text-anchor="end" {F} fill="{T2}">0°</text>'
    s+=f'<text x="{x0+2}" y="{ys-5}" {F} fill="{T2}">ground slope</text>'
    for k in (0,2,4,6,8,10): s+=f'<text x="{X(k):.0f}" y="{h-6}" text-anchor="middle" {F} fill="{T2}">{k} km</text>'
    return s+'</svg>'
def hazrows(limit=8,sel=3):
    r=''
    for i,(n,name,alt,doc,bnd,run,fall) in enumerate(SECTIONS[:limit]):
        on=i==sel; b=f'border-bottom: 1px solid {HAIR}; '; num=f'{M}; font-size: 12.5px; font-weight: 500; color: {T1}; white-space: nowrap'
        mark=f'<span style="width: 30px; height: 20px; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center; flex: none; {M}; font-size: 12px; font-weight: 500; box-sizing: border-box; {"background: #E8EDF2; color: "+SELINK if on else "border: 1px solid "+CTRL+"; color: "+T1}">S{n}</span>'
        r+=f'''<tr style="{"background: "+FILL+"; " if on else ""}"><th scope="row" style="{b}text-align: left; padding: 5px 10px 5px 10px; vertical-align: top; font-weight: {600 if on else 500}; font-size: 13.5px; color: {T1}; {"box-shadow: inset 3px 0 0 "+T1 if on else ""}"><span style="display: flex; gap: 10px; align-items: flex-start">{mark}<span>{name}</span></span></th>
<td style="{b}padding: 5px 10px 5px 0; vertical-align: top; {num}">{alt}</td>
<td style="{b}padding: 5px 10px 5px 0; vertical-align: top; font-size: 13px; color: {T1}">{" · ".join(f'<span style="white-space: nowrap">{d}</span>' for d in doc.split(" · "))}</td>
<td style="{b}padding: 5px 8px 5px 0; vertical-align: top; text-align: right; {num}">{bnd}</td><td style="{b}padding: 5px 8px 5px 0; vertical-align: top; text-align: right; {num}">{run}</td>
<td style="{b}padding: 5px 10px 5px 6px; vertical-align: top; font-size: 13px; color: {T1}; white-space: nowrap">{fall}</td></tr>'''
    return r
def hband(d,color,pat,w=30,mid='hb'):
    # overlay class as a hatched band with a dark keyline: holds on snow and on rock, and does not rely on colour
    return f'<mask id="{mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="4000" height="4000"><rect width="4000" height="4000" fill="#fff"/><path d="{d}" fill="none" stroke="#000" stroke-width="{w-1}" stroke-linecap="round" stroke-linejoin="round"/></mask><path d="{d}" fill="none" stroke="rgba(8,11,16,0.9)" stroke-width="{w+4}" stroke-linecap="round" stroke-linejoin="round" mask="url(#{mid})"/><path d="{d}" fill="none" stroke="rgba(8,11,16,0.30)" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="url(#{pat})" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="{color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" mask="url(#{mid})" opacity="0"/>'
PATS=f'<defs><pattern id="pA" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.6" height="8" fill="{ALERT}"/></pattern><pattern id="pR" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="2.1" fill="#FFD166"/><circle cx="7" cy="7" r="2.1" fill="#FFD166"/></pattern></defs>'
SW_A=f'<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true" style="flex: none"><rect x="0.5" y="0.5" width="17" height="13" rx="3" fill="#0A0E14" stroke="#0A0E14"/><path d="M-2,14 L6,-2 M4,16 L12,-2 M10,16 L18,-2" stroke="{ALERT}" stroke-width="3"/></svg>'
SW_R=f'<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true" style="flex: none"><rect x="0.5" y="0.5" width="17" height="13" rx="3" fill="#0A0E14" stroke="#0A0E14"/><circle cx="4.5" cy="4" r="2" fill="#FFD166"/><circle cx="12.5" cy="4" r="2" fill="#FFD166"/><circle cx="8.5" cy="10" r="2" fill="#FFD166"/></svg>'
def haz_board():
    f=mapper(PTS_HERO,2300,-380,-110)
    px={k:f(k) for k in ORDER}
    dA=spline([px[k] for k in ['C2','l1','C3','l2','C4']]); dR=spline([px[k] for k in ['w1','C2']]+[between(f,'C2','l1',0.12)])
    L=[('Sum',(px['Sum'][0]+34,px['Sum'][1]-40),'l','Summit','8,849 m'),('C4',(px['C4'][0]-40,px['C4'][1]+30),'r','Camp 4','7,906–8,016 m'),('C3',(px['C3'][0]-44,px['C3'][1]-52),'r','Camp 3 · selected point','7,162–7,470 m'),('C2',(px['C2'][0]-44,px['C2'][1]-34),'r','Camp 2','6,400–6,500 m')]
    svg=PATS+hband(dR,'#FFD166','pR',26,'mR')+hband(dA,ALERT,'pA',26,'mA')
    svg+=''.join(leader(px[k][0],px[k][1],x+(4 if an=='l' else -4),y+14) for k,(x,y),an,_,_ in L)
    svg+=routeline(f,fade=(1010,1070))+''.join(campdot(f,k) for k in ['C2','C4','Bal','SS','Sum'])
    x3,y3=px['C3']; svg+=f'<circle cx="{x3}" cy="{y3}" r="15" fill="none" stroke="#0A0E14" stroke-width="5"/><circle cx="{x3}" cy="{y3}" r="15" fill="none" stroke="{T1}" stroke-width="2"/><circle cx="{x3}" cy="{y3}" r="6" fill="{T1}" stroke="#0A0E14" stroke-width="2.5"/>'
    for n,a,b,t,ox,oy in [('2','w1','C2',0.35,34,0),('3','l1','C3',0.1,36,6),('4','l2','C4',0.5,26,-26),('5','s1','Bal',0.5,6,-28),('6','s2','SS',0.3,30,-14)]:
        x,y=between(f,a,b,t); svg+=leader(x,y,x+ox,y+oy)+secmark(x+ox,y+oy,n,n=='4')
    labels=''.join(plate(x,y,nm,al,an) for k,(x,y),an,nm,al in L)
    over=[('Avalanche slope band',1,SW_A),('Runout exposure',1,SW_R),('Fall geometry class',0,''),('Lee loading',0,'')]
    ov=''.join(chipbtn(t,on,ic,244) for t,on,ic in over)
    ind=[('Elevation, 30 m model','7,113–7,145 m','7,129 m with its ±16 m allowance'),('Ground slope','38–44°','between 30 m and 90 m sampling'),('Avalanche slope band','inside 30–45°','a slope-angle band, not a forecast'),('Runout exposure','beneath a release slope','single-path trace, 18° cut-off'),('Fall geometry class','high','steep ground within 150 m; not a rating')]
    indr=''.join(f'<div style="display: flex; flex-direction: column; gap: 1px; padding: 7px 0; {"border-top: 1px solid "+HAIR if i else ""}"><div style="display: flex; justify-content: space-between; align-items: baseline; gap: 12px"><span style="font-size: 13.5px; color: {T1}; white-space: nowrap">{a}</span><span style="{M}; font-size: 13px; font-weight: 500; color: {T1}; white-space: nowrap">{b}</span></div><span style="font-size: 12px; color: {T2}">{c}</span></div>' for i,(a,b,c) in enumerate(ind))
    th=lambda t,w,al='left',pad='0 10px 7px 0',extra='': f'<th scope="col" {extra} style="width: {w}%; text-align: {al}; vertical-align: bottom; padding: {pad}; border-bottom: 1px solid {HAIR2}; font-size: 12px; font-weight: 600; line-height: 1.35; color: {T2}">{t}</th>'
    point=well(f'<div style="display: flex; justify-content: space-between; align-items: center; gap: 10px"><span style="{H}; font-size: 18px; font-weight: 600; color: {T1}">At Camp 3</span>{safety("Listed position · unverified")}</div>','thick','10px 14px')
    point+=well(f'<div style="font-size: 12px; font-weight: 600; color: {T2}; padding-bottom: 4px">Terrain indicators at this point · sample values</div>{indr}','thick','12px 14px 6px')
    point+=well(caveat('Geometry only. It cannot see seracs, crevasses, snowpack or current conditions.',T1),'regular','10px 14px')
    tbl=well(f'''<div style="display: flex; justify-content: space-between; align-items: center; gap: 16px">{lab('Hazard review · Everest · South Col route')}<span style="flex: none; height: 28px; display: flex; align-items: center; padding: 0 10px; border: 1px solid {CTRL}; border-radius: {R_S}px; font-size: 12.5px; font-weight: 500; color: {T1}; white-space: nowrap">Not combined into a score</span></div><h2 style="margin: 4px 0 0; {H}; font-weight: 600; font-size: 22px; line-height: 1.15; color: {T1}">Documented sections beside terrain indicators</h2>''','thick','12px 14px')
    tbl+=well(f'''<table class="t"><thead><tr>
{th('Section',30,'left','0 10px 7px 10px','rowspan="2"')}{th('Altitude, listed',16,extra='rowspan="2"')}{th(f'Documented hazards<br><span style="color: {AM}">Unverified at source</span>',24,extra='rowspan="2"')}
<th scope="colgroup" colspan="3" style="text-align: left; padding: 0 10px 4px 12px; font-size: 12px; font-weight: 600; line-height: 1.35; color: {T2}">Terrain indicators, geometry-derived<br><span style="color: {AM}">Sample values</span></th></tr>
<tr>{th('In slope band',9,'right','0 8px 7px 0')}{th('In runout',9,'right','0 8px 7px 0')}{th('Fall geometry',12,'left','0 10px 7px 6px')}</tr></thead>
<tbody>{hazrows()}</tbody></table>
<div style="padding: 10px 10px 0">{caveat('Documented: route data file, listed severity 1 to 3. Slope band and runout: share of sampled cells within 450 m of the route line, across 30 m and 90 m sampling. Fall geometry is a class from slope shape, not a rating.',T2)}</div>''','thick','12px 4px 12px')
    prof=well(f'''<div style="display: flex; justify-content: space-between; align-items: baseline; padding: 0 4px">{sec('Elevation and slope along the straight route line')}<span style="font-size: 12.5px; font-weight: 600; color: {T1}">Section S4 selected</span></div>
{profile(668,232)}
<div style="display: flex; gap: 16px; font-size: 12px; color: {T2}; padding: 0 4px"><span style="display: flex; align-items: center; gap: 7px"><span style="width: 18px; height: 8px; background: rgba(244,247,250,0.30); border-top: 2px solid {T1}; box-sizing: border-box"></span>Model elevation and its allowance</span><span style="display: flex; align-items: center; gap: 7px"><span style="width: 3px; height: 12px; border-radius: 2px; background: {AM}"></span>Listed altitude and its sourced spread</span><span style="display: flex; align-items: center; gap: 7px"><span style="width: 10px; height: 10px; background: {T2}"></span>Slope; brighter is 30–45°</span></div>''','thick','10px 10px 10px',R_S,'display: flex; flex-direction: column; gap: 4px')
    return f'''{img(HERO,ALT_HERO,-380,-110,2300)}{atmos()}
{svgwrap(svg,'South Col route on the terrain with section markers S2 to S6 and two geometry-derived overlay classes drawn as hatched bands')}
{labels}
{brand()}{navpill('Hazards')}{status()}
<div role="group" aria-label="Overlay classes, geometry-derived" data-cov="1" style="position: absolute; left: 24px; top: 98px; width: 264px; padding: 10px; display: flex; flex-direction: column; gap: 6px; border-radius: {R_M}px; {PLATE}">
<div style="padding: 2px 6px 4px; display: flex; flex-direction: column; gap: 1px"><span style="font-size: 13px; font-weight: 600; color: {T1}">Overlay classes</span><span style="font-size: 12px; color: {T2}">Geometry-derived · sample values</span></div>{ov}</div>
{shell('left: 24px; bottom: 24px; width: 396px',point,attrs='aria-label="Indicators at the selected point"')}
{shell('right: 24px; top: 98px; width: 716px',tbl,attrs='aria-label="Documented sections beside terrain indicators"')}
{shell('right: 24px; bottom: 24px; width: 716px',prof,attrs='aria-label="Elevation and slope profile"')}'''

# ================================================================ board 4: Replay
ENTRIES=[ (30,'13:40','Reported','A second Mountain Madness client reaches the summit.','Summit'),
 (31,'no time','Approximate','A descending Mountain Madness client meets the Adventure Consultants leader and a group still ascending at the Hillary Step.','Hillary Step, seen from Camp 2'),
 (32,'14:00','Approximate','The three descending Adventure Consultants clients reach the client waiting at the Balcony.','Balcony'),
 (33,'14:00','Disputed','The 2 p.m. turnaround time passes with many climbers still below the summit; it is not enforced.','Summit ridge · place not stated'),
 (34,'14:20','Reported','Two more Mountain Madness clients reach the summit.','Summit')]
def certmark(w,c=T1):
    if w=='Reported': return f'<span style="width: 9px; height: 9px; border-radius: 5px; background: {c}; flex: none"></span>'
    if w=='Approximate': return f'<span style="width: 9px; height: 9px; border-radius: 5px; border: 2px solid {c}; box-sizing: border-box; flex: none"></span>'
    return f'<span style="width: 9px; height: 9px; border: 2px solid {AM}; box-sizing: border-box; transform: rotate(45deg); flex: none"></span>'
def entryrows(lst,cur=33):
    r=''
    for n,t,cw,ev,pl in lst:
        on=n==cur
        r+=f'''<div style="display: flex; gap: 12px; padding: 10px 14px; border-top: 1px solid {HAIR}; {"background: "+FILL+"; box-shadow: inset 3px 0 0 "+T1+";" if on else ""}">
<div style="width: 58px; flex: none; display: flex; flex-direction: column; gap: 3px"><span style="{M}; font-size: 13px; font-weight: 500; color: {T1}">{t}</span><span style="{M}; font-size: 12px; font-weight: 500; color: {T2}">entry {n}</span></div>
<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px"><div style="font-size: 13.5px; line-height: 1.4; color: {T1}; font-weight: {600 if on else 400}">{ev}</div>
<div style="display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 500; color: {T2}">{certmark(cw)}<span>Time: {cw.lower()} · {pl}</span></div></div></div>'''
    return r
VERSIONS=[('2 p.m., set by the Adventure Consultants leader.','Wikipedia, timeline of the 1996 disaster','“established a turn-around time of 2:00 p.m. (some sources say 1 p.m)”'),
 ('1 p.m., in some sources.','Wikipedia, timeline of the 1996 disaster','“(some sources say 1 p.m)”'),
 ('The Mountain Madness leader does not appear to have set a firm time; the Himalayan Database record says enforcing the summit cut-off was his role at the rear.','Wikipedia timeline; Himalayan Database EVER-961-13','“does not seem to have established a firm turn-around time”')]
def versions(lst=VERSIONS,fs=13.5,src_line=True,total=3):
    r=''
    for i,(acc,src,q) in enumerate(lst):
        r+=f'''<div style="display: flex; gap: 12px; padding: 9px 0; border-top: 1px solid {HAIR}"><div style="width: 26px; height: 26px; border-radius: 6px; border: 1px solid {CTRL}; display: flex; align-items: center; justify-content: center; {M}; font-size: 12px; font-weight: 500; color: {T1}; flex: none; box-sizing: border-box">{i+1}</div>
<div style="display: flex; flex-direction: column; gap: 3px; min-width: 0"><div style="font-size: 12px; font-weight: 600; color: {T2}">Version {i+1} of {total}</div><div style="font-size: {fs}px; line-height: 1.4; color: {T1}">{acc}</div><div style="font-size: 12.5px; line-height: 1.4; color: {T2}">{q}</div><div style="font-size: 12px; color: {T2}">Source: {src if src_line else "Wikipedia timeline"}</div></div></div>'''
    return r
DISP={1,14,17,33,35,38,40,42,45,47,48,50,57,63,79}; DEC={13,21,25,33,37,39,54,60,63,72}
def ticks(w,n=86,cur=33,h=44,dense=False):
    # 44 px tall slider. Disputed entries closer than 15 px are drawn as one diamond with a count.
    X=lambda i: 14+(w-28)*(i-1)/(n-1); c=h/2+7
    s=f'<svg viewBox="0 0 {w} {h}" aria-hidden="true" style="width: {w}px; height: {h}px; display: block">'
    s+=f'<line x1="8" x2="{w-8}" y1="{c}" y2="{c}" stroke="rgba(255,255,255,0.26)" stroke-width="2"/><line x1="8" x2="{X(cur):.1f}" y1="{c}" y2="{c}" stroke="{T1}" stroke-width="2"/>'
    groups=[]
    for i in sorted(DISP):
        if groups and X(i)-X(groups[-1][-1])<15: groups[-1].append(i)
        else: groups.append([i])
    for i in range(1,n+1):
        if i in DISP: continue
        x=X(i); col=T1 if i<=cur else T2
        if i in DEC: s+=f'<line x1="{x:.1f}" x2="{x:.1f}" y1="{c-9}" y2="{c+9}" stroke="{col}" stroke-width="2.5"/>'
        elif not dense: s+=f'<line x1="{x:.1f}" x2="{x:.1f}" y1="{c-5}" y2="{c+5}" stroke="{col}" stroke-width="2"/>'
    for g in groups:
        x=(X(g[0])+X(g[-1]))/2; r=5 if len(g)==1 else 6.5
        if cur in g and len(g)==1: continue
        s+=f'<rect x="{x-r:.1f}" y="{c-r}" width="{2*r}" height="{2*r}" transform="rotate(45 {x:.1f} {c})" fill="#0E131B" stroke="{AM}" stroke-width="2"/>'
        if len(g)>1: s+=f'<text x="{x:.1f}" y="{c-15}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" font-weight="500" fill="{T1}">{len(g)}</text>'
    x=X(cur); s+=f'<circle cx="{x:.1f}" cy="{c}" r="13" fill="{T1}" stroke="rgba(0,0,0,0.6)" stroke-width="1"/><rect x="{x-4:.1f}" y="{c-4}" width="8" height="8" transform="rotate(45 {x:.1f} {c})" fill="#0E131B" stroke="{AM}" stroke-width="2"/>'
    return f'<div role="slider" tabindex="0" aria-label="Entry" aria-valuemin="1" aria-valuemax="{n}" aria-valuenow="{cur}" aria-valuetext="Entry {cur} of {n}, time disputed" style="height: {h}px; width: {w}px">{s}</svg></div>'
def circ(icon,label,big=False,s=44):
    return f'<button aria-label="{label}" style="width: {s}px; height: {s}px; border-radius: {PILL}px; display: flex; align-items: center; justify-content: center; flex: none; border: {"0" if big else "1px solid "+CTRL}; background: {AM if big else FILL}; color: {AMINK if big else T1}; box-sizing: border-box; {"box-shadow: inset 0 1px 0 rgba(255,255,255,0.35)" if big else ""}">{ico(icon,22 if big else 20)}</button>'
LEGEND=f'<span style="display: flex; align-items: center; gap: 7px">{certmark("Disputed")}<span>disputed entry; a number means several close together</span></span><span style="display: flex; align-items: center; gap: 7px"><span style="width: 2.5px; height: 16px; background: {T1}"></span><span>decision point</span></span>'
def replay_board():
    f=mapper(PTS_STORM,2200,-100,0)
    px={k:f(k) for k in ORDER}
    L=[('Sum',(px['Sum'][0]-26,px['Sum'][1]-34),'r','Summit',''),('Bal',(px['Bal'][0]-36,px['Bal'][1]+38),'r','Balcony',''),('C4',(px['C4'][0]+34,px['C4'][1]-34),'l','Camp 4 · South Col',''),('C3',(px['C3'][0]+36,px['C3'][1]-10),'l','Camp 3','')]
    mx,my=between(f,'SS','Sum',0.5); lx,ly=mx-196,my+52
    svg=''.join(leader(px[k][0],px[k][1],x+(4 if an=='l' else -4),y+14) for k,(x,y),an,_,_ in L)+leader(mx,my,lx+190,ly+4)
    svg+=routeline(f,fade=(800,860))+routeline(f,['s2','SS','Sum'],CY,5,'2 9')+''.join(campdot(f,k) for k in ['C3','C4','Bal','SS','Sum'])
    labels=''.join(plate(x,y,nm,al,an) for k,(x,y),an,nm,al in L)
    labels+=f'<div data-cov="1" style="position: absolute; left: {lx}px; top: {ly}px; padding: 6px 10px; border-radius: {R_S}px; {PLATE}; display: flex; flex-direction: column; gap: 1px; white-space: nowrap"><span style="font-size: 13px; font-weight: 600; color: {T1}">Entry 33 · summit ridge</span><span style="font-size: 12px; color: {T2}">Place not stated; dotted = could mean</span></div>'
    teams=[('A','Adventure Consultants','16 on summit day'),('M','Mountain Madness','16 on summit day'),('T','Taiwanese national expedition','3 on summit day')]
    tm=''.join(f'<div style="display: flex; align-items: center; gap: 10px">{badge(a,False,24)}<span style="font-size: 13.5px; font-weight: 500; color: {T1}">{b}</span><span style="{M}; font-size: 12px; color: {T2}; margin-left: auto; white-space: nowrap">{c}</span></div>' for a,b,c in teams)
    left=well(f'''{sec('Case · choosing one switches peak and route')}
<button style="min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px 8px 12px; text-align: left; background: {FILL}; border: 1px solid {CTRL}; border-radius: {R_S}px; color: {T1}; {H}; font-weight: 600; font-size: 16px; line-height: 1.2; box-sizing: border-box"><span>Everest South Col, 10–11 May 1996: late summits and the storm</span>{ico(I_CHEV,18)}</button>
<div style="font-size: 13px; line-height: 1.45; color: {T2}">A reconstruction from published accounts, with its sources shown entry by entry. Outcome class in the case file: accident.</div>''','regular','12px 14px',R_S,'display: flex; flex-direction: column; gap: 8px')
    left+=well(f'<div style="padding: 10px 14px 9px; display: flex; justify-content: space-between; align-items: baseline">{sec("Timeline entries 30 to 34 of 86")}<span style="display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 500; color: {T2}">{certmark("Disputed")}disputed · 15</span></div>{entryrows(ENTRIES)}','regular','0',R_S,'overflow: hidden')
    left+=well(caveat('Entry by entry, in the order of the account. Not a clock: many entries have no time of day.',T1),'regular','10px 14px')
    right=well(f'''<div style="display: flex; justify-content: space-between; align-items: center; gap: 10px">{lab('Entry 33 · decision point')}{safety('Time: disputed')}</div>
<div style="{H}; font-weight: 600; font-size: 19px; line-height: 1.25; color: {T1}">The 2 p.m. turnaround time passes with many climbers still below the summit; it is not enforced.</div>
<div style="font-size: 13px; line-height: 1.45; color: {T2}">Place: the summit ridge; the account does not say where. The dotted line on the terrain is the stretch it could mean. It does not place any team at this moment.</div>''','thick','14px 16px',R_S,'display: flex; flex-direction: column; gap: 8px')
    right+=well(f'{sec("Teams named in this entry · 3 of 6")}{tm}','regular','12px 16px',R_S,'display: flex; flex-direction: column; gap: 8px')
    right+=well(f'<div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px">{sec("The turnaround time that was briefed",T1,13.5)}{safety("3 versions")}</div>{versions()}','thick','12px 16px 4px')
    right+=well(f'{caveat("Published accounts differ. The tool does not choose between them.",T1,13)}<div style="display: flex; gap: 8px">{ghost("Sources for this entry (3)","flex: 1")}{ghost("What is not known","flex: 1")}</div>','thick','12px 12px 12px',R_S,'display: flex; flex-direction: column; gap: 10px')
    SW=944
    play=well(f'''<div style="display: flex; align-items: center; gap: 10px">{circ(I_PREV,'Previous entry')}{circ(I_PLAY,'Play, entry by entry',True,48)}{circ(I_NEXT,'Next entry')}
<div style="display: flex; flex-direction: column; gap: 1px; padding: 0 8px"><span style="{M}; font-size: 15px; font-weight: 500; color: {T1}; white-space: nowrap">Entry 33 of 86</span><span style="font-size: 12.5px; color: {T2}; white-space: nowrap">10 May 1996 · 14:00, time disputed</span></div>
<span style="flex: 1"></span><div style="display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 500; color: {T2}">{LEGEND}</div>
<button style="height: 44px; display: flex; align-items: center; gap: 6px; padding: 0 12px; margin-left: 8px; background: {FILL}; border: 1px solid {CTRL}; border-radius: {R_S}px; color: {T1}; {M}; font-size: 13px; font-weight: 500; white-space: nowrap; box-sizing: border-box">4 s per entry{ico(I_CHEV,16)}</button></div>
{ticks(SW)}
<div style="display: flex; justify-content: space-between; padding: 0 8px; {M}; font-size: 12px; font-weight: 500; color: {T2}"><span>Entry 1 · 8 April</span><span>Entry 86 · 23 May</span></div>''','thick','10px 12px 8px',R_S,'display: flex; flex-direction: column; gap: 2px')
    return f'''{img(STORM,ALT_STORM,-100,0,2200)}{atmos()}
{svgwrap(svg,'Upper South Col route; the dotted stretch is the summit ridge, where the account does not state a place')}
{labels}
{brand()}{navpill('Replay')}{status('Reconstruction','10 May 1996 · NPT','Case date, not live')}
{shell('left: 24px; top: 98px; width: 404px',left,attrs='aria-label="Timeline entries"')}
{shell('right: 24px; top: 98px; width: 424px',right,attrs='aria-label="What the sources say"')}
{shell(f'left: 452px; bottom: 24px; width: {SW+44}px',play,attrs='aria-label="Playback"')}'''

# ================================================================ board 5: Bright and Night
def measured(board,starts,x0=0,x1=1e9,y0=0,y1=1e9):
    try: m=json.load(open(os.path.join(HERE,'measure.json')))
    except Exception: return None
    c=[e for e in m.get(board,{}).get('items',[]) if e['t'].startswith(starts) and x0<=e['x']<x1 and y0<=e['y']<y1]
    return min(e['min'] for e in c) if c else None
def fmt(v): return '—' if v is None else f'{v:.1f}'
def panelset():
    # the same panel set, positioned inside a 640 x 790 scene. Nothing in it adapts to the scene.
    wx=[('Summit','28–46','34'),('Camp 4','20–35','26')]
    wxr=''.join(f'<tr><th scope="row" style="text-align: left; padding: 6px 0; border-bottom: 1px solid {HAIR}; font-size: 13.5px; font-weight: 500; color: {T1}">{a}</th><td style="text-align: right; padding: 6px 0; border-bottom: 1px solid {HAIR}; {M}; font-size: 13px; font-weight: 500; color: {T1}">{b}</td><td style="text-align: right; padding: 6px 0; border-bottom: 1px solid {HAIR}; {M}; font-size: 13px; color: {T2}">{c}</td></tr>' for a,b,c in wx)
    team=well(lab('Team · 5 tracked'),'regular','10px 14px')+member(TEAM[1],stack=True)+member(TEAM[2],stack=True)+well(caveat('Waypoint positions are flagged unverified in the route data.'),'regular','10px 14px')
    turn=well(f'''<div style="display: flex; justify-content: space-between; align-items: center; gap: 8px">{sec('Turnaround')}{safety('Sample data')}</div>
<div style="display: flex; align-items: baseline; gap: 10px"><span style="{H}; font-weight: 600; font-size: 44px; line-height: 1; color: {T1}">4:12</span><span style="font-size: 13.5px; color: {T2}">until 11:00 NPT</span></div>
<table class="t"><thead><tr>{TH('Wind, km/h',40,'left')}{TH('Range',32)}{TH('Median',28)}</tr></thead><tbody>{wxr}</tbody></table>
<div style="font-size: 12.5px; line-height: 1.45; color: {T3}">Four models, 0.25° grid; the summit cell is lower than the real summit.</div>
<div style="font-size: 13px; font-weight: 500; color: {ALERT}">Tracker reports emergency: shown in words, never colour alone.</div>
<div style="display: flex">{primary('Add log entry')}</div>''','thick','14px 14px 12px',R_S,'display: flex; flex-direction: column; gap: 9px')
    return f'''{navpill('Live','left: 50%; top: 20px; transform: translateX(-50%)',px=13)}
<div data-cov="1" style="position: absolute; left: 16px; top: 96px; height: 40px; display: flex; align-items: center; gap: 10px; padding: 0 14px; border-radius: {R_S}px; {PLATE}; white-space: nowrap"><span style="font-size: 13.5px; font-weight: 600; color: {T1}">Summit wind (sample)</span><span style="{M}; font-size: 13px; font-weight: 500; color: {T1}">range 28–46 km/h</span><span style="{M}; font-size: 12.5px; color: {T2}">median 34 · from 285°</span></div>
{shell('left: 16px; top: 152px; width: 300px',team,tag='div')}
{shell('left: 328px; top: 152px; width: 296px',turn,tag='div')}
{plate(320,604,'Camp 4 · South Col','7,906–8,016 m','c')}
<div style="position: absolute; left: 16px; top: 656px; display: flex; gap: 8px">{chipbtn('Route',True)}{chipbtn('Hazards')}</div>'''
BN_ROWS=[('Thin well · tab','Hazards','Text 1'),('Selected tab','Live','Ink on light'),('Plate · readout','Summit wind (sample)','Text 1'),('Regular well · name','Climber B','Text 1'),('Regular well · median','Balcony to South Summit','Text 2'),('Regular well · caveat','Waypoint positions are','Text 2'),
         ('Thick well · figure','4:12','Text 1'),('Thick well · median','34','Text 2'),('Thick well · caveat','Four models, 0.25','Text 3'),('Thick well · safety label','Sample data','Amber'),('Thick well · alert line','Tracker reports emergency','Alert'),('Plate · map label','Camp 4 · South Col','Text 1')]
def bn_board():
    B='Glass Bright and Night'; SH=790
    cells=[]; allv=[]
    for n,st,tok in BN_ROWS:
        vs=[measured(B,st,640*i,640*i+640,0,SH) for i in range(3)]; allv+=[x for x in vs if x]
        cells.append(f'<div style="display: flex; align-items: baseline; gap: 6px; padding: 5px 0; border-top: 1px solid {HAIR}"><span style="flex: 1; font-size: 13px; font-weight: 500; color: {T1}; white-space: nowrap">{n}</span><span style="width: 84px; font-size: 12px; color: {T2}">{tok}</span>'+''.join(f'<span style="width: 64px; text-align: right; {M}; font-size: 13px; font-weight: 500; color: {T1}">{fmt(v)}</span>' for v in vs)+'</div>')
    hd=f'<div style="display: flex; gap: 6px; padding-bottom: 5px; font-size: 12px; font-weight: 600; color: {T2}"><span style="flex: 1">Text style</span><span style="width: 84px">Token</span><span style="width: 64px; text-align: right">Flat snow</span><span style="width: 64px; text-align: right">Still</span><span style="width: 64px; text-align: right">Dark</span></div>'
    # headline: every text rectangle inside the three scenes, not only the rows of the table
    try:
        m=json.load(open(os.path.join(HERE,'measure.json')))[B]['items']; sc=[e for e in m if e['y']<SH]; lo=min(e['min'] for e in sc); cnt=len(sc)
    except Exception: lo=None; cnt=0
    def scene(i,bg,inner,t,sub):
        return f'''<div style="position: absolute; left: {640*i}px; top: 0; width: 640px; height: {SH}px; overflow: hidden">{bg}{inner}
<div data-cov="1" style="position: absolute; left: 16px; right: 16px; bottom: 14px; padding: 8px 12px; border-radius: {R_S}px; {PLATE}; display: flex; flex-direction: column; gap: 1px"><span style="{M}; font-size: 12px; font-weight: 500; letter-spacing: 0.08em; color: {T1}">{t}</span><span style="font-size: 12.5px; color: {T2}">{sub}</span></div></div>'''
    snow='<div style="position: absolute; left: 0; top: 0; width: 640px; height: 790px; background: linear-gradient(165deg, #FFFFFF 0%, #FBFCFE 55%, #F6F8FB 100%)"></div>'
    still=img(STORM,ALT_STORM,-420,-40,1920)+atmos(640,SH,False)
    dark=img(HERO,ALT_HERO,-760,-150,2100,'brightness(0.42) saturate(0.5) contrast(1.25)')+f'<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 640px; height: {SH}px; background: rgba(16,30,70,0.30)"></div>'
    div=lambda x: f'<div style="position: absolute; left: {x-1}px; top: 0; width: 2px; height: {SH}px; background: #05070A"></div><div style="position: absolute; left: {x-1}px; top: 0; width: 2px; height: {SH}px; background: rgba(255,255,255,0.20)"></div>'
    return f'''{scene(0,snow,panelset(),'1 · FLAT SNOW GLARE','A flat near-white field, not a still: every pixel 246 or brighter. The worst case.')}{scene(1,still,panelset(),'2 · SUNLIT STILL','The rendered still as it is: mixed snow and rock, not a snowfield.')}{scene(2,dark,panelset(),'3 · DARK SCENE','The evening still graded down. Not a night render; glare is not tested.')}
{div(640)}{div(1280)}
<div style="position: absolute; left: 0; top: {SH}px; width: 1920px; height: {1080-SH}px; background: #0B0F15; border-top: 2px solid rgba(255,255,255,0.20); box-sizing: border-box"></div>
<div style="position: absolute; left: 32px; top: {SH+28}px; width: 500px; display: flex; flex-direction: column; gap: 8px">
<div style="{M}; font-size: 12.5px; font-weight: 500; letter-spacing: 0.14em; color: {AM}">MEASURED, NOT ASSUMED</div>
<div style="{H}; font-weight: 600; font-size: 26px; line-height: 1.12; color: {T1}">Lowest text contrast in these three scenes, blur on: {fmt(lo)}:1</div>
<div style="font-size: 13px; line-height: 1.5; color: {T2}">Over all {cnt} pieces of text, not only the rows listed. Each figure is the worst pixel behind that text in the rendered board, by the WCAG 2 formula. The same panels sit in all three scenes; nothing adapts. With the blur stripped the figures over flat snow do not change, because blurred white is still white. The floor is 4.5:1.</div></div>
<div style="position: absolute; left: 580px; top: {SH+26}px; width: 1308px; display: flex; gap: 40px">
<div style="flex: 1">{hd}{''.join(cells[:6])}</div><div style="flex: 1">{hd}{''.join(cells[6:])}</div></div>'''

# ================================================================ board 6: Phone
PT=['Live','Hazards','Weather','Replay','More']
PICON={'Live':'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/>','Hazards':'<path d="M12 4l9 15H3z"/><path d="M12 10v4"/>','Weather':'<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3"/>','Replay':'<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>','More':I_MORE}
def tabbar(active):
    t=''
    for n in PT:
        on=n==active
        st=f'background: {SEL}; color: {SELINK}; box-shadow: inset 0 1px 0 rgba(255,255,255,0.85), 0 1px 3px rgba(0,0,0,0.45)' if on else f'color: {T1}'
        t+=f'<a href="#" {"aria-current=&quot;page&quot;".replace("&quot;",chr(34)) if on else ""} aria-label="{"More: 3D view and Plan" if n=="More" else n}" style="flex: 1; height: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border-radius: {PILL}px; text-decoration: none; {st}">{ico(PICON[n],20,2.0 if on else 1.7)}<span style="font-size: 12px; font-weight: {600 if on else 500}">{n}</span></a>'
    return shell('left: 8px; right: 8px; bottom: 10px',well(t,'regular','0',PILL,'display: flex; gap: 2px'),PILL,6,0,'full','nav','aria-label="Views"')
def phone(x,y,inner,title):
    return f'''<div style="position: absolute; left: {x-10}px; top: {y-10}px; width: 410px; height: 864px; border-radius: 56px; background: #05070A; box-shadow: 0 0 0 1.5px rgba(255,255,255,0.22), 0 30px 80px rgba(0,0,0,0.55)"></div>
<div aria-label="{title}" style="position: absolute; left: {x}px; top: {y}px; width: 390px; height: 844px; border-radius: 46px; overflow: hidden; background: #0A0E14">{inner}</div>'''
SYS=f'<svg width="66" height="14" viewBox="0 0 66 14" aria-hidden="true"><path d="M1 12v-2M5.5 12V8M10 12V5.5M14.5 12V3" stroke="{T1}" stroke-width="2.4" stroke-linecap="round"/><path d="M24 6.5a8 8 0 0 1 12 0M26.5 9a4.8 4.8 0 0 1 7 0" fill="none" stroke="{T1}" stroke-width="1.8" stroke-linecap="round"/><circle cx="30" cy="11.5" r="1.3" fill="{T1}"/><rect x="43.5" y="2.5" width="18" height="9.5" rx="2.8" fill="none" stroke="{T1}" stroke-width="1.2"/><rect x="45.5" y="4.5" width="11" height="5.5" rx="1.2" fill="{T1}"/><path d="M63.5 5.5v3.5" stroke="{T1}" stroke-width="1.5" stroke-linecap="round"/></svg>'
def ptop(chip,route,clock):
    # a real system status bar on solid ink, then the fixed label bar: safety label, route, clock
    return f'''<div style="position: absolute; left: 0; right: 0; top: 0; height: 44px; background: #0A0E14; display: flex; justify-content: space-between; align-items: center; padding: 6px 30px 0 34px; box-sizing: border-box"><span style="font-size: 15px; font-weight: 600; color: {T1}">9:41</span>{SYS}</div>
{shell('left: 8px; right: 8px; top: 50px',well(f'{safety(chip)}<span style="flex: 1"></span><span style="display: flex; flex-direction: column; align-items: flex-end"><span style="font-size: 12.5px; font-weight: 600; color: {T1}; white-space: nowrap">{route}</span><span style="{M}; font-size: 12px; font-weight: 500; color: {T2}; white-space: nowrap">{clock}</span></span>','thick','0 16px 0 14px',PILL,'display: flex; align-items: center; gap: 10px; height: 44px'),PILL,6,0,'full','div')}'''
GRAB=f'<button aria-label="Drag to resize the sheet: peek, half or full" style="height: 44px; flex: none; margin: -12px 0 -14px; background: transparent; border: 0; display: flex; align-items: center; justify-content: center; position: relative"><span style="width: 44px; height: 5px; border-radius: 3px; background: {T1}; box-shadow: 0 0 0 1.5px rgba(8,11,16,0.75)"></span></button>'
def sheet(top,inner):
    return shell(f'left: 8px; right: 8px; top: {top}px; bottom: 84px',GRAB+inner,R_M,8,6,'full','section')
def psvg(inner,label,clip): return f'<svg viewBox="0 0 390 {clip}" role="img" aria-label="{label}" style="position: absolute; left: 0; top: 0; width: 390px; height: {clip}px">{inner}</svg>'
def prow(m):
    n,name,where,alt,dl,med,o2,fix,hold,sel=m
    return well(f'''{badge(n,hold,26)}<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px"><div style="display: flex; justify-content: space-between; gap: 8px; align-items: baseline"><span style="font-size: 14.5px; font-weight: 600; color: {T1}; white-space: nowrap">{name}</span><span style="font-size: 12.5px; font-weight: 500; color: {T1}; white-space: nowrap">{dl}</span></div><div style="display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: {T2}"><span style="white-space: nowrap">{alt}</span><span style="white-space: nowrap">{med}</span></div></div>''','regular','7px 12px 7px 10px',R_S,f'display: flex; gap: 10px; align-items: center; min-height: 44px; {SELROW if sel else ""}')
def phone_board():
    # Live
    T=414; f=mapper(PTS_STORM,1700,-470,44); px={k:f(k) for k in ORDER}
    c3=between(f,'Bal','s2',0.5); c1=between(f,'s2','SS',0.4); c2=between(f,'s2','SS',0.02)
    s1=psvg(leader(px['Sum'][0],px['Sum'][1],px['Sum'][0]+16,px['Sum'][1]-24)+routeline(f,mid='p1')+campdot(f,"Sum")+person(*f("C4"),"4",True)+person(*c3,"3")+person(*c2,"2")+person(*c1,"1"),'Upper South Col route with three climbers above Camp 4',T+10)
    live=img(STORM,ALT_STORM,-470,44,1700)+atmos(390,844,False)+s1+plate(px['Sum'][0]+14,px['Sum'][1]-50,'Summit','8,849 m')+plate(px['C4'][0]-22,px['C4'][1]+12,'Camp 4','','r')+ptop('Sample data','Everest · South Col','06:48 NPT')
    live+=f'<div data-cov="1" style="position: absolute; left: 8px; top: {T-52}px; height: 40px; display: flex; align-items: center; gap: 8px; padding: 0 12px; border-radius: {R_S}px; {PLATE}; white-space: nowrap"><span style="font-size: 13px; font-weight: 600; color: {T1}">Summit wind (sample)</span><span style="{M}; font-size: 12.5px; font-weight: 500; color: {T1}">range 28–46 km/h</span></div>'
    live+=sheet(T,well(f'<div style="display: flex; flex-direction: column; gap: 3px"><span style="font-size: 12px; font-weight: 600; color: {T2}">Turnaround · set by leader</span><div style="display: flex; align-items: baseline; gap: 8px"><span style="{H}; font-weight: 600; font-size: 32px; line-height: 1; color: {T1}">4:12</span><span style="font-size: 13px; color: {T2}">until 11:00</span></div></div>{primary("Add log entry")}','thick','10px 10px 10px 14px',R_S,'display: flex; justify-content: space-between; align-items: center; gap: 8px')
      +''.join(prow(m) for m in TEAM[:3])+well(caveat('Ranges first, median after. Positions between fixes are estimated from pace.',T2,12),'regular','8px 12px'))+tabbar('Live')
    # Hazards
    T=412; g=mapper(PTS_HERO,1360,-390,44); gx={k:g(k) for k in ORDER}
    dA=spline([gx[k] for k in ['l1','C3','l2','C4']])
    s2=psvg(PATS.replace('"pA"','"qA"').replace('"pR"','"qR"')+hband(dA,ALERT,'qA',22,'mQ')+leader(gx['Sum'][0],gx['Sum'][1],gx['Sum'][0]+22,gx['Sum'][1]+22)+leader(gx['C4'][0],gx['C4'][1],gx['C4'][0]-38,gx['C4'][1]-32)+routeline(g,mid='p2')+campdot(g,"Bal")+campdot(g,"Sum")+f'<circle cx="{gx["C4"][0]}" cy="{gx["C4"][1]}" r="13" fill="none" stroke="#0A0E14" stroke-width="5"/><circle cx="{gx["C4"][0]}" cy="{gx["C4"][1]}" r="13" fill="none" stroke="{T1}" stroke-width="2"/><circle cx="{gx["C4"][0]}" cy="{gx["C4"][1]}" r="5.5" fill="{T1}" stroke="#0A0E14" stroke-width="2"/>','Route with the avalanche slope band drawn as a hatched band on the Lhotse Face',T+10)
    hz=img(HERO,ALT_HERO,-390,44,1360)+atmos(390,844,False)+s2+plate(gx['Sum'][0]+18,gx['Sum'][1]+14,'Summit','8,849 m')+plate(gx['C4'][0]-34,gx['C4'][1]-48,'Camp 4 · selected','','r')+ptop('Sample data','Everest · South Col','06:48 NPT')
    hz+=f'<div role="group" aria-label="Overlay classes" style="position: absolute; left: 8px; top: 118px; display: flex; gap: 6px">{chipbtn("Slope band",True,SW_A)}{chipbtn("Runout",False)}</div>'
    hr=''
    for i,(n,name,alt,doc,bnd,run,fall) in enumerate(SECTIONS[2:4]):
        on=i==1
        hr+=well(f'''<span style="width: 30px; height: 20px; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 1px; {M}; font-size: 12px; font-weight: 500; box-sizing: border-box; {"background: #E8EDF2; color: "+SELINK if on else "border: 1px solid "+CTRL+"; color: "+T1}">S{n}</span><div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px"><div style="display: flex; justify-content: space-between; gap: 8px; align-items: baseline"><span style="font-size: 14px; font-weight: 600; color: {T1}; white-space: nowrap">{name.split(" to ")[0]}</span><span style="{M}; font-size: 12px; font-weight: 500; color: {T1}; white-space: nowrap">{alt}</span></div><div style="font-size: 12.5px; color: {T1}">Documented: {doc}</div><div style="font-size: 12.5px; color: {T2}">Terrain: band {bnd} · runout {run} · fall geometry {fall}</div></div>''','thick','8px 12px 8px 10px',R_S,f'display: flex; gap: 10px; {SELROW if on else ""}')
    hz+=sheet(T,well(f'<div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px"><span style="font-size: 12px; font-weight: 600; color: {T2}">Sections 3 and 4 of 8</span>{safety("Unverified at source")}</div><div style="{H}; font-weight: 600; font-size: 17px; line-height: 1.2; color: {T1}">Documented beside terrain indicators</div>','thick','9px 12px',R_S,'display: flex; flex-direction: column; gap: 3px')+hr
      +well(caveat('Terrain figures are sample values from geometry only. Not a rating; not combined into a score.',T2,12),'regular','8px 12px'))+tabbar('Hazards')
    # Replay, sheet at half height
    T=474; r=mapper(PTS_STORM,1700,-430,44); rx={k:r(k) for k in ORDER}
    mx,my=between(r,'SS','Sum',0.5)
    s3=psvg(leader(mx,my,mx-30,my+62)+leader(rx['Sum'][0],rx['Sum'][1],rx['Sum'][0]+16,rx['Sum'][1]-24)+leader(rx['Bal'][0],rx['Bal'][1],rx['Bal'][0]-30,rx['Bal'][1]+22)+routeline(r,mid='p3')+routeline(r,["s2","SS","Sum"],CY,5,"2 9")+campdot(r,"Sum")+campdot(r,"Bal"),'Summit ridge with the stretch the account could mean drawn dotted',T+10)
    rp=img(STORM,ALT_STORM,-430,44,1700)+atmos(390,844,False)+s3+plate(rx['Sum'][0]+14,rx['Sum'][1]-50,'Summit','')+plate(rx['Bal'][0]-26,rx['Bal'][1]+18,'Balcony','','r')+ptop('Reconstruction','Everest · 1996 case','10 May 1996')
    rp+=f'<div data-cov="1" style="position: absolute; left: 8px; top: {my+60}px; padding: 6px 10px; border-radius: {R_S}px; {PLATE}; display: flex; flex-direction: column; gap: 1px; white-space: nowrap"><span style="font-size: 13px; font-weight: 600; color: {T1}">Entry 33 · summit ridge</span><span style="font-size: 12px; color: {T2}">Place not stated; dotted = could mean</span></div>'
    rp+=sheet(T,well(f'''<div style="display: flex; align-items: center; gap: 8px">{circ(I_PREV,'Previous entry')}{circ(I_PLAY,'Play, entry by entry',True,48)}{circ(I_NEXT,'Next entry')}<div style="margin-left: 6px; display: flex; flex-direction: column"><span style="{M}; font-size: 14px; font-weight: 500; color: {T1}">Entry 33 of 86</span><span style="font-size: 12px; color: {T2}">14:00 · time disputed</span></div></div>{ticks(346,86,33,44,True)}''','thick','8px 6px 2px',R_S,'display: flex; flex-direction: column; gap: 2px; align-items: flex-start')
      +well(f'<div style="font-size: 14px; line-height: 1.4; font-weight: 500; color: {T1}">The 2 p.m. turnaround time passes with many climbers still below the summit; it is not enforced.</div>','thick','10px 12px')
      +well(f'<div style="display: flex; justify-content: space-between; align-items: center; gap: 8px"><span style="font-size: 13px; font-weight: 600; color: {T1}">The turnaround time briefed</span>{safety("3 versions")}</div><div style="font-size: 12px; color: {T2}">Pull up to read all three. The tool does not choose.</div>','thick','9px 12px',R_S,'display: flex; flex-direction: column; gap: 2px'))+tabbar('Replay')
    note=lambda x,t,s: f'<div style="position: absolute; left: {x}px; top: 946px; width: 430px; display: flex; flex-direction: column; gap: 4px"><span style="{M}; font-size: 12px; font-weight: 500; letter-spacing: 0.12em; color: {AM}">{t}</span><span style="font-size: 13.5px; line-height: 1.45; color: {T2}">{s}</span></div>'
    X=[560,1010,1460]
    return f'''<div style="position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; background: radial-gradient(1200px 700px at 62% 40%, #151C26 0%, #0A0D10 70%)"></div>
<div style="position: absolute; left: 64px; top: 84px; width: 400px; display: flex; flex-direction: column; gap: 16px">
<div style="{M}; font-size: 12.5px; font-weight: 500; letter-spacing: 0.14em; color: {AM}">GLASS · PHONE · 390 × 844</div>
<h1 style="margin: 0; {H}; font-weight: 600; font-size: 44px; line-height: 1.05; letter-spacing: -0.015em; color: {T1}">One map, one sheet, one bar</h1>
<div style="font-size: 15px; line-height: 1.5; color: {T2}">The terrain keeps the upper half of the screen. Data lives in one glass sheet that drags between a peek, half and full height. Navigation is a floating glass bar.</div>
<div style="display: flex; flex-direction: column; margin-top: 8px">
{''.join(f'<div style="display: flex; gap: 14px; padding: 12px 0; border-top: 1px solid {HAIR}"><span style="{M}; font-size: 12px; font-weight: 500; color: {T2}; width: 18px; flex: none; padding-top: 2px">{i+1:02d}</span><div style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 14.5px; font-weight: 600; color: {T1}">{a}</span><span style="font-size: 13px; line-height: 1.45; color: {T2}">{b}</span></div></div>' for i,(a,b) in enumerate([
 ('Words sit in wells','The sheet is a frosted shell; every figure, range and caveat sits in a dark well inside it.'),
 ('The label never scrolls away','“Sample data” or “Reconstruction”, the route and the clock stay in a fixed bar under the system status bar.'),
 ('Five places in the bar','Live, Hazards, Weather, Replay and More, which holds 3D view and Plan. Labels are 12 px, tabs 52 px tall.'),
 ('The route stops at the sheet','Lines are clipped at the sheet’s top edge, so nothing shows in the gutters beside it.'),
 ('Three blurred surfaces','Label bar, sheet and tab bar. Chips and map labels are tint only.')]))}</div></div>
{phone(X[0],64,live,'Live on a phone')}{phone(X[1],64,hz,'Hazards on a phone')}{phone(X[2],64,rp,'Replay on a phone')}
{note(X[0]-20,'LIVE','Sheet at half height. Turnaround and the one primary action stay above the fold; ranges come before medians.')}{note(X[1]-20,'HAZARDS','The table becomes rows; documented and terrain values keep separate lines and separate labels.')}{note(X[2]-20,'REPLAY','Sheet at half height, playback at the top. The disputed versions open when the sheet is pulled up.')}'''

# ================================================================ board 1: Direction
def pin(x,y,n): return f'<div style="position: absolute; left: {x-13}px; top: {y-13}px; width: 26px; height: 26px; border-radius: 13px; background: {SEL}; box-shadow: 0 0 0 2px rgba(8,11,16,0.85), 0 2px 6px rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; {M}; font-size: 13px; font-weight: 500; color: {SELINK}">{n}</div>'
def num(n): return f'<span style="width: 22px; height: 22px; border-radius: 11px; background: {SEL}; display: inline-flex; align-items: center; justify-content: center; flex: none; {M}; font-size: 12px; font-weight: 500; color: {SELINK}">{n}</span>'
def direction_board():
    principles=[('Terrain is the hero','Glass floats over it with 24 px margins. On Live, panels cover about a third of the frame.'),
     ('Every word sits in a well','The shell is frosted and light and carries no text. Wells are dark enough to read over pure white with no blur.'),
     ('Well depth carries hierarchy','Thin for tabs, regular for lists, thick for figures, caveats and safety labels.'),
     ('Selection is light, never amber','A light fill with dark text marks the selected tab, chip, row and section. Amber is the route, the one primary action and safety labels.'),
     ('Ranges first','A figure is shown as its range; the median follows in smaller type. Sample and unverified labels stay in view.')]
    pr=''.join(f'<div style="display: flex; gap: 12px; padding: 9px 0; {"border-top: 1px solid "+HAIR if i else ""}"><span style="{M}; font-size: 12px; font-weight: 500; color: {T2}; width: 18px; flex: none; padding-top: 2px">{i+1:02d}</span><div style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 14.5px; font-weight: 600; color: {T1}">{a}</span><span style="font-size: 13px; line-height: 1.45; color: {T2}">{b}</span></div></div>' for i,(a,b) in enumerate(principles))
    left=well(f'''<div style="{M}; font-size: 12.5px; font-weight: 500; letter-spacing: 0.14em; color: {AM}">GLASS DIRECTION · REVISION 2</div>
<h1 style="margin: 0; {H}; font-weight: 600; font-size: 40px; line-height: 1.05; letter-spacing: -0.015em; color: {T1}">Frosted shell, dark wells</h1>
<div style="font-size: 14.5px; line-height: 1.5; color: {T2}">Panels are light frosted glass that takes its colour from the mountain behind it. The words sit in darker wells inside, and the well alone guarantees the contrast.</div>''','thick','20px 20px 18px',R_S,'display: flex; flex-direction: column; gap: 10px')
    left+=well(pr,'regular','8px 18px')
    left+=well(f'<div style="font-size: 12.5px; line-height: 1.45; color: {T2}">Reference named by the owner: Dribbble shot 26250936, “AI SaaS Website”. It could not be opened here, so this works from the style it names.</div>','regular','12px 18px')
    # hero specimen, real size
    card=well(segs(['Turnaround','Forecast','Forecaster','Log · 3'],0,44,13.5,8),'thin','0',PILL,'display: flex; gap: 2px')
    card+=well(f'''{lab('Turnaround · set by expedition leader')}
<div style="display: flex; align-items: baseline; gap: 12px"><span style="{H}; font-weight: 600; font-size: 50px; line-height: 1; color: {T1}">4:12</span><span style="font-size: 15px; color: {T2}">until 11:00 NPT</span></div>
{turntable()}
{caveat('Projected from pace since the last two fixes. The early end of a range is not a guaranteed floor.',T2)}''','thick','16px 16px 14px',R_S,'display: flex; flex-direction: column; gap: 10px')
    card+=well(f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px"><span style="font-size: 12px; font-weight: 600; color: {T2}">Last log entry (sample) · 06:30</span><span style="font-size: 13.5px; color: {T1}; white-space: nowrap">Leader confirms 11:00</span></div>{primary("Add log entry")}','thick','8px 8px 8px 16px',R_S,'display: flex; align-items: center; gap: 12px')
    team=well(lab('Team · 5 tracked'),'regular','10px 14px')+member(TEAM[0],stack=True)+member(TEAM[2],stack=True)
    recipe=[('Shell',f'ink at {SHELL_A:.2f} · backdrop blur 44 px, saturate 170% · carries no text'),
     ('Well',f'ink at {WELL["thin"]:.2f} / {WELL["regular"]:.2f} / {WELL["thick"]:.2f} on the shell = {eff("thin"):.2f} / {eff("regular"):.2f} / {eff("thick"):.2f} behind the text'),
     ('Edge','1 px white 0.26 · top highlight white 0.55 with a sheen fading by mid-height · bottom shade black 0.30'),
     ('Ring and shadow','1 px black 0.42 outside, so the edge holds on snow · shadow 0 2 4 and 0 18 44'),
     ('Plate','ink at 0.88, never blurred · labels and controls placed straight on the terrain'),
     ('Selected','light fill 0.94 with dark text · tabs, chips, segments; a white bar on rows')]
    rec=''.join(f'<div style="display: flex; gap: 10px; align-items: flex-start; padding: 5px 0">{num(i+1)}<div style="display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap"><span style="font-size: 13.5px; font-weight: 600; color: {T1}; width: 118px">{a}</span></div><span style="flex: 1; font-size: 12.5px; line-height: 1.4; color: {T2}">{b}</span></div>' for i,(a,b) in enumerate(recipe))
    mid=well(f'<div style="display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 4px">{sec("The recipe, numbered as on the specimen above",T1,13.5)}</div>{rec}','thick','12px 16px 8px',R_S,'flex: 1')
    mid2=well(f'''{sec('Reader setting',T1,13.5)}
<div role="group" aria-label="Panel transparency" style="display: flex; gap: 2px; padding: 3px; border: 1px solid {CTRL}; border-radius: {PILL}px">{segs(['Glass','Tinted','Solid'],0,44,14,10)}</div>
<div style="font-size: 12.5px; line-height: 1.45; color: {T2}"><span style="color: {T1}; font-weight: 600">Tinted</span>: no blur; the shell rises to {SHELL_LITE:.2f}. <span style="color: {T1}; font-weight: 600">Solid</span>: opaque. The wells never change. Solid always wins, and the system settings for less transparency, more contrast and forced colours are followed where the browser reports them.</div>''','thick','12px 14px',R_S,'width: 262px; display: flex; flex-direction: column; gap: 10px')
    toks=[('Text 1',T1),('Text 2',T2),('Text 3',T3),('Cyan, people',CY),('Amber',AM),('Alert',ALERT)]
    def cell(tok,w):
        v=ratio_on(tok,w); ok=v>=4.5
        return f'<td style="text-align: right; padding: 4px 0 4px 6px; border-bottom: 1px solid {HAIR}; {M}; font-size: 12.5px; font-weight: 500; color: {T1 if ok else T2}">{v:.1f}{"" if ok else " ✕"}</td>'
    trs=''.join(f'<tr><th scope="row" style="text-align: left; padding: 4px 0; border-bottom: 1px solid {HAIR}; font-size: 13px; font-weight: 500; color: {T1}; white-space: nowrap"><span style="display: inline-block; width: 10px; height: 10px; border-radius: 5px; background: {c}; margin-right: 9px"></span>{n}</th>{cell(c,"thin")}{cell(c,"regular")}{cell(c,"thick")}{cell(c,"plate")}</tr>' for n,c in toks)
    sw=lambda c,n,v: f'<div style="display: flex; flex-direction: column; gap: 5px; width: 76px"><div style="height: 40px; border-radius: {R_S}px; background: {c}; border: 1px solid {HAIR2}; box-sizing: border-box"></div><span style="font-size: 12.5px; font-weight: 600; color: {T1}">{n}</span><span style="{M}; font-size: 12px; color: {T2}">{v}</span></div>'
    radii=''.join(f'<div style="display: flex; flex-direction: column; gap: 5px; align-items: flex-start"><div style="width: 64px; height: 40px; border: 1.5px solid {T1}; border-right: 0; border-bottom: 0; border-top-left-radius: {min(r,40)}px; box-sizing: border-box"></div><span style="{M}; font-size: 12.5px; font-weight: 500; color: {T1}">{lbl}</span><span style="font-size: 12px; color: {T2}">{n}</span></div>' for r,lbl,n in [(R_S,'10','well, plate, control'),(R_M,'18','panel shell'),(PILL,'pill','bar, chip, tab')])
    right=well(f'''{sec('Colour',T1,13.5)}
<div style="display: flex; gap: 8px">{sw('#0A0E14','Ink','10 14 20')}{sw(T1,'Text 1',T1)}{sw(T2,'Text 2',T2)}{sw(T3,'Text 3',T3)}{sw(AM,'Amber',AM)}{sw(CY,'Cyan',CY)}</div>
<div style="font-size: 12.5px; line-height: 1.45; color: {T2}"><span style="color: {T1}; font-weight: 600">Amber</span>: the route, the one primary action, safety labels. <span style="color: {T1}; font-weight: 600">Cyan</span>: people only, always a circle. Route sections are squares marked S1 to S8.</div>
<div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">{primary('Add log entry')}{ghost('Sources (3)')}{safety('Sample data')}{badge('3',False)}{badge('4',True)}<svg width="32" height="24" viewBox="-16 -12 32 24" aria-hidden="true">{secmark(0,0,'4')}</svg></div>''','thick','14px 16px',R_S,'display: flex; flex-direction: column; gap: 10px')
    right+=well(f'''{sec('Type',T1,13.5)}
<div style="display: flex; align-items: baseline; gap: 14px"><span style="{H}; font-weight: 600; font-size: 38px; line-height: 1; color: {T1}">4:12</span><span style="{H}; font-weight: 600; font-size: 21px; color: {T1}">Summit push, day 2</span></div>
<div style="font-size: 12.5px; color: {T2}">Space Grotesk 600 for headings and the one large figure. Inter for everything read as a sentence; 12 px is the smallest size on any board.</div>
<div style="display: flex; align-items: baseline; gap: 14px"><span style="{M}; font-size: 14px; font-weight: 500; color: {T1}">range 28–46 km/h · median 34</span>{lab('One eyebrow a panel')}</div>
<div style="font-size: 12.5px; color: {T2}">JetBrains Mono for figures, ranges and clocks. Capitals in mono are kept to one eyebrow per panel and to safety labels.</div>''','regular','14px 16px',R_S,'display: flex; flex-direction: column; gap: 8px')
    right+=well(f'''<div style="display: flex; gap: 28px"><div style="display: flex; flex-direction: column; gap: 8px">{sec('Radius: three steps',T1,13.5)}<div style="display: flex; gap: 14px">{radii}</div></div>
<div style="display: flex; flex-direction: column; gap: 8px">{sec('Space',T1,13.5)}<div style="font-size: 12.5px; line-height: 1.5; color: {T2}">Float margin 24<br>Shell rim 10, gap 8<br>Well padding 12 to 16<br>Controls 44 px or more</div></div></div>''','regular','14px 16px')
    right+=well(f'''{sec('Contrast over pure white, no blur, by well',T1,13.5)}
<table class="t"><thead><tr>{TH('Token',36,'left')}{TH('Thin',16)}{TH('Regular',16)}{TH('Thick',16)}{TH('Plate',16)}</tr></thead><tbody>{trs}</tbody></table>
<div style="font-size: 12.5px; line-height: 1.45; color: {T2}">WCAG 2 ratio from the tint alone. ✕ is under 4.5:1 and is not used on that well: thin takes text 1 only; regular takes text 1, text 2 and cyan; thick and plate take everything.</div>''','thick','14px 16px',R_S,'display: flex; flex-direction: column; gap: 8px')
    cx,cy=556,150   # card origin
    tx,ty=980,150
    pins=pin(cx+4,cy+210,1)+pin(cx+340,cy+112,2)+pin(cx+250,cy+1,3)+pin(cx+391,cy+470,4)+pin(tx+262,ty+372,5)+pin(tx+12,ty+432,6)
    return f'''{img(STORM,ALT_STORM)}{atmos()}
{shell('left: 28px; top: 28px; width: 460px',left)}
<div data-cov="1" style="position: absolute; left: 520px; top: 36px; padding: 7px 12px; border-radius: {R_S}px; {PLATE}; display: flex; align-items: baseline; gap: 10px"><span style="font-size: 13.5px; font-weight: 600; color: {T1}">The material at real size</span></div>
{navpill('Live','left: 760px; top: 28px',px=14)}
{shell(f'left: {cx}px; top: {cy}px; width: 392px',card,tag='div')}
{shell(f'left: {tx}px; top: {ty}px; width: 300px',team,tag='div')}
{plate(tx+10,ty+358,'Camp 4 · South Col','7,906–8,016 m')}
<div style="position: absolute; left: {tx+34}px; top: {ty+410}px; display: flex; gap: 8px">{chipbtn('Route',True)}{chipbtn('Hazards')}</div>
{pins}
{shell('left: 520px; bottom: 28px; width: 780px',mid+mid2,row=True,tag='div')}
{shell('right: 28px; top: 28px; width: 564px',right)}'''

# ================================================================ board 7: Unreal
def mini(x,y,mode,title,sub,flag,W=900,Hh=440):
    f=mapper(PTS_HERO,W,0,-36); c3=between(f,'Bal','s2',0.5)
    s=f'<svg viewBox="0 0 {W} {Hh}" role="img" aria-label="Unreal viewport with the route and one climber" style="position: absolute; left: 0; top: 0; width: {W}px; height: {Hh}px">{routeline(f,ORDER,AM,2.5,mid="u"+mode)}{person(*c3,"3")}</svg>'
    team=well(lab('Team · 5 tracked'),'regular','8px 12px')+member(TEAM[0],stack=True,pad='7px 10px')+member(TEAM[2],False,stack=True,pad='7px 10px')
    turn=well(f'{sec("Turnaround")}<div style="display: flex; align-items: baseline; gap: 8px"><span style="{H}; font-weight: 600; font-size: 32px; line-height: 1; color: {T1}">4:12</span><span style="font-size: 12.5px; color: {T2}">until 11:00</span></div><div style="font-size: 12px; line-height: 1.4; color: {T2}">The early end of a range is not a guaranteed floor.</div>','thick','10px 12px',R_S,'display: flex; flex-direction: column; gap: 5px')
    wind=well(f'{sec("Summit wind (sample) · range 28–46 km/h · median 34")}<div style="height: 20px; position: relative"><div style="position: absolute; left: 0; right: 0; top: 9px; height: 3px; border-radius: 2px; background: rgba(255,255,255,0.26)"></div><div style="position: absolute; left: 0; width: 38%; top: 9px; height: 3px; border-radius: 2px; background: {CY}"></div><div style="position: absolute; left: 38%; top: 2px; width: 16px; height: 16px; border-radius: 8px; background: {T1}; margin-left: -8px; box-shadow: 0 0 0 1px rgba(0,0,0,0.5)"></div></div>','thick','8px 12px 6px',R_S,'display: flex; flex-direction: column; gap: 3px')
    # the top-left corner of the team panel, enlarged four times: the one place the two states differ most
    zx,zy,zs=2,292,4
    zoom=f'''<div aria-hidden="true" style="position: absolute; right: 10px; bottom: 10px; width: 224px; height: 176px; border-radius: {R_S}px; overflow: hidden; box-shadow: 0 0 0 1px rgba(0,0,0,0.6), 0 0 0 2.5px {T1}, 0 8px 24px rgba(0,0,0,0.5)"><div style="position: absolute; left: {-zx*zs}px; top: {-zy*zs}px; width: {W}px; height: {Hh}px; transform: scale({zs}); transform-origin: 0 0">{img(HERO,ALT_HERO,0,-36,W)}{shell('left: 10px; top: 78px; width: 252px',well('','regular','0',R_S,'height: 34px')+well('','regular','0',R_S,'height: 90px')+well('','regular','0',R_S,'height: 96px'),R_M,8,6,mode,'div')}</div></div>
<div style="position: absolute; right: 10px; bottom: 10px; width: 224px; padding: 5px 10px; border-radius: 0 0 {R_S}px {R_S}px; background: {rgba(INK,0.90)}; box-sizing: border-box; font-size: 12.5px; font-weight: 600; color: {T1}">Panel corner ×4, text left out</div>'''
    inner=f'''{img(HERO,ALT_HERO,0,-36,W)}{atmos(W,Hh,False)}{s}
{navpill('Live','left: 50%; top: 10px; transform: translateX(-50%)',mode,44,11)}
{shell('right: 10px; top: 10px',well(safety('Sample data'),'thick','0 16px',PILL,'display: flex; align-items: center; height: 44px'),PILL,6,0,mode,'div')}
{shell('left: 10px; top: 78px; width: 252px',team,R_M,8,6,mode,'div')}
{shell('right: 10px; top: 78px; width: 232px',turn,R_M,8,6,mode,'div')}
{shell('left: 274px; right: 254px; bottom: 10px',wind,R_M,8,6,mode,'div')}{zoom}'''
    return f'''<div style="position: absolute; left: {x}px; top: {y}px; width: {W}px; height: {Hh}px; border-radius: {R_M}px; overflow: hidden; box-shadow: 0 0 0 1px rgba(255,255,255,0.20), 0 20px 50px rgba(0,0,0,0.5)">{inner}</div>
<div style="position: absolute; left: {x}px; top: {y+Hh+14}px; width: {W}px; display: flex; gap: 16px; align-items: flex-start"><span style="flex: none; height: 30px; display: flex; align-items: center; padding: 0 12px; border-radius: {R_S}px; border: 1px solid {CTRL}; {M}; font-size: 12px; font-weight: 500; color: {T1}; white-space: nowrap">{flag}</span><div style="display: flex; flex-direction: column; gap: 3px"><span style="font-size: 15.5px; font-weight: 600; color: {T1}">{title}</span><span style="font-size: 13px; line-height: 1.45; color: {T2}">{sub}</span></div></div>'''
def unreal_board():
    layer=lambda i,t,s,c: f'<div style="display: flex; gap: 12px; padding: 9px 0; border-top: 1px solid {HAIR}"><span style="width: 30px; height: 22px; border-radius: 5px; flex: none; margin-top: 2px; {c}; box-sizing: border-box"></span><div style="display: flex; flex-direction: column; gap: 1px"><span style="font-size: 13.5px; font-weight: 600; color: {T1}"><span style="{M}; font-weight: 500; color: {T2}">{i}</span>&nbsp; {t}</span><span style="font-size: 12.5px; line-height: 1.4; color: {T2}">{s}</span></div></div>'
    layers=layer(4,'Glass panels (the page)','Shell tint, wells, edges, shadows and all text.',f'background: {rgba(INK,0.88)}; border: 1px solid {CTRL}')+layer(3,'Transparent browser widget','embed=overlay. The page and the map hole are transparent.','border: 1.5px dashed '+T2)+layer(2,'Engine blur under each shell','Optional. The page sends each shell’s rectangle and radius; Unreal blurs the viewport there. It does not dim it, and need not.',f'background: rgba(255,255,255,0.22); border: 1px solid {HAIR2}')+layer(1,'Unreal 3D viewport','Terrain, route, markers and hazard bands.','background: linear-gradient(135deg, #8A6A4A, #D8DDE4)')
    wl=f'{WELL["thin"]:.2f} / {WELL["regular"]:.2f} / {WELL["thick"]:.2f}'
    modes=[('Overlay, host reports blur','full',f'{SHELL_A:.2f}','by Unreal'),('Overlay, no blur (default)','lite',f'{SHELL_LITE:.2f}','none'),('Docked panels','solid','opaque','none'),('Standalone web page','full',f'{SHELL_A:.2f}','by the browser')]
    mr=''.join(f'<tr><th scope="row" style="text-align: left; padding: 7px 8px 7px 0; border-bottom: 1px solid {HAIR}; font-size: 13px; font-weight: 500; color: {T1}">{a}</th><td style="padding: 7px 8px 7px 0; border-bottom: 1px solid {HAIR}; {M}; font-size: 12.5px; font-weight: 500; color: {T1}">{b}</td><td style="padding: 7px 8px 7px 0; border-bottom: 1px solid {HAIR}; {M}; font-size: 12.5px; color: {T1}; white-space: nowrap">{c}</td><td style="padding: 7px 0; border-bottom: 1px solid {HAIR}; font-size: 12.5px; color: {T2}">{d}</td></tr>' for a,b,c,d in modes)
    steps=(0.28,0.62,0.76,0.86)
    cal=f'<div style="display: flex; padding-left: 1px">'+''.join(f'<span style="width: 70px; text-align: center; {M}; font-size: 12.5px; font-weight: 500; color: {T1}">{a:.2f}</span>' for a in steps)+'</div>'
    for bgc,nm in (('#FFFFFF','over white'),('#808080','over grey'),('#000000','over black')):
        cal+=f'<div style="display: flex; align-items: center; gap: 12px"><div style="display: flex; border-radius: 6px; overflow: hidden; background: {bgc}; border: 1px solid {HAIR2}">'+''.join(f'<div style="width: 70px; height: 32px; background: {rgba(INK,a)}; box-shadow: inset -1px 0 0 rgba(128,128,128,0.6)"></div>' for a in steps)+f'</div><span style="font-size: 12.5px; color: {T2}">{nm}</span></div>'
    opens=[('Open item 1 in BRIDGE.md','Whether the widget can be transparent over the viewport, and pass clicks through the hole, is unanswered. Until then, ship docked panels.'),
     ('The page cannot frost the scene','backdrop-filter blurs only what the browser painted, so the overlay starts tinted and waits for the host.'),
     ('Alpha may not arrive as written','Premultiplied-alpha fringes and gamma shifts are reported. Measure the calibration card first.'),
     ('Old Chromium in the widget','Written for Chromium 90: no :has(), no prefers-reduced-transparency. The app carries its own Glass / Tinted / Solid setting.')]
    op=''.join(f'<div style="display: flex; flex-direction: column; gap: 2px; padding: 8px 0; border-top: 1px solid {HAIR}"><span style="font-size: 13.5px; font-weight: 600; color: {T1}">{a}</span><span style="font-size: 12.5px; line-height: 1.4; color: {T2}">{b}</span></div>' for a,b in opens)
    box=lambda x,w,inner: f'<section style="position: absolute; left: {x}px; top: 712px; width: {w}px; height: 344px; padding: 16px 20px; display: flex; flex-direction: column; gap: 8px; background: #0E131B; border: 1px solid {HAIR2}; border-radius: {R_M}px; box-sizing: border-box; overflow: hidden">{inner}</section>'
    bt=lambda t,c=T1: f'<div style="font-size: 14px; font-weight: 600; color: {c}">{t}</div>'
    return f'''<div style="position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; background: radial-gradient(1400px 800px at 50% 30%, #151C26 0%, #0A0D10 70%)"></div>
<div style="position: absolute; left: 48px; top: 30px; width: 1824px; display: flex; flex-direction: column; gap: 6px">
<div style="{M}; font-size: 12.5px; font-weight: 500; letter-spacing: 0.14em; color: {AM}">GLASS IN UNREAL · OVERLAY EMBED</div>
<div style="display: flex; align-items: baseline; gap: 40px"><h1 style="margin: 0; flex: none; {H}; font-weight: 600; font-size: 36px; line-height: 1.1; letter-spacing: -0.015em; color: {T1}">The frost is Unreal’s job. The contrast is ours.</h1>
<div style="font-size: 14px; line-height: 1.45; color: {T2}">The page is a transparent sheet over the 3D viewport and cannot blur pixels it did not paint. So the wells alone carry the contrast, and the shell gets real frost only if the engine draws it underneath.</div></div></div>
{mini(48,138,'full','With engine blur','The browser’s own blur stands in for Unreal’s here. Shell at '+f'{SHELL_A:.2f}'+': the rims and gutters show the blurred mountain, and the wells pick up its colour.','data-glass="full"')}
{mini(972,138,'lite','Fallback: tinted, no blur','Nothing blurs the scene, so the shell rises to '+f'{SHELL_LITE:.2f}'+' and reads as smoked glass with sharp terrain in the rims. The wells are unchanged. This is the default until the host says it is blurring.','data-glass="lite"')}
{box(48,430,bt('Layer stack, front to back')+'<div>'+layers+'</div>')}
{box(494,400,bt('Calibration card: measure in a screenshot')+'<div style="display: flex; flex-direction: column; gap: 6px; align-items: flex-start; margin-top: 2px">'+cal+'</div>'+f'<div style="font-size: 12.5px; line-height: 1.4; color: {T2}">The four tints the design relies on: shell, tinted shell, and the regular and thick tint behind text. If the sampled greys differ from the web page’s, shift the tints before release.</div><div style="margin-top: auto; padding-top: 8px; border-top: 1px solid {HAIR}; font-size: 12.5px; line-height: 1.4; color: {T2}"><span style="font-weight: 600; color: {T1}">Docked panels (embed=panel)</span> have no scene behind the page: solid ink, same wells, edges and type.</div>')}
{box(910,470,bt('Which glass, where')+f'<table class="t"><thead><tr>{TH("Host",40,"left")}{TH("data-glass",18,"left")}{TH("Shell tint",17,"left")}{TH("Blur",25,"left")}</tr></thead><tbody>{mr}</tbody></table><div style="font-size: 12.5px; line-height: 1.45; color: {T2}">Wells are {wl} in every mode, so the tint behind text over pure white is never under {eff("thin"):.2f} / {eff("regular"):.2f} / {eff("thick"):.2f}. No mode relies on the scene being dimmed. Overlay starts in lite and moves to full only when the host reports it is blurring. A reader’s Solid setting always wins.</div>')}
{box(1396,476,bt('Not yet verified in Unreal')+'<div>'+op+'</div>')}'''

# ================================================================ write boards
ALL={'Glass Direction.dc.html':('Glass direction','direction_board'),'Glass Live.dc.html':('Glass · Live','live_board'),'Glass Hazards.dc.html':('Glass · Hazards','haz_board'),'Glass Replay.dc.html':('Glass · Replay','replay_board'),'Glass Bright and Night.dc.html':('Glass · Bright and night','bn_board'),'Glass Phone.dc.html':('Glass · Phone','phone_board'),'Glass in Unreal.dc.html':('Glass in Unreal','unreal_board')}
files={fn:(t,globals()[b]) for fn,(t,b) in ALL.items() if b in globals()}
for fn,(t,b) in files.items():
    open(os.path.join(OUT,fn),'w').write(page(t,b()))
pos={}
for i,fn in enumerate(ALL): pos[fn]=(2000*(i%4), 2400+1200*(i//4))
json.dump({"boards":{fn:{"x":x,"y":y,"w":1920,"h":1080,"title":ALL[fn][0]} for fn,(x,y) in pos.items()},"order":list(pos)},open(os.path.join(HERE,'canvas-add.json'),'w'),indent=1)
for fn in files: print(fn,len(open(os.path.join(OUT,fn)).read()))
