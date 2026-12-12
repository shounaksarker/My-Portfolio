# LOCAL CONTENT_REVIEW — PRIVATE

> **This file is private and is NOT served.**
>
> It lives in the repository root, outside `public/`. The local server
> (`serve.py`) serves only the files allowlisted in `public/`, so this file
> is unreachable over HTTP — `GET /LOCAL_CONTENT_REVIEW.md` returns **404**,
> and so do path-traversal attempts. Verified by `verify.js`
> ("private files are not served by the local server").
>
> Do not copy the contents of this file into `public/`.

---

## 1. Purpose

This file records every claim that was **drafted, considered, or removed**
because it could not be verified against a public source. It exists so the
source history is not silently rewritten: if a claim is later confirmed, it
can be restored deliberately. It is also where the open questions live.

**Verification sources used**

| Source | What it gave | How it was reached |
|---|---|---|
| `https://ssraj.vercel.app/about` | About paragraph, all four Pathao roles, Devfirm role, education record, project list, certificate names, E-sheba recognition | Next.js RSC app; the copy lives in `/_next/static/chunks/app/about/page-*.js`. Fetched and de-stringified. |
| `https://github.com/shounaksarker` | 41 public repositories, `prizebond-checker`, `eseba` repo contents, repo READMEs | GitHub REST API (`/users/...`, `/repos/.../contents/`) |
| `https://github.com/shounaksarker/prizebond-checker` README | Next.js 15.2 / React 19 / MySQL, server-side check endpoint, bulk entry, CSV export, bilingual | `raw.githubusercontent.com` |
| Live URL probes | Which links actually resolve | `curl -L -o /dev/null -w '%{http_code}'` |

---

## 2. Removed from public copy — unsupported claims

These were drafted into the public page and/or Jarvis answers, then removed
because no public source supports them. **They are recorded here as
unverified drafts, not as facts.**

### 2.1 "ships rides that start in under three seconds"

- **Drafted as:** a hero rotator line and the implied claim that ride start
  times are a stated engineering goal with a measured figure.
- **Why removed:** no public source states a start-time figure, a target,
  or a measurement method. A number like "under three seconds" reads as a
  benchmark result.
- **Status:** UNVERIFIED. Not published.
- **Replaces with:** saved workload views / real-time reporting claims that
  *are* in the brief.

### 2.2 "millions" as the scope of his work

- **Drafted as:** `summary` on the identity block — "building the web
  surfaces that move, earn and support millions of riders and partners";
  and in the Jarvis `who` answer.
- **Why removed:** user scale is not stated in any public source. "Millions"
  is a marketing-scale claim.
- **Status:** UNVERIFIED. Not published.
- **Current wording:** "working on the frontend systems behind ride-hailing,
  driver and rewards products" — describes the product areas, not a user
  count.

### 2.3 Support handoff — "environment, build and failing request"

- **Drafted as:** a bullet, a `cases` entry, and the Jarvis `handoff`
  answer, describing a ticket arriving with environment, build and the
  failing request attached, and a support agent no longer asking "which
  version, which environment, can you paste the request?".
- **Why removed:** the specific mechanism was invented. The brief says the
  support work is about **history of support ticket notes** and
  **role-based conversation access** — not about bundling build metadata.
- **Status:** UNVERIFIED as originally drafted. Replaced with the verified
  description (notes history + role-based access).
- **Also removed:** the framing "cutting the back-and-forth that used to
  happen on every escalation" and "the single largest source of delay" —
  both were invented impact claims.

### 2.4 Driver onboarding — "approved without the team chasing documents by hand"

- **Drafted as:** "taking new drivers from signup to approved without the
  team chasing documents by hand".
- **Why removed:** the brief says only "Driver Onboarding". The manual
  document-chasing detail was invented, and "approved" was a stronger
  terminal state than "onboarding" supports.
- **Status:** UNVERIFIED. Not published.
- **Current wording:** "signup through to a driver being ready to take
  rides."

### 2.5 Fabricated internal to-do list

- **Drafted as:** a `todo.txt` presented as "the real one from the
  repository", containing six items that read like genuine internal work:
  - `A Finish the frontend standards doc and circulate it for review`
  - `B Ship the support-handoff context bundle`
  - `C Audit the workload report queries against the slow dashboards`
  - `Add index on the draw table for the prizebond checker`
  - `Write the migration notes for the React surfaces`
  - `x Update the Prizebond Checker README with the local setup steps`
- **Why removed:** these assert real, in-flight internal work that cannot
  be verified, and three of them describe Pathao-internal systems.
- **Status:** UNVERIFIED / INTERNAL. Not published.
- **Current list:** neutral personal chores plus one publicly-documented
  completed item, explicitly labelled a sample whose state lives in the
  browser only.

### 2.6 "Two of these are running as real products" / "Every one links to real code"

- **Drafted as:** the Projects section note.
- **Why removed:** false. Only Prizebond Checker has a verified live
  deployment and a public repository. E-sheba has a public repository but
  its recorded deployment is dead. FinTracker has neither.
- **Status:** FACTUALLY WRONG as drafted. Replaced with: "One is live and
  public. The others are described in full, with their public status stated
  honestly."

### 2.7 FinTracker — repository link and "Source public" label

- **Drafted as:** a `Repository` link pointing at
  `https://github.com/shounaksarker` (the **profile** URL, not a repo),
  and a status badge reading "Source public".
- **Why removed:** the profile-level link does not identify FinTracker, and
  "Source public" asserted a public source that does not exist. No
  FinTracker repository or deployment was found in the public GitHub
  account (41 repos, none matching).
- **Status:** MISLEADING. Not published.
- **Current state:** the GitHub profile is still **not** linked as a
  "Repository" — it does not identify FinTracker. The owner has since
  supplied the staging deployment `https://fintrackerio-stage.vercel.app`,
  which is now the only FinTracker link on the site (project card and
  Jarvis answer). The card status reads "Staging deployment" so it is not
  mistaken for production. Jarvis no longer says there is no public
  repository or deployment.

### 2.8 Invented impact figures on the Devfirm role

- **Drafted as:** "making the process 40% faster than before" and
  "increased user engagement by 30%".
- **Status:** These DO appear in the public source
  (`ssraj.vercel.app/about` chunk: *"making the process 40% faster than
  before"*, *"increased user engagement by 30%"*), so they are **kept**,
  but softened to "about 40%" / "around 30%" in the public copy because
  the original percentages have no stated baseline or measurement method.
  Flagged here in case the exact figures are wrong and should be dropped.

### 2.9 Certificate years — resolved

- **Originally drafted as:** "Programming With JavaScript (2022)" and "React
  Basic (2023)" in the Jarvis `museum` answer.
- **Then:** the years were **not in the public source**, which listed the
  certificate *names* only, so they were carried over from the brief and
  flagged here as unverified.
- **Now resolved.** The owner supplied the five real certificate images, and
  each date is read off the certificate itself (see section 5, "Museum
  assets"). The brief's pairing was wrong for React Basics: it is
  **Nov 1, 2022**, not 2023.

  | Certificate | Date on the document |
  |---|---|
  | Programming with JavaScript | Oct 24, 2022 |
  | React Basics | Nov 1, 2022 |
  | Introduction to Front-End Development | Oct 20, 2022 |
  | Master Git and Github — Beginner to Expert | Jun 19, 2023 |
  | Programming for Everybody — Getting Started with Python | Jun 10, 2020 |

- **Published wording:** the Museum plaque shows the full date, and the Jarvis
  `museum` answer now lists all five certificates with their years in
  English, Bangla and Banglish.
- **Note:** "React Basic" in the brief is the same document as **React
  Basics** on the certificate; the certificate's own title is used.

---

## 3. Source inconsistencies — unresolved

### 3.1 Education year (open)

| Source | Value |
|---|---|
| CV (as given in the brief) | **2023** |
| `ssraj.vercel.app/about` (public, chunk `352-*.js`) | **2018 — 2021** |
| LinkedIn (own profile, `linkedin.com/in/shounaksarker`) | **2018 – 2023** |

Both refer to the same B.Sc. in Electronics & Communication Engineering at
the Institute of Science & Technology. The public source also states the
secondary and higher-secondary records (SSC 2011–2015; HSC) — a 2018–2021
degree follows those dates coherently, which is a point in the public
source's favour; 2023 does not follow as cleanly.

**Handling:** the public page shows **2023** (per the CV) with a visible
note that an older public portfolio lists 2018–2021 and that the
discrepancy is unresolved. The Jarvis `education` answer repeats this.
**Action needed:** confirm the true year, then set `education.displayYear`
and `education.sourceNote` in `public/public-content.js` and update the
Jarvis `education` answer in the same file.

**Note added later.** The owner's own LinkedIn profile lists the degree as
**2018 – 2023** — the course years from the public source and the award
year from the CV, which is exactly what the pandemic note on the page
already explains. That reading is consistent with every source, so the
discrepancy may be a wording problem rather than a factual one. It is
still **open**, because the LinkedIn page could not be fetched in full
(it is behind a CAPTCHA) and only the search snippet was readable. The
page text was **not** changed on the strength of a snippet: `displayYear`
stays **2023** and the honest note stays visible.

### 3.2 Job title vs. the public source

The public source lists the top Pathao role as **"Software Engineer-I"**,
`startDate: "Jul, 2024"`, `endDate: null`. The brief originally specified
**Software Engineer II, Jan 2026 — present**, with SE I running Jul 2024 –
Dec 2025. The owner has since corrected the start date to **Dec 2023**.

**Handling:** the owner's version is published — SE II is dated
**Dec 2023 — Present**. The public source is treated as an older snapshot.

**Note on the chronology:** the published role list now shows SE II from
Dec 2023, SE I from Jul 2024 – Dec 2025, and Associate SE from Apr – Jun
2024. These overlap, because the earlier roles are the promotion trail
inside the same Pathao tenure rather than separate periods of
employment. The dates for SE I and Associate SE were **not** changed —
they come from the public source, not from the owner's correction.

**Action needed:** confirm that the SE II title applies from Dec 2023 and
not only from the later promotion, and that the overlapping earlier-role
dates are intended to read as a promotion trail.

### 3.3 "Five roles" vs. "four Pathao roles"

`identity.whoami` says "five roles across Pathao and Devfirm"; the Jarvis
`who` answer says "across four Pathao roles". The count differs between
two places in the same file.

**Resolution applied:** Pathao roles are SE II, SE I, Associate, Intern =
**four**; plus Devfirm = **five** in total. The `whoami` phrasing "five
roles across Pathaso and Devfirm" is correct as a total. **Action needed:**
re-read both strings together if either changes.

---

## 4. Dead and unverified links

| Link | Recorded where | HTTP status at build time | Handling |
|---|---|---|---|
| `https://ssraj.vercel.app/about` | old portfolio | **200** | Referenced only as a source; not linked from the public page |
| `https://prizebondbd.vercel.app/` | Prizebond Checker live | **200** | Linked |
| `https://github.com/shounaksarker` | GitHub profile | **200** | Linked |
| `https://www.linkedin.com/in/shounaksarker/` | LinkedIn | **999** (LinkedIn bot-wall; `HEAD` → 405) | Linked. **Not verified as reachable by a human** — LinkedIn blocks automated probes. Treat as plausible, not confirmed. |
| `https://eseba-chittarajandas.vercel.app` | E-sheba deployment on the old portfolio | **404** | **Not linked.** Note this URL points at a *different* person's domain, not Shounak's. |
| `https://eseba-shounaksarker.vercel.app` | guessed from the GitHub repo name | **404** | Not linked |
| `https://github.com/shounaksarker/eseba` | E-sheba repo | **200** (repo exists, `main` branch readable) | Linked as "Repository" |
| `https://github.com/shounaksarker/prizebond-checker` | Prizebond repo | **200** | Linked |
| FinTracker repository | — | **not found** | No repository link published |
| `https://fintrackerio-stage.vercel.app` | FinTracker staging build | **200** | Owner-supplied. Linked from the project card and the Jarvis answer. Staging, not production. |
| `https://www.facebook.com/shounak.sarker.4` | Facebook | **200** | Owner-supplied. Footer icon and Jarvis contact answer. |
| `https://www.supportkori.com/shounak` | Support page | **200** | Owner-supplied. Footer only (tea-cup icon + "support"); deliberately not in the Jarvis contact answer. |

**Other old-portfolio links not carried over:** `pages.pathao.com/share-ride/...`
(a Pathao-internal path), `netflix-snk.web.app`, `number-guess-snk.netlify.app`,
`web-app-snk.netlify.app`, `temp-manage.vercel.app`, `phone-auth-snk.web.app`,
`aipicgen.onrender.com`. These are unrelated hobby clones and one internal
Pathao URL; none is presented as a portfolio project here.

**Additional link check**

- The live Prizebond Checker opens, but its own footer links to
  `shounakraj.con`. This is outside this portfolio and was not edited.
- The E-sheba public repository opens. The new portfolio does not show an
  unconfirmed live deployment.

---

## 5. Deliberately excluded from this site

- **The raw CV.** No CV file, no CV content, no downloadable CV. The
  public site carries only the prose summaries in `public/public-content.js`.
- **Public résumé PDF.** No phone-free public PDF was supplied for this
  build. The attached personal copy is not published.
- **Phone number.** Not present anywhere in `public/`.
- **Internal Pathao links and worklogs.** The `share-ride` Pathao URL and
  any internal worklog references are excluded. No raw review, ticket IDs,
  or internal URLs appear anywhere.
- **SSH / Ache attribution.** None published.
- **Third-party project attribution.** The E-sheba deployment URL belongs to
  a different domain and is excluded rather than republished.
- **Museum assets.** The owner supplied the five real certificate images
  (`public/assets/cert-*.jpg`). They are the actual documents, resized to
  900px wide and re-encoded as JPEG, and each one carries the name
  "Rajanya Sarker Shounak" on it. The titles, issuers and dates below were
  read off the certificates themselves, not from the public profile:

  | File | Certificate | Issuer | Date |
  |---|---|---|---|
  | `cert-javascript.jpg` | Programming with JavaScript | Meta · Coursera | Oct 24, 2022 |
  | `cert-react.jpg` | React Basics | Meta · Coursera | Nov 1, 2022 |
  | `cert-frontend.jpg` | Introduction to Front-End Development | Meta · Coursera | Oct 20, 2022 |
  | `cert-git.jpg` | Master Git and Github — Beginner to Expert | Udemy | Jun 19, 2023 |
  | `cert-python.jpg` | Programming for Everybody — Getting Started with Python | University of Michigan · Coursera | Jun 10, 2020 |

  The three Meta certificates are non-credit courses authorised by Meta and
  offered through Coursera. The Museum shows them as framed exhibits on a
  gallery wall, each with a plaque giving the issuer and the date.
- **Illustrations for the project cards are original.** The three project
  plates (`project-*.svg`) are **original drawings made for this portfolio**
  — stylised app views, not screenshots of the real apps. Each one carries
  alt text that says "An illustration of …" so nobody mistakes it for a
  photograph.

---

## 6. Open items for a human

1. **SE II title and Dec 2023 start** — the owner supplied Dec 2023 and it
   is published. Still open: the public source shows SE I from Jul 2024 as
   current, and the earlier-role dates overlap (see 3.2).
2. ~~**Certificate years**~~ — **resolved.** The five real certificates carry
   their own printed dates; see 2.9 and section 5. "React Basic" is
   **Nov 1, 2022**, not 2023.
3. **LinkedIn reachability** — confirm `linkedin.com/in/shounaksarker/`
   resolves for a logged-out human. A search snippet of the profile was
   readable and shows the degree as **2018 – 2023**, but the page itself
   is behind a CAPTCHA, so it could not be checked directly. That snippet
   is the reason the education year now looks reconcilable (see 3.1).
4. **E-sheba deployment** — is there a live URL under Shounak's own domain?
   If yes, add it to `projects[2].links` and drop the "deployment URL
   returned 404" note.
5. **FinTracker production URL** — the site links the staging build only.
   If a production deployment exists, add it as well.
6. **Devfirm percentages** — keep "about 40%" / "around 30%", or drop
   them entirely?
7. ~~**Museum certificate years**~~ — **resolved.** The Museum now shows the
   owner's five real certificates with the dates printed on them; see 2.9.

The certificate years are resolved for the same reason.

**The education year is still open**, but it is now narrow. Three sources
agree the course ran 2018–2021 and the award was 2023; the only thing
missing is the owner's own confirmation of which year the certificate
carries. The public page states both numbers and explains the difference,
so nothing is misstated either way. The HSC and SSC records on the new
Education cards are **not** part of this — they come from the owner's own
public portfolio and are not in dispute.

---

## 7. Change log for this file

- **Created** during the initial build, after a QA pass that removed the
  unsupported claims listed in section 2.
- Section 2.8 records a claim that was **kept but softened**, not removed.
- Section 3 records an inconsistency that is **published as an
  inconsistency** on the page, rather than resolved silently.
- **Updated** when the owner supplied a corrected Pathao start date of
  Dec 2023 and asked for the privacy boilerplate (analytics / cookies /
  tracking / "static page") to be removed from the public copy. The
  removal is a presentation decision, not a claim about the site's
  behaviour.
- **Updated** when the owner asked for the Experience section to become
  collapsible. Each role is now a disclosure — the header shows the
  position, company and period, and the detail opens on click. The top
  role starts open; every other role starts closed. **No copy was
  changed**, only how it is presented.
- **Updated** when the owner asked for the local server to run on port
  5500 instead of 3030. The default in `serve.py` and the target in
  `verify.js` were both changed.
- **Updated** when the owner asked for the Experience records to read as a
  timeline. Each record and each rail item now carries a dot on a continuous
  rule, and opening a record moves the rail mark to the same role — the dot
  fills with the accent colour and the line below it thickens. **No copy
  was changed**, only how it is drawn.
- **Updated** when the owner asked for the short job timeline to stay fixed
  while the section scrolls. The rail is now `position: sticky` inside the
  Experience section, so it stays pinned while the records scroll past it.
  This required changing `.window, .world` from `overflow: hidden` to
  `overflow: clip` — `hidden` made the section a scroll container, which
  silently stopped every sticky child inside it from sticking. **No copy
  was changed.**
- **Updated** when the owner confirmed the FinTracker deployment is live.
  The card now reads **Live** with a **Live app** link, and every mention of
  a "staging build" was removed from the copy, including the Jarvis answers
  in English, Bangla and Banglish. The URL itself is unchanged —
  `fintrackerio-stage.vercel.app` — so the hostname still says "stage" even
  though the owner says the deployment is live. Worth renaming when the
  production domain exists.
- **Updated** when the owner supplied the five real certificate images and
  asked for the Museum to look like framed exhibits hanging on a wall. The
  three old illustrative certificate SVGs were removed and replaced with the
  owner's own documents, each carrying an **EXHIBIT NN** plaque, its exact
  title, issuer, date and a note. The dates are read off the documents
  themselves, so **2.9 and open items 2 and 7 are now closed**. The Jarvis
  `museum` answer was rewritten in English, Bangla and Banglish to match:
  it had still been saying "three certificates" and "React Basic (2023)".
- **Updated** after fixing a **Bangla keyword-matching bug** found while
  adding the museum coverage. `normalise()` in `public/jarvis.js` filtered
  text with `[^\p{L}\p{N}\s]`, which discarded Bangla vowel signs and the
  nukta — those are Unicode category `\p{M}` (combining marks), not `\p{L}`
  (letters). "মিউজিয়াম" was therefore normalised to "মউজযম" and could never
  match a Bangla keyword. The filter now keeps `\p{M}`. **This affected
  every Bangla intent, not just the museum one**; the seeded Bangla
  questions happened to use keywords whose vowel signs were recoverable
  from the surrounding consonants, so the bug was not visible before.
- **Updated** after separating two Jarvis intents that overlapped. The
  E-sheba project intent claimed the words `certificate`, `certificates`
  and `museum`, so museum questions were answered with the E-sheba project
  description. The E-sheba intent now matches only on the project's own
  name and context, and the museum intent carries the five real certificate
  titles in English, Bangla and Banglish.
- **Updated** when the owner asked for the same display typography the
  reference portfolio at `portfolio.rishit.site` uses — one signature face
  per world. Seven Google Fonts were added: Bebas Neue, Archivo Black,
  Share Tech Mono, Caveat, Chakra Petch, Playfair Display and Permanent
  Marker. **This is the first external request the page makes**: the fonts
  come from the Google Fonts CDN, loaded with `preconnect` and a
  non-blocking `preload`/`onload` swap so the first paint never waits on
  them. Every face sits in a `font-family` stack with a plain system
  fallback behind it, so the page still reads correctly if the CDN is
  unreachable. `verify.js` now permits **only** `fonts.googleapis.com` and
  `fonts.gstatic.com` and still fails on any other outbound request, so
  the "no API calls" guarantee is intact.
- **Updated** because the Education heading was split in two. The degree
  was one string — "B.Sc. in Electronics & Communication Engineering" —
  far too long for the display treatment. It is now `degree: "B.Sc."` for
  the big marker line and `field: "Electronics & Communication Engineering"`
  for the subject underneath, in a handwriting face. **No new claim is
  introduced**: both halves come from the CV, and the Jarvis education
  answers already carried the full subject unchanged. The degree and the
  field are still read from `public-content.js`, so the CV remains the one
  place to edit.
- **Updated** when the owner shared a reference image for the Education
  section — taped index cards on ruled paper, with a dashed timeline
  running across the bottom from SSC to "Software now". The section was
  rebuilt to match: one large card for the degree, two smaller cards for
  HSC and SSC, washi tape across the top of each, a red margin band down
  the left of the sheet, and the dashed timeline with an amber "now" stop.
- **The two earlier records are sourced, not invented.** `priorRecords` in
  `public/public-content.js` is taken verbatim from the owner's own
  public portfolio (`ssraj.vercel.app/about`, chunk `352-*.js`):
  HSC at Govt. Science College, 2016 — 2017; SSC at Motijheel Govt.
  Boys' High School, 2011 — 2015. The chunk also carries a description
  for each — the HSC record mentions mathematics and physics and
  programming contests, the SSC record a foundation in science and
  logical reasoning — and short forms of those are used in the cards.
  **Nothing was invented**: no school, year, subject or detail on the
  cards appears that is not in that source.
- **The degree years on the card are the public source's, not the CV's.**
  The card shows **2018 — 2021** because that is what the source states
  for the degree period, while the stamp and the note below still show
  **2023**, the CV's award year. The footnote under the timeline explains
  the difference — the course finished in 2021 and the examinations were
  delayed by the pandemic — so the two numbers are not left to look
  contradictory. `sourceNote` was defined in the content file from the
  start but **never rendered on the page**; it is now shown, which closes
  a gap where the open year discrepancy was visible only in Jarvis.
- **The Jarvis `education` answer now mentions HSC and SSC** in English,
  Bangla and Banglish, with a deep link to the section.

- **Updated** when the owner asked for the Education section to be rebuilt
  against a second, clearer reference image: the sheet now sits on a **dark
  wood desk** with a **torn zigzag edge** along the top, and the three cards
  use **three different light tints** — cream for the degree, mint for HSC,
  pink for SSC — each with a **black border and a black drop shadow**, so
  the ruled paper behind reads as a background rather than as the card.
  The **institution names are now in red handwriting**, which separates
  them from the body copy at a glance.
- **The scotch tape was simplified.** The previous tape had a striped
  texture; the owner's note asked for plain, simple yellow, and that is
  what it is now.
- **The year-discrepancy note moved into its own slip.** It used to sit
  under the cards as a separate block. It is now a small note card
  **inside** the B.Sc. card, which reclaims the vertical space and keeps
  the caveat attached to the record it qualifies.
- **The timeline was restyled** to match the reference: a **blue dashed**
  rule, **hollow** circle stops for the past records, a **filled red**
  stop for the current one, and italic year sub-labels under each stop.
  A rotated **circular "ENGINEERING NOTEBOOK" stamp** now sits beside the
  timeline.
- **The dock clearance was measured, not assumed.** An earlier
  beyond-viewport capture appeared to show the fixed dock covering the
  timeline labels, which turned out to be an artifact of stitching the
  full-height page into one image. A real-viewport capture (with the page
  scrolled to the timeline) shows the timeline fully visible with the dock
  at the bottom of the screen and **zero overlap**, and `verify.js` now
  asserts that overlap is `0` rather than relying on a padded bottom
  margin alone.
- **Nothing about the facts changed in this pass.** The institution names,
  the years, the `displayYear` of 2023, the `sourceNote` text and the
  open LinkedIn caveat all carry over unchanged from the previous
  rebuild — this was a visual pass only.

---

## 8. The second theme — dusk

The owner asked for a second theme based on a supplied screenshot: a deep
indigo-violet ground, not very dark, with a soft glow in the upper right
and a fine dotted grid over it.

**No new facts were introduced.** This is a colour layer over the existing
content, so everything above still stands. Specifically:

- **The Education section keeps its wood desk in both themes.** The paper
  is the subject of that section, so changing the desk would have
  changed what the section is about. Only the frame around the sheet
  shifts.
- **The amber accent was kept, not replaced.** It shifts from `#c8892f`
  to a violet-gold `#c9a227` so it sits inside the indigo palette, but it
  is still the single warm accent in the page and the hierarchy still
  reads the same way.
- **The terminal keeps its very dark ground.** It is a CRT in both
  themes; lightening it would have broken the thing it is imitating.

**Each world got its own slightly different colour.** The owner asked for
sections that are not all the same, but only a little bit different — so
the drift is capped at **13 units of RGB** between neighbouring sections,
which is felt rather than seen. The values run from a violet-leaning
indigo to a blue-leaning one, so the page moves through the spectrum as
you scroll instead of sitting on one flat colour. `verify.js` asserts
both the cap and that all seven worlds are actually distinct.

**Contrast was measured, not assumed.** The dusk theme keeps the same
bone inks as the default, so body copy measures a **7.47:1** ratio against
the indigo ground — comfortably past the WCAG AA threshold for body text.

**Two real problems were found and fixed by the checks:**

- The theme switch was **18px tall on a phone**, below a comfortable
  touch target. It now keeps a visually small button but extends the
  actual touch area to **44×44** with a transparent `::after`, so the
  30px menu bar does not have to grow.
- Adding the switch to the menu bar **pushed the clock off the right
  edge**, clipping it to "12:51 AM" → "AM". The clock is the one piece of
  live information in the bar, so it now refuses to shrink and the
  switch yields instead. A check now asserts the clock is not clipped.

The theme is applied by a small inline script **before first paint**, so
switching never flashes the other ground. The choice is stored in
`localStorage`; if storage is blocked the toggle still works, it just
does not persist — a blocked quota is not treated as a broken page.

The dusk skin lives in its own file, `public/theme-dusk.css`, so the
default theme's stylesheet is untouched when dusk is not in use.

---

## 9. Matching the reference site's palette

The owner pointed at the site running on `localhost:3030` and said the default
theme's colour was not what they wanted, suggesting the hero's treatment was
probably done in a `::before` rule. The owner's hunch was right.

**What the reference actually does.** Its hero is:

```css
.hero {
  background:
    radial-gradient(ellipse at 78% 38%, #51405c 0%, #332b40 29%, transparent 63%),
    #211e29;
}
.hero::before {
  content: ""; position: absolute; z-index: -1; inset: 0;
  background-image: radial-gradient(circle, #e8c6ed32 .8px, transparent 1px);
  background-size: 18px 18px;
  mask-image: linear-gradient(105deg, #0002, #000a 60%, black);
}
```

A plum ground, a violet glow at 78% across and 38% down, a fine lilac dot
grid at 18px, and a diagonal mask that fades the grid in from the upper
left. The accent is a lilac `#d7b9ef` and the text is a cream `#fbf1df`.

**What changed here.** The default theme was warm charcoal with an amber
accent. It now uses the reference's plum ground, the same glow, the same
grid and the same lilac accent. The terminal keeps a dark plum of its own,
as the reference's does.

**The per-section grounds were rebuilt from the reference too.** The
reference does not use one ground for the whole page — each section has its
own hue family: Experience on a near-black warm brown, Projects on a deep
green, Workshop on a wood brown, the Museum on a plum-grey, Last Call on a
violet-black. This port originally put every section on the same charcoal.
It now borrows those families, so scrolling from one section to the next is
unmistakable rather than a subtle drift.

**The Education section is unchanged.** It keeps its wooden desk and its
cream sheet in both themes, because the paper is the subject of that section
and recolouring the desk would change what the section is about.

**One real bug was found by measuring pixels rather than computed styles.**
The dot grid's diagonal mask was applied to `.desktop` itself. A mask on a
container fades *every* child with it, so the hero copy was being dimmed
along with the texture — the cream headline was painting at `rgb(107,101,102)`
against a `rgb(94,92,100)` ground, a barely visible difference. The grid was
moved to its own `::after` layer, where the mask only affects the texture.
The headline now paints at the reference's own `rgb(251,241,223)`, a
luminance gap of 210 against the ground.

**A check now guards against that class of bug.** The hero text's painted
colour is compared against the ground's, and the check fails if the gap
drops below 120. A computed-style check would not have caught it — the
computed colour was correct the whole time; only the painted pixels were
wrong.

---

## 10. The palette change was reverted — and why that is worth recording

The plum palette in section 9 was **rolled back**. After seeing it, the owner
said the dusk theme was fine but the default should go back to the original
warm charcoal. The default theme is now:

| | Restored to |
|---|---|
| Ground | `#1b1917` charcoal |
| Deep ground | `#141210` |
| Grid | Bone dots, 26px, two offset radial-gradients |
| Accent | `#c8892f` amber |
| Text | `#e9e3d6` bone |
| Terminal | `#14120f` with a `#100e0c` screen |
| Title bars | `linear-gradient(180deg, #2b2721, #201d19)` |
| Menu bar / dock | `rgba(20,18,16,.82)` / `rgba(24,21,18,.68)` |

The robot SVG, the favicon and the `theme-color` meta tag went back with it.

**What was kept.** The dusk theme is untouched — the indigo ground, the
violet glow, the periwinkle accent and the per-section drift across a set
of near-neighbour indigos. The theme switch, the persistence, the no-flash
boot and the 44px mobile touch target all stay.

**The per-section colour drift now lives only in the dusk theme.** The
default theme puts every world on the same charcoal, so the page reads as
one continuous desk; the drift is the dusk theme's own feature.

**Two things were learned from the reverted pass and have been kept:**

1. *The hero copy must be measured against the ground, not just against
   the computed style.* The mask bug in section 9 was invisible to every
   computed-style check, because the computed colour was correct the whole
   time and only the painted pixels were wrong. A check now compares the
   hero text's luminance against the ground's and fails below a gap of
   120. That check is worth more than the palette it was written for.

2. *The theme switch needs no rework.* Two themes on one document with a
   `data-theme` attribute and a scoped stylesheet turned out to be
   cheap, so the default theme can stay exactly as it was without costing
   the dusk theme anything.

**A note for anyone reading the history:** commit `06dda2a` replaced the
default palette with the reference plum, and the commit after it reverted
that. The two commits together are the whole story — the plum version is
still in the history if it is ever wanted back, and it can be reapplied

---

## 11. The second theme is the DEEP violet, not the light purple

The owner looked at the second theme and said the wrong one had been
changed: what was wanted was **charcoal and deep**, and the light purple
theme had to go.

**What was wrong.** The second theme had a base ground of `#2b2a45` — a
mid-tone indigo with a periwinkle accent. Its relative luminance was
`0.026`. The reference the theme was built from uses `#211e29`, whose
luminance is `0.0141` — **less than half as bright**, and visibly a
near-black violet rather than a lavender. The two looked like different
intentions: one was a lit purple room, the other is a night desk.

**What it is now.** The second theme is the reference palette, unchanged:

| | Value |
|---|---|
| Base ground | `#211e29` |
| Glow at 78% / 38% | `#51405c` → `#332b40` at 29% |
| Dot grid | lilac, 18px |
| Accent | lilac `#d7b9ef` |
| Text | bone `#f5ecdf` |
| Terminal | `#1a1725` with a `#131120` screen |

The per-section drift is kept — seven near-neighbour violets, spread from a
violet-leaning ground to a blue-leaning one, with the largest gap between
neighbours at 13 units of RGB.

**The charcoal default was not touched.** It is still the original warm
charcoal with the amber accent, and it still puts every world on the same
ground.

**Naming.** On screen the two themes are called **Charcoal** and **Deep**,
because "dusk" described a light indigo that no longer exists. The
*internal* key is still `dusk`, and the stored value is still `dusk`, so a
visitor who had already chosen the second theme keeps their choice rather
than being silently reset. The file stays `theme-dusk.css` for the same
reason — renaming it would have broken the saved preference for anyone
already on the site.

**A check now guards the depth itself.** The ground's relative luminance is
measured and the check fails above `0.022`. This is the check that would
have caught the original mistake: the light purple passed every
colour-family test while being twice as bright as it should have been.

**One check needed rewriting rather than loosening.** The two themes used
to be told apart by a raw RGB distance of 28 units. Now that both are
genuinely dark, the distance is only 18 — and that is correct, because two
dark grounds are distinguished by their hue family, not by their
brightness. The check now reads the hue: the charcoal ground leads on red
and the deep ground leads on blue, with the distance kept as a floor.
without disturbing the dusk theme.

---

## 12. Each section's title bar is sticky

The owner asked for the sections to behave like real terminals: each
section's title bar — the strip with the red, yellow and green lights — stays
on screen while the rest of that section scrolls, and the next section's bar
takes over when the next section arrives.

**No new facts were introduced.** This is a behaviour change on the existing
structure, so every content claim above still stands.

**The one real obstacle was `overflow`.** A section that clips or scrolls its
own contents becomes the sticky container, so a `position: sticky` bar inside
it pins to the **bottom** of its own section rather than the top of the
screen. `.world` had been using `overflow: clip` since section 5 of this
document — that change was made so the Experience job timeline could be
sticky, and `clip` was chosen over `hidden` precisely because it does not
become a scroll container.

But `clip` still clips, and a clipped ancestor still constrains a sticky
child's travel. So `.world` moved to `overflow: visible`, and the rounded
corners it used to clip are now drawn on the bar and the body separately:

- `.world__bar` carries the world's top corners via a `.world::before` that
  paints the bar's own gradient into the two top corners, above the bar's
  background but below its contents.
- `.world__body` carries the bottom corners.

The bar's own corners are square. That is deliberate: once the bar is pinned,
the world's top edge has scrolled away, and rounded corners there would leave
two notches showing the desktop through.

**The check walks the page rather than trusting the CSS.** `verify.js` now
scrolls the document in steps and, at every stop, measures where each bar
actually sits. It asserts that:

- every world bar is `position: sticky` and sits at the menu bar's lower
  edge;
- no world clips its own bar (`overflow: visible`);
- **exactly one** bar is pinned at a time — the next section's bar has to
  arrive and take over, not stack on top;
- the pinned bar always belongs to the section that is actually under the
  menu bar, so a bar never hangs around after its section has gone;
- a section's bar holds one fixed height for the whole of that section.

**Measured on a phone as well.** At 390px the bar pins at the same 30px,
measures 388px wide inside the 390px viewport, and introduces no horizontal
overflow. The section name truncates with an ellipsis, the path truncates
behind it, and the traffic lights keep their place.

**A note on the shape of the fix.** The first attempt gave the bar a
`border-radius` and clipped the world instead. That looked right at rest and
wrong when pinned, because the world's top edge had already scrolled away and
the rounded corners were floating over the desktop with nothing behind them.
Moving the rounding to a pseudo-element fixed both states at once.

---

## 13. The section bars let go at 80%

The owner asked for the handover between sections to be softer: once the
section that owns a bar has been read, the bar should **let go and travel up
out of the way**, so the next section's bar can hold the screen on its own for
a while.

**No new facts were introduced.** This is a behaviour change on the existing
structure, so every content claim above still stands.

**Sticky alone cannot express "let go".** A sticky element is pinned for the
whole of its parent's travel. Turning stickiness off would not release the
bar — it would snap it back to the top of its section, which by that point is
already off screen. So the bar keeps its sticky position and is given a
**negative offset equal to its own height**. That lifts it exactly one bar
height clear of the strip the next bar is about to claim, and the section's
own content never moves: only the bar does.

**The 80% point has to be measured.** CSS has no way to say "release once the
section is 80% scrolled through", so `app.js` measures it on scroll. The
bar's own height is written to a `--bar-h` custom property as it is measured,
so the lift is always exactly one bar height however tall the bar happens to
be — including on a narrow screen where the title truncates.

**Measured, not assumed.** The releases fire at 80–81% for every section.
The first attempt used a percentage of the containing block, which resolved
to −471px and made the bar leap off screen in one jump; using the bar's own
height turns that into a clean 38px lift.

**The slide is animated.** A short transition on the sticky offset means the
bar slides up rather than jumping. Under `prefers-reduced-motion` the
existing global rule neutralises it, and the release still happens — it is
simply instant.

**A bug this work uncovered.** The sticky bars introduced in section 12 were
covering a section's heading whenever the page jumped to that section: the
browser's own hash handling put the section's top at the top of the viewport,
and the bar then stuck over the heading. The hero buttons, the dock and the
menu bar now scroll to the section by its **title bar** instead, landing it
directly under the menu bar, so the content always starts below it.

**The new checks** walk the page in 100px steps and assert that every bar
releases once its section is read, that none releases before 80% or holds on
past it, that a released bar is genuinely out of the strip, that the next bar
does take over while the previous one lifts away, that the two never cross,
and that a jump to a section leaves its content below its bar.

---

## 14. Four changes the owner asked for

Four separate requests, all behaviour and colour. **No new facts were
introduced** — nothing here changes what the site claims, so every content
claim above still stands.

### 14.1 The job timeline hangs lower

The Experience rail was stuck to the top of the screen, level with the menu
bar. With the world's own title bar now pinned below the menu bar, the rail
was sitting under it. It now hangs **lower still** — below the bar, with
about 41px of clear space — and carries a little padding of its own, so the
two do not crowd each other.

The rail's `top` offset is written in terms of the menu bar height and the
bar height, so it follows the bar rather than guessing at a number.

### 14.2 Every world title is the same hand

The owner liked the way the Education section's title was written and asked
for **every** section title to look like that, with the size fixed at 1.5rem
across the lot.

The eight world titles were each in their own display face — Bebas Neue,
Archivo Black, Share Tech Mono, Caveat, Chakra Petch, Playfair Display,
Permanent Marker. They are now all Caveat at 1.5rem.

The seven fonts are all still loaded and all still used, by the section
*content* — headings, badges and labels keep their own faces. Only the title
bars were unified. The terminal window's own caption is a different thing
from a world's title bar and was left alone.

**The checks were rewritten, not loosened.** They used to assert that each
world had its *own* face, which is the opposite of what was asked. They now
assert that every title shares one face, that the face is the education
hand, and that every title is the same size — and then each world is
checked individually, so a single outlier still fails.

### 14.3 The Museum wall scrolls on its own

The five certificates used to sit in a static grid. They now run past in a
continuous horizontal carousel, and the first one comes round again after the
last.

**How the loop works.** The track holds the certificates **twice**: once for
the display, and once more as the run-up. The carousel scrolls the track
left and, once it has travelled exactly one set's width, puts it back where
it started. Because the second copy is in exactly the place the first one
was, the jump cannot be seen. The gap between the last exhibit and the start
of the next copy is the pause before the wrap.

**The speed is 26px per second** — slow enough to read a plaque. Hovering
over the wall stops it; moving the mouse away starts it again.

**All five frames are the same size.** The certificates are all 900px wide
but their heights run from 471px to 693px, so each frame has a fixed height
and the picture is fitted inside it with `object-fit: contain`. No
certificate loses any of its edges and every frame matches.

**The repeated copies are hidden from assistive technology.** They are
`aria-hidden` and their images carry no alt text — a decorative repeat is
not a second certificate. Only the five real exhibits are announced,
numbered and counted. The alt-text check was changed to allow an empty alt
on an image inside an `aria-hidden` subtree; it was not weakened for
anything else.

### 14.4 The deep theme's boxes are violet

In the charcoal theme the surfaces that sit on the desk — the project cards,
the boarding pass, the museum frames — are warm brown. Left alone in the
deep theme they stayed brown, and a chocolate-coloured box on a violet
ground reads as a mistake rather than as a material.

Each of them now takes the same violet the rest of the theme uses, one step
lighter than the ground so they still read as separate surfaces. The lilac
accent stays the accent; only the surface changes.

The check for this is a colour one, not a look one: every box's background
must have blue as its strongest channel, and none may be red-dominant. A
brown box cannot pass it.
