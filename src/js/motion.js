/**
 * Motion — scroll reveals and hero parallax.
 *
 * Two jobs:
 *
 * 1. Reveal — elements marked with `data-reveal` fade and slide in the first
 *    time they enter the viewport. The markup only carries the marker; this
 *    module is what sets the initial hidden state, so if the script never runs
 *    the page is fully visible instead of blank.
 *
 * 2. Parallax — elements marked with `data-parallax` drift at a fraction of
 *    the scroll speed. The offset is written to a custom property and the CSS
 *    applies it with translate3d, so scrolling stays on the compositor.
 *
 * Both respect prefers-reduced-motion: nothing moves, everything is visible.
 */

/** Stagger step between siblings, in milliseconds. */
const STAGGER = 90;

/** Maximum delay we ever apply, so a long list cannot take forever. */
const MAX_DELAY = 540;

/**
 * Fraction of an element that must be visible before it reveals. Zero means
 * a single pixel counts, which is what we want: an element taller than the
 * viewport would never reach a higher ratio.
 */
const REVEAL_THRESHOLD = 0;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Mark the elements that should reveal. The build script does not know which
 * elements are interesting on every page, so the selectors live here and are
 * matched against whatever the page contains.
 *
 * Each band has its own entrance. The projects band opens like a sheet being
 * pulled up from the bottom, the education notebook tilts flat, the museum
 * is lifted to eye level. Without this every element on the page slides up
 * the same way, and the motion stops reading as choreography.
 */
const REVEAL_TARGETS = [
  { selector: '.role-line', variant: 'up' },
  { selector: '.signature', variant: 'up' },
  { selector: '.hero__headline', variant: 'up' },
  { selector: '.hero__actions', variant: 'up' },

  /* Experience — a measured, businesslike entrance. */
  { selector: '#experience .section__title', variant: 'up' },
  { selector: '#experience .section__eyebrow', variant: 'up' },
  { selector: '#experience .exp-preview__company', variant: 'up' },
  { selector: '#experience .exp-preview__row', variant: 'up', stagger: true },

  /* Projects — the curtain. A project card is a sheet of paper being
     pulled up, and the mask makes the whole band read as one gesture. */
  { selector: '#projects .section__title', variant: 'curtain' },
  { selector: '#projects .section__eyebrow', variant: 'curtain' },
  { selector: '#projects .project', variant: 'curtain', stagger: true },

  /* Education — the sheet is ruled paper, so it lifts up off the desk and
     the cards settle onto it. */
  { selector: '#education .edu-title', variant: 'lift' },
  { selector: '#education .edu-hand', variant: 'tilt' },
  { selector: '#education .edu-print', variant: 'up' },
  { selector: '#education .edu-card', variant: 'tilt' },
  { selector: '#education .edu-index', variant: 'tilt', stagger: true },
  { selector: '#education .edu-stop', variant: 'up', stagger: true },

  /* Workshop — a technical drawer slides open. */
  { selector: '#workshop .section__title', variant: 'up' },
  { selector: '#workshop .section__eyebrow', variant: 'up' },
  { selector: '#workshop .workshop', variant: 'scale' },

  /* Museum — the lift. The exhibits are the reason for the page, so they
     rise into view rather than sliding in sideways. */
  { selector: '#museum .museum__title', variant: 'lift' },
  { selector: '#museum .museum__intro', variant: 'lift' },
  { selector: '#museum .exhibit', variant: 'lift', stagger: true },

  /* Last call — plain and quiet, so the ending lands. */
  { selector: '.last-call__title', variant: 'up' },
  { selector: '.last-call__line', variant: 'up' },
  { selector: '.last-call__actions', variant: 'up' },

  /* Shared components. */
  { selector: '.readme', variant: 'up' },

  /* The /experience page. */
  { selector: '.role__heading', variant: 'up' },
  { selector: '.exp-page__intro', variant: 'up' },
  { selector: '.timeline__entry', variant: 'up', stagger: true },
  { selector: '.exp-page__aside', variant: 'right' },
];

/**
 * Collect the elements to reveal, applying a stagger delay to siblings that
 * were matched by the same selector.
 */
function collectTargets() {
  const found = [];

  for (const { selector, variant, stagger } of REVEAL_TARGETS) {
    const matches = Array.from(document.querySelectorAll(selector));
    if (!matches.length) continue;

    matches.forEach((element, index) => {
      if (element.dataset.reveal) return;
      element.dataset.reveal = variant || 'up';
      if (stagger) {
        const delay = Math.min(index * STAGGER, MAX_DELAY);
        element.style.setProperty('--reveal-delay', `${delay}ms`);
      }
      found.push(element);
    });
  }

  return found;
}

/**
 * Reveal the targets as they scroll into view.
 */
function initReveal() {
  const targets = collectTargets();
  if (!targets.length) return;

  // Reduced motion: show everything now and skip the observer entirely.
  if (prefersReducedMotion()) {
    for (const element of targets) element.classList.add('is-revealed');
    return;
  }

  // Anything already on screen at load reveals straight away, so the first
  // paint is never a blank band above the fold.
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      }
    },
    {
      // Any visible pixel is enough to trigger the reveal. A higher threshold
      // never fires for elements taller than the viewport, which would leave
      // them permanently hidden.
      threshold: REVEAL_THRESHOLD,
      // Start the reveal slightly before the element reaches the fold.
      rootMargin: '0px 0px -8% 0px',
    },
  );

  for (const element of targets) observer.observe(element);

  /*
   * Safety net. IntersectionObserver can miss an element when the page is
   * resized, a fragment link jumps past it, or the browser restores a scroll
   * position. Anything still hidden once scrolling has settled is revealed,
   * so content can never be stranded invisible.
   */
  let settleTimer = null;
  function revealSettled() {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      const stillHidden = [...document.querySelectorAll('[data-reveal]')].filter(
        (element) => !element.classList.contains('is-revealed'),
      );
      if (!stillHidden.length) return;

      // Only rescue elements that are above or near the viewport. Anything
      // further down keeps its reveal, which is the whole point.
      const viewportBottom = window.scrollY + window.innerHeight;
      for (const element of stillHidden) {
        const top = element.getBoundingClientRect().top + window.scrollY;
        if (top <= viewportBottom + window.innerHeight) {
          element.classList.add('is-revealed');
        }
      }
    }, 220);
  }

  window.addEventListener('scroll', revealSettled, { passive: true });
  window.addEventListener('resize', revealSettled);
}

/**
 * Parallax for the hero. Each layer moves at its own rate, given by the
 * `data-parallax` attribute: 0.3 means it drifts 30% of the scroll distance.
 */
function initParallax() {
  const layers = Array.from(document.querySelectorAll('[data-parallax]'));
  if (!layers.length || prefersReducedMotion()) return;

  let ticking = false;

  function update() {
    ticking = false;
    const scrollY = window.scrollY;

    for (const layer of layers) {
      const speed = Number(layer.dataset.parallax) || 0.2;
      const offset = scrollY * speed;
      layer.style.setProperty('--parallax-y', `${offset.toFixed(2)}px`);
    }
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  update();
}

/**
 * A slow, continuous drift for the orbit ring behind the hero. Pauses when the
 * page is hidden so it does not burn battery in a background tab.
 */
function initIdleDrift() {
  const drift = document.querySelector('[data-drift]');
  if (!drift || prefersReducedMotion()) return;

  let raf = null;
  let running = false;

  function frame(time) {
    // 40s per revolution.
    const angle = (time / 40000) * 360;
    drift.style.setProperty('--drift-angle', `${angle.toFixed(2)}deg`);
    raf = window.requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    raf = window.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) window.cancelAnimationFrame(raf);
    raf = null;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  start();
}

export function initMotion() {
  initReveal();
  initParallax();
  initIdleDrift();
}
