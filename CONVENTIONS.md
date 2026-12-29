# Conventions for every app folder (for contributors and agents)

Folder: `/<slug>/` (kebab-case, ASCII). Served at `https://lab.nejdettut.com/<slug>`.

Required files in `/<slug>/`:
- `index.html` — loads `/shared/lab.css`, `/shared/lab.js`, then `app.js`. `<html lang="tr">`, meta viewport, `<title>` in Turkish, meta description. Set the accent with `<style>:root{--accent:#XXXXXX}</style>` if you want.
- `app.js` (and optional `style.css`, assets). Plain browser JS (no build step, no npm). Libraries only from `cdn.jsdelivr.net` or `cdnjs.cloudflare.com`.
- `README.md` — what it does, how it works, tech, how to run.
- `proje.json` — metadata used by nejdettut.com (see schema below).

Python server functions (optional): `/api/<slug>.py` (or `/api/<slug>-<name>.py`), Vercel Python runtime,
STANDARD LIBRARY ONLY, `class handler(BaseHTTPRequestHandler)` with `do_POST` returning JSON. Turkish error messages under key `hata`.
Call from the browser with `Lab.py("<slug>", body)`.

AI: never call an LLM directly from the browser and never put keys in this repo.
Call `Lab.ai("<slug>", userText)` / `Lab.aiJSON(...)` / `Lab.ai(slug, text, {images:[dataUrl]})` (vision).
The system prompt lives in nejdettut.com: `apps/web/src/lib/lab/prompts/<slug>.ts`.

All UI text Turkish; code identifiers English. Mobile-first, accessible, works in dark mode.

`proje.json` schema:
{
  "slug": "...", "title": "...", "tagline": "...", "description": "1-3 sentences",
  "longDescription": "2-4 paragraphs separated by \n\n",
  "features": ["..."], "howItWorks": ["..."], "techStack": ["..."],
  "category": "egitim|kariyer|saglik|finans|yazilim|gunluk",
  "emoji": "🧭", "disclaimer": "optional (health/finance/legal)"
}
