@echo off
cd /d "%~dp0"
python FormaLocal.py
if errorlevel 1 pause
