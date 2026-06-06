from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import components, categories, kicad, csv_io, auth

app = FastAPI(title="Components Manager API")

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


@app.get("/api/health")
def health():
    from app.database import check_connection
    return check_connection()
