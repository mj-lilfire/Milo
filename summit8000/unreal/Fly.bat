@echo off
rem Fly around Everest. W A S D to move, mouse to look, E/Q up and down,
rem mouse wheel to change speed, hold Left Shift for a 5x boost. Alt+F4 to quit.
rem The engine path below is this PC's Unreal 5.9 install; change it if the engine moves.
start "" "C:\Users\matth\Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe" "%~dp0Summit8000.uproject" Everest -game -windowed -ResX=1920 -ResY=1080
