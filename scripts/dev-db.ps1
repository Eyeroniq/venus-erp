# Start / stop / check the local development PostgreSQL cluster on port 5433.
#   .\scripts\dev-db.ps1 start | stop | status
param([ValidateSet("start", "stop", "status")] [string]$Action = "status")

$PgBin = "C:\Program Files\PostgreSQL\18\bin"
$Data = "$env:USERPROFILE\.venus-erp\pgdata"
$Log = "$env:USERPROFILE\.venus-erp\postgres.log"

switch ($Action) {
    "start" { & "$PgBin\pg_ctl.exe" -D $Data -o "-p 5433" -l $Log start }
    "stop" { & "$PgBin\pg_ctl.exe" -D $Data stop }
    "status" { & "$PgBin\pg_isready.exe" -h localhost -p 5433 }
}
