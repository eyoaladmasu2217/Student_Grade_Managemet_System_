# Contributing

## Prerequisites

- Node.js 20.19+ or 22.12+
- Python 3.11+

## Local setup

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
python -m pytest
```

### Frontend

```powershell
cd frontend
npm ci
npm test -- --run
npm run build
```

## Guidelines

- Keep changes focused and small.
- Run tests before opening a PR.
- Do not commit secrets or local database files.
- Follow existing code style in each folder.
