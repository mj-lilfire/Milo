# Source this. Unreal dies in its first ten seconds with "Derived Data Cache was requested, but not available" when it cannot make a window: the store that all
# open programs share for windows was full on 31 December 2026. Tools/ue_desktop.py gives it a desktop of its own; this tries again if it still happens.
lost_start() { grep -q 'Derived Data Cache was requested, but not available' Saved/Logs/Summit8000.log 2>/dev/null; }     # true: the last start died that way
UE_TRIES=4
