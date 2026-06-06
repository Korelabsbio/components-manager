from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.database import get_db
from app import queries
from app.auth import get_current_user, require_write
import csv
import io

router = APIRouter(tags=["csv"])

BASE_COLS = [
    "category_path", "description", "description_long", "keywords",
    "manufacturer", "mpn", "datasheet",
    "symbol", "footprint", "kicad_symbol_value",
]


def find_existing_component(db: Session, manufacturer: str, mpn_code: str):
    if not manufacturer or not mpn_code:
        return None
    row = db.execute(text("""
        SELECT m.component_id
        FROM mpn m
        JOIN manufacturers mf ON mf.id = m.manufacturer_id
        WHERE mf.name = :mfr AND m.mpn_code = :mpn
        LIMIT 1
    """), {"mfr": manufacturer.strip(), "mpn": mpn_code.strip()}).first()
    return row[0] if row else None


def update_existing_component(db: Session, component_id: int, data: dict):
    db.execute(text("""
        UPDATE components
        SET description = :desc, description_long = :desc_long, keywords = :kw
        WHERE id = :id
    """), {
        "id": component_id,
        "desc": data["description"],
        "desc_long": data.get("description_long", ""),
        "kw": data.get("keywords", ""),
    })

    mpn_code = data.get("mpn", "").strip()
    if mpn_code:
        db.execute(text("""
            UPDATE mpn SET datasheet = :ds
            WHERE component_id = :cid AND preferred = 1
        """), {"cid": component_id, "ds": data.get("datasheet", "")})

    symbol = data.get("symbol", "").strip()
    if symbol and ":" in symbol:
        lib, name = symbol.split(":", 1)
        existing = db.execute(text(
            "SELECT id FROM symbols WHERE component_id = :cid AND is_preferred = 1"
        ), {"cid": component_id}).first()
        if existing:
            db.execute(text("UPDATE symbols SET lib = :lib, name = :name WHERE id = :id"),
                       {"id": existing[0], "lib": lib, "name": name})
        else:
            db.execute(text("""
                INSERT INTO symbols (component_id, lib, name, is_preferred)
                VALUES (:cid, :lib, :name, 1)
            """), {"cid": component_id, "lib": lib, "name": name})

    footprint = data.get("footprint", "").strip()
    if footprint and ":" in footprint:
        lib, name = footprint.split(":", 1)
        existing = db.execute(text(
            "SELECT id FROM footprints WHERE component_id = :cid AND is_preferred = 1"
        ), {"cid": component_id}).first()
        if existing:
            db.execute(text("UPDATE footprints SET lib = :lib, name = :name WHERE id = :id"),
                       {"id": existing[0], "lib": lib, "name": name})
        else:
            db.execute(text("""
                INSERT INTO footprints (component_id, lib, name, is_preferred)
                VALUES (:cid, :lib, :name, 1)
            """), {"cid": component_id, "lib": lib, "name": name})

    fields = data.get("fields", [])
    if fields:
        db.execute(text("DELETE FROM fields WHERE component_id = :cid"), {"cid": component_id})
        for f in fields:
            fname = f.get("field_name", "").strip()
            fval = f.get("field_value", "").strip()
            if fname and fval:
                db.execute(text("""
                    INSERT INTO fields (component_id, field_name, field_value)
                    VALUES (:cid, :fn, :fv)
                """), {"cid": component_id, "fn": fname, "fv": fval})

    db.commit()


def _decode_csv(content: bytes) -> str:
    for encoding in ["utf-8-sig", "utf-8", "latin-1", "cp1252"]:
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise HTTPException(status_code=400, detail="Encoding del file non riconosciuto")


def _get_val(row: dict, col_name: str) -> str:
    for k, v in row.items():
        if k and k.strip().lower() == col_name.lower():
            return (v or "").strip()
    return ""


def _parse_row(row: dict, fieldnames: list) -> dict:
    """Parse a CSV row into a structured component dict."""
    cat_path = _get_val(row, "category_path")
    desc = _get_val(row, "description")
    mfr = _get_val(row, "manufacturer")
    mpn_code = _get_val(row, "mpn")

    fields_list = []
    ksv = _get_val(row, "kicad_symbol_value")
    if ksv:
        fields_list.append({"field_name": "Kicad_symbol_value", "field_value": ksv})

    for col_name in fieldnames:
        cn = col_name.strip() if col_name else ""
        if cn.lower().startswith("field:"):
            field_name = cn[6:].strip()
            field_value = (row.get(col_name) or "").strip()
            if field_name and field_value and field_name != "Kicad_symbol_value":
                fields_list.append({"field_name": field_name, "field_value": field_value})

    return {
        "category_path": cat_path,
        "description": desc,
        "description_long": _get_val(row, "description_long"),
        "keywords": _get_val(row, "keywords"),
        "manufacturer": mfr,
        "mpn": mpn_code,
        "datasheet": _get_val(row, "datasheet"),
        "symbol": _get_val(row, "symbol"),
        "footprint": _get_val(row, "footprint"),
        "kicad_symbol_value": ksv,
        "fields": fields_list,
    }


@router.get("/csv/template")
def download_template(user: dict = Depends(get_current_user)):
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=';')
    header = BASE_COLS + ["field:Value", "field:Tolerance", "field:Power"]
    writer.writerow(header)
    writer.writerow([
        "Passive/Resistors/SMD",
        "Resistor 10k 1% 0603",
        "Thick film SMD resistor 10k ohm, 1% tolerance, 0.1W, 0603",
        "resistor smd 0603 10k",
        "Yageo",
        "RC0603FR-0710KL",
        "https://yageo.com/ds/RC0603.pdf",
        "Device:R",
        "Resistor_SMD:R_0603_1608Metric",
        "10k",
        "10k",
        "1%",
        "0.1W",
    ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="components_template.csv"'},
    )


@router.get("/csv/export")
def export_csv(
    category_id: int | None = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    rows = queries.list_components(db, category_id=category_id)
    comp_ids = [r["id"] for r in rows]
    all_field_names = set()
    comp_fields = {}
    for cid in comp_ids:
        fields = queries.get_fields(db, cid)
        comp_fields[cid] = {f["field_name"]: f["field_value"] for f in fields}
        for f in fields:
            if f["field_name"] != "Kicad_symbol_value":
                all_field_names.add(f["field_name"])
    field_cols = sorted(all_field_names)
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=';')
    header = BASE_COLS + [f"field:{fn}" for fn in field_cols]
    writer.writerow(header)
    for r in rows:
        cid = r["id"]
        comp = queries.get_component(db, cid)
        if not comp:
            continue
        pref_mpn = next((m for m in comp.get("mpns", []) if m.get("preferred")), None)
        flds = comp_fields.get(cid, {})
        row = [
            comp.get("category_path", ""), comp.get("description", ""),
            comp.get("description_long", ""), comp.get("keywords", ""),
            pref_mpn.get("manufacturer_name", "") if pref_mpn else "",
            pref_mpn.get("mpn_code", "") if pref_mpn else "",
            pref_mpn.get("datasheet", "") if pref_mpn else "",
            comp.get("symbol", ""), comp.get("footprint", ""),
            flds.get("Kicad_symbol_value", ""),
        ]
        for fn in field_cols:
            row.append(flds.get(fn, ""))
        writer.writerow(row)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="components_export.csv"'},
    )


@router.post("/csv/preview")
async def preview_csv(
    file: UploadFile = File(...),
    mode: str = Query(default="skip", pattern="^(skip|overwrite)$"),
    db: Session = Depends(get_db),
    user: dict = Depends(require_write),
):
    """
    Parse CSV and return preview of what would happen on import.
    Each row gets a status: 'new', 'update', 'skip', or 'error'.
    Nothing is written to the database.
    """
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Il file deve essere un .csv")

    content = await file.read()
    text_content = _decode_csv(content)
    reader = csv.DictReader(io.StringIO(text_content), delimiter=';')

    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="Il file CSV è vuoto o non ha header")

    required = {"category_path", "description", "manufacturer", "mpn"}
    header_lower = {h.strip().lower(): h.strip() for h in reader.fieldnames}
    missing = required - set(header_lower.keys())
    if missing:
        raise HTTPException(status_code=400, detail=f"Colonne mancanti: {', '.join(missing)}")

    # Detect field columns
    field_columns = []
    for col in reader.fieldnames:
        cn = col.strip() if col else ""
        if cn.lower().startswith("field:"):
            field_columns.append(cn[6:].strip())

    preview_rows = []
    for line_num, row in enumerate(reader, start=2):
        try:
            parsed = _parse_row(row, reader.fieldnames)

            if not parsed["description"]:
                preview_rows.append({
                    "line": line_num,
                    "status": "error",
                    "reason": "Description vuota",
                    "data": parsed,
                })
                continue

            if not parsed["category_path"]:
                preview_rows.append({
                    "line": line_num,
                    "status": "error",
                    "reason": "Category path vuoto",
                    "data": parsed,
                })
                continue

            # Check duplicate
            existing_id = find_existing_component(db, parsed["manufacturer"], parsed["mpn"])

            if existing_id:
                if mode == "overwrite":
                    preview_rows.append({
                        "line": line_num,
                        "status": "update",
                        "reason": f"MPN esistente (ID {existing_id}), verrà aggiornato",
                        "data": parsed,
                        "existing_id": existing_id,
                    })
                else:
                    preview_rows.append({
                        "line": line_num,
                        "status": "skip",
                        "reason": f"MPN già presente (ID {existing_id})",
                        "data": parsed,
                        "existing_id": existing_id,
                    })
            else:
                preview_rows.append({
                    "line": line_num,
                    "status": "new",
                    "reason": "Nuovo componente",
                    "data": parsed,
                })

        except Exception as e:
            preview_rows.append({
                "line": line_num,
                "status": "error",
                "reason": str(e),
                "data": {},
            })

    summary = {
        "total": len(preview_rows),
        "new": sum(1 for r in preview_rows if r["status"] == "new"),
        "update": sum(1 for r in preview_rows if r["status"] == "update"),
        "skip": sum(1 for r in preview_rows if r["status"] == "skip"),
        "error": sum(1 for r in preview_rows if r["status"] == "error"),
    }

    return {
        "rows": preview_rows,
        "summary": summary,
        "field_columns": field_columns,
        "mode": mode,
    }


@router.post("/csv/import")
async def import_csv(
    file: UploadFile = File(...),
    mode: str = Query(default="skip", pattern="^(skip|overwrite)$"),
    selected_lines: str = Query(default="", description="Comma-separated line numbers to import, empty = all"),
    db: Session = Depends(get_db),
    user: dict = Depends(require_write),
):
    """Import components from CSV. Optionally filter by selected line numbers."""
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Il file deve essere un .csv")

    content = await file.read()
    text_content = _decode_csv(content)
    reader = csv.DictReader(io.StringIO(text_content), delimiter=';')

    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="Il file CSV è vuoto o non ha header")

    # Parse selected lines filter
    selected_set = None
    if selected_lines.strip():
        try:
            selected_set = set(int(x.strip()) for x in selected_lines.split(",") if x.strip())
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato selected_lines non valido")

    created = 0
    updated = 0
    skipped = 0
    errors = []

    for line_num, row in enumerate(reader, start=2):
        # Skip if not in selected lines
        if selected_set is not None and line_num not in selected_set:
            continue

        try:
            parsed = _parse_row(row, reader.fieldnames)
            desc = parsed["description"]
            cat_path = parsed["category_path"]
            mfr = parsed["manufacturer"]
            mpn_code = parsed["mpn"]

            if not desc:
                skipped += 1
                continue
            if not cat_path:
                errors.append(f"Riga {line_num}: category_path vuoto")
                skipped += 1
                continue

            existing_id = find_existing_component(db, mfr, mpn_code)

            if existing_id:
                if mode == "overwrite":
                    update_existing_component(db, existing_id, parsed)
                    updated += 1
                else:
                    skipped += 1
                continue

            cat_id = queries.create_category_from_path(db, cat_path)
            data = {
                "description": desc,
                "description_long": parsed.get("description_long", ""),
                "keywords": parsed.get("keywords", ""),
                "category_id": cat_id,
                "manufacturer": mfr,
                "mpn": mpn_code,
                "datasheet": parsed.get("datasheet", ""),
                "symbol": parsed.get("symbol", ""),
                "footprint": parsed.get("footprint", ""),
                "fields": parsed.get("fields", []),
            }
            queries.create_component(db, data)
            created += 1

        except Exception as e:
            errors.append(f"Riga {line_num}: {str(e)}")
            skipped += 1

    msg_parts = []
    if created: msg_parts.append(f"{created} creati")
    if updated: msg_parts.append(f"{updated} aggiornati")
    if skipped: msg_parts.append(f"{skipped} saltati")
    msg = f"Import completato: {', '.join(msg_parts)}" if msg_parts else "Nessun componente importato"

    return {
        "message": msg,
        "created": created,
        "updated": updated,
        "skipped": skipped,
        "errors": errors[:20],
    }
