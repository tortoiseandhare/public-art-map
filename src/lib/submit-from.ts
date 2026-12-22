import { getArtworkBySlug, type Artwork } from "@/lib/sheet";

/** First non-empty `from` query value, if present. */
export function firstFromSlug(
  value: string | string[] | undefined,
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const slug = raw?.trim();
  return slug ? slug : undefined;
}

/**
 * Resolve `?from=<slug>` to a catalog artwork. Unknown, invalid, or unloadable
 * slugs return null so submit pages can fall back safely.
 */
export async function lookupSubmitFromArtwork(
  from: string | string[] | undefined,
): Promise<Artwork | null> {
  const slug = firstFromSlug(from);
  if (!slug) return null;
  try {
    return await getArtworkBySlug(slug);
  } catch {
    return null;
  }
}
