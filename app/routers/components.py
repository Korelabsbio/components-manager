from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.database import get_db
from app import queries
from app.auth import get_current_user, require_write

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
