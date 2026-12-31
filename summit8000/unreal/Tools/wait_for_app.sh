#!/usr/bin/env bash
# Wait while the viewer is open (started by "Summit 8000.bat" or Combined.bat). Call before every step that starts Unreal. Never closes it.
open() { powershell -NoProfile -Command "@(Get-CimInstance Win32_Process -Filter \"name='UnrealEditor.exe'\" | Where-Object { \$_.CommandLine -match 'S8KWebUrl=|\s-game(\s|$)' }).Count" | tr -d '\r'; }
said=; while n=$(open); [ "$n" != 0 ]; do [ -z "$said" ] && echo "waiting: the app is open ($(date +%H:%M))"; said=1; sleep 15; done; [ -n "$said" ] && echo "the app was closed ($(date +%H:%M))"; exit 0
