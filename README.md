# Student Grade Management System

A single-institution grade management system for BITS College. The project is built as a React frontend and a FastAPI backend.

## Requirements

- Node.js 20.19+ or 22.12+
- Python 3.11+

## Run the API

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

You can also run `python -m app` (honors `SGMS_HOST` and `SGMS_PORT` from the environment).

The API is available at `http://localhost:8000`; its initial health check is `http://localhost:8000/api/health`. Service metadata is available at `http://localhost:8000/` and `http://localhost:8000/api/meta`.
The interactive API reference is available at `http://localhost:8000/docs`. SQLite data is stored in `backend/data/gradebook.sqlite3` by default; set `SGMS_DATABASE_PATH` to use another file.

Create an initial administrator account in another terminal from `backend/`:

```powershell
python -m app.create_user --email admin@bitscollege.edu.et --name "Academic Administrator" --role admin
```

The command prompts for a password and requires at least 12 characters. For production, set `SGMS_COOKIE_SECURE=true` so the session cookie is sent only over HTTPS.

The starter grade scale is `A` (90%), `B` (80%), `C` (70%), `D` (60%), and `F` (0%). An administrator can replace it through `PUT /api/grade-scale`; confirm BITS College's official thresholds before using the starter scale for academic decisions.

An instructor can release grades only after every active student has a score for every assessment and category weights total 100%. Unreleased work is treated as ungraded; it does not count as zero. After release, assessment structure is locked.

Released-grade corrections require a reason code and an explanation. Instructor submissions create a pending request without changing the student's score; an administrator approves and applies the change or rejects it with a note. Direct administrator corrections are approved immediately. Every request, approval, and rejection is recorded in the section's append-only audit trail, and instructors can see request status in their correction history.

Students can use the private What-If simulator on their dashboard to replace hypothetical scores and see the resulting weighted grade. The endpoint exposes assessment structure and grade bands but hides personal scores until grades are released. The simulator never writes grades.

Each assessment also carries an estimated student effort in hours, which instructors set when creating it. The student simulator turns those estimates into an effort-to-impact recommendation: it ranks the remaining assessments by how much grade movement each hour of effort could buy, so students can spend time where it matters most. Recommendations are advisory and never change a recorded score.

Instructors can attach written feedback to a student's released grade. Until the student reads it and acknowledges it with a short reflection, the released grade is hidden behind a lock; acknowledging is idempotent, and editing the feedback re-locks the grade. Every acknowledgement is kept in an append-only action log that instructors can review from the gradebook, and both actions appear in the student's grade card.

For deployments where the browser calls the API from a different origin, set `SGMS_FRONTEND_ORIGINS` to a comma-separated allowlist. Wildcards and relative URLs are rejected. See [.env.example](./.env.example) for every supported setting.

## Production security checklist

- Set `SGMS_ENV=production`. This hides `/docs`, `/redoc`, and `/openapi.json`, and prevents `SGMS_COOKIE_SECURE=false` from taking effect.
- Terminate HTTPS and set `SGMS_COOKIE_SECURE=true`. `SGMS_ALLOW_INSECURE_COOKIES` is intended only for local development over plain HTTP.
- Keep `SGMS_FRONTEND_ORIGINS` as an exact allowlist. The API additionally rejects cross-site state-changing requests that carry an untrusted `Origin` or `Sec-Fetch-Site` header, and browser writes must include `X-Requested-With: XMLHttpRequest` (the frontend does this automatically).
- Failed sign-ins are throttled per account across all client addresses and per address; security events are written to the `sgms.security` logger, so configure your log collector to retain them.
- Behind a reverse proxy, set `SGMS_TRUST_PROXY=true` only when that proxy overwrites `X-Forwarded-For`; otherwise throttling and logging key on the proxy address instead of the real client.
- A machine-readable disclosure policy is served at `/.well-known/security.txt`; set `SGMS_SECURITY_CONTACT` to the monitored mailbox or URL for your team.
- Sign-in rotates the presented session token, and oversized session tokens are rejected before they are hashed. Sessions expire after 12 hours or two hours of inactivity. Use `POST /api/auth/logout-all` to revoke every session for the current account, and `PATCH /api/users/{id}/active` to disable an account during incident response.
- Request bodies are capped by `SGMS_MAX_REQUEST_BYTES` (1 MiB by default). Rejected writes, permission denials, and oversized bodies are logged as security events.
- Grade-change audit events are immutable at the database level, and the SQLite database directory and files are created with owner-only permissions.
- Always create accounts with passwords of at least 12 characters that are not common, sequential, or derived from the account email.

Automated checks run in `.github/workflows/security.yml` (Bandit, pip-audit, npm audit, and the backend and frontend test suites).

## Run the frontend

In another terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Vite runs at `http://localhost:5173` and proxies `/api` requests to the local FastAPI server.

The interface follows the operating system color scheme and offers a persisted light/dark toggle. Production builds also embed a Content Security Policy and a `no-referrer` policy in the generated HTML.

## Checks

```powershell
cd backend
python -m pip install -r requirements-dev.txt
python -m pytest
```

```powershell
cd frontend
npm run build
npm test -- --run
```

## Backend API additions

- `GET /api/meta` returns service version, UTC time, and a database connectivity flag.
- `GET /api/health/db` confirms database connectivity.
- `GET /api/admin/stats` gives administrators system counts (users, courses, sections, pending corrections).
- `GET /api/admin/audit-events?limit=` lists recent grade-change audit events for administrators.
- `POST /api/admin/sessions/purge-expired` removes expired/idle sessions on demand.
- `GET /api/academic-years/{id}`, `GET /api/academic-years/{id}/terms/{term_id}` provide detail endpoints.
- `GET /api/courses/{id}`, `GET /api/sections/{id}` provide detail endpoints with role-aware access.
- `GET /api/users/{id}` gives administrators a single-user lookup.
- `DELETE /api/categories/{id}` removes an empty unreleased category.
- `DELETE /api/assessments/{id}` removes an unreleased assessment with no recorded scores.
- `DELETE /api/sections/{section_id}/enrollments/{student_id}` withdraws an enrollment with no recorded scores.

Domain terms and grade concepts are documented in [GLOSSARY.md](./GLOSSARY.md).