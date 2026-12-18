---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: []
---

## Scope

- Surface: the signed-out and signed-in BITS College grade workspace (`frontend/src/App.tsx`, `LoginPage.tsx`, and the three role dashboards).
- Mode: Operate.
- Audience: academic administrators, instructors, and students using a browser to move grades from entry to release to correction.
- Job: configure structure, maintain accurate gradebooks, release results, review corrections, and read released outcomes.
- Proof: role-appropriate records with visible state, a complete release gate, and an auditable correction trail.
- Constraints: React/Vite, FastAPI/SQLite, persisted light/dark preference, no invented brand assets or official grade thresholds.

## Direction contract

**THESIS:** An archival paper-and-ink record, not a consumer dashboard. Official sheets, ruled totals, and stamped states replace glass cards, gradients, and decorative blur. The category default this refuses is the friendlySaaS workspace with a violet hero and floating rounded cards.

**OWN-WORLD:** Warm paper ground, deep green administrative ink, hairline borders, terracotta danger marks, and ochre attention marks. Self-hosted Source Serif 4 carries document titles; Source Sans 3 carries work; tabular figures carry measurements. Square-ish corners, flat fills, real rules, and dense but readable structure.

**STORY:** The visitor understands where they are in the grade workflow, what still needs attention, what has been officially released, and what action they are allowed to take. Administrators scan setup completeness and the approval queue; instructors work a section ledger; students read released slips and private planning data.

**FIRST VIEWPORT:** A paper masthead with a green top rule holds the BITS College mark, account identity, and session actions. Directly below sits a compact document title in serif with a ruled separator, totals in one measured band, and the first work panel beginning above the fold. Primary actions are inline with the work they change.

**FORM:** Registrar's docket, position 3 of the grounded list. seed:9598952a4630e09a.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions

- No official BITS College grade thresholds, logo, or hosted deployment were supplied; keep the product's starter copy and avoid adding claims.
- Dark mode is a second lighting condition for the same paper system, not a separate neon identity.
- Responsive behavior is structural: tables scroll, columns collapse, and the masthead compacts without changing the world.
