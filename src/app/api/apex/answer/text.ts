/** Small text helpers for the face's fast lane. Plain functions, no imports, so the route stays
 *  cheap to load on a cold serverless start. */

/** Apostrophes and typographic quotes make a spoken sentence look odd on screen; nothing more. */
export function apostropheFree(text: string): string {
  return text.replace(/[‘’]/g, "'").trim();
}
