---
name: taste-skill
description: Anti-Slop Frontend Framework — правила дизайна для AI-агентов, предотвращающие шаблонные LLM-интерфейсы
metadata:
  type: reference
---

# tasteskill: Anti-Slop Frontend Skill

Source: https://github.com/Leonxlnx/taste-skill

## Core Framework

The skill operates on three foundational concepts:

**Brief Inference First** - Before writing any code, read the design signals: page type, audience, vibe language, and existing brand assets. Output a one-line design read summarizing the direction, then proceed.

**Three Configuration Dials** - All output decisions flow from these values:
- `DESIGN_VARIANCE` (1-10): symmetry to asymmetry
- `MOTION_INTENSITY` (1-10): static to cinematic
- `VISUAL_DENSITY` (1-10): sparse to packed

Default to 8/6/4 unless the brief overrides them.

**Real Design Systems** - When the brief maps to an established system (Fluent UI, Carbon, Material Web, Polaris, etc.), install and use the official package. Do not recreate its CSS by hand.

## Critical Anti-Patterns (Hard Bans)

The skill explicitly forbids these signatures found in LLM-generated designs:

- **Em-dash (`—`) anywhere on the page** - This is the single most-violated tell. Zero usage in headlines, body, quotes, buttons, or captions.
- **Three equal feature cards** - Default lazy composition banned entirely.
- **Serif typography by default** - Discouraged unless the brief explicitly names serif or the aesthetic is genuinely editorial/luxury.
- **Warm beige+brass+oxblood palette for premium consumer** - This exact palette is AI's default reach for cookware/wellness briefs. Banned; rotate to different families.
- **Centered hero sections** - Avoided when `DESIGN_VARIANCE > 4`; use split-screen or asymmetric layouts instead.

## Mandatory Verification Checklist

Before shipping, verify:

- One accent color used consistently across all sections
- One corner-radius system applied uniformly
- Button text readable against backgrounds (WCAG AA 4.5:1 minimum)
- No CTA labels wrapping to multiple lines at desktop
- Hero fits initial viewport without scroll
- Navigation renders on single line at desktop
- Maximum one eyebrow per three sections
- No duplicate CTA intent labels on same page
- Real images (generated or sourced), never div-based fake screenshots
- Motion animations justified in one sentence each

## Technology Stack (Defaults)

- **Framework:** React/Next.js with Server Components by default
- **Styling:** Tailwind v4
- **Animation:** Motion (`motion/react`); GSAP+ScrollTrigger for scroll hijacks
- **Icons:** Phosphor, HugeIcons, Radix, or Tabler (never hand-rolled SVG paths)
- **Fonts:** `next/font` or self-hosted with `@font-face`

## Content Density Rules

Landing pages live on first impression, not full read:

- Section headlines max 8 words
- Sub-paragraphs max 25 words
- Quotes max 3 lines
- Long lists (5+ items) need different UI components (cards, tabs, carousels, marquees — not default `<ul>`)
- Spec sheets banned as dense tables; use 2-column card grids or grouped chunks instead

## Redesign Mode

Detect whether the task is greenfield, preserve-mode, or overhaul-mode. For redesigns:

1. Audit current state first (brand tokens, IA, existing patterns)
2. Document what works and what to retire
3. Apply modernization in priority order: typography -> spacing -> color -> motion -> structure
4. Never silently change URLs, nav labels, form field names, or legal copy

## Real-World Guardrails

- **Viewport stability:** Use `min-h-[100dvh]`, never `h-screen` (prevents iOS address-bar layout shift)
- **Reduced motion:** Every animation `MOTION_INTENSITY > 3` must honor `prefers-reduced-motion`
- **Dark mode:** Design for both light and dark from the start; test in both before shipping
- **Performance:** Animate only `transform` and `opacity`; use Motion's `useMotionValue` for continuous updates, not React state
- **Animation boundaries:** GSAP/Three.js in isolated `useEffect` components; never mix with Motion in the same tree

## What This Skill Explicitly Rejects

- Dashboards, admin panels, data tables (use official enterprise design systems)
- Multi-step wizards, code editors, native mobile UI
- Fake products built from styled divs
- Generic "AI purple" gradients, neon outer glows, pure `#000000` or `#ffffff`
- Stock placeholder names and avatars

The skill focuses narrowly on marketing-facing surfaces: landing pages, about pages, portfolios, and redesigns of those types.
