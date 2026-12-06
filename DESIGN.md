# Notify — Design System & Motion Blueprint (`DESIGN.md`)

> Single source of truth for visual atmosphere, typography, color tokens, elevation, component ergonomics, and motion physics across the **Notify** Windows desktop application.

---

## 1. Visual Identity & Atmosphere

- **Design Archetype:** Tactile Dark Studio meets Apple iCloud Drive clarity — calm, low-glare, student & researcher focused, zero visual clutter, zero promotional banners.
- **Depth Strategy:** Layered matte surfaces (`--bg-canvas` → `--bg-surface` → `--bg-elevated`) paired with soft translucent acrylic/glass floating toolbars (`--bg-glass` + `backdrop-filter: blur(20px) saturate(160%)`), crisp 1px hairline borders (`--border-subtle`), and a subtle 2% tactile matte grain over gentle ambient radial lighting.
- **Anti-Patterns (Strictly Forbidden):**
  - Generic neon rainbow gradients or harsh `#000000` default backgrounds (reserved strictly for the opt-in OLED Black theme).
  - Mixing multiple unrelated UI fonts or inconsistent text sizes.
  - Display-only / dead buttons, placeholder alerts, or unrequested paywall badges.
  - Abrupt un-animated popups or laggy `width`/`height` layout transitions on heavy grids or PDF canvases.

---

## 2. Uniform Typography

Only **two** self-hosted variable font families bundled offline (zero CDN fetches):

| Role | Font Family | Usage |
| :--- | :--- | :--- |
| **Primary UI & Content** | `Plus Jakarta Sans Variable` | All chrome, titles, breadcrumbs, folders, notebook covers, menus, settings, tooltips |
| **Technical & Numeric** | `JetBrains Mono Variable` | Keyboard shortcut badges, LaTeX source editor, hex color codes |

- **Tabular Numerals:** `font-variant-numeric: tabular-nums` is enforced on all page counters (`42 / 278`), zoom percentages (`125%`), ruler/protractor readouts (`45.0° • 14.2 cm`), file sizes, and Pomodoro timers.
- **Strict 7-Step Scale:** `11px` (micro), `12px` (caption), `13px` (body-sm), `14px` (body), `16px` (title-sm), `20px` (title), `26px` (display).

---

## 3. Theme & Accent Architecture

### Four Full-App Themes (`data-theme`)
1. **`dark-studio` (Default):** `#111114` canvas, `#18181D` surface, `#202027` elevated, soft lavender/blue ambient bloom.
2. **`light-paper`:** `#F6F6F3` warm paper canvas, `#FFFFFF` cards, soft slate ink `#18181B`.
3. **`warm-sepia`:** `#F2EBE0` eye-care canvas, `#FAF5EC` cards, deep cocoa ink `#2D2217`.
4. **`oled-black`:** `#000000` true black canvas, `#0B0B0E` elevated surfaces, zero ambient glow.

### Eight Customizable Accents (`data-accent`)
`lavender` (`#C4A7F7` — default, echoing Noteastic's iconic active tool highlight), `sky` (`#60A5FA`), `mint` (`#34D399`), `coral` (`#FB7185`), `amber` (`#FBBF24`), `indigo` (`#818CF8`), `emerald` (`#10B981`), `silver` (`#E4E4E7`).

---

## 4. Signature Tactile Components

- **Folders:** Rounded folder silhouette with top-left tab, subtle inner shadow, and crisp white paper sheets peeking out from the top edge. Hovering smoothly tilts the front flap open and raises the paper peek by `3px`.
- **Notebooks & PDFs:** Toggleable between **Live PDF Page-1 Thumbnail** and **7 Tactile Book Covers** (Kraft, Leather, Linen, Matte, Pastel, Minimal Grid, Gradient) with contrasting spine strip, centered white label plate, reading progress bar, and crisp hover elevation.
- **Floating Editor Toolbar:** Centered translucent dark pill with `motion` shared-element `layoutId` highlight gliding between tools. Clicking an already-active tool (or pressing its shortcut twice) pops a spring-anchored configuration flyout.
- **Windows 11 Chrome:** Frameless window with integrated drag region, optional Mica backdrop, and crisp Windows-native Min / Max / Close / Fullscreen controls.

---

## 5. Motion & Interaction Physics

- **`SPRING_SNAPPY`:** `{ type: "spring", stiffness: 520, damping: 36, mass: 0.8 }` — active tool pill glide, toggle switches, swatch selection.
- **`SPRING_GENTLE`:** `{ type: "spring", stiffness: 320, damping: 30, mass: 0.9 }` — drawers, toolbar docking, Library ↔ Document transitions.
- **`EASE_OUT_EXPO`:** `[0.16, 1, 0.3, 1]` (`180–240ms`) — glassmorphic popovers, context menus, modals, directional folder navigation.
- **Stagger Cap:** Library grids stagger `18ms` per card, capped at `180ms` total.
- **GPU-Only Rule:** Animate only `transform`, `opacity`, and `clip-path`.
- **Accessibility:** Respects `prefers-reduced-motion` via `<MotionConfig reducedMotion="user">` plus an explicit Settings toggle.
