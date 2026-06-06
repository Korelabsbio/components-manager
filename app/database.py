from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from app.config import DATABASE_URL

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,   # verifica connessione prima di usarla
    pool_recycle=3600,    # ricicla connessioni dopo 1h
    echo=False,           # metti True per vedere tutte le query nel terminale
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """Dependency FastAPI: apre una sessione, la passa, la chiude."""
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def check_connection() -> dict:
    """Verifica che il DB sia raggiungibile e conta i componenti."""
    with engine.connect() as conn:
        version = conn.execute(text("SELECT VERSION()")).scalar()
        n_components = conn.execute(text("SELECT COUNT(*) FROM components")).scalar()
        n_categories = conn.execute(text("SELECT COUNT(*) FROM categories")).scalar()
    return {
        "mariadb_version": version,
        "components": n_components,
        "categories": n_categories,
    }