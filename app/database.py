from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from app.config import DATABASE_URL

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,   # check the connection before using it
    pool_recycle=3600,    # recycle connections after 1h
    echo=False,           # set True to see all queries in the terminal
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """FastAPI dependency: opens a session, passes it on, closes it."""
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
    """Checks that the DB is reachable and counts the components."""
    with engine.connect() as conn:
        version = conn.execute(text("SELECT VERSION()")).scalar()
        n_components = conn.execute(text("SELECT COUNT(*) FROM components")).scalar()
        n_categories = conn.execute(text("SELECT COUNT(*) FROM categories")).scalar()
    return {
        "mariadb_version": version,
        "components": n_components,
        "categories": n_categories,
    }