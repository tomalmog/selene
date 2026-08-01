# Selene style guide — "YC clean"

Derived from a 13-site sweep of the newest YC batches (moss.dev, getprescience.com,
illumelabs.ai, cova.care, askshepherd.ai, litmushiring.com, palettelabs.com,
withasync.com, tash.cards, atlia.com, opentrade.live, gitcafe.dev, pavoot.com).
Every screen must follow this. When in doubt: remove, don't add.

## Tokens (already defined in src/index.css — USE THEM, never hardcode)

- Canvas: `--bg` white surfaces on `--stage` warm off-white; text `--ink`, subtext `--ink-soft`
- Hairline borders `--line` (1px) instead of shadows. Radius: `--radius` (16px)
- ONE muted accent: `--accent` dusty rose + `--accent-soft`. Status: `--good/--warn/--alert` (+ `-soft` tints)
- Display: `--font-display` (Fraunces serif). Body: `--font-body` (Inter)

## Patterns (classes exist in index.css)

- `.eyebrow` — uppercase letter-spaced 11px micro-label. Use above every page title
  and inside stat cards. Ex: `DAY 17 · LUTEAL PHASE`, `LEFT OVARY · TRACKING`
- Headlines: serif, sentence case, end with a period. Italicize ONE key word for
  emphasis: `<em>` (Fraunces italic). Ex: "Your cycle, actually *understood*."
- `.card` — white, hairline border, 16px radius. No shadows.
- `.pill` + `info|good|warn|alert|outline` — status chips, lowercase-ish short labels
- `.btn` — black pill, white text. `.btn.secondary` — hairline pill. Max ONE black
  button visible per screen.
- Stat cards (Prescience pattern): eyebrow label, then big serif number
  (font-display, 26-34px), then one gray caption line.
- `.muted` for supporting copy. Keep copy short, warm, plain-language. No jargon,
  no exclamation marks, no emoji.
- NEVER use em dashes (—) anywhere in UI copy, code comments, or docs. They read
  as AI-generated. Use a period, comma, or colon instead.
- `.pill` chips are hairline-bordered uppercase micro-labels with a small colored
  status dot (no tinted backgrounds). Toggle buttons are NOT pills: selected =
  solid ink, unselected = hairline outline.

## Charts (Recharts)

- Lines: `--accent` for the featured series, `#C9C4C0` for context series
- Grid: hairline `--line`, no vertical gridlines. Axes: 11px Inter, `--ink-soft`,
  no axis lines (axisLine={false} tickLine={false})
- Reference bands (personal baseline): `--accent-soft` area fill
- Menses days: subtle `--accent-soft` background bands. Ovulation: small dot marker
- Cyst chart: left ovary line = `--alert` when flagged; right (functional) = `--good`
- Tooltips: white, hairline border, 12px radius, no shadow

## Hard rules

- No gradients except the faint stage wash already in index.css
- No new colors, no shadows, no emoji, no icon libraries (inline SVG stroke 1.7 only)
- Whitespace over dividers; when a divider is needed use `.divider`
- Everything fits a 430px-wide phone screen inside `.device`
