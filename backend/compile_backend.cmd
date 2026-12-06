@echo off
setlocal
if not defined MSYS2_ROOT set "MSYS2_ROOT=C:\msys64"
if not defined LIBRARYPRO_CXX set "LIBRARYPRO_CXX=%MSYS2_ROOT%/ucrt64/bin/g++.exe"
set "PATH=%MSYS2_ROOT%\ucrt64\bin;%PATH%"
cmake -S "%~dp0.." -B "%~dp0../build" -G Ninja ^
  "-DCMAKE_CXX_COMPILER=%LIBRARYPRO_CXX%" ^
  "-DCMAKE_PREFIX_PATH=%MSYS2_ROOT%/ucrt64" -DCMAKE_BUILD_TYPE=Release
if errorlevel 1 exit /b %errorlevel%
cmake --build "%~dp0../build"
exit /b %errorlevel%
