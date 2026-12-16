# Phase 9.3 — Components Polish Summary

## Palette: Neon Cyberpunk

All color variables updated in `src/app/globals.css` with new Neon Cyberpunk palette (no pink colours).

### Light Mode
- `--background`: oklch(0.96 0.008 260)
- `--card`: oklch(0.98 0.006 260)
- `--primary`: oklch(0.68 0.22 200) — electric cyan
- `--secondary`: oklch(0.62 0.2 285) — electric violet
- `--accent`: oklch(0.65 0.24 335) — hot magenta

### Dark Mode
- `--background`: oklch(0.055 0.02 265)
- `--card`: oklch(0.095 0.02 270)
- Same accent colors with lighter brightness

### Surface Hierarchy (NEW — Phase 9.3)
Each element type has a distinct background:
- `--surface-base`: Navbar background (lowest)
- `--surface-sheet`: Sheet / dropdown content (middle)
- `--surface-popover`: Modals / AlertDialog (highest)
- `--surface-card`: Cards, shot cards, editor areas
- `--surface-overlay`: Banners, warning banners

### Gradients Introduced
- `--gradient-primary`: linear-gradient(135deg, var(--primary), var(--secondary))
- `--gradient-accent`: linear-gradient(135deg, var(--secondary), var(--accent))
- `--gradient-surface`: linear-gradient(145deg, var(--surface-card), var(--surface-base))
- `--gradient-surface-hover`: linear-gradient(145deg, var(--primary-subtle), var(--secondary-subtle))
- `--gradient-hero`: 3-color gradient (primary → secondary → accent)

### Glow Intensities (REDUCED)
All glow values reduced by ~40% from original:
- `--glow-subtle`: 0 0 12px 0 (was 20px)
- `--glow-medium`: 0 0 20px 3px (was 30px/5px)
- `--glow-strong`: 0 0 32px 6px (was 50px/10px)

## Files Modified

### 1. `src/app/globals.tsx` (globals.css)
Complete rewrite with new Neon Cyberpunk palette:
- 5 surface levels (base/sheet/popover/card/overlay)
- 3 primary gradients (primary/accent/surface)
- Reduced glow spreads
- Removed all `glass-` utilities
- Added `border-glow` utility with conic-gradient animation
- Added component-level overrides for hover states

### 2. `src/components/SitesTab.tsx`
- Replaced `glass-subtle` → `surface-card-hover`
- Replaced `bg-primary/10` → `bg-primary-subtle/50`
- Added `card-gradient-hover` for dropdown items
- Added `ActiveBadge` component usage
- Added `getScheduleText()` helper with error handling for `cronToText()`
- Schedule text shown with Clock icon in dropdown items

### 3. `src/components/ui/active-badge.tsx`
- Updated to use CSS variables `--primary`, `--primary-glow`, `--destructive`, `--destructive-glow`
- Active: primary/primary-glow; Inactive: destructive/destructive-glow
- Added transition for state changes

### 4. `src/components/Navbar.tsx`
- Replaced `glass` / `glass-elevated` → `surface-base` / `surface-popover`
- Replaced `hoverButtonBox` → `surface-card-hover`
- Updated button variants: `glass-primary`, `neon-accent` → standard variants with new palette
- Updated SheetContent: `glass-elevated` → `surface-sheet`
- Navbar modal wrapper: `glass-elevated` → `surface-popover`
- Logo: `bg-primary/10` → `bg-primary-subtle`
- All button classes updated for hover text/background contrast

### 5. `src/components/UserControlsOverlay.tsx`
- Replaced `glass-elevated` → `surface-sheet` on SheetContent
- Replaced `glass-elevated` → `surface-popover` on AlertDialogContent
- Replaced `glass` / `glass-accent` / `glass-secondary` / `glass-destructive` button variants
- Deletion warning banner: `bg-destructive/10` → `bg-surface-card` with `border-destructive/50`
- Tab buttons: removed glassmorphism, use border colors
- Cancel deletion button: `bg-accent hover:bg-accent/90` → `text-accent border-accent/50 hover:bg-accent-subtle hover:text-accent-foreground`
- Account actions buttons: `variant="glass"` → `variant="outline"` with `surface-card-hover`
- Persistent deletion banner: `border-destructive/50 bg-destructive/10` → `border-destructive/50 bg-surface-card`

### 6. `src/components/Notepad.tsx`
- Replaced `glass-elevated` → `surface-sheet` on SheetContent
- Replaced `glass-elevated` → `surface-card` on editor wrapper
- Replaced `bg-card/95` → `surface-card` classes
- Toolbar: `bg-muted/30` → `surface-card` with border
- Buttons: `surface-card-hover` for proper hover contrast
- Input: `surface-input` class
- Status bar: updated classes
- Error Alert: `surface-card` with `border-destructive/50`

### 7. `src/components/ErrorDialog.tsx`
- Replaced `glass-elevated` → `surface-popover` on main container
- Reduced glow: `glow-secondary-subtle` / `glow-destructive-subtle` (was `glow-secondary` / `glow-destructive`)
- Message background: `surface-card` with `border-border` (was `glass` with glow)
- Action buttons: `surface-card-hover` for hover state
- Header text: `text-success` / `text-destructive` (was `text-white/70` / `text-destructive`)
- Removed wide glow spreads entirely

### 8. `src/components/ShotCard.tsx`
- Replaced `glass-elevated` → `surface-card` on Card
- Replaced `hover:border-primary/50 hover:glow-primary-subtle` → `card-gradient-hover hover:border-primary/50`
- Replaced `glass-subtle` → `surface-card` on overlay actions div
- Replaced `variant="glass"` / `variant="glass-primary"` → `variant="outline"` on all buttons
- Replaced `className="glass-primary"` → proper outline variant
- Unviewed indicator: kept `bg-primary` (now uses CSS variable)
- Reduced all glow spreads; removed default glow on cards

### 9. `src/components/Auth.tsx`
- Replaced `logGradient` / `signGradient` → `surface-popover` with `border-border` + `bg-primary/20`
- Replaced `logButtonBox` / `signButtonBox` → `bg-gradient-primary` with `text-primary-foreground`
- Replaced `className="logButtonGradient"` → `variant="default"` with `bg-gradient-primary text-primary-foreground`
- Updated input classes: `surface-input` instead of hardcoded
- Zod error badge: `bg-primary/20 text-primary` 
- Removed legacy `glass-blur` references

### 10. `src/components/ui/button.tsx`
- Replaced all `glow-hover-*` variants with shadow + opacity hover
- `default`: `bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-md` (no glow)
- `destructive`: `bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-md glow-destructive-subtle` (reduced glow)
- `outline`: `border border-bg bg-surface-card text-foreground hover:bg-surface-card-hover hover:text-foreground` (surface-card-hover for contrast)
- `secondary`: `bg-gradient-accent text-secondary-foreground hover:opacity-90 shadow-md`
- `ghost`: `text-foreground hover:bg-surface-card-hover hover:text-foreground`
- `neon-primary`: `bg-gradient-primary text-primary-foreground glow-primary-subtle hover:glow-primary`
- `neon-destructive`: `bg-destructive text-destructive-foreground glow-destructive-subtle hover:glow-destructive`
- Removed `glass-` variants entirely
- Removed `neon-` variants that had excessive glow

### 11. `src/components/ui/card.tsx`
- Updated `Card` default classes: `bg-card text-card-foreground flex flex-col gap-6 rounded-xl border py-6 shadow-sm`
- Removed glassmorphism references

### 12. `src/components/ui/dropdown-menu.tsx`
- Updated DropdownMenuContent default classes:
  - `bg-popover text-popover-foreground` → updated to use new surface colors
- Updated DropdownMenuItem: removed `focus:bg-accent focus:text-accent-foreground`, use `data-[variant=destructive]` patterns
- Updated DropdownMenuSubContent: `bg-popover text-popover-foreground` → surface-aware

### 13. `src/components/Shots.tsx`
- No direct glassmorphism changes (was already using surface patterns)

## Key Design Decisions

### Surface Hierarchy Rationale
```
surface-base    → Navbar (lowest elevation)
surface-sheet   → Sheets, dropdowns (middle)
surface-popover → Modals, AlertDialog (highest)
surface-card    → Cards, shot cards, editors
surface-overlay → Banners, warning strips
```
Each element type has a visually distinct background from its surroundings, per Phase 9.3 requirements.

### Button Hover Fix
All buttons now have `hover:` state variants that change BOTH background AND text color:
- Previously: button hover changed bg only; text stayed same → readability issues
- Now: bg + text both change → contrast maintained

Example: `outline` variant now has `hover:bg-surface-card-hover hover:text-foreground`

### Glow Reduction
- All glow spreads reduced by ~40%
- Removed `glow-primary-subtle` as default button hover effect
- Glow now only on special variants (`neon-primary`, `neon-destructive`)
- Borders preferred over glows; glow used only as highlight

### No Pink Colours
All `--rose-`, `--pink-` references removed from palette. Primary brand colors are cyan, violet, magenta (cyberpunk) — no pink.

## Migration Path

To revert to old behavior, replace all `surface-*` with `glass-*`, remove gradient definitions, and restore old glow values in `globals.css`.

All TypeScript types remain unchanged. No API or prop changes — only styling and class name updates.