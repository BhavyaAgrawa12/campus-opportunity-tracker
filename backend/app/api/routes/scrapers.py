from __future__ import annotations

from datetime import datetime, timedelta, timezone
from math import ceil

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy import desc, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from app.models.admin_action import AdminAction
from app.models.rate_limit import AuthRateLimit
from app.api.deps import CurrentAdmin, CurrentUser, DbDep
from app.core.scheduler import scraper_scheduler
from app.models.enums import SourceStatus, SourceType
from app.models.source import ScrapingLog, Source
from pipeline.runner import ADAPTER_REGISTRY, run_adapter_pipeline, run_all_scrapers

router = APIRouter()

_MANUAL_REFRESH_COOLDOWN_SECONDS = 300
_MANUAL_REFRESH_KEY = "web-scraper:manual-refresh"


@router.get("/controls")
def scraper_controls(current_admin: CurrentAdmin):
    return JSONResponse(
        {"refresh": "/scrapers/refresh", "logs": "/scrapers/logs",
         "toggle": "/scrapers/{source}/toggle"},
        headers={"Cache-Control": "private, no-store"},
    )


@router.get("/status")
def get_scraper_status() -> dict:
    """Get real-time operational status, countdown timer until next 24-hr run, and active sources."""
    return scraper_scheduler.get_status()


@router.post("/refresh")
async def refresh_all_scrapers(current_user: CurrentUser, db: DbDep) -> dict:
    if scraper_scheduler.is_running:
        return {"status": "in_progress", "message": "A web sync is already running."}

    now = datetime.now(timezone.utc)
    lease = now + timedelta(minutes=30)
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    claim = insert(AuthRateLimit).values(key=_MANUAL_REFRESH_KEY, count=1, window_expires_at=lease)
    accepted = db.scalar(claim.on_conflict_do_update(
        index_elements=[AuthRateLimit.key],
        set_={"window_expires_at": lease},
        where=AuthRateLimit.window_expires_at <= now,
    ).returning(AuthRateLimit.key))
    if not accepted:
        expires = db.scalar(select(AuthRateLimit.window_expires_at).where(AuthRateLimit.key == _MANUAL_REFRESH_KEY))
        seconds = max(1, ceil((expires.replace(tzinfo=expires.tzinfo or timezone.utc) - now).total_seconds()))
        raise HTTPException(429, "Web sync is running or cooling down. Please try again shortly.",
                            headers={"Retry-After": str(min(seconds, _MANUAL_REFRESH_COOLDOWN_SECONDS))})

    db.add(AdminAction(actor_id=current_user.id, action="scrape.request", target="all"))
    db.commit()
    try:
        results = await scraper_scheduler.execute_scrape()
    finally:
        db.execute(update(AuthRateLimit).where(
            AuthRateLimit.key == _MANUAL_REFRESH_KEY, AuthRateLimit.window_expires_at == lease,
        ).values(window_expires_at=datetime.now(timezone.utc) + timedelta(seconds=_MANUAL_REFRESH_COOLDOWN_SECONDS)))
        db.commit()
    total_found = sum(r.get("records_found", 0) for r in results)
    total_added = sum(r.get("records_added", 0) for r in results)
    total_duplicates = sum(r.get("duplicates", 0) for r in results)

    return {
        "status": "success",
        "message": f"Sync complete! Found {total_found} opportunities ({total_added} newly added, {total_duplicates} duplicates).",
        "cooldown_seconds": _MANUAL_REFRESH_COOLDOWN_SECONDS,
        "scheduler": scraper_scheduler.get_status(),
    }


class SourceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    url: str | None
    type: SourceType
    status: SourceStatus
    last_scraped: str | None


class ScrapingLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source_id: str
    source_name: str | None = None
    started_at: str
    completed_at: str | None
    records_found: int
    records_added: int
    duplicates: int
    errors: int
    error_detail: str | None


def seed_sources(db):
    from sqlalchemy.dialects.postgresql import insert as pg_insert
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    for name, (_, source_type, url) in ADAPTER_REGISTRY.items():
        stmt = insert(Source).values(name=name, url=url, type=source_type, status=SourceStatus.active)
        db.execute(stmt.on_conflict_do_nothing(index_elements=[Source.name]))
    db.commit()


@router.get("", response_model=list[dict])
def list_sources(db: DbDep) -> list[dict]:
    """List all configured scraper sources and their operational status."""
    sources = db.scalars(select(Source).order_by(Source.name)).all()

    return [
        {
            "id": str(s.id),
            "name": s.name,
            "url": s.url,
            "type": s.type.value,
            "status": s.status.value,
            "last_scraped": s.last_scraped.isoformat() if s.last_scraped else None,
        }
        for s in sources if "@" not in s.name
    ]


@router.patch("/{source_name}/toggle")
def toggle_source(source_name: str, db: DbDep, current_admin: CurrentAdmin) -> dict:
    """Toggle a scraper source between active and disabled status (PRD FR-9.2)."""
    source = db.scalar(select(Source).where(Source.name == source_name))
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Source '{source_name}' not found",
        )
    source.status = SourceStatus.disabled if source.status == SourceStatus.active else SourceStatus.active
    db.add(AdminAction(actor_id=current_admin.id, action='source.' + source.status.value, target=source_name))
    db.commit()
    db.refresh(source)
    return {
        "status": "success",
        "name": source.name,
        "source_status": source.status.value,
        "message": f"Source '{source.name}' is now {source.status.value}",
    }


@router.get("/logs", response_model=list[dict])
def list_scraping_logs(
    db: DbDep,
    current_admin: CurrentAdmin,
    limit: int = Query(default=20, ge=1, le=100),
) -> list[dict]:
    """Retrieve audit history of recent scraper runs (admin-only)."""
    logs = db.scalars(
        select(ScrapingLog)
        .order_by(desc(ScrapingLog.started_at))
        .limit(limit)
    ).all()

    result = []
    for log in logs:
        source_name = log.source.name if log.source else "unknown"
        result.append(
            {
                "id": str(log.id),
                "source_id": str(log.source_id),
                "source_name": source_name,
                "started_at": log.started_at.isoformat() if log.started_at else None,
                "completed_at": log.completed_at.isoformat() if log.completed_at else None,
                "records_found": log.records_found,
                "records_added": log.records_added,
                "duplicates": log.duplicates,
                "errors": log.errors,
                "error_detail": log.error_detail,
            }
        )
    return result


@router.post("/trigger/{source_name}")
def trigger_scraper(
    source_name: str, background_tasks: BackgroundTasks, current_admin: CurrentAdmin, db: DbDep
) -> dict:
    """Trigger an immediate scraping execution for a specified adapter."""
    if source_name not in ADAPTER_REGISTRY:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Source '{source_name}' is not recognized. Available: {list(ADAPTER_REGISTRY.keys())}",
        )

    # Run in background task
    db.add(AdminAction(actor_id=current_admin.id, action='scrape.request', target=source_name))
    db.commit()
    background_tasks.add_task(run_adapter_pipeline, source_name)
    return {
        "status": "triggered",
        "message": f"Scraping run scheduled for source '{source_name}'",
    }


@router.post("/trigger-all")
def trigger_all(background_tasks: BackgroundTasks, current_admin: CurrentAdmin, db: DbDep) -> dict:
    """Trigger immediate execution for all active scraper adapters."""
    db.add(AdminAction(actor_id=current_admin.id, action='scrape.request', target='all'))
    db.commit()
    background_tasks.add_task(run_all_scrapers)
    return {
        "status": "triggered",
        "message": "Scraping run scheduled for all registered sources",
    }
