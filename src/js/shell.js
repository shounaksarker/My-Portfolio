/**
 * The operating system shell.
 *
 * The site behaves like a small desktop: a menu bar across the top, a dock
 * at the bottom with one button per world, and a full-screen wipe when the
 * visitor moves between worlds. The wipe is the important part — without a
 * transition between two very different palettes the jump reads as a broken
 * page, and with one it reads as opening another application.
 *
 * The shell owns no content. It only knows which world is open, and it
 * tells the rest of the page about it.
 */

import { WORLDS, DEFAULT_WORLD, worldById } from './worlds.js';

/** How long the wipe takes, in milliseconds. Kept in one place so the CSS
    and the JS agree and the shell can lock input for exactly that long. */
const WIPE_MS = 620;

/** Build the dock and the menu bar. */
export function createShell({ onOpen, onEnter }) {
  const dock = document.querySelector('.dock-row');
  const menubar = document.querySelector('.menubar');
  const wipe = document.querySelector('.wipe');
  if (!dock || !wipe) return null;

  // --- The dock -----------------------------------------------------------

  const buttons = new Map();

  for (const world of WORLDS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dock-item';
    button.dataset.world = world.id;
    button.dataset.mark = world.mark;
    button.style.setProperty('--c', world.tone);
    button.setAttribute('aria-label', `Open ${world.label}`);

    const tip = document.createElement('span');
    tip.className = 'dock-tip';
    tip.textContent = world.label;
    button.appendChild(tip);

    button.addEventListener('click', () => open(world.id));
    dock.appendChild(button);
    buttons.set(world.id, button);
  }

  // --- The wipe -----------------------------------------------------------

  // The wipe is a row of cells that fold away one after another. Each cell
  // carries the palette of the world being closed, so the screen appears to
  // dissolve into that world before the next one arrives.
  const cells = [];
  for (let i = 0; i < 12; i += 1) {
    const cell = document.createElement('div');
    cell.className = 'wipe-cell';
    // The stagger is set here, in CSS, so the cells fold one after another
    // rather than all at once.
    cell.style.setProperty('--i', String(i));
    wipe.appendChild(cell);
    cells.push(cell);
  }

  let current = DEFAULT_WORLD;
  let busy = false;

  // Set while the shell is moving the page to a world of its own accord.
  // The scroll observer backs off until the page has come to rest, so a
  // deliberate jump is not undone by the band it happened to leave.
  let opened = null;
  let settleTimer = 0;

  // When the reader last moved the page by hand. A reader who scrolls is in
  // charge of where the page is, so the shell does not pull it back to a
  // world after they have moved on from it.
  let lastManualScroll = 0;

  function paint(kind, tone) {
    wipe.className = `wipe k-${kind}`;
    for (const cell of cells) {
      cell.style.background = '';
      cell.style.borderColor = '';
    }
    if (tone) wipe.style.setProperty('--wipe-tone', tone);
  }

  /**
   * Move to a world. The wipe covers the screen, the page scrolls to the new
   * world, and the wipe lifts away.
   */
  async function open(id) {
    const world = worldById(id);
    if (!world || busy) return;

    // The host is told first, so anything a world needs — the globe's Three.js
    // bundle, for one — can start loading while the wipe is still folding.
    onOpen?.(id);

    if (id === current) {
      scrollToWorld(id);
      return;
    }

    busy = true;
    const previous = worldById(current);

    // Fold the screen away using the palette of the world being left.
    paint(previous ? previous.id : 'desk', previous ? previous.tone : '#000');
    wipe.classList.add('is-closing');
    await wait(WIPE_MS * 0.55);

    // While the screen is folded the page jumps rather than scrolls — a
    // smooth scroll would be visible when the wipe lifts.
    current = id;
    scrollToWorld(id, 'auto');
    markActive(id);
    setLabel(id);

    // The observer is told which world the shell opened, and is not allowed
    // to overrule it until the wipe has lifted and the page has come to
    // rest.
    opened = id;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      opened = null;
    }, WIPE_MS);

    // The URL follows the world, so a reload lands back in the same place
    // and a link can point at one world directly.
    const section = document.querySelector(`main [data-world="${id}"]`);
    if (section?.id) {
      history.replaceState(null, '', `#${section.id}`);
    }

    // Bring the new world in with its own colour.
    paint(world.id, world.tone);
    wipe.classList.remove('is-closing');
    wipe.classList.add('is-opening');
    await wait(WIPE_MS * 0.55);

    wipe.classList.remove('is-opening');
    busy = false;

    // Content above the world can change its size while the wipe is up — the
    // terminal finishes its boot and grows, a lazy font arrives and reflows a
    // heading. The browser keeps the reader anchored to the text they were
    // looking at, so the world they chose drifts down and lands off screen.
    // The watcher puts it back.
    startWatching(id);
  }

  /**
   * Keep the reader in place when the world above them changes its size.
   *
   * A world can change its size after it has been opened — the terminal in
   * the desk finishes its boot and grows, a lazy font arrives and reflows a
   * heading. The browser keeps the reader anchored to the text they were
   * looking at, so the world they chose drifts down and lands off screen.
   *
   * The world above the current one is watched, because that is what pushes
   * the current world around. The watch runs for a few seconds after a world
   * opens, which is long enough for the boot and the fonts to settle, and
   * then stops so the reader is never surprised by the page moving.
   */
  let watchTimer = 0;
  let anchorId = null;

  const watcher = new ResizeObserver(() => {
    if (!anchorId) return;

    // The reader has taken over the scroll, so their position wins.
    if (Date.now() - lastManualScroll > 800) {
      stopWatching();
      return;
    }

    const target = document.querySelector(`main [data-world="${anchorId}"]`);
    if (!target) return;

    // The world has to sit at the top of the viewport. If it has drifted,
    // it is put back.
    const drift = Math.round(target.getBoundingClientRect().top);
    if (Math.abs(drift) < 8) return;

    const absolute = target.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: absolute, behavior: 'auto' });
  });

  function startWatching(id) {
    stopWatching();

    const target = document.querySelector(`main [data-world="${id}"]`);
    if (!target) return;

    anchorId = id;

    // The world above is the one that can push this one around.
    const above = target.previousElementSibling;
    if (above) watcher.observe(above);
    watcher.observe(target);

    watchTimer = setTimeout(stopWatching, 3000);
  }

  function stopWatching() {
    clearTimeout(watchTimer);
    watcher.disconnect();
    anchorId = null;
  }

  function markActive(id) {
    for (const [worldId, button] of buttons) {
      button.classList.toggle('on', worldId === id);
      button.setAttribute('aria-current', worldId === id ? 'true' : 'false');
    }
    document.documentElement.dataset.world = id;
  }

  function scrollToWorld(id, behavior = 'smooth') {
    // The lookup is scoped to the page body: the document root and the dock
    // buttons also carry a world, and they are not the thing to scroll to.
    const target = document.querySelector(`main [data-world="${id}"]`);
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top, behavior });
  }

  // --- The menu bar -------------------------------------------------------

  // The menu bar shows which world is open. The label lives outside the
  // conditional below so the shell can always update it.
  const label = menubar?.querySelector('.mb-app');
  const setLabel = (id) => {
    const world = worldById(id);
    if (label && world) label.textContent = world.blurb;
  };

  if (menubar) {
    setLabel(current);

    const clock = menubar.querySelector('.mb-clock');
    if (clock) {
      const tick = () => {
        clock.textContent = new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
      };
      tick();
      setInterval(tick, 30_000);
    }
  }

  open.setLabel = setLabel;

  markActive(current);

  // Track the world the reader is actually looking at, so the dock stays
  // honest while they scroll. The observer is ignored while the shell is
  // moving the page itself — otherwise a smooth scroll past two bands would
  // land on whichever one happened to cross the middle of the screen.
  //
  // A jump is different from a scroll. When the shell moves the page, the
  // observer reports the band it is leaving as still on screen for one
  // frame, and then reports the band it arrived at. Whichever arrives last
  // wins, so a deliberate jump could end up back on the world it left. The
  // shell therefore names the world it opened, and the observer is not
  // allowed to disagree until the page has come to rest.
  const sections = [...document.querySelectorAll('main [data-world]')];

  if (sections.length && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (busy) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.dataset.world;
          // A world that scrolls into view may never have been opened from
          // the dock, so its face is asked for here too.
          if (id) onEnter?.(id);
          if (!id || id === current) continue;
          // If the shell is still settling after a jump, the observer does
          // not get to overrule it.
          if (opened && id !== opened) continue;
          current = id;
          markActive(id);
          open.setLabel?.(id);
          // The reader has arrived at this world by hand, so it is watched
          // too: if the world above grows, they stay where they are.
          startWatching(id);
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    for (const section of sections) observer.observe(section);
  }

  // A reader who scrolls by hand is in charge of where the page is. The
  // shell notes when that happens so it does not pull the page back to a
  // world after the reader has moved on from it.
  const noteManualScroll = () => {
    lastManualScroll = Date.now();
  };
  window.addEventListener('wheel', noteManualScroll, { passive: true });
  window.addEventListener('touchmove', noteManualScroll, { passive: true });
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
      noteManualScroll();
    }
  });

  return {
    open,
    get current() {
      return current;
    },
  };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
