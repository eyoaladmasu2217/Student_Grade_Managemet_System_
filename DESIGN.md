# BITS College gradebook — design system

The interface is a **registrar's docket**: archival paper, ruled ink, and stamped
status marks. It is one coherent system, not a stack of visual skins. Every screen
uses the same vocabulary so a user can move from setup to gradebook to results
without relearning the layout.

## Direction

- **Paper and ink, not glass.** Sheets are flat, square-cornered, and separated
  by hairline rules. No translucency, blur, glow, radial orbs, or gradients.
- **One accent.** Green marks institutional actions and progress. Clay, ochre,
  and red are reserved for status meaning, never decoration.
- **Serif for records, sans for work.** Source Serif 4 carries headings, grade
  stamps, and figures; Source Sans 3 carries controls, rules, and annotations.
  Both are self-hosted.
- **Low light is the same paper.** Dark mode re-inks the same docket under low
  light (`[data-theme="dark"]` in `styles/tokens.css`), rather than switching to
  a second neon identity.

## Structure

`frontend/src/styles.css` is the single import hub. Each imported file owns one
concern:

| File | Responsibility |
| --- | --- |
| `fonts.css` | Self-hosted font faces |
| `styles/tokens.css` | Palette, type, spacing, theme variants |
| `styles/base.css` | Reset, typography, focus, skip link |
| `styles/shell.css` | Masthead, notices, loading state, footer |
| `styles/components.css`, `styles/controls.css` | Buttons, fields, forms |
| `styles/dashboard.css`, `styles/workspace.css` | Page frame and panel sheets |
| `styles/signin.css` | Sign-in notice sheet |
| `styles/data.css` | Tables, lists, measurement strips |
| `styles/status.css` | Badges, grade stamps, feedback annotations |
| `styles/admin.css`, `styles/instructor.css` | Role-specific structure |
| `styles/refinements.css` | Cards, simulator, short-rule fixes |
| `styles/responsive.css` | Breakpoint behavior |

## Rules

- A heading speaks for itself. No eyebrow/kicker labels sit above it; if a label
  carries information, fold it into the heading or the nearby note.
- Icons are authored SVG or CSS marks with `aria-hidden="true"`. No glyph
  characters are used as icons.
- Figures use tabular numerals and align to the right in ledgers.
- Status is expressed by flat ink tabs with a color and a word, never shape or
  color alone.
- Controls are square-cornered, keyboard-visible, and meet WCAG AA contrast.
- Reduced-motion users get no entrance or transition animation.

## Verification

- `npm run typecheck`, `npm test`, and `npm run build` must pass.
- The impeccable detector is run after UI edits, on desktop and mobile.
- Themes are checked in both light and dark; layout is checked at 1440px and
  390px.
