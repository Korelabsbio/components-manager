import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.routers import components, categories, kicad, csv_io, auth, drafts
from app.config import PHOTOS_DIR

ENVIRONMENT = os.getenv("ENVIRONMENT", "development")



@asynccontextmanager
async def lifespan(_app: FastAPI):
    drafts.ensure_drafts_table()      # creates component_drafts if missing
    yield


if ENVIRONMENT == "production":
    app = FastAPI(title="Components Manager API", docs_url=None, redoc_url=None, openapi_url=None,
                  lifespan=lifespan)
else:
    app = FastAPI(title="Components Manager API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(components.router, prefix="/api")
app.include_router(categories.router, prefix="/api")
app.include_router(kicad.router, prefix="/api")
app.include_router(csv_io.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(drafts.router, prefix="/api")
# Serve component photos as static files
if PHOTOS_DIR and os.path.isdir(PHOTOS_DIR):
    app.mount("/photos", StaticFiles(directory=PHOTOS_DIR), name="photos")


@app.get("/api/health")
def health():
    from app.database import check_connection
    info = check_connection()
    info["photos_dir"] = PHOTOS_DIR if PHOTOS_DIR else "non configurato"
    info["photos_available"] = bool(PHOTOS_DIR and os.path.isdir(PHOTOS_DIR))
    return info
