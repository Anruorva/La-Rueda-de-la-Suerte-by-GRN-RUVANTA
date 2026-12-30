@echo off
setlocal
chcp 65001 >nul
title La Rueda de la Suerte: Edicion Familia 2027 - Servidor Local

set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
cd /d "%APP_DIR%"

set "PORT=8000"
set "HOST_URL=http://127.0.0.1:%PORT%/?modo=host"
set "TV_URL=http://127.0.0.1:%PORT%/?modo=tv"

echo ==============================================================
echo   LA RUEDA DE LA SUERTE: EDICION FAMILIA 2027
echo ==============================================================
echo.
echo   Presentador : %HOST_URL%
echo   Tablero TV  : %TV_URL%
echo.
echo   Se abriran ambas pestanas automaticamente en tu navegador.
echo   NO cierres esta ventana mientras estes jugando.
echo   Presiona Ctrl+C para detener el servidor.
echo ==============================================================
echo.

REM Abre ambas vistas sincronizadas tras iniciar el servidor
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process '%HOST_URL%'; Start-Sleep -Milliseconds 700; Start-Process '%TV_URL%'"

REM 1) Intentar con Python Launcher (py -3)
py -3 -c "import http.server" >nul 2>&1
if %errorlevel%==0 (
    echo [OK] Iniciando servidor local con Python ^(py -3^)...
    py -3 -m http.server %PORT% --bind 127.0.0.1
    goto :end
)

REM 2) Intentar con python en PATH
python -c "import http.server" >nul 2>&1
if %errorlevel%==0 (
    echo [OK] Iniciando servidor local con Python...
    python -m http.server %PORT% --bind 127.0.0.1
    goto :end
)

REM 3) Respaldo sin dependencias con PowerShell integrado en Windows
echo [OK] Iniciando servidor local integrado con PowerShell...
powershell -NoProfile -ExecutionPolicy Bypass -File "%APP_DIR%\scripts\servidor-local.ps1" -Port %PORT% -Root "%APP_DIR%"

:end
echo.
echo Servidor detenido.
pause
endlocal
