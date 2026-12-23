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

**THESIS:** A flat color-field grade console built from oversized lowercase type and live tiles, not a paper registrar's docket and not a rounded glass SaaS dashboard. The category default it refuses is the warm-cream serif "official record" with a stack of soft cards and decorative chrome.

**OWN-WORLD:** Carbon ground with porcelain ink under low light; daylight is the same geometry re-lit on porcelain. Flat cyan owns live state, with cobalt, lime, magenta, and amber used as full tile fields for roles and status. Manrope variable (self-hosted) sets giant light lowercase headings and tabular numerals. Square corners, zero gradients, zero blur, hairline gutters, and dense measured columns.

**STORY:** The visitor sees where they are in the grade workflow, what needs action now, what has been officially released, and which control is theirs to use. Administrators scan setup completeness and the approval queue; instructors work a section ledger and release gate; students read released slips and run private planning simulations.

**FIRST VIEWPORT:** A compact carbon masthead with a cyan BITS tile, account identity, and theme/account actions above a giant lowercase page word cropped at the right edge. Directly below sits a connected workflow line and a band of flat live tiles showing real counts, each tilting on press and flipping to reveal detail. The first work panel starts above the fold with filters and inline actions.

**FORM:** Flat typographic live-tile console, position 4 of the grounded list. seed:c60f2161d5aae1f1.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions

- No official BITS College grade thresholds, logo, or hosted deployment were supplied; keep the product's starter copy and avoid adding claims.
- Daylight and low light are two lighting conditions of the same tile system, not separate identities.
- Responsive behavior is structural: tiles reflow, tables scroll, and the rail compacts without changing the world.
