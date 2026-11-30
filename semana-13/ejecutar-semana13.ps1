param(
    [switch]$SoloE2E
)

$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot '..'
$project = (Resolve-Path $project).Path

Set-Location $project

if ($SoloE2E) {
    npm run test:e2e
    exit $LASTEXITCODE
}

npm ci
npm test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run test:e2e
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run lint
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build
exit $LASTEXITCODE
