// The collector circle sign-up (IA-ART-SITE-REPO#18, Art-Talk-Back D-184): a clear opt-in that works with no scripts.
import {beforeEach, describe, expect, it} from 'vitest';
import {fixture, get, reset} from './fake-api';

beforeEach(reset);

const form = (fields: [string, string][]) => {
  const b = new URLSearchParams();
  for (const [k, v] of fields) b.append(k, v);
  return {method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body: b.toString()};
};

describe('/circle', () => {
  it('shows the mockup words with every perk box unticked, dark by default, and no thank-you or money talk', async () => {
    const {status, text} = await get('/circle');
    expect(status).toBe(200);
    expect(text).toContain('See new work <em>first.</em>');
    expect(text).toContain('Revelation in the midst of decay.');
    expect(text).toContain('Join the circle');
    expect(text).toContain('/site/circle.css');
    const boxes = [...text.matchAll(/<input type="checkbox" name="perks" value="(\w+)"([^>]*)>/g)];
    expect(boxes.map(m => m[1])).toEqual(['shows', 'previews', 'showings']);
    for (const m of boxes) expect(m[2]).not.toContain('checked');
    expect(text).toContain('method="post" action="/circle"');
    const lower = text.toLowerCase();
    for (const w of ['discount', 'thank-you', 'credit', '% off', 'investment']) expect(lower).not.toContain(w);
  });

  it('works with no scripts: email → code → welcome, joining with only the ticked perks', async () => {
    const one = await get(
      '/circle',
      form([
        ['step', 'join'],
        ['name', 'Sam'],
        ['email', 'sam@example.test'],
        ['city', 'Austin'],
        ['perks', 'previews'],
        ['perks', 'not-a-perk'],
      ]),
    );
    expect(one.status).toBe(200);
    expect(one.res.headers.get('cache-control')).toBe('no-store');
    expect(one.res.headers.get('set-cookie')).toMatch(/^sv=/);
    expect(one.text).toContain('We emailed a six-digit code to sam@example.test');
    expect(fixture.follows[0]).toMatchObject({path: '/follow/email-code', body: {email: 'sam@example.test'}});
    const key = fixture.follows[0]!.key;
    expect(key).toMatch(/^[A-Za-z0-9_-]{32}$/);

    const cookie = `sv=${key}`;
    const wrong = await get('/circle', {
      ...form([
        ['step', 'code'],
        ['name', 'Sam'],
        ['email', 'sam@example.test'],
        ['city', 'Austin'],
        ['perks', 'previews'],
        ['code', '000000'],
      ]),
      headers: {'content-type': 'application/x-www-form-urlencoded', cookie},
    });
    expect(wrong.text).toContain('That code is not right.');

    const done = await get('/circle', {
      ...form([
        ['step', 'code'],
        ['name', 'Sam'],
        ['email', 'sam@example.test'],
        ['city', 'Austin'],
        ['perks', 'previews'],
        ['code', '123456'],
      ]),
      headers: {'content-type': 'application/x-www-form-urlencoded', cookie},
    });
    expect(done.text).toContain('Welcome to the circle.');
    expect(done.text).toContain('href="/f/member-token-0000000001"');
    const verify = fixture.follows.at(-1)!;
    expect(verify.key).toBe(key);
    expect(verify.body).toEqual({
      email: 'sam@example.test',
      code: '123456',
      circle: {name: 'Sam', city: 'Austin', perks: ['previews'], source: 'site'},
    });
  });

  it('asks again, keeping what was typed, when the name or email is missing', async () => {
    const r = await get(
      '/circle',
      form([
        ['step', 'join'],
        ['email', 'not-an-email'],
        ['name', 'Sam'],
      ]),
    );
    expect(r.text).toContain('Please check your email address.');
    expect(r.text).toContain('value="Sam"');
    expect(fixture.follows).toHaveLength(0);
  });

  it('still refuses other posts', async () => {
    expect((await get('/works', form([['x', '1']]))).status).toBe(405);
  });
});
