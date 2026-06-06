"""
Components Manager Plugin for KiCad 10
Connects KiCad to the Components Manager webapp via REST API.
"""

import os
import json
import webbrowser
import urllib.request
import urllib.error
import pcbnew
import wx

# ── Configuration ──
CONFIG_FILE = os.path.join(os.path.dirname(__file__), "config.json")

DEFAULT_CONFIG = {
    "api_url": "http://127.0.0.1:8000",
    "webapp_url": "http://localhost:5173",
    "dbl_path": "C:/DBKicadMaria/components_manager.kicad_dbl",
    "username": "",
    "password": "",
    "token": "",
}


def load_config():
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r") as f:
                cfg = json.load(f)
                for k, v in DEFAULT_CONFIG.items():
                    if k not in cfg:
                        cfg[k] = v
                return cfg
        except Exception:
            pass
    return dict(DEFAULT_CONFIG)


def save_config(cfg):
    try:
        with open(CONFIG_FILE, "w") as f:
            json.dump(cfg, f, indent=2)
    except Exception as e:
        wx.MessageBox(f"Errore salvataggio configurazione:\n{e}", "Errore", wx.OK | wx.ICON_ERROR)


def api_request(cfg, path, method="GET", data=None):
    url = cfg["api_url"].rstrip("/") + path
    headers = {"Content-Type": "application/json"}
    if cfg.get("token"):
        headers["Authorization"] = f"Bearer {cfg['token']}"
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8")), resp.status
    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="replace")
        try:
            detail = json.loads(error_body).get("detail", error_body)
        except Exception:
            detail = error_body
        return {"error": True, "detail": detail, "status": e.code}, e.code
    except urllib.error.URLError as e:
        return {"error": True, "detail": f"Connessione fallita: {e.reason}"}, 0
    except Exception as e:
        return {"error": True, "detail": str(e)}, 0


def ensure_auth(cfg):
    if cfg.get("token"):
        result, status = api_request(cfg, "/api/auth/me")
        if status == 200:
            return True

    if not cfg.get("username") or not cfg.get("password"):
        dlg = LoginDialog(None, cfg)
        result = dlg.ShowModal()
        if result == wx.ID_OK:
            cfg["username"] = dlg.get_username()
            cfg["password"] = dlg.get_password()
            save_config(cfg)
        else:
            dlg.Destroy()
            return False
        dlg.Destroy()

    login_data = {"username": cfg["username"], "password": cfg["password"]}
    result, status = api_request(cfg, "/api/auth/login", method="POST", data=login_data)

    if status == 200 and "token" in result:
        cfg["token"] = result["token"]
        save_config(cfg)
        return True
    else:
        detail = result.get("detail", "Login fallito")
        wx.MessageBox(f"Login fallito:\n{detail}", "Errore autenticazione", wx.OK | wx.ICON_ERROR)
        cfg["token"] = ""
        cfg["username"] = ""
        cfg["password"] = ""
        save_config(cfg)
        return False


class LoginDialog(wx.Dialog):
    def __init__(self, parent, cfg):
        super().__init__(parent, title="Components Manager - Login",
                         size=(380, 250),
                         style=wx.DEFAULT_DIALOG_STYLE | wx.STAY_ON_TOP)

        panel = wx.Panel(self)
        main_sizer = wx.BoxSizer(wx.VERTICAL)

        # Title
        title = wx.StaticText(panel, label="Accedi a Components Manager")
        font = title.GetFont()
        font.SetWeight(wx.FONTWEIGHT_BOLD)
        font.SetPointSize(12)
        title.SetFont(font)
        main_sizer.Add(title, 0, wx.ALL | wx.ALIGN_CENTER, 15)

        # Server info
        url_text = wx.StaticText(panel, label=f"Server: {cfg.get('api_url', '')}")
        url_text.SetForegroundColour(wx.Colour(128, 128, 128))
        main_sizer.Add(url_text, 0, wx.LEFT | wx.RIGHT | wx.BOTTOM | wx.ALIGN_CENTER, 5)

        # Form grid
        grid = wx.FlexGridSizer(2, 2, 8, 10)
        grid.AddGrowableCol(1)

        grid.Add(wx.StaticText(panel, label="Username:"), 0, wx.ALIGN_CENTER_VERTICAL)
        self._txt_user = wx.TextCtrl(panel, value=cfg.get("username", ""), size=(250, -1))
        grid.Add(self._txt_user, 1, wx.EXPAND)

        grid.Add(wx.StaticText(panel, label="Password:"), 0, wx.ALIGN_CENTER_VERTICAL)
        self._txt_pass = wx.TextCtrl(panel, value=cfg.get("password", ""), size=(250, -1), style=wx.TE_PASSWORD)
        grid.Add(self._txt_pass, 1, wx.EXPAND)

        main_sizer.Add(grid, 0, wx.ALL | wx.EXPAND, 15)

        # Buttons
        btn_sizer = wx.BoxSizer(wx.HORIZONTAL)
        btn_sizer.AddStretchSpacer()

        btn_cancel = wx.Button(panel, label="Annulla")
        btn_cancel.Bind(wx.EVT_BUTTON, self._on_cancel)
        btn_sizer.Add(btn_cancel, 0, wx.RIGHT, 10)

        btn_login = wx.Button(panel, label="Accedi")
        btn_login.SetDefault()
        btn_login.Bind(wx.EVT_BUTTON, self._on_login)
        btn_sizer.Add(btn_login, 0)

        main_sizer.Add(btn_sizer, 0, wx.ALL | wx.EXPAND, 15)

        panel.SetSizer(main_sizer)
        self.Centre()
        self._txt_user.SetFocus()

    def _on_login(self, event):
        if not self._txt_user.GetValue().strip() or not self._txt_pass.GetValue().strip():
            wx.MessageBox("Inserisci username e password", "Attenzione", wx.OK | wx.ICON_WARNING)
            return
        self.EndModal(wx.ID_OK)

    def _on_cancel(self, event):
        self.EndModal(wx.ID_CANCEL)

    def get_username(self):
        return self._txt_user.GetValue().strip()

    def get_password(self):
        return self._txt_pass.GetValue().strip()


class SettingsDialog(wx.Dialog):
    def __init__(self, parent, cfg):
        super().__init__(parent, title="Components Manager - Impostazioni",
                         size=(480, 320),
                         style=wx.DEFAULT_DIALOG_STYLE | wx.STAY_ON_TOP)
        self.cfg = dict(cfg)

        panel = wx.Panel(self)
        main_sizer = wx.BoxSizer(wx.VERTICAL)

        title = wx.StaticText(panel, label="Configurazione Plugin")
        font = title.GetFont()
        font.SetWeight(wx.FONTWEIGHT_BOLD)
        font.SetPointSize(11)
        title.SetFont(font)
        main_sizer.Add(title, 0, wx.ALL, 12)

        grid = wx.FlexGridSizer(4, 2, 8, 10)
        grid.AddGrowableCol(1)

        # API URL
        grid.Add(wx.StaticText(panel, label="URL Backend:"), 0, wx.ALIGN_CENTER_VERTICAL)
        self._txt_api = wx.TextCtrl(panel, value=cfg.get("api_url", ""))
        grid.Add(self._txt_api, 1, wx.EXPAND)

        # Webapp URL
        grid.Add(wx.StaticText(panel, label="URL Webapp:"), 0, wx.ALIGN_CENTER_VERTICAL)
        self._txt_webapp = wx.TextCtrl(panel, value=cfg.get("webapp_url", ""))
        grid.Add(self._txt_webapp, 1, wx.EXPAND)

        # DBL path
        grid.Add(wx.StaticText(panel, label="File .kicad_dbl:"), 0, wx.ALIGN_CENTER_VERTICAL)
        dbl_sizer = wx.BoxSizer(wx.HORIZONTAL)
        self._txt_dbl = wx.TextCtrl(panel, value=cfg.get("dbl_path", ""))
        btn_browse = wx.Button(panel, label="...", size=(30, -1))
        btn_browse.Bind(wx.EVT_BUTTON, self._on_browse)
        dbl_sizer.Add(self._txt_dbl, 1, wx.RIGHT, 5)
        dbl_sizer.Add(btn_browse, 0)
        grid.Add(dbl_sizer, 1, wx.EXPAND)

        # Username
        grid.Add(wx.StaticText(panel, label="Username:"), 0, wx.ALIGN_CENTER_VERTICAL)
        self._txt_user = wx.TextCtrl(panel, value=cfg.get("username", ""))
        grid.Add(self._txt_user, 1, wx.EXPAND)

        main_sizer.Add(grid, 0, wx.ALL | wx.EXPAND, 12)

        # Buttons
        btn_sizer = wx.BoxSizer(wx.HORIZONTAL)
        btn_sizer.AddStretchSpacer()

        btn_cancel = wx.Button(panel, label="Annulla")
        btn_cancel.Bind(wx.EVT_BUTTON, lambda e: self.EndModal(wx.ID_CANCEL))
        btn_sizer.Add(btn_cancel, 0, wx.RIGHT, 10)

        btn_save = wx.Button(panel, label="Salva")
        btn_save.SetDefault()
        btn_save.Bind(wx.EVT_BUTTON, self._on_save)
        btn_sizer.Add(btn_save, 0)

        main_sizer.Add(btn_sizer, 0, wx.ALL | wx.EXPAND, 12)

        panel.SetSizer(main_sizer)
        self.Centre()

    def _on_browse(self, event):
        dlg = wx.FileDialog(self, "Seleziona file .kicad_dbl",
                            wildcard="KiCad DBL (*.kicad_dbl)|*.kicad_dbl|Tutti (*.*)|*.*",
                            style=wx.FD_OPEN)
        if dlg.ShowModal() == wx.ID_OK:
            self._txt_dbl.SetValue(dlg.GetPath())
        dlg.Destroy()

    def _on_save(self, event):
        self.cfg["api_url"] = self._txt_api.GetValue().strip()
        self.cfg["webapp_url"] = self._txt_webapp.GetValue().strip()
        self.cfg["dbl_path"] = self._txt_dbl.GetValue().strip()
        self.cfg["username"] = self._txt_user.GetValue().strip()
        self.cfg["token"] = ""
        self.cfg["password"] = ""
        self.EndModal(wx.ID_OK)


# ═══════════════════════════════════════════
# Action 1: Regenerate KiCad Views
# ═══════════════════════════════════════════

class RegenerateViewsAction(pcbnew.ActionPlugin):
    def defaults(self):
        self.name = "CM: Rigenera Viste"
        self.category = "Components Manager"
        self.description = "Rigenera le viste KiCad nel database Components Manager"
        self.show_toolbar_button = True
        self.icon_file_name = os.path.join(os.path.dirname(__file__), "icon_regen.png")

    def Run(self):
        cfg = load_config()
        if not ensure_auth(cfg):
            return
        busy = wx.BusyCursor()
        result, status = api_request(cfg, "/api/kicad/regenerate", method="POST")
        del busy
        if status == 200:
            msg = result.get("message", "Viste rigenerate")
            wx.MessageBox(msg, "Components Manager", wx.OK | wx.ICON_INFORMATION)
        else:
            detail = result.get("detail", "Errore sconosciuto")
            wx.MessageBox(f"Errore:\n{detail}", "Errore", wx.OK | wx.ICON_ERROR)


# ═══════════════════════════════════════════
# Action 2: Update .kicad_dbl
# ═══════════════════════════════════════════

class UpdateDblAction(pcbnew.ActionPlugin):
    def defaults(self):
        self.name = "CM: Aggiorna DBL"
        self.category = "Components Manager"
        self.description = "Scarica e aggiorna il file .kicad_dbl da Components Manager"
        self.show_toolbar_button = True
        self.icon_file_name = os.path.join(os.path.dirname(__file__), "icon_dbl.png")

    def Run(self):
        cfg = load_config()
        if not ensure_auth(cfg):
            return
        dbl_path = cfg.get("dbl_path", "")
        if not dbl_path:
            wx.MessageBox("Path .kicad_dbl non configurato.\nApri CM: Impostazioni.",
                          "Configurazione", wx.OK | wx.ICON_WARNING)
            return

        busy = wx.BusyCursor()
        url = cfg["api_url"].rstrip("/") + "/api/kicad/generate-dbl"
        headers = {"Authorization": f"Bearer {cfg.get('token', '')}"}
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                content = resp.read()
            dbl_data = json.loads(content.decode("utf-8"))
            formatted = json.dumps(dbl_data, indent=2, ensure_ascii=False)
            dbl_dir = os.path.dirname(dbl_path)
            if dbl_dir and not os.path.exists(dbl_dir):
                os.makedirs(dbl_dir)
            with open(dbl_path, "w", encoding="utf-8") as f:
                f.write(formatted)
            del busy
            libs_count = len(dbl_data.get("libraries", []))
            wx.MessageBox(
                f"File .kicad_dbl aggiornato!\n\nPath: {dbl_path}\nLibrerie: {libs_count}",
                "Components Manager", wx.OK | wx.ICON_INFORMATION)
        except urllib.error.HTTPError as e:
            del busy
            wx.MessageBox(f"Errore download: HTTP {e.code}", "Errore", wx.OK | wx.ICON_ERROR)
        except Exception as e:
            del busy
            wx.MessageBox(f"Errore:\n{e}", "Errore", wx.OK | wx.ICON_ERROR)


# ═══════════════════════════════════════════
# Action 3: Open Webapp
# ═══════════════════════════════════════════

class OpenWebappAction(pcbnew.ActionPlugin):
    def defaults(self):
        self.name = "CM: Apri Webapp"
        self.category = "Components Manager"
        self.description = "Apri Components Manager nel browser"
        self.show_toolbar_button = True
        self.icon_file_name = os.path.join(os.path.dirname(__file__), "icon_web.png")

    def Run(self):
        cfg = load_config()
        webbrowser.open(cfg.get("webapp_url", "http://localhost:5173"))


# ═══════════════════════════════════════════
# Action 4: Settings
# ═══════════════════════════════════════════

class SettingsAction(pcbnew.ActionPlugin):
    def defaults(self):
        self.name = "CM: Impostazioni"
        self.category = "Components Manager"
        self.description = "Configura il plugin Components Manager"
        self.show_toolbar_button = True
        self.icon_file_name = os.path.join(os.path.dirname(__file__), "icon_settings.png")

    def Run(self):
        cfg = load_config()
        dlg = SettingsDialog(None, cfg)
        if dlg.ShowModal() == wx.ID_OK:
            save_config(dlg.cfg)
            wx.MessageBox("Impostazioni salvate!", "Components Manager", wx.OK | wx.ICON_INFORMATION)
        dlg.Destroy()


# ── Register ──
RegenerateViewsAction().register()
UpdateDblAction().register()
OpenWebappAction().register()
SettingsAction().register()
