/**
 * App entry point.
 *
 * Wires the mobile menu, the headline cycle, the terminal, the workshop, the
 * Jarvis panel, the readme disclosure, the copy-email action and the museum
 * lightbox. Every feature degrades to a usable static page without JS.
 */

import { headlinePhrases, workshop, profile } from '../content.js';
import { createTerminal } from './terminal.js';
import { createJarvis } from './jarvis.js';
import { initMotion } from './motion.js';
import { restoreTheme } from './themes.js';
import { createShell } from './shell.js';
import { createArcade } from './arcade.js';
import { loadWorldFace } from './world-faces.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Mobile menu ---------- */

function initMenu() {
  const toggle = document.querySelector('.site-header__toggle');
  const menu = document.getElementById('site-menu');
  if (!toggle || !menu) return;

  const setOpen = (open) => {
    menu.dataset.open = String(open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Close' : 'Menu';
  };

  toggle.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(menu.dataset.open !== 'true');
  });

  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('click', (event) => {
    if (menu.dataset.open === 'true' && !menu.contains(event.target) && !toggle.contains(event.target)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.dataset.open === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });
}

/* ---------- Headline cycle ---------- */

function initHeadline() {
  const phrase = document.querySelector('.hero__phrase');
  const cycle = document.getElementById('cycle-headline');
  const story = document.getElementById('hero-story');
  if (!phrase || !cycle || !story) return;

  let index = 0;
  let timer;
  cycle.addEventListener('click', () => {
    index = (index + 1) % headlinePhrases.length;
    const next = headlinePhrases[index];
    clearTimeout(timer);
    phrase.dataset.swapping = 'true';
    timer = setTimeout(() => {
      phrase.textContent = next.lines.join(' ');
      story.href = next.story;
      phrase.dataset.swapping = 'false';
    }, prefersReducedMotion.matches ? 0 : 90);
  });
}

/* ---------- Terminal ---------- */

function initTerminal() {
  const output = document.getElementById('terminal-output');
  const input = document.getElementById('terminal-input');
  const form = document.getElementById('terminal-form');
  const examples = document.querySelector('.terminal__examples');
  const toggle = document.getElementById('terminal-toggle');
  const body = document.getElementById('terminal-body');
  const section = document.getElementById('terminal');
  if (!output || !input || !form || !examples) return;

  const terminal = createTerminal({
    output,
    input,
    form,
    examples,
    onAsk: (question) => jarvis.open(question),
  });

  // The terminal boots itself once the page is ready. It waits for the first
  // paint so the boot animation is not competing with the hero paint.
  if (terminal) {
    const startBoot = () => terminal.boot();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startBoot, { once: true });
    } else {
      startBoot();
    }
  }

  if (toggle && body) {
    function show(open) {
      body.hidden = !open;
      section.dataset.open = String(open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? '−' : '+';
    }
    show(!window.matchMedia('(max-width: 599px)').matches);
    toggle.addEventListener('click', () => show(body.hidden));
  }
  return terminal;
}

/* ---------- Workshop ---------- */

function initWorkshop() {
  const tools = Array.from(document.querySelectorAll('.workshop__tool'));
  const panel = document.getElementById('workshop-panel');
  const title = document.getElementById('workshop-title');
  const body = document.getElementById('workshop-body');
  const link = document.getElementById('workshop-link');
  if (!tools.length || !panel || !title || !body || !link) return;

  let current = 0;

  function select(next, { focus = false } = {}) {
    const tool = workshop[next];
    if (!tool) return;
    current = next;

    tools.forEach((button, index) => {
      const selected = index === next;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus();
    });

    panel.setAttribute('aria-labelledby', `tool-${tool.id}`);
    title.textContent = tool.title;
    body.textContent = tool.body;
    link.textContent = `${tool.linkLabel} →`;
    link.href = tool.link;
  }

  tools.forEach((button, index) => {
    button.addEventListener('click', () => select(index));
  });

  tools[0].tabIndex = 0;

  const list = document.querySelector('.workshop__tools');
  list.addEventListener('keydown', (event) => {
    let next = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (current + 1) % tools.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (current - 1 + tools.length) % tools.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = tools.length - 1;
    }
    if (next === null) return;
    event.preventDefault();
    select(next, { focus: true });
  });
}

/* ---------- Readme deep link ---------- */

function initReadme() {
  const readme = document.getElementById('readme');
  if (!readme) return;

  function openFromHash() {
    if (window.location.hash !== '#readme') return;
    readme.open = true;
  }

  openFromHash();
  window.addEventListener('hashchange', openFromHash);
}

/* ---------- Copy email ---------- */

function initCopyEmail() {
  const button = document.getElementById('copy-email');
  if (!button) return;

  let timer = null;

  button.addEventListener('click', async () => {
    const email = profile.email;

    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(email);
        button.textContent = 'Copied';
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          button.textContent = 'Copy email';
        }, 1500);
        return;
      } catch {
        /* fall through to the selectable-text fallback */
      }
    }

    // Clipboard unavailable: select the address so the visitor can copy it.
    const target = document.querySelector('.last-call__email');
    if (!target) return;
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    button.textContent = 'Select email';
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      button.textContent = 'Copy email';
    }, 1500);
  });
}

/* ---------- Museum lightbox ---------- */

function initLightbox() {
  const lightbox = document.getElementById('lightbox');
  const image = document.getElementById('lightbox-image');
  const caption = document.getElementById('lightbox-caption');
  const closeButton = document.getElementById('lightbox-close');
  if (!lightbox || !image || !caption || !closeButton) return;

  let opener = null;

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-lightbox]');
    if (!trigger) return;
    const figure = trigger.querySelector('img');
    if (!figure) return;
    opener = trigger;
    image.src = figure.currentSrc || figure.src;
    image.alt = figure.alt;
    caption.textContent = figure.alt;
    lightbox.showModal();
  });

  closeButton.addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener('close', () => {
    if (opener && typeof opener.focus === 'function') opener.focus();
    opener = null;
  });
}

/* ---------- Jarvis ---------- */

const jarvis = createJarvis({
  dialog: document.getElementById('jarvis'),
  log: document.getElementById('jarvis-log'),
  input: document.getElementById('jarvis-input'),
  form: document.getElementById('jarvis-form'),
  closeButton: document.getElementById('jarvis-close'),
  listenButton: document.getElementById('jarvis-listen'),
  speakButton: document.getElementById('jarvis-speak'),
  stopButton: document.getElementById('jarvis-stop'),
  status: document.getElementById('jarvis-status'),
});

function initJarvisTriggers() {
  const trigger = document.getElementById('ask-jarvis');
  if (trigger) trigger.addEventListener('click', () => jarvis.open());
}

/* ---------- The lanyards ---------- */

function initLanyards() {
  const badges = document.querySelectorAll('.lanyard__badge');
  for (const badge of badges) {
    // The badge turns over on hover on a pointer, and on tap everywhere else.
    badge.setAttribute('tabindex', '0');
    badge.setAttribute('role', 'button');
    badge.setAttribute('aria-label', 'Turn this badge over');

    const toggle = () => badge.classList.toggle('is-flipped');

    badge.addEventListener('click', toggle);
    badge.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggle();
      }
    });
  }
}

/* ---------- Deep-link handling ---------- */

function initDeepLinks() {
  // A deep link such as /experience#support should reveal and scroll to it.
  function revealFromHash() {
    const hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    const target = document.querySelector(hash);
    if (!target) return;

    const details = target.closest('details');
    if (details) details.open = true;

    const story = target.closest('.story');
    if (story) {
      const roleDetails = story.closest('details');
      if (roleDetails) roleDetails.open = true;
    }

    target.scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  revealFromHash();
  window.addEventListener('hashchange', revealFromHash);
}

/* ---------- Boot ---------- */

initMenu();
initHeadline();
restoreTheme();
initTerminal();
initWorkshop();
initReadme();
initCopyEmail();
initLightbox();
initJarvisTriggers();
initDeepLinks();
initMotion();
initLanyards();

// The shell owns the world switching. The terminal asks it to open a world,
// so the dock, the wipe and the terminal always agree.
const shell = createShell({
  onOpen: (id) => {
    // The host is told which world is opening, so anything that world needs
    // can start loading while the wipe is still folding: the globe's Three.js
    // bundle, and the face that world writes its headings in.
    if (id === 'globe') initGlobe();
    loadWorldFace(id);
  },
  onEnter: (id) => {
    // A world scrolled into view rather than opened still needs its face.
    loadWorldFace(id);
  },
});
if (shell) {
  window.shounakShell = shell;
  document.documentElement.dataset.world = shell.current;
}

/* ---------- The arcade ---------- */

// The cabinet is built straight away — the canvas is small and the game only
// draws when the visitor presses start.
const arcade = createArcade({
  canvas: document.querySelector('#arcade-canvas'),
  overlay: document.querySelector('#arcade-overlay'),
  startButton: document.querySelector('#arcade-start'),
  scoreEl: document.querySelector('#arcade-score'),
  highEl: document.querySelector('#arcade-high'),
  levelEl: document.querySelector('#arcade-level'),
  livesEl: document.querySelector('#arcade-lives'),
});
if (arcade) window.shounakArcade = arcade;

/* ---------- The globe ---------- */

// Three is a large module and the globe is the last world on the page, so it
// is only fetched the first time the visitor opens it.
let globe = null;
let globeStarted = false;

async function initGlobe() {
  if (globeStarted) return;
  globeStarted = true;
  const { createGlobe } = await import('./globe.js');
  if (!document.body.contains(document.querySelector('#globe-canvas'))) return;
  globe = createGlobe({
    canvas: document.querySelector('#globe-canvas'),
    pinButtons: document.querySelectorAll('[data-pin]'),
  });
  if (globe) window.shounakGlobe = globe;
}

// The globe is also started when the visitor lands straight on it by hash.
if (window.location.hash === '#globe') initGlobe();

const time = document.querySelector('#desk-time');
if (time) {
  const dhakaClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit'
  });
  const tick = () => { time.textContent = dhakaClock.format(new Date()); };
  tick();
  window.setInterval(tick, 15000);
}
