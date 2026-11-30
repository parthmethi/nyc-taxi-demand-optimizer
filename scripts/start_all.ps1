# Start both FastAPI backend (:8000) and Vite React frontend (:5173)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

Write-Host "Starting FastAPI backend on http://127.0.0.1:8000 ..."
$ApiJob = Start-Process -FilePath "python" -ArgumentList "-m", "uvicorn", "backend.api.main:app", "--host", "127.0.0.1", "--port", "8000" -PassThru

Write-Host "Starting React Vite frontend on http://127.0.0.1:5173 ..."
Set-Location (Join-Path $Root "frontend")
try {
    npm run dev -- --host 127.0.0.1 --port 5173
} finally {
    if ($ApiJob -and -not $ApiJob.HasExited) {
        Stop-Process -Id $ApiJob.Id -Force
    }
}
