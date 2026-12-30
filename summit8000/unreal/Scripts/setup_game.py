"""Set the free-fly game mode on the level and put a PlayerStart at Kala Patthar looking at Everest."""
import math, os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c


def main(log):
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    assert les.load_level(c.MAP_PATH), "could not load level"
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    world.get_world_settings().set_editor_property("default_game_mode", unreal.S8KGameMode)
    eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for a in eas.get_all_level_actors():
        if isinstance(a, unreal.PlayerStart):
            eas.destroy_actor(a)
    if c.PEAK == "everest":
        loc, tgt = c.km_to_world(-9.5, 0.8, 5700.0), c.km_to_world(-2.0, -1.2, 6900.0)     # Kala Patthar
    else:
        import json
        top = json.load(open(os.path.join(c.UNREAL_DIR, "Generated", c.PEAK + "_detail.json")))["zMaxM"]
        import s8k_views
        _sh = s8k_views.shots()[1]                      # start at the hero viewpoint
        loc, tgt = c.km_to_world(*_sh[1]), c.km_to_world(*_sh[2])
    d = tgt - loc
    rot = unreal.Rotator(roll=0.0, pitch=0.0, yaw=math.degrees(math.atan2(d.y, d.x)))
    ps = eas.spawn_actor_from_class(unreal.PlayerStart, loc, rot)
    ps.set_actor_label("S8K_PlayerStart")
    log("game mode %s, player start at %s" % (world.get_world_settings().get_editor_property("default_game_mode"), loc))
    assert les.save_current_level(), "save failed"


c.run("setup_game", main)
