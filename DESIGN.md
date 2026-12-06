---
version: alpha
name: Prism Maker desk
system: raycast (chrome structure) + tasteskill app style data-terminal (tokens). Display and body face replaced because Inter is banned.
description: |
  A live trading desk for one autonomous market maker. Near-black neutral grounds, cards darker than the page, one 1px accent line for every selection, figures in tabular digits, and colour only on data: YES is the accent blue and filled, NO is outlined grey, refusals and vetoes are the only red, pulls and widens the only amber. The product's own object leads: the quote ruler, a 0 to 1 axis where the agent estimate, the pool price, the model and the second venue sit, with the bid and ask band between them.

colors:
  ground: "#171719"
  surface: "#131217"
  raised: "#212023"
  border: "#222224"
  rule: "#1b1a1f"
  control: "#3a3a3e"
  text: "#ffffff"
  text-2: "#bdbdc0"
  muted: "#8a8c92"
  accent: "#4a8ad6"
  accent-ink: "#7fb0ec"
  positive: "#44a282"
  negative: "#e5566f"
  warning: "#d9a441"
  pill-positive-bg: "#1b2828"
  pill-positive-ink: "#5fc39c"
  pill-negative-bg: "#2c1a20"
  pill-negative-ink: "#e5566f"
  pill-warning-bg: "#2a2416"
  pill-warning-ink: "#d9a441"
  pill-neutral-bg: "#212023"
  pill-neutral-ink: "#bdbdc0"

data-roles:
  yes: "{colors.accent} filled marker, filled bar"
  no: "{colors.text-2} outlined marker, hollow bar"
  agent: "{colors.text} 2px line, white tick"
  pool: "{colors.accent} 2px stepped line"
  second-venue: "{colors.muted} dashed line"
  spread-band: "{colors.accent} at 18% alpha, flat"
  refusal-veto: "{colors.negative}"
  pull-widen: "{colors.warning}"
  fill-quote-news: "{colors.text-2}"

typography:
  family: '"Public Sans", system-ui, sans-serif'
  ids: '"IBM Plex Mono", ui-monospace, monospace (hashes, transaction ids, topic ids only)'
  title: 28px / 1.15 / 600 / -0.01em
  section: 16px / 1.3 / 600
  kpi: 20px / 1.1 / 500, tabular-nums
  figure-lg: 32px / 1 / 500, tabular-nums (the quote prices only)
  body: 13px / 1.5 / 400
  small: 12px / 1.4 / 400
  numerals: font-variant-numeric tabular-nums on every number that updates
  rules: sentence case, no tracked capitals, no eyebrow labels

rounded:
  card: 6px
  control: 999px
  chip: 4px

spacing:
  gap: 24px
  pad: 32px
  tight: 8px
  row: 42px
  control-height: 34px
  rail: 50px

motion:
  duration-ui: 200ms
  duration-data: 600ms
  easing: cubic-bezier(0.22, 1, 0.36, 1)
  rule: transform and opacity only. Markers glide to new values when the 20s refresh lands, new tape rows settle in once, the live dot breathes once per 2.4s. Every move is disabled under prefers-reduced-motion. First paint is static.
---

# Prism Maker desk

## Direction

A monitoring screen read in a long session: the page is the market maker's own desk, public and live. Dark neutral ground with cards one step darker, hairline edges, tabular digits that stack. Selection is one 1px accent line exactly as wide as its label (tabs, filters, rail). Colour sits on data only, under 3% of the pixels.

## The one element only this product has

The quote ruler. A 0 to 1 axis. The bid to ask band is a flat accent field. The agent estimate is a white tick above the axis, the pool mid a blue tick below it, the model probability and the second venue's odds grey ticks, each with its value. When the 20s refresh lands the ticks glide to their new places. It shows in one glance where the agent sits against the pool and against Prism Market.

## Screen structure (desktop 1440)

- Icon rail 50px: mark, five section anchors with tooltips. Phone: bottom bar of five labelled items.
- Main column: title row (noun title, latest decision as the finding, state chip, freshness), quote ruler with two-sided board (YES and NO bid, ask, mirrored depth bars), estimate build (model, venue gap, paid news, result), price history with decision marks aligned by time, markets table, paid news, limits with sigma scale, evidence.
- Right rail 360px, sticky: the decision tape read from HCS, filter chips with the 1px accent line, rows expand to the risk desk rationale and the HashScan link.
- Phone: one column, tape follows the quote.

## Components

- Card: {colors.surface} on {colors.ground}, 1px {colors.border}, radius 6px, no shadow at rest.
- Chip (status): 20px tall, pale tint with dark ink of one hue, beside a value only.
- Tab and filter: text only, active is a 1px {colors.accent} line under the label.
- Button: 34px, one filled primary per screen (white fill, black text, pill), secondary is a 1px {colors.control} outline.
- Table: 12px muted sentence-case headers, 1px {colors.rule} row rules, numbers right aligned, tabular figures, row hover step to {colors.raised}.
- Tape row: time, kind chip, reason clamped to two lines, risk verdict, HashScan link. Expand shows the rationale text and the sha256 of the ruling.

## Refusals

No gradients, glows, glass, shadows at rest, icon tiles, KPI sparklines, emoji, eyebrow labels, index numbering, rainbow charts, cream and terracotta, violet or indigo, Inter, Roboto, Arial, system-ui as the lead face. No invented numbers: every figure is read from /api/state. Money and probabilities carry their unit.

## Sources of structure

Raycast for the hairline chrome on near-black. Hyperliquid and Polymarket market pages for the two-sided price board and depth. Stripe event log for the row that carries its reason and its proof link. References and measured values live in web/design-research/REFS.md.
