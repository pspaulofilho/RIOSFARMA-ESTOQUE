@echo off
rem RIOSFARMA - instala a Ponte WMS para o usuario atual (nao precisa ser administrador).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
