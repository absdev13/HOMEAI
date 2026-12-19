# HOMEAI Windows Client (`HOMEAI-Client.exe`)

Desktop-App für Windows 10/11 mit **Live-Wallpaper-Modus (wie Wallpaper Engine)**, App-Fenster und lokaler Desktop-Bridge.

## Live-Wallpaper-Modus (Wallpaper Engine Stil)
- Bettet HOMEAI via Windows `Progman` / `WorkerW` direkt **hinter deine Desktop-Symbole** ein (Windows 10 & Windows 11 inkl. 24H2).
- **Ansicht wählbar:** `JARVIS HUD (Mark LVIII)`, `Wetter Live-Wallpaper` oder `Vollständiges Dashboard`.
- **Multi-Monitor:** Monitor direkt im Dropdown auswählbar.
- **Deckkraft:** 40 % – 100 % einstellbar.
- **Autostart:** Optional automatisch beim Windows-Start im Wallpaper-Modus starten.
- **Sauberes Beenden:** „Wallpaper stoppen“ beendet den Hintergrund und stellt das normale Windows-Wallpaper wieder her.

## `.exe` bauen
- **Automatisch auf GitHub:** Nach dem Push baut **Actions → Build Windows (.exe) & Android (.apk) Clients** die `HOMEAI-Client.exe`.
- **Lokal unter Windows:** `build_exe.bat` doppelklicken → Ergebnis liegt unter `dist\HOMEAI-Client.exe`.
