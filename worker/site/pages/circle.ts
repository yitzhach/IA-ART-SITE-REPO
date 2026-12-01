// /circle: the collector circle sign-up (IA-ART-SITE-REPO#18, Art-Talk-Back#70, D-184), from Isaac's mockup.
// Works with no scripts: the form posts here (worker/site/circle-post.ts does the two steps: email a code, then check
// it and join). Dark by default; the page's Light button and the header's switch both set and remember the theme.
// Every perk box starts unticked: joining is a clear opt-in. The thank-you is never mentioned here (by invitation).
import {html, type Raw} from '../html';
import type {PageCtx, Render} from '../page';
import {place} from '../page';
import {picture} from '../picture';
import type {PublicImage} from '../types';

export type CirclePerk = 'shows' | 'previews' | 'showings';
export const PERKS: {key: CirclePerk; label: string; note: string}[] = [
  {key: 'shows', label: 'Show schedule', note: 'Dates and openings by email. Coming soon: sent before they go public.'},
  {key: 'previews', label: 'Early previews', note: 'New pieces, some still in progress, before they reach the site.'},
  {
    key: 'showings',
    label: 'Private showings',
    note: 'See work in person, at the studio or at home, when Isaac is nearby.',
  },
];

/** What the form holds between steps, and what the last post said. */
export interface CircleState {
  step: 'join' | 'code' | 'done';
  name?: string;
  email?: string;
  phone?: string;
  city?: string;
  perks?: CirclePerk[];
  error?: string;
  /** The member's own page, once joined. */
  path?: string;
}

const val = (v: string | undefined) => v ?? '';

/** "ISAAC ANDERSON" with a boxed "ART" when the studio's name ends in Art, as on his mockup. */
export function wordmark(name: string): Raw {
  const m = /^(.*\S)\s+(art)$/i.exec(name.trim());
  return m
    ? html`<p class="c-wm" aria-hidden="true">${m[1]!.toUpperCase()} <b>${m[2]!.toUpperCase()}</b></p>`
    : html`<p class="c-wm" aria-hidden="true">${name.toUpperCase()}</p>`;
}

async function images(ctx: PageCtx): Promise<{hero: PublicImage | null; closeUp: PublicImage | null; heroAlt: string}> {
  const hero = place(ctx, 'circle.hero')[0] ?? null;
  const closeUp = place(ctx, 'circle.closeup')[0] ?? null;
  if (hero && closeUp) return {hero, closeUp, heroAlt: hero.title};
  // Until Isaac places photos in Studio: his newest works.
  const list = await ctx.data.works().catch(() => null);
  const withPic = (list?.items ?? []).filter(w => w.images[0]);
  return {
    hero: hero ?? withPic[0]?.images[0] ?? null,
    closeUp: closeUp ?? withPic[1]?.images[0] ?? withPic[0]?.images[0] ?? null,
    heroAlt: hero?.title ?? withPic[0]?.title ?? '',
  };
}

const perkBoxes = (chosen: CirclePerk[]): Raw =>
  html`<fieldset class="c-perks">
    <legend class="c-label">What would you like? Tick any.</legend>
    ${PERKS.map(
      p =>
        html`<label
          ><input type="checkbox" name="perks" value="${p.key}" ${chosen.includes(p.key) ? html`checked` : ''} /><span
            >${p.label}<small>${p.note}</small></span
          ></label
        >`,
    )}
  </fieldset>`;

const hidden = (s: CircleState): Raw =>
  html`<input type="hidden" name="name" value="${val(s.name)}" /><input
      type="hidden"
      name="email"
      value="${val(s.email)}"
    /><input type="hidden" name="phone" value="${val(s.phone)}" /><input
      type="hidden"
      name="city"
      value="${val(s.city)}"
    />${(s.perks ?? []).map(p => html`<input type="hidden" name="perks" value="${p}" />`)}`;

function formFor(s: CircleState): Raw {
  const err = s.error ? html`<p class="c-err" role="alert">${s.error}</p>` : '';
  if (s.step === 'done')
    return html`<div class="c-done" role="status">
      <p class="c-eye">You're in</p>
      <h2>Welcome to the circle.</h2>
      <p class="c-lede">New work comes to you first. Change what you get, or leave, from your own page.</p>
      ${s.path ? html`<p><a class="c-cta" href="${s.path}">Your page</a></p>` : ''}
    </div>`;
  if (s.step === 'code')
    return html`<form class="c-form" method="post" action="/circle">
      <input type="hidden" name="step" value="code" />${hidden(s)}
      <p class="c-lede">We emailed a six-digit code to ${val(s.email)}. It lasts 15 minutes.</p>
      <label class="c-label" for="c-code">Your code</label>
      <input
        class="c-in"
        id="c-code"
        name="code"
        inputmode="numeric"
        autocomplete="one-time-code"
        pattern="[0-9]{6}"
        maxlength="6"
        required
        autofocus
      />
      ${err}
      <button class="c-cta" type="submit">Join the circle</button>
      <p class="c-fine"><a href="/circle">Use a different email</a></p>
    </form>`;
  return html`<form class="c-form" method="post" action="/circle">
    <input type="hidden" name="step" value="join" />
    <label class="c-label" for="c-name">Name</label>
    <input class="c-in" id="c-name" name="name" autocomplete="name" maxlength="80" required value="${val(s.name)}" />
    <label class="c-label" for="c-email">Email</label>
    <input
      class="c-in"
      id="c-email"
      name="email"
      type="email"
      autocomplete="email"
      maxlength="200"
      required
      value="${val(s.email)}"
    />
    <label class="c-label" for="c-phone">Mobile (optional)</label>
    <input
      class="c-in"
      id="c-phone"
      name="phone"
      type="tel"
      autocomplete="tel"
      maxlength="30"
      placeholder="For show-day texts"
      value="${val(s.phone)}"
    />
    <label class="c-label" for="c-city">City (optional)</label>
    <input
      class="c-in"
      id="c-city"
      name="city"
      autocomplete="address-level2"
      maxlength="80"
      placeholder="For shows and showings near you"
      value="${val(s.city)}"
    />
    <input class="trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
    ${perkBoxes(s.perks ?? [])} ${err}
    <button class="c-cta" type="submit">Join the circle</button>
    <p class="c-fine">We'll email you a code to confirm. Unsubscribe any time, from any email.</p>
  </form>`;
}

export const render: Render = async (ctx, params) => {
  let state: CircleState = {step: 'join'};
  if (params.state) {
    try {
      state = JSON.parse(params.state) as CircleState;
    } catch {
      /* a fresh form */
    }
  }
  const {hero, closeUp, heroAlt} = await images(ctx);
  const artist = ctx.studio.name;
  return {
    title: 'Collector circle',
    description: `See new work from ${artist} first: show dates, early previews and private showings.`,
    canonical: '/circle',
    styles: ['/site/circle.css'],
    scripts: ['/site/circle.js'],
    preload: hero,
    body: html`<div class="circle">
      <div class="c-bar">
        ${wordmark(artist)}<button class="c-theme" type="button" hidden data-circle-theme>Light</button>
      </div>
      ${
        hero
          ? html`<figure class="c-hero">
              ${picture(hero, {sizes: '100vw', alt: heroAlt, eager: true})}
              <figcaption>Cement · plaster · pigment</figcaption>
            </figure>`
          : ''
      }
      <section class="c-body" aria-labelledby="c-h">
        <p class="c-eye">Collector circle</p>
        <h1 id="c-h">See new work <em>first.</em></h1>
        <p class="c-lede">
          Revelation in the midst of decay. Join the list for show dates, early previews and private showings.
        </p>
        ${formFor(state)}
      </section>
      ${
        closeUp
          ? html`<section class="c-detail" aria-label="Up close">
              ${picture(closeUp, {sizes: '(min-width: 700px) 50vw, 100vw', alt: 'A close-up of the surface'})}
              <div class="c-tx">
                <b>Up close</b>Layered cement and plaster, wrapped over the edges and ready to hang.
              </div>
            </section>`
          : ''
      }
      <section class="c-chat" aria-label="Chat with the artist">
        <p class="c-eye">Chat with the artist</p>
        <p class="c-msg c-me">Is the blue and grey piece still available?</p>
        <p class="c-msg c-them">
          I'll check with Isaac. It might take a little while, possibly until tomorrow. Would you like the answer by
          text or email?
        </p>
        <p><a href="/ask">Ask a question</a></p>
      </section>
    </div>`,
  };
};
