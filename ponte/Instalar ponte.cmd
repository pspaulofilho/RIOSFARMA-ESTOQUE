@echo off
rem RIOSFARMA - instala a Ponte WMS para o usuario atual (nao precisa ser administrador).
if not exist "%~dp0instalar.ps1" (
  echo.
  echo  Esta pasta ainda esta compactada.
  echo  Feche esta janela, clique com o botao direito no arquivo ZIP,
  echo  escolha "Extrair tudo" e abra o "Instalar ponte" dentro da pasta extraida.
  echo.
  pause
  exit /b 1
)
echo  Instalando a Ponte WMS... nao feche esta janela.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
if errorlevel 1 pause
