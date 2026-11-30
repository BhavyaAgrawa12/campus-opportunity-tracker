from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

import httpx
from bs4 import BeautifulSoup

from app.models.enums import OpportunityCategory
from scrapers.base import OpportunityDraft, ScraperAdapter
from scrapers.company import _extract_skills, _infer_domain


class RemoteOKAdapter(ScraperAdapter):
    """Official RemoteOK public JSON feed (links back to RemoteOK URL per API terms)."""

    source_name = "remoteok"
    source_type = "job"

    API_URL = "https://remoteok.com/api"

    TECH_TAGS = {
        "dev", "software", "python", "react", "javascript", "typescript",
        "frontend", "backend", "fullstack", "ai", "ml", "data", "cloud",
        "devops", "engineering", "golang", "java", "intern",
    }

    def __init__(self, limit: int = 20):
        self.limit = limit

    def fetch(self) -> list[dict[str, Any]]:
        raw_items: list[dict[str, Any]] = []
        headers = {
            "User-Agent": "CampusOpportunityTracker/1.0",
            "Accept": "application/json",
        }
        try:
            with httpx.Client(timeout=12.0, follow_redirects=True, headers=headers) as client:
                resp = client.get(self.API_URL)
                if resp.status_code == 200:
                    payload = resp.json()
                    for entry in payload:
                        if not isinstance(entry, dict) or not entry.get("position"):
                            continue
                        tags = {str(t).lower() for t in (entry.get("tags") or [])}
                        pos_lower = (entry.get("position") or "").lower()
                        if (tags & self.TECH_TAGS) or any(k in pos_lower for k in ("engineer", "developer", "intern", "data", "ai", "software")):
                            raw_items.append(entry)
        except Exception as exc:
            print(f"Error fetching RemoteOK jobs: {exc}")

        return raw_items[: self.limit]

    def parse(self, raw_items: list[dict[str, Any]]) -> list[OpportunityDraft]:
        drafts: list[OpportunityDraft] = []

        for item in raw_items:
            title = (item.get("position") or "").strip()
            company = (item.get("company") or "").strip()
            # Keep link back to RemoteOK listing URL per RemoteOK API Terms
            url = (item.get("url") or item.get("apply_url") or "").strip()
            if not title or not company or not url:
                continue

            raw_desc = item.get("description") or ""
            if raw_desc:
                soup = BeautifulSoup(raw_desc, "html.parser")
                clean_desc = re.sub(r"\n\s*\n", "\n\n", soup.get_text(separator="\n").strip())[:1500]
            else:
                clean_desc = f"{title} at {company}."

            title_lower = title.lower()
            tags = [str(t).lower().strip() for t in (item.get("tags") or []) if t]
            tags_str = " ".join(tags)
            category = OpportunityCategory.internship if "intern" in title_lower else OpportunityCategory.job
            domain = _infer_domain(title_lower, tags_str)
            skills = tags[:6] if tags else _extract_skills(f"{title_lower} {(clean_desc or '').lower()}")

            sal_min = item.get("salary_min")
            sal_max = item.get("salary_max")
            prize_str = None
            if sal_min and sal_max:
                prize_str = f"USD {int(sal_min):,} - {int(sal_max):,}"
            elif sal_min:
                prize_str = f"From USD {int(sal_min):,}"

            location = (item.get("location") or "Worldwide / Remote").strip()

            drafts.append(
                OpportunityDraft(
                    title=title,
                    organization=company,
                    category=category,
                    source=self.source_name,
                    application_url=url,
                    source_url=url,
                    description=clean_desc,
                    domain=domain,
                    location=location,
                    skills=skills,
                    is_paid=True,
                    prize=prize_str,
                    mode="remote",
                    posted_at=datetime.now(timezone.utc),
                )
            )

        return drafts
