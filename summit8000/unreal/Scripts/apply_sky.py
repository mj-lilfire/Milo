"""Set the live sky controller (AS8KSkyController, C++) from environment variables and save the level.

S8K_DAY (1 to 365), S8K_TIME (local solar hours), S8K_CLOUD (0 to 1), S8K_HAZE (0 to 1).
The same properties can be changed while the level plays, from Blueprint, Python or Sequencer."""
import os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c


def _default_time():
    import s8k_views
    return s8k_views.VIEWS.get(c.PEAK, (0, 0, 15.0))[2]


def main(log):
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    ctl = [a for a in eas.get_all_level_actors() if isinstance(a, unreal.S8KSkyController)]
    ctl = ctl[0] if ctl else eas.spawn_actor_from_class(unreal.S8KSkyController, unreal.Vector(0, 0, 900000))
    ctl.set_actor_label("S8K_SkyController")
    ctl.set_editor_property("latitude_deg", float(c.terrain_meta()["lat0"]))
    ctl.set_editor_property("day_of_year", int(os.environ.get("S8K_DAY", "121")))
    ctl.set_editor_property("solar_time_hours", float(os.environ.get("S8K_TIME") or _default_time()))
    # less valley cloud in the arid Karakoram
    cloud = float(os.environ.get("S8K_CLOUD") or (0.12 if c.terrain_meta()["lon0"] < 78.0 else 0.42))
    import s8k_views
    base = float(os.environ.get("S8K_CLOUD_BASE") or s8k_views.cloud_base_km())
    ctl.set_editor_property("cloud_base_km", base)
    log("cloud amount %.2f, base %.2f km" % (cloud, base))
    ctl.set_editor_property("cloud_amount", cloud)
    ctl.set_editor_property("haze", float(os.environ.get("S8K_HAZE", "0.3")))
    ctl.apply()
    log("day %d, solar time %.2f h: sun elevation %.1f deg, bearing %.1f deg, EV100 %.2f" % (
        ctl.get_editor_property("day_of_year"), ctl.get_editor_property("solar_time_hours"),
        ctl.get_editor_property("sun_elevation_deg"), ctl.get_editor_property("sun_azimuth_deg"),
        ctl.get_editor_property("exposure_ev100")))
    assert les.save_current_level(), "save failed"


c.run("apply_sky", main)
