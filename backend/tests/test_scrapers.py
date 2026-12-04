from datetime import date
from unittest.mock import patch

from app.models.enums import OpportunityCategory
from pipeline.runner import ADAPTER_REGISTRY, run_adapter_pipeline
from scrapers.company import CompanyCareerAdapter
from scrapers.devpost import DevpostAdapter
from scrapers.himalayas import HimalayasAdapter
from scrapers.jobicy import JobicyAdapter
from scrapers.remotive import RemotiveAdapter
from scrapers.remoteok import RemoteOKAdapter
from scrapers.unstop import UnstopAdapter


def test_scraper_registry():
    assert "unstop" in ADAPTER_REGISTRY
    assert "devpost" in ADAPTER_REGISTRY
    assert "company_careers" in ADAPTER_REGISTRY
    assert "remotive" in ADAPTER_REGISTRY
    assert "jobicy" in ADAPTER_REGISTRY
    assert "himalayas" in ADAPTER_REGISTRY
    assert "remoteok" in ADAPTER_REGISTRY


def test_unstop_parser():
    adapter = UnstopAdapter()
    sample_raw = [
        {
            "title": "National AI Hackathon",
            "organisation": {"name": "Tech Institute"},
            "type": "hackathons",
            "public_url": "hackathons/national-ai-hackathon-12345",
            "details": "<p>Build exciting <b>AI models</b> for smart cities.</p>",
            "end_date": "2026-10-15T23:59:00+05:30",
            "tags": [{"name": "Python"}, {"name": "AI"}],
            "prizes": [{"name": "First Prize", "amount": 50000}],
            "region": "online",
        },
        {
            "title": "Software Intern",
            "organisation": "TechCorp",
            "type": "internships",
            "public_url": "internships/software-intern-67890",
            "details": "Join as an intern.",
            "region": "offline",
            "locations": [{"city": "Jaipur"}],
            "isPaid": True,
        }
    ]

    drafts = adapter.parse(sample_raw)
    assert len(drafts) == 2

    # Hackathon check
    h = drafts[0]
    assert h.title == "National AI Hackathon"
    assert h.organization == "Tech Institute"
    assert h.category == OpportunityCategory.hackathon
    assert h.application_url == "https://unstop.com/hackathons/national-ai-hackathon-12345"
    assert h.deadline == date(2026, 10, 15)
    assert "First Prize: INR 50000" in (h.prize or "")
    assert h.mode == "remote"
    assert "python" in h.skills

    # Internship check
    i = drafts[1]
    assert i.title == "Software Intern"
    assert i.organization == "TechCorp"
    assert i.category == OpportunityCategory.internship
    assert i.location == "Jaipur"
    assert i.is_paid is True


def test_company_career_parser():
    adapter = CompanyCareerAdapter()
    sample_raw = [
        {
            "title": "Frontend Engineering Intern",
            "_company_name": "Stripe",
            "absolute_url": "https://stripe.com/jobs/intern-1",
            "location": {"name": "Remote, US"},
        }
    ]

    drafts = adapter.parse(sample_raw)
    assert len(drafts) == 1
    d = drafts[0]
    assert d.organization == "Stripe"
    assert d.category == OpportunityCategory.internship
    assert d.mode == "remote"
    assert "react" in d.skills or "software engineering" in d.skills


def test_remotive_parser():
    adapter = RemotiveAdapter()
    sample_raw = [
        {
            "title": "Fullstack Python Developer",
            "company_name": "CloudNine",
            "url": "https://remotive.com/job/123",
            "description": "<p>Write Python and React.</p>",
            "category": "software-dev",
            "tags": ["python", "react"],
            "salary": "$80,000",
        }
    ]

    drafts = adapter.parse(sample_raw)
    assert len(drafts) == 1
    d = drafts[0]
    assert d.title == "Fullstack Python Developer"
    assert d.organization == "CloudNine"
    assert d.category == OpportunityCategory.job
    assert "python" in d.skills
    assert "$80,000" in (d.prize or "")


def test_scrapers_api_list_and_logs(client):
    # Test GET /api/scrapers
    resp = client.get("/api/scrapers")
    assert resp.status_code == 200
    sources = resp.json()
    assert len(sources) >= 3
    source_names = [s["name"] for s in sources]
    assert "unstop" in source_names
    assert "company_careers" in source_names
    assert "remotive" in source_names

    # Test GET /api/scrapers/logs requires admin
    assert client.get("/api/scrapers/logs").status_code == 401

    from sqlalchemy import select
    from app.core.database import get_db
    from app.main import app
    from app.models.enums import UserRole
    from app.models.user import User

    reg_resp = client.post(
        "/api/auth/register",
        json={"name": "Admin", "email": "admin.logs@poornima.edu.in", "password": "secure-test-secret123!"},
    )
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        u = db.scalar(select(User).where(User.email == "admin.logs@poornima.edu.in"))
        u.role = UserRole.admin
        db.commit()
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass

    logs_resp = client.get(
        "/api/scrapers/logs",
        headers={"Authorization": f"Bearer {reg_resp.cookies['cot_session']}"},
    )
    assert logs_resp.status_code == 200
    assert isinstance(logs_resp.json(), list)


def test_devpost_parser():
    adapter = DevpostAdapter()
    sample_raw = [
        {
            "title": "Global AI Challenge 2026",
            "url": "https://global-ai.devpost.com",
            "organization_name": "Devpost Org",
            "prize_amount": "$<span data-currency-value>50,000</span>",
            "submission_period_dates": "Jul 01 - Oct 25, 2026",
            "themes": [{"name": "AI"}, {"name": "Machine Learning"}],
            "displayed_location": {"location": "Online"},
        }
    ]

    drafts = adapter.parse(sample_raw)
    assert len(drafts) == 1
    d = drafts[0]
    assert d.title == "Global AI Challenge 2026"
    assert d.organization == "Devpost Org"
    assert d.category == OpportunityCategory.hackathon
    assert "$50,000" in (d.prize or "")
    assert d.deadline == date(2026, 10, 25)
    assert d.mode == "remote"
    assert "ai" in d.skills


def test_scrapers_status_api(client):
    resp = client.get("/api/scrapers/status")
    assert resp.status_code == 200
    data = resp.json()
    assert "is_running" in data
    assert "next_scrape_at" in data
    assert "seconds_remaining" in data
    assert "interval_seconds" in data
    assert data["interval_seconds"] == 86400
    assert data["interval_hours"] == 24
    assert isinstance(data["sources"], list)


def test_scrapers_refresh_api(client, monkeypatch):
    from sqlalchemy import select
    from app.api.routes import scrapers as scrapers_route
    from app.core.database import get_db
    from app.main import app
    from app.models.enums import UserRole
    from app.models.user import User

    # Unauthenticated should be rejected
    unauth_resp = client.post("/api/scrapers/refresh")
    assert unauth_resp.status_code == 401

    # Student should be forbidden (403)
    reg_resp = client.post(
        "/api/auth/register",
        json={
            "name": "Sync User",
            "email": "sync.user@poornima.edu.in",
            "password": "secure-test-secret123!",
            "role": "student",
        },
    )
    token = reg_resp.cookies["cot_session"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.post("/api/scrapers/refresh", headers=headers).status_code == 403

    # Promote to admin and reset cooldown
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        u = db.scalar(select(User).where(User.email == "sync.user@poornima.edu.in"))
        u.role = UserRole.admin
        db.commit()
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass
    monkeypatch.setattr(scrapers_route, "_last_manual_refresh_at", None)

    with patch("app.core.scheduler.scraper_scheduler.execute_scrape") as mock_exec:
        mock_exec.return_value = [
            {"source": "unstop", "records_found": 10, "records_added": 2, "duplicates": 8, "errors": 0}
        ]
        resp = client.post("/api/scrapers/refresh", headers=headers)
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "success"
        assert "Sync complete!" in data["message"]
        assert "scheduler" in data


def test_company_career_multi_ats_normalized():
    adapter = CompanyCareerAdapter()
    drafts = adapter.parse(
        [
            {
                "title": "Backend Engineer (Python)",
                "company": "CRED",
                "url": "https://jobs.lever.co/cred/123",
                "location": "Bengaluru, India",
                "department": "Engineering",
                "description": "Build scalable fintech services.",
                "is_remote": False,
            },
            {
                "title": "AI Research Intern",
                "company": "OpenAI",
                "url": "https://jobs.ashbyhq.com/openai/456",
                "location": "Remote",
                "department": "Research",
                "is_remote": True,
            },
        ]
    )
    assert len(drafts) == 2
    assert drafts[0].organization == "CRED"
    assert drafts[0].category == OpportunityCategory.job
    assert drafts[1].organization == "OpenAI"
    assert drafts[1].category == OpportunityCategory.internship
    assert drafts[1].domain == "AI/ML"
    assert drafts[1].mode == "remote"


def test_jobicy_parser():
    adapter = JobicyAdapter()
    sample_raw = [
        {
            "jobTitle": "Frontend React Engineer",
            "companyName": "GitLab",
            "url": "https://jobicy.com/jobs/123-react",
            "jobDescription": "<p>Build React and TypeScript interfaces.</p>",
            "jobIndustry": ["Software Engineering"],
            "jobGeo": "Anywhere",
            "salaryMin": 90000,
            "salaryMax": 130000,
            "salaryCurrency": "USD",
        }
    ]
    drafts = adapter.parse(sample_raw)
    assert len(drafts) == 1
    assert drafts[0].organization == "GitLab"
    assert drafts[0].domain == "Web Development"
    assert drafts[0].mode == "remote"
    assert "USD 90,000 - 130,000" in (drafts[0].prize or "")


def test_himalayas_parser():
    adapter = HimalayasAdapter()
    sample_raw = [
        {
            "title": "Backend Python Intern",
            "companyName": "LinearTech",
            "applicationLink": "https://himalayas.app/companies/lineartech/jobs/intern",
            "description": "<p>FastAPI and Postgres backend internship.</p>",
            "locationRestrictions": ["India", "Remote"],
            "categories": ["Engineering", "Backend"],
            "minSalary": 1500,
            "maxSalary": 2000,
            "currency": "USD",
        }
    ]
    drafts = adapter.parse(sample_raw)
    assert len(drafts) == 1
    assert drafts[0].category == OpportunityCategory.internship
    assert drafts[0].organization == "LinearTech"
    assert "India" in drafts[0].location


def test_remoteok_parser():
    adapter = RemoteOKAdapter()
    sample_raw = [
        {
            "position": "AI/ML Software Engineer",
            "company": "OpenTools",
            "url": "https://remoteok.com/remote-jobs/ai-ml-123",
            "description": "<p>Python and PyTorch engineering.</p>",
            "tags": ["python", "ai", "pytorch"],
            "location": "Worldwide",
            "salary_min": 80000,
            "salary_max": 120000,
        }
    ]
    drafts = adapter.parse(sample_raw)
    assert len(drafts) == 1
    assert drafts[0].organization == "OpenTools"
    assert drafts[0].domain == "AI/ML"
    assert "python" in drafts[0].skills


