/**
 * Unified Place Context Service
 * Consolidates district/town/ward resolution across all Parishkar pages.
 */
const DEFAULT_PLACE = 'purulia';
const STORAGE_KEY = 'parishkar:active_place';

export function getActivePlaceSlug() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('d') || params.get('district');
  if (fromQuery) {
    try {
      localStorage.setItem(STORAGE_KEY, fromQuery);
    } catch {
      // Ignore storage errors in private browsing
    }
    return fromQuery;
  }

  try {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_PLACE;
  } catch {
    return DEFAULT_PLACE;
  }
}

export async function loadPlaceContext(slug = getActivePlaceSlug()) {
  const res = await fetch(`./places/${encodeURIComponent(slug)}.json`);
  if (!res.ok) {
    throw new Error(`Failed to load place context for "${slug}": ${res.status}`);
  }
  return res.json();
}
