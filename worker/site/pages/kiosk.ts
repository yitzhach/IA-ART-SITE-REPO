// The booth display (Red Dot Miami): one piece at a time, full screen on an iPad or a screen at the booth, each with
// a QR code to its own page so a visitor takes the piece away on their phone (see it on their wall, ask about it,
// hold it). `/kiosk` shows the show that is on now (or starts within KIOSK_AHEAD days) and the works it brought;
// `/shows/{slug}/kiosk` names the show. Without a show, or a show with no works listed, it shows the available works.
// Never listed (noindex, not in the sitemap); never kept by the edge cache, so a sale shows on the next reload.
// Without scripts every piece is listed one under another; /site/kiosk.js turns it into the slideshow.
import {availability, sizeLine} from '../format';
import {html, raw, type Raw} from '../html';
import type {Render, PageCtx} from '../page';
import {picture} from '../picture';
import {qrSvg} from '../qr';
import type {PublicArtwork, PublicShowDetail, PublicShowSummary} from '../types';
import {askLinks, indexNo} from './parts';
import {boothLine, onView, showDates, showPlace, showTitle, today} from './shows';

/** How many days ahead /kiosk already picks a show up (setting up the booth the day before). */
export const KIOSK_AHEAD = 3;
const MAX = 40;

/** The show on now, else the soonest that opens within KIOSK_AHEAD days; null when none. */
export const currentShow = <T extends Pick<PublicShowSummary, 'startsOn' | 'endsOn'>>(items: T[], now: string) =>
  onView(items, now, KIOSK_AHEAD);

/** Pieces with a picture, available ones first when the list is the studio's (a show keeps its own order). */
async function piecesFor(ctx: PageCtx, show: PublicShowDetail | null): Promise<PublicArtwork[]> {
  const own = (show?.works ?? []).filter(w => w.images.length);
  if (own.length) return own.slice(0, MAX);
  const list = await ctx.data.works({status: 'available'});
  return list.items.filter(w => w.images.length).slice(0, MAX);
}

function slide(ctx: PageCtx, w: PublicArtwork, i: number, total: number): Raw {
  const cover = w.images[0]!;
  const a = availability(w);
  const size = sizeLine(w);
  const facts = [size, w.medium, w.year].filter(Boolean).join(' · ');
  const url = `${ctx.canonicalOrigin}/works/${w.slug}`;
  const sold = w.status === 'sold' || w.status === 'reserved';
  return html`<li class="k-slide" id="k-${w.slug}" aria-roledescription="slide" aria-label="${i + 1} of ${total}">
    <figure class="k-pic">
      ${picture(cover, {
        sizes: '(orientation: landscape) 62vw, 100vw',
        alt: cover.altText ?? w.title,
        eager: i === 0,
      })}
    </figure>
    <div class="k-info">
      <p class="eyebrow"><b>${indexNo(i + 1)}</b>${w.collection ? ` · ${w.collection}` : ''}</p>
      <h2>${w.title}</h2>
      ${facts ? html`<p class="k-facts">${facts}</p>` : ''}
      <p class="k-avail">
        ${sold ? html`<span class="k-dot" aria-hidden="true"></span>` : ''}${a.price ? html`<b>${a.price}</b> ` : ''}${w.status === 'sold' ? 'Sold' : a.label}
      </p>
      <div class="k-qr">
        ${raw(qrSvg(url, `QR code: ${w.title} on your phone`))}
        <p>
          <b>Scan to take it with you.</b> See it on your own wall, ask about it, or
          ${w.status === 'available' ? 'hold it for 48 hours.' : 'ask for one like it.'}
        </p>
      </div>
      <p class="k-btns">
        <button
          class="btn"
          type="button"
          hidden
          data-js
          data-ask
          data-piece="${w.slug}"
          data-title="${w.title}"
          data-status="${w.status}"
        >
          Ask about this piece
        </button>
      </p>
      <p class="k-asks">${askLinks(w, 'button')}</p>
    </div>
  </li>`;
}

/** The loop's last card: follow the studio (new work by email before the site), the way to keep in touch after the fair. */
function followSlide(ctx: PageCtx, total: number): Raw {
  const url = `${ctx.canonicalOrigin}/follow`;
  return html`<li class="k-slide k-follow" aria-roledescription="slide" aria-label="${total} of ${total}">
    <div class="k-pic">${raw(qrSvg(url, 'QR code: follow the studio'))}</div>
    <div class="k-info">
      <p class="eyebrow">Keep in touch</p>
      <h2>Follow ${ctx.studio.name}</h2>
      <p class="k-facts">New work comes to followers first, by email, before it reaches the site.</p>
      <p class="k-avail"><b>Scan to follow.</b></p>
      ${ctx.studio.email ? html`<p class="k-facts">${ctx.studio.email}</p>` : ''}
    </div>
  </li>`;
}

async function kioskPage(ctx: PageCtx, show: PublicShowDetail | null, canonical: string) {
  const works = await piecesFor(ctx, show);
  const where = show
    ? [showTitle(show), showDates(show.startsOn, show.endsOn), showPlace(show), boothLine(show)].filter(Boolean)
    : [];
  return {
    title: show ? `Booth display: ${showTitle(show)}` : 'Booth display',
    description: `Works by ${ctx.studio.name}, one at a time, for a screen at the booth.`,
    noindex: true,
    canonical,
    bare: true,
    styles: ['/site/kiosk.css'],
    scripts: ['/site/kiosk.js'],
    preload: works[0]?.images[0] ?? null,
    fonts: ['/fonts/bodoni-500.woff2'],
    body: html`<div class="kiosk band" data-kiosk>
      <header class="k-top">
        <span class="k-name">${ctx.studio.name}</span>
        ${where.length ? html`<span class="k-where">${where.join(' · ')}</span>` : ''}
      </header>
      ${
        works.length
          ? html`<ol class="k-slides" aria-label="Works" aria-live="off">
                ${works.map((w, i) => slide(ctx, w, i, works.length + 1))} ${followSlide(ctx, works.length + 1)}
              </ol>
              <nav class="k-ctl" aria-label="Slideshow" hidden data-js>
                <button type="button" data-k="prev" aria-label="Previous piece">←</button>
                <span class="k-count" aria-live="polite"><b data-k="n">1</b> / ${works.length + 1}</span>
                <button type="button" data-k="play" aria-pressed="true">Pause</button>
                <button type="button" data-k="next" aria-label="Next piece">→</button>
              </nav>`
          : html`<p class="k-empty">No works to show yet. Publish a work in the studio and it appears here.</p>`
      }
    </div>`,
  };
}

/** /kiosk: the show on now (or about to open), else the available works. */
export const render: Render = async ctx => {
  const {items} = await ctx.data.showPages();
  const pick = currentShow(items, today(ctx.studio.timezone));
  const show = pick ? await ctx.data.showPage(pick.slug).catch(() => null) : null;
  return kioskPage(ctx, show, '/kiosk');
};

/** /shows/{slug}/kiosk: that show's works. */
export const forShow: Render = async (ctx, {slug}) => {
  const show = await ctx.data.showPage(slug!);
  return kioskPage(ctx, show, `/shows/${show.slug}/kiosk`);
};
