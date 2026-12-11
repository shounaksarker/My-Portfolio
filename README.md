# Shounak — portfolio

A static portfolio site for **Rajanya Sarker Shounak**, Software Engineer II at Pathao.

Semantic HTML, ordinary CSS and vanilla JavaScript ES modules. No TypeScript,
JSX, framework, animation library, canvas or third-party font request.

## Run it

```bash
npm run build     # generate public/index.html and public/experience/index.html
npm run serve     # serve public/ at http://localhost:4321
```

`npm start` runs both. Node 18+ works for the build; Node 20+ is needed for
`npm run images` (sharp).

```bash
npm run images      # regenerate the AVIF/WebP exhibit thumbnails
npm run check       # verify every internal and external link resolves
node scripts/test-interactions.mjs   # 79 acceptance checks in headless Chromium
node scripts/measure.mjs             # transfer size, LCP and CLS
node scripts/shoot.mjs               # screenshots at every breakpoint
```

## Layout

```
src/
  content.js          single public content source — projects, roles, skills,
                      exhibits, workshop and the assistant's answers
  styles.css          tokens, typography, wrapper, header, buttons
  components.css      hero, robot, terminal, projects, workshop, museum, Jarvis
  experience.css      the /experience timeline
  js/
    app.js            entry point: menu, headline cycle, workshop, readme,
                      copy-email, lightbox, deep links
    motion.js         scroll reveals, hero parallax, the idle orbit drift
    terminal.js       allowlist command interpreter (never evaluates input)
    jarvis.js         dialog panel, voice, focus management
    jarvis-intents.js curated intent map: English, বাংলা, Banglish
scripts/
  build.mjs           static site generator
  serve.mjs           static server with gzip/brotli
  optimize-images.mjs AVIF/WebP generation
  get-fonts.mjs      downloads the self-hosted woff2 faces
  check-links.mjs     link verification
  test-interactions.mjs, test-sprint1.mjs, measure.mjs, shoot.mjs
assets-source/        original exhibit images (not published)
public/               build output — this is what you deploy
```

**The shared content file is `src/content.js`.** The terminal, the workshop and
the Jarvis assistant all read the same IDs from it, so there is one vocabulary
across the site. Editing it and running `npm run build` updates every page.

## Routes

| Route | File | Notes |
|---|---|---|
| `/` | `public/index.html` | Full text and links in the first response |
| `/experience` | `public/experience/index.html` | Refresh works on a static host with a directory-index rule |

If your host does not map `/experience` to `experience/index.html`, add a
rewrite so a direct refresh resolves.

## Deploying

`public/` is the deployable folder. It has no build-time dependencies and no
server-side code.

## Notes

- The CV is a local PDF at `public/assets/cv/CV_Shounak-Software_Engineer.pdf`.
  The header link opens it directly.
- Only the two personal projects with a verified live destination carry
  links. Fintracker has no public repository, so its card is text-only.
- The exhibit images are authentic: the E-sheba presentation photo and the two
  Coursera certificates, cropped and served as AVIF/WebP.
