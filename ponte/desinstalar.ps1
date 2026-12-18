# RIOSFARMA — Remove a Ponte WMS deste computador (para a ponte, tira da inicialização e apaga a configuração).
Add-Type -AssemblyName System.Windows.Forms
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*ponte-wms.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Startup')) 'RIOSFARMA Ponte WMS.lnk') -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $env:LOCALAPPDATA 'RiosfarmaPonte') -Recurse -Force -ErrorAction SilentlyContinue
[void][System.Windows.Forms.MessageBox]::Show('Ponte WMS removida deste computador. O sistema volta a usar somente a importação manual.', 'RIOSFARMA - Ponte WMS')
