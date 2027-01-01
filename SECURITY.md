# Security Policy

## Reporting a vulnerability

If you believe you found a security issue, please report it privately to the maintainers. The deployed API publishes the preferred contact at `/.well-known/security.txt` (configure `SGMS_SECURITY_CONTACT`). Avoid opening public issues for sensitive reports.

When reporting, include:

- affected endpoint or page
- reproduction steps or proof of concept
- impact assessment
- any suggested mitigation

## Supported scope

This repository contains the Student Grade Management System (FastAPI backend + React frontend). Reports should focus on issues in this codebase and its documented deployment guidance.

## Operational security baseline

- Set `SGMS_ENV=production` in production.
- Serve the application over HTTPS and keep `SGMS_COOKIE_SECURE=true`.
- Keep `SGMS_FRONTEND_ORIGINS` restricted to explicit trusted origins.
- Set `SGMS_TRUST_PROXY=true` only when a trusted proxy overwrites `X-Forwarded-For`.
- Review `sgms.security` logs and retain them in your log collector.
