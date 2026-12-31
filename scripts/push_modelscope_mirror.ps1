param(
    [Parameter(Mandatory = $false)]
    [string]$RepoUrl = "https://www.modelscope.cn/models/sunzihang39/veriweb.git",

    [Parameter(Mandatory = $false)]
    [string]$Branch = "main",

    [Parameter(Mandatory = $false)]
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$MirrorDir = Join-Path $RepoRoot "outputs\modelscope_mirror"
$ManifestPath = Join-Path $RepoRoot "outputs\modelscope_mirror_manifest.json"

Write-Host "[1/4] Refreshing clean ModelScope mirror bundle..." -ForegroundColor Cyan
python (Join-Path $PSScriptRoot "prepare_modelscope_mirror.py")
if ($LASTEXITCODE -ne 0) { throw "prepare_modelscope_mirror.py failed with exit code $LASTEXITCODE" }

Write-Host "[2/4] Verifying SHA-256 hashes from manifest..." -ForegroundColor Cyan
$Manifest = Get-Content -Raw -Encoding UTF8 $ManifestPath | ConvertFrom-Json
if (-not $Manifest.required_files_verified) {
    throw "Manifest required_files_verified is false!"
}
$Verified = 0
foreach ($f in $Manifest.files) {
    $full = Join-Path $MirrorDir ($f.path -replace "/", "\")
    if (-not (Test-Path $full)) {
        throw "Missing mirror file: $($f.path)"
    }
    $actual = (Get-FileHash -Algorithm SHA256 $full).Hash.ToLower()
    if ($actual -ne $f.sha256.ToLower()) {
        throw "SHA-256 mismatch for $($f.path): expected $($f.sha256), got $actual"
    }
    $Verified++
}
Write-Host ("  OK: {0} files verified ({1:N0} bytes)" -f $Verified, $Manifest.total_bytes) -ForegroundColor Green

if ($DryRun) {
    Write-Host "[DRY-RUN] Would push $MirrorDir -> $RepoUrl ($Branch). Exiting without touching git or network." -ForegroundColor Yellow
    exit 0
}

Write-Host "[3/4] Preparing isolated temp git repo (leaving outputs/modelscope_mirror clean)..." -ForegroundColor Cyan
$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("veriweb_ms_push_" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Path $TmpDir | Out-Null
try {
    Copy-Item -Path (Join-Path $MirrorDir "*") -Destination $TmpDir -Recurse -Force
    Push-Location $TmpDir
    git init -b $Branch | Out-Null
    git add -A
    git commit -m "VeriWeb v2.1 mirror for ModelScope AI Hackathon 2027 (Track 5.2)" | Out-Null
    git remote add origin $RepoUrl
    Write-Host "[4/4] Pushing to $RepoUrl ($Branch)..." -ForegroundColor Cyan
    Write-Host "  (Use your ModelScope Git token when prompted; this script never stores credentials.)" -ForegroundColor DarkGray
    git push -u origin $Branch --force
    if ($LASTEXITCODE -ne 0) { throw "git push failed with exit code $LASTEXITCODE" }
    Write-Host "DONE: Pushed clean mirror to $RepoUrl ($Branch)" -ForegroundColor Green
} finally {
    Pop-Location -ErrorAction SilentlyContinue
    if (Test-Path $TmpDir) {
        Remove-Item -Path $TmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
