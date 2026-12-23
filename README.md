# ganzo — Obsidian Solstice

Interactive editorial site for [ganzorig.github.io](https://ganzorig.github.io/).

## Highlights

- **Obsidian Solstice / Frost Paper Themes** — Dark and light themes with a circular `clip-path` wipe transition originating from the theme toggle (View Transitions API with CSS fallback) and subtle animated SVG `<feTurbulence>` film grain.
- **Kinetic Typography (`ganzo`)** — Split-character `Fraunces` variable-font wordmark with cursor-proximity weight/tilt physics and a hidden zero-gravity Easter egg (double-click `ganzo` or click the top-left `Solstice` pill 5 times).
- **Traditional Mongolian Calligraphy (`ᠭᠠᠩᠵᠣᠷᠢᠭ`)** — Inline SVG cursive vertical script along the left architectural margin with a GSAP ink-draw intro and Champagne Gold hover shimmer.
- **Interactive Winter Solstice Canvas** — Custom WebGL Aurora Borealis fragment shader, 60fps Canvas2D frost particles with cursor wake physics, and a **hold-to-bloom** geometric frost mandala.
- **Hidden Holiday Runner — Gift Game (`#gift-game`)** — Mobile-friendly 2D endless runner with colorful holiday gifts, grounded evergreen trees and Mongolian gers, progressive speed, random `Ella` / `Amelia` start callouts, and a **Top 10** deduplicated scoreboard (Supabase free-tier global leaderboard with automatic `localStorage` fallback).
- **Privacy-Friendly Site Metrics (`#metrics`)** — Tracks visits, unique anonymous visitors, traffic sources (referrers), devices, OS, browsers, pages, and regions (timezones) via Supabase free tier with automatic local fallback. Access directly at `#metrics` or by typing `stats` on the Home Page.

## Tech Stack

- **Framework:** Vite + React + TypeScript
- **Styling:** Tailwind CSS + CSS Custom Properties (`Fraunces` & `JetBrains Mono`)
- **Motion & Graphics:** GSAP, WebGL fragment shader, HTML5 Canvas2D
- **Deployment:** GitHub Pages via `.github/workflows/deploy.yml`

## Local Development

```bash
npm install
npm run dev       # Start dev server
npm run build     # Typecheck and build static output to dist/
npm run preview   # Preview production build locally
```

## Global Scoreboard & Site Metrics (Optional — Supabase Free Tier)

By default, Gift Game scores and visit metrics fall back locally to `localStorage`. To enable shared global storage (with automatic local fallback if free-tier limits are reached):

1. Create a free Supabase project and run both SQL scripts in the **SQL Editor**:
   - [`supabase/gift_game_scores.sql`](supabase/gift_game_scores.sql) — Global Top 10 Gift Game leaderboard
   - [`supabase/site_metrics.sql`](supabase/site_metrics.sql) — Privacy-friendly site metrics & dashboard RPCs
2. Add two repository secrets in **GitHub Settings → Secrets and variables → Actions** (or in a local `.env` file, see [`.env.example`](.env.example)):
   - `VITE_SUPABASE_URL` — your Supabase Project URL (e.g. `https://<project-ref>.supabase.co`, without `/rest/v1/`)
   - `VITE_SUPABASE_ANON_KEY` — your Supabase Publishable (`sb_publishable_...`) or Legacy `anon` key
3. Re-run the **Deploy to GitHub Pages** workflow.
