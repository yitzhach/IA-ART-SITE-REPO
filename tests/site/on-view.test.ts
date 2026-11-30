// "See it in person": while a show is on, or opens within the month, home says where and a piece it brought says
// "On view". Made-up shows only.
import {beforeEach, describe, expect, it} from 'vitest';
import {onView} from '../../worker/site/pages/shows';
import {fixture, get, reset, work} from './fake-api';

const day = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const show = (startsOn: string, endsOn: string) => ({
  slug: 'bay-fair',
  name: 'Bay Fair',
  venue: 'Pier 9 Hall',
  city: 'Seaport',
  startsOn,
  endsOn,
  booth: 'A14',
  cover: null,
  workCount: 1,
  photoCount: 0,
  description: null,
  website: null,
  photos: [],
  works: [work(1, {title: 'Strata'})],
});

beforeEach(() => reset());

describe('onView', () => {
  it('is the show on now, or the soonest within the month', () => {
    const a = {startsOn: '2030-12-02', endsOn: '2030-12-06'};
    expect(onView([a], '2030-11-02')).toBe(a);
    expect(onView([a], '2030-11-01')).toBeNull();
    expect(onView([a], '2030-12-06')).toBe(a);
    expect(onView([a], '2030-12-07')).toBeNull();
  });
});

describe('home', () => {
  it('says where to see the work while a show is near', async () => {
    fixture.showPages = [show(day(2), day(7))];
    const {text} = await get('/');
    expect(text).toMatch(/class="onview">[\s\S]*See it in person[\s\S]*href="\/shows\/bay-fair">Bay Fair \d{4}<\/a>/);
    expect(text).toContain('Pier 9 Hall, Seaport · Booth A14');
  });

  it('says nothing once it is over, or when it is months away', async () => {
    fixture.showPages = [show(day(-9), day(-3))];
    expect((await get('/')).text).not.toContain('class="onview"');
    fixture.showPages = [show(day(60), day(65))];
    expect((await get('/')).text).not.toContain('class="onview"');
  });
});

describe('a piece', () => {
  it('a piece the show brought says On view, with the booth and dates; another piece does not', async () => {
    fixture.showPages = [show(day(-1), day(3))];
    const one = (await get('/works/work-1')).text;
    expect(one).toMatch(/<dt>On view<\/dt>\s*<dd><a href="\/shows\/bay-fair">Bay Fair \d{4}<\/a>, Booth A14, /);
    expect((await get('/works/work-2')).text).not.toContain('On view');
  });
});
