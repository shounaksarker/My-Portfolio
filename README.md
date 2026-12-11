# Shounak — portfolio

A static portfolio site for **Rajanya Sarker Shounak**, Software Engineer II at Pathao.

Semantic HTML, ordinary CSS and vanilla JavaScript ES modules. No TypeScript,
JSX, framework, animation library, canvas or third-party font request.

---

## Quick start

```bash
npm install     # once — installs playwright-core and sharp
npm start       # build + serve → http://localhost:4321
```

`npm start` builds `public/` and starts the static server. Open the printed URL
in a browser.

### Running the pieces separately

```bash
npm run build              # generate public/index.html and public/experience/index.html
npm run serve              # serve public/ at http://localhost:4321
npm run serve -- 3030      # serve on a different port
```

To rebuild while the server is already running, just run `npm run build` again
— the server reads `public/` from disk on every request, so a refresh shows the
new build.

**Requirements:** Node 18+ works for the build; Node 20+ is needed for
`npm run images` (sharp).

---

## Commands

| Command | What it does |
|---|---|
| `npm start` | build + serve |
| `npm run build` | generate the static site into `public/` |
| `npm run serve` | static server with gzip/brotli on port 4321 |
| `npm run check` | verify every internal and external link resolves |
| `npm run test` | 79 interaction acceptance checks in headless Chromium |
| `npm run test:sprint1` | 39 Sprint 1 checks (fonts, motion, boot, Bangla) |
| `npm run images` | regenerate the AVIF/WebP exhibit thumbnails |
| `npm run fonts` | download the self-hosted woff2 faces |
| `npm run shoot` | screenshots at every breakpoint into `screenshots/` |
| `node scripts/test-sprint2.mjs` | 61 Sprint 2 checks (section themes, terminal, mobile) |
| `node scripts/measure.mjs` | transfer size, LCP, CLS, FCP |

The test scripts need the server running. Start it in one terminal, then run
the checks in another with `BASE_URL` pointed at it:

```bash
npm run serve -- 3030 &
BASE_URL=http://localhost:3030 node scripts/test-sprint2.mjs
```

`BASE_URL` defaults to `http://localhost:4321`, so if you serve on the default
port you can omit it.

---

## Layout

```
src/
  content.js          single public content source — projects, roles, skills,
                      exhibits, workshop and the assistant's answers
  styles.css          tokens, typography, wrapper, header, buttons
  components.css      hero, robot, terminal, projects, workshop, museum, Jarvis
  studio.css          the six section themes (scoped per section id)
  experience.css      the /experience timeline
  js/
    app.js            entry point: menu, headline cycle, workshop, readme,
                      copy-email, lightbox, deep links, theme restore
    motion.js         scroll reveals, hero parallax, the idle orbit drift
    terminal.js       allowlist command interpreter (never evaluates input)
    themes.js         section/page mood themes and localStorage persistence
    jarvis.js         dialog panel, voice, focus management
    jarvis-intents.js curated intent map: English, বাংলা, Banglish
scripts/
  build.mjs           static site generator
  serve.mjs           static server with gzip/brotli
  optimize-images.mjs AVIF/WebP generation
  get-fonts.mjs       downloads the self-hosted woff2 faces
  check-links.mjs     link verification
  test-interactions.mjs, test-sprint1.mjs, test-sprint2.mjs
  measure.mjs, shoot.mjs
assets-source/        original exhibit images (not published)
public/               build output — this is what you deploy
```

**The shared content file is `src/content.js`.** The terminal, the workshop and
the Jarvis assistant all read the same IDs from it, so there is one vocabulary
across the site. Editing it and running `npm run build` updates every page.

---

## Routes

| Route | File | Notes |
|---|---|---|
| `/` | `public/index.html` | Full text and links in the first response |
| `/experience` | `public/experience/index.html` | Refresh works on a static host with a directory-index rule |

If your host does not map `/experience` to `experience/index.html`, add a
rewrite so a direct refresh resolves.

---

## Deploying

`public/` is the deployable folder. It has no build-time dependencies and no
server-side code.

---

## Features

### Section identity

Every major section carries its own palette, display face and motion signature.
The rules are scoped by section id in `src/studio.css`, so they override the
page-level tokens without needing extra selectors.

| Section | Palette | Display face |
|---|---|---|
| `#experience` | slate / amber | Chakra Petch (technical) |
| `#projects` | dark terminal phosphor | JetBrains Mono |
| `#education` | warm paper / ink | Instrument Serif |
| `#workshop` | copper pegboard | Chakra Petch |
| `#museum` | charcoal / gold | Instrument Serif |
| `#contact` | lilac accent | Instrument Serif |

### The marker voice

Section headings are written, not typeset. They use **Permanent Marker**, a
marker pen, at display size — a display serif is refined but it has no voice
at sixty pixels, and a marker does. The scale and tracking are pulled in
slightly because the marker is wider than a serif at the same size.

Sentences keep the serif. The `/experience` page title and the closing line
are read, not labelled, so they stay in Instrument Serif.

### The education band

The education section is a sheet of ruled paper on a wooden desk:

- the heading is written in marker, the sub-line in Caveat handwriting
- the sheet has a red margin line, blue rules and a torn spiral binding
- the degree and the two secondary schools are index cards held with tape
- a dashed line runs through the stops from school to software
- a coffee ring and a pencil sit on the desk around it

On a phone the sheet narrows, the cards stack, the timeline turns into a
vertical dashed line down the margin, and the desk props are dropped.

### Page moods

The terminal's `theme` command re-tints the shared surfaces — paper, ink,
accent, terminal ground — without touching the section identities.

```
theme              # list the moods
theme phosphor     # switch to green glass
theme noir         # switch to monochrome
```

| Mood | Look |
|---|---|
| `lilac` | the house mood (default) |
| `phosphor` | green glass terminal |
| `amber` | warm CRT |
| `noir` | monochrome, all night |

The choice is stored in `localStorage` under `shounak.theme` and restored on
the next visit.

### Terminal commands

The terminal is an allowlist interpreter. It never evaluates the input.

| Command | What it does |
|---|---|
| `help` | list every command |
| `ls` | list the sections of the site |
| `pwd` | print the working directory |
| `tree` | draw the site structure |
| `whoami` | short profile |
| `whoami --verbose` | the full profile |
| `work` | the experience stories |
| `projects` | the project cards |
| `open <target>` | resolve a project, section or experience story |
| `skills` | the skill list |
| `education` | the education timeline |
| `museum` | the museum exhibits |
| `cat <file>` | read a file |
| `cv` | the CV link |
| `contact` | contact details |
| `theme [mood]` | switch the page mood |
| `ask <question>` | open Jarvis with the question and answer |
| `clear` | clear the output |
| `kill -9 1` | panic the terminal, then reboot it |

### Keyboard affordances (desktop)

| Key | Action |
|---|---|
| `Tab` | complete a command or argument; press again to cycle through matches |
| `Ctrl+R` / `Cmd+R` | reverse history search |
| `Ctrl+L` / `Cmd+L` | clear the output |
| `↑` / `↓` | walk the command history |

The terminal boots by typing its startup lines. Clicking or typing in it skips
the boot.

### On a phone

The whole command set is available as tap targets under the prompt — a phone
has no Tab key and no Ctrl+R, so nothing depends on the keyboard. The
keyboard-only affordances are not advertised there.

---

## Notes

- The CV is a local PDF at `public/assets/cv/CV_Shounak-Software_Engineer.pdf`.
  The header link opens it directly.
- Only the two personal projects with a verified live destination carry
  links. Fintracker has no public repository, so its card is text-only.
- The exhibit images are authentic: the E-sheba presentation photo and the two
  Coursera certificates, cropped and served as AVIF/WebP.
- Fonts are self-hosted in `public/assets/fonts/` — Instrument Serif, Caveat,
  Chakra Petch, Hind Siliguri, JetBrains Mono, Permanent Marker and
  Courier Prime. No third-party font request is made at runtime.
