# The Mothers — Design System (`DESIGN.md`)

Captured from the incumbent implementation (`src/app/globals.css`). Use these tokens in all web UI components and pages. **Do not** replace inline hex colors inside HTML email templates (`src/lib/brevo.ts`, `emails-for-tech/`), as email clients require inline hex values.

## 1. Visual Identity ("Classical")

Warm, calm editorial aesthetic tailored to mothers: parchment background, espresso ink, deep burgundy accents, olive secondary accents, serif display headings, and readable serif body copy.

## 2. Color Tokens (`src/app/globals.css`)

| Role | Token | Value | Usage |
|---|---|---|---|
| Background (Canvas) | `--color-bg` | `#fdf8f2` | Page background |
| Surface | `--color-surface` | `#ecdcd0` | Elevated panels, tinted table headers, subtle blocks |
| Text (Primary) | `--color-text` | `#39292a` | Headings, body text, primary labels |
| Text (Muted) | `--color-text-muted` | `rgba(57, 41, 42, 0.7)` | Secondary descriptions, metadata |
| Text (Subtle) | `--color-text-subtle` | `rgba(57, 41, 42, 0.5)` | Placeholders, micro-labels |
| Accent (Primary) | `--color-accent` | `#7b1f2c` | Primary CTAs, links, active tabs, focus rings, sort arrows |
| Accent (Hover) | `--color-accent-hover` | `#5e1620` | Hover state for primary buttons and links |
| Accent (Secondary) | `--color-accent-2` | `#568b05` | Positive badges, member benefits, confirmation cues |
| Divider | `--color-divider` | `rgba(57, 41, 42, 0.16)` | Card borders, horizontal row dividers |

### Status Colors
| Status | Token | Value |
|---|---|---|
| Confirmed | `--color-status-confirmed` | `#e8f1e9` |
| Pending | `--color-status-pending` | `#fff3e4` |
| Cancelled | `--color-status-cancelled` | `#fbf1f1` |
| Past | `--color-status-past` | `#e9eaea` |

## 3. Typography

- **Headings (`--font-heading`):** `'Cormorant Garamond', Georgia, serif`
  - Uses `lining-nums tabular-nums` so numbers align cleanly.
  - Fluid scale via `clamp()`:
    - `h1`: `clamp(36px, 5.2vw, 56px)`, weight `400`
    - `h2`: `clamp(26px, 3.8vw, 38px)`, weight `600`
    - `h3`: `clamp(20px, 2.8vw, 26px)`, weight `600`
    - `h4`: `19px`, weight `600`
- **Body (`--font-body`):** `'Lora', Georgia, serif`, base `16px`, line-height `1.65`.

## 4. Spacing & Radius

- **Spacing:** `--space-1: 4px`, `--space-2: 8px`, `--space-3: 16px`, `--space-4: 24px`, `--space-6: 32px`, `--space-8: 48px`.
- **Radius:** `--radius-sm: 2px`, `--radius-md: 4px`, `--radius-lg: 8px`.

## 5. Accessibility Rules

- **Focus rings:** Visible burgundy outline (`2px solid var(--color-accent)` with `2px` offset) on `:focus-visible`. Inputs use `border-color: var(--color-accent)` and `box-shadow: 0 0 0 2px rgba(123, 31, 44, 0.25)`. Never add bare `outline: none` without a visible replacement.
- **Reduced motion:** Respect `@media (prefers-reduced-motion: reduce)` (configured globally in `globals.css`).
- **Action buttons:** Prefer `lucide-react` icons with `aria-label` + tooltip on repetitive table actions (`View`, `Edit`, `Delete`).

## 6. Data Table & Navigation Patterns (Admin)

- Use **underline tabs** (`2px solid var(--color-accent)`) with subtle count badges instead of heavy filled grey blocks.
- Apply soft tinted `<thead>` background (`rgba(236, 220, 208, 0.45)`) and horizontal-only dividers (`rgba(57, 41, 42, 0.12)`).
- Right-align numbers and currency with `font-variant-numeric: tabular-nums`.
- Use `--color-status-*` tokens for status pill chips.
- Format dates with abbreviated month names (e.g. `05 Oct 2026`).
- Accent active sort icons with `var(--color-accent)`.
- Tint selected rows subtly with `rgba(123, 31, 44, 0.05)` and style bulk actions as icon pill buttons.
