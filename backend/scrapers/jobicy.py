from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

import httpx
from bs4 import BeautifulSoup

from app.models.enums import OpportunityCategory
from scrapers.base import OpportunityDraft, ScraperAdapter
from scrapers.company import _extract_skills, _infer_domain


class JobicyAdapter(ScraperAdapter):
    """Official Jobicy public remote-jobs API (robots.txt Content-Signal: search=yes)."""

    source_name = "jobicy"
    source_type = "job"

    API_URL = "https://jobicy.com/api/v2/remote-jobs"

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
                for industry in ("dev", "data-science"):
                    resp = client.get(
                        self.API_URL,
                        params={"count": max(5, self.limit // 2), "industry": industry},
                    )
                    if resp.status_code == 200:
                        raw_items.extend(resp.json().get("jobs", []))
        except Exception as exc:
            print(f"Error fetching Jobicy jobs: {exc}")

        return raw_items[: self.limit]

    def parse(self, raw_items: list[dict[str, Any]]) -> list[OpportunityDraft]:
        drafts: list[OpportunityDraft] = []

        for item in raw_items:
            title = (item.get("jobTitle") or "").strip()
            company = (item.get("companyName") or "").strip()
            url = (item.get("url") or "").strip()
            if not title or not company or not url:
                continue

            raw_desc = item.get("jobDescription") or item.get("jobExcerpt") or ""
            if raw_desc:
                soup = BeautifulSoup(raw_desc, "html.parser")
                clean_desc = re.sub(r"\n\s*\n", "\n\n", soup.get_text(separator="\n").strip())[:1500]
            else:
                clean_desc = f"{title} at {company}."

            title_lower = title.lower()
            industry_str = " ".join(item.get("jobIndustry") or []).lower()
            category = OpportunityCategory.internship if "intern" in title_lower else OpportunityCategory.job
            domain = _infer_domain(title_lower, industry_str)
            skills = _extract_skills(f"{title_lower} {(clean_desc or '').lower()}")

            sal_min = item.get("salaryMin")
            sal_max = item.get("salaryMax")
            sal_cur = item.get("salaryCurrency") or "USD"
            prize_str = None
            if sal_min and sal_max:
                prize_str = f"{sal_cur} {int(sal_min):,} - {int(sal_max):,}"
            elif sal_min:
                prize_str = f"From {sal_cur} {int(sal_min):,}"

            geo = (item.get("jobGeo") or "Remote / Worldwide").strip()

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
                    location=geo,
                    skills=skills,
                    is_paid=True,
                    experience=item.get("jobLevel") or None,
                    prize=prize_str,
                    mode="remote",
                    posted_at=datetime.now(timezone.utc),
                )
            )

        return drafts
