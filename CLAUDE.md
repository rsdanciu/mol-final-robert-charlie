# CLAUDE.md: mol-final-robert-charlie

Persistent instructions for every future prompt and session on this project. Read section 1 before doing anything.

---

## 1. Project rules (highest priority, always in force)

These come from Robert's original prompt and override everything else, including convenience.

1. **Start every response with "Of course, Robert".**
2. **Academic integrity: no literary content from Claude, ever.**
   - Never write, suggest, modify or change anything about the literature analysis, the texts, the philosophers or the characters: no quotes, analysis, summaries, interpretations, connections between texts, thesis ideas, evidence choices, organizational structure, transitions or "feedback" on the authors' ideas.
   - Never invent module names, topics or module order. Titles and order come from Robert (section 4).
   - Never write quiz questions, choices or answers, and never pick a `correctIndex` for a real question.
   - All of that is written by the authors (Robert and Charlie) and added manually.
   - **When the authors supply finished text, place it EXACTLY as given**: no rewording, no spelling, grammar, punctuation or quotation-mark fixes (Grammarly is their tool, not Claude's). Only leading/trailing whitespace may be trimmed. Build the JSON from the prompt text programmatically and check that every field is an exact substring of the prompt (as done for Module 1).
   - The course policy (summarized): no person or AI may generate ideas OR language for submitted work. That includes re-typing or rewording AI text, asking AI for ideas, evidence, analysis, connections, structure or transitions, and accepting AI suggestions on the work. Spelling/typo fixes with the school-approved Grammarly are allowed. If a request would cross this line, say so and decline that part.
3. **No filler content.** Every content field holds exactly `[PLACEHOLDER]` until the authors fill it in. Never write sample quotes, analysis or summaries, not even as examples. Interface labels ("Next", "Back", "Works Cited", "Step 2 of 4") are UI, not content.
4. **Document every design choice** with its reason: update section 14 of this file in the same change.
5. **Chat log.** Append every prompt and response to `chatlogs.md`: the full prompt verbatim, the full response verbatim, and timestamps for both (see section 15 for the format).
6. Required figures (names only; their meaning is the authors' work): philosophers **Sartre, Camus, de Beauvoir, Fanon**; characters **Sisyphus, Evelyn** (*Everything Everywhere All at Once*), **Michael** (*The Good Place*).
7. The sword fight follows prompt 12's script exactly (Love vs Power, five beats, section 10). Do not add anything to it (health, timing, extra moves or characters) unless a prompt asks; Love never strikes Power.
8. Commit or push only when Robert asks. Pushing to `main` deploys the live site.

---

## 2. Overview

An interactive "orientation" web app shaped like a job-orientation course: ordered **modules** made of **steps** (text, quote, analysis, janet, video, animation, interaction, quiz), each step gated by a completion rule, with a live Three.js scene behind glassmorphism menus. **Janet** (*The Good Place*) narrates every quote, analysis and janet step: she moves around the stage while the text appears word by word in WebGL (section 10a). Content lives entirely in JSON; code supplies the experience.

---

## 3. Tech stack and configuration

| Item | Value |
| --- | --- |
| Build tool | Vite **8.4** (Rolldown bundler), plain JavaScript (ES modules, no framework) |
| 3D | three **0.187**, installed with npm (`import * as THREE from 'three'`, addons from `three/addons/...`) |
| Node | **22.12+** locally and in CI (Vite 8 requires `^20.19 \|\| >=22.12`) |
| Vite `base` | `/mol-final-robert-charlie/` (`vite.config.js`) |
| URLs at runtime | always built from `import.meta.env.BASE_URL` via `src/core/paths.js`; never hand-write a URL starting with `/` |
| Code splitting | three.js in its own `three-[hash].js` chunk (`build.rolldownOptions.output.codeSplitting`; `manualChunks` is deprecated in Vite 8) |
| Dev URL | http://localhost:5173/mol-final-robert-charlie/ (`?dev=1` for developer mode) |
| Preview URL | http://localhost:4173/mol-final-robert-charlie/ |
| Live URL | `https://<username>.github.io/mol-final-robert-charlie/` |

Scripts: `npm run dev` · `npm run build` · `npm run preview` · `npm run validate` (content + video checks; CI runs it before every build).

### Folder layout

```
.github/workflows/deploy.yml   build + deploy dist/ to GitHub Pages on push to main
public/                        copied as-is to dist/ (served at BASE_URL)
  favicon.svg
  json/
    site.json                  site title + landing + completion text
    modules.json               ordered module list
    modules/<id>.json          ordered steps of one module
    quizzes/<moduleId>.json    the 5-question quiz of one module (modules 1 and 2)
    interactions/swordfight.json  the sword fight's characters and ordered beats (Module 3)
    works-cited.json           MLA entries
  assets/
    videos/                    *.mp4 (H.264, 720p, < 50 MB, faststart)
      posters/                 poster images
      captions/                *.vtt captions
scripts/validate-content.mjs   content + video checker (Node, CI)
src/
  main.js                      boot: stage → load JSON → validate → UI → dev tools
  core/        config.js (constants, PLACEHOLDER, step schema) · paths.js (BASE_URL helpers)
               devMode.js (?dev=1) · emitter.js · format.js (safe text) · dom.js (h(), icons)
  content/     loader.js (fetch all JSON) · validate.js (schema rules shared with CI)
  state/       progress.js (completion, unlock rules, localStorage)
  three/       Stage.js (renderer, loop, pausing, camera, insets) · environment.js (sky, ground, lights, themes)
               neighborhood.js (trees, houses, lamps, clouds, butterflies, frozen-yogurt shop) · themes.js · textures.js
               arena.js (the sword fight's arena set)
  characters/  rig.js (shared figure + optional detail styles) · characters.js (8 definitions) · Character.js (mixer, play())
               label.js (floating name label) · props.js (sword)
  animation/   moves.js (move library) · clips.js (move → AnimationClip) · Timeline.js
               moves.janet.js (Janet's idle, walk, present, wave, self) · moves.sisyphus.js (push, slump, trudge)
               moves.swordfight.js (the sword fight's 12 named clips) · moves.dev.js (TEST ONLY moves)
  narration/   script.js (text → parts, monologues) · TextPanel.js (WebGL word reveal, speech tail) · Sparkles.js
               backdrops/sisyphus.js (mountain + boulder scene behind the narration)
               Narrator.js (Janet on stage, layout, NarrationSession)
  input/       InputManager.js (keys + on-screen buttons → named actions)
  scenes/      registry.js (contract) · index.js (every registered id)
               interactions/swordfight.js (Module 3) · animations/devRigShowcase.js (TEST) · interactions/devInputTest.js (TEST)
  ui/          App.js (screens, navigation, gating, hash, insets) · ModuleNav.js · WorksCited.js
               VideoPlayer.js · DevTools.js (dev only, lazy-loaded)
               steps/ index.js (dispatch, modes, hints) · reading.js · narration.js · video.js · scene.js · quiz.js
  styles/      base.css (tokens, layers) · glass.css · layout.css · steps.css
```

---

## 4. Content: JSON schema

All text lives in `public/json/` and is fetched through `BASE_URL` with `cache: 'no-cache'`. Every text field is `[PLACEHOLDER]` until the authors write it.

**`site.json`**: `{ "title", "subtitle", "completionTitle", "completionBody" }` (landing screen, top bar, browser tab title, completion screen). The title is **"Welcome to Life Onboarding"**; the subtitle (under it on the landing screen) is **"Robert Danciu and Charlie Dann"** (prompt 10); the completion screen's `completionTitle` / `completionBody` are the authors' **"You've Completed LIfe Onboarding"** (prompt 17; was "You've Complete Life Onboarding" in prompt 16) / **"Welcome to the Good Life"** (prompt 16), placed exactly as written; `index.html` repeats it in `<title>` so the tab is right before the JSON loads, so change both together.

**`modules.json`**: array, sorted by `order` at load:
```json
{ "id": "module-1", "title": "...", "order": 1, "file": "module-1.json" }
```
`file` is relative to `public/json/modules/` and should be `<id>.json`.

**`modules/<id>.json`**: array of steps, sorted by `order`. Every step has `id`, `order`, `type` plus:

| type | fields | completion rule |
| --- | --- | --- |
| `text` | `body` | scrolled to the end (immediately if it fits) |
| `quote` | `text`, `sourceId` (→ works-cited id), `location` (page number, or timestamp for film/TV) | narrated by Janet: every part shown, or the full text read to the end |
| `analysis` | `body` | same as quote |
| `janet` | `body` | same as quote; Janet stands in a spotlight. For the authors' portion on Janet's story combined with the interview: place it anywhere in a module (e.g. after a segment) |
| `video` | `file`, `poster`, `captions` (.vtt), `mustWatch` (true/false) | `mustWatch: true` → video ended; `false` → on open. **Every video is `false` since prompt 10** (Robert: forced watching would make grading harder) |
| `animation` | `animationId` (registered in `src/scenes/index.js`) | the animation finishes |
| `interaction` | `interactionId` (registered in `src/scenes/index.js`) | the interaction calls `complete()` |
| `quiz` | `quizId` (always the module's own id) | score at or above `passScore` |

Video fields are file names only (no paths): `file` in `assets/videos/`, `poster` in `assets/videos/posters/`, `captions` in `assets/videos/captions/`.

**`quizzes/<moduleId>.json`**:
```json
{ "passScore": 4, "questions": [{ "id": "question-1", "question": "[PLACEHOLDER]", "choices": ["[PLACEHOLDER]", "[PLACEHOLDER]", "[PLACEHOLDER]", "[PLACEHOLDER]"], "correctIndex": 0 }] }
```
Exactly 5 questions, each with **2 to 4 choices** (`QUIZ_RULES` in `config.js`; 2 since prompt 14, for a True/False question) and a `correctIndex` within its choices (0 = first choice). **Modules 1 and 2 hold the authors' questions since prompt 14**, built from the prompt by script: each choice and question is an exact copy of the prompt, and the `correctIndex` comes from the choice the authors marked "(c)"/"(C)" (the mark itself is removed from the choice text, since it would show the answer). `passScore` stays 4.

**`works-cited.json`**: array of `{ "id", "mla" }`, **in the authors' order**. Since prompt 6 it holds the authors' completed Works Cited page, entry for entry exactly as written: `arhip-interview`, `dann-interview`, `nietzsche`, `de-beauvoir`, `everything-everywhere-all-at-once`, `fanon`, `get-out`, `the-good-place`, `hooks`, `west`, `camus`, `sartre` (the last two added in prompt 9). (Module 2's scaffolding ids `placeholder-source-1..3` were removed in prompt 10, when its real quotes arrived.) If a quote's `sourceId` has no match, the browser logs `console.error` naming the quote (`[works-cited] Quote "<module>/<step>" ...`) and `npm run validate` fails.

**Text formatting** (all JSON text is HTML-escaped first): `*italic*` (MLA titles), `**bold**`, `\*` literal asterisk, blank line = new paragraph, newline = line break.

### Course structure (from Robert)

| Module | Title | Focus | Steps now |
| --- | --- | --- | --- |
| `module-1` | Caring for those around you: the life of a future doctor | interview with Christopher Dann (Charlie's brother) | **complete** (quiz since prompt 14): intro, 5 segments, conclusion, quiz |
| `module-2` | Existentialism and communism (renamed in prompt 10) | interview with Rodica Arhip, Robert's grandmother | **complete** (quiz since prompt 14): intro, intro video, 4 segments (one per interview question), conclusion, quiz |
| `module-3` | Swordfight | interactive sword fight (built in prompt 12) | **complete**: `intro` (text, the authors' fight introduction) → `swordfight` (interaction) → `conclusion` (text: the authors' overall conclusion, prompt 15, replaced by their revised version in prompt 17; its three paragraphs, indented in the prompt, are separate paragraphs here). **No quiz** (prompt 12: a conclusion instead; `quizzes/module-3.json` was deleted) |

- The "Focus" column is background from the prompt. It is not shown on the site; the intro text is the authors' to write.
- **Intro:** a `text` step with information about the person.
- **Segment = consecutive steps: `video` (interview clip) → one or more `quote` → `analysis`.** Any number of segments works: nothing in the code counts them. Step ids are `segment-<n>-video`, `segment-<n>-quote` (`-quote-1`, `-quote-2` when a segment has several), `segment-<n>-analysis`.
- **To add a segment:** insert its steps before the quiz, renumber the `order` values after them, and run `npm run validate`.
- **Module 1 (prompt 5):** `intro` (text) → segments 1–5 (clips `dann-interview-clip-02/04/06/08/10.mp4`; segment 1 has two quotes, de Beauvoir and West; segment 5's quote is Christopher's own words from clip 10, `sourceId: dann-interview`, `location` = the interview timestamp 2:07-2:25) → `conclusion` (an `analysis` step, so Janet narrates it; it follows segment 5's quote and so also closes that segment) → `quiz`. Source ids follow the author named in each citation or analysis; the clip 4 quote "(15)" is attributed to `de-beauvoir` because its analysis names de Beauvoir. Interview timestamps from the prompt: clip 02 = 0:12-0:32, 04 = 0:53-1:05, 06 = 1:15-1:20, 08 = 1:26-1:40, 10 = 2:07-2:25 (the files are already cut to these). Prompt 10 replaced the intro text with the authors' new version.
- **Module 2 (prompt 10):** `intro` (text: the introduction plus its translation note, as one step with the authors' line break) → `intro-video` (`arhip-interview-intro.mp4`, from MOL_INTRO) → segments 1–4, one per interview question (`arhip-interview-question-1..4.mp4`; question 1's video is MOL_1 and MOL_1.1 joined into one file, as Robert asked; question 1 has three quotes, the others two) → `conclusion` (analysis) → `quiz`. Source ids come from each quote's own in-text citation (Sartre → `sartre`, de Beauvoir → `de-beauvoir`, Camus → `camus`, West → `west`) and `location` is its page number. Analysis paragraphs are separated by single line breaks, exactly as written; the conclusion's two paragraphs by a blank line.
  - **Janet's monologue** (`segment-1-analysis`.`monologue`): right after the sentence Robert named ("Sartre discusses the concept of essence versus existence: ... (Sartre 6).") appears, Janet speaks her two lines (text exactly from the prompt, without the quotation marks that delimited them there), centered, then the analysis continues.
  - **Sisyphus backdrop** (`backdrop` on `segment-2-quote-1`, `segment-2-quote-2`, `segment-2-analysis`): Sisyphus pushes a boulder up a mountain during question 2's quotes and analysis; his speech bubble appears on parts whose words mention Sisyphus. **His line (`backdrop.speech`) is the authors' "Not Again!!" in all three steps** (prompt 14; Claude did not write it, see section 1).
- **Quotes written with their own quotation marks** (and in-text citation, as in Module 1) are shown exactly as written: no added marks, no decorative mark, no repeated location; the caption shows only the works-cited entry. Quotes without marks still get “ ” and the location.
- **Quiz:** at most one per module, always its last step (modules 1 and 2 have one; Module 3 ends with its conclusion instead).
- `npm run validate` fails on an analysis that isn't preceded by a video and a quote (or by another analysis: a conclusion), a missing, misplaced or malformed quiz, a malformed `monologue` (or one whose `after` sentence is not in the text exactly once) and an unknown `backdrop`. It warns about a video that doesn't start a segment, unless it follows a text step (an intro clip). The old rule that segment clips need `mustWatch: true` was removed in prompt 10.
- **Optional fields on narrated steps** (`quote`, `analysis`, `janet`): `"monologue": { "after": "<a sentence of the text>", "lines": ["..."] }` and `"backdrop": { "id": "sisyphus", "speech": "..." }` (see section 10a).

**Still scaffolding (after prompt 17):** only every video `captions` (optional, skipped by the player, never visible). (A completion text that is `[PLACEHOLDER]` is still hidden from visitors, see decision 99.) **Posters** were made in prompt 15: one frame 1 s into each clip (`public/assets/videos/posters/<clip>.jpg`, the clip's own size, about 30 KB each). Each module gets its final content in its own prompt.

How to add a module: add it to `modules.json` → create `modules/<id>.json` (and `quizzes/<id>.json` if it ends with a quiz) → `npm run validate`.

**`interactions/swordfight.json`** (prompt 12): `{ "characters": { "love": { "name", "colors": { "top", "bottom", "accent" }, "scale" }, "power": {...} }, "beats": [{ "id", "buttonLabel", "caption", "loveClip", "powerClip" }] }`, beats in order. A clip field is one clip name from `SWORDFIGHT.clips` (`src/core/config.js`) or a list played in order (beat 5: Love `drop_sword` then `extend_hand`). Names, scales (Love 1, Power 1.4), button labels and captions are the authors'; each caption is the two lines the authors wrote for that beat, joined by a line break (their heading lines, such as "Block" or "Forgive step", only identified the beat and are not shown). **The colors are arbitrary identifiers chosen by Claude** (Love blue `#7cc8ff`, Power rose `#b0566e`), like the other figures' colors; change them freely. Built from the prompt by script with the exact-substring check. `npm run validate` checks its shape and clip names.

---

### Quiz behavior (`src/ui/steps/quiz.js`)

- All 5 questions are on one page. Submit is enabled once every question has an answer; grading happens in the browser.
- **Pass** (score ≥ `passScore`): the step completes, which completes the module and unlocks the next one. The answers lock. Coming back later shows "You passed this quiz."
- **Fail:** the score is shown, every answer is cleared, and the quiz can be retaken without limit. It does not say which answers were wrong.
- **Missing or invalid quiz file:** shows "Try again" (reload) and does **not** count as complete, unlike videos and scenes.
- **Dev mode:** a "Skip quiz (dev)" button completes the quiz and moves on.
- The answers are readable in the public JSON file. That is unavoidable on a static site and fine for this project.

---

## 5. Videos

- **Location:** `public/assets/videos/` → served at `BASE_URL + 'assets/videos/<file>'` from GitHub Pages' CDN (supports HTTP range requests, so seeking works).
- **Format rules (enforced by `npm run validate`, which fails the deploy):** H.264 MP4, max 720p (the **shorter** side at most 720 px, so portrait phone video such as Module 1's 540×960 clips is fine), **under 50 MB** (50,000,000 bytes, stricter than GitHub's 50 MiB warning), and **faststart** (moov before mdat). Keep the whole `public/` under ~750 MB (GitHub Pages limit: 1 GB). Do not use Git LFS (Pages deploys and LFS bandwidth quotas don't mix well); if LFS is ever used, add `lfs: true` to the checkout step.
- **Encode:**
  ```
  ffmpeg -i input.mov -c:v libx264 -profile:v high -level 4.0 -pix_fmt yuv420p -vf "scale=-2:720" -r 30 -crf 23 -preset slow -c:a aac -b:a 128k -movflags +faststart output.mp4
  ```
  Too big? Raise `-crf` (26–28) or target a bitrate: video kbps ≈ 45 × 8000 ÷ seconds − 128.
- **Posters:** JPG/WebP, 1280×720, under ~200 KB. **Captions:** WebVTT files that start with `WEBVTT`. **Names:** lowercase-kebab-case, no spaces.
- **Player behavior (`src/ui/VideoPlayer.js`):** the `<video>` is created with `preload="none"`; when the user reaches the step, `activate()` sets `preload="auto"` and the source. Only one video exists at a time; leaving the step pauses it, removes `src` and calls `load()` (aborts the download, frees the decoder). Native controls, `playsinline`, captions via `<track default>`, no autoplay, no download button, no picture-in-picture. The frame takes the video's own shape from its metadata (`--video-ar`; 16:9 until known), so portrait clips are not letterboxed into a wide frame. `mustWatch` blocks seeking past the furthest point watched (1 s tolerance) until the video has ended once; no video uses it since prompt 10, but the feature stays for later use.
- **Module 2's clips (prompt 10)** came as 4K portrait phone video (83–363 MB each; MOL_INTRO is 10-bit HDR HEVC). They were re-encoded with the command above at 720×1280 (`scale=720:-2`), the intro tone-mapped from HDR (HLG) to standard BT.709 color (`zscale` + `tonemap=hable`) so it is not washed out, and MOL_1 + MOL_1.1 joined with ffmpeg's `concat` filter. Results: 10–24 MB each. ffmpeg was installed with `winget install Gyan.FFmpeg` (with Robert's OK); the originals in Downloads were not changed.
- **Render loop:** pauses (reason `'video'`) when playback starts; resumes when the video ends or the step closes. Pausing the video mid-way keeps the loop paused (the video covers the stage).
- **Failure modes:** a `[PLACEHOLDER]` file shows a placeholder frame and counts as complete (testing is never blocked). A load error shows Retry and also counts as complete, so a network problem can never trap a user.

---

## 6. 3D stage and performance (`src/three/Stage.js`)

- One `WebGLRenderer` + `CSS2DRenderer` (labels), one scene, one render loop (`renderer.setAnimationLoop`). Per-frame work: `stage.addUpdate(fn)` → `fn(dt, elapsed)`. Step content goes in `stage.content` (cleared between steps).
- **Pause reasons:** `'hidden'` (tab hidden, `visibilitychange`), `'video'`, `'context'` (WebGL context lost → resumes when restored). The loop runs only when no reason is active, so systems never undo each other.
- **Pixel ratio:** `min(devicePixelRatio, 2)`, re-applied on every resize (monitor changes).
- **Frame limiter (target 60):** a display frame is skipped only if less than 66% of the 16.7 ms target has passed. Result: 60–90 Hz displays render every frame (no judder), 120 Hz → 60 fps, 144 Hz → 72 fps (even pacing beats an exact 60 with uneven frames). `dt` is clamped to 0.1 s and reset after pauses.
- **Measured (desktop, 144 Hz):** 72 fps, 0.4–0.9 ms CPU per frame, 148 draw calls with all 7 characters; narration (Janet + text + sparkles) 72 fps, about 0.4 ms CPU, 48 draw calls before the neighborhood and about 80 with it (landing screen: about 41). `renderer.info` is reset once per frame (scene + overlay passes), so the dev counter shows the whole frame.
- **Overlay:** `stage.overlay` + `stage.overlayCamera` (orthographic, CSS pixels, y up) draw after the scene. `stage.viewRect`, `stage.layoutCamera()` (the camera as it will be once easing ends), `screenToFloor(x, y)` and `projectToScreen(point)` place 3D figures relative to screen layout. The stage emits `'view'` when the window or the uncovered area changes.
- **Camera:** scenes call `stage.setCameraPose({ position, target, fov }, seconds)`; leaving a scene step eases back to `DEFAULT_CAMERA`. Gentle idle drift (off with `prefers-reduced-motion`).
- **View insets:** `App` reports which window areas are covered by UI (top bar, desktop sidebar, bottom card in scene and narration modes); the stage shifts the projection (`setViewOffset`) so 3D content is framed in the visible area, and widens the FOV when the visible area is narrower than 16:10 (phones in portrait still see every character).
- **No WebGL:** `NullStage` stand-in; text/video steps still work, scene steps show a notice and count as complete.
- **Environment: The Good Place-style neighborhood (prompt 7; `environment.js`, `neighborhood.js`, `themes.js`).** A gradient sky dome with a sun, drifting clouds, a lawn, a pastel tiled plaza as the stage (ring at 4.6 m), about 60 candy-colored swaying trees (lollipop, topiary, cypress, puff), 13 pastel houses whose windows glow at dusk, 6 lamp posts around the plaza's sides and back, butterflies by day, pollen/fireflies, and a **frozen-yogurt shop easter egg** at the back right (`FROYO_POSITION`), half hidden by one tree, with a slowly turning swirl cone on its roof; no other tree may stand in the line of sight to it. All original simple geometry; nothing copied from the series. Trees and lamps never stand on or in front of the stage.
  - **Time of day follows the course** (`themes.js`): landing = dawn, module 1 = morning, module 2 = afternoon, module 3 = dusk (cycles for more modules), completion = sunset. `App` emits `'screen'` ({ screen, module }); `main.js` calls `environment.setTheme(themeFor(state))`, which cross-fades sky, fog, lights, lawn, clouds, particles, butterflies and window/lamp glow over 3 s (0.3 s with reduced motion).
  - **Tone mapping:** `NeutralToneMapping` (keeps pastel colors true); the sky shader includes the tone-mapping and color-space chunks and the fog uses its horizon color, so the horizon blends.
  - **Performance:** every repeated shape is one `InstancedMesh` (about 35 draw calls for the whole world); sway updates ~200 instance matrices per frame; blob shadows, no shadow maps. Reduced motion: no sway, drift or flutter.

---

## 7. Characters (`src/characters/`)

- **One shared figure** (`rig.js`): `root → hips → spine → head`, `spine → upperArmL/R → lowerArmL/R → handL/R (sockets)`, `hips → upperLegL/R → lowerLegL/R`.
- **Conventions:** figure faces **+Z**; its **left is +X** (`L` joints); every joint's rest rotation is identity (standing, arms down), so clips are rest-relative; joint names are camelCase because three.js animation tracks reserve `.` in node names.
- **Look:** stylized capsules/spheres, small eyes on the +Z side (shows facing), accent collar and feet, blob shadow. **Optional detail styles** (`style` in a definition, see `DEFAULT_STYLE` in rig.js): `hair: 'gathered'`, `skirt: true`, `collar: 'shirt'`, `face: 'detailed'` (eye highlights, brows, nose, smile), `buttons: n`, plus optional colors `sleeves`, `legs`, `shoes`, `collar`, `hair`, `lips`. They only add meshes to existing joints, so every move still plays on every figure. Geometry is cached and shared; each character gets its own materials (so one can flash or fade alone).
- **Janet** (`janet`, added in prompt 4 as the narrator): the only figure with the detail styles, "somewhat recognizable, not an exact replica" as Robert asked: purple top with buttons over a white blouse and collar, darker skirt, dark hair gathered back, a cartoon face (not a likeness of the actor). Costume colors come from general memory, not a reference image; adjust them in `characters.js`. Her skin stays the shared neutral grey.
- **Definitions** (`characters.js`): `sartre`, `camus`, `deBeauvoir`, `fanon`, `sisyphus`, `evelyn`, `michael`, `janet`, each with `label`, `colors` (top, bottom, accent) and `proportions`. **Colors and proportions are arbitrary visual identifiers**, not interpretations, and the figures are abstract, not modeled on real people or actors. **Skin is the same neutral mannequin grey for everyone** on purpose; how each figure is represented is the authors' decision.
- **Floating name label** (`label.js`): HTML pill positioned by `CSS2DRenderer` above the head, bobbing via CSS. No backdrop blur (cheap with many labels). `Character.dispose()` removes the label element explicitly (removing the root alone leaves it on screen).
- **API:** `createCharacter('sartre')` or `createCharacter({ id, label, colors, proportions })` → `character.root`, `.joints`, `.sockets`, `.play()`, `.stop()`, `.attach(prop, 'handR')`, `.setTimeScale()`, `.update(dt)`, `.dispose()`.
- **Props** (`props.js`): `createSword()`, grip at the socket origin, blade along +Z, with `userData.base` / `userData.tip` markers for blade-contact checks or trails.

---

## 8. Animation (`src/animation/`)

- **Moves are data** (`moves.js`, `registerMoves({...})`): `{ duration, loop, fade, tracks: { joint: { rot: [[t, [xDeg, yDeg, zDeg], ease?]], pos: [[t, [x, y, z], ease?]] } } }`. Rotations are Euler XYZ degrees from rest; positions are offsets from rest in meters for the default build. Eases: `inOut` (default), `in`, `out`, `linear`, `step`. The axis cheat sheet is at the top of `moves.js`.
- **Clips** (`clips.js`): each move becomes a `THREE.AnimationClip` per character (cached): rotation keys become quaternions; easing is baked at 30 fps with slerp (three.js quaternion tracks only interpolate linearly); position offsets are scaled by the character's leg length. Unknown joint names warn once.
- **Playback** (`Character.play(name, { fade, timeScale, weight, startAt, returnTo })`) through the character's own `THREE.AnimationMixer`: loops cross-fade; one-shots return a Promise (resolved `{ finished: true }` at the end or `{ finished: false }` if interrupted) and cross-fade back to the current loop (`returnTo: 'base'`), into another loop (`returnTo: 'moveName'`), or hold the final pose (`returnTo: null`). `await` makes sequencing easy.
- **Core move:** `idle` (subtle breathing/sway). **Janet's moves** (`moves.janet.js`): `janet-idle` (hands clasped at the waist, head tilt), `janet-walk` (loop; speed matched to her travel), `janet-present-l` / `-r` (opens an arm toward the text), `janet-wave`, `janet-self` (hand on her chest: speaking about herself, used for monologue parts). **Sisyphus's moves** (`moves.sisyphus.js`): `sisyphus-push` (leaning into the boulder, loop), `sisyphus-slump` (one-shot, holds), `sisyphus-trudge` (heavy walk, loop). **Test-only moves:** `moves.dev.js` (`dev-raise-arm-r`, `dev-raise-arm-l`, `dev-squat`); delete once real moves exist. Since the real module structure arrived, no step uses the two test scenes (`dev-rig-showcase`, `dev-input-test`); they stay registered as working references. The sword fight's clips live in `moves.swordfight.js` (section 10).
- **Timeline** (`Timeline.js`): `.call(t, fn)`, `.tween(t, length, fn(k), ease)`, `.wait(t)`, `.onComplete(fn)`; drive it from `update(dt)`.

---

## 9. Input module (`src/input/InputManager.js`)

The only place keys and on-screen buttons become **named actions**. Code never listens for raw keys.

```js
const controls = input.createContext('name', { actionName: { keys: ['KeyJ'], label: 'Button text', hint: 'J' } });
controls.onPress('actionName', (e) => {});   // e = { action, context, source, code, time }
controls.onRelease('actionName', (e) => {});
controls.mountButtons(panelElement);          // glass buttons for the same actions
controls.activate();                          // ... later: controls.dispose()
```

- Keys use `KeyboardEvent.code` (layout-independent). Auto-repeat is ignored; press/release always pair up; `isDown(action)` reports held state; window blur releases everything.
- **Context stack:** only the most recently activated context receives keys (e.g. the Works Cited dialog pushes an empty context so fight keys can't fire behind it).
- **Timing windows:** every event has a `performance.now()`-based `time`; `pressedWithin(action, ms)` and `consumePress(action, ms)` support "press within N ms" choreography.
- Buttons react on `pointerdown` (no touch delay), work from the keyboard (Tab + Enter/Space), suppress the long-press menu, and show `.is-active` while held (also when the key is used). `setEnabled()` / `setActionEnabled()` gate input; `trigger(action)` fires one programmatically.
- Ctrl/Alt/Meta shortcuts and typing in form fields are never intercepted.

---

## 10. Scenes: animation and interaction steps (`src/scenes/`)

Contract (`registry.js`): a scene is `factory(ctx) → controller`.
- `ctx = { stage, panel, complete(), setProgress(k), wasComplete, dev }`. `panel` is the step card's area for the scene's own UI.
- `controller = { update?(dt, elapsed), dispose() }`. `dispose()` must remove everything the scene added (characters, input contexts, DOM).
- Register each scene with one line in `src/scenes/index.js` (the single list of valid `animationId` / `interactionId` values). Unregistered ids log a console error at startup and count as complete when reached.
- Animation steps get a progress bar and a Replay button after finishing; the step view disposes the scene, clears `stage.content` and resets the camera on exit.

**The sword fight (Module 3, prompt 12; `interactionId: "swordfight"`, `src/scenes/interactions/swordfight.js`).** A short, fixed script from `public/json/interactions/swordfight.json` (section 4):
- **Characters:** Love (scale 1) and Power (scale 1.4) built with `createCharacter` on the shared rig, the same look as the other figures, with floating name labels. Each holds `createSword()` on the `handR` socket (the end of the right lower arm), mounted **in line with the forearm, tilted 10° forward** like a grip and turned flat side to the camera, and scaled with its character (the rig scales lengths, not the root). Love stands at x = -1.05 facing +X, Power at x = 1.1 facing -X; the camera frames both from the side with room for Power's raised sword.
- **Flow:** both start in the guard `idle`. One on-screen button (labelled with the next beat's `buttonLabel`) or **Space**, through the shared input module (context `swordfight`, action `advance`), plays the next beat: Love's and Power's clips at once and the beat's caption (also an `aria-live` region). **Input is disabled while a beat plays.** A counter shows beats played ("2 / 5"). No health, no timing windows. After the fifth beat the final poses hold, the step completes (`complete()`), the button hides and **Replay** restarts the fight from the beginning (new characters, swords back in hand). **Dev mode:** "Skip fight (dev)" plays the remaining beats at 12× speed.
- **Beats:** 1 Block: `attack_overhead` / `block_pushback` (Love slides back 0.45 m) · 2 Block: `attack_heavy` / `knockdown_knee` · 3 Rise: `raise_sword` / `stand_up` · 4 Disarm: `disarmed_recoil` / `parry`: at 0.44 s Power's sword is **removed from Power and attached to the scene** (`stage.content.attach`, keeping its world transform), flies in a spinning arc and lands flat on the ground; Power steps back · 5 Forgive: `bow_head` / `drop_sword` (Love's sword falls to the ground the same way) then `extend_hand` (Love steps toward Power). Love never strikes.
- **Clips** (`src/animation/moves.swordfight.js`, one module): the 12 named clips, played through each character's `THREE.AnimationMixer`. Registered as `swordfight:<name>` so the fight's `idle` does not replace the project-wide `idle`. Clips that end in guard return to the fight idle; the others hold their last pose (`returnTo: null`), so the knee, the raised sword and the final poses stay. Scripted events (pushback, disarm, drop, step) are timed from the clip start in `EVENTS`.
- **Failure:** a missing or invalid data file logs an error, shows a notice and counts as complete, like other scenes.
- **Prompt 15:** every one-shot clip is stretched by `FIGHT_TEMPO` (1.6, in `moves.swordfight.js`; the guard idle keeps its pace), with the scripted events and slides stretched the same way. The fighters now travel across the floor: they start 2.9 m apart (Love -1.4, Power 1.5); Power closes in for each blow and backs off, Love is pushed back, steps into the parry and walks toward Power to offer the hand (positions are listed above `EVENTS`). At each blow the gap is about 2.2 m. The step shows the **arena** (`src/three/arena.js`: raked sand floor, podium wall with alternating crimson and gold banners, 12 torches with flickering emissive flames, four rows of stands, 44 outer pillars under a beam) and hides the neighborhood and plaza with `stage.environment.setScenery(false)`, restoring them when the step closes. The camera stands inside the podium wall (radius 9).

---

## 10a. Narration: Janet presents quotes and analysis (`src/narration/`, `src/ui/steps/narration.js`)

Global: every `quote`, `analysis` and `janet` step in every module is narrated; no per-step setup.

- **Parts** (`script.js`): the text is split automatically so no big block appears at once. A blank line always starts a new part, and in analysis/janet text so does a single line break (the authors write paragraph breaks that way; in quotes a line break stays inside the part); inside a paragraph whole sentences are packed into parts of at most `MAX_PART_WORDS` (40); a longer sentence is cut near a comma/semicolon/colon/dash. Quotes use `MAX_QUOTE_WORDS` (70) so a quotation stays in one piece; an ellipsis (…) never ends a sentence. The words are never changed. Quotes without their own marks get “ ” around the whole quotation and the citation (works-cited entry · location) under the last part; quotes written with marks are shown as written with the works-cited entry under them.
- **Janet's choreography per part** (`Narrator.js`): she travels to a new spot, alternating sides (walks one time, teleports with sparkles the next); on her first appearance she pops in and waves; then she turns toward the text and opens an arm toward it while it appears. Clicking Janet makes her wave or twirl. She stays on stage between consecutive narrated steps (quote → analysis) and vanishes on other steps.
- **Text reveal** (`TextPanel.js`): each part is drawn once to a canvas with the system fonts; every word is a quad in one mesh; a shader reveals the words in order (rise, blur-to-sharp, accent glow settling to white) over a rounded "glass" bubble drawn with a signed-distance shader; sparkles (`Sparkles.js`) appear at each word. All of it lives in `stage.overlay`, a screen-space scene drawn after the 3D scene.
- **Layout:** inside `stage.viewRect` (the area not covered by UI). Wide: Janet in a side column, text in the rest. Tall/narrow (phones): Janet small at the bottom, text above. Text shrinks to fit; everything re-fits on resize.
- **Controls** (compact card at the bottom, mode `narration`): Continue (button, →, or click/tap on the stage: finishes the current movement or reveal first, then goes on; on the last part it becomes "Next step"), Previous (button, ←), and **Show text**, which shows the full text in the card (Janet stays; the stage text hides).
- **Completion:** the last part has fully appeared, or the full text was opened and scrolled to the end.
- **Monologue** (optional `monologue` field, prompt 10): the part that ends with the `after` sentence is closed there; then each line is its own part with the kind "janet": Janet walks or teleports to the centre of the free area, faces the viewer in her spotlight with a hand on her chest (`janet-self`), and the line appears in a speech bubble above her whose tail points at her (drawn in the same SDF shader). Then the step's text continues. The "Show text" view shows the step's own text only.
- **Backdrops** (optional `backdrop` field, prompt 10; registry `BACKDROPS` in `Narrator.js`, ids also in `BACKDROP_IDS` in `config.js`): a small 3D scene in the bottom centre of the free area, between Janet's two spots, scaled to a share of the screen (wide: 32% of the width / 36% of the height; phones: 46% / 24%, with Janet moved to the outer edges). The text region stops above it. It pops in, stays across consecutive steps with the same id (the loop does not restart) and shrinks away on any other step. **`sisyphus`**: low-poly mountain, boulder, Sisyphus (the existing figure); he pushes the boulder up the long slope (~10 s), it rolls back down, he slumps, trudges down in front of it and starts again (~18 s loop; reduced motion: a still pose mid-slope). While a part whose **words** (not its citation caption) contain "Sisyphus" is on screen, his HTML speech bubble shows `backdrop.speech` (his name label hides meanwhile); the live region reads it too.
- **Accessibility:** each part is announced through an `aria-live` region; the full text is real HTML; `prefers-reduced-motion` → no walking, sparkles or rising words (parts fade in). Without WebGL these steps fall back to the plain reading card.
- **Theme:** chip and glow color per kind, all blues since prompt 8: quote sky blue, analysis periwinkle, janet cyan plus a pale-blue spotlight beam and floor glow on Janet.

---

## 11. UI, glassmorphism, responsive

- **Layers:** `#stage` (canvas) → `#labels` (CSS2D) → `#app` (UI; empty areas pass pointer events through to the canvas).
- **Glass** (`.glass`): smoky-navy translucent gradient (darkened in prompt 7 so white text stays readable over the bright neighborhood) + `backdrop-filter: blur(18px) saturate(150%)` + light edge + soft shadow. Used only on large panels (top bar, sidebar, step card, nav bar, dialogs), never on small repeated elements, because backdrop blur re-blurs the live canvas every frame. Blur drops to 10px on phones. Solid fallback when `backdrop-filter` is unsupported or `prefers-reduced-transparency` is set.
- **Screens** (`#app[data-screen]`): `landing` (Begin / Continue / Review), `step`, `complete`. **Step modes** (`data-mode`): `reading` (centered card), `video` (wide card; the 16:9 frame fits the window), `scene` (compact card at the bottom so the 3D shows), `narration` (compact control card; Janet and the text use the stage). In `scene` and `narration` modes the empty part of the step screen passes clicks through to the stage.
- **Layout:** ≥ 1024px: top bar + permanent sidebar (modules labeled only "Module 1", "Module 2", "Module 3", with locked/open/complete states, and the step list of the current module; the full module title appears above the step card). < 1024px: sidebar becomes a drawer (menu button, scrim, Esc closes, `inert` when closed). < 768px: icon-only buttons, smaller labels, tighter spacing, and the top-bar title wraps to two lines instead of being cut off.
- **Accessibility:** real buttons, 44px touch targets, `:focus-visible` rings, focus moves to the new step's content, `aria-live` announcements, native `<dialog>` for Works Cited (focus kept inside, Esc closes), `prefers-reduced-motion` honored. System font stacks only (no font downloads).
- **Works Cited:** entries in the file's order, exactly as written (no sorting, no corrections), hanging indent, `*titles*` in italics if the authors mark them. `[PLACEHOLDER]` entries are hidden from visitors; dev mode lists them at the end, marked. Quote captions show the linked entry in full.

---

## 12. Progress and navigation (`src/state/progress.js`, `src/ui/App.js`)

- Module 1 is always unlocked; module N unlocks when all steps of the earlier modules are complete. The quiz is each module's last step, so passing it is what unlocks the next module. Inside a module, step K opens once steps 1..K-1 are complete. **Next is disabled until the current step is complete** (a hint explains why); on the last step it reads "Finish".
- Progress is saved in `localStorage` (`mol-final:progress:v1`, version suffix bumps if the shape changes); keys that no longer exist in the content are ignored. "Continue" resumes at the first incomplete step.
- The URL hash mirrors the open step (`#/<moduleId>/<stepId>`) via `history.replaceState`; deep links to locked steps are ignored.

---

## 13. Developer mode (`?dev=1`)

Unlocks every module, shows the FPS counter (fps, CPU ms/frame, draw calls, triangles, or pause reasons), a jump-to-any-step menu, **Complete step** and **Reset progress** (which also reopens the current step), a **Skip quiz (dev)** button on every quiz, and the count of content problems found at startup. Dev progress lives in memory only (real saved progress is never touched). Next-button gating still applies so completion rules can be tested. `DevTools.js` is lazy-loaded (regular visitors never download it); `window.__orientation` exposes `{ app, stage, progress, content, input, animations, interactions }` for console debugging.

---

## 14. Design decisions (with reasons)

| # | Decision | Why |
| --- | --- | --- |
| 1 | Vite + plain JS, no UI framework | Small bundle, nothing to learn beyond JS/DOM, as requested |
| 2 | three.js in its own chunk | Its file hash survives app changes, so returning visitors keep it cached |
| 3 | All URLs via `BASE_URL` helpers | Identical paths on localhost and GitHub Pages |
| 4 | Load every JSON file up front, in parallel | Files are tiny; lets startup validation check every quote's source |
| 5 | `fetch(..., { cache: 'no-cache' })` for JSON | GitHub Pages caches for 10 min; revalidation keeps content in step with new code |
| 6 | Added `site.json` | Keeps landing/completion text out of code ("all content lives in /public/json") |
| 7 | Text/quote steps complete when scrolled to the end | Mirrors orientation modules without inventing timers |
| 8 | Placeholder or failed video counts as complete | Testing is never blocked and users can never get stuck |
| 9 | `mustWatch` seek guard; no autoplay; no PiP/download | Enforces watching; predictable start; no detached video outliving its step |
| 10 | Named pause reasons for the render loop | Video, hidden tab and context loss can't resume each other's pauses |
| 11 | 66% frame-skip limiter | Never stutters 60–90 Hz screens; halves 120 Hz+; saves laptop battery |
| 12 | View insets + FOV widening | 3D content stays centered in the visible area on every screen shape |
| 13 | Blob shadows, sprites, no shadow maps | Keeps 60 fps headroom on integrated GPUs |
| 14 | Glow orbs in the background (replaced in prompt 7 by the neighborhood, see 63) | Glassmorphism needs colorful content behind the frosted panels |
| 15 | One rig, identity rest pose, +Z forward, camelCase joints | Any move plays on any character; names are valid three.js track paths |
| 16 | Per-character materials, shared geometry | Individual effects (hit flash, fade) without extra GPU memory |
| 17 | Neutral grey skin for all; arbitrary colors/proportions | Avoids Claude making representation or interpretive choices; authors decide |
| 18 | CSS2D HTML labels without blur | Sharp text at any pixel ratio; cheap per frame |
| 19 | Moves as data + baked easing + scaled position keys | Reusable across builds; smooth motion despite linear quaternion tracks |
| 20 | Promise-returning one-shots | Choreography can be written with `await` instead of nested callbacks |
| 21 | Input contexts with a stack, `code`-based keys, timestamps | One module for keys + buttons; layout-independent; timing windows for the fight |
| 22 | Scene registry with one index file | One place lists every valid id; JSON stays declarative |
| 23 | Native `<dialog>` for Works Cited | Built-in focus trap, Esc, backdrop |
| 24 | localStorage progress; dev mode in memory | Orientation-style resume; testing never corrupts real progress |
| 25 | Hash deep links with `replaceState` | Refresh keeps your place; browser Back doesn't fight the gated flow |
| 26 | Lazy-loaded dev tools | Zero cost for regular visitors |
| 27 | `validate-content.mjs` in CI; deploy fails on errors | Uncited quotes, missing files, oversized/non-faststart/non-H.264 videos never reach the live site |
| 28 | Actions: checkout@v7, setup-node@v7 (Node 22, npm cache), configure-pages@v6, upload-pages-artifact@v5, deploy-pages@v5 | Latest majors (Dec 2026); deploy from `dist/` without a gh-pages branch |
| 29 | No Git LFS for videos | Pages + LFS quotas are fragile; 50 MB files are fine in plain git |
| 30 | README.md added | Human setup steps on the GitHub repo page |
| 31 | Module ids `module-1..3`, independent of titles | Titles can change without breaking URLs, file names or saved progress; new ids also ignore progress saved against the old test steps |
| 32 | Sidebar shows only "Module N"; the number circle was removed | Requested label; the circle repeated the same number |
| 33 | Segments are plain consecutive steps checked by `npm run validate`, not a new nested structure | Any number of segments works with the existing navigation, gating and progress |
| 34 | `analysis` shares the text renderer | Same `body` field and reading layout; a separate type lets the sidebar label it and validation check segment order |
| 35 | Whole quiz on one page, submit only when all 5 are answered | Fewer clicks; nobody fails by skipping a question by accident |
| 36 | A failed quiz resets right away and shows only the score | Requested reset; the retake uses the same questions, so showing which were wrong would give answers away |
| 37 | An unavailable quiz blocks instead of counting as complete | The 4/5 requirement must not be skippable by a network error; CI keeps broken quiz files off the live site |
| 38 | `passScore` is in each JSON file; 5 questions and 2–4 choices (4 until prompt 14) are constants (`QUIZ_RULES`) | The authors can see the pass mark next to the questions; the fixed shape is checked in one place |
| 39 | Module 3 had only its quiz step until prompt 12 (see 82) | The sword fight was explicitly deferred; an unregistered interaction would log errors |
| 40 | Narration is global by step type (`quote`, `analysis`, `janet`) | "Janet should appear at every quote and analysis step"; no JSON changes needed |
| 41 | Text revealed in WebGL: canvas-drawn words, one quad per word, shader reveal | A true Three.js text reveal with crisp system fonts, no font downloads or extra libraries, one draw call per part |
| 42 | Parts split automatically (paragraphs, then sentences, max 40 words) | Avoids big blocks without asking the authors for special markup; words are never altered |
| 43 | User-paced parts (Continue / → / click), not timed | Reading speeds differ; nobody waits or gets rushed. A click first finishes the current animation |
| 44 | One persistent narrator; Janet crosses to the other side for each part | Continuity across quote → analysis, and visible "traversing" of the screen |
| 45 | Walk and teleport alternate | Variety, and the teleport keeps long trips short; teleporting nods to the show without copying anything from it |
| 46 | Layout from `viewRect` + floor raycasts; Janet sized by bisection on screen height | Janet and the text never sit under the sidebar or the card, on any screen shape |
| 47 | Text also as `aria-live` and "Show text" HTML; WebGL fallback to the reading card | WebGL text is invisible to screen readers and some devices |
| 48 | Detail styles in the shared rig, used only by Janet | "Slightly more realistic" without breaking clip reuse or changing the other figures |
| 49 | `janet` step type (`body`) with a spotlight | The requested Janet-specific portion; where it goes in a module is the authors' decision |
| 50 | No sound (no "ding") | Autoplay rules and classroom settings; easy to add later with WebAudio |
| 51 | Module 1 JSON generated from the prompt text and checked substring-by-substring | Guarantees the authors' words are placed exactly, with no retyping errors |
| 52 | Segments may have several quotes | Segment 1 pairs de Beauvoir with West; each quote keeps its own works-cited link |
| 53 | Conclusion is an `analysis` step with id `conclusion` | Janet narrates it like the rest; content order is exactly the prompt's |
| 54 | Quotes with their own marks/citation shown verbatim | Adding marks or a second page number would change how the authors' citations read |
| 55 | "720p" = shorter side ≤ 720 px | Portrait phone clips (540×960) are lighter than 720p; the old height check wrongly rejected them |
| 56 | Video frame follows the file's aspect ratio | Portrait interviews fill the card's height instead of a narrow strip in a 16:9 box |
| 57 | Clips renamed `dann-interview-clip-NN.mp4` | The project's lowercase naming rule; the clip number from the original name is kept |
| 58 | One works-cited id per author, all `[PLACEHOLDER]` | Every citation links to an entry now; writing MLA entries is the authors' work |
| 59 | Quotations up to 70 words stay in one part; "…" is not a sentence end | Splitting a quotation mid-sentence (Christopher's quote) reads badly |
| 60 | Works Cited shown in the authors' order with no automatic sorting (replaces the alphabetical sort from prompt 1) | It is their completed page; re-sorting or "fixing" entries would change their work |
| 61 | `[PLACEHOLDER]` works-cited entries hidden from visitors, listed in dev mode | The completed page stays clean while missing sources stay visible to the authors |
| 62 | Entries built from the prompt by script and compared to it exactly | Same exact-copy guarantee as the Module 1 text |
| 63 | Good Place-style neighborhood of simple original shapes (trees, houses, lamps, clouds, butterflies) | Recognizable, bright, whimsical mood without copying any set, logo or asset from the series |
| 64 | Time of day per module, cross-faded | A background that visibly changes through the course while staying calm enough to read over |
| 65 | Frozen-yogurt shop small, back right, half behind one tree, with a clear sight line otherwise | An easter egg: findable but never the focus |
| 66 | Smoky-navy glass, dark pill behind the module title, firmer narration bubble | White text must stay readable on a bright, colorful scene |
| 67 | `NeutralToneMapping` instead of ACES | ACES muted and darkened the pastel palette |
| 68 | Warm, neutral ground bounce light | A green ground bounce tinted the grey skin of the figures |
| 69 | Instanced meshes for all repeated scenery | The whole neighborhood stays around 35 draw calls, keeping 60 fps |
| 70 | **Blue, not purple** (prompt 8): accent gradient `#8ab4ff → #4fd1ff`, navy glass, ice-blue titles, blue chips/bubble glows/sparkles/spotlight/favicon, blue dusk and sunset skies, periwinkle instead of lavender in trees, roofs, houses and butterflies | Robert asked for the purple accents to become blue. Character costumes (Janet's purple outfit, de Beauvoir's top) were left alone: they are identifying colors, not accents. Keep new UI colors in the blue family |
| 71 | The Works Cited `<dialog>` sets `pointer-events: auto` (and its list `min-height: 0`) | It lives inside `#app`, whose `pointer-events: none` it inherited, so its close button, scrollbar and wheel did not work (fixed in prompt 9). Any new overlay inside `#app` needs the same |
| 72 | No video forces watching anymore (`mustWatch: false` everywhere, validation rule removed, feature kept) | Robert's request: forced watching makes grading harder |
| 73 | Monologue as an optional field of a narrated step, inserted after an exact sentence of its text | Places Janet's lines exactly "after this sentence appears" without splitting the authors' analysis into separate steps; validation guarantees the sentence exists once |
| 74 | Monologue: Janet centered, spotlight, hand on chest, speech bubble with a tail | Robert asked that it be clear she talks about her own experience by centering her; the tail and gesture make the bubble read as her own speech |
| 75 | A single line break ends a part in analysis/janet text | The authors write paragraphs with single line breaks (Module 2); a paragraph change is the natural pause |
| 76 | Backdrops as a small registry used by narrated steps, Sisyphus first | "During this section" means while Janet narrates the quotes and analysis; one scene stays across the section's steps instead of restarting |
| 77 | Sisyphus scene: simple low-poly mountain with a straight slope, existing Sisyphus figure, boulder rolls back down and he trudges after it | Recognizable myth without elaborate modeling, as asked; he descends in front of the boulder so he never walks through it |
| 78 | Sisyphus speaks when the part's words (not its citation) mention him | The quote captions cite "The Myth of Sisyphus", which would otherwise trigger the bubble on every Camus quote |
| 79 | Sisyphus's line left `[PLACEHOLDER]` | What a literary character says in the submitted site is the authors' language under the course policy (section 1) |
| 80 | Module 2 clips re-encoded to 720p H.264 (HDR intro tone-mapped, question 1 clips joined) | The site's video rules (under 50 MB, 720p, H.264, faststart); HEVC/HDR does not play everywhere; Robert asked to combine MOL_1 and MOL_1.1 |
| 81 | An analysis may follow an analysis; a video after a text step is an intro clip | Module 2's conclusion follows question 4's analysis, and its intro has its own video |
| 82 | Module 3: intro text → sword fight → conclusion (text, `[PLACEHOLDER]`), no quiz; the quiz rule became "at most one, last" | Robert's structure for Module 3; the conclusion is a plain text step because Janet's analysis steps must follow a segment |
| 83 | Sword fight data in `public/json/interactions/swordfight.json`, checked by `npm run validate` | Requested data file; content stays in JSON and a typo in a clip name never reaches the live site |
| 84 | The 12 clips in one module, registered as `swordfight:<name>` | Requested names and one clip module; the prefix keeps the fight's guard "idle" from replacing every other figure's idle |
| 85 | Sword mounted in line with the forearm (10° grip tilt), flat side to the camera | "Attached to the end of the right lower arm": the blade continues the arm, so swings and blocks read clearly from the side; the default socket mount held it at a right angle |
| 86 | Beats wait for both clips; input disabled meanwhile; one button + Space through the input module | Exactly the requested controls: one step per press, no timing |
| 87 | Disarm and drop: the sword is re-parented to the scene with `attach()` and animated along an arc to the ground | Requested ("removed from the Power character and added to the scene"); attach() keeps its world size and position so nothing jumps; Love's dropped sword falls the same way |
| 88 | Small root slides for pushback, recoil and Love's step forward | "Pushed back a step" needs real travel; the shared clips only move joints |
| 89 | Dev "Skip fight" fast-forwards the remaining beats (12×) | Requested skip button; fast-forwarding ends in the true final state (swords on the ground) instead of faking it |
| 90 | Captions: the two lines under each beat's heading, joined by a line break; headings not shown | Each beat has one caption field; the headings ("Block", "Forgive step") named the beats rather than adding text |
| 91 | Love and Power colors chosen by Claude as arbitrary identifiers | The prompt asked for colors in the data file but named none; like every figure's colors they carry no meaning and are the authors' to change |
| 92 | Stale-page guard: each build's id is in `index.html` and `version.json`; a mismatch reloads the page once with `?v=<id>` before content loads (prompt 13) | Pages lets browsers keep `index.html` for 10 minutes while JSON is always revalidated, so right after a deploy old code met new content ("No interaction is registered as \"swordfight\""), or an old page could point at deleted script files. A sessionStorage flag prevents reload loops; `?v` is removed again once the page is current |
| 93 | Quiz questions may have 2 to 4 choices (was exactly 4) | The authors' Module 2 has a True/False question; letters A, B... still follow the order, so "B and C" answers stay correct |
| 94 | Quiz JSON built from the prompt by script; the "(c)" mark becomes `correctIndex` and is removed from the choice | Exact-copy guarantee for the authors' questions; leaving the mark in would give the answer away |
| 95 | Fight clips stretched by one tempo factor (1.6×) instead of rewriting every key | "Increase the duration of each animation": one number keeps clips, events and slides in sync and is easy to tune |
| 96 | More travel: start farther apart, close in for blows, fall back after them | "Move around the space a little more" while keeping every blow at the reach of Power's sword |
| 97 | Arena built as a scene-owned set, with the environment's `setScenery()` hiding the neighborhood | "Just the sword fight tab": the set lives in `stage.content`, so it disappears with the step, and the shared sky, lights and particles keep the module's dusk mood |
| 98 | Posters made from a frame of each clip | They come from the authors' own footage (no new content), show something before a video loads, and fill the last required poster fields |
| 99 | Completion texts still `[PLACEHOLDER]` are hidden from visitors, shown in dev mode | Same approach as Works Cited: the live site never shows the token, while the authors still see what is missing |

Open decisions for the authors (no defaults should be assumed): video captions (transcripts; Rodica's interview needs the English translation); italics for titles in works-cited entries (`*Title*`), if wanted; video posters and captions (Modules 1 and 2); Love's and Power's colors (`swordfight.json`); character colors/proportions/skin representation (including Janet's costume colors); where the `janet` step(s) go; when to remove the test scenes (`dev-rig-showcase`, `dev-input-test`, `moves.dev.js`).

---

## 15. Chat log format (`chatlogs.md`)

Append (never rewrite) one entry per prompt:

```
## Entry N

**Prompt received:** YYYY-MM-DD HH:MM:SS TZ (UTC±hh:mm)

### Prompt (verbatim)
<the complete prompt, in a fenced block>

**Response given:** YYYY-MM-DD HH:MM:SS TZ (UTC±hh:mm)

### Response (verbatim)
<the complete final response text>
```

Get timestamps from the shell (`date "+%Y-%m-%d %H:%M:%S %Z (UTC%z)"`). Write the entry after the work is done and before sending the response, and make the logged response identical to the one sent.

---

## 16. Deployment

1. One time: GitHub repo → **Settings → Pages → Source: GitHub Actions**.
2. Every push to `main` runs `.github/workflows/deploy.yml`: `npm ci` → `npm run validate` → `npm run build` → upload `dist/` → deploy. It can also be started manually (Run workflow). Deploys never overlap (concurrency group `pages`).
3. The repository must keep the name `mol-final-robert-charlie`, or `base` in `vite.config.js` must change with it.
4. Dotfiles (e.g. `.gitkeep`) are not uploaded by `upload-pages-artifact` v4+; nothing depends on them.
5. **Stale pages after a deploy** (prompt 13, `buildStamp()` in `vite.config.js`): the build writes `dist/version.json` (`{ "build": <first 12 characters of GITHUB_SHA, or local-<time>> }`) and an inline script in `index.html` with the same id. Before the app loads its content (`main.js` awaits `window.__buildCheck`) the script fetches `version.json` without cache; if the ids differ it reloads once with `?v=<new id>`. Visitors therefore never run the previous build's code against new JSON. Pages that were already open before this guard existed (the "Prompt 11" deploy and older) need one manual refresh. The dev server does not use it.
