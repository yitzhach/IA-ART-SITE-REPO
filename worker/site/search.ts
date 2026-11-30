// Search the works the way a visitor talks ("something blue under $5,000", "large sculptural pieces", "small
// available works in gold"): by code, no model call, so it costs nothing and answers at once even when the chat is
// resting. A query is read for a price ceiling or floor, a size word, availability and colours; the rest are words to
// find in the title, collection, medium, tags and blurb. Every word must match; when nothing does, the works that match
// the most words come back as "closest", so a visitor never meets an empty page for one odd word.
import {colourNames} from './colours';
import {longest} from './format';
import {siteData} from './data';
import type {DigestWork} from './types';

/** A colour word a visitor might say → the named colours (colours.ts) that count as it. */
const FAMILIES: Record<string, string[]> = {
  black: ['black', 'charcoal'],
  grey: ['grey', 'charcoal', 'silver', 'stone', 'slate blue'],
  gray: ['grey', 'charcoal', 'silver', 'stone', 'slate blue'],
  silver: ['silver', 'grey'],
  white: ['white', 'cream', 'silver'],
  cream: ['cream', 'white', 'sand'],
  beige: ['sand', 'cream', 'tan', 'stone'],
  neutral: ['sand', 'cream', 'stone', 'tan', 'grey', 'white', 'silver'],
  earth: ['ochre', 'rust', 'terracotta', 'tan', 'brown', 'dark brown', 'sand', 'olive'],
  earthy: ['ochre', 'rust', 'terracotta', 'tan', 'brown', 'dark brown', 'sand', 'olive'],
  sand: ['sand', 'tan'],
  stone: ['stone', 'grey', 'sand'],
  tan: ['tan', 'sand'],
  brown: ['brown', 'dark brown', 'tan', 'rust'],
  ochre: ['ochre', 'gold'],
  gold: ['gold', 'ochre', 'yellow'],
  golden: ['gold', 'ochre', 'yellow'],
  yellow: ['yellow', 'gold'],
  orange: ['orange', 'terracotta', 'rust', 'coral'],
  rust: ['rust', 'terracotta'],
  terracotta: ['terracotta', 'rust'],
  copper: ['rust', 'terracotta', 'orange'],
  red: ['red', 'deep red', 'burgundy', 'rust', 'terracotta'],
  burgundy: ['burgundy', 'deep red', 'plum'],
  pink: ['pink', 'blush', 'coral'],
  coral: ['coral', 'pink'],
  purple: ['purple', 'plum', 'lavender'],
  plum: ['plum', 'burgundy', 'purple'],
  blue: ['blue', 'deep blue', 'navy', 'sky blue', 'slate blue', 'teal', 'turquoise'],
  navy: ['navy', 'deep blue'],
  teal: ['teal', 'turquoise'],
  turquoise: ['turquoise', 'teal'],
  green: ['green', 'deep green', 'olive', 'sage', 'mint', 'teal'],
  olive: ['olive', 'sage'],
  sage: ['sage', 'mint', 'olive'],
};

/** Words that carry no meaning for a search of the works. */
const STOP = new Set(
  (
    'a an and any are art artwork artworks by can do does for from have i im in is it its like looking me my of on ' +
    'one ones or please piece pieces show some something that the there thing things to want with work works you ' +
    'your would love need find see get color colors colour colours colored coloured tone tones'
  ).split(' '),
);

const SIZES: Record<string, (inches: number) => boolean> = {
  small: x => x <= 24,
  smaller: x => x <= 24,
  little: x => x <= 24,
  mid: x => x > 24 && x < 48,
  large: x => x >= 48,
  larger: x => x >= 48,
  big: x => x >= 48,
  huge: x => x >= 72,
  oversized: x => x >= 72,
  statement: x => x >= 48,
};

export interface SearchResult {
  works: DigestWork[];
  /** What was understood beyond plain words, in the visitor's terms: "under $5,000", "blue", "large", "available". */
  understood: string[];
  /** true: nothing matched every word; these match the most of them. */
  closest: boolean;
}

const money = (cents: number) =>
  new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0}).format(cents / 100);

/** "$5,000", "5000", "5k", "5.5k", "$5 000" → cents; null when not a sum. */
function amount(s: string): number | null {
  const m = /^\$?\s*(\d{1,3}(?:[,\s]\d{3})+|\d+(?:\.\d+)?)\s*(k|thousand)?$/i.exec(s.trim());
  if (!m) return null;
  const n = Number(m[1]!.replace(/[,\s]/g, '')) * (m[2] ? 1000 : 1);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/** A sum is a price when it says so ($, k) or is at least $100: "under 30" is more likely inches than dollars. */
const isPrice = (text: string, cents: number) => /\$|\dk\b|\d\s*k\b|thousand/.test(text) || cents >= 10000;

/** Stem enough for a catalogue: "panels" → "panel", "pieces" stays a stop word. */
const stem = (w: string) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

export function smartSearch(all: DigestWork[], query: string): SearchResult {
  let q = query.toLowerCase().replace(/[’']/g, '').slice(0, 200);
  const understood: string[] = [];
  const tests: ((w: DigestWork) => boolean)[] = [];

  // Price: "under $5,000", "below 5k", "less than 3000", "over 2k", "between 1000 and 3000", "$2k-$4k".
  const SUM = String.raw`\$?\s*\d[\d,]*(?:\.\d+)?\s*(?:k|thousand)?`;
  const between = new RegExp(
    String.raw`(?:between|from)\s+(${SUM})\s+(?:and|to|-)\s+(${SUM})|(${SUM})\s*(?:-|–|to)\s*(${SUM})`,
  );
  const under = new RegExp(String.raw`(?:under|below|less than|up to|max|maximum|at most|no more than|<)\s*(${SUM})`);
  const over = new RegExp(String.raw`(?:over|above|more than|at least|min|minimum|>)\s*(${SUM})`);
  const b = between.exec(q);
  const lo = b ? amount(b[1] ?? b[3]!) : null;
  const hi = b ? amount(b[2] ?? b[4]!) : null;
  if (b && lo !== null && hi !== null && isPrice(b[0], hi)) {
    tests.push(w => w.priceCents !== null && w.priceCents >= lo && w.priceCents <= hi);
    understood.push(`${money(lo)} to ${money(hi)}`);
    q = q.replace(b[0], ' ');
  } else {
    const u = under.exec(q);
    const max = u ? amount(u[1]!) : null;
    if (u && max !== null && isPrice(u[0], max)) {
      tests.push(w => w.priceCents !== null && w.priceCents <= max);
      understood.push(`under ${money(max)}`);
      q = q.replace(u[0], ' ');
    }
    const o = over.exec(q);
    const min = o ? amount(o[1]!) : null;
    if (o && min !== null && isPrice(o[0], min)) {
      tests.push(w => w.priceCents !== null && w.priceCents >= min);
      understood.push(`over ${money(min)}`);
      q = q.replace(o[0], ' ');
    }
  }
  if (/\b(affordable|inexpensive|cheap|budget)\b/.test(q)) {
    // The lower third of the prices shown.
    const prices = all
      .map(w => w.priceCents)
      .filter((p): p is number => p !== null)
      .sort((x, y) => x - y);
    const cut = prices[Math.max(0, Math.ceil(prices.length / 3) - 1)];
    if (cut !== undefined) {
      tests.push(w => w.priceCents !== null && w.priceCents <= cut);
      understood.push(`up to ${money(cut)}`);
    }
    q = q.replace(/\b(affordable|inexpensive|cheap|budget)\b/g, ' ');
  }
  if (/\b(available|for sale|buy|purchase)\b/.test(q)) {
    tests.push(w => w.status === 'available');
    understood.push('available');
    q = q.replace(/\b(available|for sale|buy|purchase)\b/g, ' ');
  } else if (/\bsold\b/.test(q)) {
    tests.push(w => w.status === 'sold');
    understood.push('sold');
    q = q.replace(/\bsold\b/g, ' ');
  }

  const words: string[] = [];
  for (const raw of q.split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    const size = SIZES[raw];
    if (size) {
      tests.push(w => {
        const x = longest(w);
        return x !== null && size(x);
      });
      understood.push(raw);
      continue;
    }
    if (STOP.has(raw)) continue;
    words.push(raw);
  }

  const colourOf = new Map<DigestWork, string[]>();
  const coloursOf = (w: DigestWork) => {
    if (!colourOf.has(w)) colourOf.set(w, colourNames(w.palette, 4));
    return colourOf.get(w)!;
  };
  const hayOf = (w: DigestWork) =>
    [w.title, w.collection, w.medium, w.blurb, ...w.tags].filter(Boolean).join(' ').toLowerCase();
  /** One word, one work: in the words about it, or one of its colours. */
  const has = (w: DigestWork, word: string): boolean => {
    const fam = FAMILIES[word];
    if (fam && coloursOf(w).some(c => fam.includes(c))) return true;
    const hay = hayOf(w);
    return hay.includes(word) || hay.includes(stem(word));
  };
  for (const word of words) if (FAMILIES[word]) understood.push(word);

  const pool = all.filter(w => tests.every(t => t(w)));
  if (!words.length) return {works: tests.length ? pool : [], understood, closest: false};
  const exact = pool.filter(w => words.every(x => has(w, x)));
  if (exact.length) return {works: exact, understood, closest: false};
  const scored = pool
    .map(w => ({w, n: words.filter(x => has(w, x)).length}))
    .filter(s => s.n > 0)
    .sort((a, b) => b.n - a.n);
  return {works: scored.map(s => s.w), understood, closest: scored.length > 0};
}

/** GET /ask/search?q= — the sheet's search when the chat is resting: the same reading as /ask, as JSON (24 at most). */
export async function askSearch(request: Request, env: {API: Fetcher; STUDIO_SLUG?: string}): Promise<Response> {
  if (request.method !== 'GET') return new Response('Method not allowed', {status: 405, headers: {allow: 'GET'}});
  if (!env.STUDIO_SLUG) return Response.json({error: {code: 'not_set_up', message: 'Not set up'}}, {status: 503});
  const q = (new URL(request.url).searchParams.get('q') ?? '').slice(0, 100).trim();
  try {
    const digest = await siteData(env.API, env.STUDIO_SLUG).digest();
    const r = q ? smartSearch(digest.works, q) : {works: [], understood: [], closest: false};
    return Response.json(
      {works: r.works.slice(0, 24), understood: r.understood, closest: r.closest, total: r.works.length},
      {headers: {'cache-control': 'public, max-age=60', 'x-robots-tag': 'noindex'}},
    );
  } catch (e) {
    console.error('ask search', e);
    return Response.json({error: {code: 'unavailable', message: 'Search is not available just now.'}}, {status: 502});
  }
}
