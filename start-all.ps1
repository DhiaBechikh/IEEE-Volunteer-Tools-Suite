# ==============================================================================
# IEEE VTS (Volunteer Tools Suite) - Unified Localhost Launcher
# ==============================================================================
# Starts all three decoupled event management applications:
#   1. Event Command Center API  -> http://localhost:4000
#   2. Event Command Center UI   -> http://localhost:3000
#   3. Email Template Editor     -> http://localhost:4300
#   4. Jury Scoring System       -> http://localhost:8080
# ==============================================================================

Write-Host "`nLaunching IEEE VTS (Volunteer Tools Suite) on localhost...`n" -ForegroundColor Cyan

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

# 1. Command Center API (Port 4000)
Write-Host " [1/4] Starting Event Command Center API (Port 4000)..." -ForegroundColor Yellow
$ApiProcess = Start-Process -FilePath "node" -ArgumentList "src/server.js" -WorkingDirectory "$Root\event-command-center" -PassThru

# 2. Command Center Frontend (Port 3000)
Write-Host " [2/4] Starting Event Command Center Frontend (Port 3000)..." -ForegroundColor Yellow
$FrontendProcess = Start-Process -FilePath "npm.cmd" -ArgumentList "run dev" -WorkingDirectory "$Root\event-command-center\frontend" -PassThru

# 3. Email Template Editor (Port 4300)
Write-Host " [3/4] Starting Email Template Editor (Port 4300)..." -ForegroundColor Yellow
$EmailProcess = Start-Process -FilePath "node" -ArgumentList "server.js" -WorkingDirectory "$Root\email-template" -PassThru

# 4. Jury Scoring System (Port 8080)
Write-Host " [4/4] Starting Jury Scoring System (Port 8080)..." -ForegroundColor Yellow
$JuryProcess = Start-Process -FilePath "node" -ArgumentList "serve.js" -WorkingDirectory "$Root\jury-scoring-system" -PassThru

Write-Host "`n=======================================================" -ForegroundColor Green
Write-Host "🎉 All services are starting up!" -ForegroundColor Green
Write-Host "=======================================================" -ForegroundColor Green
Write-Host " • Event Command Center UI:   http://localhost:3000" -ForegroundColor White
Write-Host " • Event Command Center API:  http://localhost:4000" -ForegroundColor White
Write-Host " • Email Template Editor:     http://localhost:4300" -ForegroundColor White
Write-Host " • Jury Scoring System:       http://localhost:8080/index-legacy.html" -ForegroundColor White
Write-Host "`nDefault Admin Credentials:" -ForegroundColor Cyan
Write-Host " • Email:    admin@events.local" -ForegroundColor White
Write-Host " • Password: AdminPassword123!" -ForegroundColor White
Write-Host "`nPress Ctrl+C or close this console to stop servers." -ForegroundColor Gray

try {
    # Keep script alive until interrupted
    Wait-Process -Id $ApiProcess.Id, $FrontendProcess.Id, $EmailProcess.Id, $JuryProcess.Id
} finally {
    Write-Host "`nStopping all processes..." -ForegroundColor Yellow
    Stop-Process -Id $ApiProcess.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $FrontendProcess.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $EmailProcess.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $JuryProcess.Id -Force -ErrorAction SilentlyContinue
    Write-Host "All processes stopped cleanly." -ForegroundColor Green
}
