/**
 * Static site generator.
 *
 * Reads the shared content module and writes two fully-rendered HTML pages
 * (index.html and experience/index.html). Both routes deliver their text,
 * headings and links in the first HTML response — no client-side routing.
 *
 *   node scripts/build.mjs
 */

import { readFile, writeFile, mkdir, copyFile, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const outDir = path.join(root, 'public');

/** Minimal HTML escaping for text nodes and attribute values. */
const esc = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const contentModule = await import(
  path.join(srcDir, 'content.js').replace(/\\/g, '/') + `?t=${Date.now()}`
);
const {
  profile,
  headlinePhrases,
  todo,
  projects,
  experiencePreview,
  roles,
  education,
  workshop,
  exhibits,
  readme,
  lastCall,
  terminalExamples,
  terminalCommands,
  arcade,
  globe,
} = contentModule;

const CSS = ['styles.css', 'components.css', 'experience.css', 'studio.css', 'shell.css', 'worlds.css']
  .map((file) => `<link rel="stylesheet" href="/assets/${file}">`)
  .join('\n  ');

const navLink = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;

function desktopHeader() {
  return `<header class="site-header">
  <div class="wrapper site-header__inner">
    <a class="site-header__brand" href="/" aria-label="Shounak — home"><span class="brand-key" aria-hidden="true">⌘</span> Shounak<span class="brand-dot">.</span></a>
    <nav class="site-header__nav site-header__nav--wide" aria-label="Primary">
      ${navLink('/experience', 'Experience')}
      ${navLink('/#projects', 'Projects')}
      ${navLink('/#museum', 'Museum')}
      ${navLink(profile.cv, 'Résumé ↗')}
    </nav>
    <nav class="site-header__nav site-header__nav--narrow" aria-label="Primary">
      ${navLink('/experience', 'Experience')}
    </nav>
    <button class="site-header__toggle" type="button" aria-expanded="false" aria-controls="site-menu">Menu</button>
  </div>
  <div class="site-header__menu" id="site-menu" data-open="false">
    ${navLink('/experience', 'Experience')}
    ${navLink('/#projects', 'Projects')}
    ${navLink('/#museum', 'Museum')}
    ${navLink(profile.cv, 'Résumé ↗')}
  </div>
</header>`;
}

/**
 * The operating system chrome.
 *
 * The menu bar sits above the page and the dock floats below it. The dock is
 * built by the shell script from the world registry, so the markup here is
 * only the empty frame it fills.
 */
function shellMarkup() {
  return `<div class="menubar" role="banner">
  <span class="mb-brand">shounak_os</span>
  <span class="mb-app">the front desk — who this is</span>
  <span class="mb-sp"></span>
  <span class="mb-clock" aria-label="Time">00:00</span>
</div>
<div class="wipe" aria-hidden="true"></div>`;
}

/**
 * The dock sits at the end of the body rather than the start.
 *
 * The menu bar is at the top of the screen and the dock is at the bottom, so
 * this keeps the reading order and the tab order the same: the brand link
 * first, the page, then the worlds.
 */
function dockMarkup() {
  return `<div class="dock">
  <div class="dock-row" role="navigation" aria-label="Worlds"></div>
</div>`;
}


function todoMarkup() {
  return `<aside class="desk-note" aria-label="Todo list">
    <p class="desk-note__title">todo.txt</p>
    <ul>${todo.map(item => item.href
      ? `<li><a href="${esc(item.href)}"><span aria-hidden="true">□</span> ${esc(item.text)}</a></li>`
      : `<li><span aria-hidden="true">☑</span> ${esc(item.text)}</li>`).join('')}</ul>
  </aside>`;
}

function heroMarkup() {
  const first = headlinePhrases[0];
  return `<section class="hero" data-world="desk">
  <div class="wrapper">
    <div class="hero__grid">
      <div class="hero__lead">
        <p class="role-line"><i aria-hidden="true"></i> ${esc(profile.title)} <span>/</span> Pathao</p>
        <h1 class="signature"><span>Rajanya Sarker </span>Shounak<span aria-hidden="true" class="signature-dot">.</span></h1>
        <p class="hero__headline" id="hero-headline">I write code that <a id="hero-story" class="hero__phrase" href="${esc(first.story)}">${esc(first.lines.join(' '))}</a>
          <button id="cycle-headline" class="hero__cycle" type="button" aria-label="Show another example of my work" title="Next story">↻</button></p>
        <div class="hero__actions"><a class="btn btn--primary" href="/experience">View experience <span aria-hidden="true">↗</span></a>
          <a class="desk-projects" href="#projects">See projects <span aria-hidden="true">↓</span></a></div>
      </div>
      <button class="companion" type="button" id="ask-jarvis" aria-haspopup="dialog" aria-label="Ask Jarvis about my work">
        <span class="orbit" aria-hidden="true" data-drift></span>
        <span class="companion__tilt" data-parallax="0.08">
          <picture><source media="(max-width: 599px)" srcset="/assets/img/jarvis-320.webp">
            <img class="companion__image" src="/assets/img/jarvis-600.webp" width="370" height="600" fetchpriority="high" alt="">
          </picture>
        </span>
        <span class="companion__label"><i aria-hidden="true"></i> Ask Jarvis <b aria-hidden="true">↗</b></span>
      </button>
    </div>
    <div class="desk-tools">${terminalMarkup()}${todoMarkup()}</div>
    <nav class="desk-index" aria-label="Desk sections">
      <a href="#experience">Experience</a><a href="#projects">Projects</a><a href="#education">Education</a><a href="#workshop">Workshop</a><a href="#museum">Museum</a>
      <span>Dhaka, BD <time id="desk-time"></time></span>
    </nav>
  </div>
</section>`;
}

function terminalMarkup() {
  return `<section class="terminal" id="terminal" aria-label="Portfolio terminal">
    <div class="terminal__bar"><div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>
      <span class="terminal__title">shounak <b>/</b> portfolio <b>—</b> zsh</span>
      <button class="terminal__toggle" type="button" id="terminal-toggle" aria-label="Toggle terminal" aria-expanded="true" aria-controls="terminal-body">−</button>
    </div>
    <div class="terminal__body" id="terminal-body">
      <div class="terminal__output" id="terminal-output" role="log" aria-live="polite" aria-label="Terminal output"></div>
      <p class="terminal__hint">Type <strong>help</strong> to explore my portfolio.</p>
      <form class="terminal__prompt" id="terminal-form" autocomplete="off">
        <label class="terminal__prompt-label" for="terminal-input">guest<span>@</span>shounak <b>~ %</b></label>
        <input class="terminal__input" id="terminal-input" name="command" type="text" maxlength="300" aria-label="Terminal command" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="enter command">
      </form>
      <div class="terminal__examples">${terminalExamples.map(cmd => `<button class="terminal__example" type="button" data-command="${esc(cmd)}">${esc(cmd)}</button>`).join('')}</div>
      <div class="terminal__examples terminal__examples--full">${terminalCommands.map(cmd => `<button class="terminal__example" type="button" data-command="${esc(cmd)}">${esc(cmd)}</button>`).join('')}</div>
      <noscript><a href="/experience">Experience</a> · <a href="#projects">Projects</a> · <a href="#museum">Museum</a> · <a href="#education">Education</a></noscript>
    </div>
  </section>`;
}

/**
 * The lanyards.
 *
 * Each role is a badge on a lanyard. The front of the badge carries the
 * position and the dates; turning it over shows the scope and the stack.
 */
function lanyardsMarkup() {
  return `<section class="section lanyards-world" id="experience" data-world="badges">
  <div class="wrapper">
    <p class="section__eyebrow">Badges</p>
    <h2 class="section__title">Work experience</h2>
    <p class="lanyards-world__blurb">Five roles, five badges on a hook. Turn one over to read what it actually covered.</p>

    <div class="lanyard-rack">
      ${roles
        .map(
          (role, index) => `<article class="lanyard" data-lanyard="${esc(role.id)}" style="--lanyard-index:${index}">
        <span class="lanyard__strap" aria-hidden="true"></span>
        <span class="lanyard__clip" aria-hidden="true"></span>
        <div class="lanyard__badge">
          <div class="lanyard__face lanyard__face--front">
            <span class="lanyard__org">${esc(role.company)}</span>
            <strong class="lanyard__position">${esc(role.position)}</strong>
            <span class="lanyard__dates">${esc(role.startDate)} – ${esc(role.endDate)}</span>
            <span class="lanyard__hint">turn over ↻</span>
          </div>
          <div class="lanyard__face lanyard__face--back">
            <p class="lanyard__scope">${esc(role.scope)}</p>
            <ul class="lanyard__stack">
              ${role.technologies.map((tech) => `<li>${esc(tech)}</li>`).join('')}
            </ul>
            <span class="lanyard__hint">turn back ↻</span>
          </div>
        </div>
      </article>`,
        )
        .join('\n      ')}
    </div>

    <div class="exp-preview">
      <p class="exp-preview__company">${esc(roles[0].company)} · ${esc(roles[0].startDate)} – ${esc(
        roles[0].endDate,
      )}</p>
      ${experiencePreview
        .map(
          (row) => `<div class="exp-preview__row">
        <h3 class="exp-preview__row-title">${esc(row.title)}</h3>
        <p>${esc(row.impact)}</p>
        <a class="text-link" href="${esc(row.link)}">${esc(row.linkLabel)} →</a>
      </div>`,
        )
        .join('\n      ')}
      <a class="exp-preview__more" href="/experience">View full experience →</a>
    </div>
  </div>
</section>`;
}

function projectsMarkup() {
  return `<section class="section" id="projects" data-world="projects">
  <div class="wrapper">
    <p class="section__eyebrow">The work</p>
    <h2 class="section__title">Selected projects</h2>
    <div class="projects">
      ${projects
        .map(
          (project) => `<article class="card project" id="${esc(project.id)}">
        <div class="project-art project-art--${esc(project.id)}" aria-hidden="true">${project.id === 'prizebond'
          ? '<div class="paper-bond"><b>PRIZE BOND</b><span>৳ 100</span><i>০৩৮২৭১৫</i></div>'
          : '<div class="ledger-chart"><b>Fintracker</b><div><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>'}</div>
        <h3 class="project__title">${esc(project.title)}</h3>
        <p class="project__summary">${esc(project.summary)}</p>
        <div class="project__block">
          <p class="project__block-label">Problem</p>
          <p>${esc(project.problem)}</p>
        </div>
        <div class="project__block">
          <p class="project__block-label">Implementation</p>
          <p>${esc(project.implementation)}</p>
        </div>
        <div class="project__tags">
          ${project.technologies.map((tech) => `<span class="project__tag">${esc(tech)}</span>`).join('\n          ')}
        </div>
        ${
          project.live || project.repo
            ? `<div class="project__links">
          ${project.live ? `<a class="text-link" href="${esc(project.live)}" rel="noopener">Live site ↗</a>` : ''}
          ${project.repo ? `<a class="text-link" href="${esc(project.repo)}" rel="noopener">Source code ↗</a>` : ''}
        </div>`
            : ''
        }
      </article>`,
        )
        .join('\n      ')}
    </div>
  </div>
</section>`;
}

function educationMarkup() {
  return `<section class="section" id="education" data-world="notebook">
  <div class="edu-desk">
    <div class="edu-props" aria-hidden="true">
      <span class="edu-prop edu-prop--ring"></span>
      <span class="edu-prop edu-prop--pencil"></span>
    </div>
    <div class="edu-sheet">
      <div class="edu-sheet__head">
        <p class="edu-print">education record</p>
        <h2 class="edu-title">${esc(education.marker)}</h2>
        <p class="edu-hand">${esc(education.markerNote)}</p>
      </div>
      <div class="edu-grid">
        <div class="edu-card">
          <span class="edu-card__tape" aria-hidden="true"></span>
          <b class="edu-card__title">${esc(education.degree)}</b>
          <span class="edu-card__meta">${esc(education.institution)}</span>
          <strong class="edu-card__year">${esc(education.year)}</strong>
          <p class="edu-card__note">${esc(education.detail)}</p>
        </div>
        <div class="edu-cards">
          ${education.secondary
            .map(
              (item, index) => `<div class="edu-index edu-index--${index}">
              <span class="edu-index__tape" aria-hidden="true"></span>
              <b class="edu-index__title">${esc(item.label)}</b>
              <span class="edu-index__meta">secondary</span>
              <strong class="edu-index__value">${esc(item.value)}</strong>
            </div>`,
            )
            .join('\n          ')}
        </div>
      </div>
      <div class="edu-path">
        <ol class="edu-path__list">
          ${education.path
            .map(
              (stop) => `<li class="edu-stop${stop.now ? ' edu-stop--now' : ''}">
            <i aria-hidden="true"></i>
            <b class="edu-stop__title">${esc(stop.title)}</b>
            <span class="edu-stop__note">${esc(stop.note)}</span>
            <small class="edu-stop__year">${esc(stop.year)}</small>
          </li>`,
            )
            .join('\n          ')}
        </ol>
      </div>
    </div>
  </div>
</section>`;
}

/**
 * The bench.
 *
 * The workshop is a workbench: the tools hang on a pegboard above it, and
 * picking one puts its card on the bench below.
 */
function benchMarkup() {
  return `<section class="section bench-world" id="workshop" data-world="bench">
  <div class="wrapper">
    <p class="section__eyebrow">The bench</p>
    <h2 class="section__title">Tools I reach for</h2>
    <p class="bench-world__blurb">Six tools, hung on the board. Pick one and it comes down to the bench so you can read what it was used for.</p>

    <div class="pegboard">
      <div class="pegboard__holes" aria-hidden="true"></div>
      <div class="workshop__tools" role="tablist" aria-label="Workshop tools">
        ${workshop
          .map(
            (tool, index) => `<button class="workshop__tool" type="button" role="tab" id="tool-${esc(
              tool.id,
            )}" aria-controls="workshop-panel" aria-selected="${index === 0 ? 'true' : 'false'}" tabindex="${
              index === 0 ? '0' : '-1'
            }" data-tool="${esc(tool.id)}">
          <span class="workshop__tool-mark" aria-hidden="true"></span>
          <span class="workshop__tool-label">${esc(tool.label)}</span>
        </button>`,
          )
          .join('\n        ')}
      </div>
    </div>

    <div class="bench">
      <div class="bench__surface" aria-hidden="true"></div>
      <div class="workshop__panel" id="workshop-panel" role="tabpanel" aria-labelledby="tool-${esc(
        workshop[0].id,
      )}" tabindex="0">
        <h3 class="workshop__panel-title" id="workshop-title">${esc(workshop[0].title)}</h3>
        <p class="workshop__panel-body" id="workshop-body">${esc(workshop[0].body)}</p>
        <a class="text-link" id="workshop-link" href="${esc(workshop[0].link)}">${esc(
          workshop[0].linkLabel,
        )} →</a>
      </div>
    </div>
  </div>
</section>`;
}

function exhibitMarkup(exhibit) {
  if (!exhibit.image) {
    return `<article class="exhibit exhibit--text" id="${esc(exhibit.id)}">
      <div class="exhibit__text-only">
        <h3 class="exhibit__title">${esc(exhibit.title)}</h3>
        <p>${esc(exhibit.caption)}</p>
        <p class="exhibit__meta">${esc(exhibit.issuer)} · ${esc(exhibit.year)}</p>
      </div>
    </article>`;
  }
  return `<article class="exhibit${exhibit.large ? ' exhibit--large' : ''}" id="${esc(exhibit.id)}">
      <figure class="exhibit__figure">
        <button class="exhibit__image-button" type="button" data-lightbox="${esc(
          exhibit.id,
        )}" aria-label="View larger: ${esc(exhibit.title)}">
          <picture>
            <source type="image/avif" srcset="${esc(exhibit.imageSrcSet)}" sizes="(max-width: 599px) 100vw, (max-width: 1279px) 50vw, 560px">
            <source type="image/webp" srcset="${esc(exhibit.imageFallbackSrcSet)}" sizes="(max-width: 599px) 100vw, (max-width: 1279px) 50vw, 560px">
            <img class="exhibit__image" src="${esc(exhibit.imageFallback)}" width="${exhibit.width}" height="${exhibit.height}" alt="${esc(
              exhibit.alt,
            )}" loading="lazy" decoding="async" style="object-position:${esc(exhibit.focal)}">
          </picture>
        </button>
      </figure>
      <div class="exhibit__body">
        <h3 class="exhibit__title">${esc(exhibit.title)}</h3>
        <p class="exhibit__caption">${esc(exhibit.caption)}</p>
        <p class="exhibit__meta">${esc(exhibit.issuer)} · ${esc(exhibit.year)}</p>
      </div>
    </article>`;
}

function museumMarkup() {
  return `<section class="museum" id="museum" data-world="museum">
  <div class="wrapper">
    <h2 class="museum__title">The Museum</h2>
    <p class="museum__intro">A presentation in Dhaka and two milestones from my early frontend work.</p>
    <div class="museum__grid">
      ${exhibits.map(exhibitMarkup).join('\n      ')}
    </div>
  </div>
</section>`;
}

function arcadeMarkup() {
  return `<section class="section arcade-world" id="arcade" data-world="arcade">
  <div class="wrapper">
    <p class="section__eyebrow">${esc(arcade.eyebrow)}</p>
    <h2 class="section__title">${esc(arcade.title)}</h2>
    <p class="arcade-world__blurb">${esc(arcade.blurb)}</p>

    <div class="cabinet">
      <div class="cabinet__marquee">
        <span class="cabinet__marquee-brand">SHQ-OS</span>
        <span class="cabinet__marquee-title">${esc(arcade.cabinetLabel)}</span>
      </div>
      <div class="cabinet__screen">
        <div class="crt">
          <canvas class="crt__canvas" id="arcade-canvas" width="320" height="240" role="img" aria-label="Arcade game. Press start, then use the arrow keys and space to play."></canvas>
          <div class="crt__overlay" id="arcade-overlay">
            <p class="crt__ready">${esc(arcade.pressStart)}</p>
            <button class="crt__start" id="arcade-start" type="button">${esc(arcade.startLabel)}</button>
          </div>
          <div class="crt__scanlines" aria-hidden="true"></div>
          <div class="crt__glass" aria-hidden="true"></div>
        </div>
        <div class="cabinet__hud" aria-hidden="true">
          <span><b>${esc(arcade.scoreLabel)}</b> <i id="arcade-score">0000</i></span>
          <span><b>${esc(arcade.highScoreLabel)}</b> <i id="arcade-high">0000</i></span>
          <span><b>${esc(arcade.levelLabel)}</b> <i id="arcade-level">1</i></span>
          <span><b>${esc(arcade.livesLabel)}</b> <i id="arcade-lives">♥♥♥</i></span>
        </div>
      </div>
      <div class="cabinet__panel">
        <div class="cabinet__controls" aria-hidden="true">
          <span class="cabinet__stick"></span>
          <span class="cabinet__buttons"><i></i><i></i><i></i></span>
        </div>
        <p class="cabinet__controls-note">${esc(arcade.controls)}</p>
      </div>
    </div>

    <div class="arcade-world__below">
      <div class="cart-shelf" role="list" aria-label="Cartridges">
        ${arcade.cartridges.map((cart) => `<button class="cart" type="button" role="listitem" data-cart="${esc(cart.id)}" style="--cart-accent:${esc(cart.accent)}">
          <span class="cart__label">${esc(cart.label)}</span>
          <span class="cart__year">${esc(cart.year)}</span>
          <span class="cart__blurb">${esc(cart.blurb)}</span>
        </button>`).join('\n        ')}
      </div>

      <div class="scoreboard">
        <h3 class="scoreboard__title">High scores</h3>
        <ol class="scoreboard__list">
          ${arcade.leaderboard.map((row) => `<li class="scoreboard__row">
            <span class="scoreboard__rank">${row.rank}</span>
            <span class="scoreboard__name">${esc(row.name)}</span>
            <span class="scoreboard__tag">${esc(row.tag)}</span>
            <span class="scoreboard__score">${row.score}</span>
          </li>`).join('\n          ')}
        </ol>
        <p class="scoreboard__note">The leaderboard is the project list, scored. Nothing here is a filler number.</p>
      </div>
    </div>
  </div>
</section>`;
}

function globeMarkup() {
  return `<section class="section globe-world" id="globe" data-world="globe">
  <div class="wrapper">
    <p class="section__eyebrow">${esc(globe.eyebrow)}</p>
    <h2 class="section__title">${esc(globe.title)}</h2>
    <p class="globe-world__blurb">${esc(globe.blurb)}</p>

    <div class="globe-stage">
      <div class="globe-canvas-wrap">
        <canvas class="globe-canvas" id="globe-canvas" aria-label="A globe with the places this work reaches pinned to it" role="img"></canvas>
        <p class="globe-canvas__hint">${esc(globe.readout)}</p>
      </div>
      <div class="globe-pins">
        ${globe.pins.map((pin) => `<button class="globe-pin" type="button" data-pin="${esc(pin.id)}" data-lat="${pin.lat}" data-lon="${pin.lon}">
          <span class="globe-pin__label">${esc(pin.label)}</span>
          <span class="globe-pin__country">${esc(pin.country)}</span>
          <span class="globe-pin__note">${esc(pin.note)}</span>
        </button>`).join('\n        ')}
      </div>
    </div>
  </div>
</section>`;
}

function readmeMarkup() {
  return `<section class="wrapper">
  <details class="readme" id="readme">
    <summary><span class="readme__chevron" aria-hidden="true">›</span>$ cat readme.txt</summary>
    <div class="readme__body">
      ${readme.lines.map((line) => `<p>${esc(line)}</p>`).join('\n      ')}
      <p>
        <a href="/#prizebond">Prizebond Checker</a> ·
        <a href="/#fintracker">Fintracker</a> ·
        <a href="${esc(profile.github)}" rel="noopener">GitHub</a> ·
        <a href="${esc(profile.linkedin)}" rel="noopener">LinkedIn</a> ·
        <a href="${esc(profile.cv)}">CV</a>
      </p>
    </div>
  </details>
</section>`;
}

/**
 * The window.
 *
 * The contact is an application window: a title bar with the usual three
 * buttons, and the body of the app underneath it.
 */
function windowMarkup() {
  return `<section class="section window-world" id="contact" data-world="window">
  <div class="wrapper">
    <div class="os-window">
      <div class="os-window__bar">
        <span class="os-window__dots" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="os-window__title">contact — ${esc(profile.name)}</span>
        <span class="os-window__meta">${esc(profile.location)}</span>
      </div>
      <div class="os-window__body">
        <h2 class="last-call__title">${esc(lastCall.heading)}</h2>
        <p class="last-call__line">${esc(lastCall.line)}</p>
        <div class="last-call__actions">
          <a class="btn btn--primary" href="mailto:${esc(profile.email)}">Email</a>
          <button class="btn btn--quiet" type="button" id="copy-email">Copy email</button>
          <a class="btn btn--quiet" href="${esc(profile.linkedin)}" rel="noopener">LinkedIn</a>
          <a class="btn btn--quiet" href="${esc(profile.github)}" rel="noopener">GitHub</a>
          <a class="btn btn--quiet" href="${esc(profile.cv)}">CV</a>
        </div>
        <p class="last-call__email">${esc(profile.email)}</p>
      </div>
    </div>
  </div>
</section>`;
}

function jarvisMarkup() {
  return `<dialog class="jarvis" id="jarvis" aria-labelledby="jarvis-title">
  <div class="jarvis__head">
    <h2 class="jarvis__title" id="jarvis-title">Ask about Shounak</h2>
    <button class="jarvis__close" type="button" id="jarvis-close" aria-label="Close assistant">✕</button>
  </div>
  <div class="jarvis__body">
    <div class="jarvis__log" id="jarvis-log" role="log" aria-live="polite"></div>
    <p class="jarvis__disclosure">Voice input may send audio to your browser’s speech service. You can also type your question.</p>
    <div class="jarvis__voice">
      <button class="jarvis__voice-btn" type="button" id="jarvis-listen">Speak</button>
      <button class="jarvis__voice-btn" type="button" id="jarvis-speak">Read aloud</button>
      <button class="jarvis__voice-btn" type="button" id="jarvis-stop" disabled>Stop</button>
      <span class="jarvis__status" id="jarvis-status" role="status"></span>
    </div>
    <form class="jarvis__form" id="jarvis-form" autocomplete="off">
      <input class="jarvis__input" id="jarvis-input" name="question" type="text" placeholder="Ask about my work…" aria-label="Ask a question" spellcheck="false">
      <button class="jarvis__send" type="submit">Send</button>
    </form>
  </div>
</dialog>`;
}

function lightboxMarkup() {
  return `<dialog class="lightbox" id="lightbox" aria-label="Enlarged exhibit">
  <figure class="lightbox__figure">
    <img class="lightbox__image" id="lightbox-image" alt="">
    <figcaption class="lightbox__bar">
      <span class="lightbox__caption" id="lightbox-caption"></span>
      <button class="lightbox__close" type="button" id="lightbox-close">Close</button>
    </figcaption>
  </figure>
</dialog>`;
}

function page({ title, description, bodyClass = '', main, header: headerMarkup }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="color-scheme" content="light">
<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/jetbrains-mono-latin-variable.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/assets/fonts/instrumentserif-400-italic.woff2" crossorigin>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
  ${CSS}
<noscript><style>.terminal .terminal__body{display:block}.terminal__toggle,.companion__label,.hero__cycle,.terminal__prompt,.terminal__hint,.terminal__examples{display:none}</style></noscript>
</head>
<body class="${bodyClass}">
${shellMarkup()}
${headerMarkup}
<main id="main">
${main}
</main>
<footer class="site-footer">
  <div class="wrapper">
    <p>${esc(profile.name)} — ${esc(profile.title)}, ${esc(profile.companyFull)}, ${esc(profile.location)}.</p>
    <p><a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a> · <a href="${esc(profile.github)}" rel="noopener">GitHub</a> · <a href="${esc(profile.linkedin)}" rel="noopener">LinkedIn</a> · <a href="${esc(profile.portfolio)}" rel="noopener">ssraj.vercel.app</a></p>
  </div>
</footer>
${jarvisMarkup()}
${lightboxMarkup()}
${dockMarkup()}
<script type="module" src="/assets/js/app.js"></script>
</body>
</html>
`;
}

const homeMain = `${heroMarkup()}

${lanyardsMarkup()}

${projectsMarkup()}

${educationMarkup()}

${benchMarkup()}

${museumMarkup()}

${arcadeMarkup()}

${globeMarkup()}

${readmeMarkup()}

${windowMarkup()}`;

const home = page({
  title: `${profile.name} — ${profile.title}`,
  description: `${profile.name}, ${profile.title} at ${profile.companyFull} in ${profile.location}. Frontend architecture, platform systems, and personal projects.`,
  main: homeMain,
  header: desktopHeader(),
});

/* ---------- Experience page ---------- */

function roleStoriesMarkup(role) {
  return role.stories
    .map(
      (story) => `<article class="story${story.id ? ' story--open' : ''}" id="${esc(story.id)}">
          <h3 class="story__title">${esc(story.title)}</h3>
          <p class="story__body">${esc(story.body)}</p>
        </article>`,
    )
    .join('\n        ');
}

function timelineEntryMarkup(role, index) {
  const stories = roleStoriesMarkup(role);
  const inner = `<h2 class="role__heading">${esc(role.position)}</h2>
      <p class="role__company">${esc(role.company)}</p>
      <p class="role__scope">${esc(role.scope)}</p>
      <div class="role__tech">
        ${role.technologies.map((tech) => `<span>${esc(tech)}</span>`).join('\n        ')}
      </div>`;

  if (role.open) {
    return `<div class="timeline__entry">
      <div class="timeline__date">${esc(role.startDate)}<br>${esc(role.endDate)}</div>
      <div class="timeline__dot" aria-hidden="true"></div>
      <div class="timeline__content">
        ${inner}
        <div class="role__stories">
        ${stories}
        </div>
      </div>
    </div>`;
  }

  const summary = `${esc(role.position)} — ${esc(role.company)}`;
  return `<div class="timeline__entry">
      <div class="timeline__date">${esc(role.startDate)}<br>${esc(role.endDate)}</div>
      <div class="timeline__dot" aria-hidden="true"></div>
      <div class="timeline__content">
        <details class="role__disclosure" id="role-${esc(role.id)}"${index === 1 ? ' open' : ''}>
          <summary>
            <span>${summary}</span>
            <span class="role__chevron" aria-hidden="true">›</span>
          </summary>
          <div class="role__stories">
            ${inner}
        ${stories}
          </div>
        </details>
      </div>
    </div>`;
}

const experienceMain = `<section class="exp-page">
  <div class="wrapper">
    <a class="exp-page__back" href="/">← Home</a>
    <h1 class="exp-page__title">Work experience</h1>
    <p class="exp-page__intro">From frontend development at Devfirm to platform engineering at Pathao. A closer look at the systems I’ve built and the people who use them.</p>
    <div class="timeline">
      <div class="timeline__rail" aria-hidden="true"></div>
      ${roles.map(timelineEntryMarkup).join('\n      ')}
    </div>
    <div class="exp-page__aside">
      <h2 class="exp-page__aside-title">Elsewhere</h2>
      <p>Personal projects, the terminal on the homepage, and a plain-text résumé are all one click away.</p>
      <div class="exp-page__aside-links">
        <a class="text-link" href="/#projects">Projects →</a>
        <a class="text-link" href="/#education">Education →</a>
        <a class="text-link" href="/#museum">Museum →</a>
        <a class="text-link" href="${esc(profile.cv)}">CV →</a>
      </div>
    </div>
  </div>
</section>`;

const experience = page({
  title: `Work experience — ${profile.name}`,
  description: `The work history of ${profile.name}, ${profile.title} at ${profile.companyFull}: platform frontend, workload reporting, support tooling and personal projects.`,
  main: experienceMain,
  header: desktopHeader(),
});

/* ---------- Write output ---------- */

await mkdir(path.join(outDir, 'experience'), { recursive: true });
await writeFile(path.join(outDir, 'index.html'), home, 'utf8');
await writeFile(path.join(outDir, 'experience', 'index.html'), experience, 'utf8');

// Copy stylesheets and JS modules into the served tree.
await mkdir(path.join(outDir, 'assets'), { recursive: true });
for (const file of ['styles.css', 'components.css', 'experience.css', 'studio.css', 'shell.css', 'worlds.css']) {
  await copyFile(path.join(srcDir, file), path.join(outDir, 'assets', file));
}

// The JS is authored as ES modules in src/js and served from /assets.
// content.js sits one level up from src/js, so it is copied to /assets/content.js
// to keep the relative import in app.js valid.
await cp(path.join(srcDir, 'js'), path.join(outDir, 'assets', 'js'), { recursive: true });
await copyFile(path.join(srcDir, 'content.js'), path.join(outDir, 'assets', 'content.js'));

// Three.js is vendored rather than loaded from a CDN: the globe has to work
// offline and the site has no third-party request at runtime. The build's
// entry imports its core module relatively, so both files sit together.
const threeDir = path.join(outDir, 'assets', 'vendor', 'three');
await mkdir(threeDir, { recursive: true });
for (const file of ['three.module.js', 'three.core.js']) {
  await copyFile(
    path.join(root, 'node_modules', 'three', 'build', file),
    path.join(threeDir, file),
  );
}

// Favicon: a tiny original robot-head mark.
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#17241E"/><rect x="8" y="9" width="16" height="12" rx="4" fill="#FFFEFA" stroke="#A2DBAC" stroke-width="2"/><rect x="12" y="13" width="2" height="4" fill="#A2DBAC"/><rect x="18" y="13" width="2" height="4" fill="#A2DBAC"/></svg>`;
await writeFile(path.join(outDir, 'favicon.svg'), favicon, 'utf8');

console.log('Built index.html and experience/index.html');
