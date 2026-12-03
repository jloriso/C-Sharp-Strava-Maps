@echo off
rem Runs the app with live frontend template reloads and an interactive reload menu.
setlocal
pushd "%~dp0"
set "SCRIPT_DIR=%CD%"
set "APP_ARGS=%*"
set "GPXWORLDMAP_TEMPLATE_DIR=%CD%\Web.App\dist"
set "GPXWORLDMAP_READY_FILE=%TEMP%\gpxworldmap-ready-%RANDOM%-%RANDOM%.tmp"

call :start_server
if errorlevel 1 goto failed_start

:menu
echo.
echo Reload options (frontend bundles CSS, TypeScript, and HTML together):
echo   1) Reload styling
echo   2) Reload TypeScript
echo   3) Reload frontend (CSS + TypeScript)
echo   4) Rebuild C#
echo   5) Reload all
echo   Q) Quit
choice /C 12345Q /N /M "Select an option: "
if errorlevel 6 goto quit
if errorlevel 5 goto reload_all
if errorlevel 4 goto rebuild_csharp
if errorlevel 3 goto reload_frontend
if errorlevel 2 goto reload_typescript
if errorlevel 1 goto reload_styling
goto menu

:reload_styling
echo Rebuilding the bundled frontend (styling)...
call npm --prefix Web.App run build
if errorlevel 1 (
    echo Frontend build failed; the running server was not restarted.
) else (
    echo Frontend reloaded. Refresh the browser page to see the changes.
)
goto menu

:reload_typescript
echo Rebuilding the bundled frontend (TypeScript)...
call npm --prefix Web.App run build
if errorlevel 1 (
    echo Frontend build failed; the running server was not restarted.
) else (
    echo Frontend reloaded. Refresh the browser page to see the changes.
)
goto menu

:reload_frontend
echo Rebuilding the bundled frontend (CSS and TypeScript)...
call npm --prefix Web.App run build
if errorlevel 1 (
    echo Frontend build failed; the running server was not restarted.
) else (
    echo Frontend reloaded. Refresh the browser page to see the changes.
)
goto menu

:rebuild_csharp
call :stop_server
dotnet build Web.App -p:SkipClientBuild=true
if errorlevel 1 (
    echo C# build failed; the server remains stopped.
) else (
    call :start_server --no-build
    if errorlevel 1 goto failed_start
)
goto menu

:reload_all
call :stop_server
call npm --prefix Web.App run build
if errorlevel 1 (
    echo Reload all failed; the server remains stopped.
    goto menu
)
dotnet build Web.App -p:SkipClientBuild=true
if errorlevel 1 (
    echo Reload all failed; the server remains stopped.
) else (
    call :start_server --no-build
    if errorlevel 1 goto failed_start
)
goto menu

:start_server
set "NO_BUILD="
if "%~1"=="--no-build" set "NO_BUILD=--no-build"
if exist "%GPXWORLDMAP_READY_FILE%" del /q "%GPXWORLDMAP_READY_FILE%"
for /f %%P in ('powershell -NoProfile -Command "$runArguments = 'run %NO_BUILD% --project Web.App -- ' + $env:APP_ARGS; $p = Start-Process -FilePath dotnet -ArgumentList $runArguments -WorkingDirectory $env:SCRIPT_DIR -NoNewWindow -PassThru; $p.Id"') do set "SERVER_PID=%%P"
if not defined SERVER_PID exit /b 1
call :wait_for_server
exit /b %ERRORLEVEL%

:wait_for_server
if exist "%GPXWORLDMAP_READY_FILE%" exit /b 0
tasklist /FI "PID eq %SERVER_PID%" /NH | find "%SERVER_PID%" >nul
if errorlevel 1 exit /b 1
timeout /t 1 /nobreak >nul
goto wait_for_server

:stop_server
if defined SERVER_PID taskkill /PID %SERVER_PID% /T /F >nul 2>&1
set "SERVER_PID="
if exist "%GPXWORLDMAP_READY_FILE%" del /q "%GPXWORLDMAP_READY_FILE%"
exit /b

:failed_start
echo Server exited before it finished starting.
call :stop_server
popd
endlocal
exit /b 1

:quit
call :stop_server
popd
endlocal
exit /b 0
