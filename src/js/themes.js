/**
 * Page themes.
 *
 * The site has two independent layers of colour:
 *
 * 1. Section themes. Every section declares its own palette and display face
 *    in CSS, scoped by section id. Those are the house style — Experience is
 *    always slate, the Museum is always charcoal and gold.
 *
 * 2. Page moods. A visitor can shift the whole desk into a different mood
 *    from the terminal with the `theme` command. A mood re-tints the shared
 *    surfaces (paper, ink, accent) without touching the section identities.
 *
 * The two layers do not fight: a mood rewrites the base tokens, and each
 * section still overrides the tokens it owns.
 */

/** The curated moods the terminal can switch between. */
export const THEMES = [
  {
    id: 'lilac',
    name: 'Lilac',
    note: 'the house mood',
    tokens: {
      '--paper': '#f7f3ec',
      '--paper-raised': '#fffcf6',
      '--ink': '#28232d',
      '--ink-soft': '#5f5864',
      '--hairline': '#d8ced7',
      '--accent': '#7a4f96',
      '--accent-soft': '#eae0ef',
      '--terminal-bg': '#2a2033',
      '--terminal-text': '#f0e8f4',
      '--terminal-accent': '#e7ccef',
    },
  },
  {
    id: 'phosphor',
    name: 'Phosphor',
    note: 'green glass terminal',
    tokens: {
      '--paper': '#eef2ea',
      '--paper-raised': '#f8fbf4',
      '--ink': '#16241c',
      '--ink-soft': '#3f5648',
      '--hairline': '#c3d0c2',
      '--accent': '#1f6b46',
      '--accent-soft': '#dfeade',
      '--terminal-bg': '#101a14',
      '--terminal-text': '#d9f0dd',
      '--terminal-accent': '#7fd39a',
    },
  },
  {
    id: 'amber',
    name: 'Amber',
    note: 'warm CRT',
    tokens: {
      '--paper': '#f5efe2',
      '--paper-raised': '#fdf9ef',
      '--ink': '#2e2415',
      '--ink-soft': '#6a5942',
      '--hairline': '#dcd0b8',
      '--accent': '#9a5a1c',
      '--accent-soft': '#f2e6d0',
      '--terminal-bg': '#241a0f',
      '--terminal-text': '#f6e6c8',
      '--terminal-accent': '#f0b95c',
    },
  },
  {
    id: 'noir',
    name: 'Noir',
    note: 'monochrome, all night',
    tokens: {
      '--paper': '#1b1b1d',
      '--paper-raised': '#242427',
      '--ink': '#eceaea',
      '--ink-soft': '#a5a2a6',
      '--hairline': '#3a3a3e',
      '--accent': '#d8d8dc',
      '--accent-soft': '#2e2e33',
      '--terminal-bg': '#0f0f10',
      '--terminal-text': '#dcdcd8',
      '--terminal-accent': '#f2f2ee',
    },
  },
];

/** The theme the site opens in. */
export const DEFAULT_THEME = 'lilac';

function themeById(id) {
  return THEMES.find((theme) => theme.id === id) || null;
}

/**
 * Apply a theme to the document. The tokens are written on the root element
 * so every section inherits them, and each section's own scoped overrides
 * still win where they are more specific.
 */
export function applyTheme(id) {
  const theme = themeById(id);
  if (!theme) return null;

  const root = document.documentElement;
  for (const [token, value] of Object.entries(theme.tokens)) {
    root.style.setProperty(token, value);
  }
  root.dataset.theme = theme.id;

  try {
    window.localStorage.setItem('shounak.theme', theme.id);
  } catch {
    // Private browsing can refuse storage. The theme still applies for this
    // page view, it just will not be remembered.
  }

  return theme;
}

/**
 * Restore the theme the visitor last chose. Called once at start-up so the
 * site opens in the same mood it was left in.
 */
export function restoreTheme() {
  let saved = null;
  try {
    saved = window.localStorage.getItem('shounak.theme');
  } catch {
    saved = null;
  }
  const theme = themeById(saved);
  if (!theme) return null;
  applyTheme(theme.id);
  return theme;
}

/** The theme currently in force. */
export function currentTheme() {
  return document.documentElement.dataset.theme || DEFAULT_THEME;
}
