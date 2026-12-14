<#
 KS Forge DEV/EXE verification checks on Windows, following the AST-008 run-bound status contract:
   powershell -ExecutionPolicy Bypass -File scripts\windows\fg-checks.ps1 [-Setup <path-to-setup.exe>] [-Exe <path-to-ks-forge.exe>] [-Work <dir>] [-RunId <id>] [-StatusFile <path>]
 Checks: if -Setup is given, installs KS Forge DEV silently (/S) to %LOCALAPPDATA%\KS Forge DEV\ks-forge.exe;
 runs KS_FORGE_SELFTEST=1 with KS_FORGE_SELFTEST_OUT inside $Work, backs up and restores any non-DEV com.ks.forge
 data directories so PROD history/session stay untouched, waits up to 180 s, stops only that exact executable
 path if still alive, asserts `KS_FORGE_SELFTEST PASS`, and writes UTF-8 JSON {"runId":...,"result":"PASS|FAIL"}
 atomically via .tmp rename as the last line of -StatusFile.
#>
param(
    [string]$Setup,
    [string]$Exe,
    [string]$Work = (Join-Path $env:TEMP 'fg-checks'),
    [string]$RunId = 'manual',
    [string]$StatusFile = (Join-Path $Work 'status.txt')
)
$ErrorActionPreference = 'Stop'
$failed = 0

$lines = New-Object System.Collections.Generic.List[string]
function Log($line) { Write-Host $line; $script:lines.Add([string]$line) }
function Write-Status {
    $result = if ($script:failed -gt 0) { 'FAIL' } else { 'PASS' }
    $final = [ordered]@{ runId = $RunId; result = $result } | ConvertTo-Json -Compress
    $all = @($script:lines) + $final
    $tmp = "$StatusFile.tmp"
    $parent = Split-Path -Parent $StatusFile
    if ($parent) { New-Item -ItemType Directory -Force $parent | Out-Null }
    [IO.File]::WriteAllLines($tmp, [string[]]$all, (New-Object Text.UTF8Encoding($false)))
    Move-Item -LiteralPath $tmp -Destination $StatusFile -Force
}
function Check($name, [scriptblock]$body) {
    try {
        $ok = & $body
        if ($ok -eq $true) { Log "PASS  $name" } else { Log "FAIL  $name  ($ok)"; $script:failed++ }
    } catch {
        Log "FAIL  $name  ($($_.Exception.Message))"
        $script:failed++
    }
}
function StopExe($path) {
    if (-not $path) { return }
    Get-Process | Where-Object { $_.Path -eq $path } | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 500
}

try {
    New-Item -ItemType Directory -Force $Work | Out-Null
    $targetExe = $Exe

    if ($Setup) {
        $resolvedSetup = (Resolve-Path $Setup).Path
        $devExe = Join-Path $env:LOCALAPPDATA 'KS Forge DEV\ks-forge.exe'
        StopExe $devExe
        Check 'the KS Forge DEV setup installs silently (exit 0)' {
            $code = (Start-Process -FilePath $resolvedSetup -ArgumentList '/S' -Wait -PassThru).ExitCode
            if ($code -eq 0) { $true } else { "exit $code" }
        }
        $targetExe = $devExe
    } elseif (-not $targetExe) {
        $devExe = Join-Path $env:LOCALAPPDATA 'KS Forge DEV\ks-forge.exe'
        $prodExe = Join-Path $env:LOCALAPPDATA 'KS Forge\ks-forge.exe'
        if (Test-Path -LiteralPath $devExe) { $targetExe = $devExe }
        elseif (Test-Path -LiteralPath $prodExe) { $targetExe = $prodExe }
    }

    Check 'locate target ks-forge.exe' {
        if ($targetExe -and (Test-Path -LiteralPath $targetExe)) {
            $script:resolvedExe = (Resolve-Path -LiteralPath $targetExe).Path
            $true
        } else {
            'no ks-forge.exe found; pass -Setup or -Exe'
        }
    }

    if ($script:resolvedExe) {
        $isDevExe = $script:resolvedExe -like '*\KS Forge DEV\*'
        $prodDirs = @()
        if (-not $isDevExe) {
            foreach ($pair in @(
                @{ Name = 'roaming'; Path = (Join-Path $env:APPDATA 'com.ks.forge') },
                @{ Name = 'local'; Path = (Join-Path $env:LOCALAPPDATA 'com.ks.forge') }
            )) {
                $backup = Join-Path $Work ("backup-" + $pair.Name)
                Remove-Item -LiteralPath $backup -Recurse -Force -ErrorAction SilentlyContinue
                $existed = Test-Path -LiteralPath $pair.Path
                if ($existed) {
                    Copy-Item -LiteralPath $pair.Path -Destination $backup -Recurse -Force
                }
                $prodDirs += [pscustomobject]@{ Path = $pair.Path; Backup = $backup; Existed = $existed }
            }
        }

        $outFile = Join-Path $Work ("selftest-" + [Guid]::NewGuid().ToString('N') + '.txt')
        Remove-Item -LiteralPath $outFile -Force -ErrorAction SilentlyContinue
        $prevSelftest = $env:KS_FORGE_SELFTEST
        $prevOut = $env:KS_FORGE_SELFTEST_OUT
        StopExe $script:resolvedExe
        try {
            $env:KS_FORGE_SELFTEST = '1'
            $env:KS_FORGE_SELFTEST_OUT = $outFile
            $proc = Start-Process -FilePath $script:resolvedExe -PassThru
            $finished = $proc.WaitForExit(180000)
            if (-not $finished) {
                StopExe $script:resolvedExe
            }
            Check 'KS_FORGE_SELFTEST completes within 180 s' {
                if ($finished) { $true } else { 'selftest timed out after 180 s' }
            }
            Check 'KS_FORGE_SELFTEST reports PASS' {
                if (-not (Test-Path -LiteralPath $outFile)) { return 'no selftest output file written' }
                $linesOut = Get-Content -LiteralPath $outFile -Encoding UTF8
                $passLine = $linesOut | Where-Object { $_ -match '^KS_FORGE_SELFTEST ' } | Select-Object -First 1
                if ($passLine -and $passLine.StartsWith('KS_FORGE_SELFTEST PASS')) {
                    Log "INFO  $passLine"
                    $true
                } else {
                    "unexpected selftest output: $passLine"
                }
            }
        } finally {
            $env:KS_FORGE_SELFTEST = $prevSelftest
            $env:KS_FORGE_SELFTEST_OUT = $prevOut
            StopExe $script:resolvedExe
            Remove-Item -LiteralPath $outFile -Force -ErrorAction SilentlyContinue
            foreach ($entry in $prodDirs) {
                Remove-Item -LiteralPath $entry.Path -Recurse -Force -ErrorAction SilentlyContinue
                if ($entry.Existed) {
                    Copy-Item -LiteralPath $entry.Backup -Destination $entry.Path -Recurse -Force
                }
                Remove-Item -LiteralPath $entry.Backup -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    }
    Log "fg-checks: $failed failed"
} catch {
    Log "FAIL  the checks stopped early ($($_.Exception.Message))"
    $failed++
} finally {
    Write-Status
}
if ($failed -gt 0) { exit 1 }
exit 0
