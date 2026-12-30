@echo off
rem The combined app: the Unreal view with the web tool docked round it. See EMBED.md.
rem Combined.bat [MapName] [Panels], for example  Combined.bat K2 right+top+left
rem Starts the web tool's local server in its own window; close that window to stop it.
rem If a server is already running on port 8000 the second one just exits, which is fine.
rem The engine path below is this PC's Unreal 5.9 install; change it if the engine moves.
set MAP=%1
if "%MAP%"=="" set MAP=Everest
set PANELS=%2
if "%PANELS%"=="" set PANELS=right+top
set TEST=
if "%3"=="selftest" set TEST=-S8KEmbedSelfTest
if "%2"=="glasstest" set TEST=-S8KGlassTest
start "Summit 8000 web server" /min python -m http.server 8000 --bind 127.0.0.1 --directory "%~dp0..\.."
start "" "C:\Users\matth\Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe" "%~dp0Summit8000.uproject" %MAP% -game -windowed -ResX=1920 -ResY=1080 -ExecCmds="DisableAllScreenMessages" -S8KEmbed -S8KPanels=%PANELS% %TEST% -log
