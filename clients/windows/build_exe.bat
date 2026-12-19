@echo off
setlocal
echo === HOMEAI Windows Client (.exe) Builder (mit Wallpaper-Engine-Modus) ===
where python >nul 2>nul
if errorlevel 1 (
  echo Python 3.10+ nicht gefunden. Bitte unter https://www.python.org/downloads/ installieren.
  pause
  exit /b 1
)

python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m PyInstaller --noconfirm --clean --onefile --windowed --collect-all webview --name HOMEAI-Client homeai_windows_client.py

if exist dist\HOMEAI-Client.exe (
  echo.
  echo Fertig! Deine Datei liegt unter: dist\HOMEAI-Client.exe
) else (
  echo Build fehlgeschlagen. Bitte Ausgabe oben pruefen.
)
pause
