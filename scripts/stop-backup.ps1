<#
.SYNOPSIS
    Stops the legacy LOCAL backup instance (ports 3000 / 5173) and any tunnel
    pointing at it. Never deletes or edits files.

.DESCRIPTION
    Ownership guard: a process is only stopped when its ancestry proves it
    belongs to the backup folder (-BackupPath). Anything else listening on
    those ports is reported and left untouched.

.PARAMETER DryRun
    Show what would be stopped without stopping anything.

.PARAMETER Ports
    Ports of the backup instance. Default: 3000, 5173.

.PARAMETER BackupPath
    Root folder of the read-only backup instance.

.PARAMETER KeepTunnel
    Do not stop cloudflared/ngrok tunnels that point at the backup ports.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\stop-backup.ps1 -DryRun

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\stop-backup.ps1
#>
[CmdletBinding()]
param(
    [switch]$DryRun,
    [int[]]$Ports = @(3000, 5173),
    [string]$BackupPath = 'C:\Users\lenovo\wifi-network-system',
    [switch]$KeepTunnel
)

$ErrorActionPreference = 'Stop'
$pathRx = [regex]::Escape($BackupPath)
$tunnelRx = '(?i)(127\.0\.0\.1|localhost):(' + ($Ports -join '|') + ')'

function Write-Head([string]$text) {
    Write-Host ''
    Write-Host "== $text" -ForegroundColor Cyan
}

# ---------------------------------------------------------------- snapshot
$all = @{}
foreach ($p in Get-CimInstance Win32_Process) { $all[[int]$p.ProcessId] = $p }

$selfChain = @{}
$cursor = $PID
for ($i = 0; $i -lt 10; $i++) {
    if (-not $all.ContainsKey($cursor)) { break }
    $selfChain[$cursor] = $true
    $cursor = [int]$all[$cursor].ParentProcessId
    if ($cursor -le 0) { break }
}

function Get-Chain([int]$procId) {
    $chain = @()
    $cur = $procId
    for ($i = 0; $i -lt 8; $i++) {
        if (-not $all.ContainsKey($cur)) { break }
        $chain += $all[$cur]
        $next = [int]$all[$cur].ParentProcessId
        if ($next -le 0 -or $next -eq $cur) { break }
        $cur = $next
    }
    return $chain
}

# ---------------------------------------------------------------- plan
Write-Head 'Legacy backup shutdown plan'
Write-Host "Backup path : $BackupPath"
Write-Host "Ports       : $($Ports -join ', ')"
Write-Host "Mode        : $(if ($DryRun) { 'DRY RUN (nothing is stopped)' } else { 'EXECUTE' })"

$listeners = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $Ports -contains $_.LocalPort })

$targets = New-Object 'System.Collections.Generic.List[object]'
$seen = @{}
$skipped = @()

foreach ($l in $listeners) {
    $ownerId = [int]$l.OwningProcess
    $chain = Get-Chain $ownerId
    $owned = @($chain | Where-Object { $_.CommandLine -and $_.CommandLine -match $pathRx })
    $desc = ($chain | ForEach-Object { "$($_.Name)#$($_.ProcessId)" }) -join ' <- '

    if ($owned.Count -eq 0) {
        $skipped += "port $($l.LocalPort): PID $ownerId is not owned by the backup folder ($desc)"
        continue
    }

    foreach ($p in $chain) {
        $procId = [int]$p.ProcessId
        if ($selfChain.ContainsKey($procId)) { break }
        $isListener = ($procId -eq $ownerId)
        $inPath = ($p.CommandLine -and $p.CommandLine -match $pathRx)
        $isWrapper = ($p.Name -eq 'cmd.exe' -and $p.CommandLine -match '(?i)/c\s+(vite|nodemon)')
        if (-not ($isListener -or $inPath -or $isWrapper)) { break }
        if ($seen.ContainsKey($procId)) { continue }
        $seen[$procId] = $true
        $targets.Add([pscustomobject]@{
            Port = $l.LocalPort
            PID  = $procId
            Name = $p.Name
            Why  = $(if ($isListener) { 'listener' } elseif ($inPath) { 'backup path' } else { 'wrapper' })
        })
    }
}

if (-not $KeepTunnel) {
    foreach ($p in $all.Values) {
        if ($p.Name -notmatch '^(cloudflared|ngrok)\.exe$') { continue }
        if (-not $p.CommandLine) { continue }
        if ($p.CommandLine -notmatch $tunnelRx) { continue }
        $procId = [int]$p.ProcessId
        if ($selfChain.ContainsKey($procId) -or $seen.ContainsKey($procId)) { continue }
        $seen[$procId] = $true
        $targets.Add([pscustomobject]@{
            Port = '-'
            PID  = $procId
            Name = $p.Name
            Why  = 'tunnel to backup port'
        })
    }
}

if ($targets.Count -eq 0) {
    Write-Host 'Nothing to stop: no owned process is listening on the given ports.' -ForegroundColor Yellow
} else {
    $targets | Format-Table Port, PID, Name, Why -AutoSize | Out-String | Write-Host
}

foreach ($s in $skipped) { Write-Warning $s }

if ($DryRun) {
    Write-Head 'Dry run finished'
    Write-Host 'No process was stopped and no file was touched.'
    exit 0
}

# ---------------------------------------------------------------- stop
Write-Head 'Stopping'
foreach ($t in $targets) {
    try {
        Stop-Process -Id $t.PID -Force -ErrorAction Stop
        Write-Host "  stopped $($t.Name) (PID $($t.PID)) - $($t.Why)" -ForegroundColor Green
    } catch {
        Write-Warning "  could not stop PID $($t.PID): $($_.Exception.Message)"
    }
}

# ---------------------------------------------------------------- verify
Write-Head 'Verifying ports are free'
$deadline = (Get-Date).AddSeconds(15)
do {
    Start-Sleep -Milliseconds 500
    $still = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
        Where-Object { $Ports -contains $_.LocalPort })
} while ($still.Count -gt 0 -and (Get-Date) -lt $deadline)

$failed = $false
if ($still.Count -gt 0) {
    $failed = $true
    foreach ($s in $still) { Write-Warning "port $($s.LocalPort) still listening by PID $($s.OwningProcess)" }
} else {
    Write-Host "  ports $($Ports -join ', ') are free" -ForegroundColor Green
}

Write-Head 'Verifying local health endpoint is down'
try {
    $null = Invoke-WebRequest -Uri 'http://localhost:3000/health' -TimeoutSec 3 -UseBasicParsing
    Write-Warning '  http://localhost:3000/health still responds'
    $failed = $true
} catch {
    Write-Host '  http://localhost:3000/health is unreachable' -ForegroundColor Green
}

Write-Head 'Files untouched'
Write-Host "  No file under $BackupPath was created, modified or deleted."

if ($failed) {
    Write-Host ''
    Write-Host 'RESULT: FAILED (see warnings above)' -ForegroundColor Red
    exit 1
}

Write-Host ''
Write-Host 'RESULT: backup services stopped successfully' -ForegroundColor Green
exit 0
