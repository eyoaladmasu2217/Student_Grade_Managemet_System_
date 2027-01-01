from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.gzip import GZipMiddleware
from starlette.status import (
    HTTP_404_NOT_FOUND,
    HTTP_405_METHOD_NOT_ALLOWED,
    HTTP_422_UNPROCESSABLE_CONTENT,
)

from app.academic import router as academic_router
from app.admin import router as admin_router
from app.auth import router as auth_router
from app.config import API_VERSION, frontend_origins, is_production
from app.courses import course_router, section_router
from app.corrections import router as corrections_router
from app.csrf import validate_request_origin
from app.database import initialize_database, purge_expired_sessions
from app.enrollments import router as enrollments_router
from app.feedback import router as feedback_router
from app.gradebook import router as gradebook_router
from app.grade_scale import router as grade_scale_router
from app.health import router as health_router
from app.meta import router as meta_router
from app.releases import router as releases_router
from app.request_context import add_request_context
from app.request_limits import limit_request_body, max_request_bytes
from app.scores import router as scores_router
from app.security_headers import add_security_headers
from app.security_txt import render_security_txt
from app.simulation import router as simulation_router
from app.users import router as users_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    initialize_database()
    purge_expired_sessions()
    yield


async def handle_validation_error(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    if request.url.path == "/api/auth/login":
        return JSONResponse(
            status_code=HTTP_422_UNPROCESSABLE_CONTENT,
            content={"detail": "Email or password is not acceptable"},
        )
    details = [
        {"type": item["type"], "loc": item["loc"], "msg": item["msg"]}
        for item in error.errors()
    ]
    return JSONResponse(
        status_code=HTTP_422_UNPROCESSABLE_CONTENT, content={"detail": details}
    )


async def handle_http_error(request: Request, error: StarletteHTTPException) -> JSONResponse:
    if error.status_code == HTTP_404_NOT_FOUND:
        detail = "Resource not found"
    elif error.status_code == HTTP_405_METHOD_NOT_ALLOWED:
        detail = "Method not allowed"
    else:
        detail = error.detail
    response = JSONResponse(status_code=error.status_code, content={"detail": detail})
    if error.headers:
        response.headers.update(error.headers)
    return response


def create_app() -> FastAPI:
    production = is_production()
    origins = frontend_origins()
    api = FastAPI(
        title="Student Grade Management API",
        version=API_VERSION,
        description="API for managing course assessments and student grades.",
        docs_url=None if production else "/docs",
        redoc_url=None if production else "/redoc",
        openapi_url=None if production else "/openapi.json",
        lifespan=lifespan,
    )

    api.add_exception_handler(RequestValidationError, handle_validation_error)
    api.add_exception_handler(StarletteHTTPException, handle_http_error)
    api.state.allowed_origins = frozenset(origins)
    api.state.max_request_bytes = max_request_bytes()

    api.middleware("http")(add_request_context)
    api.middleware("http")(limit_request_body)
    api.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-Requested-With", "X-Request-ID"],
        expose_headers=["X-Request-ID", "X-Process-Time-Ms"],
        max_age=600,
    )
    api.middleware("http")(validate_request_origin)
    api.middleware("http")(add_security_headers)
    api.add_middleware(GZipMiddleware, minimum_size=500)

    api.include_router(auth_router)
    api.include_router(health_router)
    api.include_router(meta_router)
    api.include_router(admin_router)
    api.include_router(academic_router)
    api.include_router(course_router)
    api.include_router(section_router)
    api.include_router(users_router)
    api.include_router(enrollments_router)
    api.include_router(gradebook_router)
    api.include_router(scores_router)
    api.include_router(grade_scale_router)
    api.include_router(releases_router)
    api.include_router(corrections_router)
    api.include_router(feedback_router)
    api.include_router(simulation_router)

    @api.get("/", tags=["health"], include_in_schema=False)
    def root() -> dict[str, str]:
        return {
            "service": "sgms-api",
            "status": "ok",
            "version": API_VERSION,
            "health": "/api/health",
        }

    @api.get("/api/health", tags=["health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok", "service": "sgms-api", "version": api.version}

    @api.get(
        "/.well-known/security.txt",
        include_in_schema=False,
        response_class=PlainTextResponse,
    )
    def security_txt(request: Request) -> PlainTextResponse:
        return PlainTextResponse(
            render_security_txt(str(request.base_url)),
            media_type="text/plain; charset=utf-8",
        )

    return api


app = create_app()