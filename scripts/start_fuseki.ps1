param([switch]$Stop)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$runtimeRoot = Join-Path $projectRoot 'rag\ontology-review\runtime'
$jarPath = Join-Path $runtimeRoot 'jena-fuseki-server-6.3.0.jar'
$configPath = Join-Path $projectRoot 'rag\ontology-review\fuseki-config.ttl'
$pidPath = Join-Path $runtimeRoot 'fuseki.pid'
$stdoutPath = Join-Path $runtimeRoot 'fuseki.stdout.log'
$stderrPath = Join-Path $runtimeRoot 'fuseki.stderr.log'

if ($Stop) {
    if (Test-Path -LiteralPath $pidPath) {
        $serverPid = [int](Get-Content -LiteralPath $pidPath -Raw)
        $process = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
        if ($process) { Stop-Process -Id $serverPid }
        Remove-Item -LiteralPath $pidPath -Force
        Write-Output 'Fuseki stopped.'
    } else {
        Write-Output 'No managed Fuseki process was recorded.'
    }
    exit 0
}

$java = Get-Command java -ErrorAction SilentlyContinue
if (-not $java) { throw 'Java 21 or later is required. Install Java, then run this command again.' }
if (Test-Path -LiteralPath $pidPath) {
    $existingPid = [int](Get-Content -LiteralPath $pidPath -Raw)
    if (Get-Process -Id $existingPid -ErrorAction SilentlyContinue) {
        Write-Output "Fuseki is already running (PID $existingPid). Query endpoint: http://127.0.0.1:3030/sxd/query"
        exit 0
    }
    Remove-Item -LiteralPath $pidPath -Force
}

New-Item -ItemType Directory -Path (Join-Path $runtimeRoot 'databases') -Force | Out-Null
if (-not (Test-Path -LiteralPath $jarPath)) {
    $downloadUrl = 'https://repo.maven.apache.org/maven2/org/apache/jena/jena-fuseki-server/6.3.0/jena-fuseki-server-6.3.0.jar'
    Write-Output 'Downloading Apache Jena Fuseki 6.3.0 from Maven Central...'
    Invoke-WebRequest -Uri $downloadUrl -OutFile $jarPath
}

$process = Start-Process -FilePath $java.Source `
    -ArgumentList @('-cp', $jarPath, 'org.apache.jena.fuseki.main.cmds.FusekiMainCmd', '--localhost', '--conf', $configPath) `
    -WorkingDirectory $runtimeRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath
$process.Id | Set-Content -LiteralPath $pidPath -NoNewline
Write-Output "Fuseki starting (PID $($process.Id)). Query endpoint: http://127.0.0.1:3030/sxd/query"
