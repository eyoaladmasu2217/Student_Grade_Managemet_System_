from time import perf_counter
import uuid
from fastapi import Request, Response
from starlette.middleware.base import RequestResponseEndpoint

REQUEST_ID_HEADER = "X-Request-ID"
PROCESS_TIME_HEADER = "X-Process-Time-Ms"


async def add_request_context(request: Request, call_next: RequestResponseEndpoint) -> Response:
    request_id = request.headers.get(REQUEST_ID_HEADER) or uuid.uuid4().hex
    request.state.request_id = request_id
    started = perf_counter()
    response = await call_next(request)
    response.headers.setdefault(REQUEST_ID_HEADER, request_id)
    response.headers.setdefault(PROCESS_TIME_HEADER, f"{(perf_counter() - started) * 1000:.2f}")
    return response