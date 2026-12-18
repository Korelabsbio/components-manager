"""
Server MCP di Components Manager per Claude Desktop (trasporto stdio).

L'agente cerca i componenti (con la ricerca web di Claude Desktop), prepara
una bozza tramite il backend FastAPI e inserisce nel database solo le righe
che l'utente conferma. Il server non accede mai direttamente a MariaDB:
passa sempre dalle API REST, che validano i dati e applicano i permessi.

Configurazione (variabili d'ambiente, da "env" in claude_desktop_config.json):
    CM_API_URL    URL base delle API      (default http://127.0.0.1:8000/api)
    CM_USERNAME   utente del backend con ruolo readwrite (es. mcp-agent)
    CM_PASSWORD   password dell'utente
    CM_TIMEOUT    timeout HTTP in secondi (default 20)

Nota: stdout è riservato al protocollo MCP. I log vanno su stderr.
"""
import difflib
import json
import logging
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

from pydantic import BaseModel, Field
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

logging.basicConfig(stream=sys.stderr, level=logging.INFO,
                    format="%(asctime)s components-manager-mcp %(levelname)s %(message)s")
log = logging.getLogger(__name__)

API_URL = os.getenv("CM_API_URL", "http://127.0.0.1:8000/api").rstrip("/")
USERNAME = os.getenv("CM_USERNAME", "")
PASSWORD = os.getenv("CM_PASSWORD", "")
TIMEOUT = float(os.getenv("CM_TIMEOUT", "20"))

TBD_LABEL = "TO BE DEFINED"   # deve coincidere con app/constants.py


# ─────────────────────────── Client HTTP ───────────────────────────

class ApiClient:
    """Client minimo (solo libreria standard) con login JWT e nuovo login su 401."""

    def __init__(self):
        self._token: str | None = None

    def _send(self, method: str, path: str, body=None, params=None, auth=True):
        url = API_URL + path
        if params:
            url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Accept", "application/json")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        if auth and self._token:
            req.add_header("Authorization", f"Bearer {self._token}")
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            raw = resp.read()
            return json.loads(raw) if raw else None

    def _login(self):
        if not USERNAME or not PASSWORD:
            raise ToolError("CM_USERNAME e CM_PASSWORD non configurati in claude_desktop_config.json")
        try:
            res = self._send("POST", "/auth/login",
                             {"username": USERNAME, "password": PASSWORD}, auth=False)
        except urllib.error.HTTPError as e:
            raise ToolError(f"Login fallito per '{USERNAME}': {self._detail(e)}") from None
        except urllib.error.URLError as e:
            raise ToolError(self._unreachable(e)) from None
        self._token = res["token"]
        log.info("login eseguito come %s", USERNAME)

    @staticmethod
    def _detail(e: urllib.error.HTTPError) -> str:
        try:
            detail = json.loads(e.read()).get("detail")
        except Exception:
            detail = None
        if isinstance(detail, (dict, list)):
            detail = json.dumps(detail, ensure_ascii=False)
        return f"HTTP {e.code}: {detail or e.reason}"

    @staticmethod
    def _unreachable(e) -> str:
        return f"Backend non raggiungibile su {API_URL} ({getattr(e, 'reason', e)}). Il backend è avviato?"

    def request(self, method: str, path: str, body=None, params=None):
        if not self._token:
            self._login()
        for attempt in (1, 2):
            try:
                return self._send(method, path, body, params)
            except urllib.error.HTTPError as e:
                if e.code == 401 and attempt == 1:      # token scaduto: nuovo login e riprova
                    self._token = None
                    self._login()
                    continue
                raise ToolError(self._detail(e)) from None
            except urllib.error.URLError as e:
                raise ToolError(self._unreachable(e)) from None


api = ApiClient()


# ─────────────────────────── Supporto ───────────────────────────

def _categories() -> list[dict]:
    return api.request("GET", "/categories")


def _resolve_category(path: str) -> dict:
    """Categoria esistente con quel path (maiuscole e spazi attorno a '/' ignorati)."""
    norm = "/".join(p.strip() for p in path.split("/") if p.strip())
    cats = _categories()
    for c in cats:
        if c["path"].lower() == norm.lower():
            return c
    close = difflib.get_close_matches(norm, [c["path"] for c in cats], n=5, cutoff=0.5)
    hint = f" Percorsi simili: {', '.join(close)}." if close else ""
    raise ToolError(
        f"Categoria '{norm}' non trovata.{hint} Se serve una categoria nuova, chiedi conferma "
        "all'utente: verrà creata al momento dell'inserimento."
    )


def _top(values, n):
    return list(values or [])[:n]


def _cell(text) -> str:
    return str(text or "").replace("|", "\\|").replace("\n", " ")


def _preview(draft: dict) -> dict:
    """Riduce la bozza a ciò che serve all'agente, con una tabella da mostrare all'utente."""
    rows = []
    lines = [
        "| # | Stato | Componente | Produttore / MPN | Categoria | Symbol | Footprint | Note |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for r in draft["rows"]:
        d = r["data"]
        notes = [e["text"] for e in r["errors"]] + [w["text"] for w in r["warnings"]]
        rows.append({
            "index": r["index"],
            "status": r["status"],
            "description": d["description"],
            "manufacturer": d["manufacturer"],
            "mpn": d["mpn"],
            "category_path": d["category_path"],
            "symbol": r["display"]["symbol"],
            "footprint": r["display"]["footprint"],
            "kicad_symbol_value": d["kicad_symbol_value"],
            "datasheet": d["datasheet"],
            "fields": {f["field_name"]: f["field_value"] for f in d["fields"]},
            "source": d["source"],
            "errors": [e["text"] for e in r["errors"]],
            "warnings": [w["text"] for w in r["warnings"]],
        })
        lines.append(
            f"| {r['index']} | {r['status']} | {_cell(d['description'])} | "
            f"{_cell(d['manufacturer'])} / {_cell(d['mpn'])} | {_cell(d['category_path'])} | "
            f"{_cell(r['display']['symbol'])} | {_cell(r['display']['footprint'])} | "
            f"{_cell('; '.join(notes))} |"
        )
    return {
        "draft_id": draft["id"],
        "status": draft["status"],
        "expires_at": draft["expires_at"],
        "summary": draft["summary"],
        "committable_rows": [r["index"] for r in draft["rows"] if r["status"] in ("new", "warning")],
        "preview_markdown": "\n".join(lines),
        "rows": rows,
    }


# ─────────────────────────── Server ───────────────────────────

INSTRUCTIONS = f"""
Server per inserire componenti elettronici nel database Components Manager (usato da KiCad).

Procedura obbligatoria:
1. Per ogni componente richiesto cerca i dati sul web, preferendo la pagina del produttore o il
   datasheet ufficiale. Non inventare parametri: un dato non verificato resta vuoto.
   Indica in `source` l'URL da cui hai preso i dati.
2. Scegli la categoria con list_categories. Usa categorie esistenti; proponi una categoria nuova
   solo se nessuna è adatta e solo dopo l'approvazione dell'utente.
3. Chiama get_category_schema e usa ESATTAMENTE i nomi dei campi già presenti nella categoria
   (stesse maiuscole e spaziatura) e lo stesso stile dei valori. Aggiungi campi nuovi solo se
   necessari, e dillo all'utente.
4. Chiama find_existing per ogni MPN: non proporre componenti già presenti.
5. Symbol e footprint: chiama suggest_kicad_refs e proponi all'utente i valori già usati nella
   categoria, oppure usa quelli che l'utente ti indica (formato Libreria:Nome). Se l'utente non
   li conferma, lascia i campi vuoti: il componente verrà salvato come "{TBD_LABEL}" e
   completato in seguito. Non inventare mai nomi di librerie, simboli o footprint KiCad.
6. Chiama stage_components (anche con più componenti insieme) e mostra all'utente la tabella
   `preview_markdown` completa, con errori e avvisi.
7. Chiedi esplicitamente quali righe inserire. Chiama commit_draft SOLO dopo una conferma
   esplicita dell'utente che indichi le righe (o "tutte"); mai di tua iniziativa.
   Per correggere una riga, crea una nuova bozza e scarta la precedente con discard_draft.
8. Una bozza scade dopo un tempo limitato: se è scaduta, ricreala.
""".strip()

mcp = MCPServer("components-manager", instructions=INSTRUCTIONS, version="0.1.0")

READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)


class DraftField(BaseModel):
    field_name: str = Field(description="Nome esatto del campo, come restituito da get_category_schema")
    field_value: str = Field(description="Valore del campo, nello stile dei valori esistenti")


class ComponentDraft(BaseModel):
    category_path: str = Field(description="Percorso completo della categoria, es. 'Passive/Resistors/SMD/0402'")
    description: str = Field(description="Descrizione breve, nello stile delle descrizioni esistenti nella categoria")
    description_long: str = Field(default="", description="Descrizione estesa")
    keywords: str = Field(default="", description="Parole chiave separate da spazi")
    manufacturer: str = Field(default="", description="Produttore, preferibilmente con il nome già usato nel database")
    mpn: str = Field(default="", description="Manufacturer Part Number esatto")
    datasheet: str = Field(default="", description="URL del datasheet ufficiale (salvato solo insieme all'MPN)")
    symbol: str | None = Field(default=None, description=(
        "Symbol KiCad 'Libreria:Nome', SOLO se indicato o confermato dall'utente; altrimenti ometti"))
    footprint: str | None = Field(default=None, description=(
        "Footprint KiCad 'Libreria:Nome', SOLO se indicato o confermato dall'utente; altrimenti ometti"))
    kicad_symbol_value: str = Field(default="", description="Valore mostrato sullo schema, es. '10k', '100nF', 'LM317'")
    fields: list[DraftField] = Field(default_factory=list, description="Parametri tecnici")
    source: str = Field(default="", description="URL della pagina da cui provengono i dati")


@mcp.tool(annotations=READ_ONLY)
def list_categories(contains: str = "") -> dict:
    """Elenca le categorie del database (percorsi completi). `contains` filtra senza distinzione di maiuscole."""
    cats = _categories()
    if contains:
        cats = [c for c in cats if contains.lower() in c["path"].lower()]
    return {"count": len(cats), "categories": [{"id": c["id"], "path": c["path"]} for c in cats]}


@mcp.tool(annotations=READ_ONLY)
def get_category_schema(category_path: str) -> dict:
    """
    Nomi dei campi ed esempi di valori già usati in una categoria. Da usare prima di
    stage_components per riutilizzare gli stessi nomi di campo e lo stesso stile.
    """
    cat = _resolve_category(category_path)
    s = api.request("GET", f"/categories/{cat['id']}/suggestions")
    fields = s.get("fields") or {}
    return {
        "category": {"id": cat["id"], "path": cat["path"]},
        "field_names": s.get("field_names") or [],
        "field_value_examples": {k: _top(v, 8) for k, v in fields.items()},
        "description_examples": _top(s.get("description"), 5),
        "keywords_examples": _top(s.get("keywords"), 3),
        "kicad_value_examples": _top(s.get("kicad_value"), 8),
        "manufacturers": _top(s.get("manufacturer"), 15),
        "note": "Esempi ordinati per frequenza. Campi e valori riguardano solo questa categoria, non le sottocategorie.",
    }


@mcp.tool(annotations=READ_ONLY)
def suggest_kicad_refs(category_path: str) -> dict:
    """
    Symbol e footprint KiCad già usati nella categoria, dal più frequente. Sono solo proposte
    da sottoporre all'utente: non usarli senza la sua conferma.
    """
    cat = _resolve_category(category_path)
    s = api.request("GET", f"/categories/{cat['id']}/suggestions")
    return {
        "category": cat["path"],
        "symbols": _top(s.get("symbol"), 30),
        "footprints": _top(s.get("footprint"), 30),
        "if_not_confirmed": f"ometti symbol/footprint: il componente sarà salvato come '{TBD_LABEL}'",
    }


@mcp.tool(annotations=READ_ONLY)
def find_existing(mpn: str, manufacturer: str = "") -> dict:
    """Cerca nel database componenti con questo MPN (corrispondenza esatta e simili)."""
    if not mpn.strip():
        raise ToolError("Indica un MPN")
    rows = api.request("GET", "/components", params={"q": mpn.strip()})
    exact, similar = [], []
    for r in rows:
        item = {"id": r["id"], "description": r["description"], "manufacturer": r["manufacturer"],
                "mpn": r["mpn"], "category_path": r["category_path"]}
        same_mpn = (r["mpn"] or "").lower() == mpn.strip().lower()
        same_mfr = not manufacturer or (r["manufacturer"] or "").lower() == manufacturer.strip().lower()
        (exact if same_mpn and same_mfr else similar).append(item)
    return {"exists": bool(exact), "exact": exact, "similar": similar[:10]}


@mcp.tool(annotations=ToolAnnotations(read_only_hint=False, destructive_hint=False,
                                      idempotent_hint=False, open_world_hint=False))
def stage_components(components: list[ComponentDraft], note: str = "") -> dict:
    """
    Crea una bozza con uno o più componenti. NON inserisce nulla nel database: valida le righe
    (duplicati, formato symbol/footprint, categoria) e restituisce l'anteprima. Mostra
    all'utente `preview_markdown` e chiedi quali righe confermare.
    Stati: new = inseribile; warning = inseribile con avvisi; duplicate/error = non inseribile.
    """
    if not components:
        raise ToolError("Nessun componente da inserire")
    body = {"components": [c.model_dump() for c in components], "note": note}
    return _preview(api.request("POST", "/drafts", body))


@mcp.tool(annotations=READ_ONLY)
def get_draft(draft_id: str) -> dict:
    """Rilegge una bozza e il suo stato (open, committed, discarded, expired)."""
    return _preview(api.request("GET", f"/drafts/{draft_id}"))


@mcp.tool(annotations=ToolAnnotations(read_only_hint=False, destructive_hint=False,
                                      idempotent_hint=False, open_world_hint=False))
def commit_draft(draft_id: str, rows: list[int]) -> dict:
    """
    Inserisce nel database le righe indicate di una bozza, tutte insieme (se una fallisce
    non viene inserito nulla). Usare SOLO dopo che l'utente ha confermato esplicitamente
    quelle righe. Una bozza si può confermare una sola volta.
    """
    if not rows:
        raise ToolError("Indica almeno una riga da inserire")
    res = api.request("POST", f"/drafts/{draft_id}/commit", {"rows": rows})
    pending = [c for c in res["created"] if c["symbol_tbd"] or c["footprint_tbd"]]
    if pending:
        res["note"] = (f"{len(pending)} componenti salvati con symbol/footprint '{TBD_LABEL}': "
                       "non compaiono in KiCad finché non vengono completati.")
    return res


@mcp.tool(annotations=ToolAnnotations(read_only_hint=False, destructive_hint=False,
                                      idempotent_hint=True, open_world_hint=False))
def discard_draft(draft_id: str) -> dict:
    """Scarta una bozza aperta senza inserire nulla."""
    return api.request("DELETE", f"/drafts/{draft_id}")


def main():
    log.info("avvio: API %s, utente %s", API_URL, USERNAME or "(non configurato)")
    mcp.run()          # stdio


if __name__ == "__main__":
    main()
