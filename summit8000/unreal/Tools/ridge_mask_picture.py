"""ridge_mask_picture.py <picture>...   Single pictures: the step of ridge_masks.py, with depth found by ray from the heights. Reads Renders/best/masks, writes Renders/best/masks_ridge; compare, then put into masks by hand."""
import sys,json,cv2,numpy as np,os
from scipy.ndimage import map_coordinates as mc
from scipy import ndimage as ndi
os.makedirs("Renders/best/masks_ridge",exist_ok=True)
for Q in sys.argv[1:]:
    J=json.load(open("Exports/pictures/%s.json"%Q));P=J["level"];n=4033;c=2016;s=json.load(open("../terrain/unreal/%s_unreal.json"%P))["extentKm"]*1000/4032;H=np.fromfile("Generated/%s_4033.f32"%P,"<f4").reshape(n,n)
    q=J["frames"][0];p=np.array(q["pos"])/100;y,t=np.radians(q["yaw"]),np.radians(q["pitch"]);fw=np.array([np.cos(t)*np.cos(y),np.cos(t)*np.sin(y),np.sin(t)]);r=np.array([-np.sin(y),np.cos(y),0]);u=np.array([-np.sin(t)*np.cos(y),-np.sin(t)*np.sin(y),np.cos(t)]);W,h=960,540;L=W/2/np.tan(np.radians(q["hfov"]/2))
    X,Y=np.meshgrid(np.arange(W)+.5,np.arange(h)+.5);D=(fw+((X-W/2)/L)[...,None]*r+((h/2-Y)/L)[...,None]*u).reshape(-1,3);D/=np.linalg.norm(D,axis=1,keepdims=True);d=np.full(len(D),1000.);j=np.arange(len(D));out=np.full(len(D),9e4)
    for i in range(4000):
        a=p+D[j]*d[j,None];e=a[:,2]-mc(H,[a[:,1]/s+c,a[:,0]/s+c],order=1,cval=0,mode="constant");hit=e<=0;out[j[hit]]=d[j[hit]];j2=~hit&(d[j]<45000)&~((a[:,2]>9000)&(D[j,2]>0));d[j]+=np.clip(e*.35,6,300);j=j[j2]
        if not len(j): break
    m=cv2.imread("Renders/best/masks/%s-cloud.png"%Q,0);MH,MW=m.shape;f=MW/1920;R=int(round(12*f));Z=cv2.resize(out.reshape(h,W).astype(np.float32),(MW,MH),interpolation=cv2.INTER_NEAREST);K=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*R+1,2*R+1))
    near=Z*1.3<cv2.dilate(Z,K);far=Z>cv2.erode(Z,K)*1.3;near&=~far;e5=int(5*f)|1;v=cv2.erode(np.where(near,m,255).astype(np.uint8),np.ones((e5,e5),np.uint8));dd,i=ndi.distance_transform_edt(~near,return_indices=True);T=far&(dd<=R);o=m.copy();o[T]=np.minimum(v[i[0][T],i[1][T]],m[T])
    cv2.imwrite("Renders/best/masks_ridge/%s-cloud.png"%Q,o);print(Q,m.shape,"changed %.2f%%"%(100*(o!=m).mean()),flush=True)
