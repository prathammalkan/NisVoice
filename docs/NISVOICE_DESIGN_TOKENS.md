# NisVoice Design Token Reference

NisVoice's visual language combines calm flat tonal separation, generous rounded geometry, tabular numeral hierarchy, and GPU-composited spring motion across light and dark modes (`src/app/globals.css`). All foreground/background pairs maintain >= 4.5:1 WCAG 2.2 AA contrast.

## 1. Tonal Surface Scale

| Token | Light Mode | Dark Mode | Role |
| :--- | :--- | :--- | :--- |
| `--nv-canvas` | `#F2F4F8` | `#0B0D11` | Base app canvas behind all tabs & reading pages |
| `--nv-surface-1` | `#FFFFFF` | `#14171E` | Primary flat tonal cards, `FlatListGroup` containers, bottom nav |
| `--nv-surface-2` | `#E8ECF3` | `#1D212B` | Secondary controls, tonal inputs (`.nv-input`), keypad keys on sheet |
| `--nv-surface-3` | `#DCE2ED` | `#252A36` | Hover/pressed tonal shift on secondary buttons and icon buttons |
| `--nv-sheet-bg` | `#FFFFFF` | `#1A1E27` | Elevated modal & bottom sheet surface |
| `--nv-ink` | `#111318` | `#F4F6FA` | Primary body text, headings, and hero numerals |
| `--nv-muted` | `#525A66` | `#9BA3B2` | Quiet secondary metadata, helper copy, and inactive labels |
| `--nv-divider` | `rgba(17, 19, 24, 0.06)` | `rgba(255, 255, 255, 0.07)` | Internal `FlatListRow` hairline separator (card boxes have 0px border) |

## 2. Accent & Semantic Palette (`#1648F5` Family)

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--nv-accent` | `#1648F5` | `#2554EB` | Single primary action per screen |
| `--nv-accent-strong` | `#1139CC` | `#3764F6` | Primary button hover shift |
| `--nv-accent-ink` | `#123CD4` | `#89AAFF` | Accent text/icons on canvas, sheets, or `--nv-accent-soft` |
| `--nv-accent-soft` | `#E7EDFE` | `rgba(77, 120, 255, 0.16)` | Active tab pill, active chips, focused circular mic |
| `--nv-accent-soft-2` | `#D8E2FD` | `rgba(77, 120, 255, 0.25)` | Pressed/hover tint on accent-soft surfaces |
| `--nv-success` / `-soft` | `#116932` / `rgba(21,128,61,0.11)` | `#4ADE80` / `rgba(74,222,128,0.15)` | Income, settled status, active verification |
| `--nv-warning` / `-soft` | `#8F5200` / `rgba(217,119,6,0.12)` | `#FBBF24` / `rgba(251,191,36,0.16)` | Trial Alerts, demo mode notice, plaintext export warning |
| `--nv-danger` / `-soft` | `#C81E1E` / `rgba(200,30,30,0.10)` | `#F87171` / `rgba(248,113,113,0.15)` | Overdue states, active stop-mic, destructive links |

## 3. Corner Radius Scale

| Tier | Token / Value | Components |
| :--- | :--- | :--- |
| Small | `--nv-radius-sm` (`14px`) | `.nv-input`, small square icon tiles, tag chips |
| Medium | `--nv-radius-md` (`22px`) | `TonalCard`, `FlatListGroup`, `UndoToast`, banners (`20px`–`22px`), `NumericKeypad` keys (`20px`) |
| Large / Pill | `--nv-radius-lg` (`28px`) / `9999px` | Bottom sheets (`rounded-t-[28px]`), Composer frame, Primary/Secondary/Tertiary buttons, `SegmentedControl`, Bottom Nav pill |

## 4. Button Tier System

- **`.nv-btn-primary`**: Solid cobalt `--nv-accent` capsule (`min-height: 46px`, white `#FFFFFF` text). Reserved for the **one** primary action on a screen or sheet.
- **`.nv-btn-secondary`**: Flat neutral tonal capsule (`--nv-surface-2`, `min-height: 44px`). Used for supporting actions (`+ New`, `Copy`, `Pin`, `Settle`, `Import`).
- **`.nv-btn-tertiary`**: Transparent borderless pill (`min-height: 44px`, muted/semantic ink, subtle `--nv-surface-2` hover). Used for subordinate actions (`Delete`, `Clear Search`, `Back to Capture`, `Examples`, `Try a Demo Instead`).
- **`.nv-icon-btn`**: Borderless `44px × 44px` tonal circle (`--nv-surface-2`) for Settings gear, Close, Edit, and row utility icons.

## 5. Typography Scale

| Role | Font Family | Styling |
| :--- | :--- | :--- |
| Screen Titles & Headers | `Bricolage Grotesque` (`.font-display`) | `22px`–`24px`, semibold/bold, `-0.02em` tracking |
| Hero Numerals (Money, Quick Amount) | `IBM Plex Mono` (`.font-mono-num`, `.nv-num-hero`) | `36px`–`48px` (`computeAmountDisplayFontClass`), `tabular-nums`, `-0.03em` tracking |
| Metric & List Numerals | `IBM Plex Mono` (`.font-mono-num`) | `14px`–`22px`, semibold/bold, `tabular-nums` |
| Body & Row Titles | `DM Sans` | `14px`–`15px`, semibold/regular |
| Section Headers | `DM Sans` (`.nv-label-quiet`) | `11px`, uppercase, `0.05em` tracking, `--nv-muted` |
| Metadata & Subtitles | `DM Sans` (`.nv-meta-quiet`) | `12px`, regular, `--nv-muted` |

## 6. Motion Curves & Accessibility Rules

- **Interactive Press Curve (`--nv-spring-press`)**: `cubic-bezier(0.22, 1, 0.36, 1)` (`260ms`) — `.nv-press` scales active controls to `0.97` with opacity `0.85` (transform/opacity only).
- **Sheet Entrance Curve (`--nv-spring-sheet`)**: `cubic-bezier(0.22, 1.18, 0.36, 1)` (`320ms`) — `.nv-sheet-enter` slides up with slight spring settle.
- **Segmented Pill / Bottom Nav Track**: `300ms cubic-bezier(0.22, 1.18, 0.36, 1)` via `transform: translateX(...)`.
- **Numeral Spring (`AnimatedAmount`)**: Semi-implicit Euler spring (`stiffness = 240`, `damping = 26`) via `requestAnimationFrame`.
- **`prefers-reduced-motion: reduce`**: Disables/collapses CSS animations & transitions (`0.001ms`) and snaps `AnimatedAmount` immediately to its target value.
- **`forced-colors: active`**: Restores explicit `1px solid ButtonBorder` / `CanvasText` focus outlines on buttons, cards, and inputs.
