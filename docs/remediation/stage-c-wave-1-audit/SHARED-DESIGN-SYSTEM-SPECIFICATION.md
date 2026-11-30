# Shared Design System & Token Specification (Workstream B)

**Approved Aesthetic Direction:** Premium enterprise ERP with **Emerald & Forest-Green** identity, neutral slate/stone supporting colors, restrained glassmorphism (`backdrop-blur-md` on sticky headers/modals only), responsive desktop-first efficiency, **Light & Dark themes**, **WCAG 2.1 AA contrast**, and **React Icons**.

## 1. Semantic CSS Custom Properties (`app/globals.css`)
Currently `app/globals.css` has **`0` dark-mode selectors** (`DEF-016`). Wave 1D introduces class-based `.dark` + `data-theme="dark"` tokens hydrated cleanly via cookie/inline script (zero FOUC):

| Token | Light (`:root`) | Dark (`.dark`) | WCAG Contrast vs. Ink |
|---|---|---|---|
| `--surface-canvas` | `#f6f7f5` | `#0b120f` | `>= 12:1` |
| `--surface-card` | `#ffffff` | `#131d18` | `>= 11:1` |
| `--surface-muted` | `#eef2ef` | `#1a2821` | `>= 8:1` |
| `--border-subtle` | `#dce3dd` | `#26382f` | UI `>= 3:1` |
| `--ink-primary` | `#14201a` | `#edf3ef` | AAA |
| `--ink-muted` | `#4d5c54` | `#9bb0a5` | AA (`>= 4.5:1`) |
| `--brand-emerald` | `#1f6f47` | `#34b374` | AA |
| `--brand-forest` | `#164630` | `#0e2f20` | Management Header |
| `--status-success` / `warning` / `danger` | `#12864b` / `#b45309` / `#c0342b` | `#34d399` / `#fbbf24` / `#f87171` | Always paired with icon + text |

## 2. Standardized `react-icons` Migration Adapter (`126` Files Verified)
- **Current Defect:** `package.json` installs `lucide-react` (`126` files importing it) and does **NOT** install `react-icons`.
- **Wave 1D Plan:** Install `react-icons`, create a single typed icon registry `components/ui/app-icon.tsx` wrapping `react-icons/hi2` (Heroicons v2 — crisp enterprise stroke geometry), migrate `components/navigation/nav-icons.tsx`, `components/layout/*`, and all `126` files systematically, then uninstall `lucide-react` and add an ESLint `no-restricted-imports` rule blocking `lucide-react` regressions!

## 3. Core Shared Primitives
- **`DataTable`:** Fix ESLint React Compiler warning (`DEF-019`) via stable TanStack Table memoization; enforce `tabular-nums` right-aligned numeric/currency columns, server-side pagination/sorting/filtering, loading skeletons, and empty states.
- **Forms & Dialogs:** `react-hook-form` + `zod`, sticky action footers, inline error messages (`aria-invalid` + `aria-describedby`), typed-reason confirmation modals for Approvals/Rejections/Voids/Overrides, and `sonner` toasts.
