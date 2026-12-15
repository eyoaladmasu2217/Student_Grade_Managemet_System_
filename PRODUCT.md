# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary user:** Academic administrator at BITS College. Situation: responsible for setting up and maintaining the institution's academic structure and overseeing grade integrity. Job: configure academic years/terms, courses, sections, enrollments, and the grade scale; monitor system activity and review/decide grade-change requests.
- **Secondary users (confirmed):** Instructors, who build section gradebooks, record assessment scores, release grades, provide feedback, and submit correction requests. Students, who view released grades, read/acknowledge feedback, and use the private what-if/effort-recommendation simulator.

## Product Purpose

Provide BITS College a single trusted system to manage academic structure and move grades from instructor entry to student-visible release with controlled corrections. Success means grade records are accurate, role-appropriate, and auditable (including correction requests/approvals and immutable audit events).

## Positioning

A single-institution grade workflow that combines academic-structure administration, weighted gradebook calculation, controlled release, and an auditable correction/feedback-acknowledgement trail in one role-based system. Neighboring generic grade trackers could not truthfully claim the same institution-specific admin-to-release-to-correction audit chain.

## Operating Context

- Used by BITS College staff and students through a browser-based React frontend backed by a FastAPI/SQLite API.
- Administrators create the initial admin account via CLI (`python -m app.create_user`) and manage structure/oversight in the web UI.
- Instructors work section-by-section: define categories/assessments (with weights and effort estimates), enter scores, release grades only when complete (weights total 100%, all active students scored), respond to correction status, and attach feedback.
- Students access released results, acknowledge feedback (which unlocks the grade), and run private what-if simulations; unreleased work is never treated as zero.
- Deployments may run locally (Vite dev proxy) or with separate frontend/API origins via an explicit allowlist.

## Capabilities and Constraints

- Confirmed capabilities (from repo): role-based access (admin/instructor/student); academic year/term/course/section/enrollment management; configurable grade scale (starter A-F scale provided, official thresholds must be confirmed before academic decisions); weighted gradebook with assessments and effort estimates; grade release gating; grade-correction requests with reason codes, admin approval/rejection, and append-only audit trail; instructor feedback with student acknowledgement/reflection and grade locking; private what-if simulation and effort-to-impact recommendations (never write scores); session auth with password policy, CSRF/origin protections, and security logging.
- Technical constraints: web app (React + Vite frontend, FastAPI backend, SQLite). Node 20.19+/22.12+ and Python 3.11+. Single-institution deployment.
- Data/integrity constraints: no fabricated testimonials/pricing/benchmarks/deployment claims. Unreleased work is ungraded (not zero). Simulations/recommendations are advisory and never change recorded scores. Audit events are immutable.
- Open/undecided (not confirmed): official BITS College grade-scale thresholds; production hosting/ownership details beyond documented env settings.

## Brand Commitments

- Name: "BITS College" / "Student Grade Management System" (as used in README/UI).
- Existing UI label/copy pattern: "BITS College Academic services" / "Student Grade Management System" gradebook workspace.
- No additional brand assets, voice guide, or visual identity commitments confirmed.

## Evidence on Hand

- Source-of-truth product/domain docs: `README.md`, `GLOSSARY.md`, `CONTRIBUTING.md`, `SECURITY.md`.
- Implemented frontend: `frontend/src/` (role dashboards, login, password/account flows, API client, tests).
- Implemented backend: `backend/app/` (auth, academic structure, gradebook/scores/releases, corrections/audit, feedback, simulation, security controls) with tests under `backend/tests/`.
- No real student records, official grade-scale confirmation, logos, or marketing assets provided in-repo beyond the product name and favicon in `frontend/index.html`.

## Product Principles

1. **Accuracy before visibility.** Calculated grades and releases must reflect complete, validated data; unreleased or hypothetical values must never be presented as official results.
2. **Role-appropriate control.** Each role sees and does only what its responsibility requires (admin structure/oversight, instructor gradebook, student released view).
3. **Auditability for sensitive changes.** Corrections, approvals/rejections, feedback acknowledgements, and grade changes leave traceable records.
4. **Guidance without side effects.** Simulations and effort recommendations help decisions but never mutate official grades.
5. **Institution-fit over generic features.** Behavior follows BITS College's single-institution academic structure and confirmed terminology.

## Accessibility & Inclusion

No specific accessibility target or known user-need requirements were confirmed during init. (Do not assume WCAG conformance beyond existing implementation.)
