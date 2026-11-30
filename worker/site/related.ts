// "Pieces like this" under a piece: the closest other works by what a visitor sees and asks about, by code (no model
// call): the same collection, shared colours (named from the stored palettes, colours.ts), shared tags, the same
// medium, a similar size; available pieces ahead of sold ones. Ties keep the catalogue's order (newest first).
import {colourNames} from './colours';
import {longest} from './format';
import type {PublicArtwork} from './types';

type Work = Pick<
  PublicArtwork,
  | 'slug'
  | 'collection'
  | 'palette'
  | 'tags'
  | 'medium'
  | 'width'
  | 'height'
  | 'depth'
  | 'sizeUnit'
  | 'status'
  | 'images'
>;

/** How alike two works are; higher is closer. */
export function likeness(a: Work, b: Work): number {
  let score = 0;
  if (a.collection && a.collection === b.collection) score += 3;
  const ca = colourNames(a.palette, 4);
  const cb = colourNames(b.palette, 4);
  score += 2 * ca.filter(c => cb.includes(c)).length;
  const ta = a.tags.map(t => t.toLowerCase());
  score += b.tags.filter(t => ta.includes(t.toLowerCase())).length;
  if (a.medium && b.medium && a.medium.toLowerCase() === b.medium.toLowerCase()) score += 1;
  const la = longest(a);
  const lb = longest(b);
  if (la && lb && Math.max(la, lb) / Math.min(la, lb) <= 1.5) score += 1;
  if (b.status === 'available') score += 1.5;
  return score;
}

/** Up to `n` other public works with a picture, most alike first; none that share nothing at all. */
export function related<T extends Work>(w: Work, all: T[], n = 4): T[] {
  return all
    .filter(x => x.slug !== w.slug && x.images.length && x.status !== 'archived')
    .map((x, i) => ({x, i, s: likeness(w, x)}))
    .filter(r => r.s > 1.5)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, n)
    .map(r => r.x);
}
