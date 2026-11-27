# DESIGN.md — Cajathon / Fintech Tech-Minimalist Web App System

## 1. Design Philosophy
A high-contrast, precision-engineered interface language merging **developer-tool minimalism** with **institutional fintech clarity**. Every pixel is structured around clear 1px grid boundaries, tabular data legibility, and high-signal crimson accents reserved strictly for primary actions, active states, and key metrics.

---

## 2. Color Tokens (Dark & Light Themes)

### Brand & Semantic Accents (Shared)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--brand-primary` | `#E1251B` | Primary CTAs, active timeline nodes, highlight badges |
| `--brand-primary-hover` | `#C41E15` | Hover/pressed state for primary buttons |
| `--brand-subtle` | `rgba(225, 37, 27, 0.12)` | Tinted badges, active sidebar pill backgrounds |
| `--accent-gold` | `#F5A623` | 1st-place trophies, top-tier status indicators |
| `--status-success` | `#10B981` | Validated submissions, positive deltas |
| `--status-warning` | `#F59E0B` | Pending reviews, approaching deadlines |

### Dark Theme (Default — "Obsidian Terminal")
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#08080A` | Main application shell / viewport background |
| `--bg-surface-1` | `#111114` | Cards, data tables, sidebar navigation |
| `--bg-surface-2` | `#18181C` | Elevated modals, dropdowns, hover rows |
| `--bg-inverted` | `#F8F8FA` | High-contrast preview containers / light embeds |
| `--border-hairline` | `#242429` | 1px structural dividers, card outlines, table gridlines |
| `--border-strong` | `#383842` | Active input borders, focus rings |
| `--text-primary` | `#FFFFFF` | Headings, primary data values, active labels |
| `--text-secondary` | `#A1A1AA` | Body copy, descriptions, secondary metadata |
| `--text-muted` | `#63636E` | Placeholders, disabled labels, wireframe strokes |

### Light Theme ("Editorial Paper")
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F7F7F8` | Main application shell / viewport background |
| `--bg-surface-1` | `#FFFFFF` | Cards, data tables, sidebar navigation |
| `--bg-surface-2` | `#EFEFF2` | Table headers, hover rows, secondary containers |
| `--bg-inverted` | `#0D0D10` | High-contrast callout banners & dark preview cards |
| `--border-hairline` | `#E2E2E7` | 1px structural dividers, card outlines |
| `--border-strong` | `#C4C4CE` | Input borders, interactive controls |
| `--text-primary` | `#0D0D10` | Headings, primary data values |
| `--text-secondary` | `#52525B` | Body copy, descriptions |
| `--text-muted` | `#8E8E9A` | Placeholders, disabled labels, wireframe strokes |

---

## 3. Typography

- **Primary UI & Display:** `Plus Jakarta Sans` or `Inter` (fallbacks: `-apple-system, sans-serif`)
- **Monospace / Technical:** `JetBrains Mono` (for IDs, timestamps, step counters `01`, code snippets, and metric tags)

### Type Scale
| Role | Desktop Size / Line Height | Mobile Size / Line Height | Weight | Tracking |
| :--- | :--- | :--- | :--- | :--- |
| **Display Hero** | `48px / 52px` | `32px / 36px` | `700` | `-0.03em` |
| **Page Title (H1)** | `28px / 34px` | `22px / 28px` | `700` | `-0.02em` |
| **Section Header (H2)** | `20px / 26px` | `18px / 24px` | `600` | `-0.015em` |
| **Card Title (H3)** | `16px / 22px` | `15px / 20px` | `600` | `-0.01em` |
| **Body Default** | `14px / 21px` | `14px / 20px` | `400` | `0em` |
| **KPI / Metric Value** | `32px / 36px` | `24px / 28px` | `700` | `-0.02em` (`tabular-nums`) |
| **Micro / Mono Tag** | `11px / 14px` | `11px / 14px` | `500` | `+0.06em` (`UPPERCASE`) |

**Signature Editorial Treatment:**
Wrap key phrases in inline solid crimson highlight blocks (`background: var(--brand-primary); color: #FFFFFF; padding: 2px 8px; border-radius: 2px;`) for hero titles and major announcements.

---

## 4. Graphic Elements & Iconography

1. **Architectural Wireframe Motifs:**
   - 1px vector line-art illustrations (`opacity: 0.18`) depicting local landmarks/skylines used strictly as bottom-anchored horizon dividers in headers or full-bleed promotional banners.
2. **Isometric Ecosystem Illustrations:**
   - Clean, flat-shaded isometric vector tiles (`#E1251B`, `#FFFFFF`, `#18181C`, `#F5A623`) with subtle elevation shadows to visualize system architecture, workflows, or multi-track tracks.
3. **Icons:**
   - `1.5px` stroke-weight geometric outline icons (Lucide / Geist Icon set).
   - Standard sizes: `16px` (inline/buttons), `20px` (navigation), `24px` (feature card headers).
4. **Border Radius Discipline:**
   - Sharp, architectural corners: `4px` for buttons, inputs, and badges; `6px` for cards and modals; `0px` for full-bleed structural grid sections.

---

## 5. Web App Component Architecture

### A. Navigation Shell
- **Desktop (`>= 1024px`):**
  - **Left Rail Sidebar (`240px` fixed, collapsible to `64px`):** Contains brand lockup (`Logo × Sub-brand`), primary workspace links, and bottom user/theme switcher. Bordered on the right by `1px solid var(--border-hairline)`.
  - **Top Utility Bar (`56px` height):** Breadcrumbs on the left; global search (`⌘K`), status pill, and primary crimson CTA on the right.
- **Mobile (`< 768px`):**
  - **Top Header (`52px`):** Compact logo + hamburger/drawer trigger + single primary action button.
  - **Bottom Tab Bar (`60px`):** Max 4 core destinations with `20px` icons and `10px` labels, anchored with `1px solid var(--border-hairline)` top border.

### B. Interactive Bento & Accordion Cards
- **Desktop:** Horizontal expandable card strips (1 active expanded card at `50%` width showing full details + CTA; adjacent collapsed cards at `16.6%` width displaying vertical rotated titles and index numbers `01`, `02`, `03`).
- **Mobile:** Converts into a vertical stacked accordion list where only one card expands at a time (`100%` width).

### C. Linear Progress Stepper (Timeline)
- **Desktop:** Horizontal 5-to-6 node track connected by a `1px` line. Completed/active nodes glow in `--brand-primary` with monospaced date labels below.
- **Mobile:** Vertical left-aligned rail timeline with `12px` nodes and right-hand event cards.

### D. KPI & Metric Cards
- Structured in a `1px`-bordered grid (`gap: 1px` on a border-colored wrapper for seamless hairline grid lines).
- Displays a micro mono label at top-left, trophy/status icon at top-right, and large `tabular-nums` metric at bottom-left.

### E. High-Contrast Interactive Forms & Modals
- Embedded multi-step forms or submission panels use `--bg-inverted` (e.g., crisp light card surface inside Dark Mode) to create unmistakable focal separation for user input tasks, paired with `4px`-radius solid red submit buttons.

---

## 6. Responsive Layout Grid & Breakpoints

| Breakpoint | Viewport | Grid Columns | Container Max-Width | Outer Margin |
| :--- | :--- | :--- | :--- | :--- |
| **Mobile** | `< 768px` | `4 columns` (`12px` gutter) | `100%` | `16px` |
| **Tablet** | `768px – 1023px` | `8 columns` (`16px` gutter) | `100%` | `24px` |
| **Desktop** | `1024px – 1439px` | `12 columns` (`20px` gutter) | `1280px` | `32px` |
| **Wide** | `>= 1440px` | `12 columns` (`24px` gutter) | `1400px` | Auto-centered |

### Responsive Adaptation Rules
1. **Tables → Card Lists:** Data tables with >4 columns collapse on mobile into stacked `1px`-bordered summary cards with key-value rows.
2. **Split Panes → Drawers:** Master-detail views (e.g., challenge list + detail view) display side-by-side (`40% / 60%`) on desktop and open as full-height slide-over sheets on mobile.
3. **Touch Targets:** All interactive buttons, accordion headers, and table row actions enforce a minimum `44px × 44px` tap area on touch viewports.