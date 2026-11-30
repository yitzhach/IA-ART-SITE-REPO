// The booth display (Red Dot Miami): one piece at a time, full screen on an iPad or a screen at the booth, each with
// a QR code to its own page so a visitor takes the piece away on their phone (see it on their wall, ask about it,
// hold it). `/kiosk` shows the show that is on now (or starts within KIOSK_AHEAD days) and the works it brought;
// `/shows/{slug}/kiosk` names the show. Without a show, or a show with no works listed, it shows the available works.
// Never listed (noindex, not in the sitemap); never kept by the edge cache, so a sale shows on the next reload.
// Without scripts every piece is listed one under another; /site/kiosk.js turns it into the slideshow.
// `?lang=es` shows it in Spanish (Miami): the display's own words and the questions for the assistant, which then
// answers in Spanish; titles, media and the pieces' pages stay as the studio wrote them.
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

export type Lang = 'en' | 'es';

/** The display's own words. A function takes what changes. */
export const WORDS = {
  en: {
    label: {
      available: 'Available',
      sold: 'Sold',
      reserved: 'Reserved',
      onRequest: 'Price on request',
      nfs: 'Not for sale',
    },
    scan: 'Scan to take it with you.',
    rest: (available: boolean) =>
      `See it on your own wall, ask about it, or ${available ? 'hold it for 48 hours.' : 'ask for one like it.'}`,
    qr: (title: string) => `QR code: ${title} on your phone`,
    ask: 'Ask about this piece',
    questions: (available: boolean) => [
      'How was it made?',
      available ? 'Could you make one in another size?' : 'Could you make one like it?',
      'What wall or room suits it?',
      'How do I care for it?',
    ],
    keep: 'Keep in touch',
    follow: (name: string) => `Follow ${name}`,
    followLine: 'New work comes to followers first, by email, before it reaches the site.',
    scanFollow: 'Scan to follow.',
    qrFollow: 'QR code: follow the studio',
    of: (n: number, total: number) => `${n} of ${total}`,
    works: 'Works',
    slideshow: 'Slideshow',
    prev: 'Previous piece',
    next: 'Next piece',
    pause: 'Pause',
    play: 'Play',
    booth: 'Booth',
    switchTo: 'Español',
    switchLang: 'es',
    empty: 'No works to show yet. Publish a work in the studio and it appears here.',
  },
  es: {
    label: {
      available: 'Disponible',
      sold: 'Vendida',
      reserved: 'Reservada',
      onRequest: 'Precio a consultar',
      nfs: 'No está a la venta',
    },
    scan: 'Escanee para llevársela.',
    rest: (available: boolean) =>
      `Véala en su propia pared, pregunte por ella o ${available ? 'resérvela por 48 horas.' : 'pida una parecida.'}`,
    qr: (title: string) => `Código QR: ${title} en su teléfono`,
    ask: 'Pregunte por esta obra',
    questions: (available: boolean) => [
      '¿Cómo se hizo?',
      available ? '¿Podría hacer una en otro tamaño?' : '¿Podría hacer una parecida?',
      '¿Qué pared o espacio le queda bien?',
      '¿Cómo se cuida?',
    ],
    keep: 'Sigamos en contacto',
    follow: (name: string) => `Siga a ${name}`,
    followLine:
      'Las obras nuevas llegan primero a quienes siguen el estudio, por correo, antes de publicarse en el sitio.',
    scanFollow: 'Escanee para seguir.',
    qrFollow: 'Código QR: seguir al estudio',
    of: (n: number, total: number) => `${n} de ${total}`,
    works: 'Obras',
    slideshow: 'Presentación',
    prev: 'Obra anterior',
    next: 'Obra siguiente',
    pause: 'Pausa',
    play: 'Seguir',
    booth: 'Stand',
    switchTo: 'English',
    switchLang: 'en',
    empty: 'Todavía no hay obras para mostrar.',
  },
};

/** What the display says about buying a piece, in its language. */
function status(w: PublicArtwork, lang: Lang): string {
  const l = WORDS[lang].label;
  if (w.status === 'sold') return l.sold;
  if (w.status === 'reserved') return l.reserved;
  if (w.status !== 'available') return l.nfs;
  return availability(w).price ? l.available : l.onRequest;
}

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

function slide(ctx: PageCtx, w: PublicArtwork, i: number, total: number, lang: Lang): Raw {
  const t = WORDS[lang];
  const cover = w.images[0]!;
  const a = availability(w);
  const size = sizeLine(w);
  const facts = [size, w.medium, w.year].filter(Boolean).join(' · ');
  const url = `${ctx.canonicalOrigin}/works/${w.slug}`;
  const sold = w.status === 'sold' || w.status === 'reserved';
  return html`<li class="k-slide" id="k-${w.slug}" aria-roledescription="slide" aria-label="${t.of(i + 1, total)}">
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
        ${sold ? html`<span class="k-dot" aria-hidden="true"></span>` : ''}${a.price ? html`<b>${a.price}</b> ` : ''}${status(w, lang)}
      </p>
      <div class="k-qr">
        ${raw(qrSvg(url, t.qr(w.title)))}
        <p><b>${t.scan}</b> ${t.rest(w.status === 'available')}</p>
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
          ${t.ask}
        </button>
      </p>
      <p class="k-asks">${askLinks(w, 'button', t.questions(w.status === 'available'))}</p>
    </div>
  </li>`;
}

/** The loop's last card: follow the studio (new work by email before the site), the way to keep in touch after the fair. */
function followSlide(ctx: PageCtx, total: number, lang: Lang): Raw {
  const t = WORDS[lang];
  const url = `${ctx.canonicalOrigin}/follow`;
  return html`<li class="k-slide k-follow" aria-roledescription="slide" aria-label="${t.of(total, total)}">
    <div class="k-pic">${raw(qrSvg(url, t.qrFollow))}</div>
    <div class="k-info">
      <p class="eyebrow">${t.keep}</p>
      <h2>${t.follow(ctx.studio.name)}</h2>
      <p class="k-facts">${t.followLine}</p>
      <p class="k-avail"><b>${t.scanFollow}</b></p>
      ${ctx.studio.email ? html`<p class="k-facts">${ctx.studio.email}</p>` : ''}
    </div>
  </li>`;
}

async function kioskPage(ctx: PageCtx, show: PublicShowDetail | null, canonical: string) {
  const lang: Lang = ctx.url.searchParams.get('lang') === 'es' ? 'es' : 'en';
  const t = WORDS[lang];
  const works = await piecesFor(ctx, show);
  // Spanish leaves the English dates out rather than half-translate them.
  const where = show
    ? [
        showTitle(show),
        lang === 'en' ? showDates(show.startsOn, show.endsOn) : '',
        showPlace(show),
        lang === 'en' ? boothLine(show) : show.booth ? `${t.booth} ${show.booth.replace(/^booth\s*/i, '')}` : '',
      ].filter(Boolean)
    : [];
  return {
    title: show ? `Booth display: ${showTitle(show)}` : 'Booth display',
    description: `Works by ${ctx.studio.name}, one at a time, for a screen at the booth.`,
    noindex: true,
    canonical,
    bare: true,
    lang,
    styles: ['/site/kiosk.css'],
    scripts: ['/site/kiosk.js'],
    preload: works[0]?.images[0] ?? null,
    fonts: ['/fonts/bodoni-500.woff2'],
    body: html`<div class="kiosk band" data-kiosk>
      <header class="k-top">
        <span class="k-name">${ctx.studio.name}</span>
        ${where.length ? html`<span class="k-where">${where.join(' · ')}</span>` : ''}
        <a class="k-lang" href="${canonical}${t.switchLang === 'es' ? '?lang=es' : ''}" lang="${t.switchLang}"
          >${t.switchTo}</a
        >
      </header>
      ${
        works.length
          ? html`<ol class="k-slides" aria-label="${t.works}" aria-live="off">
                ${works.map((w, i) => slide(ctx, w, i, works.length + 1, lang))}
                ${followSlide(ctx, works.length + 1, lang)}
              </ol>
              <nav class="k-ctl" aria-label="${t.slideshow}" hidden data-js>
                <button type="button" data-k="prev" aria-label="${t.prev}">←</button>
                <span class="k-count" aria-live="polite"><b data-k="n">1</b> / ${works.length + 1}</span>
                <button type="button" data-k="play" aria-pressed="true" data-pause="${t.pause}" data-play="${t.play}">
                  ${t.pause}
                </button>
                <button type="button" data-k="next" aria-label="${t.next}">→</button>
              </nav>`
          : html`<p class="k-empty">${t.empty}</p>`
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
