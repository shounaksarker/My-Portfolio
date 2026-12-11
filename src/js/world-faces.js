/**
 * World faces, loaded on demand.
 *
 * Every world heading is in the document, so the browser asks for all five
 * display faces on the first paint — including faces for bands the visitor
 * may never scroll to. Playfair alone is 38 KB for a single heading.
 *
 * So the world faces are not declared as plain `@font-face` rules. They are
 * fetched here, when the world that uses them is opened, and registered with
 * the document's font set at that moment. Until then the heading is set in
 * its fallback, which is close enough that the swap is not noticed.
 */

/**
 * The face each world writes its headings in.
 *
 * The keys are the world ids from `worlds.js`; the values are the font files
 * the build copies into /assets/fonts.
 */
const WORLD_FACES = {
  badges: { family: 'Bebas Neue', file: 'bebasneue-400.woff2', weight: 400 },
  bench: { family: 'Archivo Black', file: 'archivoblack-400.woff2', weight: 400 },
  arcade: { family: 'Press Start 2P', file: 'pressstart2p-400.woff2', weight: 400 },
  museum: { family: 'Playfair Display', file: 'playfairdisplay-400.woff2', weight: 400 },
  window: { family: 'Share Tech Mono', file: 'sharetechmono-400.woff2', weight: 400 },
};

/** The faces that have already been registered, so a face is fetched once. */
const loaded = new Set();

/**
 * Register a world's face and let the browser draw it.
 *
 * The face is added to the document's font set, so any text already on the
 * page in that family is re-rendered in it.
 */
export async function loadWorldFace(worldId) {
  const spec = WORLD_FACES[worldId];
  if (!spec || loaded.has(worldId)) return;

  const face = new FontFace(spec.family, `url(/assets/fonts/${spec.file}) format('woff2')`, {
    weight: String(spec.weight),
    style: 'normal',
    display: 'swap',
  });

  try {
    await face.load();
    document.fonts.add(face);
    loaded.add(worldId);
  } catch {
    // A face that will not load is not a failure. The heading keeps its
    // fallback and the rest of the page is unaffected.
  }
}

/**
 * Load the faces for a set of worlds at once.
 *
 * The desk world uses no display face, and the globe uses the technical one
 * that is already loaded, so those cost nothing.
 */
export function loadWorldFaces(worldIds) {
  for (const id of worldIds) loadWorldFace(id);
}
