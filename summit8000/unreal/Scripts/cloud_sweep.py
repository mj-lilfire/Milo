"""Render one viewpoint under a list of cloud settings, to see what each control really does.

Quick SceneCapture2D previews at 1280 x 720 into Renders/cloud_sweep_NNN/, one PNG per setting,
plus settings.json. Run with -ExecCmds="py <this file>" (the editor must keep ticking).
"""
import json, math, os, sys, time
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c

RES = (1280, 720)
CAM, TARGET, FOV = (-14.0, -8.0, 9800.0), (12.0, 3.0, 5200.0), 60.0
# name, Cloud_GlobalCoverage, Layout_CloudGlobalScale, Cloud_GlobalDensity, layer base km, layer depth km
VARIANTS = json.loads(os.environ.get("S8K_SWEEP", "null")) or [
    ["a_default", -0.2, 256.0, 0.008, 3.6, 1.6],
    ["b_cov-0.6", -0.6, 256.0, 0.008, 3.6, 1.6],
    ["c_cov-1.0", -1.0, 256.0, 0.008, 3.6, 1.6],
    ["d_cov+0.2", 0.2, 256.0, 0.008, 3.6, 1.6],
    ["e_cov+0.6", 0.6, 256.0, 0.008, 3.6, 1.6],
    ["f_dens0.03", -0.2, 256.0, 0.03, 3.6, 1.6],
    ["g_scale100", -0.2, 100.0, 0.008, 3.6, 1.6],
    ["h_cov-0.6_dens0.02", -0.6, 256.0, 0.02, 3.6, 1.6],
]
state = {"i": -1, "phase": "warmup", "t": time.time(), "handle": None, "cam": None, "mi": None, "cc": None, "out": None}


def finish(msg):
    os.makedirs(c.OUT_DIR, exist_ok=True)
    open(os.path.join(c.OUT_DIR, "cloud_sweep.txt"), "w").write(msg)
    unreal.unregister_slate_post_tick_callback(state["handle"])
    unreal.SystemLibrary.quit_editor()


def capture(name):
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    rt = unreal.RenderingLibrary.create_render_target2d(world, RES[0], RES[1], unreal.TextureRenderTargetFormat.RTF_RGBA8_SRGB)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    cap = eas.spawn_actor_from_class(unreal.SceneCapture2D, state["cam"][0], state["cam"][1])
    cc = cap.get_component_by_class(unreal.SceneCaptureComponent2D)
    cc.set_editor_property("texture_target", rt)
    cc.set_editor_property("capture_source", unreal.SceneCaptureSource.SCS_FINAL_TONE_CURVE_HDR)
    cc.set_editor_property("fov_angle", FOV)
    cc.set_editor_property("capture_every_frame", False)
    cc.set_editor_property("always_persist_rendering_state", True)
    for _ in range(40):
        cc.capture_scene()
    unreal.RenderingLibrary.export_render_target(world, rt, state["out"], name + ".png")
    eas.destroy_actor(cap)


def apply(v):
    mel = unreal.MaterialEditingLibrary
    mel.set_material_instance_scalar_parameter_value(state["mi"], "Cloud_GlobalCoverage", v[1])
    mel.set_material_instance_scalar_parameter_value(state["mi"], "Layout_CloudGlobalScale", v[2])
    mel.set_material_instance_scalar_parameter_value(state["mi"], "Cloud_GlobalDensity", v[3])
    mel.update_material_instance(state["mi"])
    state["cc"].set_editor_property("layer_bottom_altitude", v[4])
    state["cc"].set_editor_property("layer_height", v[5])


def tick(dt):
    try:
        now = time.time(); el = now - state["t"]
        if state["phase"] == "warmup" and el > 50.0:
            state["phase"] = "next"
        if state["phase"] == "next":
            state["i"] += 1
            if state["i"] >= len(VARIANTS):
                finish("RESULT: OK")
                return
            apply(VARIANTS[state["i"]])
            state["phase"], state["t"] = "settle", now
        elif state["phase"] == "settle" and el > 5.0:
            capture(VARIANTS[state["i"]][0])
            state["phase"] = "next"
    except Exception:
        import traceback
        finish(traceback.format_exc() + "\nRESULT: FAILED")


def main():
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    les.load_level(c.MAP_PATH)
    les.editor_set_viewport_realtime(True)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    cloud = [a for a in eas.get_all_level_actors() if a.get_actor_label() == "S8K_Cloud"][0]
    state["cc"] = cloud.get_component_by_class(unreal.VolumetricCloudComponent)
    state["mi"] = unreal.EditorAssetLibrary.load_asset("/Game/Materials/S8K_MI_CloudSea")
    loc, tgt = c.km_to_world(*CAM), c.km_to_world(*TARGET)
    d = tgt - loc
    rot = unreal.Rotator(roll=0.0, pitch=math.degrees(math.atan2(d.z, math.hypot(d.x, d.y))), yaw=math.degrees(math.atan2(d.y, d.x)))
    state["cam"] = (loc, rot)
    base = os.path.join(c.UNREAL_DIR, "Renders")
    used = [int(x.split("_")[-1]) for x in os.listdir(base) if x.startswith("cloud_sweep_") and x.split("_")[-1].isdigit()]
    state["out"] = os.path.join(base, "cloud_sweep_%03d" % (max(used, default=0) + 1))
    os.makedirs(state["out"])
    json.dump(VARIANTS, open(os.path.join(state["out"], "settings.json"), "w"), indent=1)
    state["t"] = time.time()
    state["handle"] = unreal.register_slate_post_tick_callback(tick)


main()
