# RIOSFARMA — Instalador da Ponte WMS (não precisa ser administrador).
# 1) Você escolhe o arquivo do relatório do Excel que já atualiza com o WMS; a ponte copia dele a conexão e a consulta.
# 2) O endereço do sistema vem do site.txt (pasta baixada pelo sistema) ou é perguntado.
# 3) A ponte é copiada para %LOCALAPPDATA%\RiosfarmaPonte, passa a abrir sozinha com o Windows e é testada.
param([string]$Relatorio, [string]$Site, [switch]$SemPerguntas)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type -AssemblyName System.IO.Compression

$titulo = 'RIOSFARMA - Ponte WMS'
function Show-Msg([string]$t, [string]$icone = 'Information') {
  if ($SemPerguntas) { Write-Host $t; return }
  [void][System.Windows.Forms.MessageBox]::Show($t, $titulo, 'OK', $icone)
}

try {
  $origem = Split-Path -Parent $MyInvocation.MyCommand.Path
  $destino = Join-Path $env:LOCALAPPDATA 'RiosfarmaPonte'
  $cfgArq = Join-Path $destino 'config.json'
  $anterior = $null
  if (Test-Path $cfgArq) { try { $anterior = Get-Content $cfgArq -Raw -Encoding UTF8 | ConvertFrom-Json } catch {} }

  # 1) Relatório do Excel
  if (-not $Relatorio) {
    Show-Msg "Escolha o arquivo do relatório do pulmão que você atualiza no Excel (Dados > Atualizar tudo).`n`nA ponte vai usar a mesma conexão desse arquivo. Nenhuma senha é copiada."
    $dlg = New-Object System.Windows.Forms.OpenFileDialog
    $dlg.Title = 'Relatório do pulmão (Excel)'
    $dlg.Filter = 'Excel (*.xlsx;*.xlsm)|*.xlsx;*.xlsm'
    if ($dlg.ShowDialog() -ne 'OK') { Show-Msg 'Instalação cancelada. Nada foi alterado.'; exit 1 }
    $Relatorio = $dlg.FileName
  }
  # Abre em modo compartilhado: funciona mesmo com o relatório aberto no Excel.
  $arq = New-Object System.IO.FileStream($Relatorio, [IO.FileMode]::Open, [IO.FileAccess]::Read, ([IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete))
  $zip = $null
  try {
    try { $zip = New-Object System.IO.Compression.ZipArchive($arq, [System.IO.Compression.ZipArchiveMode]::Read) }
    catch { throw 'Não consegui ler este arquivo. Escolha o relatório do Excel salvo como .xlsx ou .xlsm.' }
    $ent = $zip.GetEntry('xl/connections.xml')
    if (-not $ent) { throw 'Este arquivo não tem conexão com banco de dados. Escolha o relatório que atualiza em Dados > Atualizar tudo.' }
    $sr = New-Object System.IO.StreamReader($ent.Open())
    [xml]$xml = $sr.ReadToEnd(); $sr.Close()
  } finally { if ($zip) { $zip.Dispose() }; $arq.Dispose() }
  $cons = @($xml.connections.connection | Where-Object { $_.dbPr -and $_.dbPr.connection -and $_.dbPr.command })
  $odbc = @($cons | Where-Object { $_.type -eq '1' -or $_.dbPr.connection -match '(?i)\bDSN=|DRIVER=' })
  if (-not $odbc.Count) { throw 'Não encontrei no arquivo uma conexão ODBC com consulta ao banco.' }
  $c = $odbc[0]
  $conexao = ($c.dbPr.connection -replace '^(?i)ODBC;', '') -replace '(?i)APP=[^;]*', 'APP=RIOSFARMA Ponte WMS'
  if ($conexao -match '(?i)(PWD|PASSWORD)=[^;]+') { throw 'A conexão deste arquivo tem senha gravada. Por segurança, a ponte só usa conexões com o login do Windows. Fale com a TI.' }
  $comando = [string]$c.dbPr.command

  # 2) Endereço do sistema
  $siteArq = Join-Path $origem 'site.txt'
  if (-not $Site -and (Test-Path -LiteralPath $siteArq)) { $Site = [string](Get-Content -LiteralPath $siteArq -TotalCount 1) }
  if (-not $Site) {
    $padrao = if ($anterior -and $anterior.origens) { @($anterior.origens)[0] } else { 'https://' }
    $Site = [Microsoft.VisualBasic.Interaction]::InputBox("Endereço do sistema de estoque, como aparece no navegador.`n`nExemplo: https://nome-do-site.netlify.app", $titulo, $padrao)
  }
  $Site = $Site.Trim()
  if (-not ($Site -match '^(https://[^/\s]+|http://(localhost|127\.0\.0\.1)(:\d+)?)')) { throw 'Endereço inválido. Ele deve começar com https://' }
  $site0 = $Matches[0].ToLowerInvariant()

  # 3) Instalação
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*ponte-wms.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 500
  New-Item -ItemType Directory -Force $destino | Out-Null
  Copy-Item -LiteralPath (Join-Path $origem 'ponte-wms.ps1') -Destination (Join-Path $destino 'ponte-wms.ps1') -Force
  $cfg = [ordered]@{ conexao = $conexao; comando = $comando; porta = 8765; intervaloMinimo = 5; origens = @($site0); relatorio = (Split-Path $Relatorio -Leaf); instaladoEm = (Get-Date).ToString('s') }
  [IO.File]::WriteAllText($cfgArq, ($cfg | ConvertTo-Json), (New-Object System.Text.UTF8Encoding($false)))

  # Teste da consulta antes de deixar a ponte rodando
  # A conexão do Excel pode existir só em 64 ou só em 32 bits: usa a que funcionar.
  $ps = $null; $falhas = @()
  foreach ($pasta in @('System32', 'SysWOW64')) {
    $cand = Join-Path $env:WINDIR "$pasta\WindowsPowerShell\v1.0\powershell.exe"
    if (-not (Test-Path $cand)) { continue }
    $ErrorActionPreference = 'Continue'
    $teste = & $cand -NoProfile -ExecutionPolicy Bypass -File (Join-Path $destino 'ponte-wms.ps1') -Teste 2>&1 | Out-String
    $ErrorActionPreference = 'Stop'
    if ($teste -match 'Consulta OK') { $ps = $cand; break }
    $falhas += $teste.Trim()
  }
  if (-not $ps) {
    $dica = if ($falhas[0] -match 'IM002') { 'Este computador não tem a conexão com o WMS que o relatório usa. Instale no computador em que o Excel atualiza o relatório em Dados > Atualizar tudo.' }
    else { 'A consulta ao WMS falhou. Confira se, neste computador, o Excel atualiza o relatório em Dados > Atualizar tudo.' }
    throw "$dica`n`nDetalhe para a TI: $($falhas[0])"
  }

  $argumentos = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$(Join-Path $destino 'ponte-wms.ps1')`""
  $atalho = Join-Path ([Environment]::GetFolderPath('Startup')) 'RIOSFARMA Ponte WMS.lnk'
  $sh = New-Object -ComObject WScript.Shell
  $lnk = $sh.CreateShortcut($atalho)
  $lnk.TargetPath = $ps; $lnk.Arguments = $argumentos; $lnk.WorkingDirectory = $destino; $lnk.WindowStyle = 7
  $lnk.Description = 'RIOSFARMA - entrega os dados do WMS ao sistema de estoque deste computador'
  $lnk.Save()
  Start-Process -FilePath $ps -ArgumentList $argumentos -WindowStyle Hidden

  Start-Sleep -Seconds 2
  $ok = $false
  try { $s = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/status' -Headers @{ Origin = $site0 } -TimeoutSec 5; $ok = $s.app -eq 'RIOSFARMA-PONTE' } catch {}
  if (-not $ok) { throw 'A ponte foi instalada, mas não respondeu. Reinicie o computador e tente "Vincular ao sistema" no sistema.' }
  Show-Msg ("Ponte instalada e funcionando.`n`n{0}`n`nSite autorizado: {1}`n`nVolte ao sistema: Importar relatórios > Ponte WMS > Vincular ao sistema. Se o navegador pedir acesso à rede local, permita." -f $teste.Trim(), $site0)
  exit 0
} catch {
  Show-Msg ("Não foi possível instalar a ponte.`n`n" + $_.Exception.Message) 'Error'
  exit 1
}
