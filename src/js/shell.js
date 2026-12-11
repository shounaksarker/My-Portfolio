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
  const sections = [...document.querySelectorAll('main [data-world]')];
  if (sections.length && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (busy) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.dataset.world;
          if (id && id !== current) {
            current = id;
            markActive(id);
            open.setLabel?.(id);
          }
          // A world that scrolls into view may never have been opened from
          // the dock, so its face is asked for here too.
          if (id) onEnter?.(id);
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    for (const section of sections) observer.observe(section);
  }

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
