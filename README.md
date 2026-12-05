# Campus Opportunity Tracker

[![Open the live dashboard](https://img.shields.io/badge/Live_dashboard-Vercel-18181b?style=for-the-badge&logo=vercel)](https://campus-opportunity-tracker.vercel.app)

A minor project by Bhavya Agrawal. I built it to bring internships, jobs, hackathons and application deadlines into one place instead of keeping them in different tabs and spreadsheets.

## What you can do

- Browse opportunities by category, location and deadline, and open the original listing to apply.
- Save listings and track each application from saved to selected or rejected, with personal notes.
- Sign in or create an account to browse opportunities and keep your saved listings and application pipeline across devices.
- Add skills and a preferred role to get profile-based matches and in-app reminders.
- See which public sources feed the dashboard and when they last ran.

## Demo walkthrough

1. Open the [dashboard](https://campus-opportunity-tracker.vercel.app) and choose a category or search by role, company or skill.
2. Open a listing to check the deadline and follow its original application link.
3. Bookmark a listing, then use the application tracker to update its status as you hear back.

The API can take a moment to wake up on Render's free plan.

## Run it locally

Use Python 3.12 and Node.js 22. From the repo, start the API in one PowerShell window.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Start the dashboard from the repo root in another window.

```powershell
cd frontend
npm ci
npm run dev
```

Open [the dashboard](http://localhost:5173) or [the API docs](http://localhost:8000/docs). The local API creates a SQLite database on first run. The scraper starts in the background. To import listings manually, run `python -m app.seed` from the backend environment. Availability depends on the source sites.

For PostgreSQL, copy [the backend environment example](backend/.env.example) to `backend/.env` and set `DATABASE_URL` and a random `SECRET_KEY`. Mailbox imports also require a stable `FERNET_KEY`. Keep these values out of Git.

## How it works

```mermaid
flowchart LR
    Sources[Public opportunity sources] --> Pipeline[Import and deduplicate]
    Pipeline --> DB[(PostgreSQL)]
    DB <--> API[FastAPI on Render]
    API <--> UI[React on Vercel]
```

Source adapters collect listings. A shared Python pipeline cleans them, groups duplicates and stores the results. FastAPI serves public listings and authenticated student data. The React dashboard uses Vite and Tailwind CSS.

| Directory | Contents |
| --- | --- |
| [frontend](frontend) | Dashboard, filters, bookmarks and application tracker |
| [backend/app](backend/app) | FastAPI routes, authentication, database models and scheduler |
| [backend/scrapers](backend/scrapers) | Source adapters and nomination mailbox parser |
| [backend/pipeline](backend/pipeline) | Listing normalization, deduplication and storage |

The [project requirements](PRD.md) describe the original scope. [Project progress](PROJECT_PROGRESS.md) records the implementation milestones.

## Deployment

[Render](render.yaml) runs FastAPI and PostgreSQL. The Blueprint allows the production Vercel origin. If you deploy a copy, update `CORS_ORIGINS` to a JSON array with your own frontend origin, without a trailing slash. On [Vercel](vercel.json), point the root `/api` rewrite at your Render service and set `VITE_MAILBOX_ENABLED=false` before building. The public deployment disables mailbox ingestion because imported listings go into the shared opportunity feed.

Run backend checks with `python -m pytest -q` from `backend`. Build the frontend with `npm run build` from `frontend`.

The authentication limiter uses the client address supplied by the ASGI server. Configure Uvicorn to trust forwarded addresses only from your actual reverse proxy. If every request resolves to the same proxy address, users share its login limit. Run frontend regression tests with `npm test` in `frontend`.

### Account email delivery

Production registration and password recovery use single-use codes valid for ten minutes. On the Render backend, set `RESEND_API_KEY` to a sending key and `EMAIL_FROM` to an address on your verified sending domain. Codes are sent over HTTPS. Without delivery configured, existing users can sign in, but production registration and password recovery are unavailable. Deploying this version requires existing sessions to sign in again.
