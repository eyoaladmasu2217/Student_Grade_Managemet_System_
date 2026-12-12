# Security Policy

## Reporting a vulnerability

If you believe you found a security issue, please report it privately to the maintainers (contact listed in `/.well-known/security.txt` in a deployed environment). Avoid opening public issues for sensitive reports.

## Supported scope

This repository is for the Student Grade Management System (FastAPI backend + React frontend). Reports should focus on issues in this codebase and its documented deployment guidance.

## Notes

- Set `SGMS_ENV=production` in production.
- Use HTTPS and set `SGMS_COOKIE_SECURE=true` outside local development.
- Keep `SGMS_FRONTEND_ORIGINS` restricted to explicit trusted origins.
