from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.database import get_db
from app import queries
from app.auth import get_current_user, require_write
from app.kicad_refs import parse_kicad_ref, KicadRefError

router = APIRouter(tags=["components"])


# ── Pydantic models ──

class FieldIn(BaseModel):
    field_name: str
    field_value: str

class ComponentCreate(BaseModel):
    description: str
    description_long: str = ""
    keywords: str = ""
    category_id: int
    manufacturer: str = ""
    mpn: str = ""
    datasheet: str = ""
    symbol: str = ""
    footprint: str = ""
    fields: list[FieldIn] = []

class ComponentUpdate(BaseModel):
    description: str
    description_long: str = ""
    keywords: str = ""
    category_id: int | None = None
    manufacturer: str = ""
    mpn: str = ""
    datasheet: str = ""
    symbol: str = ""
    footprint: str = ""

class FieldsUpdate(BaseModel):
    fields: list[FieldIn]

class MpnCreate(BaseModel):
    manufacturer_name: str
    mpn_code: str
    datasheet: str = ""

class MpnUpdate(BaseModel):
    manufacturer_name: str | None = None
    mpn_code: str | None = None
    datasheet: str | None = None

class SupplierPartCreate(BaseModel):
    mpn_id: int
    supplier_name: str
    supplier_code: str = ""
    price: float | None = None
    currency: str = "EUR"
    stock: int | None = None

class SupplierPartUpdate(BaseModel):
    supplier_code: str | None = None
    price: float | None = None
    currency: str | None = None
    stock: int | None = None


# ── Components CRUD ──

@router.get("/components")
def list_components(
    category_id: int | None = None,
    q: str | None = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    rows = queries.list_components(db, category_id=category_id, search=q)
    return [dict(r) for r in rows]


class FieldFilter(BaseModel):
    field_name: str
    values: list[str]

class FilteredListRequest(BaseModel):
    category_id: int | None = None
    q: str | None = None
    manufacturer: list[str] | None = None
    field_filters: list[FieldFilter] | None = None

@router.post("/components/filtered")
def list_components_filtered(
    req: FilteredListRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """List components with field-level filtering."""
    from sqlalchemy import text

    sql = """
        SELECT DISTINCT
            c.id,
            c.description,
            cat.path          AS category_path,
            m.mpn_code        AS mpn,
            mf.name           AS manufacturer,
            (SELECT CONCAT(s.lib, ':', s.name)
               FROM symbols s
              WHERE s.component_id = c.id AND s.is_preferred = 1
              LIMIT 1)        AS symbol,
            (SELECT CONCAT(f.lib, ':', f.name)
               FROM footprints f
              WHERE f.component_id = c.id AND f.is_preferred = 1
              LIMIT 1)        AS footprint
        FROM components c
        JOIN categories cat        ON cat.id = c.category_id
        LEFT JOIN mpn m            ON m.component_id = c.id AND m.preferred = 1
        LEFT JOIN manufacturers mf ON mf.id = m.manufacturer_id
        WHERE 1=1
    """
    params = {}

    # Category filter (including subcategories)
    if req.category_id is not None:
        sql += """
          AND (cat.id = :cat_id OR cat.path LIKE (
                SELECT CONCAT(path, '/%%') FROM categories WHERE id = :cat_id
              ))
        """
        params["cat_id"] = req.category_id

    # Text search
    if req.q:
        sql += " AND (c.description LIKE :q OR c.keywords LIKE :q OR m.mpn_code LIKE :q)"
        params["q"] = f"%{req.q}%"

    # Manufacturer filter
    if req.manufacturer:
        mfr_placeholders = ",".join([f":mfr{i}" for i in range(len(req.manufacturer))])
        sql += f" AND mf.name IN ({mfr_placeholders})"
        for i, mfr in enumerate(req.manufacturer):
            params[f"mfr{i}"] = mfr

    # Field filters
    if req.field_filters:
        for fi, ff in enumerate(req.field_filters):
            if ff.values:
                val_placeholders = ",".join([f":ff{fi}v{vi}" for vi in range(len(ff.values))])
                sql += f"""
                    AND EXISTS (
                        SELECT 1 FROM fields fl{fi}
                        WHERE fl{fi}.component_id = c.id
                          AND fl{fi}.field_name = :ff{fi}name
                          AND fl{fi}.field_value IN ({val_placeholders})
                    )
                """
                params[f"ff{fi}name"] = ff.field_name
                for vi, val in enumerate(ff.values):
                    params[f"ff{fi}v{vi}"] = val

    sql += " ORDER BY cat.path, c.description"

    rows = db.execute(text(sql), params).mappings().all()
    return [dict(r) for r in rows]


# ── Componenti incompleti (symbol / footprint da definire) ──
# Dichiarati PRIMA di /components/{component_id}, altrimenti "pending"
# verrebbe interpretato come id.

class KicadRefsUpdate(BaseModel):
    symbol: str | None = None       # None o "" = non modificare
    footprint: str | None = None


@router.get("/components/pending")
def list_pending(
    missing: str = Query(default="any", pattern="^(any|symbol|footprint)$"),
    category_id: int | None = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    return queries.list_pending_components(db, missing=missing, category_id=category_id)


@router.get("/components/pending/count")
def count_pending(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return queries.count_pending_components(db)


@router.put("/components/{component_id}/kicad-refs")
def update_kicad_refs(component_id: int, data: KicadRefsUpdate, db: Session = Depends(get_db),
                      user: dict = Depends(require_write)):
    """Imposta symbol e/o footprint senza toccare gli altri dati del componente."""
    if not queries.get_component(db, component_id):
        raise HTTPException(status_code=404, detail="Componente non trovato")
    updates = {}
    for kind, table in (("symbol", "symbols"), ("footprint", "footprints")):
        try:
            ref = parse_kicad_ref(getattr(data, kind))
        except KicadRefError as e:
            raise HTTPException(status_code=400, detail=f"{kind.capitalize()}: {e}")
        if ref:
            updates[table] = ref
    if not updates:
        raise HTTPException(status_code=400, detail="Nessun symbol o footprint da impostare")
    for table, (lib, name) in updates.items():
        queries.set_kicad_ref(db, component_id, table, lib, name)
    db.commit()
    comp = queries.get_component(db, component_id)
    return {"id": component_id, "symbol": comp["symbol"], "footprint": comp["footprint"]}


@router.get("/components/{component_id}")
def get_component(component_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    comp = queries.get_component(db, component_id)
    if not comp:
        raise HTTPException(status_code=404, detail="Componente non trovato")
    return comp


@router.post("/components", status_code=201)
def create_component(data: ComponentCreate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    comp_id = queries.create_component(db, data.model_dump())
    return {"id": comp_id, "message": "Componente creato"}


@router.put("/components/{component_id}")
def update_component(component_id: int, data: ComponentUpdate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    comp = queries.get_component(db, component_id)
    if not comp:
        raise HTTPException(status_code=404, detail="Componente non trovato")
    queries.update_component(db, component_id, data.model_dump())
    return {"message": "Componente aggiornato"}


@router.delete("/components/{component_id}")
def delete_component(component_id: int, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    comp = queries.get_component(db, component_id)
    if not comp:
        raise HTTPException(status_code=404, detail="Componente non trovato")
    queries.delete_component(db, component_id)
    return {"message": "Componente eliminato"}


# ── Fields ──

@router.get("/components/{component_id}/fields")
def get_fields(component_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return queries.get_fields(db, component_id)


@router.put("/components/{component_id}/fields")
def save_fields(component_id: int, data: FieldsUpdate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    queries.save_fields(db, component_id, [f.model_dump() for f in data.fields])
    return {"message": "Fields aggiornati"}


@router.get("/components/{component_id}/field-suggestions")
def get_field_suggestions(component_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    comp = queries.get_component(db, component_id)
    if not comp:
        raise HTTPException(status_code=404, detail="Componente non trovato")
    return queries.get_field_suggestions(db, comp["category_id"])


# ── MPN ──

@router.get("/components/{component_id}/mpns")
def get_mpns(component_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return queries.get_mpns(db, component_id)


@router.post("/components/{component_id}/mpns", status_code=201)
def add_mpn(component_id: int, data: MpnCreate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    mpn_id = queries.add_mpn(db, component_id, data.model_dump())
    return {"id": mpn_id, "message": "MPN aggiunto"}


@router.put("/mpns/{mpn_id}")
def update_mpn(mpn_id: int, data: MpnUpdate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    queries.update_mpn(db, mpn_id, data.model_dump())
    return {"message": "MPN aggiornato"}


@router.delete("/mpns/{mpn_id}")
def delete_mpn(mpn_id: int, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    queries.delete_mpn(db, mpn_id)
    return {"message": "MPN eliminato"}


@router.post("/components/{component_id}/mpns/{mpn_id}/preferred")
def set_preferred(component_id: int, mpn_id: int, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    queries.set_preferred_mpn(db, component_id, mpn_id)
    return {"message": "Preferred aggiornato"}


# ── Supplier parts ──

@router.get("/components/{component_id}/suppliers")
def get_suppliers(component_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return queries.get_suppliers(db, component_id)


@router.post("/supplier-parts", status_code=201)
def add_supplier_part(data: SupplierPartCreate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    part_id = queries.add_supplier_part(db, data.model_dump())
    return {"id": part_id, "message": "Supplier part aggiunto"}


@router.put("/supplier-parts/{part_id}")
def update_supplier_part(part_id: int, data: SupplierPartUpdate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    queries.update_supplier_part(db, part_id, data.model_dump())
    return {"message": "Supplier part aggiornato"}


@router.delete("/supplier-parts/{part_id}")
def delete_supplier_part(part_id: int, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    queries.delete_supplier_part(db, part_id)
    return {"message": "Supplier part eliminato"}


@router.get("/categories/{category_id}/description-suggestions")
def get_description_suggestions(category_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    """Descrizioni già usate nella categoria, come suggerimento per un
    inserimento uniforme. Sotto /categories perché serve prima che il
    componente esista."""
    return queries.get_description_suggestions(db, category_id)


@router.get("/categories/{category_id}/suggestions")
def get_category_suggestions(category_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    """Valori già usati nella categoria per ogni campo del form di inserimento."""
    return queries.get_value_suggestions(db, category_id)


@router.get("/categories/{category_id}/filters")
def get_category_filters(category_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    """Get distinct field values and manufacturers for a category (including subcategories)."""
    from sqlalchemy import text

    # Get all category ids (this category + subcategories)
    cat_ids_rows = db.execute(text("""
        SELECT id FROM categories WHERE id = :cid
        UNION
        SELECT id FROM categories WHERE path LIKE CONCAT(
            (SELECT path FROM categories WHERE id = :cid), '/%'
        )
    """), {"cid": category_id}).all()
    cat_ids = [r[0] for r in cat_ids_rows]
    if not cat_ids:
        return {"fields": {}, "manufacturers": []}

    placeholders = ",".join([f":c{i}" for i in range(len(cat_ids))])
    params = {f"c{i}": cid for i, cid in enumerate(cat_ids)}

    # Get distinct field values (exclude photo and Kicad_symbol_value)
    field_rows = db.execute(text(f"""
        SELECT fl.field_name, fl.field_value, COUNT(DISTINCT fl.component_id) as cnt
        FROM fields fl
        JOIN components co ON co.id = fl.component_id
        WHERE co.category_id IN ({placeholders})
          AND fl.field_name NOT IN ('photo', 'Kicad_symbol_value')
          AND fl.field_value != ''
        GROUP BY fl.field_name, fl.field_value
        ORDER BY fl.field_name, cnt DESC, fl.field_value
    """), params).all()

    # Group by field_name
    fields = {}
    for fname, fval, cnt in field_rows:
        if fname not in fields:
            fields[fname] = []
        fields[fname].append({"value": fval, "count": cnt})

    # Get distinct manufacturers
    mfr_rows = db.execute(text(f"""
        SELECT mf.name, COUNT(DISTINCT m.component_id) as cnt
        FROM mpn m
        JOIN manufacturers mf ON mf.id = m.manufacturer_id
        JOIN components co ON co.id = m.component_id
        WHERE co.category_id IN ({placeholders})
          AND m.preferred = 1
        GROUP BY mf.name
        ORDER BY cnt DESC, mf.name
    """), params).all()

    manufacturers = [{"value": r[0], "count": r[1]} for r in mfr_rows]

    return {"fields": fields, "manufacturers": manufacturers}

