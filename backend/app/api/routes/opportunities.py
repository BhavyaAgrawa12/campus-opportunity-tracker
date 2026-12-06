import re
from urllib.parse import quote, urlencode
from fastapi.responses import RedirectResponse
from typing import Annotated
from pydantic import Field
from datetime import date, datetime, timezone, timedelta
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import and_, case, cast, func, or_, select, String
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.models.admin_action import AdminAction
from app.api.deps import CurrentUser, DbDep, can_view_college_mail
from app.models.enums import (
    OpportunityCategory,
    OpportunityStatus,
    UserRole,
)
from app.models.opportunity import Opportunity
from app.models.user import User
from app.schemas.opportunity import OpportunityCreate, OpportunityList, OpportunityRead, OpportunityUpdate

router = APIRouter()


def _require_admin_or_coordinator(user: User) -> None:
    if user.role not in (UserRole.admin, UserRole.coordinator):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or coordinator role",
        )


@router.get("/metrics")
def get_opportunity_metrics(db: DbDep, user: CurrentUser, response: Response) -> dict:
    """Returns dynamic counts for opportunities categorized by type and status."""
    today = date.today()
    expired = or_(Opportunity.status == OpportunityStatus.expired, Opportunity.deadline < today)
    response.headers["Cache-Control"] = "private, no-store"
    visibility = True if can_view_college_mail(user) else Opportunity.source != "college_email"
    counts = db.execute(select(Opportunity.category, func.count(), func.sum(case((expired, 1), else_=0)))
                        .where(Opportunity.status != OpportunityStatus.removed, visibility).group_by(Opportunity.category))
    total = live_total = expired_total = 0
    by_category: dict[str, dict[str, int]] = {
        "hackathon": {"total": 0, "live": 0, "expired": 0},
        "internship": {"total": 0, "live": 0, "expired": 0},
        "job": {"total": 0, "live": 0, "expired": 0},
        "scholarship": {"total": 0, "live": 0, "expired": 0},
        "workshop": {"total": 0, "live": 0, "expired": 0},
    }

    for category, count, expired_count in counts:
        by_category[category.value] = {"total": count, "live": count - expired_count, "expired": expired_count}
        total += count
        live_total += count - expired_count
        expired_total += expired_count

    return {
        "total": total,
        "live_total": live_total,
        "expired_total": expired_total,
        "by_category": by_category,
    }


def _apply_domain_filter(stmt, domain: str):
    """Map profile domain labels cleanly to opportunity domains, titles, and skills."""
    d_lower = domain.lower()
    skills_str = cast(Opportunity.skills, String)

    if "web" in d_lower or "frontend" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Web%"),
                Opportunity.domain.ilike("%Frontend%"),
                Opportunity.title.ilike("%frontend%"),
                Opportunity.title.ilike("%full stack%"),
                Opportunity.title.ilike("%fullstack%"),
                Opportunity.title.ilike("%react%"),
                Opportunity.title.ilike("%web%"),
                skills_str.ilike("%react%"),
                skills_str.ilike("%javascript%"),
                skills_str.ilike("%typescript%"),
            )
        )
    if "backend" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Backend%"),
                Opportunity.domain.ilike("%Software%"),
                Opportunity.title.ilike("%backend%"),
                Opportunity.title.ilike("%api%"),
                skills_str.ilike("%python%"),
                skills_str.ilike("%golang%"),
                skills_str.ilike("%java%"),
            )
        )
    if "computer science" in d_lower or "software" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Software%"),
                Opportunity.domain.ilike("%Engineering%"),
                Opportunity.domain.ilike("%Web%"),
                Opportunity.domain.ilike("%AI%"),
                Opportunity.domain.ilike("%Cloud%"),
                Opportunity.domain.ilike("%Data%"),
                Opportunity.domain.ilike("%Security%"),
            )
        )
    if "ai" in d_lower or "ml" in d_lower or "artificial intelligence" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%AI%"),
                Opportunity.domain.ilike("%ML%"),
                Opportunity.title.ilike("%machine learning%"),
                skills_str.ilike("%ai%"),
                skills_str.ilike("%pytorch%"),
            )
        )
    if "data" in d_lower or "analytics" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Data%"),
                Opportunity.domain.ilike("%AI%"),
                Opportunity.title.ilike("%data%"),
                Opportunity.title.ilike("%analyst%"),
                skills_str.ilike("%sql%"),
            )
        )
    if "cloud" in d_lower or "devops" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Cloud%"),
                Opportunity.domain.ilike("%DevOps%"),
                Opportunity.title.ilike("%cloud%"),
                Opportunity.title.ilike("%devops%"),
                Opportunity.title.ilike("%platform%"),
                Opportunity.title.ilike("%infrastructure%"),
                skills_str.ilike("%kubernetes%"),
                skills_str.ilike("%aws%"),
            )
        )
    if "security" in d_lower or "cyber" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Security%"),
                Opportunity.title.ilike("%security%"),
                skills_str.ilike("%security%"),
            )
        )
    if "design" in d_lower or "ui/ux" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Design%"),
                Opportunity.title.ilike("%Design%"),
                Opportunity.title.ilike("%UI%"),
                Opportunity.title.ilike("%UX%"),
            )
        )
    if "mobile" in d_lower or "android" in d_lower or "ios" in d_lower:
        return stmt.where(
            or_(
                Opportunity.domain.ilike("%Mobile%"),
                Opportunity.title.ilike("%android%"),
                Opportunity.title.ilike("%ios%"),
                Opportunity.title.ilike("%mobile%"),
                skills_str.ilike("%flutter%"),
            )
        )
    return stmt.where(Opportunity.domain.icontains(domain, autoescape=True))


@router.get("", response_model=OpportunityList)
def list_opportunities(
    db: DbDep,
    user: CurrentUser,
    response: Response,
    category: OpportunityCategory | None = None,
    status_: OpportunityStatus | None = Query(default=None, alias="status"),
    status_filter: str = Query(default="live", pattern="^(live|expired|all)$"),
    domain: str | None = Query(default=None, max_length=120),
    source: str | None = Query(default=None, max_length=120),
    location: str | None = Query(default=None, max_length=120),
    q: str | None = Query(default=None, max_length=200),
    skills: list[Annotated[str, Field(max_length=80)]] | None = Query(default=None, max_length=32),
    is_paid: bool | None = None,
    deadline_before: date | None = None,
    deadline_after: date | None = None,
    sort_by: str = Query(default="posted_at", pattern="^(posted_at|deadline|title|created_at)$"),
    order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> OpportunityList:
    today = date.today()
    stmt = select(Opportunity).where(Opportunity.status != OpportunityStatus.removed)

    response.headers["Cache-Control"] = "private, no-store"
    if not can_view_college_mail(user):
        stmt = stmt.where(Opportunity.source != "college_email")

    # Expiry / Live status filtering
    if status_filter == "live":
        stmt = stmt.where(
            Opportunity.status == OpportunityStatus.active,
            or_(Opportunity.deadline.is_(None), Opportunity.deadline >= today),
        )
    elif status_filter == "expired":
        stmt = stmt.where(
            or_(
                Opportunity.status == OpportunityStatus.expired,
                and_(Opportunity.deadline.is_not(None), Opportunity.deadline < today),
            )
        )
    elif status_filter == "all" and status_ is not None:
        stmt = stmt.where(Opportunity.status == status_)

    if category == OpportunityCategory.nomination:
        stmt = stmt.where(or_(Opportunity.source != "college_email",
                              Opportunity.posted_at >= datetime.now(timezone.utc) - timedelta(days=7)))
    if category is not None:
        stmt = stmt.where(Opportunity.category == category)
    if source:
        stmt = stmt.where(Opportunity.source == source)
    if domain:
        stmt = _apply_domain_filter(stmt, domain)
    if location:
        if location.lower() == "remote":
            stmt = stmt.where(or_(Opportunity.location.ilike("%remote%"), Opportunity.mode.ilike("%remote%")))
        else:
            stmt = stmt.where(Opportunity.location.icontains(location, autoescape=True))
    if is_paid is not None:
        stmt = stmt.where(Opportunity.is_paid == is_paid)
    if deadline_before is not None:
        stmt = stmt.where(Opportunity.deadline <= deadline_before)
    if deadline_after is not None:
        stmt = stmt.where(Opportunity.deadline >= deadline_after)
    if skills:
        for skill in skills:
            stmt = stmt.where(cast(Opportunity.skills, String).icontains(skill, autoescape=True))
    if q:
        term = q.strip()
        stmt = stmt.where(
            or_(
                Opportunity.title.icontains(term, autoescape=True),
                Opportunity.organization.icontains(term, autoescape=True),
                Opportunity.description.icontains(term, autoescape=True),
                Opportunity.domain.icontains(term, autoescape=True),
                Opportunity.location.icontains(term, autoescape=True),
                cast(Opportunity.skills, String).icontains(term, autoescape=True),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    if sort_by == "deadline":
        sort_col = Opportunity.deadline.asc().nulls_last() if order == "asc" else Opportunity.deadline.desc().nulls_last()
    else:
        sort_cols = {
            "posted_at": Opportunity.posted_at,
            "title": Opportunity.title,
            "created_at": Opportunity.created_at,
        }
        sort_col = sort_cols[sort_by]
        sort_col = sort_col.asc() if order == "asc" else sort_col.desc()

    items = db.scalars(
        stmt.order_by(sort_col, Opportunity.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return OpportunityList(
        items=items, total=total, page=page, page_size=page_size
    )


@router.get("/{opportunity_id}/college-mail")
def open_college_mail(opportunity_id: UUID, db: DbDep, user: CurrentUser):
    if not can_view_college_mail(user):
        raise HTTPException(403, "Only students with a @poornima.edu.in email can apply to college nominations.")
    opportunity = db.get(Opportunity, opportunity_id)
    if opportunity is None or opportunity.source != "college_email" or opportunity.status == OpportunityStatus.removed:
        raise HTTPException(404, "College nomination not found.")
    subject = opportunity.title.split("|", 1)[0]
    words = re.findall(r"[^\W_]+", subject, flags=re.UNICODE)
    if [word.casefold() for word in words[:2]] == ["nomination", "form"]:
        words = ["nomination", *words[2:6]]
    search = quote(" ".join(f"subject:{word}" for word in words), safe="")
    gmail = f"https://mail.google.com/mail/#search/{search}"
    params = urlencode({"Email": user.email, "continue": gmail})
    return RedirectResponse(f"https://accounts.google.com/AccountChooser?{params}",
                            status_code=303, headers={"Cache-Control": "private, no-store"})


@router.get("/{opportunity_id}", response_model=OpportunityRead)
def get_opportunity(opportunity_id: UUID, db: DbDep, user: CurrentUser, response: Response) -> Opportunity:
    opp = db.scalar(
        select(Opportunity)
        .options(selectinload(Opportunity.applications))
        .where(Opportunity.id == opportunity_id)
    )
    response.headers["Cache-Control"] = "private, no-store"
    if opp is None or opp.status == OpportunityStatus.removed or (opp.source == "college_email" and not can_view_college_mail(user)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")
    return opp


@router.post("", response_model=OpportunityRead, status_code=status.HTTP_201_CREATED)
def create_opportunity(
    payload: OpportunityCreate, db: DbDep, current_user: CurrentUser
) -> Opportunity:
    if settings.RESTRICT_FEED_WRITES:
        _require_admin_or_coordinator(current_user)
    opp = Opportunity(**payload.model_dump())
    db.add(opp)
    db.flush()
    db.add(AdminAction(actor_id=current_user.id, action='listing.create', target=str(opp.id)))
    db.commit()
    db.refresh(opp)
    return opp


@router.patch("/{opportunity_id}", response_model=OpportunityRead)
def update_opportunity(
    opportunity_id: UUID,
    payload: OpportunityUpdate,
    db: DbDep,
    current_user: CurrentUser,
) -> Opportunity:
    _require_admin_or_coordinator(current_user)
    opp = db.get(Opportunity, opportunity_id)
    if opp is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(opp, key, value)
    db.add(AdminAction(actor_id=current_user.id, action='listing.update', target=str(opp.id)))
    db.commit()
    db.refresh(opp)
    return opp


@router.delete("/{opportunity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_opportunity(
    opportunity_id: UUID, db: DbDep, current_user: CurrentUser
) -> None:
    _require_admin_or_coordinator(current_user)
    opp = db.get(Opportunity, opportunity_id)
    if opp is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found")
    db.add(AdminAction(actor_id=current_user.id, action='listing.delete', target=str(opp.id)))
    db.delete(opp)
    db.commit()
