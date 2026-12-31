"""Print what a level's sky, light and actors are set to. S8K_CLOUD_ON=1 also makes a hidden cloud layer visible again and saves."""
import os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c


def main(log):
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem); eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem); assert les.load_level(c.MAP_PATH)
    for a in sorted(eas.get_all_level_actors(), key=lambda x: x.get_actor_label()):
        cl = a.get_class().get_name(); extra = ""
        if isinstance(a, unreal.VolumetricCloud):
            k = a.get_component_by_class(unreal.VolumetricCloudComponent)
            if os.environ.get("S8K_CLOUD_ON") == "1":
                a.set_actor_hidden_in_game(False); k.set_visibility(True)
            extra = "visible %s, bottom %.3f, height %.3f, material %s" % (k.get_editor_property("visible"), k.get_editor_property("layer_bottom_altitude"), k.get_editor_property("layer_height"), k.get_editor_property("material").get_name())
        if "SkyController" in cl:
            extra = "; ".join("%s=%s" % (p, a.get_editor_property(p)) for p in ("cloud_amount", "cloud_base_km", "cloud_depth_km", "collar_radius_km", "sea_base_km", "day_of_year", "solar_time", "haze") if _has(a, p))
        if isinstance(a, unreal.DirectionalLight):
            r = a.get_actor_rotation(); extra = "pitch %.2f yaw %.2f intensity %.3f" % (r.pitch, r.yaw, a.light_component.intensity)
        log("%s | %s | hidden %s | %s" % (a.get_actor_label(), cl, a.get_editor_property("hidden"), extra))
    if os.environ.get("S8K_CLOUD_ON") == "1":
        assert les.save_current_level(), "save failed"


def _has(a, p):
    try:
        a.get_editor_property(p); return True
    except Exception:
        return False


c.run("sky_report", main)
