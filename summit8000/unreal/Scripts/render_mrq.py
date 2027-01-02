"""Final-quality stills through Movie Render Queue.

One single-frame Level Sequence per shot, a CineCameraActor per shot, temporal sample
accumulation with anti-aliasing off, warm-up frames so Lumen, the sky light and the
cloud converge. Output goes to a new Renders/vNNN folder; nothing is overwritten.

Run with:  UnrealEditor.exe <uproject> -ExecCmds="py <this file>" -RenderOffscreen
(not -unattended, not -ExecutePythonScript: the render needs the editor to keep ticking).
"""
import datetime, json, math, os, sys, traceback
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

RENDERS = os.path.join(c.UNREAL_DIR, "Renders")
RES = (3840, 2160)
TEMPORAL_SAMPLES = 32
SEQ_DIR = "/Game/Sequences"
# id, camera (x km east, y km north, altitude m), target (same), focal length mm
ALL_SHOTS = [
    # Wide: the massif from the south-west at 9,800 m, with the ranges and cloud sea behind
    ("EV005_massif_southwest", (-14.0, -8.0, 9800.0), (12.0, 3.0, 5200.0), 30.0),
    # Hero: from the ground at Kala Patthar (camera 8 m above the 8 m terrain), full-frame 35 mm
    ("EV011_kala_patthar_hero", (-9.5, 0.8, 5622.0), (-2.0, -1.2, 6900.0), 35.0),
    ("EV010_kala_patthar", (-9.5, 0.8, 5650.0), (-0.3, -0.2, 8100.0), 50.0),
    ("EV015_above_kala_patthar", (-9.5, 0.75, 6750.0), (0.0, 0.0, 8000.0), 43.0),
    ("EV020_cwm_west", (-7.5, -0.5, 9600.0), (0.0, -0.6, 7900.0), 35.0),
    ("EV030_icefall", (-7.6, 2.3, 6300.0), (-5.2, 0.3, 5700.0), 50.0),
]
if c.PEAK != "everest":
    import s8k_views
    ALL_SHOTS = s8k_views.shots()          # per-peak bearings, lifted clear of the terrain
FLY = bool(os.environ.get("S8K_FLY"))            # one moving shot per peak, 1080p, written as a PNG sequence
FLY_SECONDS = float(os.environ.get("S8K_FLY_SECONDS", "24"))
FPS = 24
FLY_RANGE = tuple(int(v) for v in os.environ["S8K_FLY_RANGE"].split("-")) if os.environ.get("S8K_FLY_RANGE") else None   # e.g. 240-288
# S8K_FLY_QUALITY: "spatial" = every frame denoised alone (first films); "nfor" = denoiser that also reads neighbouring
# frames; "mblur" = real motion blur, all samples spread through the frame; "nfor+mblur" = both.
FLY_QUALITY = os.environ.get("S8K_FLY_QUALITY", "spatial")
if FLY:
    RES = (1920, 1080)
    TEMPORAL_SAMPLES = 16
if os.environ.get("S8K_CAMERA_STILL"):               # first frame of a film camera file, as a still called film_first
    _q = json.load(open(os.environ["S8K_CAMERA_STILL"], encoding="utf-8"))["frames"][int(os.environ.get("S8K_CAMERA_STILL_FRAME", "0"))]
    _p = [v / 100000.0 for v in _q["pos"]]; _y, _t = math.radians(_q["yaw"]), math.radians(_q["pitch"])
    ALL_SHOTS.append(("film_first", (_p[0], -_p[1], _p[2] * 1000.0),
                      (_p[0] + 10 * math.cos(_y) * math.cos(_t), -(_p[1] + 10 * math.sin(_y) * math.cos(_t)), (_p[2] + 10 * math.sin(_t)) * 1000.0),
                      18.0 / math.tan(math.radians(_q["hfov"] / 2.0))))
_want = [x for x in os.environ.get("S8K_SHOTS", "").split(",") if x]
SHOTS = [x for x in ALL_SHOTS if not _want or any(x[0].startswith(w) for w in _want)]
TEMPORAL_SAMPLES = int(os.environ.get("S8K_SAMPLES", TEMPORAL_SAMPLES))
if os.environ.get("S8K_RES"):                    # e.g. 1920x1080 for a test still
    RES = tuple(int(v) for v in os.environ["S8K_RES"].split("x"))


def dress(clean):
    """Clean plates: hide the plume (unless S8K_SHOW_PLUME=1) and the route overlay (unless S8K_ROUTE=1) while
    rendering, and always put both back afterwards so the viewer's level keeps them."""
    for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors():
        if isinstance(a, unreal.VolumetricCloud) and os.environ.get("S8K_NO_CLOUD") == "1":      # small proofs: open sky; the level is not saved
            a.set_actor_hidden_in_game(True); a.get_component_by_class(unreal.VolumetricCloudComponent).set_visibility(False)
        lb = a.get_actor_label()
        if lb.startswith("S8K_Plume"):
            a.set_actor_hidden_in_game(clean and os.environ.get("S8K_SHOW_PLUME") != "1")
        elif lb.startswith("S8K_Route"):
            a.set_actor_hidden_in_game(clean and (os.environ.get("S8K_ROUTE") != "1" or os.environ.get("S8K_CLEAN") == "1"))


MASK = os.environ.get("S8K_MASK") == "1"        # how much light gets through the cloud: every lamp off, ground and a far backdrop glowing white


def mask_level():
    """Turn the open level into a cloud mask scene. The caller must put the level's file back afterwards (Tools/cloud_mask.sh)."""
    assert (os.environ.get("S8K_MAP") or "").endswith("_Test"), "the cloud mask works in a test level only"
    mel = unreal.MaterialEditingLibrary; path = "/Game/Materials/S8K_M_MaskWhite"
    mat = unreal.EditorAssetLibrary.load_asset(path) if unreal.EditorAssetLibrary.does_asset_exist(path) else None
    if not mat:
        mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset("S8K_M_MaskWhite", "/Game/Materials", unreal.Material, unreal.MaterialFactoryNew())
        mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT); mat.set_editor_property("two_sided", True)
        k = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -300, 0); k.set_editor_property("constant", unreal.LinearColor(1000.0, 1000.0, 1000.0, 1.0))
        mel.connect_material_property(k, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR); mel.recompile_material(mat); unreal.EditorAssetLibrary.save_asset(path)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem); n = [0, 0]
    # The cloud's material in the level belongs to the sky controller, which goes: give the cloud a copy with the same settings.
    ctl = [a for a in eas.get_all_level_actors() if isinstance(a, unreal.S8KSkyController)][0]; g = ctl.get_editor_property; ip = "/Game/Materials/S8K_MI_MaskCloud"
    mi = unreal.EditorAssetLibrary.load_asset(ip) if unreal.EditorAssetLibrary.does_asset_exist(ip) else unreal.AssetToolsHelpers.get_asset_tools().create_asset("S8K_MI_MaskCloud", "/Game/Materials", unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    mel.set_material_instance_parent(mi, unreal.EditorAssetLibrary.load_asset("/Game/Materials/" + os.environ["S8K_CLOUD_NAME"]))
    sm = g("summit_km")
    for q, x in (("Cloud_GlobalCoverage", -0.4 + 1.15 * g("cloud_amount")), ("Collar", g("cloud_collar")), ("CollarRadiusM", g("collar_radius_km") * 1000.0), ("SummitXM", sm.x * 1000.0), ("SummitYM", -sm.y * 1000.0)):
        mel.set_material_instance_scalar_parameter_value(mi, q, x)
    mel.update_material_instance(mi)
    for a in eas.get_all_level_actors():
        if isinstance(a, unreal.VolumetricCloud):
            a.get_component_by_class(unreal.VolumetricCloudComponent).set_editor_property("material", mi)
        if isinstance(a, unreal.DirectionalLight):                 # the engine draws no cloud without a sun and an air: keep both, next to nothing
            a.light_component.set_editor_property("intensity", 1e-4)
        elif isinstance(a, unreal.SkyAtmosphere):
            k = a.get_component_by_class(unreal.SkyAtmosphereComponent)
            for q in ("rayleigh_scattering_scale", "mie_scattering_scale", "mie_absorption_scale", "other_absorption_scale"):
                k.set_editor_property(q, 1e-3)          # not nought: the cloud then divides by it
        elif isinstance(a, (unreal.S8KSkyController, unreal.Light, unreal.SkyLight, unreal.ExponentialHeightFog)):
            eas.destroy_actor(a); n[0] += 1
        elif isinstance(a, unreal.LandscapeProxy):
            a.set_editor_property("landscape_material", mat); n[1] += 1
        elif isinstance(a, unreal.StaticMeshActor):
            for i in range(a.static_mesh_component.get_num_materials()):
                a.static_mesh_component.set_material(i, mat)
            n[1] += 1
    b = eas.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0)); b.set_actor_label("S8K_MaskBackdrop")
    b.static_mesh_component.set_static_mesh(unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Sphere"))
    b.static_mesh_component.set_material(0, mat); b.set_actor_scale3d(unreal.Vector(900000.0, 900000.0, 900000.0))      # 450 km away: beyond the depth pass's far limit, so still sky there
    log("cloud mask scene: %d lights and airs removed, %d grounds white" % tuple(n))


state = {"handle": None, "executor": None, "out": None, "log": [], "started": False, "ticks": 0}


def log(msg):
    state["log"].append(str(msg))
    unreal.log("S8K_MRQ " + str(msg))


def finish(result):
    state["log"].append("RESULT: " + result)
    os.makedirs(c.OUT_DIR, exist_ok=True)
    with open(os.path.join(c.OUT_DIR, "render_mrq.txt"), "w") as f:
        f.write("\n".join(state["log"]))
    if state["handle"]:
        unreal.unregister_slate_post_tick_callback(state["handle"])
    try:
        dress(False)
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    except Exception as e:
        unreal.log_warning("S8K_MRQ could not restore the overlay actors: %s" % e)
    unreal.SystemLibrary.quit_editor()


def next_version_dir():
    os.makedirs(RENDERS, exist_ok=True)
    used = [int(d[1:]) for d in os.listdir(RENDERS) if d[:1] == "v" and d[1:].isdigit()]
    path = os.path.join(RENDERS, "v%03d" % (max(used, default=0) + 1))
    os.makedirs(path)
    return path


def look_at(frm, to):
    d = to - frm
    return unreal.Rotator(roll=0.0, pitch=math.degrees(math.atan2(d.z, math.hypot(d.x, d.y))),
                          yaw=math.degrees(math.atan2(d.y, d.x)))


def make_camera(shot):
    name, cp, tp, focal = shot
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    label = "S8K_Cam_" + name
    for a in eas.get_all_level_actors():
        if a.get_actor_label() == label:
            eas.destroy_actor(a)
    loc = c.km_to_world(*cp)
    cam = eas.spawn_actor_from_class(unreal.CineCameraActor, loc, look_at(loc, c.km_to_world(*tp)))
    cam.set_actor_label(label)
    comp = cam.get_cine_camera_component()
    fb = comp.get_editor_property("filmback")
    fb.set_editor_property("sensor_width", 36.0)
    fb.set_editor_property("sensor_height", 36.0 * RES[1] / RES[0])      # the picture's own shape: 20.25 (16:9 crop of full frame) or tall for phones; the width sets the view angle
    comp.set_editor_property("filmback", fb)
    comp.set_editor_property("current_focal_length", focal)
    comp.set_editor_property("current_aperture", 8.0)
    fs = comp.get_editor_property("focus_settings")
    fs.set_editor_property("focus_method", unreal.CameraFocusMethod.DISABLE)
    comp.set_editor_property("focus_settings", fs)
    # Stills are exposed a little brighter than the live sky controller's value (S8K_EXPOSURE stops, default
    # +0.6 for the other peaks): a photographer exposes snow scenes up. The camera's setting wins over the level's.
    stops = float(os.environ.get("S8K_EXPOSURE", "0.0" if c.PEAK == "everest" else "0.6"))
    ctl = [a for a in eas.get_all_level_actors() if a.get_class().get_name() == "S8KSkyController"]
    if stops and ctl:
        pp = comp.get_editor_property("post_process_settings")
        pp.set_editor_property("override_auto_exposure_bias", True)
        pp.set_editor_property("auto_exposure_bias", -(ctl[0].get_editor_property("exposure_ev100") - stops))
        comp.set_editor_property("post_process_settings", pp)
        comp.set_editor_property("post_process_blend_weight", 1.0)
    return cam


def make_sequence(shot, cam):
    name = shot[0]
    path = SEQ_DIR + "/S8K_SEQ_" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    seq = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        "S8K_SEQ_" + name, SEQ_DIR, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    seq.set_display_rate(unreal.FrameRate(24, 1))
    seq.set_playback_start(0)
    seq.set_playback_end(1)
    binding = seq.add_possessable(cam)
    cut = seq.add_track(unreal.MovieSceneCameraCutTrack)
    sec = cut.add_section()
    sec.set_range(0, 1)
    sec.set_camera_binding_id(seq.get_binding_id(binding))
    unreal.EditorAssetLibrary.save_asset(path)
    return path


def fly_path():
    """[(x km, y km, alt m, target (x, y, alt))] per frame: a descending arc that ends on the main still's view.
    The camera keeps at least 350 m above the highest ground within 400 m; positions are my choice, not a route."""
    import s8k_views as sv
    keyed = sv.film_path(int(FLY_SECONDS * FPS))          # peaks with a designed film; each frame also has its focal length
    if keyed:
        return keyed
    g = sv._grid(); top, sx, sy = g["top"], g["sx"], g["sy"]
    if c.PEAK == "everest":
        b1, d1, z1 = 240.0, 11.0, 7000.0
    else:
        hero = sv.SHOTS[c.PEAK][0]; b1, d1, z1 = hero[0], hero[1] + 1.0, hero[2] + 500.0
    rv = sv.route_view()                                  # end on the side the route is drawn on, looking down it
    if rv:
        b1 = math.degrees(math.atan2(rv[0] - sx, rv[1] - sy)); d1 = math.hypot(rv[0] - sx, rv[1] - sy); z1 = rv[2]
    n = int(FLY_SECONDS * FPS)
    sweep = float(os.environ.get("S8K_FLY_SWEEP", "-95"))            # degrees of arc before arriving on the main bearing
    pts = []
    for i in range(n + 1):
        t = i / float(n); e = t * t * (3.0 - 2.0 * t)
        b = math.radians(b1 + sweep * (1.0 - e)); d = 19.0 + (d1 - 19.0) * e
        x, y = sx + d * math.sin(b), sy + d * math.cos(b)
        z = (top + 700.0) + (z1 - (top + 700.0)) * e
        ground = max((sv.height_m(x + dx, y + dy) or 0.0) for dx in (-0.4, 0.0, 0.4) for dy in (-0.4, 0.0, 0.4))   # None outside the square
        pts.append([x, y, max(z, ground + 350.0)])
    zs = [p[2] for p in pts]                                          # smooth the height, never below the clearance
    for _ in range(3):
        sm = [sum(zs[max(0, i - 24):i + 25]) / len(zs[max(0, i - 24):i + 25]) for i in range(len(zs))]
        zs = [max(a, b) for a, b in zip(sm, [p[2] for p in pts])]
    tgt0, tgt1 = (sx, sy, top - 2200.0), (rv[3] if rv else (sx, sy, top - 900.0))
    out = []
    for i, p in enumerate(pts):
        e = i / float(n)
        out.append((p[0], p[1], zs[i], tuple(tgt0[k] + (tgt1[k] - tgt0[k]) * e for k in range(3))))
    return out


def make_fly_sequence(name, cam):
    path = SEQ_DIR + "/S8K_SEQ_" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    seq = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
        "S8K_SEQ_" + name, SEQ_DIR, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    shot_file = os.environ.get("S8K_CAMERA_FILE")                   # frames from summit8000/films/make_camera.py
    shot_data = json.load(open(shot_file, encoding="utf-8")) if shot_file else {}
    given = shot_data.get("frames")
    pts = [None] * (len(given) + 1) if given else fly_path()
    n = len(pts) - 1
    seq.set_display_rate(unreal.FrameRate(FPS, 1))
    seq.set_playback_start(0)
    seq.set_playback_end(n)
    binding = seq.add_possessable(cam)
    cut = seq.add_track(unreal.MovieSceneCameraCutTrack)
    sec = cut.add_section()
    sec.set_range(0, n)
    sec.set_camera_binding_id(seq.get_binding_id(binding))
    tr = binding.add_track(unreal.MovieScene3DTransformTrack)
    ts = tr.add_section()
    ts.set_range(0, n)
    ch = ts.get_all_channels()                                       # location x y z, rotation roll pitch yaw, scale x y z
    prev_yaw = None
    foc = [18.0 / math.tan(math.radians(q["hfov"] / 2.0)) for q in given + given[-1:]] if given else [p[4] if len(p) > 4 else float(os.environ.get("S8K_FLY_FOCAL", "32")) for p in pts]
    camera_frames = []
    for f, p in enumerate(pts):
        if given:
            q = given[min(f, n - 1)]
            loc = unreal.Vector(*q["pos"]); rot = unreal.Rotator(roll=0.0, pitch=q["pitch"], yaw=q["yaw"])
        else:
            loc = c.km_to_world(*p[:3]); rot = look_at(loc, c.km_to_world(*p[3]))
        yaw = rot.yaw
        if prev_yaw is not None:                                     # keep yaw continuous through +/-180
            while yaw - prev_yaw > 180.0: yaw -= 360.0
            while yaw - prev_yaw < -180.0: yaw += 360.0
        prev_yaw = yaw
        for k, v in enumerate((loc.x, loc.y, loc.z, 0.0, rot.pitch, yaw)):
            ch[k].add_key(unreal.FrameNumber(f), v)
        camera_frames.append({"pos": [loc.x, loc.y, loc.z], "yaw": yaw, "pitch": rot.pitch, "roll": 0.0,
                              "hfov": 2.0 * math.degrees(math.atan(18.0 / foc[f]))})
    if given or max(foc) - min(foc) > 0.01:                                   # a slow zoom, keyed on the camera component
        cb = seq.add_possessable(cam.get_cine_camera_component())
        cb.set_parent(binding)
        ft = cb.add_track(unreal.MovieSceneFloatTrack)
        ft.set_property_name_and_path("CurrentFocalLength", "CurrentFocalLength")
        fs = ft.add_section(); fs.set_range(0, n)
        for f, v in enumerate(foc):
            fs.get_all_channels()[0].add_key(unreal.FrameNumber(f), v)
    suns = shot_data.get("sun") or []
    if os.environ.get("S8K_ANIMATE_SUN") == "1" and len(suns) == n:
        # The planned sun for every frame. Exposure stays where the still set it, so a dawn really brightens.
        lights = [a for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if a.get_actor_label() == "S8K_Sun"]
        assert lights, "no S8K_Sun light in this level"
        lights[0].root_component.set_mobility(unreal.ComponentMobility.MOVABLE)
        lb = seq.add_possessable(lights[0])
        lt = lb.add_track(unreal.MovieScene3DTransformTrack); ls = lt.add_section(); ls.set_range(0, n)
        lc = ls.get_all_channels(); at = lights[0].get_actor_location()
        for f in range(n + 1):
            q = suns[min(f, n - 1)]
            for k, v in enumerate((at.x, at.y, at.z, 0.0, -q["height"], q["azimuth"] + 90.0)):      # light yaw = bearing + 90
                lc[k].add_key(unreal.FrameNumber(f), v)
        log("sun animated: height %.2f to %.2f, azimuth %.2f to %.2f" % (suns[0]["height"], suns[-1]["height"], suns[0]["azimuth"], suns[-1]["azimuth"]))
    lo, hi = FLY_RANGE if FLY_RANGE else (0, n)
    seq.set_playback_start(lo); seq.set_playback_end(hi)
    with open(os.path.join(state["out"], name + "_camera.json"), "w") as fh:
        json.dump({"width": RES[0], "height": RES[1], "fps": FPS, "space": "unreal", "firstFrame": lo, "frames": camera_frames[lo:hi]}, fh)
    unreal.EditorAssetLibrary.save_asset(path)
    log("fly-through: %d frames at %d fps; start %s end %s" % (n + 1, FPS, camera_frames[0]["pos"], camera_frames[-1]["pos"]))
    return path


def add_job(queue, shot, seq_path, out_dir, depth=False):
    job = queue.allocate_new_job(unreal.MoviePipelineExecutorJob)
    job.job_name = shot[0]
    job.map = unreal.SoftObjectPath(c.MAP_PATH + "." + c.MAP_PATH.split("/")[-1])
    job.sequence = unreal.SoftObjectPath(seq_path + "." + seq_path.split("/")[-1])
    cfg = job.get_configuration()
    path_trace = bool(os.environ.get("S8K_PATHTRACE")) and not depth and not MASK
    pas = cfg.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPass_PathTracer if path_trace
                                           else unreal.MoviePipelineDeferredPassBase)
    if depth:                                    # distance along the view axis in centimetres, 32-bit EXR, no picture
        pp = unreal.MoviePipelinePostProcessPass()
        pp.set_editor_property("enabled", True)
        pp.set_editor_property("material", unreal.EditorAssetLibrary.load_asset("/MovieRenderPipeline/Materials/MovieRenderQueue_WorldDepth"))
        pp.set_editor_property("high_precision_output", True)
        pas.set_editor_property("additional_post_process_materials", [pp])
        # The main pass must stay on: switching it off also drops the extra materials.
        cfg.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_EXR).set_editor_property("multilayer", False)
    elif MASK:
        cfg.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_EXR).set_editor_property("multilayer", False)
        cfg.find_or_add_setting_by_class(unreal.MoviePipelineColorSetting).set_editor_property("disable_tone_curve", True)
    else:
        cfg.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_PNG)
    if FLY and path_trace and "mblur" in FLY_QUALITY:
        pas.set_editor_property("reference_motion_blur", True)
    out = cfg.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
    out.output_directory = unreal.DirectoryPath(out_dir)
    out.output_resolution = unreal.IntPoint(RES[0], RES[1])
    out.file_name_format = shot[0] + ("_{render_pass}" if depth else "") + (".{frame_number}" if FLY else "")
    if FLY:
        out.zero_pad_frame_numbers = 4
    out.override_existing_output = False
    aa = cfg.find_or_add_setting_by_class(unreal.MoviePipelineAntiAliasingSetting)
    # Path tracing accumulates spatial samples on a still; the deferred renderer accumulates temporal ones.
    aa.spatial_sample_count = TEMPORAL_SAMPLES if path_trace else 1
    aa.temporal_sample_count = 1 if path_trace else TEMPORAL_SAMPLES
    if depth:
        aa.spatial_sample_count = aa.temporal_sample_count = 1
    elif FLY and path_trace and "mblur" in FLY_QUALITY:
        aa.spatial_sample_count, aa.temporal_sample_count = 1, TEMPORAL_SAMPLES
    aa.override_anti_aliasing = True
    aa.anti_aliasing_method = unreal.AntiAliasingMethod.AAM_NONE
    aa.render_warm_up_frames = True
    aa.engine_warm_up_count = 96
    aa.render_warm_up_count = 48
    cfg.find_or_add_setting_by_class(unreal.MoviePipelineGameOverrideSetting)
    try:
        cv = cfg.find_or_add_setting_by_class(unreal.MoviePipelineConsoleVariableSetting)
        for k, v in (("r.ScreenPercentage", 100.0), ("r.ForceLOD", 0.0), ("r.MotionBlurQuality", 0.0),
                     ("r.VolumetricCloud.ViewRaySampleMaxCount", 768.0), ("r.Shadow.Virtual.SMRT.RayCountDirectional", 16.0)):
            cv.add_or_update_console_variable(k, v)
        if path_trace and FLY and "nfor" in FLY_QUALITY:
            cv.add_or_update_console_variable("r.PathTracing.SpatialDenoiser.Type", 1.0)
        if path_trace:
            # Keep geometry 150 km away in the ray-traced scene, and use the path tracer's own atmosphere.
            for k, v in (("r.RayTracing.Culling", 0.0), ("r.PathTracing.EnableReferenceAtmosphere", 1.0),
                         ("r.RayTracing.Geometry.Landscape.LODsUpdateEveryFrame", -1.0),      # the ground never moves; the default rebuilds all of it for every sample (19 s a frame became 1.8)
                         ("r.PathTracing.MaxBounces", 8.0)) + ((("r.PathTracing.Denoiser", 1.0), ("r.PathTracing.MaxBounces", 5.0)) if FLY else ()):
                cv.add_or_update_console_variable(k, v)
            # Placed cloud banks and the snow plume have finer edges than the default cloud map can see: that gave bright
            # sparks at cloud edges and grain round the plume. A finer map, and a ceiling on single very bright paths.
            for k, v in (("r.PathTracing.CloudAccelerationMap.Resolution", 1024.0), ("r.PathTracing.CloudAccelerationMap.NumSamples", 256.0),
                         ("r.PathTracing.MaxPathIntensity", float(os.environ.get("S8K_MAX_PATH", "4")))):
                cv.add_or_update_console_variable(k, v)
        for kv in [x for x in os.environ.get("S8K_CVARS", "").split(",") if x]:      # quality tests: name=number,name=number; the last word
            k, v = kv.split("="); cv.add_or_update_console_variable(k.strip(), float(v)); log("cvar %s = %s" % (k, v))
    except Exception as e:
        log("console variable setting skipped: %s" % e)


def tick(dt):
    try:
        state["ticks"] += 1
        if not state["started"]:
            if state["ticks"] < 30:
                return
            sub = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
            state["executor"] = sub.render_queue_with_executor(unreal.MoviePipelinePIEExecutor)
            state["started"] = True
            log("render started")
            if os.environ.get("S8K_CSV"):      # where the time goes: Saved/Profiling/CSV
                unreal.SystemLibrary.execute_console_command(None, "r.GPUCsvStatsEnabled 1"); unreal.SystemLibrary.execute_console_command(None, "csvprofile start")
            return
        sub = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
        if not sub.is_rendering():
            files = sorted(os.listdir(state["out"]))
            log("files: %s" % files)
            finish("OK" if any(f.endswith(".exr" if MASK or os.environ.get("S8K_DEPTH_ONLY") == "1" else ".png") for f in files) else "FAILED (no images written)")
    except Exception:
        log(traceback.format_exc())
        finish("FAILED")


def main():
    try:
        les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
        assert les.load_level(c.MAP_PATH), "could not load level"
        dress(True)
        if MASK:
            mask_level()
        state["out"] = next_version_dir()
        sub = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
        queue = sub.get_queue()
        queue.delete_all_jobs()
        cams = []
        if FLY:
            p0 = fly_path()[0]
            shot = (c.PASCAL + "_fly", p0[:3], p0[3], p0[4] if len(p0) > 4 else float(os.environ.get("S8K_FLY_FOCAL", "32")))
            cam = make_camera(shot)
            assert les.save_current_level(), "save failed"
            seq_path = make_fly_sequence(shot[0], cam)
            only = os.environ.get("S8K_DEPTH_ONLY") == "1"           # the depth of frames saved from a broken part (Tools/film_parts.py)
            if not only:
                add_job(queue, shot, seq_path, state["out"])
            if only or os.environ.get("S8K_DEPTH", "1") == "1":
                add_job(queue, shot, seq_path, state["out"], depth=True)
            SHOTS[:] = [shot]
        else:
            for shot in SHOTS:
                cam = make_camera(shot)
                cams.append((shot, cam))
            assert les.save_current_level(), "save failed"
            for shot, cam in cams:
                add_job(queue, shot, make_sequence(shot, cam), state["out"])
        if not FLY:                                                  # camera of every still, for the overlay script
            for sname, cp, tp, focal in SHOTS:
                loc = c.km_to_world(*cp); rot = look_at(loc, c.km_to_world(*tp))
                with open(os.path.join(state["out"], sname + "_camera.json"), "w") as f:
                    json.dump({"width": RES[0], "height": RES[1], "fps": 24, "space": "unreal", "frames": [
                        {"pos": [loc.x, loc.y, loc.z], "yaw": rot.yaw, "pitch": rot.pitch, "roll": 0.0,
                         "hfov": 2.0 * math.degrees(math.atan(18.0 / focal))}]}, f, indent=1)
        with open(os.path.join(state["out"], "manifest.json"), "w") as f:
            json.dump({"date": datetime.datetime.now().isoformat(timespec="seconds"),
                       "method": ("Movie Render Queue, path tracer, %d samples" if os.environ.get("S8K_PATHTRACE") else "Movie Render Queue, deferred, %d temporal samples, AA off") % TEMPORAL_SAMPLES,
                       "lighting": "day %s, solar time %s h (S8K_DAY / S8K_TIME; blank = the level's saved sun)" % (os.environ.get("S8K_DAY", ""), os.environ.get("S8K_TIME", "")),
                       "resolution": RES,
                       "shots": [{"id": s[0], "cameraKmAltM": s[1], "targetKmAltM": s[2], "focalMm": s[3]} for s in SHOTS],
                       "credit": json.load(open(os.path.join(c.UNREAL_DIR, "Generated", c.PEAK + "_detail.json")))["note"] + " Colour: Contains modified Copernicus Sentinel data. Glacier outlines: (c) OpenStreetMap contributors. Rock units from research/geology_units.json. Ice shading and the summit plume are illustrative." + ("" if os.environ.get("S8K_NO_ICEFALL") or c.PEAK != "everest" else " The Khumbu Icefall mesh is generated (illustrative, not surveyed).") + (" Route line and camp positions (c) OpenStreetMap contributors, ODbL; approximate, not for navigation." if os.environ.get("S8K_ROUTE") == "1" and os.environ.get("S8K_CLEAN") != "1" else "")},
                      f, indent=1)
        log("queued %d jobs to %s" % (len(SHOTS), state["out"]))
        state["handle"] = unreal.register_slate_post_tick_callback(tick)
    except Exception:
        log(traceback.format_exc())
        finish("FAILED")


main()
