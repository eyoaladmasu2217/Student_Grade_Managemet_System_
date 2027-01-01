import sqlite3
from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Annotated

from app.config import API_VERSION
from app.database import get_db

router = APIRouter(prefix="/api/meta", tags=["meta"])


class MetaResponse(BaseModel):
    service: str
    version: str
    utc_time: str
    database_ok: bool


@router.get("", response_model=MetaResponse)
def get_meta(
    connection: Annotated[sqlite3.Connection, Depends(get_db)],
) -> MetaResponse:
    connection.execute("SELECT 1")
    return MetaResponse(
        service="sgms-api",
        version=API_VERSION,
        utc_time=datetime.now(UTC).isoformat(),
        database_ok=True,
    )