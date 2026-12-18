from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.database import get_db
from app import queries
from app.auth import get_current_user, require_write, require_admin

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


@router.get("/categories/{category_id}/delete-preview")
def preview_delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    user: dict = Depends(require_admin),
):
    """Preview: what would be deleted together with the category."""
    preview = queries.preview_category_delete(db, category_id)
    if not preview:
        raise HTTPException(status_code=404, detail="Categoria non trovata")
    return preview


@router.delete("/categories/{category_id}")
def delete_category(
    category_id: int,
    confirm_path: str,
    db: Session = Depends(get_db),
    user: dict = Depends(require_admin),
):
    """
    Deletes the category, its subcategories and ALL the components they contain.
    Irreversible: requires confirm_path identical to the category path.
    """
    preview = queries.preview_category_delete(db, category_id)
    if not preview:
        raise HTTPException(status_code=404, detail="Categoria non trovata")
    if confirm_path != preview["category"]["path"]:
        raise HTTPException(
            status_code=400,
            detail="Conferma non valida: il path indicato non corrisponde alla categoria",
        )

    result = queries.delete_category_cascade(db, category_id)
    return {
        "message": (
            f"Eliminata \"{result['path']}\": "
            f"{result['deleted_categories']} categorie, "
            f"{result['deleted_components']} componenti"
        ),
        **result,
    }
