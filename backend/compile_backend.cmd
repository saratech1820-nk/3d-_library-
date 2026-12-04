@echo off
set "MSYSTEM=UCRT64"
set "CHERE_INVOKING=1"
set "PATH=C:\msys64\ucrt64\bin;C:\msys64\usr\bin;%PATH%"
cd /d "D:\Library Management\backend"
if not exist "bin" mkdir "bin"

echo Compiling LibraryPro C++20 Enterprise Backend...
g++ -std=c++20 -O2 -c src/main.cpp -o bin/main_v2.o
if errorlevel 1 (
    echo [ERROR] Object compilation failed!
    exit /b 1
)

C:\msys64\ucrt64\bin\ld.lld.exe -m i386pep -Bdynamic -o bin/librarypro_portal.exe ^
  C:/msys64/ucrt64/lib/crt2.o ^
  C:/msys64/ucrt64/lib/gcc/x86_64-w64-mingw32/16.2.0/crtbegin.o ^
  -LC:/msys64/ucrt64/lib/gcc/x86_64-w64-mingw32/16.2.0 ^
  -LC:/msys64/ucrt64/lib ^
  bin/main_v2.o -lpq -lcrypto -lws2_32 -lstdc++ -lmingw32 -lgcc_s -lgcc -lmingwex -lmsvcrt -lkernel32 -lpthread -ladvapi32 -lshell32 -luser32 ^
  C:/msys64/ucrt64/lib/default-manifest.o ^
  C:/msys64/ucrt64/lib/gcc/x86_64-w64-mingw32/16.2.0/crtend.o
if errorlevel 1 (
    echo [ERROR] Link step failed!
    exit /b 1
)
echo [SUCCESS] Backend compiled successfully to bin/librarypro_portal.exe
