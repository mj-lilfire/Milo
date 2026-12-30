@echo off
rem The combined app: the Unreal view with the web tool floating over it. See EMBED.md.
rem Double-click it, or "Summit 8000.bat", to open on the globe.
rem Combined.bat K2                 opens on K2
rem Combined.bat K2 right+top+left  has the older panels docked at the edges instead
rem Combined.bat [MapName] [Layout] [selftest]
rem combined_app.py starts one web server on a free port, then the viewer, and stops that server
rem when the viewer closes. Servers that are already running are left alone.
title Summit 8000 combined app
where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found. Install it from the Microsoft Store, then try again.
  pause
  exit /b 1
)
python "%~dp0combined_app.py" %*
if errorlevel 1 pause
