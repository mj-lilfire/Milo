@echo off
rem The web tool on this PC, in your own browser. Nothing else can reach it. See USER-GUIDE.md.
title Summit 8000 web tool
where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found. Install it from the Microsoft Store, then try again.
  pause
  exit /b 1
)
python "%~dp0web_tool.py"
if errorlevel 1 pause
