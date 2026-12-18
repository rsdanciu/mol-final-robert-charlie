# mol-final-robert-charlie

An interactive, module-based orientation web app built with **Vite + plain JavaScript + Three.js**, deployed to **GitHub Pages**.

All project rules, configuration and design decisions are in [`CLAUDE.md`](CLAUDE.md). Every prompt and response used to build the project is in [`chatlogs.md`](chatlogs.md).

## Run it locally

Requires Node.js 22.12 or newer.

```bash
npm install        # first time only
npm run dev        # http://localhost:5173/mol-final-robert-charlie/
```

Add `?dev=1` to the URL for developer mode (all modules unlocked, step jumper, FPS counter):
`http://localhost:5173/mol-final-robert-charlie/?dev=1`

| Command            | What it does                                                         |
| ------------------ | -------------------------------------------------------------------- |
| `npm run dev`      | Development server with live reload                                  |
| `npm run validate` | Checks the JSON content, citations and video files (also run in CI) |
| `npm run build`    | Production build into `dist/`                                       |
| `npm run preview`  | Serves `dist/` at http://localhost:4173/mol-final-robert-charlie/    |

## Where things go

- **Content (all text):** `public/json/`: `site.json`, `modules.json`, `modules/<id>.json`, `quizzes/<id>.json` (modules 1 and 2), `interactions/swordfight.json` (Module 3's fight), `works-cited.json`
- **Videos:** `public/assets/videos/` (H.264 MP4, 720p, under 50 MB, encoded with `-movflags +faststart`)
  - posters: `public/assets/videos/posters/`
  - captions (`.vtt`): `public/assets/videos/captions/`
- **Code:** `src/` (see the file map in `CLAUDE.md`). Janet's narration (quote, analysis and janet steps) is in `src/narration/`; the sword fight is `src/scenes/interactions/swordfight.js` with its clips in `src/animation/moves.swordfight.js` and its arena in `src/three/arena.js`.

## Deploying to GitHub Pages

1. One time: on GitHub open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` validates the content, builds the site and publishes it to `https://<username>.github.io/mol-final-robert-charlie/`.
