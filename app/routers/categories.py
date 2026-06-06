from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.database import get_db
from app import queries
from app.auth import get_current_user, require_write

router = APIRouter(tags=["categories"])


class CategoryCreate(BaseModel):
    path: str


@router.get("/categories")
def list_categories(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    rows = queries.list_categories(db)
    return [dict(r) for r in rows]


@router.post("/categories", status_code=201)
def create_category(data: CategoryCreate, db: Session = Depends(get_db), user: dict = Depends(require_write)):
    cat_id = queries.create_category_from_path(db, data.path)
    return {"id": cat_id, "message": "Categoria creata"}


@router.get("/manufacturers")
def list_manufacturers(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return queries.list_manufacturers(db)


@router.get("/currencies")
def list_currencies(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return queries.list_currencies(db)
