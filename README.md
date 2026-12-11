# Terminal Portfolio

A recruiter-facing "mini-OS" portfolio for **Rajanya Sarker Shounak** — built with
vanilla HTML, CSS and JavaScript. No frameworks, no TypeScript, no build step, no
dependencies, no network calls, no API keys, no paid services.

```sh
python3 serve.py --host 127.0.0.1 --port 5500
```

Then open **http://localhost:5500/**. Stop it with `Ctrl+C` in the same terminal.

---

## What it is

An ink-and-paper workstation: charcoal and warm off-white, one muted sage
accent, crisp borders, restrained typography, asymmetrical editorial spacing.
No saturated colour, no neon, no gradients, no glow, no frosted glass, no
placeholder images, no generic card grid.

**Layout, top to bottom**

| Section | What it does |
|---|---|
| Hero | Cycled headline — the `<h1>` always reads **“I write code that…”** — with an expressive inline-SVG robot labelled **Ask Shounak** |
| Dock | Compact icon rail: terminal, todo, ask, GitHub, LinkedIn, email |
| **Workstation** | Terminal and `todo.txt` side by side, immediately below the hero; `readme.txt` cat panel alongside |
| Experience | Pathao and Devfirm roles as a dot-and-line timeline — the short job list stays pinned while the records scroll |
| Education | A dark wood desk with a torn paper sheet on top — the degree and the two earlier records as pastel index cards (cream, mint, pink) held down with plain yellow tape, over a blue dashed timeline from SSC to Software with a round *engineering notebook* stamp |
| Workshop | Three working tools: **Base64 converter**, **JSON formatter**, **Regex tester** |
| Museum | The real certificates, framed as exhibits on a gallery wall, each with its own plaque |
| Last Call | A visible, plain contact block: **email, GitHub, LinkedIn** |

The page scrolls like a normal document. Every section is reachable and usable
on desktop and on a phone.

Each world carries its own display face, the way the reference portfolio gives
every app a signature type — Bebas Neue for Experience, Archivo Black for
Projects, Share Tech Mono for Skills, Caveat for Education, Chakra Petch for
Workshop, Playfair Display for the Museum, Permanent Marker for `readme.txt`.
The fonts load from the Google Fonts CDN without blocking the first paint,
and every face has a system fallback behind it.

---

## Themes

The site ships **two themes**. A switch in the menu bar toggles between them,
and the choice is remembered in `localStorage`, so it survives a reload. The
theme is applied before first paint by a small inline script, so switching
never shows a flash of the other ground.

| | Default | Dusk |
|---|---|---|
| Ground | Plum `#211e29` | Deep indigo `#2b2a45` |
| Grid | Lilac dots, faded by a diagonal mask | Lilac dots |
| Light | Violet glow from the upper right | Violet glow from the upper right |
| Accent | Lilac `#d7b9ef` | Periwinkle `#9fb4f0` |
| Text | Cream `#fbf1df` | Cream, unchanged |
| Paper | Cream | Cream, unchanged |

The default theme reproduces the reference site at `localhost:3030`: a plum
ground with a violet glow over it and a fine lilac dot grid that fades in
along a diagonal. The grid lives on its own layer rather than on the
container, because a mask on the container would fade the hero copy along
with the texture — the text has to stay bright against the ground.

**Every section gets its own ground.** The default theme borrows the
reference's per-section palette, so each world is its own colour family and
scrolling from one to the next is unmistakable:

| Section | Ground | Family |
|---|---|---|
| Hero | `#211e29` | plum |
| Experience | `#1a1611` | near-black warm |
| Projects | `#17231d` | deep green |
| Skills | `#201b24` | plum-grey |
| Education | — | its own wooden desk |
| Workshop | `#1f1610` | deep wood brown |
| Museum | `#26202a` | plum-grey |
| readme | `#1b1720` | violet-black |
| Last Call | `#16121d` | violet-black |

The dusk theme keeps the smaller drift it had — a set of near-neighbour
indigos, where the largest gap between neighbouring sections is 13 units of
RGB. The Education section keeps its wood desk in both themes, because the
paper is the subject there.

The dusk skin lives in its own file, `public/theme-dusk.css`, so the default
theme's stylesheet is untouched when the dusk theme is not in use. The theme
only ever changes colour — no layout rule is themed, so contrast and spacing
are identical in both.

---

## Editing the content

**`public/public-content.js` is the only file you normally need to touch.**

It holds every string, every link, every piece of public data and every Jarvis
answer. The other files only render what they find there, and show an honest
placeholder rather than inventing copy when a value is missing.

| Key | Holds |
|---|---|
| `identity` | Name, role, tagline, headline rotator, summary, `whoami` |
| `contact` | Email, GitHub, LinkedIn, location, availability |
| `experience` | Roles, employers, dates, bullets |
| `projects` | Prizebond Checker, E-sheba, FinTracker — with honest `status` values and an illustration each |
| `skills` | Skill groups |
| `education` | Degree (`B.Sc.`), field (the full subject), institution, `displayYear`, `sourceNote`, plus `priorRecords` (HSC, SSC) and `timeline` |
| `exhibits` | Museum records — the real certificates, framed with their issuer and date |
| `workshop` | The three tool configs |
| `todo` | The `todo.txt` lines and their labels |
| `readme` | The cat panel body |
| `lastCall` | The closing contact block |
| `terminal` | Terminal metadata and per-command output bodies |
| `jarvis` | `suggested`, `quickIntents`, language keyword groups, answers |

**Keep `jarvis.suggested` and `jarvis.quickIntents` in sync** when you change a
starter question — the suggested buttons and the exact-match router read the
same strings.

| File | Role |
|---|---|
| `public/index.html` | Markup and low-level interface labels |
| `public/styles.css` | All styling, including the reduced-motion rules |
| `public/app.js` | Rendering, dock, todo, readme, workshop wiring |
| `public/terminal.js` | The read-only command terminal |
| `public/jarvis.js` | Intent matching, language detection, speech |
| `serve.py` | Allowlist static server |

Reload the browser after saving. No build, no install.

---

## The terminal

A **read-only** command terminal. It never touches a shell.

**Allowlist** — `help`, `whoami`, `experience`, `projects`, `open fintracker`,
`skills`, `contact`, `cat readme.txt`, `ask`, `clear`.

The parser does exactly two things: split the typed line into a command word
and an argument, then look the command word up in a hard-coded `switch` over
literal strings. Anything else is refused with a helpful message.

**No `eval`, no `new Function`, no `setTimeout(string)`, no dynamic import, no
arbitrary fetch.** `verify.js` scans the public source for all of these and
fails if any appear. Path traversal, `eval`-style input and `cat` of a
non-`readme.txt` file are each verified to be refused.

---

## Ask Shounak

A **local curated Q&A**, not a live language model. It answers from
`public-content.js` only.

- **English, Bangla and Banglish.** Language detection requires one strong
  marker or two weak markers; ambiguous input falls back to English.
  Matching is word-boundary aware.
- **Suggested questions** are rendered as buttons, each routing to its correct
  answer. `jarvis.quickIntents` provides exact-match routing for the seeds.
- **Unknown facts are admitted.** When nothing matches, it says so and offers
  the nearest topics instead of guessing.
- **Deep links** into the relevant section are attached where an answer has
  one.

**Speech**

- **The disclosure is a collapsed toggle.** One line reads "Optional voice,
  disclosed up front"; clicking it expands the disclosure smoothly, clicking
  again collapses it. The microphone and spoken-reply controls live inside
  that panel, so nothing about voice is on screen until it is asked for.
- **Speech synthesis is user-triggered only** — it starts from a click, never
  on page load.
- **Microphone input is opt-in** behind an explicit consent checkbox.
- Where `SpeechRecognition` is unavailable (notably Firefox, and Safari with
  partial support), the UI states that plainly and the text input remains
  fully functional. Nothing is silently degraded.

---

## Safety

- **No `eval`, no `new Function`, no string-based `setTimeout`** anywhere in
  the public source — checked by `verify.js`.
- **No API calls from the page.** Everything is local. The only outbound
  request is the Google Fonts stylesheet and the font files it pulls — the
  standard webfont CDN, which sets no identifier and carries no analytics.
  `verify.js` allows only those two origins and fails on anything else.
- **No API keys, no paid services, no external runtime data sources.**
- **The server serves an explicit allowlist**, not a directory listing:
  `/`, `/index.html`, `/styles.css`, `/theme-dusk.css`, `/public-content.js`, `/app.js`,
  `/terminal.js`, `/jarvis.js`, `/favicon.ico`. Everything else — including
  this README's siblings — returns **404**.
- **Private files stay out of `public/`.** `LOCAL_CONTENT_REVIEW.md`,
  `verify.js` and `.verify-shots/` live in the repository root and are
  unreachable over HTTP.

---

## Verified results

Measured by `verify.js` driving headless Chrome over CDP against the running
local server.

**328 checks passed. 0 failed.**

| Area | Result |
|---|---|
| Page title, H1 text and accessible name | ✅ “I write code that…” |
| H1 is the visible headline, exposed to assistive tech | ✅ not `aria-hidden`, not a hidden placeholder |
| Terminal — every allowlisted command produces output | ✅ 10/10 |
| Terminal — path traversal, unknown command, `eval` input, non-`readme.txt` `cat` | ✅ all refused |
| Jarvis — English / Bangla / Banglish seed routing | ✅ exact matches return their answers |
| Jarvis — every suggested button returns its correct answer | ✅ no unknown-fallback regressions |
| Jarvis — contact answer lists each channel on its own line, no support | ✅ |
| Jarvis — skills answer is point-wise, one group per line | ✅ |
| Jarvis — Pathao answer carries no dates | ✅ |
| Jarvis — FinTracker answer links the live app, no staging wording | ✅ |
| Jarvis — museum answer lists all five real certificates with their dates | ✅ English, Bangla, Banglish |
| Jarvis — museum intent is not shadowed by the E-sheba intent | ✅ routed in all three languages |
| Last Call — email shown as the bare address, click still opens the mail client | ✅ |
| Public copy carries no analytics / cookies / tracking / "static page" wording | ✅ |
| Pathao role dated from Dec 2023 in the hero facts | ✅ |
| Experience — every role is a collapsible disclosure with a chevron | ✅ 5 roles |
| Experience — every record and rail item carries a timeline dot | ✅ 5 and 5 |
| Experience — the rule reaches the next dot with no gap | ✅ |
| Experience — opening a record moves the rail mark to the same role | ✅ |
| Experience — the marked rail line grows to 2px and the dot fills | ✅ |
| Experience — the job timeline is pinned while the section scrolls | ✅ holds at 56px |
| Experience — the pinned timeline stays on screen | ✅ |
| Experience — top role starts open, the rest start closed | ✅ |
| Experience — clicking a header opens it, clicking again restores it | ✅ |
| Experience — a closed panel is collapsed and invisible | ✅ max-height 0, opacity 0 |
| Experience — collapsing the roles shortens the section | ✅ 1240px collapsed vs 3198px expanded |
| Experience — mobile section does not widen past the viewport | ✅ scrollW 388 vs 390 |
| Experience — mobile role rail scrolls inside itself | ✅ rail 353px client / 1679px scroll |
| Section headers are larger than the body text | ✅ 15.2px |
| Display webfonts load, and each world has its own face | ✅ 7 worlds |
| Education degree set in Permanent Marker at display size | ✅ 89.6px |
| Education subject set in Caveat, full text visible | ✅ |
| Education — the degree and two earlier records render as taped index cards | ✅ 3 cards, 3 tapes |
| Education — the three cards use three different pastel tints | ✅ cream / mint / pink |
| Education — every education card has a black border and a black shadow | ✅ |
| Education — the paper sits on a dark wood desk behind a torn top edge | ✅ |
| Education — school and college names are written in red handwriting | ✅ |
| Education — the tape is plain yellow, no stripes | ✅ |
| Education — the two earlier records name their institution and years | ✅ HSC 2016–2017, SSC 2011–2015 |
| Education — timeline runs SSC → HSC → B.Sc. ECE → Software | ✅ 4 stops |
| Education — the timeline is a blue dashed rule with hollow stops and a red active stop | ✅ |
| Education — the round engineering notebook stamp sits beside the timeline | ✅ 162×162, 50% radius |
| Education — the year discrepancy is stated on the page | ✅ |
| Education — the discrepancy note sits inside the B.Sc. card as its own slip | ✅ |
| Education — the fixed dock never covers the timeline while scrolling | ✅ overlap 0px |
| The theme switch is a labelled button in the menu bar | ✅ |
| The switch turns the dusk theme on and off | ✅ `data-theme=dusk` |
| The chosen theme is remembered across a reload | ✅ |
| Every world sits on its own colour in the dusk theme | ✅ 7 distinct of 7 |
| The section colours drift only a little from each other | ✅ max 13 units of RGB |
| The default ground is the reference plum `#211e29` | ✅ rgb(33, 30, 41) |
| The default ground carries the fine lilac dot grid | ✅ 18px |
| The dot grid is faded in by a diagonal mask | ✅ 105deg |
| The hero text is not dimmed by the dot-grid mask | ✅ luminance gap 210 |
| The violet glow sits over the ground | ✅ 78% 38% |
| The default accent is the reference lilac `#d7b9ef` | ✅ |
| The default sections each have their own hue family | ✅ max 26 units |
| Every default section stays a dark ground | ✅ lightest channel 42 |
| The two themes are clearly different grounds | ✅ gap 28 |
| The dusk ground is an indigo rather than charcoal | ✅ rgb(43, 42, 69) |
| Dusk body copy keeps a readable contrast ratio | ✅ 7.47 |
| The dusk theme introduces no horizontal overflow | ✅ 1440 = 1440 |
| The theme switch stays a 44px touch target on a phone | ✅ 44×44 |
| The clock is not squeezed out of the menu bar | ✅ not clipped |
| Mobile — the education timeline stacks into one vertical column | ✅ |
| The display fonts widen no section past the viewport | ✅ desktop + mobile |
| Every project card carries an illustration, on the right | ✅ 3 of 3 |
| Every project illustration loads and has alt text | ✅ |
| Every project card carries an illustration, on the right | ✅ 3 of 3 |
| Museum — every certificate is a framed exhibit with a real photo | ✅ 5 of 5 |
| Museum — each exhibit is numbered and names its issuer | ✅ Exhibit 01–05 |
| Museum — the gallery shows all five certificates | ✅ |
| FinTracker card reads as Live, with a "Live app" link | ✅ no staging wording |
| Voice disclosure — starts collapsed, opens and closes on click | ✅ |
| Workshop — three tabs, Base64 / JSON / regex | ✅ |
| `todo.txt` present under Workstation in `#todoFile` | ✅ |
| Native `readme.txt` cat panel | ✅ |
| Workstation placed above Experience | ✅ terminal @1169px, Experience @1840px |
| Terminal and `todo.txt` within the first two screenfuls | ✅ |
| Last Call — email, GitHub, LinkedIn visible | ✅ |
| Footer — copyright with year, three social icons, support link | ✅ |
| Footer — old note and colophon removed | ✅ |
| Forbidden public claims absent; FinTracker links only the live app | ✅ |
| Private files not served | ✅ 404 |
| Unsafe API scan (`eval` / `new Function` / string `setTimeout`) | ✅ clean |
| Desktop horizontal overflow | ✅ `scrollW 1440` vs `clientW 1440` |
| Mobile horizontal overflow | ✅ `scrollW 390` vs `clientW 390` |
| Mobile terminal usable width | ✅ 348px |
| Mobile dock labels collapse to icons | ✅ |
| Reduced motion — rotator does not cycle | ✅ |
| Reduced motion — transitions and robot animation neutralised | ✅ `1e-06s` |

### Transfer size

Measured on the served files, gzip level 9. The local server does **not**
compress, so the gzip column is what a compressing host would deliver.

| File | Raw | gzip | ratio |
|---|---:|---:|---:|
| `index.html` | 29,080 | 6,878 | 23% |
| `styles.css` | 90,711 | 20,402 | 22% |
| `theme-dusk.css` | 5,309 | 1,541 | 29% |
| `public-content.js` | 76,429 | 21,192 | 27% |
| `app.js` | 56,516 | 14,510 | 25% |
| `terminal.js` | 15,059 | 3,904 | 25% |
| `jarvis.js` | 30,372 | 9,046 | 29% |
| `assets/*.jpg` (5 certificates) | 229,141 | 178,984 | 78% |
| `assets/*.svg` (3 project plates) | 7,436 | 2,333 | 31% |
| **Total** | **540,053 (527.4 KB)** | **258,790 (252.7 KB)** | **48%** |

The three project plates are hand-written SVG. The five certificates are the
real documents, resized to 900px wide and re-encoded as JPEG, which is where
most of the weight sits — JPEG does not compress like text does, so they make
up the bulk of the page.

Type comes from seven Google Fonts — Bebas Neue, Archivo Black, Share Tech
Mono, Caveat, Chakra Petch, Playfair Display and Permanent Marker — loaded
from the standard fonts CDN with `preconnect` and a non-blocking
`preload`/`onload` swap, so the first paint never waits on them. Every face
has a plain system fallback in the `font-family` stack, so the page still
reads correctly if the CDN is unreachable. The fonts themselves are not in
the transfer table above because they are fetched from the CDN rather than
from this server.

---

## Files

```
Terminal_portfolio/
├── README.md                 ← this file (not served)
├── LOCAL_CONTENT_REVIEW.md   ← private review notes (not served)
├── serve.py                  ← allowlist static server
├── verify.js                 ← browser verification harness
├── .verify-shots/            ← screenshots from the last verification run (gitignored)
└── public/                   ← everything the browser can reach
    ├── index.html
    ├── styles.css
    ├── theme-dusk.css
    ├── public-content.js
    ├── app.js
    ├── terminal.js
    ├── jarvis.js
    └── assets/                ← images
        ├── project-fintracker.svg   ← original SVG plate
        ├── project-prizebond.svg    ← original SVG plate
        ├── project-eseba.svg        ← original SVG plate
        ├── cert-javascript.jpg      ← the real certificate
        ├── cert-react.jpg           ← the real certificate
        ├── cert-frontend.jpg        ← the real certificate
        ├── cert-git.jpg             ← the real certificate
        └── cert-python.jpg          ← the real certificate
```

---

## Open questions

`LOCAL_CONTENT_REVIEW.md` is the private record of everything that could not be
verified, including removed draft claims, dead links and unresolved source
conflicts. The headline items:

- **Education year** — resolved. The course finished in 2021; the final
  examinations were delayed by the pandemic, so the degree was awarded in 2023.
  The page says so, and the old 2018–2021 listing is explained rather than
  presented as a conflict.
- **Job title** — the old public portfolio still lists Software Engineer-I as
  current.
- **E-sheba deployment URL** — the recorded one returns 404 and points at a
  different domain, so no live link is shown.
- **FinTracker** — no public repository; the page links the live app at
  `fintrackerio-stage.vercel.app` and nothing else. The owner confirmed the
  deployment is live, so the card reads **Live** rather than staging.
- **LinkedIn** — returns HTTP 999 to automated probes (bot wall); plausibly
  fine for a human, but unconfirmed.
- **Facebook and support links** — supplied by the owner, both confirmed
  reachable.

---

## Try it

Run `help`, `whoami`, `experience`, `projects`, `open fintracker`, `skills`,
`contact`, `cat readme.txt` and `clear` in the built-in terminal. Open
**Ask Shounak** from the robot and try the suggested buttons in English,
Bangla and Banglish. Work the three Workshop tools. Resize to a phone width
and check the dock, the terminal and `todo.txt`.
