// The booth display (/kiosk, /shows/{slug}/kiosk): the show on now, its works one per slide with a QR code to the
// piece, never indexed or kept by the edge cache, no header or footer. Made-up shows only.
import {beforeEach, describe, expect, it} from 'vitest';
import {currentShow} from '../../worker/site/pages/kiosk';
import {fixture, get, img, reset, work} from './fake-api';

const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const show = (
  slug: string,
  name: string,
  startsOn: string,
  endsOn: string,
  works = [work(2, {title: 'Upper Limit'})],
) => ({
  slug,
  name,
  venue: 'Pier 9 Hall',
  city: 'Seaport',
  startsOn,
  endsOn,
  booth: 'A14',
  cover: img('booth1', 1.33),
  workCount: works.length,
  photoCount: 0,
  description: null,
  website: null,
  photos: [],
  works,
});

beforeEach(() => reset());

describe('currentShow', () => {
  const s = (startsOn: string | null, endsOn: string | null) => ({startsOn, endsOn});
  it('picks the show on now, else one opening within three days, else none', () => {
    expect(currentShow([s('2030-12-02', '2030-12-06')], '2030-12-04')).toEqual(s('2030-12-02', '2030-12-06'));
    expect(currentShow([s('2030-12-02', '2030-12-06')], '2030-11-29')).toEqual(s('2030-12-02', '2030-12-06'));
    expect(currentShow([s('2030-12-02', '2030-12-06')], '2030-11-28')).toBeNull();
    expect(currentShow([s('2030-12-02', '2030-12-06')], '2030-12-07')).toBeNull();
    expect(currentShow([s('2030-12-05', null)], '2030-12-05')).toEqual(s('2030-12-05', null));
    expect(currentShow([s(null, null)], '2030-12-05')).toBeNull();
    expect(currentShow([s('2030-12-04', '2030-12-08'), s('2030-12-01', '2030-12-06')], '2030-12-04')).toEqual(
      s('2030-12-01', '2030-12-06'),
    );
  });
});

describe('/kiosk', () => {
  it('shows the show on now: its name, dates and booth, and its works with a QR code to each', async () => {
    fixture.showPages = [show('bay-fair', 'Bay Fair', day(-1), day(2))];
    const {status, text, res} = await get('/kiosk');
    expect(status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(text).toContain('<meta name="robots" content="noindex">');
    expect(text).toMatch(/class="k-where">Bay Fair \d{4} · .* · Pier 9 Hall, Seaport · Booth A14</);
    expect(text).toContain('<h2>Upper Limit</h2>');
    expect(text).not.toContain('<h2>Strata</h2>');
    expect(text).toContain('aria-label="QR code: Upper Limit on your phone"');
    expect(text).toContain('data-ask');
    expect(text).toContain('data-piece="work-2"');
    expect(text).toMatch(/<p class="k-asks">[\s\S]*data-q="How was it made\?"/);
    expect(text).toContain('href="/site/kiosk.css"');
    expect(text).toContain('src="/site/kiosk.js"');
    expect(text).toContain('apple-mobile-web-app-capable');
    expect(text).not.toContain('<header class="site-hdr');
    expect(text).not.toContain('<footer');
    // The loop ends on Follow the studio, with its own QR code.
    expect(text).toContain('aria-label="QR code: follow the studio"');
    expect(text).toMatch(/<b data-k="n">1<\/b> \/ 2</);
  });

  it('without a show on, shows the available works', async () => {
    fixture.showPages = [show('old-fair', 'Old Fair', '2020-01-01', '2020-01-03')];
    const {status, text} = await get('/kiosk');
    expect(status).toBe(200);
    expect(text).not.toContain('k-where');
    expect(text).toContain('<h2>Strata</h2>');
  });

  it('marks a sold piece with a red dot and offers one like it', async () => {
    fixture.showPages = [show('bay-fair', 'Bay Fair', day(-1), day(1), [work(3, {title: 'Gone', status: 'sold'})])];
    const {text} = await get('/kiosk');
    expect(text).toContain('class="k-dot"');
    expect(text).toMatch(/k-avail">[\s\S]*Sold/);
    expect(text).toContain('ask for one like it');
  });
});

describe('/shows/{slug}/kiosk', () => {
  it('shows that show, any day; an unknown show is a 404', async () => {
    fixture.showPages = [show('old-fair', 'Old Fair', '2020-01-01', '2020-01-03')];
    const {status, text} = await get('/shows/old-fair/kiosk');
    expect(status).toBe(200);
    expect(text).toContain('Old Fair 2020');
    expect(text).toContain('<h2>Upper Limit</h2>');
    expect((await get('/shows/no-such/kiosk')).status).toBe(404);
  });
});

describe('/kiosk?lang=es', () => {
  it('says its own words in Spanish, asks the assistant in Spanish, and links back to English', async () => {
    fixture.showPages = [show('bay-fair', 'Bay Fair', day(-1), day(2))];
    const {text} = await get('/kiosk?lang=es');
    expect(text).toContain('<html lang="es">');
    expect(text).toContain('Escanee para llevársela.');
    expect(text).toContain('Pregunte por esta obra');
    expect(text).toContain('data-q="¿Cómo se hizo?"');
    expect(text).toContain('Siga a Test Studio');
    expect(text).toMatch(/class="k-where">Bay Fair \d{4} · Pier 9 Hall, Seaport · Stand A14</);
    expect(text).toMatch(/<a class="k-lang" href="\/kiosk" lang="en"\s*>English<\/a/);
    expect((await get('/kiosk')).text).toMatch(/<a class="k-lang" href="\/kiosk\?lang=es" lang="es"\s*>Español<\/a/);
  });
});
