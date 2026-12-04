@echo off
setlocal
pushd "%~dp0.."

dotnet build Api\Api.sln
if errorlevel 1 (
    popd
    endlocal
    exit /b 1
)

dotnet Api\Api.Host\bin\Debug\net8.0\Api.Host.dll %*
set "EXIT_CODE=%ERRORLEVEL%"
popd
endlocal & exit /b %EXIT_CODE%
