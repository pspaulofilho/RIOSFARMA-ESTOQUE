# RIOSFARMA — Ponte WMS
# Roda, no computador da empresa, a mesma consulta somente leitura que o relatório do Excel usa
# (mesma conexão ODBC, mesmo login do Windows) e entrega o resultado ao sistema de estoque aberto
# no navegador DESTE computador. Não grava nada no banco e não guarda senha.
#
# Segurança:
#  - escuta somente em 127.0.0.1 (outras máquinas da rede não alcançam);
#  - responde somente a navegadores abertos nos sites cadastrados na instalação (Origin) e recusa
#    pedidos com outro nome de servidor (Host), o que bloqueia páginas de terceiros;
#  - repete a consulta no máximo a cada "intervaloMinimo" segundos; pedidos mais frequentes recebem a última leitura.
#
# Configuração: %LOCALAPPDATA%\RiosfarmaPonte\config.json (criada pelo instalador; fica só neste computador).
param([string]$Config = (Join-Path $env:LOCALAPPDATA 'RiosfarmaPonte\config.json'), [switch]$Teste)

$ErrorActionPreference = 'Stop'
$VERSAO = '1.1.0'
Add-Type -AssemblyName System.Web
Add-Type -AssemblyName System.Data

$cfg = Get-Content -LiteralPath $Config -Raw -Encoding UTF8 | ConvertFrom-Json
$porta = if ($cfg.porta) { [int]$cfg.porta } else { 8765 }
$minimo = if ($cfg.intervaloMinimo) { [double]$cfg.intervaloMinimo } else { 5 }
$origens = @($cfg.origens | ForEach-Object { ([string]$_).TrimEnd('/').ToLowerInvariant() })
$hostsOk = @("127.0.0.1:$porta", "localhost:$porta")
$logArq = Join-Path (Split-Path $Config) 'ponte.log'

function Write-Log([string]$msg) {
  try {
    if ((Test-Path $logArq) -and (Get-Item $logArq).Length -gt 1MB) { Move-Item $logArq "$logArq.1" -Force }
    Add-Content -LiteralPath $logArq -Value ("{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $msg) -Encoding UTF8
  } catch {}
}

function Format-Json([object]$v) {
  if ($null -eq $v -or $v -is [System.DBNull]) { return 'null' }
  if ($v -is [datetime]) {
    if ($v.TimeOfDay.Ticks -eq 0) { return '"' + $v.ToString('yyyy-MM-dd') + '"' }
    return '"' + $v.ToString('yyyy-MM-ddTHH:mm:ss') + '"'
  }
  if ($v -is [bool]) { if ($v) { return 'true' } else { return 'false' } }
  if ($v -is [byte] -or $v -is [int16] -or $v -is [int32] -or $v -is [int64] -or $v -is [decimal] -or $v -is [double] -or $v -is [single]) {
    $d = [double]$v
    if ([double]::IsNaN($d) -or [double]::IsInfinity($d)) { return 'null' }
    return ([decimal]$v).ToString([System.Globalization.CultureInfo]::InvariantCulture)
  }
  return '"' + [System.Web.HttpUtility]::JavaScriptStringEncode(([string]$v).Trim()) + '"'
}

function Get-Normalizado([string]$s) {
  $d = $s.Normalize([Text.NormalizationForm]::FormD)
  $sb = New-Object Text.StringBuilder
  foreach ($ch in $d.ToCharArray()) {
    if ([Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch) -ne [Globalization.UnicodeCategory]::NonSpacingMark) { [void]$sb.Append($ch) }
  }
  return ($sb.ToString() -replace '[^A-Za-z0-9]', '').ToUpperInvariant()
}

# Executa a consulta e devolve o JSON pronto. Mantém o pulmão (ou sem setor), o flowrack e a doca (DC...),
# como o sistema faz ao importar o relatório: menos dados a enviar ao navegador.
function Invoke-Consulta {
  $ini = Get-Date
  $con = New-Object System.Data.Odbc.OdbcConnection ([string]$cfg.conexao)
  try {
    $con.Open()
    $cmd = $con.CreateCommand()
    $cmd.CommandText = [string]$cfg.comando
    $cmd.CommandTimeout = 120
    $rd = $cmd.ExecuteReader()
    $n = $rd.FieldCount
    $nomes = @(for ($i = 0; $i -lt $n; $i++) { $rd.GetName($i) })
    $iEnd = -1
    for ($i = 0; $i -lt $n; $i++) { if ((Get-Normalizado $nomes[$i]) -eq 'ENDERECO') { $iEnd = $i; break } }
    $iSetor = -1
    for ($i = 0; $i -lt $n; $i++) { if ((Get-Normalizado $nomes[$i]) -in @('CLASSIFICACAO', 'SETOR')) { $iSetor = $i; break } }
    $sb = New-Object Text.StringBuilder (2MB)
    [void]$sb.Append('{"colunas":[').Append((($nomes | ForEach-Object { Format-Json $_ }) -join ',')).Append('],"linhas":[')
    $total = 0; $enviadas = 0
    $vals = New-Object object[] $n
    while ($rd.Read()) {
      $total++
      [void]$rd.GetValues($vals)
      if ($iSetor -ge 0) {
        $s = $vals[$iSetor]
        if ($null -ne $s -and -not ($s -is [System.DBNull])) {
          $s = Get-Normalizado ([string]$s)
          $doca = $iEnd -ge 0 -and $s -in @('DOCA', 'STAGING') -and ([string]$vals[$iEnd]).Trim() -like 'DC*'
          if ($s -ne '' -and $s -notin @('PULMAO', 'FLOWRACK') -and -not $doca) { continue }
        }
      }
      if ($enviadas -gt 0) { [void]$sb.Append(',') }
      [void]$sb.Append('[')
      for ($i = 0; $i -lt $n; $i++) {
        if ($i -gt 0) { [void]$sb.Append(',') }
        [void]$sb.Append((Format-Json $vals[$i]))
      }
      [void]$sb.Append(']')
      $enviadas++
    }
    $rd.Close()
    $ms = [int]((Get-Date) - $ini).TotalMilliseconds
    [void]$sb.Append('],"total":').Append($total).Append(',"enviadas":').Append($enviadas)
    [void]$sb.Append(',"ms":').Append($ms).Append(',"lidoEm":"').Append((Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz')).Append('"}')
    return @{ json = $sb.ToString(); total = $total; enviadas = $enviadas; ms = $ms }
  } finally {
    $con.Dispose()
  }
}

if ($Teste) {
  try { $r = Invoke-Consulta }
  catch { $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }; "Falha: $($e.Message)"; exit 1 }
  "Consulta OK: $($r.total) linha(s) lidas, $($r.enviadas) do pulmao, flowrack e doca, em $($r.ms) ms."
  return
}

# Uma ponte por vez neste computador.
$criada = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\RiosfarmaPonteWMS', [ref]$criada)
if (-not $criada) { Write-Log 'Ja havia uma ponte em execucao; esta foi encerrada.'; return }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$ultima = $null; $ultimaEm = [datetime]::MinValue; $ultimoErro = ''; $consultas = 0

function Send-Resposta($stream, [int]$codigo, [string]$texto, [string]$corpo, [string]$origem) {
  $b = $utf8.GetBytes($corpo)
  $h = "HTTP/1.1 $codigo $texto`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($b.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n"
  if ($origem) {
    $h += "Access-Control-Allow-Origin: $origem`r`nVary: Origin`r`nAccess-Control-Allow-Methods: GET, OPTIONS`r`nAccess-Control-Allow-Headers: *`r`nAccess-Control-Allow-Private-Network: true`r`nAccess-Control-Max-Age: 600`r`n"
  }
  $hb = [Text.Encoding]::ASCII.GetBytes($h + "`r`n")
  $stream.Write($hb, 0, $hb.Length)
  if ($b.Length) { $stream.Write($b, 0, $b.Length) }
  $stream.Flush()
}

$ouvinte = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Loopback, $porta)
try { $ouvinte.Start() } catch { Write-Log "Porta $porta ocupada: $($_.Exception.Message)"; throw }
Write-Log "Ponte $VERSAO iniciada na porta $porta para: $($origens -join ', ')"

while ($true) {
  $cli = $ouvinte.AcceptTcpClient()
  try {
    $cli.ReceiveTimeout = 5000; $cli.SendTimeout = 30000
    $st = $cli.GetStream()
    $leitor = New-Object System.IO.StreamReader($st, [Text.Encoding]::ASCII, $false, 4096, $true)
    $linha1 = $leitor.ReadLine()
    if (-not $linha1) { continue }
    $cab = @{}
    while ($true) {
      $l = $leitor.ReadLine()
      if ([string]::IsNullOrEmpty($l)) { break }
      $p = $l.IndexOf(':')
      if ($p -gt 0) { $cab[$l.Substring(0, $p).Trim().ToLowerInvariant()] = $l.Substring($p + 1).Trim() }
    }
    $partes = $linha1.Split(' ')
    $metodo = $partes[0]; $caminho = ($partes[1] -split '\?')[0]
    $origem = ([string]$cab['origin']).TrimEnd('/').ToLowerInvariant()
    $okOrigem = $origem -and ($origens -contains $origem)
    if (-not ($hostsOk -contains ([string]$cab['host']).ToLowerInvariant())) { Send-Resposta $st 403 'Forbidden' '{"erro":"Endereco nao permitido."}' ''; continue }
    if ($origem -and -not $okOrigem) {
      Write-Log "Recusado pedido do site $origem (nao cadastrado na instalacao)."
      Send-Resposta $st 403 'Forbidden' '{"erro":"Site nao autorizado. Rode o instalador de novo e informe o endereco do sistema."}' $origem
      continue
    }
    $o = if ($okOrigem) { $origem } else { '' }
    if ($metodo -eq 'OPTIONS') { Send-Resposta $st 204 'No Content' '' $o; continue }
    if ($metodo -ne 'GET') { Send-Resposta $st 405 'Method Not Allowed' '{"erro":"Somente leitura."}' $o; continue }
    switch ($caminho) {
      '/status' {
        $lido = if ($ultima) { '"' + $ultimaEm.ToString('yyyy-MM-ddTHH:mm:sszzz') + '"' } else { 'null' }
        Send-Resposta $st 200 'OK' ('{"app":"RIOSFARMA-PONTE","versao":"' + $VERSAO + '","consultas":' + $consultas + ',"ultimaLeitura":' + $lido + ',"ultimoErro":' + (Format-Json $ultimoErro) + ',"intervaloMinimo":' + $minimo + '}') $o
      }
      '/dados' {
        try {
          if (-not $ultima -or ((Get-Date) - $ultimaEm).TotalSeconds -ge $minimo) {
            $r = Invoke-Consulta
            $ultima = $r.json; $ultimaEm = Get-Date; $ultimoErro = ''; $consultas++
            if ($consultas -eq 1 -or $consultas % 360 -eq 0) { Write-Log "Consulta $consultas OK: $($r.total) linhas, $($r.enviadas) enviadas, $($r.ms) ms." }
          }
          Send-Resposta $st 200 'OK' $ultima $o
        } catch {
          $ultimoErro = $_.Exception.Message
          Write-Log "Erro na consulta: $ultimoErro"
          Send-Resposta $st 502 'Bad Gateway' ('{"erro":' + (Format-Json ('Falha ao consultar o WMS: ' + $ultimoErro)) + '}') $o
        }
      }
      default { Send-Resposta $st 404 'Not Found' '{"erro":"Caminho desconhecido."}' $o }
    }
  } catch {
    Write-Log "Erro na conexao: $($_.Exception.Message)"
  } finally {
    $cli.Close()
  }
}
