# ganzo

Interactive personal web space for [ganzorig.github.io](https://ganzorig.github.io/).

## Highlights

- **Dark & Light Themes** — Circular `clip-path` wipe transition originating from the theme toggle (View Transitions API with CSS fallback) paired with subtle animated SVG film grain.
- **Kinetic Typography (`ganzo`)** — Split-character `Fraunces` variable-font wordmark with cursor-proximity weight/tilt physics and a hidden zero-gravity Easter egg (double-click `ganzo`).
- **Traditional Mongolian Calligraphy (`ᠭᠠᠩᠵᠣᠷᠢᠭ`)** — Inline SVG cursive vertical script along the left margin with a GSAP ink-draw intro and Champagne Gold hover shimmer.
- **Interactive Winter Backdrop** — Custom WebGL Aurora Borealis fragment shader, 60fps Canvas2D frost particles with cursor wake physics, and a **hold-to-bloom** geometric frost mandala.
- **3D Holiday & New Year Showcase (`/holidays` & `/new-year`)** — Standalone Three.js + GSAP winter scene featuring an evergreen tree with instanced frosted pine boughs, PBR clearcoat baubles, crystal icicles, twinkling HDR fairy lights, dendritic 3D snowflakes, celebratory New Year sky fireworks, a 360° orbital build sequence, Web Audio chimes, three lighting moods, interactive wish ornaments, and a blizzard swirl vortex.
- **Hidden Gift Game (`#gift-game`)** — Mobile-friendly 2D endless runner with folded holiday gifts, grounded evergreen trees and Mongolian gers, progressive speed, random `Ella` / `Amelia` start callouts, and a **Top 10** leaderboard (shared online storage with automatic `localStorage` fallback).

## Tech Stack

- **Framework:** Vite + React + TypeScript
- **Styling:** Tailwind CSS + CSS Custom Properties (`Fraunces` & `JetBrains Mono`)
- **3D, Motion & Graphics:** Three.js (`EffectComposer`, `UnrealBloomPass`), GSAP, custom GLSL shaders, HTML5 Canvas2D, Web Audio API
- **Deployment:** GitHub Pages via `.github/workflows/deploy.yml`

## Local Development

```bash
npm install
npm run dev       # Start dev server (/, /holidays, /new-year)
npm run build     # Typecheck and build static output to dist/
npm run preview   # Preview production build locally
```

## Global Gift Game Leaderboard (Optional)

By default, Gift Game scores are stored locally in `localStorage`. To enable the shared Top 10 leaderboard (with automatic local fallback):

1. Create a free Supabase project and run [`supabase/gift_game_scores.sql`](supabase/gift_game_scores.sql) in the **SQL Editor**.
2. Add two repository secrets in **GitHub Settings → Secrets and variables → Actions** (or in a local `.env` file):
   - `VITE_SUPABASE_URL` — your project URL
   - `VITE_SUPABASE_ANON_KEY` — your publishable/anon key
3. Re-run the **Deploy to GitHub Pages** workflow.
