# Terminal Portfolio

A recruiter-facing "mini-OS" portfolio for **Rajanya Sarker Shounak** — built with
vanilla HTML, CSS and JavaScript. No framework, no TypeScript, no build step, no
install. Jarvis can answer with AI through one small server function. Animation uses GSAP and Lenis, kept in
this repository.

```sh
node serve.js
```

Then open **http://localhost:5500/**. Stop it with `Ctrl+C` in the same terminal.
It needs Node 18 or newer and nothing else.

For Jarvis's AI answers, paste the TokenHarbor key into `.env`:

```sh
TOKENHARBOR_API_KEY=
```

Git ignores `.env`, so on a fresh clone create it with that one line. Without
a key the site still works, and Jarvis uses its hand-written answers.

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
| Dock | Eight apps; the icons swell under the pointer |
| **Workstation** | Terminal and `todo.txt` side by side, immediately below the hero; `readme.txt` cat panel alongside |
| Experience | A drive along the road from 2023 to today, then Pathao and Devfirm roles as a dot-and-line timeline — the short job list stays pinned while the records scroll |
| Projects | Real screenshots of the live apps on cards that stack as you scroll |
| Skills | A 3D keyboard: press a key to read where the skill was used |
| Education | A dark wood desk with a torn paper sheet on top — the degree and the two earlier records as pastel index cards (cream, mint, pink) held down with plain yellow tape, over a blue dashed timeline from SSC to Software with a round *engineering notebook* stamp |
| Workshop | Three working tools: **Base64 converter**, **JSON formatter**, **Regex tester** |
| Museum | The real certificates, framed as exhibits on a gallery wall that **scrolls past on its own**, each with its own plaque |
| Last Call | A departure board and a tearing boarding pass, with a visible, plain contact block: **résumé (PDF), email, GitHub, LinkedIn** |

The page scrolls like a normal document. Every section is reachable and usable
on desktop and on a phone.

Every world's title bar is written in the **same hand** — the Education
section's script face, Caveat, at one fixed size of 1.5rem — so the bars read
as a set rather than as unrelated captions. The face loads from the
Google Fonts CDN without blocking the first paint, and has a script fallback
behind it.

### Each section's title bar is sticky

Every section is its own terminal window, and the terminal's title bar — the
strip with the red, yellow and green lights, the section name and the
`~/shounak_os/…` path — **stays pinned to the top of the screen while that
section is being read**. The rest of the section scrolls underneath it.

When the next section arrives, its own bar comes up from below and takes
over, so exactly one bar is ever on screen. You always know which section you
are in without scrolling back up to find out.

This needs one non-obvious thing: a section must **not** clip or scroll its
own contents. A clipping or scrolling ancestor becomes the sticky container,
which would pin each bar to the bottom of its own section instead of the top
of the screen. So `.world` uses `overflow: visible` and draws its rounded
corners on the bar and the body separately.

### …and it lets go at 80%

A bar that stayed pinned for the whole of its section would fight the next
one for the same strip of screen. So once a section has been **80% scrolled
through**, its bar **lifts up and out of the way** and the next section's bar
takes the screen on its own. The bar slides rather than jumps, and the
section's own content never moves — only the bar does.

A sticky element is pinned for the whole of its parent's travel, so "let go"
cannot be expressed by turning stickiness off: the bar would simply snap
back to the top of its section, which is already off screen. Instead the bar
keeps its sticky position and is given a negative offset equal to its own
height, which lifts it just clear of the strip the next bar is about to
claim. The 80% point is decided against the scroll position in `app.js`,
because CSS cannot express it.

Jumping to a section — from the dock, the menu bar or the hero buttons —
lands the section's title bar directly under the menu bar, so its heading is
never hidden behind it.

---

## Themes

The site ships **three themes**: charcoal, deep and light. The switch in the
menu bar steps through them, and `theme <name>` in the terminal goes straight
to one. The choice is remembered. A visitor who has never chosen gets the
light theme when their device is in light mode and charcoal when it is not.
A small inline script applies the theme before first paint, so nothing
flashes.

The **light** theme is the desk by day: pale paper, dark ink, the green of the
road signs as the accent, and the Experience road in daylight. The terminal
and Jarvis stay dark, because they are screens. It lives in
`public/theme-light.css`.

The **charcoal** theme is the default and stays exactly as it has always
been — a warm charcoal desk with the amber accent and the bone dot grid. It
puts every world on the same ground, so the page reads as one continuous
desk.

The **deep** theme is the night version of the same desk: a near-black
violet at the corners with a violet glow radiating from the upper right and
a fine lilac dot grid over it. It is genuinely deep — the base ground's
luminance is `0.0141`, about a third of what a mid-tone indigo would give,
so it reads as night rather than as lavender. The accent becomes a lilac,
which is the one light note in the palette the way the amber is on the
charcoal desk.

**Each world sits on its own slightly different violet in the deep theme.**
Every world reads its own `--world-N` token, and the deep theme spreads
them from a violet-leaning ground to a blue-leaning one, so scrolling from
one section to the next reads as a change of colour. The drift is
deliberately small — the largest gap between neighbouring sections is 13
units of RGB, which is felt rather than seen. The Education section keeps
its wood desk in every theme (pale birch in the light one), because the paper is the subject there.

The deep skin lives in its own file, `public/theme-dusk.css`, so the
charcoal theme's stylesheet is untouched when the deep theme is not in use.
The theme only ever changes colour — no layout rule is themed, so contrast
and spacing are identical in both.

**The museum frames are violet too.** They are warm brown in charcoal, and a
brown box on a violet ground reads as a mistake. The project cards and the
boarding pass keep their own bright paper in every theme.

---

## The museum wall

The Museum section's five certificates do not sit in a static grid. They run
past **on their own**, in a continuous horizontal carousel, and when the last
one leaves the first one comes round again.

| | |
|---|---|
| Speed | 26px per second — slow enough to read a plaque |
| Hover | The wall stops; it starts again when the mouse leaves |
| Loop | Seamless — the track never travels more than one set's width |
| Gap | 41px of space before the run wraps round |
| Size | Every frame is the same size, and every picture is fitted inside it |

**How the loop works.** The track holds the certificates **twice**: once for
the display, and once more as the run-up. The carousel scrolls the track to
the left and, once it has travelled exactly one set's width, it puts the
track back where it started. Because the second copy is sitting in exactly
the place the first one was, the jump cannot be seen. The gap between the
last exhibit and the start of the next copy is the pause before the wrap, so
the first certificate is always preceded by a space rather than by the end of
the last one.

**All five frames are the same size.** The certificates are all 900px wide
but their heights run from 471px to 693px, so a fixed height frame with the
picture fitted inside it (`object-fit: contain`) gives every frame the same
size without cropping any certificate's edges.

**The repeated copies are invisible to assistive technology.** They are
marked `aria-hidden`, and their images carry no alt text — a decorative
repeat is not a second certificate. Only the five real exhibits are
announced, numbered and counted.

---
---

## Scenes and motion

`public/scenes.js` and `public/scenes.css` hold the large scenes. Their words
live in `public-content.js`.

- **Opening.** The camera starts inside the robot's screen and pulls out, the
  headline falls into place, and the terminal types `whoami` by itself. A
  scroll, tap or key press skips it.
- **The road.** Scrolling through Experience drives a car from June 2023 to
  January 2026, one road sign for each role (`road`).
- **Projects.** The cards stack over one another as the page scrolls.
- **The keyboard.** Each skill is a key. Pressing one says where it was used
  (`keyboard`).
- **Last Call.** A departure board flips to its message and the boarding pass
  tears at the gate (`lastCall.board`).

Sections open like windows from their dock icons. `public/motion.css` holds
the smaller movement: headline words, terminal lines, the dock and the theme
change. With reduced motion, or if the libraries do not load, there is no
opening, the road stands still at its last sign, and everything is visible.

Three libraries are kept in `public/vendor/` and served from this site, never
from a CDN: GSAP and ScrollTrigger 3.15.1 (GSAP's free standard licence) and
Lenis 1.3.32 (MIT) for smooth scrolling.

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
| `road`, `keyboard` | The road signs, and the note behind each key |
| `projects` | Prizebond Checker, E-sheba, FinTracker — with honest `status` values and a picture each |
| `skills` | Skill groups |
| `education` | Degree (`B.Sc.`), field (the full subject), institution, `displayYear`, `sourceNote`, plus `priorRecords` (HSC, SSC) and `timeline` |
| `exhibits` | Museum records — the real certificates, framed with their issuer and date |
| `workshop` | The three tool configs |
| `todo` | The `todo.txt` lines and their labels |
| `readme` | The cat panel body |
| `lastCall` | The closing contact block |
| `terminal` | Terminal metadata and per-command output bodies |
| `jarvis` | `suggested`, `quickIntents`, answers, and `ai` (instructions and notices) |

**Keep `jarvis.suggested` and `jarvis.quickIntents` in sync** when you change a
starter question — the suggested buttons and the exact-match router read the
same strings.

| File | Role |
|---|---|
| `public/index.html` | Markup and low-level interface labels |
| `public/styles.css` | All styling, including the reduced-motion rules |
| `public/app.js` | Rendering, dock, todo, readme, workshop wiring |
| `public/terminal.js` | The read-only command terminal |
| `public/scenes.js`, `public/scenes.css` | The opening, the road, the project cards, the keyboard, Last Call |
| `public/vendor/` | GSAP, ScrollTrigger and Lenis |
| `public/motion.css` | Page-wide motion |
| `public/jarvis.js` | Jarvis: AI answers, hand-written answers, speech |
| `api/ask.js`, `vercel.json` | The server function behind the AI answers |
| `serve.js` | Runs the site and that function on this machine |
| `.env` | The key for this machine, never committed |

Reload the browser after saving. No build, no install.

---

## The terminal

A **read-only** command terminal. It never touches a shell.

**Allowlist** — `help`, `whoami [--verbose]`, `ls`, `pwd`, `tree`, `experience`,
`work [role]`, `projects`, `open <target>`, `skills`, `contact`, `cv`,
`cat readme.txt`, `theme [name]`, `ask`, `clear`.

The parser does exactly two things: split the typed line into a command word
and an argument, then look the command word up in a hard-coded `switch` over
literal strings. Anything else is refused with a helpful message.

**No `eval`, no `new Function`, no `setTimeout(string)`, no dynamic import, no
arbitrary fetch.** `verify.js` scans the public source for all of these and
fails if any appear. Path traversal, `eval`-style input and `cat` of a
non-`readme.txt` file are each verified to be refused.

### The shell reads like a shell

Three things make the terminal behave like a terminal rather than like a form.

**The echoed command has its own colour.** The line you typed is never the
same colour as the answer it produced. The prompt is drawn in the quiet note
of the accent, the command itself in the full accent, and the output below
in the plain bone text — three different notes, so the eye always knows which
line is yours and which line is the site's.

| | Charcoal | Deep |
|---|---|---|
| Prompt | `rgb(143, 95, 29)` | `rgb(157, 122, 185)` |
| Command | `rgb(224, 169, 79)` | `rgb(236, 220, 251)` |
| Output | `rgb(233, 227, 214)` | `rgb(245, 236, 223)` |

**The rest of the line is offered in grey.** It comes from the visitor's own
history first, then the command list. The right arrow takes it.

**The suggestion chips.** Eleven buttons sit under the input row, and each one
runs its command when clicked: `help`, `work`, `projects`, `ls`, `pwd`, `tree`,
`whoami --verbose`, `open museum`, `cv`, `theme`, `clear`.

**Tab completes arguments, not just commands.** The first word completes
against the command names. The second word completes against that command's
own vocabulary — `open mu` → `open museum`, `theme dee` → `theme deep`,
`work dev` → `work devfirm`, `cat read` → `cat readme.txt`. When several
candidates share a prefix, Tab stops at the common prefix rather than
guessing, and when the prefix is already as long as it can go, Tab leaves the
line alone.

### `theme` drives the same switch as the menu bar

`theme` with no argument lists the desk moods; `theme deep`,
`theme light` and `theme charcoal` switch between them. It is the same function the menu bar's
switch calls, so typing the command and clicking the button land in exactly
the same place, and the choice is remembered the same way.

`ls` and `tree` list the site as a directory listing and as a tree. `work`
lists the five roles, and `work pathao-se-ii` opens one of them. `open` reaches
the pages as well as the projects — `open museum`, `open education`,
`open readme`. `cv` prints the résumé PDF and the contact links; the links
are read from the same list the Last Call section uses, so the two can never
drift apart, and the Last Call section carries the résumé PDF as well, so a
visitor who never opens the terminal can still reach it.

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
- For a hand-written answer, **How I chose this answer** unfolds under each reply: the language, the words
  that matched, the topic and the source.

**AI answers**

A typed question goes to `/api/ask`. That is `api/ask.js`, a small function
Vercel runs next to the static page. It sends the question to a model on
TokenHarbor together with the facts in `public-content.js`, and streams the
answer back. The suggested questions keep their hand-written answers.

- **The key never reaches the browser.** It is the environment variable
  `TOKENHARBOR_API_KEY`. `JARVIS_MODEL` can name another model on the pass;
  the default is `deepseek-v4-flash`.
- **Jarvis always answers.** With no key, no allowance left or no server, the
  hand-written answers take over.
- **Limits:** 500 characters a question, 20 questions an hour per visitor and
  400 a day. The counts live in memory, once per running copy of the
  function, so set a spend cap on the key as the real limit.
- **What Jarvis may say** is in `jarvis.ai.instructions`.
- **Visitors are told** under the input that an outside AI service answers,
  and each AI answer says it was written by one.

On this machine `serve.js` runs the same function with the key from `.env`.
To put it live, add `TOKENHARBOR_API_KEY` to the project's environment variables on
Vercel and deploy with the repository root, not `public/`, as the root
directory.

**The window**

Red closes, yellow leaves a small bar in the corner, green fills the screen.
While the window is up the page behind it cannot scroll. A link in an answer
goes to that section and minimizes Jarvis.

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
- **One API call from the page:** a typed question for Jarvis, sent to this
  site's own `/api/ask`. Outside this site, the page itself only fetches the
  Google Fonts stylesheet and its font files, and `verify.js` fails on
  anything else.
- **No API key in the page or the repository.** The function refuses other
  websites and passes on neither the key nor the service's error details.
- **The server serves an explicit allowlist**, not a directory listing:
  `/`, `/index.html`, `/styles.css`, `/theme-dusk.css`, `/theme-light.css`, `/public-content.js`, `/app.js`,
  `/terminal.js`, `/jarvis.js`, `/scenes.js`, `/scenes.css`, `/motion.css`,
  the three files in `/vendor/`, the images and the CV in `/assets/`,
  `/favicon.ico`. Everything else — including
  this README's siblings — returns **404**.
- **Private files stay out of `public/`.** `LOCAL_CONTENT_REVIEW.md`,
  `verify.js` and `.verify-shots/` live in the repository root and are
  unreachable over HTTP.

---

## Verified results

Measured by `verify.js` driving headless Chrome over CDP against the running
local server.

**473 checks passed. 0 failed.**

| Area | Result |
|---|---|
| Page title, H1 text and accessible name | ✅ “I write code that…” |
| H1 is the visible headline, exposed to assistive tech | ✅ not `aria-hidden`, not a hidden placeholder |
| Terminal — every allowlisted command produces output | ✅ 14/14 |
| Terminal — path traversal, unknown command, `eval` input, non-`readme.txt` `cat` | ✅ all refused |
| Terminal — `ls`, `pwd`, `tree`, `work`, `cv`, `theme`, `whoami --verbose` answer | ✅ 7/7 |
| Terminal — `work <role>` opens one role, `work <bad>` refused | ✅ |
| Terminal — `open museum` reaches the section, `open <bad>` refused | ✅ |
| Terminal — `cv` links the résumé PDF, and the PDF is served | ✅ `200 application/pdf` |
| Last Call — the résumé is linked from the page too, not only the terminal | ✅ |
| Terminal — `theme deep` / `theme light` / `theme charcoal` switch the desk, `theme <bad>` refused | ✅ `null` → `dusk` → `null` |
| Terminal — the echoed command is a different colour from the output | ✅ distance 192.6 |
| Terminal — the echo wears the theme accent, the prompt and command are told apart | ✅ |
| Terminal — the deep theme gives the echo its own colour too | ✅ lilac on bone |
| Terminal — all eleven suggestion chips are offered, and clicking one runs it | ✅ 11/11 |
| Terminal — Tab completes command names and arguments | ✅ `open mu`, `theme dee`, `work dev`, `cat read` |
| Terminal — an ambiguous prefix stops at the common prefix instead of guessing | ✅ |
| Jarvis — English / Bangla / Banglish seed routing | ✅ exact matches return their answers |
| Jarvis — every suggested button returns its correct answer | ✅ no unknown-fallback regressions |
| Jarvis — contact answer lists each channel on its own line, no support | ✅ |
| Jarvis — skills answer is point-wise, one group per line | ✅ |
| Jarvis — Pathao answer carries no dates | ✅ |
| Jarvis — FinTracker answer links the live app, no staging wording | ✅ |
| Jarvis — museum answer lists all five real certificates with their dates | ✅ English, Bangla, Banglish |
| Jarvis — AI answer streams in as plain text, labelled as AI | ✅ |
| Jarvis — falls back to the hand-written answer with no AI or over the limit | ✅ |
| Jarvis server — key, other sites, size and hourly limit | ✅ |
| Jarvis — museum intent is not shadowed by the E-sheba intent | ✅ routed in all three languages |
| Last Call — email shown as the bare address, click still opens the mail client | ✅ |
| Public copy carries no analytics / cookies / tracking / "static page" wording | ✅ |
| At Pathao since Dec 2023; Software Engineer II since Jan 2026 | ✅ |
| Opening — plays, then cleans up after itself | ✅ |
| Road — runs Jun 2023 to Jan 2026, and backwards | ✅ |
| Keyboard — every skill has a key, and pressing one shows its note | ✅ |
| Last Call — the board settles on its words and the pass is stamped | ✅ |
| Deep theme — project cards stay readable | ✅ |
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
| Every section's title bar is sticky | ✅ 8 bars |
| A title bar pins just below the menu bar while its section is read | ✅ at 30px |
| Never two title bars are pinned at once — the next one takes over | ✅ 0 overlaps |
| The pinned bar always belongs to the section under the menu bar | ✅ |
| A pinned bar holds one height for the whole of its section | ✅ 7 sections |
| The bar and its top corners share one gradient | ✅ identical |
| Every world bar lets go once its section is 80% scrolled | ✅ 7 bars |
| No bar releases early, or holds on past 80% | ✅ |
| A released bar lifts clear of the strip it was holding | ✅ |
| The next bar takes over while the previous one lifts away | ✅ 44 handovers |
| A released bar never crosses the bar that replaced it | ✅ no crossing |
| A jump to a section lands its bar under the menu bar | ✅ at 31px |
| A jump to a section leaves its content below the bar | ✅ |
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
| The switch steps through charcoal, deep and light | ✅ |
| A light device opens the light theme; a saved choice wins | ✅ |
| All text on a flat ground in the light theme is readable | ✅ 360 pieces |
| The chosen theme is remembered across a reload | ✅ |
| Every world sits on its own colour in the deep theme | ✅ 7 distinct of 7 |
| The section colours drift only a little from each other | ✅ max 13 units of RGB |
| The deep theme ground is a violet rather than charcoal | ✅ rgb(33, 30, 41) |
| The deep theme ground is genuinely deep, not a light lavender | ✅ luminance 0.0141 |
| The default ground is the warm charcoal `#1b1917` | ✅ rgb(27, 25, 23) |
| The default ground carries the bone dot grid | ✅ 26px |
| The default accent is the original amber `#c8892f` | ✅ |
| The hero text is not dimmed by the ground texture | ✅ luminance gap 202 |
| Every world shares the one charcoal ground in the default theme | ✅ 1 distinct |
| The two themes are clearly different grounds | ✅ gap 18, hue 4 vs 8 |
| Deep theme body copy keeps a readable contrast ratio | ✅ 7.47 |
| The deep theme introduces no horizontal overflow | ✅ 1440 = 1440 |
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
| Museum — the wall is a carousel that holds the set twice | ✅ 5 + 5 repeats |
| Museum — the repeated copies are hidden from assistive tech | ✅ aria-hidden |
| Museum — every frame is the same size, every picture fitted inside | ✅ one size |
| Museum — the wall moves on its own at a readable pace | ✅ 26px/s |
| Museum — the wall stops on hover and starts again on leave | ✅ |
| Museum — the wall never travels past one set, so the wrap is seamless | ✅ 24 samples |
| Every world title is the same face at the same size | ✅ Caveat, 24px |
| The job timeline hangs clear of the world's title bar | ✅ 41px |
| The deep theme's museum frames are violet, not chocolate brown | ✅ |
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
| `index.html` | 30,443 | 7,357 | 24% |
| `styles.css` | 97,244 | 22,412 | 23% |
| `theme-light.css` | 7,734 | 2,490 | 32% |
| `theme-dusk.css` | 6,798 | 2,014 | 30% |
| `motion.css` | 3,653 | 1,471 | 40% |
| `scenes.css` | 18,431 | 5,272 | 29% |
| `public-content.js` | 90,010 | 24,863 | 28% |
| `app.js` | 80,575 | 21,455 | 27% |
| `terminal.js` | 28,335 | 7,001 | 25% |
| `jarvis.js` | 44,224 | 13,595 | 31% |
| `scenes.js` | 26,026 | 8,212 | 32% |
| `vendor/*.js` (3 files) | 142,639 | 53,342 | 37% |
| `assets/cert-*.jpg` (5 files) | 229,141 | 178,984 | 78% |
| `assets/shot-*.jpg` (2 files) | 140,623 | 113,246 | 81% |
| `assets/project-eseba.svg` | 2,575 | 768 | 30% |
| `assets/CV.pdf` | 72,535 | 72,535 | 100% |
| **Total** | **1,020,986 (997.1 KB)** | **535,017 (522.5 KB)** | **52%** |

Two projects show screenshots of the live apps and the third a hand-written
SVG. The five certificates are the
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

All seven are still used, by the section *content* — headings, badges and
labels keep their own faces. Only the world **title bars** were
unified, onto Caveat at 1.5rem.

---

## Files

```
Terminal_portfolio/
├── README.md                 ← this file (not served)
├── LOCAL_CONTENT_REVIEW.md   ← private review notes (not served)
├── api/ask.js                ← the server function behind Jarvis's AI
├── vercel.json
├── .env                      ← the key for this machine (not in git)
├── serve.js                  ← runs everything on this machine
├── verify.js                 ← browser verification harness
├── .verify-shots/            ← screenshots from the last verification run (gitignored)
└── public/                   ← everything the browser can reach
    ├── index.html
    ├── styles.css
    ├── theme-dusk.css
    ├── theme-light.css
    ├── scenes.css
    ├── motion.css
    ├── public-content.js
    ├── app.js
    ├── terminal.js
    ├── jarvis.js
    ├── scenes.js
    ├── vendor/                ← gsap, ScrollTrigger, lenis
    └── assets/                ← images
        ├── shot-fintracker.jpg      ← screenshot of the live app
        ├── shot-prizebond.jpg       ← screenshot of the live app
        ├── project-fintracker.svg   ← earlier SVG plate, no longer used
        ├── project-prizebond.svg    ← earlier SVG plate, no longer used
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

Run `help`, `ls`, `pwd`, `tree`, `whoami --verbose`, `work`, `projects`,
`open museum`, `cv`, `theme deep`, `skills`, `contact`, `cat readme.txt` and
`clear` in the built-in terminal — or just click the eleven chips under the
input row. Open **Ask Shounak** from the robot and try the suggested buttons
in English, Bangla and Banglish. Work the three Workshop tools. Resize to a
phone width and check the dock, the terminal and `todo.txt`.
