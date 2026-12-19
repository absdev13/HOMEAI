"""
HOMEAI Windows Desktop Client — Live-Wallpaper (Wallpaper-Engine-Modus) & Desktop-Bridge

Funktionen:
1. Live-Wallpaper-Modus (wie Wallpaper Engine):
   - Bettet HOMEAI via Win32 Progman / 0x052C / WorkerW + SetParent direkt HINTER die Windows-Desktop-Symbole ein
   - Unterstützt Windows 10 und Windows 11 (inkl. 24H2 WorkerW-Kindfenster)
   - Monitor-Auswahl (Multi-Monitor via EnumDisplayMonitors)
   - Ansicht wählbar: JARVIS HUD (Mark LVIII), Wetter Live-Wallpaper oder Komplettes Dashboard
   - Deckkraft (40%–100%) und Autostart mit Windows (HKCU\\...\\Run)
2. App-Fenster-Modus (Edge/Chrome --app)
3. Lokale Desktop-Bridge (ws://127.0.0.1:8787) mit Bestätigungsdialog & Not-Aus
"""

from __future__ import annotations

import asyncio
import ctypes
from ctypes import wintypes
import json
import os
from pathlib import Path
import queue
import shutil
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import messagebox, scrolledtext, ttk
from urllib.parse import urlencode
import webbrowser

try:
    import pyautogui  # type: ignore
except Exception:
    pyautogui = None

try:
    import websockets  # type: ignore
except Exception:
    websockets = None

try:
    import webview  # type: ignore
except Exception:
    webview = None

if sys.platform == "win32":
    import winreg
else:
    winreg = None  # type: ignore

APP_NAME = "HOMEAI Desktop Client"
WALLPAPER_WINDOW_TITLE = "HOMEAI_LIVE_WALLPAPER_HOST"
AUTOSTART_REG_NAME = "HOMEAI_LiveWallpaper"
BRIDGE_HOST = "127.0.0.1"
BRIDGE_PORT = 8787
DEFAULT_SERVER_URL = "http://localhost:8124"

WALLPAPER_VIEWS = {
    "JARVIS HUD (Mark LVIII)": "jarvis",
    "Wetter Live-Wallpaper": "weather",
    "Vollständiges Dashboard": "full",
}


# ---------------------------------------------------------------------------
# Konfiguration & URL-Aufbau
# ---------------------------------------------------------------------------

def get_config_path() -> Path:
    base = Path(os.environ.get("APPDATA", Path.home())) / "HOMEAI"
    base.mkdir(parents=True, exist_ok=True)
    return base / "client_config.json"


def load_config() -> dict:
    defaults = {
        "server_url": DEFAULT_SERVER_URL,
        "require_confirm": True,
        "wallpaper_view": "jarvis",
        "monitor_index": 0,
        "opacity": 100,
        "autostart_wallpaper": False,
    }
    path = get_config_path()
    if path.exists():
        try:
            loaded = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                defaults.update(loaded)
        except Exception:
            pass
    return defaults


def save_config(cfg: dict) -> None:
    try:
        get_config_path().write_text(
            json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8"
        )
    except Exception:
        pass


def build_wallpaper_url(base_url: str, view: str) -> str:
    clean = base_url.strip().rstrip("/")
    if view == "full":
        return clean
    query = urlencode({"wallpaper": "1", "view": view, "embedded": "1"})
    sep = "&" if "?" in clean else "?"
    return f"{clean}{sep}{query}"


# ---------------------------------------------------------------------------
# Windows Win32 Helpers (Monitor-Erkennung, WorkerW Embedding, Autostart)
# ---------------------------------------------------------------------------

def get_windows_monitors() -> list[dict]:
    """Liest alle angeschlossenen Monitore inkl. Position & Auflösung unter Windows aus."""
    if sys.platform != "win32":
        return [{"index": 0, "label": "Monitor 1 (1920x1080)", "x": 0, "y": 0, "w": 1920, "h": 1080}]

    user32 = ctypes.windll.user32
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            user32.SetProcessDPIAware()
        except Exception:
            pass

    monitors: list[dict] = []

    class RECT(ctypes.Structure):
        _fields_ = [
            ("left", ctypes.c_long),
            ("top", ctypes.c_long),
            ("right", ctypes.c_long),
            ("bottom", ctypes.c_long),
        ]

    MonitorEnumProc = ctypes.WINFUNCTYPE(
        ctypes.c_int,
        ctypes.c_void_p,
        ctypes.c_void_p,
        ctypes.POINTER(RECT),
        ctypes.c_double,
    )

    def callback(_hmon, _hdc, lprect, _lparam):
        r = lprect.contents
        w = r.right - r.left
        h = r.bottom - r.top
        idx = len(monitors)
        primary = " (Primär)" if r.left == 0 and r.top == 0 else ""
        monitors.append(
            {
                "index": idx,
                "label": f"Monitor {idx + 1}{primary} — {w}x{h}",
                "x": int(r.left),
                "y": int(r.top),
                "w": int(w),
                "h": int(h),
            }
        )
        return 1

    try:
        user32.EnumDisplayMonitors(0, 0, MonitorEnumProc(callback), 0)
    except Exception:
        pass

    if not monitors:
        w = int(user32.GetSystemMetrics(0)) or 1920
        h = int(user32.GetSystemMetrics(1)) or 1080
        monitors.append({"index": 0, "label": f"Monitor 1 (Primär) — {w}x{h}", "x": 0, "y": 0, "w": w, "h": h})
    return monitors


def get_workerw_hwnd() -> int:
    """
    Erzeugt/findet das Windows WorkerW-Fenster direkt hinter den Desktop-Symbolen.
    Unterstützt sowohl Windows 10 / Win11 23H2 als auch Windows 11 24H2.
    """
    if sys.platform != "win32":
        return 0

    user32 = ctypes.windll.user32
    progman = user32.FindWindowW("Progman", None)
    if not progman:
        return 0

    # 0x052C weist den Windows-Shell-Manager an, WorkerW hinter den Icons zu erzeugen
    result = ctypes.c_ulong(0)
    user32.SendMessageTimeoutW(
        progman, 0x052C, 0xD, 0x1, 0x0000, 1000, ctypes.byref(result)
    )
    user32.SendMessageTimeoutW(
        progman, 0x052C, 0, 0, 0x0000, 1000, ctypes.byref(result)
    )

    workerw_holder = [0]

    EnumWindowsProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)

    def enum_cb(top_hwnd, _lparam):
        shell_view = user32.FindWindowExW(top_hwnd, 0, "SHELLDLL_DefView", None)
        if shell_view:
            # Klassisches Win10 / Win11 <= 23H2 Layout: Geschwister-WorkerW nach top_hwnd
            sibling = user32.FindWindowExW(0, top_hwnd, "WorkerW", None)
            if sibling:
                workerw_holder[0] = sibling
        return True

    user32.EnumWindows(EnumWindowsProc(enum_cb), 0)

    # Windows 11 24H2 Fallback: WorkerW ist direkt Kind von Progman
    if not workerw_holder[0]:
        child_worker = user32.FindWindowExW(progman, 0, "WorkerW", None)
        if child_worker:
            workerw_holder[0] = child_worker

    return int(workerw_holder[0] or progman)


def embed_window_as_wallpaper(hwnd: int, x: int, y: int, w: int, h: int, opacity_pct: int) -> bool:
    """Entfernt Fensterrahmen, setzt Deckkraft und bettet hwnd hinter Desktop-Icons ein."""
    if sys.platform != "win32" or not hwnd:
        return False

    user32 = ctypes.windll.user32
    workerw = get_workerw_hwnd()
    if not workerw:
        return False

    GWL_STYLE = -16
    GWL_EXSTYLE = -20
    WS_CAPTION = 0x00C00000
    WS_THICKFRAME = 0x00040000
    WS_MINIMIZEBOX = 0x00020000
    WS_MAXIMIZEBOX = 0x00010000
    WS_SYSMENU = 0x00080000
    WS_CHILD = 0x40000000
    WS_EX_TOOLWINDOW = 0x00000080
    WS_EX_LAYERED = 0x00080000
    WS_EX_NOACTIVATE = 0x08000000
    LWA_ALPHA = 0x00000002

    # Virtuelle Desktop-Offsets für Multi-Monitor-Systeme korrigieren
    vx = int(user32.GetSystemMetrics(76))  # SM_XVIRTUALSCREEN
    vy = int(user32.GetSystemMetrics(77))  # SM_YVIRTUALSCREEN

    style = user32.GetWindowLongW(hwnd, GWL_STYLE)
    style &= ~(WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU)
    style |= WS_CHILD
    user32.SetWindowLongW(hwnd, GWL_STYLE, style)

    ex_style = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
    ex_style |= WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED
    user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex_style)

    alpha = max(80, min(255, int(round((opacity_pct / 100.0) * 255))))
    user32.SetLayeredWindowAttributes(hwnd, 0, alpha, LWA_ALPHA)

    user32.SetParent(hwnd, workerw)
    SWP_NOZORDER = 0x0004
    SWP_FRAMECHANGED = 0x0020
    SWP_SHOWWINDOW = 0x0040
    user32.SetWindowPos(
        hwnd,
        0,
        x - vx,
        y - vy,
        w,
        h,
        SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
    )
    return True


def refresh_windows_desktop() -> None:
    """Erzwingt ein Neuzeichnen des Standard-Hintergrunds nach dem Beenden des Live-Wallpapers."""
    if sys.platform != "win32":
        return
    try:
        user32 = ctypes.windll.user32
        SPI_SETDESKWALLPAPER = 0x0014
        SPIF_SENDCHANGE = 0x02
        # Aktuellen Wallpaper-Pfad unverändert neu anwenden
        buf = ctypes.create_unicode_buffer(512)
        SPI_GETDESKWALLPAPER = 0x0073
        if user32.SystemParametersInfoW(SPI_GETDESKWALLPAPER, 512, buf, 0):
            user32.SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, buf.value, SPIF_SENDCHANGE)
    except Exception:
        pass


def set_windows_autostart(enabled: bool) -> bool:
    """Aktiviert oder entfernt den Windows-Autostart für den Live-Wallpaper-Modus."""
    if sys.platform != "win32" or winreg is None:
        return False
    run_key = r"Software\Microsoft\Windows\CurrentVersion\Run"
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, run_key, 0, winreg.KEY_SET_VALUE) as key:
            if enabled:
                if getattr(sys, "frozen", False):
                    cmd = f'"{sys.executable}" --autostart-wallpaper'
                else:
                    cmd = f'"{sys.executable}" "{os.path.abspath(__file__)}" --autostart-wallpaper'
                winreg.SetValueEx(key, AUTOSTART_REG_NAME, 0, winreg.REG_SZ, cmd)
            else:
                try:
                    winreg.DeleteValue(key, AUTOSTART_REG_NAME)
                except FileNotFoundError:
                    pass
        return True
    except Exception:
        return False


def find_chromium_browser() -> str | None:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    for name in ("msedge", "chrome", "chromium"):
        found = shutil.which(name)
        if found:
            return found
    return None


# ---------------------------------------------------------------------------
# Subprozess-Modus: Echter Live-Wallpaper-Host (pywebview / Edge WebView2)
# ---------------------------------------------------------------------------

def run_wallpaper_host_process(url: str, x: int, y: int, w: int, h: int, opacity: int) -> None:
    """
    Läuft im eigenen Prozess, öffnet ein rahmenloses Edge-WebView2-Fenster
    und bettet es sofort hinter die Windows-Desktop-Icons ein.
    """
    if webview is None:
        # Fallback ohne pywebview: rahmenloses Browser-App-Fenster
        browser = find_chromium_browser()
        if browser:
            subprocess.Popen([browser, f"--app={url}", f"--window-position={x},{y}", f"--window-size={w},{h}"])
        return

    def attach_when_ready() -> None:
        if sys.platform != "win32":
            return
        user32 = ctypes.windll.user32
        for _ in range(80):
            hwnd = user32.FindWindowW(None, WALLPAPER_WINDOW_TITLE)
            if hwnd:
                embed_window_as_wallpaper(hwnd, x, y, w, h, opacity)
                return
            time.sleep(0.1)

    window = webview.create_window(
        WALLPAPER_WINDOW_TITLE,
        url=url,
        x=x,
        y=y,
        width=w,
        height=h,
        frameless=True,
        easy_drag=False,
        background_color="#020617",
    )
    threading.Thread(target=attach_when_ready, daemon=True).start()
    webview.start(gui="edgechromium" if sys.platform == "win32" else None)


# ---------------------------------------------------------------------------
# Haupt-GUI (Konfiguration, Wallpaper-Steuerung, App-Fenster & Bridge)
# ---------------------------------------------------------------------------

class HomeAiClientApp:
    def __init__(self, root: tk.Tk, auto_start_wallpaper: bool = False) -> None:
        self.root = root
        self.root.title(APP_NAME)
        self.root.geometry("610x620")
        self.root.minsize(540, 560)
        self.root.configure(bg="#020617")

        self.cfg = load_config()
        self.monitors = get_windows_monitors()
        self.wallpaper_proc: subprocess.Popen | None = None
        self.bridge_running = False
        self.bridge_loop: asyncio.AbstractEventLoop | None = None
        self.bridge_stop_event: asyncio.Event | None = None
        self.log_queue: queue.Queue[str] = queue.Queue()
        self.confirm_queue: queue.Queue[tuple[dict, threading.Event, list[bool]]] = (
            queue.Queue()
        )

        self._build_ui()
        self._poll_queues()

        if auto_start_wallpaper:
            self.root.after(400, self.start_wallpaper_mode)
            self.root.iconify()

    def _build_ui(self) -> None:
        bg = "#020617"
        card = "#0f172a"
        fg = "#f8fafc"
        muted = "#94a3b8"
        accent = "#0ea5e9"

        header = tk.Frame(self.root, bg=bg, padx=18, pady=12)
        header.pack(fill="x")
        tk.Label(
            header,
            text="HOMEAI Windows Client",
            font=("Segoe UI", 15, "bold"),
            fg=fg,
            bg=bg,
        ).pack(anchor="w")
        tk.Label(
            header,
            text="Live-Wallpaper (Wallpaper-Engine-Modus), App-Fenster & lokale Maus-Bridge",
            font=("Segoe UI", 9),
            fg=muted,
            bg=bg,
        ).pack(anchor="w", pady=(2, 0))

        # 1. Server URL card
        url_card = tk.Frame(self.root, bg=card, padx=14, pady=11)
        url_card.pack(fill="x", padx=18, pady=(0, 10))
        tk.Label(
            url_card,
            text="HOMEAI / ZimaOS Server-Adresse",
            font=("Segoe UI", 9, "bold"),
            fg=muted,
            bg=card,
        ).pack(anchor="w")

        row = tk.Frame(url_card, bg=card)
        row.pack(fill="x", pady=(6, 0))
        self.url_var = tk.StringVar(value=self.cfg.get("server_url", DEFAULT_SERVER_URL))
        tk.Entry(
            row,
            textvariable=self.url_var,
            font=("Consolas", 10),
            bg="#020617",
            fg=fg,
            insertbackground=fg,
            relief="flat",
            highlightthickness=1,
            highlightbackground="#334155",
            highlightcolor=accent,
        ).pack(side="left", fill="x", expand=True, ipady=6, padx=(0, 8))

        tk.Button(
            row,
            text="App-Fenster öffnen",
            command=self.open_dashboard,
            font=("Segoe UI", 9, "bold"),
            bg="#1e293b",
            fg=fg,
            activebackground="#334155",
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
        ).pack(side="right")

        # 2. Wallpaper-Engine-Modus Card
        wp_card = tk.Frame(self.root, bg=card, padx=14, pady=12)
        wp_card.pack(fill="x", padx=18, pady=(0, 10))

        wp_top = tk.Frame(wp_card, bg=card)
        wp_top.pack(fill="x")
        tk.Label(
            wp_top,
            text="Live-Wallpaper-Modus (wie Wallpaper Engine)",
            font=("Segoe UI", 10, "bold"),
            fg=fg,
            bg=card,
        ).pack(side="left")

        self.wp_status_label = tk.Label(
            wp_top,
            text="Inaktiv",
            font=("Segoe UI", 9, "bold"),
            fg="#94a3b8",
            bg=card,
        )
        self.wp_status_label.pack(side="right")

        # View & Monitor dropdowns
        grid = tk.Frame(wp_card, bg=card)
        grid.pack(fill="x", pady=(10, 6))

        tk.Label(grid, text="Ansicht:", font=("Segoe UI", 9), fg=muted, bg=card).grid(
            row=0, column=0, sticky="w", padx=(0, 8), pady=3
        )
        view_labels = list(WALLPAPER_VIEWS.keys())
        current_view_code = self.cfg.get("wallpaper_view", "jarvis")
        default_view_label = next(
            (k for k, v in WALLPAPER_VIEWS.items() if v == current_view_code),
            view_labels[0],
        )
        self.view_var = tk.StringVar(value=default_view_label)
        view_combo = ttk.Combobox(
            grid, textvariable=self.view_var, values=view_labels, state="readonly", width=28
        )
        view_combo.grid(row=0, column=1, sticky="ew", pady=3)
        view_combo.bind("<<ComboboxSelected>>", lambda _e: self._save_prefs())

        tk.Label(grid, text="Monitor:", font=("Segoe UI", 9), fg=muted, bg=card).grid(
            row=1, column=0, sticky="w", padx=(0, 8), pady=3
        )
        mon_labels = [m["label"] for m in self.monitors]
        saved_mon_idx = min(int(self.cfg.get("monitor_index", 0)), len(self.monitors) - 1)
        self.monitor_var = tk.StringVar(value=mon_labels[saved_mon_idx])
        mon_combo = ttk.Combobox(
            grid, textvariable=self.monitor_var, values=mon_labels, state="readonly", width=28
        )
        mon_combo.grid(row=1, column=1, sticky="ew", pady=3)
        mon_combo.bind("<<ComboboxSelected>>", lambda _e: self._save_prefs())

        tk.Label(grid, text="Deckkraft:", font=("Segoe UI", 9), fg=muted, bg=card).grid(
            row=2, column=0, sticky="w", padx=(0, 8), pady=3
        )
        op_frame = tk.Frame(grid, bg=card)
        op_frame.grid(row=2, column=1, sticky="ew", pady=3)
        self.opacity_var = tk.IntVar(value=int(self.cfg.get("opacity", 100)))
        self.opacity_text = tk.Label(
            op_frame,
            text=f"{self.opacity_var.get()}%",
            font=("Consolas", 9),
            fg=fg,
            bg=card,
            width=5,
        )
        tk.Scale(
            op_frame,
            from_=40,
            to=100,
            orient="horizontal",
            variable=self.opacity_var,
            showvalue=False,
            bg=card,
            fg=fg,
            troughcolor="#020617",
            highlightthickness=0,
            command=lambda val: (
                self.opacity_text.configure(text=f"{int(float(val))}%"),
                self._save_prefs(),
            ),
        ).pack(side="left", fill="x", expand=True)
        self.opacity_text.pack(side="right")
        grid.columnconfigure(1, weight=1)

        self.autostart_var = tk.BooleanVar(
            value=bool(self.cfg.get("autostart_wallpaper", False))
        )
        tk.Checkbutton(
            wp_card,
            text="Beim Windows-Start automatisch als Desktop-Hintergrund aktivieren",
            variable=self.autostart_var,
            command=self._toggle_autostart,
            font=("Segoe UI", 8),
            fg=muted,
            bg=card,
            selectcolor="#020617",
            activebackground=card,
            activeforeground=fg,
        ).pack(anchor="w", pady=(4, 8))

        wp_btns = tk.Frame(wp_card, bg=card)
        wp_btns.pack(fill="x")
        self.wp_start_btn = tk.Button(
            wp_btns,
            text="Als Desktop-Hintergrund starten",
            command=self.start_wallpaper_mode,
            font=("Segoe UI", 9, "bold"),
            bg=accent,
            fg="#020617",
            activebackground="#38bdf8",
            relief="flat",
            padx=14,
            pady=6,
            cursor="hand2",
        )
        self.wp_start_btn.pack(side="left", padx=(0, 8))

        self.wp_stop_btn = tk.Button(
            wp_btns,
            text="Wallpaper stoppen",
            command=self.stop_wallpaper_mode,
            font=("Segoe UI", 9, "bold"),
            bg="#334155",
            fg=fg,
            activebackground="#f43f5e",
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
        )
        self.wp_stop_btn.pack(side="left")

        # 3. Desktop-Bridge Card
        bridge_card = tk.Frame(self.root, bg=card, padx=14, pady=10)
        bridge_card.pack(fill="x", padx=18, pady=(0, 10))

        top_b = tk.Frame(bridge_card, bg=card)
        top_b.pack(fill="x")
        self.status_label = tk.Label(
            top_b,
            text="Maus-Bridge: Gestoppt",
            font=("Segoe UI", 9, "bold"),
            fg="#fbbf24",
            bg=card,
        )
        self.status_label.pack(side="left")

        self.bridge_btn = tk.Button(
            top_b,
            text="Bridge starten",
            command=self.toggle_bridge,
            font=("Segoe UI", 9, "bold"),
            bg="#10b981",
            fg="#020617",
            activebackground="#34d399",
            relief="flat",
            padx=12,
            pady=4,
            cursor="hand2",
        )
        self.bridge_btn.pack(side="right")

        self.confirm_var = tk.BooleanVar(value=bool(self.cfg.get("require_confirm", True)))
        tk.Checkbutton(
            bridge_card,
            text="Jede Maus-/Tastaturaktion vor Ausführung per Dialog bestätigen (empfohlen)",
            variable=self.confirm_var,
            command=self._save_prefs,
            font=("Segoe UI", 8),
            fg=muted,
            bg=card,
            selectcolor="#020617",
            activebackground=card,
            activeforeground=fg,
        ).pack(anchor="w", pady=(6, 0))

        # 4. Log Box
        log_frame = tk.Frame(self.root, bg=bg, padx=18, pady=(0, 12))
        log_frame.pack(fill="both", expand=True)
        tk.Label(
            log_frame,
            text="Protokoll (Not-Aus für Maus-Bridge: Cursor in obere linke Ecke ziehen)",
            font=("Segoe UI", 8),
            fg=muted,
            bg=bg,
        ).pack(anchor="w", pady=(0, 4))

        self.log_box = scrolledtext.ScrolledText(
            log_frame,
            font=("Consolas", 9),
            bg="#0f172a",
            fg="#e2e8f0",
            relief="flat",
            state="disabled",
            height=7,
        )
        self.log_box.pack(fill="both", expand=True)
        self.log("Bereit. Wähle deine Ansicht und klicke auf 'Als Desktop-Hintergrund starten'.")

    def _selected_monitor(self) -> dict:
        chosen = self.monitor_var.get()
        for m in self.monitors:
            if m["label"] == chosen:
                return m
        return self.monitors[0]

    def _save_prefs(self) -> None:
        self.cfg["server_url"] = self.url_var.get().strip() or DEFAULT_SERVER_URL
        self.cfg["require_confirm"] = bool(self.confirm_var.get())
        self.cfg["wallpaper_view"] = WALLPAPER_VIEWS.get(self.view_var.get(), "jarvis")
        self.cfg["monitor_index"] = self._selected_monitor()["index"]
        self.cfg["opacity"] = int(self.opacity_var.get())
        self.cfg["autostart_wallpaper"] = bool(self.autostart_var.get())
        save_config(self.cfg)

    def _toggle_autostart(self) -> None:
        self._save_prefs()
        ok = set_windows_autostart(bool(self.autostart_var.get()))
        if ok:
            state = "aktiviert" if self.autostart_var.get() else "deaktiviert"
            self.log(f"Windows-Autostart für Live-Wallpaper {state}.")
        else:
            self.log("Autostart konnte nur unter Windows in der Registry gesetzt werden.")

    def log(self, message: str) -> None:
        self.log_queue.put(message)

    def _poll_queues(self) -> None:
        while not self.log_queue.empty():
            msg = self.log_queue.get_nowait()
            self.log_box.configure(state="normal")
            self.log_box.insert("end", f"{msg}\n")
            self.log_box.see("end")
            self.log_box.configure(state="disabled")

        while not self.confirm_queue.empty():
            cmd, event, result_box = self.confirm_queue.get_nowait()
            action = cmd.get("action", "?")
            detail = json.dumps(cmd, ensure_ascii=False)
            approved = messagebox.askyesno(
                "HOMEAI Desktop-Aktion bestätigen",
                f"JARVIS möchte folgende Aktion ausführen:\n\n{action}\n{detail}\n\nErlauben?",
            )
            result_box.append(bool(approved))
            event.set()

        if self.wallpaper_proc and self.wallpaper_proc.poll() is not None:
            self.wallpaper_proc = None
            self.wp_status_label.configure(text="Inaktiv", fg="#94a3b8")

        self.root.after(120, self._poll_queues)

    def _validate_url(self) -> str | None:
        url = self.url_var.get().strip()
        if not (url.startswith("http://") or url.startswith("https://")):
            messagebox.showerror(
                "Ungültige Adresse", "Bitte gib eine Adresse mit http:// oder https:// ein."
            )
            return None
        return url

    def start_wallpaper_mode(self) -> None:
        base_url = self._validate_url()
        if not base_url:
            return
        self._save_prefs()
        self.stop_wallpaper_mode(silent=True)

        view_code = WALLPAPER_VIEWS.get(self.view_var.get(), "jarvis")
        target_url = build_wallpaper_url(base_url, view_code)
        mon = self._selected_monitor()
        opacity = int(self.opacity_var.get())

        cmd = (
            [sys.executable]
            if getattr(sys, "frozen", False)
            else [sys.executable, os.path.abspath(__file__)]
        )
        cmd.extend(
            [
                "--wallpaper-host",
                target_url,
                str(mon["x"]),
                str(mon["y"]),
                str(mon["w"]),
                str(mon["h"]),
                str(opacity),
            ]
        )

        try:
            self.wallpaper_proc = subprocess.Popen(cmd)
            self.wp_status_label.configure(
                text=f"Aktiv ({mon['w']}x{mon['h']})", fg="#34d399"
            )
            self.log(
                f"Live-Wallpaper gestartet auf {mon['label']} ({self.view_var.get()}, {opacity}%)."
            )
        except Exception as exc:
            self.log(f"Live-Wallpaper konnte nicht gestartet werden: {exc}")

    def stop_wallpaper_mode(self, silent: bool = False) -> None:
        if self.wallpaper_proc:
            try:
                self.wallpaper_proc.terminate()
                self.wallpaper_proc.wait(timeout=3)
            except Exception:
                try:
                    self.wallpaper_proc.kill()
                except Exception:
                    pass
            self.wallpaper_proc = None
        refresh_windows_desktop()
        self.wp_status_label.configure(text="Inaktiv", fg="#94a3b8")
        if not silent:
            self.log("Live-Wallpaper gestoppt und Desktop wiederhergestellt.")

    def open_dashboard(self) -> None:
        url = self._validate_url()
        if not url:
            return
        self._save_prefs()
        browser = find_chromium_browser()
        if browser:
            try:
                subprocess.Popen([browser, f"--app={url}"])
                self.log(f"App-Fenster geöffnet: {url}")
                return
            except Exception as exc:
                self.log(f"App-Modus fehlgeschlagen ({exc}), öffne Standard-Browser…")
        webbrowser.open(url)
        self.log(f"Im Standard-Browser geöffnet: {url}")

    def toggle_bridge(self) -> None:
        if self.bridge_running:
            self.stop_bridge()
        else:
            self.start_bridge()

    def start_bridge(self) -> None:
        if websockets is None or pyautogui is None:
            messagebox.showwarning(
                "Abhängigkeiten fehlen",
                "Für die Desktop-Bridge werden 'websockets' und 'pyautogui' benötigt.\n"
                "Installiere sie mit: pip install websockets pyautogui",
            )
            return
        pyautogui.FAILSAFE = True
        self.bridge_running = True
        self.status_label.configure(
            text=f"Maus-Bridge: Aktiv (ws://{BRIDGE_HOST}:{BRIDGE_PORT})", fg="#34d399"
        )
        self.bridge_btn.configure(text="Bridge stoppen", bg="#f43f5e", fg="#ffffff")
        threading.Thread(target=self._run_bridge_thread, daemon=True).start()
        self.log(f"Maus-Bridge gestartet auf ws://{BRIDGE_HOST}:{BRIDGE_PORT}")

    def stop_bridge(self) -> None:
        self.bridge_running = False
        if self.bridge_loop and self.bridge_stop_event:
            self.bridge_loop.call_soon_threadsafe(self.bridge_stop_event.set)
        self.status_label.configure(text="Maus-Bridge: Gestoppt", fg="#fbbf24")
        self.bridge_btn.configure(
            text="Bridge starten", bg="#10b981", fg="#020617"
        )
        self.log("Maus-Bridge gestoppt.")

    def _run_bridge_thread(self) -> None:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        self.bridge_loop = loop
        stop_event = asyncio.Event()
        self.bridge_stop_event = stop_event

        async def handle_client(ws) -> None:
            self.log("HOMEAI Browser verbunden.")
            try:
                async for raw in ws:
                    try:
                        cmd = json.loads(raw)
                    except Exception:
                        await ws.send(json.dumps({"ok": False, "error": "invalid_json"}))
                        continue

                    if self.confirm_var.get():
                        ev = threading.Event()
                        box: list[bool] = []
                        self.confirm_queue.put((cmd, ev, box))
                        ev.wait(timeout=30)
                        if not box or not box[0]:
                            self.log(f"Abgelehnt: {cmd.get('action')}")
                            await ws.send(json.dumps({"ok": False, "reason": "denied"}))
                            continue

                    action = cmd.get("action")
                    try:
                        if action == "move":
                            pyautogui.moveTo(int(cmd["x"]), int(cmd["y"]), duration=0.35)
                        elif action == "click":
                            pyautogui.click(int(cmd["x"]), int(cmd["y"]))
                        elif action == "type":
                            pyautogui.write(str(cmd.get("text", ""))[:500], interval=0.02)
                        else:
                            await ws.send(json.dumps({"ok": False, "reason": "unknown_action"}))
                            continue
                        self.log(f"Ausgeführt: {action}")
                        await ws.send(json.dumps({"ok": True}))
                    except Exception as exc:
                        self.log(f"Fehler bei {action}: {exc}")
                        await ws.send(json.dumps({"ok": False, "error": str(exc)}))
            finally:
                self.log("Browser-Verbindung geschlossen.")

        async def serve() -> None:
            async with websockets.serve(handle_client, BRIDGE_HOST, BRIDGE_PORT):
                await stop_event.wait()

        try:
            loop.run_until_complete(serve())
        except Exception as exc:
            self.log(f"Bridge-Fehler: {exc}")
        finally:
            loop.close()


def main() -> None:
    if len(sys.argv) >= 8 and sys.argv[1] == "--wallpaper-host":
        _, _, url, x, y, w, h, opacity = sys.argv[:8]
        run_wallpaper_host_process(url, int(x), int(y), int(w), int(h), int(opacity))
        return

    auto_wallpaper = "--autostart-wallpaper" in sys.argv
    root = tk.Tk()
    app = HomeAiClientApp(root, auto_start_wallpaper=auto_wallpaper)
    root.protocol(
        "WM_DELETE_WINDOW",
        lambda: (app.stop_wallpaper_mode(silent=True), app.stop_bridge(), root.destroy()),
    )
    root.mainloop()


if __name__ == "__main__":
    main()
