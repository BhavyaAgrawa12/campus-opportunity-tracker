from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbDep, can_view_college_mail
from app.models.application import Application, ManualApplication
from app.models.opportunity import Opportunity
from app.schemas.application import ApplicationCreate, ApplicationUpdate, ApplicationRead, ManualApplicationCreate, ManualApplicationRead

router = APIRouter()


@router.get("", response_model=list[ApplicationRead])
def list_applications(
    db: DbDep,
    current_user: CurrentUser,
) -> list[Application]:
    stmt = (
        select(Application)
        .options(selectinload(Application.opportunity))
        .where(Application.user_id == current_user.id,
                   True if can_view_college_mail(current_user) else Application.opportunity.has(Opportunity.source != "college_email"))
        .order_by(Application.created_at.desc())
    )
    return list(db.scalars(stmt).all())


@router.post("", response_model=ApplicationRead, status_code=status.HTTP_201_CREATED)
def create_application(
    payload: ApplicationCreate, db: DbDep, current_user: CurrentUser
) -> Application:
    opp = db.get(Opportunity, payload.opportunity_id)
    if opp is None or (opp.source == "college_email" and not can_view_college_mail(current_user)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found"
        )

    existing = db.scalar(
        select(Application).where(
            Application.user_id == current_user.id,
            Application.opportunity_id == payload.opportunity_id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Already applied to this opportunity"
        )

    app = Application(
        user_id=current_user.id,
        opportunity_id=payload.opportunity_id,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(app)
    db.commit()
    db.refresh(app)
    return app


@router.post("/manual", response_model=ManualApplicationRead, status_code=201)
def create_manual(payload: ManualApplicationCreate, db: DbDep, user: CurrentUser):
    entry = ManualApplication(user_id=user.id, **payload.model_dump())
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.get("/manual", response_model=list[ManualApplicationRead])
def list_manual(db: DbDep, user: CurrentUser):
    return db.scalars(select(ManualApplication).where(
        ManualApplication.user_id == user.id
    ).order_by(ManualApplication.created_at.desc())).all()


def _owned_manual(entry_id, db, user):
    entry = db.scalar(select(ManualApplication).where(
        ManualApplication.id == entry_id, ManualApplication.user_id == user.id
    ))
    if entry is None:
        raise HTTPException(status_code=404, detail="Application not found")
    return entry


@router.patch("/manual/{entry_id}", response_model=ManualApplicationRead)
def update_manual(entry_id: UUID, payload: ApplicationUpdate, db: DbDep, user: CurrentUser):
    entry = _owned_manual(entry_id, db, user)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(entry, key, value)
    db.commit()
    db.refresh(entry)
    return entry


@router.delete("/manual/{entry_id}", status_code=204)
def delete_manual(entry_id: UUID, db: DbDep, user: CurrentUser):
    db.delete(_owned_manual(entry_id, db, user))
    db.commit()


@router.patch("/{application_id}", response_model=ApplicationRead)
def update_application(
    application_id: UUID, payload: ApplicationUpdate, db: DbDep, current_user: CurrentUser
) -> Application:
    app = db.scalar(
        select(Application).where(
            Application.id == application_id,
            Application.user_id == current_user.id,
        )
    )
    if app is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Application not found"
        )

    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(app, key, value)
    db.commit()
    db.refresh(app)
    return app


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(
    application_id: UUID, db: DbDep, current_user: CurrentUser
) -> None:
    app = db.scalar(
        select(Application).where(
            Application.id == application_id,
            Application.user_id == current_user.id,
        )
    )
    if app is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Application not found"
        )
    db.delete(app)
    db.commit()
