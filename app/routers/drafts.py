"""
Bozze di inserimento componenti (usate dal server MCP).

Flusso:
  1. POST   /api/drafts               -> valida le righe e salva la bozza; NON scrive componenti
  2. GET    /api/drafts/{id}          -> rilegge l'anteprima
  3. POST   /api/drafts/{id}/commit   -> inserisce solo le righe indicate, in un'unica transazione
  4. DELETE /api/drafts/{id}          -> scarta la bozza

Garanzie:
  - si possono inserire solo righe presenti in una bozza aperta e non scaduta;
  - si possono inserire solo righe con stato 'new' o 'warning';
  - al commit le righe vengono rivalidate (il DB può essere cambiato nel frattempo):
    se una non è più valida non viene scritto nulla;
  - una bozza si può confermare una sola volta (lock FOR UPDATE + stato 'committed').
"""
import json
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import queries
from app.auth import require_write
from app.constants import TBD_LABEL, DRAFT_TTL_MINUTES, DRAFT_MAX_ROWS
from app.database import get_db, engine
from app.kicad_refs import parse_kicad_ref, is_tbd, KicadRefError
from app.routers.csv_io import find_existing_component

router = APIRouter(tags=["drafts"])

COMMITTABLE = ("new", "warning")


# ── Tabella ──

DDL = """
CREATE TABLE IF NOT EXISTS component_drafts (
    id            CHAR(32)     NOT NULL PRIMARY KEY,
    created_by    INT          NOT NULL,
    created_at    DATETIME     NOT NULL,
    expires_at    DATETIME     NOT NULL,
    status        VARCHAR(16)  NOT NULL DEFAULT 'open',
    note          VARCHAR(500) NOT NULL DEFAULT '',
    rows_json     LONGTEXT     NOT NULL,
    result_json   LONGTEXT     NULL,
    committed_at  DATETIME     NULL,
    INDEX idx_drafts_status (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
"""


def ensure_drafts_table():
    """Crea la tabella se manca e rimuove le bozze chiuse o scadute da più di 7 giorni."""
    with engine.begin() as conn:
        conn.execute(text(DDL))
        conn.execute(text(
            "DELETE FROM component_drafts WHERE expires_at < :limit"
        ), {"limit": _now() - timedelta(days=7)})


def _now() -> datetime:
    # DATETIME senza fuso: tutto in UTC
    return datetime.now(timezone.utc).replace(tzinfo=None)


# ── Modelli ──

class DraftField(BaseModel):
    field_name: str
    field_value: str


class DraftComponentIn(BaseModel):
    category_path: str
    description: str
    description_long: str = ""
    keywords: str = ""
    manufacturer: str = ""
    mpn: str = ""
    datasheet: str = ""
    symbol: str | None = None          # None / "" / TBD_LABEL = da definire
    footprint: str | None = None
    kicad_symbol_value: str = ""
    fields: list[DraftField] = []
    source: str = ""                   # da dove l'agente ha preso i dati (solo anteprima)


class DraftCreate(BaseModel):
    components: list[DraftComponentIn] = Field(min_length=1)
    note: str = ""


class DraftCommit(BaseModel):
    rows: list[int] = Field(min_length=1)


# ── Validazione ──

def _msg(code: str, text_: str) -> dict:
    return {"code": code, "text": text_}


def _normalize(c: DraftComponentIn) -> dict:
    fields = []
    for f in c.fields:
        name, value = f.field_name.strip(), f.field_value.strip()
        if name and value and name != "Kicad_symbol_value":
            fields.append({"field_name": name, "field_value": value})
    return {
        "category_path": "/".join(p.strip() for p in c.category_path.split("/") if p.strip()),
        "description": c.description.strip(),
        "description_long": c.description_long.strip(),
        "keywords": c.keywords.strip(),
        "manufacturer": c.manufacturer.strip(),
        "mpn": c.mpn.strip(),
        "datasheet": c.datasheet.strip(),
        "symbol": "" if is_tbd(c.symbol) else c.symbol.strip(),
        "footprint": "" if is_tbd(c.footprint) else c.footprint.strip(),
        "kicad_symbol_value": c.kicad_symbol_value.strip(),
        "fields": fields,
        "source": c.source.strip(),
    }


def _validate_row(db: Session, data: dict, seen: dict, index: int) -> tuple[str, list, list, int | None]:
    """Ritorna (status, errors, warnings, existing_id)."""
    errors, warnings = [], []
    existing_id = None

    if not data["description"]:
        errors.append(_msg("description_empty", "Description vuota"))
    if not data["category_path"]:
        errors.append(_msg("category_empty", "Category path vuoto"))
    if data["mpn"] and not data["manufacturer"]:
        errors.append(_msg("mpn_without_manufacturer", "MPN senza produttore: non verrebbe salvato"))

    names = [f["field_name"] for f in data["fields"]]
    dup_names = sorted({n for n in names if names.count(n) > 1})
    if dup_names:
        errors.append(_msg("duplicate_field", f"Campi ripetuti: {', '.join(dup_names)}"))

    for kind, table in (("symbol", "symbols"), ("footprint", "footprints")):
        label = kind.capitalize()
        try:
            ref = parse_kicad_ref(data[kind])
        except KicadRefError as e:
            errors.append(_msg(f"{kind}_invalid", f"{label}: {e}"))
            continue
        if ref is None:
            warnings.append(_msg(f"{kind}_tbd", f"{label} da definire ({TBD_LABEL})"))
        else:
            data[kind] = f"{ref[0]}:{ref[1]}"
            if not queries.kicad_ref_exists(db, table, *ref):
                warnings.append(_msg(
                    f"{kind}_unknown",
                    f"{label} '{data[kind]}' mai usato nel database: verifica che esista in KiCad",
                ))

    if data["manufacturer"] and data["mpn"]:
        key = (data["manufacturer"].lower(), data["mpn"].lower())
        if key in seen:
            errors.append(_msg("duplicate_in_draft", f"Stesso produttore/MPN della riga {seen[key]}"))
        else:
            seen[key] = index
            existing_id = find_existing_component(db, data["manufacturer"], data["mpn"])
    else:
        warnings.append(_msg("no_mpn", "Senza produttore/MPN: controllo duplicati impossibile"))

    if data["datasheet"] and not data["mpn"]:
        warnings.append(_msg("datasheet_ignored", "Datasheet ignorato: si salva solo insieme a un MPN"))

    if data["category_path"]:
        exists = db.execute(text("SELECT 1 FROM categories WHERE path = :p"),
                            {"p": data["category_path"]}).first()
        if not exists:
            warnings.append(_msg("category_new", f"Categoria nuova: '{data['category_path']}' verrà creata"))

    if errors:
        status = "error"
    elif existing_id:
        status = "duplicate"
        errors.append(_msg("duplicate", f"Già presente nel database (ID {existing_id})"))
    elif warnings:
        status = "warning"
    else:
        status = "new"
    return status, errors, warnings, existing_id


def _build_rows(db: Session, datas: list[dict]) -> list[dict]:
    seen: dict = {}
    rows = []
    for i, data in enumerate(datas):
        status, errors, warnings, existing_id = _validate_row(db, data, seen, i)
        rows.append({
            "index": i,
            "status": status,
            "errors": errors,
            "warnings": warnings,
            "existing_id": existing_id,
            "data": data,
            "display": {
                "symbol": data["symbol"] or TBD_LABEL,
                "footprint": data["footprint"] or TBD_LABEL,
            },
        })
    return rows


def _summary(rows: list[dict]) -> dict:
    out = {"total": len(rows)}
    for s in ("new", "warning", "duplicate", "error"):
        out[s] = sum(1 for r in rows if r["status"] == s)
    out["committable"] = out["new"] + out["warning"]
    return out


def _effective_status(row) -> str:
    if row["status"] == "open" and row["expires_at"] < _now():
        return "expired"
    return row["status"]


def _view(row) -> dict:
    rows = json.loads(row["rows_json"])
    return {
        "id": row["id"],
        "status": _effective_status(row),
        "note": row["note"],
        "created_at": row["created_at"].isoformat() + "Z",
        "expires_at": row["expires_at"].isoformat() + "Z",
        "committed_at": row["committed_at"].isoformat() + "Z" if row["committed_at"] else None,
        "summary": _summary(rows),
        "rows": rows,
        "result": json.loads(row["result_json"]) if row["result_json"] else None,
    }


def _load(db: Session, draft_id: str, user: dict, for_update: bool = False):
    sql = "SELECT * FROM component_drafts WHERE id = :id" + (" FOR UPDATE" if for_update else "")
    row = db.execute(text(sql), {"id": draft_id}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Bozza non trovata")
    if row["created_by"] != user["id"] and user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Bozza creata da un altro utente")
    return row


# ── Endpoint ──

@router.post("/drafts", status_code=201)
def create_draft(req: DraftCreate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    if len(req.components) > DRAFT_MAX_ROWS:
        raise HTTPException(status_code=400, detail=f"Massimo {DRAFT_MAX_ROWS} componenti per bozza")

    rows = _build_rows(db, [_normalize(c) for c in req.components])
    now = _now()
    draft_id = uuid.uuid4().hex
    db.execute(text("""
        INSERT INTO component_drafts (id, created_by, created_at, expires_at, status, note, rows_json)
        VALUES (:id, :uid, :now, :exp, 'open', :note, :rows)
    """), {
        "id": draft_id, "uid": user["id"], "now": now,
        "exp": now + timedelta(minutes=DRAFT_TTL_MINUTES),
        "note": req.note.strip()[:500],
        "rows": json.dumps(rows, ensure_ascii=False),
    })
    db.commit()
    return _view(_load(db, draft_id, user))


@router.get("/drafts/{draft_id}")
def get_draft(draft_id: str, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    return _view(_load(db, draft_id, user))


@router.post("/drafts/{draft_id}/commit")
def commit_draft(draft_id: str, req: DraftCommit, db: Session = Depends(get_db),
                 user: dict = Depends(require_write)):
    draft = _load(db, draft_id, user, for_update=True)
    status = _effective_status(draft)
    if status == "expired":
        raise HTTPException(status_code=410, detail="Bozza scaduta: creane una nuova")
    if status != "open":
        raise HTTPException(status_code=409, detail=f"Bozza non modificabile (stato: {status})")

    rows = json.loads(draft["rows_json"])
    selected = sorted(set(req.rows))
    bad_idx = [i for i in selected if i < 0 or i >= len(rows)]
    if bad_idx:
        raise HTTPException(status_code=400, detail=f"Righe inesistenti: {bad_idx}")
    not_ok = [i for i in selected if rows[i]["status"] not in COMMITTABLE]
    if not_ok:
        raise HTTPException(status_code=400,
                            detail=f"Righe non inseribili (errore o duplicato): {not_ok}")

    # Rivalidazione: il DB può essere cambiato dopo la creazione della bozza
    fresh = _build_rows(db, [dict(rows[i]["data"]) for i in selected])
    changed = [
        {"row": i, "status": f["status"], "errors": f["errors"]}
        for i, f in zip(selected, fresh) if f["status"] not in COMMITTABLE
    ]
    if changed:
        raise HTTPException(status_code=409, detail={
            "message": "Alcune righe non sono più valide: nessun componente inserito",
            "rows": changed,
        })

    created = []
    try:
        for i, f in zip(selected, fresh):
            d = f["data"]
            cat_id = queries.create_category_from_path(db, d["category_path"], commit=False)
            fields = list(d["fields"])
            if d["kicad_symbol_value"]:
                fields.insert(0, {"field_name": "Kicad_symbol_value", "field_value": d["kicad_symbol_value"]})
            comp_id = queries.create_component(db, {
                "description": d["description"],
                "description_long": d["description_long"],
                "keywords": d["keywords"],
                "category_id": cat_id,
                "manufacturer": d["manufacturer"],
                "mpn": d["mpn"],
                "datasheet": d["datasheet"],
                "symbol": d["symbol"],          # "" = da definire: nessuna riga
                "footprint": d["footprint"],
                "fields": fields,
            }, commit=False)
            created.append({
                "row": i, "id": comp_id, "description": d["description"],
                "symbol_tbd": not d["symbol"], "footprint_tbd": not d["footprint"],
            })

        db.execute(text("""
            UPDATE component_drafts
            SET status = 'committed', committed_at = :now, result_json = :res
            WHERE id = :id
        """), {"id": draft_id, "now": _now(), "res": json.dumps(created, ensure_ascii=False)})
        db.commit()
    except Exception:
        db.rollback()
        raise

    return {
        "message": f"Inseriti {len(created)} componenti",
        "created": created,
        "skipped_rows": [r["index"] for r in rows if r["index"] not in selected],
    }


@router.delete("/drafts/{draft_id}")
def discard_draft(draft_id: str, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    draft = _load(db, draft_id, user, for_update=True)
    if draft["status"] != "open":
        raise HTTPException(status_code=409, detail=f"Bozza non modificabile (stato: {draft['status']})")
    db.execute(text("UPDATE component_drafts SET status = 'discarded' WHERE id = :id"), {"id": draft_id})
    db.commit()
    return {"message": "Bozza scartata"}
