@echo off
title Meu progresso
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
  echo Criando o ambiente virtual...
  python -m venv .venv
  if errorlevel 1 (
    echo Nao consegui criar a venv. Confira se o Python esta instalado.
    pause
    exit /b 1
  )
)

".venv\Scripts\python.exe" -m pip install -q -r requirements.txt
if errorlevel 1 (
  echo Nao consegui instalar o Django. Confira a internet e tente de novo.
  pause
  exit /b 1
)

".venv\Scripts\python.exe" manage.py migrate --noinput
if errorlevel 1 (
  pause
  exit /b 1
)

start "" /b cmd /c "timeout /t 3 >nul & start http://127.0.0.1:8000"
echo.
echo Meu progresso rodando em http://127.0.0.1:8000
echo Para encerrar, feche esta janela ou aperte Ctrl+C.
echo.
".venv\Scripts\python.exe" manage.py runserver 127.0.0.1:8000
pause
