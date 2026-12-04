@echo off
rem Starts only the Web process. Start Api\run-api.bat in another terminal first.
setlocal
pushd "%~dp0.."
set "SCRIPT_DIR=%CD%"
set "APP_ARGS=%*"
set "GPXWORLDMAP_TEMPLATE_DIR=%CD%\Web\Web.Pages\dist"
set "GPXWORLDMAP_READY_FILE=%TEMP%\gpxworldmap-ready-%RANDOM%-%RANDOM%.tmp"

echo This starts the Web process. Start Api\run-api.bat in another terminal first.
echo Building application and frontend...
dotnet build Web\Web.sln
if errorlevel 1 (
    echo Initial build failed; server was not started.
    goto failed_start
)

call :start_server
if errorlevel 1 goto failed_start

:menu
echo.
echo Reload options (CSS, TypeScript, and HTML are bundled together):
echo   1) Reload frontend
echo   2) Rebuild C# (restarts server)
echo   3) Reload all (restarts server)
echo   Q) Quit
choice /C 123Q /N /M "Select an option: "
if errorlevel 4 goto quit
if errorlevel 3 goto reload_all
if errorlevel 2 goto rebuild_csharp
if errorlevel 1 goto reload_frontend
goto menu

:reload_frontend
echo Building frontend (CSS, TypeScript, and HTML)...
call npm --prefix Web\Web.App run build
if errorlevel 1 (
    echo Frontend build failed; the running server was not restarted.
) else (
    echo Frontend build succeeded. Refresh the browser page to see the changes.
)
goto menu

:rebuild_csharp
call :stop_server
echo Building C# application...
dotnet build Web\Web.sln -p:SkipClientBuild=true
if errorlevel 1 (
    echo C# build failed; the server remains stopped.
) else (
    echo C# build succeeded.
    call :start_server
    if errorlevel 1 goto failed_start
)
goto menu

:reload_all
echo Building frontend (CSS, TypeScript, and HTML)...
call npm --prefix Web\Web.App run build
if errorlevel 1 (
    echo Frontend build failed; the running server was not restarted.
    goto menu
)
echo Frontend build succeeded.

call :stop_server
echo Building C# application...
dotnet build Web\Web.sln -p:SkipClientBuild=true
if errorlevel 1 (
    echo C# build failed; the server remains stopped.
) else (
    echo C# build succeeded.
    call :start_server
    if errorlevel 1 goto failed_start
)
goto menu

:start_server
echo Starting server and waiting for its ready signal...
if exist "%GPXWORLDMAP_READY_FILE%" del /q "%GPXWORLDMAP_READY_FILE%"
for /f %%P in ('powershell -NoProfile -Command "$runArguments = 'Web\Web.App\bin\Debug\net8.0\GpxWorldMap.dll ' + $env:APP_ARGS; $p = Start-Process -FilePath dotnet -ArgumentList $runArguments -WorkingDirectory $env:SCRIPT_DIR -NoNewWindow -PassThru; $p.Id"') do set "SERVER_PID=%%P"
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
if defined SERVER_PID (
    echo Stopping server...
    taskkill /PID %SERVER_PID% /T /F >nul 2>&1
)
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
