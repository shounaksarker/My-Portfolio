/**
 * The worlds.
 *
 * The site is a small operating system. Each band on the page is a world: its
 * own palette, its own display face, its own motion, and its own window
 * chrome. The dock at the bottom switches between them, and the terminal can
 * open one by name.
 *
 * Every world's identity is declared here rather than in a stylesheet, so
 * the dock, the terminal, the transition wipe and the CSS all read from one
 * list. A world that is not in this file has no dock button and cannot be
 * opened from the terminal.
 */

/**
 * The nine worlds.
 *
 * `id`      the machine name, used in the URL hash and by the terminal
 * `label`   what the dock calls it
 * `tone`    the dock colour, and the accent the world takes when it is open
 * `face`    the display face the world's headings are written in
 * `h`       the world id of the CSS class that carries its palette
 */
export const WORLDS = [
  {
    id: 'desk',
    label: 'desk',
    mark: '⌘',
    tone: '#7a4f96',
    face: 'Instrument Serif',
    blurb: 'the front desk — who this is',
  },
  {
    id: 'notebook',
    label: 'notebook',
    mark: 'N',
    tone: '#d1301f',
    face: 'Permanent Marker',
    blurb: 'education, on ruled paper',
  },
  {
    id: 'badges',
    label: 'badges',
    mark: 'B',
    tone: '#ffb000',
    face: 'Bebas Neue',
    blurb: 'the roles, on lanyards',
  },
  {
    id: 'bench',
    label: 'bench',
    mark: 'W',
    tone: '#ff6a13',
    face: 'Archivo Black',
    blurb: 'the tools, on a workbench',
  },
  {
    id: 'projects',
    label: 'projects',
    mark: 'P',
    tone: '#7fd39a',
    face: 'JetBrains Mono',
    blurb: 'the work, on a terminal',
  },
  {
    id: 'arcade',
    label: 'arcade',
    mark: 'A',
    tone: '#ffe600',
    face: 'Press Start 2P',
    blurb: 'the high scores, on a cabinet',
  },
  {
    id: 'museum',
    label: 'museum',
    mark: 'M',
    tone: '#e6c994',
    face: 'Playfair Display',
    blurb: 'the exhibits, in a gallery',
  },
  {
    id: 'globe',
    label: 'globe',
    mark: 'G',
    tone: '#38ffb0',
    face: 'Chakra Petch',
    blurb: 'the map, on a globe',
  },
  {
    id: 'window',
    label: 'contact',
    mark: 'C',
    tone: '#e8412c',
    face: 'Share Tech Mono',
    blurb: 'the contact, in a window',
  },
];

/** The world the site opens on. */
export const DEFAULT_WORLD = 'desk';

/** Look a world up by id. */
export function worldById(id) {
  return WORLDS.find((world) => world.id === id) || null;
}

/**
 * The world the terminal's `open` command should jump to for a given word.
 * The terminal accepts a few aliases so `open museum` and `open gallery`
 * both land somewhere sensible.
 */
const WORLD_ALIASES = {
  desk: 'desk',
  home: 'desk',
  about: 'desk',
  notebook: 'notebook',
  education: 'notebook',
  badges: 'badges',
  roles: 'badges',
  lanyards: 'badges',
  bench: 'bench',
  workshop: 'bench',
  tools: 'bench',
  projects: 'projects',
  arcade: 'arcade',
  museum: 'museum',
  gallery: 'museum',
  exhibits: 'museum',
  globe: 'globe',
  map: 'globe',
  window: 'window',
  contact: 'window',
};

/** Resolve a terminal word to a world id, or null. */
export function resolveWorld(word) {
  if (!word) return null;
  const key = String(word).trim().toLowerCase();
  return WORLD_ALIASES[key] || null;
}

/** The world ids, for the terminal's completion. */
export const WORLD_IDS = WORLDS.map((world) => world.id);
