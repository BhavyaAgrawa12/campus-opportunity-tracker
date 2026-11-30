from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

import httpx

from app.models.enums import OpportunityCategory
from scrapers.base import OpportunityDraft, ScraperAdapter


def _infer_domain(title_lower: str, dept_lower: str = "") -> str:
    combined = f"{title_lower} {dept_lower}"
    if any(k in combined for k in ["ai", "ml", "machine learning", "deep learning", "llm", "data scientist"]):
        return "AI/ML"
    if any(k in combined for k in ["data analyst", "analytics", "data engineer", "bi "]):
        return "Data Science & Analytics"
    if any(k in combined for k in ["frontend", "front-end", "web", "react", "ui/ux", "full stack", "fullstack"]):
        return "Web Development"
    if any(k in combined for k in ["cloud", "devops", "sre", "infrastructure", "platform", "kubernetes"]):
        return "Cloud / DevOps"
    if any(k in combined for k in ["security", "appsec", "infosec", "cyber"]):
        return "Cyber Security"
    if any(k in combined for k in ["ios", "android", "mobile", "flutter", "react native"]):
        return "Mobile Development"
    return "Software Development"


def _extract_skills(text_lower: str) -> list[str]:
    candidates = [
        "python", "react", "typescript", "javascript", "node", "java", "golang", "go",
        "c++", "rust", "kubernetes", "docker", "aws", "gcp", "cloud", "sql", "postgres",
        "ai", "ml", "llm", "pytorch", "security", "android", "ios", "fastapi", "django",
    ]
    found = [kw for kw in candidates if kw in text_lower]
    return found[:6] if found else ["software engineering", "computer science"]


class CompanyCareerAdapter(ScraperAdapter):
    source_name = "company_careers"
    source_type = "company"

    # Official public ATS job-board JSON endpoints (no auth/anti-bot bypass).
    # Covers Indian unicorns/hiring hubs + global engineering companies.
    BOARDS: list[dict[str, str]] = [
        # Indian Startups & Unicorns (Lever)
        {"name": "CRED", "id": "cred", "ats": "lever"},
        {"name": "Meesho", "id": "meesho", "ats": "lever"},
        # Global + India-Hiring Tech Leaders (Greenhouse)
        {"name": "Stripe", "id": "stripe", "ats": "greenhouse"},
        {"name": "Databricks", "id": "databricks", "ats": "greenhouse"},
        {"name": "Zscaler", "id": "zscaler", "ats": "greenhouse"},
        {"name": "MongoDB", "id": "mongodb", "ats": "greenhouse"},
        {"name": "Rubrik", "id": "rubrik", "ats": "greenhouse"},
        {"name": "Coinbase", "id": "coinbase", "ats": "greenhouse"},
        {"name": "Airbnb", "id": "airbnb", "ats": "greenhouse"},
        {"name": "Twilio", "id": "twilio", "ats": "greenhouse"},
        {"name": "Cloudflare", "id": "cloudflare", "ats": "greenhouse"},
        {"name": "Figma", "id": "figma", "ats": "greenhouse"},
        {"name": "GitLab", "id": "gitlab", "ats": "greenhouse"},
        {"name": "Elastic", "id": "elastic", "ats": "greenhouse"},
        {"name": "Discord", "id": "discord", "ats": "greenhouse"},
        {"name": "Duolingo", "id": "duolingo", "ats": "greenhouse"},
        {"name": "Anthropic", "id": "anthropic", "ats": "greenhouse"},
        {"name": "Scale AI", "id": "scaleai", "ats": "greenhouse"},
        # Global AI / DevTools (Lever & Ashby)
        {"name": "Spotify", "id": "spotify", "ats": "lever"},
        {"name": "Palantir", "id": "palantir", "ats": "lever"},
        {"name": "OpenAI", "id": "openai", "ats": "ashby"},
        {"name": "Perplexity", "id": "perplexity", "ats": "ashby"},
        {"name": "Linear", "id": "linear", "ats": "ashby"},
        {"name": "Supabase", "id": "supabase", "ats": "ashby"},
        {"name": "Ramp", "id": "ramp", "ats": "ashby"},
        {"name": "Replit", "id": "replit", "ats": "ashby"},
    ]

    GREENHOUSE_URL = "https://boards-api.greenhouse.io/v1/boards"
    LEVER_URL = "https://api.lever.co/v0/postings"
    ASHBY_URL = "https://api.ashbyhq.com/posting-api/job-board"

    def __init__(self, target_keywords: list[str] | None = None, limit_per_company: int = 3):
        self.keywords = [
            k.lower()
            for k in (
                target_keywords
                or [
                    "intern", "graduate", "new grad", "entry", "associate", "junior",
                    "engineer", "developer", "software", "frontend", "backend",
                    "fullstack", "full-stack", "analyst", "data", "ml", "ai", "cloud",
                ]
            )
        ]
        self.limit = limit_per_company

    @staticmethod
    def _priority_score(title_lower: str, loc_lower: str) -> int:
        """Rank India/Remote and student/early-career roles higher."""
        score = 0
        if any(k in title_lower for k in ["intern", "graduate", "new grad", "entry", "junior", "associate", "sde-1", "sde 1", "i "]):
            score += 4
        if any(k in loc_lower for k in ["india", "bengaluru", "bangalore", "gurugram", "gurgaon", "hyderabad", "pune", "mumbai", "chennai", "noida", "jaipur", "delhi"]):
            score += 5
        if "remote" in loc_lower:
            score += 2
        if any(k in title_lower for k in ["staff", "principal", "director", "vp ", "head of"]):
            score -= 3
        return score

    def _fetch_board(self, board: dict[str, str]) -> list[dict[str, Any]]:
        company_name = board["name"]
        company_id = board["id"]
        ats = board.get("ats", "greenhouse")
        candidates: list[tuple[int, dict[str, Any]]] = []

        try:
            with httpx.Client(timeout=8.0, follow_redirects=True) as client:
                if ats == "greenhouse":
                    resp = client.get(f"{self.GREENHOUSE_URL}/{company_id}/jobs")
                    if resp.status_code != 200:
                        return []
                    jobs = resp.json().get("jobs", [])
                    for job in jobs:
                        title = (job.get("title") or "").strip()
                        title_lower = title.lower()
                        if not title or not any(k in title_lower for k in self.keywords):
                            continue
                        loc_data = job.get("location")
                        location = loc_data.get("name") if isinstance(loc_data, dict) else "Global / Remote"
                        url = job.get("absolute_url") or ""
                        if not url:
                            continue
                        norm = {
                            "title": title,
                            "company": company_name,
                            "url": url,
                            "location": location or "Global / Remote",
                            "department": "",
                            "description": f"{title} position at {company_name}. Direct official application through {company_name}'s Greenhouse career portal.",
                            "is_remote": "remote" in (location or "").lower(),
                        }
                        candidates.append((self._priority_score(title_lower, norm["location"].lower()), norm))

                elif ats == "lever":
                    resp = client.get(f"{self.LEVER_URL}/{company_id}", params={"mode": "json"})
                    if resp.status_code != 200:
                        return []
                    jobs = resp.json() if isinstance(resp.json(), list) else []
                    for job in jobs:
                        title = (job.get("text") or "").strip()
                        title_lower = title.lower()
                        if not title or not any(k in title_lower for k in self.keywords):
                            continue
                        cats = job.get("categories") or {}
                        location = cats.get("location") or (cats.get("allLocations") or ["Global / Remote"])[0]
                        dept = f"{cats.get('department') or ''} {cats.get('team') or ''}".strip()
                        url = job.get("hostedUrl") or job.get("applyUrl") or ""
                        if not url:
                            continue
                        desc_plain = (job.get("descriptionPlain") or "").strip()
                        workplace = (job.get("workplaceType") or "").lower()
                        norm = {
                            "title": title,
                            "company": company_name,
                            "url": url,
                            "location": location or "Global / Remote",
                            "department": dept,
                            "description": desc_plain[:800] if desc_plain else f"{title} at {company_name} ({dept or 'Engineering'}).",
                            "is_remote": workplace == "remote" or "remote" in (location or "").lower(),
                        }
                        candidates.append((self._priority_score(title_lower, norm["location"].lower()), norm))

                elif ats == "ashby":
                    resp = client.get(f"{self.ASHBY_URL}/{company_id}")
                    if resp.status_code != 200:
                        return []
                    jobs = resp.json().get("jobs", [])
                    for job in jobs:
                        title = (job.get("title") or "").strip()
                        title_lower = title.lower()
                        if not title or not any(k in title_lower for k in self.keywords):
                            continue
                        location = job.get("location") or ("Remote" if job.get("isRemote") else "Global")
                        dept = f"{job.get('department') or ''} {job.get('team') or ''}".strip()
                        url = job.get("jobUrl") or job.get("applyUrl") or ""
                        if not url:
                            continue
                        norm = {
                            "title": title,
                            "company": company_name,
                            "url": url,
                            "location": location,
                            "department": dept,
                            "description": f"{title} at {company_name} ({dept or 'Engineering'}). Direct application via {company_name}'s official Ashby job board.",
                            "is_remote": bool(job.get("isRemote")) or "remote" in location.lower(),
                        }
                        candidates.append((self._priority_score(title_lower, location.lower()), norm))
        except Exception as exc:
            print(f"Error fetching careers for {company_name} ({ats}): {exc}")
            return []

        candidates.sort(key=lambda pair: pair[0], reverse=True)
        return [item for _, item in candidates[: self.limit]]

    def fetch(self) -> list[dict[str, Any]]:
        raw_items: list[dict[str, Any]] = []
        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [executor.submit(self._fetch_board, board) for board in self.BOARDS]
            for future in as_completed(futures):
                try:
                    raw_items.extend(future.result())
                except Exception as exc:
                    print(f"Board fetch error: {exc}")
        return raw_items

    def parse(self, raw_items: list[dict[str, Any]]) -> list[OpportunityDraft]:
        drafts: list[OpportunityDraft] = []

        for item in raw_items:
            title = (item.get("title") or "").strip()
            url = (item.get("url") or item.get("absolute_url") or "").strip()
            if not title or not url:
                continue

            company = item.get("company") or item.get("_company_name") or "Tech Company"
            title_lower = title.lower()
            dept_lower = (item.get("department") or "").lower()
            raw_loc = item.get("location")
            if isinstance(raw_loc, dict):
                location = raw_loc.get("name") or "Global / Remote"
            else:
                location = raw_loc or "Global / Remote"
            mode = "remote" if item.get("is_remote") or "remote" in location.lower() else "onsite"
            category = OpportunityCategory.internship if "intern" in title_lower else OpportunityCategory.job
            domain = _infer_domain(title_lower, dept_lower)
            extracted_skills = _extract_skills(f"{title_lower} {dept_lower}")

            drafts.append(
                OpportunityDraft(
                    title=title,
                    organization=company,
                    category=category,
                    source=self.source_name,
                    application_url=url,
                    source_url=url,
                    description=item.get("description") or f"{title} position at {company}. Direct official application through {company}'s career portal.",
                    domain=domain,
                    location=location,
                    skills=extracted_skills,
                    is_paid=True,
                    eligibility="Students & Recent Graduates (Check official listing for specific degree requirements)",
                    mode=mode,
                    posted_at=datetime.now(timezone.utc),
                )
            )

        return drafts
