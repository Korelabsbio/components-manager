import os
import jwt
import bcrypt
from datetime import datetime, timedelta, timezone
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import text
from dotenv import load_dotenv
from app.database import get_db

# Ensure .env is loaded
load_dotenv()

# JWT config
JWT_SECRET = os.getenv("JWT_SECRET", "components-manager-secret-change-me-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.getenv("JWT_EXPIRE_HOURS", "24"))

security = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def create_token(user_id: int, username: str, role: str) -> str:
    payload = {
        "sub": str(user_id),
        "username": username,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token scaduto")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token non valido")


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
):
    """Dependency: returns current user dict or raises 401."""
    if not credentials:
        raise HTTPException(status_code=401, detail="Autenticazione richiesta")

    payload = decode_token(credentials.credentials)
    user_id = int(payload.get("sub"))

    row = db.execute(text(
        "SELECT id, username, role, full_name, is_active FROM users WHERE id = :id"
    ), {"id": user_id}).first()

    if not row:
        raise HTTPException(status_code=401, detail="Utente non trovato")
    if not row[4]:  # is_active
        raise HTTPException(status_code=403, detail="Utente disabilitato")

    return {
        "id": row[0],
        "username": row[1],
        "role": row[2],
        "full_name": row[3],
    }


def require_write(user: dict = Depends(get_current_user)):
    """Dependency: requires readwrite or admin role."""
    if user["role"] == "readonly":
        raise HTTPException(status_code=403, detail="Permesso negato: accesso in sola lettura")
    return user


def require_admin(user: dict = Depends(get_current_user)):
    """Dependency: requires admin role."""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Permesso negato: richiesto ruolo admin")
    return user
