# Campus Opportunity Tracker

A minor project by Bhavya Agrawal. I built it to bring internships, jobs, hackathons and application deadlines into one place instead of keeping them in different tabs and spreadsheets.

## What you can do

- Browse opportunities by category, location and deadline, and open the original listing to apply.
- Save listings and track each application from saved to selected or rejected, with personal notes.
- Sign in to keep your list across devices. Guests can save and track listings in the current browser.
- Add skills and a preferred role to get profile-based matches and in-app reminders.
- See which public sources feed the dashboard and when they last ran.

## Run it locally

Use Python 3.12 and Node.js 22. From the repo, start the API in one PowerShell window.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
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

Source adapters collect listings. A shared Python pipeline cleans them, groups duplicates and stores the results. FastAPI serves public listings and authenticated student data. The React dashboard uses Vite and Tailwind CSS.

| Directory | Contents |
| --- | --- |
| [frontend](frontend) | Dashboard, filters, bookmarks and application tracker |
| [backend/app](backend/app) | FastAPI routes, authentication, database models and scheduler |
| [backend/scrapers](backend/scrapers) | Source adapters and nomination mailbox parser |
| [backend/pipeline](backend/pipeline) | Listing normalization, deduplication and storage |

The [project requirements](PRD.md) describe the original scope. [Project progress](PROJECT_PROGRESS.md) records the implementation milestones.

## Deployment

[Render](render.yaml) runs FastAPI and PostgreSQL. Set `CORS_ORIGINS` to a JSON array containing the production Vercel URL, without a trailing slash. On [Vercel](vercel.json), set `VITE_API_ORIGIN` to the Render service origin and `VITE_MAILBOX_ENABLED=false` before building. The public deployment disables mailbox ingestion because imported listings go into the shared opportunity feed.

Run backend checks with `python -m pytest -q` from `backend`. Build the frontend with `npm run build` from `frontend`.
