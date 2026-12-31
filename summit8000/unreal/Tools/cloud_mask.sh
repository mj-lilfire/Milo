#!/usr/bin/env bash
# Sky matte and cloud mask of one best picture, for the overlay. Usage: Tools/cloud_mask.sh <view> <bv name> [width]
# Out: Renders/best/masks/<view>-sky.png (white = sky) and <view>-cloud.png (white = cloud hides what is behind it).
# Works in the test level and puts its file back afterwards; the app's levels are not touched.
cd /c/Milo/summit8000/unreal || exit 2; bash Tools/wait_for_app.sh; W=${3:-1920}; T=mask_$1; rm -rf "Renders/films/$T"
CAM=Generated/bv_$2.json; cp "$CAM" "$CAM.keep"
eval "$(python Tools/best_view.py $1 $W Generated/bv_$T.json | tr -d '\r')"; python - "$CAM" "Generated/bv_$T.json" <<'P' || exit 1
import json,sys
a,b=(json.load(open(f))["frames"][0] for f in sys.argv[1:3]); d=max(abs(a[k]-b[k]) for k in("yaw","pitch","hfov")); e=max(abs(x-y) for x,y in zip(a["pos"],b["pos"]))
print("camera same as the picture's" if d<1e-3 and e<10 else "CAMERA DIFFERS %g %g"%(d,e)); sys.exit(not(d<1e-3 and e<10))
P
M=$(python -c "import sys;print(''.join(w.capitalize() for w in sys.argv[1].split('-')))" $S8K_PEAK | tr -d '\r')
export S8K_MAP=${M}_Test S8K_CLOUD_NAME=S8K_M_CloudTest S8K_CLOUD_FINE=1 S8K_HAZE=0.42 S8K_CLOUD_LOOK=Clear; F=Content/Maps/$S8K_MAP.umap; [ -f $F ] || { echo "no test level"; exit 1; }
bash Tools/sky_only.sh $S8K_PEAK | tail -1 | cut -c1-200
LAY=$(sed -n 's/.*cloud look .* base \([0-9.]*\) km, depth \([0-9.]*\) km.*/{"baseKm": \1, "depthKm": \2}/p' Saved/S8K/apply_sky.txt | tail -1)
K=Generated/$S8K_MAP.umap.keep; cp $F $K; S0=$(md5sum < $F)
S8K_MASK=1 S8K_CAMERA_FILE=C:/Milo/summit8000/unreal/Generated/bv_$T.json S8K_RES=${W}x$(( W * 9 / 16 )) S8K_SAMPLES=16 S8K_FLY_QUALITY=spatial S8K_DEPTH=1 S8K_MIN_FREE_GB=60 \
 S8K_CVARS="r.VolumetricRenderTarget=0,r.BloomQuality=0,r.Tonemapper.Quality=0,r.LocalExposure=0,r.AmbientOcclusionLevels=0,r.VolumetricCloud.DistanceToSampleMaxCount=8" bash Generated/film_plain.sh $S8K_PEAK $T
cp $K $F; [ "$(md5sum < $F)" = "$S0" ] && { echo "test level put back"; rm $K; } || echo "TEST LEVEL NOT PUT BACK, copy in $K"
rm -f "$CAM.keep"; grep "mask scene\|RESULT" Saved/S8K/render_mrq.txt; ls Renders/films/$T Renders/films/$T/depth
echo "$LAY" > Renders/films/$T/layer.json; python Tools/cloud_mask.py $1
