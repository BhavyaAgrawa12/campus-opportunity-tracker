from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

import httpx
from bs4 import BeautifulSoup

from app.models.enums import OpportunityCategory
from scrapers.base import OpportunityDraft, ScraperAdapter
from scrapers.company import _extract_skills, _infer_domain


class HimalayasAdapter(ScraperAdapter):
    """Official Himalayas public jobs JSON API."""

    source_name = "himalayas"
    source_type = "job"

    API_URL = "https://himalayas.app/jobs/api"

    TECH_KEYWORDS = (
        "engineer", "developer", "software", "frontend", "backend", "fullstack",
        "full-stack", "data", "ai", "ml", "cloud", "devops", "security",
        "intern", "product", "qa", "mobile", "android", "ios", "analyst",
    )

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
                resp = client.get(self.API_URL, params={"limit": 40})
                if resp.status_code == 200:
                    jobs = resp.json().get("jobs", [])
                    for job in jobs:
                        title_lower = (job.get("title") or "").lower()
                        cats_lower = " ".join(job.get("categories") or []).lower()
                        if any(k in title_lower or k in cats_lower for k in self.TECH_KEYWORDS):
                            raw_items.append(job)
        except Exception as exc:
            print(f"Error fetching Himalayas jobs: {exc}")

        return raw_items[: self.limit]

    def parse(self, raw_items: list[dict[str, Any]]) -> list[OpportunityDraft]:
        drafts: list[OpportunityDraft] = []

        for item in raw_items:
            title = (item.get("title") or "").strip()
            company = (item.get("companyName") or "").strip()
            url = (item.get("applicationLink") or item.get("guid") or "").strip()
            if not title or not company or not url:
                continue

            raw_desc = item.get("description") or item.get("excerpt") or ""
            if raw_desc:
                soup = BeautifulSoup(raw_desc, "html.parser")
                clean_desc = re.sub(r"\n\s*\n", "\n\n", soup.get_text(separator="\n").strip())[:1500]
            else:
                clean_desc = f"{title} at {company}."

            title_lower = title.lower()
            cats_str = " ".join(item.get("categories") or []).lower()
            category = OpportunityCategory.internship if "intern" in title_lower else OpportunityCategory.job
            domain = _infer_domain(title_lower, cats_str)
            skills = _extract_skills(f"{title_lower} {cats_str} {(clean_desc or '').lower()}")

            loc_list = item.get("locationRestrictions") or []
            location = ", ".join(loc_list[:3]) if loc_list else "Worldwide / Remote"

            min_sal = item.get("minSalary")
            max_sal = item.get("maxSalary")
            cur = item.get("currency") or "USD"
            prize_str = None
            if min_sal and max_sal and max_sal >= 100:
                prize_str = f"{cur} {int(min_sal):,} - {int(max_sal):,}"

            seniority = item.get("seniority") or []
            exp_str = ", ".join(seniority) if isinstance(seniority, list) and seniority else None

            drafts.append(
                OpportunityDraft(
                    title=title,
                    organization=company,
                    category=category,
                    source=self.source_name,
                    application_url=url,
                    source_url=item.get("guid") or url,
                    description=clean_desc,
                    domain=domain,
                    location=location,
                    skills=skills,
                    is_paid=True,
                    experience=exp_str,
                    prize=prize_str,
                    mode="remote",
                    posted_at=datetime.now(timezone.utc),
                )
            )

        return drafts
