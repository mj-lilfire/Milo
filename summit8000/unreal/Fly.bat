@echo off
rem Fly around a peak: Fly.bat [MapName], for example Fly.bat K2. Default is Everest.
rem W A S D to move, mouse to look, E/Q up and down, mouse wheel to change speed,
rem hold Left Shift for a 5x boost. Alt+F4 to quit.
rem The engine path below is this PC's Unreal 5.9 install; change it if the engine moves.
set MAP=%1
if "%MAP%"=="" set MAP=Everest
start "" "C:\Users\matth\Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe" "%~dp0Summit8000.uproject" %MAP% -game -windowed -ExecCmds="DisableAllScreenMessages" -ResX=1920 -ResY=1080
