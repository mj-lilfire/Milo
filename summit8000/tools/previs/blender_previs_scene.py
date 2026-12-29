import numpy as np, bpy, json, sys, math, time
from scipy import ndimage
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
D='/tmp/claude-0/s/254526353871/scratchpad/dem/'
OUT='/tmp/claude-0/s/254526353871/scratchpad/render/'
args=dict(a.split('=') for a in sys.argv[1:])
SHOT=args.get('shot','hero'); RES=float(args.get('res','0.25')); SAMPLES=int(args.get('samples','32')); UP=float(args.get('up','1'))
LAT0,LON0=27.98917,86.92556
KX=math.cos(math.radians(LAT0))*111.32; KY=110.95
def xy(lat,lon): return (lon-LON0)*KX,(lat-LAT0)*KY
full=np.load(D+'full.npy')
# crop region km
X0,X1,Y0,Y1=-24,17,-19,16
c0=int((LON0+X0/KX-86)*3600); c1=int((LON0+X1/KX-86)*3600)
r0=int((29-(LAT0+Y1/KY))*3600); r1=int((29-(LAT0+Y0/KY))*3600)
h=full[r0:r1,c0:c1]
if UP!=1: h=ndimage.zoom(h,UP,order=3)
H,W=h.shape
# sub-DEM detail: fractal noise weighted by slope
rng=np.random.default_rng(7)
def fbm(shape,base,octs,ridged=False):
    out=np.zeros(shape,np.float32); amp=1
    for o in range(octs):
        n=max(2,int(base*2**o)); g=rng.standard_normal((int(n*shape[0]/shape[1])+2,n+2)).astype(np.float32)
        z=ndimage.zoom(g,(shape[0]/g.shape[0],shape[1]/g.shape[1]),order=3)[:shape[0],:shape[1]]
        if z.shape!=shape: z=np.pad(z,((0,shape[0]-z.shape[0]),(0,shape[1]-z.shape[1])),mode='edge')
        if ridged: z=1-np.abs(z)
        out+=z*amp; amp*=0.5
    return out
px=(X1-X0)*1000/W
h=h+0.7*(h-ndimage.gaussian_filter(h,90/px))
gy,gx=np.gradient(h,px)
slope=np.sqrt(gx**2+gy**2)
wgt=np.clip((slope-0.35)/0.6,0,1)
P=130.0
wt=np.clip((slope-0.62)/0.45,0,1)
t=(h+fbm(h.shape,40,4)*320)/P; fr=t-np.floor(t)
delta=P*(np.clip((fr-0.55)/0.45,0,1)-fr)
t2=(h+fbm(h.shape,90,3)*200)/47.0; fr2=t2-np.floor(t2)
delta=delta+0.5*47*(np.clip((fr2-0.5)/0.5,0,1)-fr2)
h=h+wt*delta*0.85+wgt*(fbm(h.shape,110,5,True)*16+fbm(h.shape,400,2)*4)+fbm(h.shape,200,3)*2.0
gy,gx=np.gradient(ndimage.gaussian_filter(h,0.8),px)
sdeg=np.degrees(np.arctan(np.sqrt(gx**2+gy**2)))
curv=ndimage.laplace(ndimage.gaussian_filter(h,35/px))/px*60
score=(52-sdeg)/4.0+np.clip(curv,-3,3)*0.35+fbm(h.shape,1400,3)*0.45+np.clip((h-6300)/700,0,1)*0.8
snowmask=1/(1+np.exp(-score*1.6))
altf=np.clip((h+fbm(h.shape,40,3)*120-5250)/450,0,1)
flat=np.clip((14-sdeg)/8,0,1)*np.clip((h-4950)/300,0,1)   # glacier floors
snowmask=np.maximum(snowmask*altf,flat*0.85).astype(np.float32)
print('snow frac',snowmask.mean(),'slope med',np.median(sdeg),flush=True)
xs=np.linspace(X0,X1,W,dtype=np.float32); ys=np.linspace(Y1,Y0,H,dtype=np.float32)
XX,YY=np.meshgrid(xs,ys)
co=np.stack([XX,YY,h/1000],-1).reshape(-1,3)
bpy.ops.wm.read_factory_settings(use_empty=True)
me=bpy.data.meshes.new('terrain')
me.vertices.add(H*W); me.vertices.foreach_set('co',co.ravel())
idx=np.arange(H*W,dtype=np.int32).reshape(H,W)
q=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
nq=len(q)
me.loops.add(nq*4); me.loops.foreach_set('vertex_index',q.ravel())
me.polygons.add(nq); me.polygons.foreach_set('loop_start',np.arange(nq,dtype=np.int32)*4)
try: me.polygons.foreach_set('loop_total',np.full(nq,4,np.int32))
except Exception as e: pass
me.update(); me.polygons.foreach_set('use_smooth',np.ones(nq,bool))
ob=bpy.data.objects.new('terrain',me); bpy.context.scene.collection.objects.link(ob)
at=me.attributes.new('snow','FLOAT','POINT'); at.data.foreach_set('value',snowmask.ravel()); print('mesh',H,W,nq,flush=True)
def hat(x,y):
    c=(x-X0)/(X1-X0)*(W-1); r=(Y1-y)/(Y1-Y0)*(H-1)
    return float(ndimage.map_coordinates(h,[[r],[c]],order=1)[0])/1000
# ---------- material
mat=bpy.data.materials.new('m'); mat.use_nodes=True; nt=mat.node_tree; N=nt.nodes; L=nt.links
for n in list(N): N.remove(n)
def node(t,**kw):
    n=N.new(t)
    for k,v in kw.items(): setattr(n,k,v)
    return n
def math_(op,a,b=None,c=None):
    n=node('ShaderNodeMath',operation=op)
    for i,v in enumerate([a,b,c]):
        if v is None: continue
        if isinstance(v,(int,float)): n.inputs[i].default_value=v
        else: L.new(v,n.inputs[i])
    return n.outputs[0]
def smooth(e0,e1,x):
    n=node('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP'); n.inputs[1].default_value=e0; n.inputs[2].default_value=e1
    L.new(x,n.inputs[0]); return n.outputs[0]
def noise(scale,detail=8,rough=0.55,vec=None):
    n=node('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough
    L.new(vec or tc.outputs['Object'],n.inputs['Vector']); return n
def ramp(fac,stops):
    n=node('ShaderNodeValToRGB'); e=n.color_ramp.elements
    while len(e)<len(stops): e.new(0.5)
    for el,(p,c) in zip(e,stops): el.position=p; el.color=c
    L.new(fac,n.inputs[0]); return n
def mix(f,a,b):
    n=node('ShaderNodeMix',data_type='RGBA')
    if isinstance(f,float): n.inputs[0].default_value=f
    else: L.new(f,n.inputs[0])
    for i,v in ((6,a),(7,b)):
        if isinstance(v,tuple): n.inputs[i].default_value=v
        else: L.new(v,n.inputs[i])
    return n.outputs[2]
tc=node('ShaderNodeTexCoord'); geo=node('ShaderNodeNewGeometry')
sx=node('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'],sx.inputs[0]); nz=sx.outputs['Z']
sp=node('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'],sp.inputs[0]); alt=sp.outputs['Z']
n_big=noise(1.2,6); n_mid=noise(9,10,0.6); n_fine=noise(70,10,0.65)
sa=node('ShaderNodeAttribute',attribute_name='snow')
sm=math_('ADD',sa.outputs['Fac'],math_('MULTIPLY',math_('SUBTRACT',n_fine.outputs['Fac'],0.5),0.4))
sm=math_('ADD',sm,math_('MULTIPLY',math_('SUBTRACT',noise(320,6,0.6).outputs['Fac'],0.5),0.35))
snow=smooth(0.44,0.56,sm)
altp=math_('ADD',alt,math_('MULTIPLY',math_('SUBTRACT',n_big.outputs['Fac'],0.5),0.25))
# rock colour with strata + Yellow Band
st=node('ShaderNodeTexWave',wave_type='BANDS',bands_direction='Z'); st.inputs['Scale'].default_value=7; st.inputs['Distortion'].default_value=6; st.inputs['Detail'].default_value=6; st.inputs['Detail Scale'].default_value=2
L.new(tc.outputs['Object'],st.inputs['Vector'])
rockc=ramp(n_mid.outputs['Fac'],[(0.25,(0.028,0.026,0.027,1)),(0.6,(0.065,0.058,0.054,1)),(0.85,(0.125,0.11,0.098,1))]).outputs[0]
rockc=mix(math_('MULTIPLY',st.outputs['Fac'],0.35),rockc,(0.085,0.072,0.065,1))
yb=math_('MULTIPLY',smooth(8.05,8.2,altp),math_('SUBTRACT',1.0,smooth(8.38,8.5,altp)))
rockc=mix(math_('MULTIPLY',yb,0.6),rockc,(0.24,0.185,0.115,1))
low=math_('SUBTRACT',1.0,smooth(4.9,5.5,altp))
rockc=mix(math_('MULTIPLY',low,0.8),rockc,mix(n_fine.outputs['Fac'],(0.13,0.105,0.085,1),(0.25,0.21,0.17,1)))
snowc=mix(n_big.outputs['Fac'],(0.86,0.89,0.93,1),(0.93,0.94,0.95,1))
# blue glacier ice on steep snowy bits
col=mix(snow,rockc,snowc)
b=node('ShaderNodeBsdfPrincipled'); L.new(col,b.inputs['Base Color'])
L.new(mix(snow,(0.85,0.85,0.85,1),(0.5,0.5,0.5,1)),b.inputs['Roughness'])
try: b.inputs['Specular IOR Level'].default_value=0.3
except: pass
bh=math_('ADD',math_('MULTIPLY',n_fine.outputs['Fac'],math_('ADD',math_('MULTIPLY',snow,-0.75),1.0)),math_('MULTIPLY',n_mid.outputs['Fac'],1.5))
bump=node('ShaderNodeBump'); bump.inputs['Strength'].default_value=0.6; bump.inputs['Distance'].default_value=0.004
L.new(bh,bump.inputs['Height']); L.new(bump.outputs[0],b.inputs['Normal'])
o=node('ShaderNodeOutputMaterial'); L.new(b.outputs[0],o.inputs[0]); me.materials.append(mat)
# ---------- shots
SH={
 'hero': dict(cloud=1,cam=(-9.3,0.5,6.75),tgt=(-0.5,-1.3,7.5),lens=46,sun_el=9,sun_az=255,sun_w=200,sun_c=(1,0.62,0.34),exp=-4.2,haze=0.004),
 'route':dict(cam=(-11.5,1.2,9.6),tgt=(-1.2,-1.4,6.9),lens=44,sun_el=42,sun_az=215,sun_w=240,exp=-5.3,haze=0.003),
 'storm':dict(cam=(-11.5,1.2,9.6),tgt=(-1.2,-1.4,6.9),lens=44,sun_el=14,sun_az=240,sun_w=170,sun_c=(1,0.74,0.5),exp=-4.4,haze=0.012,cloud=1),
 'south':dict(cam=(-3.0,-12.5,8.6),tgt=(0.2,-1.0,7.6),lens=50,sun_el=16,sun_az=110,exp=-4.9,haze=0.009),
}[SHOT]
sc=bpy.context.scene
cam=bpy.data.cameras.new('c'); cam.lens=SH['lens']; cam.clip_end=500; cam.clip_start=0.01
co_=bpy.data.objects.new('c',cam); sc.collection.objects.link(co_); sc.camera=co_
co_.location=SH['cam']; d=Vector(SH['tgt'])-Vector(SH['cam']); co_.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
# world
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; wn=w.node_tree
sky=wn.nodes.new('ShaderNodeTexSky')
for t in ('MULTIPLE_SCATTERING','NISHITA'):
    try: sky.sky_type=t; break
    except Exception as e: pass
print('sky',sky.sky_type,flush=True)
sky.sun_elevation=math.radians(SH['sun_el']); sky.sun_rotation=math.radians(SH['sun_az'])
for k,v in (('altitude',6000.0),('air_density',1.0),('aerosol_density',0.6),('dust_density',0.6),('ozone_density',1.0),('sun_intensity',1.0)):
    try: setattr(sky,k,v)
    except Exception: pass
sky.sun_disc=False
el=math.radians(SH['sun_el']); az=math.radians(SH['sun_az'])   # az: compass bearing of the sun
sv=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el)))
sl=bpy.data.lights.new('sun','SUN'); sl.energy=SH.get('sun_w',650); sl.color=SH.get('sun_c',(1,0.96,0.9)); sl.angle=math.radians(0.6)
so=bpy.data.objects.new('sun',sl); sc.collection.objects.link(so); so.rotation_euler=sv.to_track_quat('Z','Y').to_euler()
bg=wn.nodes['Background']; wn.links.new(sky.outputs[0],bg.inputs[0])
# haze volume
bpy.ops.mesh.primitive_cube_add(size=1,location=((X0+X1)/2,(Y0+Y1)/2,6)); cube=bpy.context.object; cube.scale=(300,300,12)
vm=bpy.data.materials.new('v'); vm.use_nodes=True; vn=vm.node_tree
for n in list(vn.nodes): vn.nodes.remove(n)
vs=vn.nodes.new('ShaderNodeVolumeScatter'); vs.inputs['Density'].default_value=SH['haze']; vs.inputs['Color'].default_value=(0.62,0.76,1,1); vs.inputs['Anisotropy'].default_value=0.2
vo=vn.nodes.new('ShaderNodeOutputMaterial'); vn.links.new(vs.outputs[0],vo.inputs['Volume']); cube.data.materials.append(vm)
if SH.get('cloud'):
    bpy.ops.mesh.primitive_cube_add(size=1,location=((X0+X1)/2,(Y0+Y1)/2,5.55)); cl=bpy.context.object; cl.scale=(120,120,1.7)
    cm=bpy.data.materials.new('cl'); cm.use_nodes=True; cn=cm.node_tree
    for n in list(cn.nodes): cn.nodes.remove(n)
    ctc=cn.nodes.new('ShaderNodeTexCoord'); cmap=cn.nodes.new('ShaderNodeMapping'); cmap.inputs['Scale'].default_value=(40,40,1.2)
    cnz=cn.nodes.new('ShaderNodeTexNoise'); cnz.inputs['Scale'].default_value=1.0; cnz.inputs['Detail'].default_value=9; cnz.inputs['Roughness'].default_value=0.6
    cn.links.new(ctc.outputs['Object'],cmap.inputs[0]); cn.links.new(cmap.outputs[0],cnz.inputs['Vector'])
    sz=cn.nodes.new('ShaderNodeSeparateXYZ'); cn.links.new(ctc.outputs['Object'],sz.inputs[0])
    hm=cn.nodes.new('ShaderNodeMapRange'); hm.inputs[1].default_value=-0.1; hm.inputs[2].default_value=0.5; hm.inputs[3].default_value=0.34; hm.inputs[4].default_value=0.75
    cn.links.new(sz.outputs['Z'],hm.inputs[0])
    mr=cn.nodes.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[2].default_value=1.0; mr.inputs[3].default_value=0; mr.inputs[4].default_value=22
    cn.links.new(hm.outputs[0],mr.inputs[1]); cn.links.new(cnz.outputs['Fac'],mr.inputs[0])
    mr.inputs[2].default_value=0.80
    pv=cn.nodes.new('ShaderNodeVolumePrincipled'); pv.inputs['Color'].default_value=(1,1,1,1); pv.inputs['Anisotropy'].default_value=0.6
    cn.links.new(mr.outputs[0],pv.inputs['Density'])
    co2=cn.nodes.new('ShaderNodeOutputMaterial'); cn.links.new(pv.outputs[0],co2.inputs['Volume']); cl.data.materials.append(cm)
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SAMPLES; cy.use_denoising=True; cy.max_bounces=5; cy.volume_bounces=3 if SH.get('cloud') else 1
try: cy.denoiser='OPENIMAGEDENOISE'
except Exception as e: print('den',e)
sc.render.resolution_x=int(2400*RES); sc.render.resolution_y=int(1350*RES); sc.render.resolution_percentage=100
sc.render.threads_mode='FIXED'; sc.render.threads=4
sc.view_settings.view_transform='AgX'
try: sc.view_settings.look='AgX - Medium High Contrast'
except Exception as e: print('look',e)
sc.view_settings.exposure=SH['exp']
sc.render.image_settings.file_format='PNG'; sc.render.filepath=OUT+f'{SHOT}_{RES}.png'
# project route points
pts={'Base Camp':(28.0026,86.8528),'Camp 1':(27.9865,86.8760),'Camp 2':(27.9800,86.9020),'Camp 3':(27.9700,86.9195),'Camp 4':(27.9735,86.9300),'Balcony':(27.9800,86.9290),'South Summit':(27.9862,86.9262),'Summit':(LAT0,LON0),
 'Lhotse':(27.9617,86.9333),'Nuptse':(27.9672,86.8861),'i1':(27.9990,86.8590),'i2':(27.9935,86.8660),'i3':(27.9895,86.8710),'w1':(27.9835,86.8890),'l1':(27.9745,86.9110),'l2':(27.9690,86.9250),'s1':(27.9765,86.9300),'s2':(27.9832,86.9275)}
proj={}
bpy.context.view_layer.update()
for k,(la,lo) in pts.items():
    x,y=xy(la,lo); z=hat(x,y); v=world_to_camera_view(sc,co_,Vector((x,y,z+0.01)))
    proj[k]=dict(u=round(v.x,4),v=round(1-v.y,4),alt=round(z*1000))
json.dump(proj,open(OUT+f'{SHOT}_pts.json','w'),indent=1)
t=time.time(); bpy.ops.render.render(write_still=True); print('render s',time.time()-t)
