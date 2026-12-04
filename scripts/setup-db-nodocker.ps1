# Creates the PlacePrep databases and roles in a PostgreSQL install, then prints
# the exact env lines to paste into backend/.env and backend/.env.test.
#
# Works with any of these (no Docker, no admin rights for the portable layout):
#   A) Portable binaries unpacked by scripts/install-postgres-portable.ps1
#      -> pgRoot defaults to C:\PlacePrepPG\pgsql, cluster C:\PlacePrepPG\data
#   B) The graphical installer's layout (C:\Program Files\PostgreSQL\16)
#      -> pass -PgRoot 'C:\Program Files\PostgreSQL\16' -PgPassword '<postgres pw>'
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File .\scripts\setup-db-nodocker.ps1
#   powershell -ExecutionPolicy Bypass -File .\scripts\setup-db-nodocker.ps1 -PgPassword '<pw>'

param(
    [string]$PgRoot = 'C:\PlacePrepPG\pgsql',
    [int]$Port = 5432,
    [string]$PgPassword = 'placeprep',
    [string]$AppPassword = 'placeprep',
    [string]$AppUser = 'placeprep',
    [string]$TestUser = 'placeprep_test',
    [switch]$SkipTest
)

$ErrorActionPreference = 'Stop'
$bin = Join-Path $PgRoot 'bin'
foreach ($exe in @('psql.exe', 'initdb.exe', 'pg_ctl.exe')) {
    if (-not (Test-Path (Join-Path $bin $exe))) {
        throw "'$exe' not found in '$bin'. Run scripts/install-postgres-portable.ps1 first, or pass -PgRoot for an existing install."
    }
}

# Portable layout keeps the cluster next to the binaries; the installer keeps it
# inside PgRoot\data.
$isPortable = $PgRoot -like '*\PlacePrepPG\*'
$clusterRoot = if ($isPortable) { 'C:\PlacePrepPG' } else { $PgRoot }
$dataDir = Join-Path $clusterRoot 'data'
$logFile = Join-Path $clusterRoot 'server.log'
$superUser = if ($isPortable -or -not (Test-Path (Join-Path $PgRoot 'data\PG_VERSION'))) { 'placeprep' } else { 'postgres' }

# Windows PowerShell turns `| *> $null` and `| Out-Null` inside -File scripts into
# a literal 'NULL' argument for native programs, so never use them here: capture
# the output in a variable instead.
function Invoke-Psql([string]$sql, [string]$database = 'postgres', [switch]$Quiet) {
    $env:PGPASSWORD = $PgPassword
    # Pass SQL over stdin (-f -): Windows PowerShell mangles quoted arguments it
    # hands to a native .exe, which truncated CREATE DATABASE.
    $output = ($sql | & (Join-Path $bin 'psql.exe') -h 127.0.0.1 -p $Port -U $superUser -d $database -v ON_ERROR_STOP=1 -t -A -f - 2>&1 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) {
        throw "psql failed ($database): $output`nIf this cluster came from the graphical installer, re-run with -PgPassword '<postgres superuser password>'."
    }
    if (-not $Quiet) { Write-Host "  $output" }
    return $output
}

function Test-PortOpen([int]$p) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect('127.0.0.1', $p, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(800)) { return $false }
        $client.EndConnect($async)
        return $true
    } catch { return $false } finally { $client.Close() }
}

if (-not (Test-PortOpen $Port)) {
    if (Test-Path (Join-Path $dataDir 'PG_VERSION')) {
        Write-Host "Starting existing cluster at $dataDir ..." -ForegroundColor Cyan
        & (Join-Path $bin 'pg_ctl.exe') start -D $dataDir -l $logFile -w
        if ($LASTEXITCODE -ne 0) { throw "pg_ctl could not start the cluster. See $logFile" }
    } else {
        Write-Host "Initialising a local cluster in $dataDir ..." -ForegroundColor Cyan
        New-Item -ItemType Directory -Force -Path $clusterRoot | Out-Null
        $pwFile = Join-Path $clusterRoot '.initpw'
        Set-Content -Path $pwFile -Value $PgPassword -NoNewline -Encoding ascii
        try {
            # --no-locale avoids the ICU/snowball data files that a partially
            # unpacked install may be missing.
            & (Join-Path $bin 'initdb.exe') -D $dataDir -U $superUser --pwfile=$pwFile --auth=scram-sha-256 --encoding=UTF8 --no-locale
            if ($LASTEXITCODE -ne 0) { throw 'initdb failed.' }
            Add-Content -Path (Join-Path $dataDir 'postgresql.conf') -Value "`nlisten_addresses = 'localhost'"
            Add-Content -Path (Join-Path $dataDir 'postgresql.conf') -Value "port = $Port"
        } finally {
            Remove-Item $pwFile -Force -ErrorAction SilentlyContinue
        }
        & (Join-Path $bin 'pg_ctl.exe') start -D $dataDir -l $logFile -w
        if ($LASTEXITCODE -ne 0) { throw "pg_ctl could not start the cluster. See $logFile" }
    }
} else {
    Write-Host "Port $Port is already in use; using the running server." -ForegroundColor Yellow
    # The GUI installer's cluster uses its own superuser and password.
    if ($superUser -eq 'placeprep' -and $PgPassword -eq 'placeprep') {
        throw @"
A PostgreSQL server is already running on port $Port and it is not the portable
cluster this script creates. Its superuser password is not 'placeprep'.
Re-run with the superuser credentials of that server, e.g.
  powershell -ExecutionPolicy Bypass -File .\scripts\setup-db-nodocker.ps1 -PgRoot 'C:\Program Files\PostgreSQL\16' -PgPassword '<postgres password>'
(If you do not know it: stop the Windows service 'postgresql-x64-16' as an
administrator, then re-run this script to create the portable cluster instead.)
"@
    }
}

function Invoke-Psql([string]$sql, [string]$database = 'postgres') {
    $env:PGPASSWORD = $PgPassword
    # Pass SQL over stdin (-f -). Windows PowerShell mangles quoted arguments
    # when it hands them to a native .exe, which truncated the CREATE DATABASE
    # statement ('syntax error at end of input').
    $output = ($sql | & (Join-Path $bin 'psql.exe') -h 127.0.0.1 -p $Port -U $superUser -d $database -v ON_ERROR_STOP=1 -t -A -f - 2>&1 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) {
        throw "psql failed ($database): $output`nIf this cluster came from the graphical installer, re-run with -PgPassword '<postgres superuser password>'."
    }
    return $output
}

Write-Host ('Creating roles and databases on 127.0.0.1:{0} ...' -f $Port) -ForegroundColor Cyan

$roles = @($AppUser)
if (-not $SkipTest) { $roles += $TestUser }
foreach ($role in $roles) {
    if ($role -eq $superUser) {
        Write-Host "  role $role is the cluster superuser (already exists)"
        continue
    }
    if ((Invoke-Psql "SELECT 1 FROM pg_roles WHERE rolname = '$role'") -ne '1') {
        Invoke-Psql "CREATE ROLE $role LOGIN PASSWORD '$AppPassword'" -Quiet
        Write-Host "  role $role created"
    } else {
        Invoke-Psql "ALTER ROLE $role WITH LOGIN PASSWORD '$AppPassword'" -Quiet
        Write-Host "  role $role already existed (password reset)"
    }
}

$databases = @([pscustomobject]@{ Owner = $AppUser; Name = 'placeprep' })
if (-not $SkipTest) { $databases += [pscustomobject]@{ Owner = $TestUser; Name = 'placeprep_test' } }
foreach ($target in $databases) {
    $owner = $target.Owner
    $database = $target.Name
    if ((Invoke-Psql "SELECT 1 FROM pg_database WHERE datname = '$database'") -ne '1') {
        Invoke-Psql "CREATE DATABASE $database OWNER $owner" -Quiet
        Write-Host "  database $database created (owner $owner)"
    } else {
        Write-Host "  database $database already existed"
    }
}
# pgcrypto is needed by migration 001 (gen_random_uuid()).
Invoke-Psql "CREATE EXTENSION IF NOT EXISTS pgcrypto" 'placeprep' -Quiet

Write-Host ''
Write-Host 'Add this line to backend/.env (replace any existing DATABASE_URL):' -ForegroundColor Green
Write-Host ("DATABASE_URL=postgresql://{0}:{1}@localhost:{2}/placeprep" -f $AppUser, $AppPassword, $Port)
if (-not $SkipTest) {
    Write-Host ''
    Write-Host 'Add this line to backend/.env.test (copy backend/.env.test.example first):' -ForegroundColor Green
    Write-Host ("DATABASE_URL_TEST=postgresql://{0}:{1}@127.0.0.1:{2}/placeprep_test" -f $TestUser, $AppPassword, $Port)
}
Write-Host ''
Write-Host 'Next:' -ForegroundColor Yellow
Write-Host '  npm.cmd run check-env --workspace @placeprep/backend'
Write-Host '  npm.cmd run db:migrate'
Write-Host '  npm.cmd run db:seed'
Write-Host ''
Write-Host "This cluster is not a Windows service. After a reboot start it with:" -ForegroundColor Yellow
Write-Host ("  {0}start -D '{1}' -l '{2}' -w" -f (Join-Path $bin 'pg_ctl.exe'), $dataDir, $logFile) -ForegroundColor Yellow
