from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from pydantic import BaseModel
from app.database import get_db
from app.auth import (
    hash_password, verify_password, create_token,
    get_current_user, require_admin,
)

router = APIRouter(tags=["auth"])


class LoginRequest(BaseModel):
    username: str
    password: str

class RegisterRequest(BaseModel):
    username: str
    password: str
    role: str = "readonly"
    full_name: str = ""
    email: str = ""

class UpdateUserRequest(BaseModel):
    role: str | None = None
    full_name: str | None = None
    email: str | None = None
    is_active: bool | None = None

class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


@router.post("/auth/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    """Login and get JWT token."""
    row = db.execute(text(
        "SELECT id, username, password_hash, role, full_name, is_active FROM users WHERE username = :u"
    ), {"u": req.username}).first()

    if not row:
        raise HTTPException(status_code=401, detail="Username o password errati")

    user_id, username, password_hash, role, full_name, is_active = row

    if not is_active:
        raise HTTPException(status_code=403, detail="Utente disabilitato")

    if not verify_password(req.password, password_hash):
        raise HTTPException(status_code=401, detail="Username o password errati")

    token = create_token(user_id, username, role)

    return {
        "token": token,
        "user": {
            "id": user_id,
            "username": username,
            "role": role,
            "full_name": full_name,
        },
    }


@router.get("/auth/me")
def get_me(user: dict = Depends(get_current_user)):
    """Get current user info from token."""
    return user


@router.post("/auth/register")
def register(
    req: RegisterRequest,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    """Register a new user (admin only)."""
    if req.role not in ("readonly", "readwrite", "admin"):
        raise HTTPException(status_code=400, detail="Ruolo non valido. Usa: readonly, readwrite, admin")

    existing = db.execute(text(
        "SELECT id FROM users WHERE username = :u"
    ), {"u": req.username}).first()
    if existing:
        raise HTTPException(status_code=400, detail="Username già esistente")

    pw_hash = hash_password(req.password)
    db.execute(text("""
        INSERT INTO users (username, password_hash, role, full_name, email)
        VALUES (:u, :p, :r, :fn, :e)
    """), {
        "u": req.username,
        "p": pw_hash,
        "r": req.role,
        "fn": req.full_name,
        "e": req.email,
    })
    db.commit()

    return {"message": f"Utente '{req.username}' creato con ruolo '{req.role}'"}


@router.get("/auth/users")
def list_users(
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    """List all users (admin only)."""
    rows = db.execute(text(
        "SELECT id, username, role, full_name, email, is_active, created_at FROM users ORDER BY id"
    )).all()

    return [
        {
            "id": r[0], "username": r[1], "role": r[2],
            "full_name": r[3], "email": r[4],
            "is_active": bool(r[5]), "created_at": str(r[6]),
        }
        for r in rows
    ]


@router.put("/auth/users/{user_id}")
def update_user(
    user_id: int,
    req: UpdateUserRequest,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    """Update user role/info (admin only)."""
    existing = db.execute(text("SELECT id FROM users WHERE id = :id"), {"id": user_id}).first()
    if not existing:
        raise HTTPException(status_code=404, detail="Utente non trovato")

    updates = []
    params = {"id": user_id}

    if req.role is not None:
        if req.role not in ("readonly", "readwrite", "admin"):
            raise HTTPException(status_code=400, detail="Ruolo non valido")
        updates.append("role = :role")
        params["role"] = req.role
    if req.full_name is not None:
        updates.append("full_name = :fn")
        params["fn"] = req.full_name
    if req.email is not None:
        updates.append("email = :email")
        params["email"] = req.email
    if req.is_active is not None:
        updates.append("is_active = :active")
        params["active"] = 1 if req.is_active else 0

    if updates:
        db.execute(text(f"UPDATE users SET {', '.join(updates)} WHERE id = :id"), params)
        db.commit()

    return {"message": "Utente aggiornato"}


@router.post("/auth/change-password")
def change_password(
    req: ChangePasswordRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Change own password."""
    row = db.execute(text(
        "SELECT password_hash FROM users WHERE id = :id"
    ), {"id": user["id"]}).first()

    if not verify_password(req.old_password, row[0]):
        raise HTTPException(status_code=400, detail="Password attuale errata")

    new_hash = hash_password(req.new_password)
    db.execute(text(
        "UPDATE users SET password_hash = :pw WHERE id = :id"
    ), {"pw": new_hash, "id": user["id"]})
    db.commit()

    return {"message": "Password cambiata con successo"}


@router.post("/auth/setup")
def initial_setup(req: LoginRequest, db: Session = Depends(get_db)):
    """Create initial admin user. Works only if no users exist."""
    count = db.execute(text("SELECT COUNT(*) FROM users")).scalar()
    if count > 0:
        raise HTTPException(status_code=400, detail="Setup già completato. Utenti già presenti.")

    pw_hash = hash_password(req.password)
    db.execute(text("""
        INSERT INTO users (username, password_hash, role, full_name)
        VALUES (:u, :p, 'admin', 'Amministratore')
    """), {"u": req.username, "p": pw_hash})
    db.commit()

    token = create_token(1, req.username, "admin")
    return {
        "message": f"Admin '{req.username}' creato. Usa questo token per le prossime operazioni.",
        "token": token,
        "user": {"id": 1, "username": req.username, "role": "admin", "full_name": "Amministratore"},
    }
