# AGENTS.md — Terminal Portfolio

Persistent instructions for any agent working in this repository.

**Read this file first. It is the entry point. Everything below tells you what to
read next, in what order, and why.**

---

## 1. One-file onboarding

If you have budget for **exactly one file**, read:

```
public/index.html
```

It is the only file that contains every section of the page, every element id,
and the load order of every script. From it you can derive the whole project:

| What you learn | How |
|---|---|
| Every section and its element ids | The `<section id="...">` blocks in document order |
| Which script owns what | The `<script>` tags at the bottom, in order |
| Which stylesheet controls what | The `<link rel="stylesheet">` tags in `<head>` |
| What the terminal accepts | The `data-cmd` hints and the `id="terminal-*"` hooks |

After `public/index.html`, read these files it loads, in this order:

```
public/terminal.js        → the shell: command parsing, history, tab completion, rendering
public/public-content.js  → the content every command answers with (one object, keyed by command)
public/app.js             → the page itself: sections, carousel, todo, tools, robot
public/scenes.js          → the large scenes: opening, road, project cards, Last Call (styled by scenes.css)
public/sections.js        → Skills, Education and readme.txt (styled by sections.css)
public/styles.css         → all styling for the above
```

Page-wide animation lives in `public/motion.css`. Read `public/theme-dusk.css`, `public/theme-light.css` and `public/jarvis.js` only when a task touches
them.

---

## 2. What this project is

A recruiter-facing "mini-OS" portfolio for **Rajanya Sarker Shounak**.

- **Vanilla HTML, CSS, JavaScript.** No framework, no TypeScript, no build step,
  no package manager. GSAP, ScrollTrigger and Lenis are kept in
  `public/vendor/` for animation.
- **Run by a single file.** `node serve.js` serves the page and Jarvis's API,
  with the key from `.env` (ignored by git, never to be printed or committed)
  → open <http://localhost:5500/>.
- **Everything is local.** All content is hand-written in
  `public/public-content.js`. The one runtime call is Jarvis's
  typed question to `/api/ask` (`api/ask.js`). The API key is an environment
  variable and must never appear in `public/` or in the repository.
- **One file per concern, no build.** If you add a file, link it directly from
  `public/index.html`.

---

## 3. The terminal

The terminal is the centre of the page and the most-edited subsystem.

**Shape:** the shell lives in `public/terminal.js`; every command's *content*
lives in `public/public-content.js`. Keep it that way — a new command should
normally mean one content entry plus one handler, not logic inline in the
renderer.

**Supported commands:** `help`, `whoami [--verbose]`, `ls`, `pwd`, `tree`,
`work`, `projects`, `open`, `skills`, `education`, `museum`, `cat readme.txt`,
`cv`, `contact`, `theme`, `ask`, `clear`.

**Rules the terminal must keep:**

1. **Read-only and allowlist-only.** Every command is matched against a fixed
   allowlist. There is no shell, no `eval`, no arbitrary execution, and no
   command that changes state on disk.
2. **The echoed command line must be a different colour from its response.**
   The echo uses the prompt colour; the response body uses the body-text
   colour. Do not let a theme collapse these two to the same value.
3. **Themes:** Charcoal (default), Deep and Light. `theme deep` / `theme light` /
   `theme charcoal` switch between them, a device in light mode starts on Light, and the switch must survive a reload.
4. **Suggestion chips** sit under the input. They are suggestions only — the
   text is inserted into the input, never auto-run.
5. **Tab completion** works on both command names and their arguments.
6. `open` targets are a fixed set of project ids and section ids. A target that
   is not in the allowlist does nothing but print an error.

---

## 4. The Museum carousel

The certificates are exhibits on a gallery wall that scrolls on its own.

**The rule:** **only a certificate image pauses the wall.**

| Pointer position | Wall |
|---|---|
| Over a certificate **image** | **paused** |
| Over the frame's padding | moving |
| Over the plaque / date | moving |
| Over the gap between exhibits | moving |
| Touching a certificate | **held still for the duration of the touch** |
| Leaving the carousel | moving |

**How it works** (`initCarousel()` in `public/app.js`):

- The track holds two copies of the exhibit set and is translated left by a
  running `offset`. When it has travelled one set width, `offset` is reset —
  the seam is invisible because the second copy sits exactly where the first
  was.
- Pause is decided **every frame**, not by `mouseenter`/`mouseleave`. The wall
  is moving, so a pointer resting on a certificate slides off it within a few
  frames, and the leave event that follows would restart the wall instantly.
- The pointer's screen x is converted to **track space** (`pointer.x - offset`; `offset` is negative)
  and compared against the pictures' track-space bounds
  (`pictureLefts`/`pictureRights`, captured in `measurePictures()`). This makes
  the answer independent of how far the wall has already travelled.
- The **vertical** test uses each picture's live rect, because that is what
  changes when the page scrolls.
- `measurePictures()` must be re-run whenever the layout changes: after fonts
  load, on window `load`, on `resize`, and when the carousel intersects the
  viewport.

**If you touch this code**, re-run the pointer journeys in §6. A change that
looks correct but lets the frame padding pause the wall is a regression.

---

## 5. Verification

`verify.js` is the project's test suite. It drives a real browser over CDP.

```sh
node --check public/app.js
node --check public/terminal.js
node --check public/public-content.js
node --check verify.js
node verify.js http://127.0.0.1:5500/
```

**The server must be running** for the last command.

**Rules for this repo:**

- A check is only evidence if it **executed**. A suite that reports zero cases,
  or only skips, has proved nothing.
- When you add behaviour, add a check to `verify.js` in the same change.
- Checks assert **observable behaviour** — what a visitor sees — not the shape
  of the implementation.
- The suite writes screenshots to `.verify-shots/` and a JSON result to
  `.verify-results.json`.

**A note on browser probes:** the page scrolls **smoothly**
(`scrollIntoView` follows the CSS `scroll-behavior`). Any probe that places a
pointer must wait for the scroll to settle first, or it will measure a
certificate that has already slid out from under the pointer. This has
produced several false "the pause is broken" readings.

---

## 6. Definition of done

A change is done when:

1. `node --check` passes for every file you edited.
2. `node verify.js http://127.0.0.1:5500/` passes, and you have read the
   case count.
3. For carousel work, the real-pointer journeys pass:
   image pauses · padding moves · plaque moves · gap moves · leaving resumes ·
   touch holds.
4. You have looked at the screenshot the suite captured.
5. `README.md` still matches the code — the command list, the theme names, and
   the verification totals are all stated there.

---

## 7. House style

- Match the surrounding code: `var`, function expressions, two-space indent,
  no semicolon-free style.
- Comments explain **why**, not what. The existing code explains the *reason*
  for a non-obvious decision in a short paragraph above it.
- Keep the palette in `public/styles.css` as the single source of truth; do not
  hard-code colours in scripts.
- No dependencies beyond the three files in `public/vendor/`. Anything that
  moves must have a still, fully visible state for reduced motion.

---

## 8. Reference

- **Live:** <https://portfolio.rishit.site/> — the deployed reference.
- **Local:** <http://localhost:5500/>
- **Commits:** the project history is a readable changelog. `git log --oneline`
  shows what each revision changed.
