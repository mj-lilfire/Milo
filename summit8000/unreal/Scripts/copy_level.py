"""Make (or replace) a test copy of a level: S8K_PEAK's own level to /Game/Maps/<S8K_COPY>. The source is only read."""
import os, sys
import unreal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s8k_common as c


def main(log):
    lib = unreal.EditorAssetLibrary; src = "/Game/Maps/" + c.PASCAL; dst = "/Game/Maps/" + os.environ["S8K_COPY"]
    assert src != dst
    if lib.does_asset_exist(dst):
        assert lib.delete_asset(dst), "old copy not deleted"
    assert lib.duplicate_asset(src, dst), "copy failed"
    assert lib.save_asset(dst, only_if_is_dirty=False), "save failed"
    les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem); assert les.load_level(dst)
    a = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    log("%s: %d actors, %d landscapes" % (dst, len(a), sum(isinstance(x, unreal.Landscape) for x in a)))


c.run("copy_level", main)
