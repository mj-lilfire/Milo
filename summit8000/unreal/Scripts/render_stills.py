"""Render stills from named viewpoints. Positions are local km (x east, y north) and altitude in m."""
import math, os, sys, time
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

RENDERS = os.path.join(c.UNREAL_DIR, "Renders")


def next_version_dir():
    """Each run gets a new Renders/vNNN folder; existing versions are never overwritten."""
    os.makedirs(RENDERS, exist_ok=True)
    used = [int(d[1:]) for d in os.listdir(RENDERS) if d[:1] == "v" and d[1:].isdigit()]
    path = os.path.join(RENDERS, "v%03d" % (max(used, default=0) + 1))
    os.makedirs(path)
    return path


OUT = next_version_dir()
RES = (2560, 1440)
VIEWS = [
    # name, camera (x km, y km, alt m), target (x km, y km, alt m), horizontal FOV
    ("cwm_west_9600", (-7.5, -0.5, 9600.0), (0.0, -0.6, 7900.0), 50.0),
    ("kala_patthar_6750", (-9.5, 0.75, 6750.0), (0.0, 0.0, 8000.0), 45.0),
    ("icefall_oblique", (-7.6, 2.3, 6300.0), (-5.2, 0.3, 5700.0), 40.0),
    ("icefall_close", (-6.3, 1.5, 5850.0), (-5.3, 0.5, 5720.0), 45.0),
]
WARMUP_S, SETTLE_S, AFTER_S = 60.0, 3.0, 2.0

state = {"i": -1, "phase": "warmup", "t": time.time(), "handle": None, "cams": []}


def look_at(frm, to):
    d = to - frm
    yaw = math.degrees(math.atan2(d.y, d.x))
    pitch = math.degrees(math.atan2(d.z, math.hypot(d.x, d.y)))
    return unreal.Rotator(roll=0.0, pitch=pitch, yaw=yaw)


def capture(i):
    """Render view i through a SceneCapture2D into a render target and write a PNG."""
    name, cp, tp, fov = VIEWS[i]
    cam = state["cams"][i]
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    rt = unreal.RenderingLibrary.create_render_target2d(
        world, RES[0], RES[1], unreal.TextureRenderTargetFormat.RTF_RGBA8_SRGB)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    cap = eas.spawn_actor_from_class(unreal.SceneCapture2D, cam.get_actor_location(), cam.get_actor_rotation())
    cc = cap.get_component_by_class(unreal.SceneCaptureComponent2D)
    cc.set_editor_property("texture_target", rt)
    cc.set_editor_property("capture_source", unreal.SceneCaptureSource.SCS_FINAL_TONE_CURVE_HDR)
    cc.set_editor_property("fov_angle", fov)
    cc.set_editor_property("capture_every_frame", False)
    cc.set_editor_property("capture_on_movement", False)
    cc.set_editor_property("always_persist_rendering_state", True)
    for _ in range(48):  # repeated captures let Lumen, cloud and temporal AA converge
        cc.capture_scene()
    unreal.RenderingLibrary.export_render_target(world, rt, OUT, name + ".png")
    eas.destroy_actor(cap)


def finish(msg):
    os.makedirs(c.OUT_DIR, exist_ok=True)
    with open(os.path.join(c.OUT_DIR, "render_stills.txt"), "w") as f:
        f.write(msg)
    unreal.unregister_slate_post_tick_callback(state["handle"])
    unreal.SystemLibrary.quit_editor()


def tick(dt):
    try:
        now = time.time()
        el = now - state["t"]
        if state["phase"] == "warmup" and el > WARMUP_S:
            state["phase"] = "next"
        if state["phase"] == "next":
            state["i"] += 1
            if state["i"] >= len(VIEWS):
                finish("RESULT: OK")
                return
            cam = state["cams"][state["i"]]
            unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(
                cam.get_actor_location(), cam.get_actor_rotation())
            state["phase"], state["t"] = "settle", now
        elif state["phase"] == "settle" and el > SETTLE_S:
            capture(state["i"])
            state["phase"], state["t"] = "after", now
        elif state["phase"] == "after" and el > AFTER_S:
            state["phase"] = "next"
    except Exception:
        import traceback
        finish(traceback.format_exc() + "\nRESULT: FAILED")


def main():
    import json, datetime
    with open(os.path.join(OUT, "manifest.json"), "w") as f:
        json.dump({"date": datetime.datetime.now().isoformat(timespec="seconds"),
                   "method": "SceneCapture2D preview, not final quality",
                   "resolution": RES,
                   "views": [{"id": v[0], "cameraKmAltM": v[1], "targetKmAltM": v[2], "fov": v[3]} for v in VIEWS],
                   "credit": "Terrain: Copernicus DEM GLO-30 with synthetic detail below 30 m"}, f, indent=1)
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    les.load_level(c.MAP_PATH)
    les.editor_set_viewport_realtime(True)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for name, cp, tp, fov in VIEWS:
        loc = c.km_to_world(*cp)
        cam = eas.spawn_actor_from_class(unreal.CameraActor, loc, look_at(loc, c.km_to_world(*tp)))
        cam.set_actor_label("S8K_TempCam_" + name)
        cam.get_component_by_class(unreal.CameraComponent).set_editor_property("field_of_view", fov)
        state["cams"].append(cam)
    state["t"] = time.time()
    state["handle"] = unreal.register_slate_post_tick_callback(tick)


main()
