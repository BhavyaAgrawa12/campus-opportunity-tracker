from contextlib import asynccontextmanager
import os
import time

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.request_peer import request_peer
from app.core.config import settings
from app.core.database import Base, engine, SessionLocal
from app.api.routes.scrapers import seed_sources
from app.core.scheduler import scraper_scheduler
from app import models  # noqa: F401


@asynccontextmanager
async def lifespan(_: FastAPI):
    with engine.begin() as conn:
        Base.metadata.create_all(bind=conn)
    if os.getenv("RENDER_SERVICE_ID") == "srv-dc6m2d5g1s2s73d16v50" and os.getenv("IS_PULL_REQUEST", "false") != "true":
        from app.account_cleanup import clean_existing_accounts
        with SessionLocal.begin() as db:
            outcome = clean_existing_accounts(db)
        print("Campus account cleanup:", outcome, flush=True)
    with SessionLocal() as db:
        seed_sources(db)
    # Start 24-hr background scraper scheduler
    await scraper_scheduler.start()
    yield
    # Gracefully stop scraper scheduler on shutdown
    await scraper_scheduler.stop()


production = settings.ENVIRONMENT.lower() == "production" or os.getenv("RENDER", "").lower() == "true"
app = FastAPI(title=settings.PROJECT_NAME, lifespan=lifespan,
              telemetry={"logs": False},
              openapi_url=None if production else "/openapi.json")


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    # FastAPI's default error body includes submitted input, including passwords.
    errors = [{"loc": error["loc"], "type": error["type"], "msg": "Invalid value"}
              for error in exc.errors()]
    return JSONResponse({"detail": errors}, status_code=422)


# Bound the number of public feed queries one peer can start per worker and minute.
_read_counts = {}
_read_window = 0


def public_read_allowed(peer, now):
    global _read_window
    window = int(now // 60)
    if window != _read_window:
        _read_counts.clear()
        _read_window = window
    if peer not in _read_counts and len(_read_counts) >= 8192:
        return False
    count = _read_counts.get(peer, 0)
    if count >= 240:
        return False
    _read_counts[peer] = count + 1
    return True


class LimitedRequestBody:
    """Bound incoming bodies even when a proxy forwards them without Content-Length."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in {"POST", "PUT", "PATCH"}:
            return await self.app(scope, receive, send)
        body = bytearray()
        while True:
            event = await receive()
            if event["type"] == "http.disconnect":
                return
            chunk = event.get("body", b"")
            if len(body) + len(chunk) > 1024 * 1024:
                response = JSONResponse({"detail": "Request body too large"}, status_code=413)
                return await response(scope, receive, send)
            body.extend(chunk)
            if not event.get("more_body", False):
                break
        pending = True

        async def replay():
            nonlocal pending
            if pending:
                pending = False
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        return await self.app(scope, replay, send)


app.add_middleware(LimitedRequestBody)

@app.middleware("http")
async def add_security_headers(request, call_next):
    media_type = request.headers.get("content-type", "").partition(";")[0].strip().lower()
    public_read = request.method == "GET" and request.url.path.startswith(("/api/opportunities", "/api/scrapers"))
    if public_read and not public_read_allowed(request_peer(request), time.monotonic()):
        response = JSONResponse({"detail": "Too many requests"}, status_code=429, headers={"Retry-After": "60"})
    elif media_type in {"text/xml", "application/xml"} or media_type.endswith("+xml"):
        response = JSONResponse({"detail": "XML requests are unsupported"}, status_code=415)
    else:
        response = await call_next(request)
    if production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
    expose_headers=["X-CSRF-Token"],
)

app.include_router(api_router, prefix=settings.API_PREFIX)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}