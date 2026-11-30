// Search as a visitor talks: prices, sizes, availability and colours read from the words; the closest works when
// nothing matches every word. Made-up works only.
import {describe, expect, it} from 'vitest';
import {smartSearch} from '../../worker/site/search';
import type {DigestWork} from '../../worker/site/types';
import {get} from './fake-api';

const w = (slug: string, over: Partial<DigestWork> = {}): DigestWork => ({
  slug,
  title: slug,
  medium: 'Cement, plaster',
  year: 2024,
  width: 24,
  height: 36,
  depth: null,
  sizeUnit: 'in',
  status: 'available',
  priceCents: null,
  currency: 'USD',
  collection: 'Abstract',
  tags: [],
  palette: [],
  blurb: null,
  image: null,
  ...over,
});
const WORKS = [
  w('tide', {priceCents: 320000, palette: [{hex: '#1f3f7a', share: 7000}], width: 18, height: 24}),
  w('ember', {priceCents: 480000, palette: [{hex: '#a3471f', share: 8000}], collection: 'Figurative'}),
  w('field', {priceCents: 950000, palette: [{hex: '#3f8f4f', share: 6000}], width: 60, height: 48}),
  w('dusk', {status: 'sold', palette: [{hex: '#1c2a4a', share: 9000}], tags: ['gold leaf']}),
  w('column', {collection: 'Sculptural', medium: 'Plaster panels', width: 12, height: 72}),
];
const slugs = (q: string) => smartSearch(WORKS, q).works.map(x => x.slug);

describe('smartSearch', () => {
  it('reads a price ceiling, floor or range', () => {
    expect(slugs('under $5,000')).toEqual(['tide', 'ember']);
    expect(slugs('below 4k')).toEqual(['tide']);
    expect(slugs('over $5000')).toEqual(['field']);
    expect(slugs('between $3,000 and $5,000')).toEqual(['tide', 'ember']);
    expect(smartSearch(WORKS, 'under $5,000').understood).toEqual(['under $5,000']);
  });

  it('reads colours by family, from the stored palette', () => {
    expect(slugs('blue')).toEqual(['tide', 'dusk']);
    expect(slugs('something blue under 5k')).toEqual(['tide']);
    expect(slugs('green')).toEqual(['field']);
    expect(slugs('red')).toEqual(['ember']);
    expect(smartSearch(WORKS, 'blue').understood).toEqual(['blue']);
  });

  it('reads size words by the longest side', () => {
    expect(slugs('large')).toEqual(['field', 'column']);
    expect(slugs('small')).toEqual(['tide']);
  });

  it('reads available and sold', () => {
    expect(slugs('sold')).toEqual(['dusk']);
    expect(slugs('available blue')).toEqual(['tide']);
  });

  it('finds words in the title, collection, medium and tags, plurals too', () => {
    expect(slugs('sculptural')).toEqual(['column']);
    expect(slugs('panel')).toEqual(['column']);
    expect(slugs('gold leaf pieces')).toEqual(['dusk']);
  });

  it('gives the closest works when nothing matches every word, and nothing for an empty query', () => {
    const r = smartSearch(WORKS, 'figurative zebra');
    expect(r.closest).toBe(true);
    expect(r.works.map(x => x.slug)).toEqual(['ember']);
    expect(smartSearch(WORKS, 'the a of').works).toEqual([]);
    expect(smartSearch(WORKS, 'qqqq').works).toEqual([]);
  });

  it("doesn't read a small number as a price", () => {
    expect(smartSearch(WORKS, 'under 30').understood).toEqual([]);
  });
});

describe('/ask/search', () => {
  it('answers JSON for the sheet', async () => {
    const {default: worker} = await import('../../worker/index');
    const {env} = await import('./fake-api');
    const res = await worker.fetch(new Request('https://site.test/ask/search?q=cement+available'), {
      ...env,
      ASSISTANT: env.API,
      ASSETS: env.API,
    } as never);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {works: {slug: string; status: string}[]; understood: string[]};
    expect(body.understood).toEqual(['available']);
    expect(body.works.length).toBeGreaterThan(0);
    expect(body.works.every(x => x.status === 'available')).toBe(true);
  });

  it('the /ask page says what it understood', async () => {
    const {text} = await get('/ask?q=available+cement');
    expect(text).toContain('Looking for: available');
  });
});
