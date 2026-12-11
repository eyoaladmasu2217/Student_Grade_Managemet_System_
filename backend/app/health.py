import sqlite3

from fastapi import APIRouter, Depends
from typing import Annotated

from app.database import get_db

router = APIRouter(prefix="/api/health", tags=["health"])


@router.get("/db")
def database_health(
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> dict[str, str]:
    connection.execute("SELECT 1")
    return {"status": "ok", "database": "connected"}