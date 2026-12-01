// The owner's Site screen: contact details, the words on each page, and which photos go where.
// Everything is saved into settings.meta.site through PATCH /v1/settings (the whole meta is sent back, only `site` changed).
import './site.css';
import {get, patch} from '../api';
import {picture} from '../components/picture';
import {pickPhotos} from '../components/pick-photos';
import {mount} from '../components/mount';
import {runSiteImportInto} from '../import/site-ui';
import {TOPICS, fromFields, toFields, usageLine, type Assistant, type Usage} from '../lib/assistant-form';
import {FAQ_ANSWERS, FAQ_GUIDANCE} from '../lib/faq-draft';
import * as checkoutForm from '../lib/checkout-form';
import * as shipForm from '../lib/shipping-logic';
import {isConflict, listAll, plainError, publishWork} from '../lib/artworks';
import {
  LEGAL_PAGES,
  PAGES,
  PLACES,
  compact,
  formatLinks,
  issuesByField,
  parseLinks,
  pageDraft,
  tidyPhone,
  visitorSummary,
  type SiteCounts,
  zoneOptions,
  type PageKey,
  type PlaceInfo,
} from '../lib/site-logic';
import type {Params} from '../router';
import type {Artwork} from '../types';
import {confirmDialog, h, toast, type Child} from '../ui';

interface Section {
  key?: string;
  heading?: string;
  body?: string;
  place?: string;
}
interface Page {
  title?: string;
  lede?: string;
  sections?: Section[];
}
interface Site {
  name?: string;
  tagline?: string;
  description?: string;
  phone?: string;
  email?: string;
  hours?: {from: string; to: string};
  pages?: Partial<Record<PageKey, Page>>;
  photos?: Record<string, string[]>;
  assistant?: Assistant;
  checkout?: checkoutForm.Checkout;
  shipping?: shipForm.ShippingSettings;
  links?: {label: string; url: string}[];
  ping?: Ping;
}
interface Ping {
  enabled?: boolean;
  showChatUrl?: string;
  from?: string;
  to?: string;
  timezone?: string;
}
interface Settings {
  version: number;
  timezone?: string;
  meta: Record<string, unknown> & {site?: Site; siteImport?: {siteStep?: string}};
}
interface State {
  settings: Settings;
  slug: string | null;
  artworks: Artwork[];
}

let uidN = 0;
const uid = (p: string) => `${p}-${++uidN}`;

async function load(): Promise<State> {
  const [settings, me, artworks] = await Promise.all([
    get<Settings>('/settings'),
    get<{activeStudioId: string | null; memberships: {studioId: string; studioSlug?: string}[]}>('/me'),
    listAll(),
  ]);
  const slug = me.memberships.find(m => m.studioId === me.activeStudioId)?.studioSlug ?? null;
  return {settings: {...settings, meta: settings.meta ?? {}}, slug, artworks};
}

function autosize(ta: HTMLTextAreaElement): void {
  ta.style.height = 'auto';
  if (ta.scrollHeight) ta.style.height = ta.scrollHeight + 2 + 'px';
}
function textarea(value: string, rows = 2): HTMLTextAreaElement {
  const ta = h('textarea', {rows, id: uid('t')});
  ta.value = value;
  ta.addEventListener('input', () => autosize(ta));
  requestAnimationFrame(() => autosize(ta));
  return ta;
}

/** One form's fields, their messages next to them, and the Save button's status line. */
function makeForm() {
  const errs = new Map<string, HTMLElement>();
  const general = h('p', {class: 'err', role: 'alert', hidden: true});
  const status = h('p', {class: 'muted save-status', 'aria-live': 'polite'});
  const controls = new Map<string, HTMLElement>();
  const bind = (key: string, err: HTMLElement, control: HTMLElement) => {
    errs.set(key, err);
    controls.set(key, control);
  };
  const field = (label: string, control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, key: string) => {
    if (!control.id) control.id = uid('f');
    const err = h('p', {class: 'field-err', hidden: true});
    bind(key, err, control);
    return h('div', {class: 'field'}, h('label', {for: control.id}, label), control, err);
  };
  const clear = () => {
    general.hidden = true;
    for (const [k, err] of errs) {
      err.hidden = true;
      controls.get(k)?.removeAttribute('aria-invalid');
    }
  };
  const show = (issues: Record<string, string>, fallback: string) => {
    let general_ = Object.keys(issues).length === 0;
    for (const [key, msg] of Object.entries(issues)) {
      const err = errs.get(key);
      if (err) {
        err.textContent = msg;
        err.hidden = false;
        controls.get(key)?.setAttribute('aria-invalid', 'true');
      } else general_ = true;
    }
    if (general_) {
      general.textContent = fallback;
      general.hidden = false;
    }
    const first = [...errs].find(([, e]) => !e.hidden);
    (first ? controls.get(first[0]) : null)?.focus();
  };
  return {errs, general, status, field, bind, clear, show};
}
type Form = ReturnType<typeof makeForm>;

export async function render(el: HTMLElement, _params: Params): Promise<void> {
  mount(el, h('h1', null, 'Site'), h('p', {class: 'muted'}, 'Loading your site…'));
  let S: State;
  try {
    S = await load();
  } catch (e) {
    mount(
      el,
      h('h1', null, 'Site'),
      h('p', {class: 'err', role: 'alert'}, plainError(e, "Couldn't load your site settings. Check your connection.")),
      h('button', {onclick: () => render(el, _params)}, 'Try again'),
    );
    return;
  }

  const draw = () => mount(el, ...screen(S, reload));
  const reload = async (message?: string) => {
    try {
      S = await load();
    } catch {
      /* keep what is shown */
    }
    draw();
    if (message) toast(message);
  };

  /** Saves a changed `site` (and maybe the time zone). True when saved. */
  async function persist(form: Form, site: Site, timezone?: string): Promise<boolean> {
    form.clear();
    form.status.textContent = 'Saving…';
    try {
      const next = await patch<Settings>(
        '/settings',
        {meta: {...S.settings.meta, site}, ...(timezone ? {timezone} : {})},
        S.settings.version,
      );
      S.settings = next?.version ? {...next, meta: next.meta ?? {}} : await get<Settings>('/settings');
      form.status.textContent = 'Saved.';
      toast('Saved');
      return true;
    } catch (e) {
      form.status.textContent = '';
      if (isConflict(e)) {
        await reload('Changed elsewhere — reloaded');
        return false;
      }
      const issues = (e as {status?: number}).status === 400 ? issuesByField(e) : {};
      form.show(issues, plainError(e, "Couldn't save. Check your connection and try again."));
      return false;
    }
  }

  const currentSite = (): Site => structuredClone(S.settings.meta.site ?? {});
  const screen = (st: State, redo: (m?: string) => Promise<void>): Child[] => {
    const site = st.settings.meta.site ?? {};
    const needsImport =
      !st.settings.meta.siteImport?.siteStep &&
      !st.settings.meta.site &&
      st.artworks.some(a => (a.meta as {importedFrom?: unknown})?.importedFrom);
    return [
      h('h1', null, 'Site'),
      needsImport ? importCard(redo) : null,
      addressCard(st),
      visitorsCard(),
      contactCard(st.settings, site, persist, currentSite),
      assistantCard(site.assistant, persist, currentSite),
      pingCard(site.ping, persist, currentSite),
      checkoutCard(site.checkout, persist, currentSite),
      shippingCard(site.shipping, persist, currentSite),
      tierCard(),
      h('h2', null, 'Pages'),
      h('p', {class: 'muted'}, 'The words on each page of your site. Each page saves on its own.'),
      ...PAGES.map(p => pageCard(p.key, p.label, site.pages?.[p.key], persist, currentSite, pageDraft(p.key, site))),
      h('h2', null, 'Photos'),
      h('p', {class: 'muted'}, 'Which pictures go where. A photo only shows on your site while it is public.'),
      photosCard(
        st,
        persist,
        currentSite,
        () => st.artworks,
        a => (st.artworks = a),
      ),
    ];
  };
  draw();
}

// ---- Visitors (card G): counts only, loaded on their own so a slow or missing answer never holds up the screen.
function visitorsCard(): HTMLElement {
  const body = h('div', {class: 'visitors'}, h('p', {class: 'muted'}, 'Loading…'));
  const card = h(
    'section',
    {class: 'card site-card', 'aria-labelledby': 'site-visitors'},
    h('h2', {id: 'site-visitors'}, 'Visitors'),
    h('p', {class: 'muted'}, 'The last 30 days. Counts only: nothing about who visited.'),
    body,
  );
  get<SiteCounts>('/site/counts?days=30').then(
    c => {
      const v = visitorSummary(c);
      mount(
        body,
        v.empty ? h('p', null, 'Nothing counted yet. Views, questions and inquiries show here as they come in.') : null,
        h('dl', {class: 'visitor-totals'}, ...v.totals.flatMap(t => [h('dt', null, t.label), h('dd', null, t.n)])),
        v.top.length ? h('h3', null, 'Seen most') : null,
        v.top.length ? h('ol', {class: 'visitor-top'}, ...v.top.map(line => h('li', null, line))) : null,
      );
    },
    () => mount(body, h('p', {class: 'muted'}, "Couldn't load the numbers just now.")),
  );
  return card;
}

// ---- Your site
function addressCard(st: State): HTMLElement {
  return h(
    'section',
    {class: 'card site-card', 'aria-labelledby': 'site-your'},
    h('h2', {id: 'site-your'}, 'Your site'),
    h('p', {class: 'muted'}, 'Public address: ', h('strong', null, location.host)),
    st.slug ? slugLine(st.slug) : null,
    h('div', {class: 'row'}, h('a', {class: 'btn primary', href: '/'}, 'Open your site')),
  );
}

/** "Site name: <slug>" with Copy: Isaac pastes it once when the live site is set up. */
function slugLine(slug: string): HTMLElement {
  const code = h('code', {class: 'slug', id: 'site-slug'}, slug);
  const selectIt = () => {
    const r = document.createRange();
    r.selectNodeContents(code);
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  };
  const copy = h(
    'button',
    {
      type: 'button',
      class: 'small',
      'aria-describedby': 'site-slug',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(slug);
          toast('Copied');
        } catch {
          selectIt();
          toast('Selected — tap Copy in the menu');
        }
      },
    },
    'Copy',
  );
  return h(
    'div',
    {class: 'slug-line'},
    h('p', null, h('span', {class: 'muted'}, 'Site name: '), code),
    copy,
    h(
      'a',
      {class: 'small-link', href: `/v1/public/studios/${encodeURIComponent(slug)}`, target: '_blank', rel: 'noopener'},
      'What the public sees',
    ),
  );
}

function importCard(redo: (m?: string) => Promise<void>): HTMLElement {
  const box = h('div', {class: 'site-step'});
  const btn = h(
    'button',
    {
      class: 'primary',
      type: 'button',
      onclick: async () => {
        btn.setAttribute('disabled', '');
        await runSiteImportInto(box);
        btn.removeAttribute('disabled');
        await redo();
      },
    },
    'Bring in the words and photos',
  );
  return h(
    'section',
    {class: 'card site-card'},
    h('h2', null, 'Start from your old site'),
    h('p', null, 'Fill in the words and photos from your current website. Nothing you wrote here is overwritten.'),
    h('div', {class: 'row'}, btn),
    box,
  );
}

// ---- Contact
type Persist = (form: Form, site: Site, timezone?: string) => Promise<boolean>;

function contactCard(settings: Settings, site: Site, persist: Persist, current: () => Site): HTMLElement {
  const form = makeForm();
  const text = (v: string | undefined, o: Record<string, string> = {}) => {
    const i = h('input', {type: 'text', autocomplete: 'off', ...o});
    i.value = v ?? '';
    return i;
  };
  const name = text(site.name),
    tagline = text(site.tagline),
    phone = text(site.phone, {type: 'tel', inputmode: 'tel', autocomplete: 'tel'}),
    email = text(site.email, {type: 'email', inputmode: 'email', autocomplete: 'email'});
  const description = textarea(site.description ?? '', 3);
  // The artist's links elsewhere (card E): About names them for search engines, and llms.txt lists them.
  const links = textarea(formatLinks(site.links), 3);
  links.setAttribute('placeholder', 'Instagram instagram.com/yourname');
  const from = text(site.hours?.from, {type: 'time'}),
    to = text(site.hours?.to, {type: 'time'});
  const zone = h(
    'select',
    {id: uid('f')},
    zoneOptions(settings.timezone).map(z => h('option', {value: z.value}, z.label)),
  );
  zone.value = settings.timezone ?? 'America/Los_Angeles';

  const hoursErr = h('p', {class: 'field-err', hidden: true});
  form.bind('hours', hoursErr, from);
  form.bind('hours.from', hoursErr, from);
  form.bind('hours.to', hoursErr, to);
  const button = h('button', {class: 'primary', type: 'submit'}, 'Save contact details');

  const el = h(
    'form',
    {class: 'card site-card', novalidate: true, 'aria-labelledby': 'site-contact'},
    h('h2', {id: 'site-contact'}, 'Contact'),
    form.field('Name', name, 'name'),
    form.field('Tagline', tagline, 'tagline'),
    form.field('Description', description, 'description'),
    form.field('Phone', phone, 'phone'),
    form.field('Email', email, 'email'),
    form.field('Links (one a line: a name, then the address)', links, 'links'),
    h(
      'div',
      {class: 'field'},
      h('p', {class: 'label-like', id: 'hours-l'}, 'Call hours'),
      h(
        'div',
        {class: 'two', role: 'group', 'aria-labelledby': 'hours-l'},
        h('div', null, h('label', {for: (from.id ||= uid('f'))}, 'From'), from),
        h('div', null, h('label', {for: (to.id ||= uid('f'))}, 'To'), to),
      ),
      hoursErr,
    ),
    form.field('Time zone', zone, 'timezone'),
    form.general,
    h('div', {class: 'row'}, button, form.status),
  );
  el.addEventListener('submit', async ev => {
    ev.preventDefault();
    form.clear();
    if (!!from.value !== !!to.value) {
      form.show({hours: 'Fill in both times, or leave both empty.'}, '');
      return;
    }
    const read = parseLinks(links.value);
    if ('error' in read) {
      form.show({links: read.error}, '');
      return;
    }
    const next = current();
    const fields = {
      name: name.value.trim(),
      tagline: tagline.value.trim(),
      description: description.value.trim(),
      phone: tidyPhone(phone.value),
      email: email.value.trim(),
    };
    for (const k of ['name', 'tagline', 'description', 'phone', 'email'] as const) delete next[k];
    Object.assign(next, compact(fields));
    if (from.value && to.value) next.hours = {from: from.value, to: to.value};
    else delete next.hours;
    if (read.links.length) next.links = read.links;
    else delete next.links;
    button.setAttribute('disabled', '');
    const tz = zone.value !== settings.timezone ? zone.value : undefined;
    const ok = await persist(form, next, tz);
    button.removeAttribute('disabled');
    if (ok) {
      phone.value = next.phone ?? '';
      links.value = formatLinks(next.links);
    }
  });
  return el;
}

// ---- Assistant (the visitor chat: D-125, D-126, D-130, D-136)
function assistantCard(saved: Assistant | undefined, persist: Persist, current: () => Site): HTMLElement {
  const form = makeForm();
  const f = toFields(saved);
  const text = (v: string, o: Record<string, string> = {}) => {
    const i = h('input', {type: 'text', autocomplete: 'off', ...o});
    i.value = v;
    return i;
  };
  const artist = text(f.artistName),
    reply = text(f.replyTime),
    budget = text(f.budgetDollars, {inputmode: 'decimal'});
  const greeting = textarea(f.greeting, 3);
  const sugs = f.suggestions.map(s => text(s));
  const answers = TOPICS.map(t => ({key: t.key, label: t.label, el: textarea(f.answers[t.key] ?? '', 2)}));
  const guidance = textarea(f.guidance, 8);
  // Isaac's FAQ draft (D-183): fills the form only; nothing is saved until Save.
  const fillNote = h('p', {class: 'muted', 'aria-live': 'polite'});
  const fill = h('button', {type: 'button'}, 'Fill in from my FAQ draft');
  fill.addEventListener('click', () => {
    for (const a of answers) if (FAQ_ANSWERS[a.key]) a.el.value = FAQ_ANSWERS[a.key]!;
    guidance.value = FAQ_GUIDANCE;
    fillNote.textContent =
      'Filled in from your FAQ draft. Read each answer and the private notes, change anything, then Save.';
  });
  const on = h('input', {type: 'checkbox', id: uid('f'), class: 'switch'});
  on.checked = f.enabled;

  const usage = h('p', {class: 'muted', 'aria-live': 'polite'});
  get<Usage>('/site/assistant-usage').then(
    u => (usage.textContent = usageLine(u)),
    () => (usage.hidden = true),
  );

  const sugErr = h('p', {class: 'field-err', hidden: true});
  sugs.forEach((el, i) => {
    form.bind(`assistant.suggestions.${i}`, sugErr, el);
  });
  form.bind('assistant.suggestions', sugErr, sugs[0]!);
  const answersErr = h('p', {class: 'field-err', hidden: true});
  form.bind('assistant.answers', answersErr, answers[0]!.el);
  const button = h('button', {class: 'primary', type: 'submit'}, 'Save the assistant');

  const el = h(
    'form',
    {class: 'card site-card', novalidate: true, 'aria-labelledby': 'site-assistant'},
    h('h2', {id: 'site-assistant'}, 'Assistant'),
    h('p', {class: 'muted'}, 'The chat on your site. It answers from your works and from the words below.'),
    usage,
    h('div', {class: 'switch-row'}, on, h('label', {for: on.id}, 'Chat is on')),
    form.field('Your name (what the assistant calls you)', artist, 'assistant.artistName'),
    form.field('Greeting', greeting, 'assistant.greeting'),
    h(
      'div',
      {class: 'field'},
      h('p', {class: 'label-like'}, 'Three suggested questions'),
      ...sugs.map((i, n) => {
        i.setAttribute('aria-label', `Suggested question ${n + 1}`);
        return i;
      }),
      sugErr,
    ),
    form.field('Reply-time line', reply, 'assistant.replyTime'),
    form.field('Monthly budget (dollars)', budget, 'assistant.budgetCents'),
    h('h3', null, 'Answers'),
    h('p', {class: 'muted'}, 'Leave a topic empty and the assistant hands that question to you.'),
    h('div', {class: 'row'}, fill),
    fillNote,
    ...answers.map(a => form.field(a.label, a.el, `assistant.answers.${a.key}`)),
    answersErr,
    h('h3', null, 'Private notes for the assistant'),
    h(
      'p',
      {class: 'muted'},
      'How you want things handled: trade requests, budgets, samples, reply times. The assistant follows these but never quotes them, and they never appear on your site.',
    ),
    form.field('Private notes', guidance, 'assistant.guidance'),
    form.general,
    h('div', {class: 'row'}, button, form.status),
  );
  el.addEventListener('submit', async ev => {
    ev.preventDefault();
    form.clear();
    const r = fromFields({
      enabled: on.checked,
      artistName: artist.value,
      greeting: greeting.value,
      suggestions: sugs.map(i => i.value),
      replyTime: reply.value,
      budgetDollars: budget.value,
      answers: Object.fromEntries(answers.map(a => [a.key, a.el.value])),
      guidance: guidance.value,
    });
    if ('error' in r) {
      form.show({'assistant.budgetCents': r.error}, r.error);
      return;
    }
    const next = current();
    next.assistant = r.value;
    button.setAttribute('disabled', '');
    await persist(form, next);
    button.removeAttribute('disabled');
  });
  return el;
}

// ---- Shipping (D-146…D-153): prices and the offer. The platform's calculator uses these; nothing is worked out here.
function shippingCard(
  saved: shipForm.ShippingSettings | undefined,
  persist: Persist,
  current: () => Site,
): HTMLElement {
  const form = makeForm();
  const f = shipForm.settingsFields(saved);
  const text = (v: string, o: Record<string, string> = {}) => {
    const i = h('input', {type: 'text', autocomplete: 'off', ...o});
    i.value = v;
    return i;
  };
  const toggle = (checked: boolean, label: string) => {
    const i = h('input', {type: 'checkbox', id: uid('f'), class: 'switch'});
    i.checked = checked;
    return {i, row: h('div', {class: 'switch-row'}, i, h('label', {for: i.id}, label))};
  };
  const c: Record<Exclude<keyof shipForm.SettingsFields, 'r1' | 'r2' | 'rates'>, HTMLInputElement> = {
    tier2: text(f.tier2, {inputmode: 'decimal'}),
    originZip: text(f.originZip, {inputmode: 'numeric', maxlength: '5'}),
    padding: text(f.padding, {inputmode: 'decimal'}),
    residential: text(f.residential, {inputmode: 'decimal'}),
    cushionPercent: text(f.cushionPercent, {inputmode: 'decimal'}),
    r2Min: text(f.r2Min, {inputmode: 'decimal'}),
    r2Percent: text(f.r2Percent, {inputmode: 'decimal'}),
    r2Cap: text(f.r2Cap, {inputmode: 'decimal', placeholder: 'No cap'}),
  };
  const r1 = toggle(f.r1, 'A medium piece ships free with any other piece');
  const r2 = toggle(
    f.r2,
    'Large-work offer: a qualifying piece takes a share of its price off a large piece’s shipping',
  );
  const rates = h('textarea', {rows: '6', spellcheck: 'false', placeholder: 'Empty: the built-in UPS Ground rates'});
  rates.value = f.rates;
  const button = h('button', {class: 'primary', type: 'submit'}, 'Save shipping');
  const el = h(
    'form',
    {class: 'card site-card', novalidate: true, 'aria-labelledby': 'site-shipping'},
    h('h2', {id: 'site-shipping'}, 'Shipping'),
    h(
      'p',
      {class: 'muted'},
      'US only. Small pieces ship free; medium pieces at the flat price; large pieces get an estimate from the buyer’s ZIP (UPS Ground from your ZIP, the packing below on every side, residential, plus the cushion). Oversize boxes and tier 4 are quotes.',
    ),
    form.field('Medium piece shipping (dollars)', c.tier2, 'shipping.tier2Cents'),
    form.field('Ships from (ZIP)', c.originZip, 'shipping.originZip'),
    form.field('Packing on each side (inches)', c.padding, 'shipping.paddingIn'),
    form.field('Residential surcharge (dollars)', c.residential, 'shipping.residentialCents'),
    form.field('Cushion on estimates (percent)', c.cushionPercent, 'shipping.cushionBps'),
    r1.row,
    r2.row,
    form.field('A qualifying piece costs at least (dollars)', c.r2Min, 'shipping.r2.minCents'),
    form.field('Share of its price that comes off (percent)', c.r2Percent, 'shipping.r2.bps'),
    form.field('At most off one large piece (dollars, empty: no cap)', c.r2Cap, 'shipping.r2.capCents'),
    form.field('UPS rates (refresh each January)', rates, 'shipping.rates'),
    form.general,
    h('div', {class: 'row'}, button, form.status),
  );
  const keys: Record<keyof shipForm.SettingsFields, string> = {
    tier2: 'shipping.tier2Cents',
    originZip: 'shipping.originZip',
    padding: 'shipping.paddingIn',
    residential: 'shipping.residentialCents',
    cushionPercent: 'shipping.cushionBps',
    r1: 'shipping.r1',
    r2: 'shipping.r2',
    r2Min: 'shipping.r2.minCents',
    r2Percent: 'shipping.r2.bps',
    r2Cap: 'shipping.r2.capCents',
    rates: 'shipping.rates',
  };
  el.addEventListener('submit', async ev => {
    ev.preventDefault();
    form.clear();
    const next = current();
    const r = shipForm.settingsFrom(next.shipping, {
      ...Object.fromEntries(Object.entries(c).map(([k, i]) => [k, i.value])),
      r1: r1.i.checked,
      r2: r2.i.checked,
      rates: rates.value,
    } as shipForm.SettingsFields);
    if ('error' in r) {
      form.show({[keys[r.field]]: r.error}, r.error);
      return;
    }
    next.shipping = r.value;
    button.setAttribute('disabled', '');
    await persist(form, next);
    button.removeAttribute('disabled');
  });
  return el;
}

interface TierRow {
  id: string;
  title: string;
  status: string;
  public: boolean;
  priceCents: number | null;
  version: number;
  shipping: shipForm.ArtworkShipping | null;
  suggestion: {tier: shipForm.ShipTier | null; check: boolean; reason: string};
}

// ---- Shipping tiers (D-150): the size suggests, Isaac accepts. A piece with no tier can't be bought online.
function tierCard(): HTMLElement {
  const body = h('div', {}, h('p', {class: 'muted'}, 'Loading…'));
  const el = h(
    'section',
    {class: 'card site-card', 'aria-labelledby': 'site-tiers'},
    h('h2', {id: 'site-tiers'}, 'Shipping tiers'),
    body,
  );
  const setTier = (r: TierRow, tier: shipForm.ShipTier) =>
    patch(`/v1/artworks/${r.id}`, {shipping: {...(r.shipping ?? {}), tier}}, r.version);
  async function load() {
    let rows: TierRow[];
    try {
      rows = (await get<{items: TierRow[]}>('/v1/artworks/shipping')).items.filter(
        r => r.status === 'available' || r.status === 'reserved',
      );
    } catch (e) {
      mount(body, h('p', {class: 'err'}, plainError(e, "Couldn't load the tiers.")));
      return;
    }
    const unset = rows.filter(r => !r.shipping?.tier);
    const clear = unset.filter(r => r.suggestion.tier && !r.suggestion.check);
    const acceptAll = h(
      'button',
      {
        class: 'primary',
        type: 'button',
        onclick: async () => {
          acceptAll.setAttribute('disabled', '');
          try {
            for (const r of clear) await setTier(r, r.suggestion.tier!);
            toast(`${clear.length} tiers set`);
          } catch (e) {
            toast(plainError(e, 'Some tiers weren’t saved.'));
          }
          await load();
        },
      },
      `Accept ${clear.length} clear suggestion${clear.length === 1 ? '' : 's'}`,
    );
    mount(
      body,
      h(
        'p',
        {class: 'muted'},
        unset.length
          ? `${unset.length} of ${rows.length} available pieces have no tier yet, so they can’t be bought online. The size suggests one; it counts only once you accept it. "Check" means near a line or no size recorded.`
          : `All ${rows.length} available pieces have a tier. Change one on its work page.`,
      ),
      clear.length ? h('div', {class: 'row'}, acceptAll) : null,
      unset.length
        ? h(
            'ul',
            {class: 'tier-list'},
            unset.map(r => {
              const pick = h(
                'select',
                {'aria-label': `Tier for ${r.title}`},
                h('option', {value: ''}, 'Pick a tier'),
                ([1, 2, 3, 4] as const).map(t => h('option', {value: String(t)}, `${t} · ${shipForm.TIER_LABELS[t]}`)),
              );
              if (r.suggestion.tier) pick.value = String(r.suggestion.tier);
              const save = h(
                'button',
                {
                  class: 'act',
                  type: 'button',
                  onclick: async () => {
                    if (!pick.value) return pick.focus();
                    save.setAttribute('disabled', '');
                    try {
                      await setTier(r, Number(pick.value) as shipForm.ShipTier);
                    } catch (e) {
                      toast(isConflict(e) ? 'It changed elsewhere; reloaded.' : plainError(e, 'Not saved.'));
                    }
                    await load();
                  },
                },
                'Set',
              );
              return h(
                'li',
                {},
                h('a', {href: `/studio/works/${r.id}`}, r.title),
                h('span', {class: 'muted'}, ` ${r.suggestion.reason}${r.suggestion.check ? ' · Check' : ''}`),
                h('div', {class: 'row'}, pick, save),
              );
            }),
          )
        : null,
    );
  }
  void load();
  return el;
}

// ---- Checkout (buying on the site: D-144)
function checkoutCard(saved: checkoutForm.Checkout | undefined, persist: Persist, current: () => Site): HTMLElement {
  const form = makeForm();
  const f = checkoutForm.toFields(saved);
  const text = (v: string, o: Record<string, string> = {}) => {
    const i = h('input', {type: 'text', autocomplete: 'off', ...o});
    i.value = v;
    return i;
  };
  const toggle = (checked: boolean, label: string) => {
    const i = h('input', {type: 'checkbox', id: uid('f'), class: 'switch'});
    i.checked = checked;
    return {i, row: h('div', {class: 'switch-row'}, i, h('label', {for: i.id}, label))};
  };
  const on = toggle(f.enabled, 'Buying on the site is on');
  const card = toggle(f.card, 'Cards through Square');
  const venmo = text(f.venmo, {placeholder: '@Your-Name'}),
    zelle = text(f.zelle, {placeholder: 'Email or phone'}),
    tax = text(f.taxPercent, {inputmode: 'decimal', placeholder: 'None'}),
    hold = text(f.holdHours, {inputmode: 'numeric'});
  const returns = textarea(f.returns, 3);
  const button = h('button', {class: 'primary', type: 'submit'}, 'Save checkout');
  const el = h(
    'form',
    {class: 'card site-card', novalidate: true, 'aria-labelledby': 'site-checkout'},
    h('h2', {id: 'site-checkout'}, 'Checkout'),
    h(
      'p',
      {class: 'muted'},
      'Add to cart on priced, available pieces with a shipping tier (see Shipping). Venmo and Zelle orders sell only when you tap Mark paid on Orders.',
    ),
    on.row,
    card.row,
    form.field('Venmo name (empty: no Venmo)', venmo, 'checkout.venmo'),
    form.field('Zelle email or phone (empty: no Zelle)', zelle, 'checkout.zelle'),
    form.field('Sales tax (percent)', tax, 'checkout.taxBps'),
    form.field('Venmo and Zelle orders hold the piece (hours)', hold, 'checkout.manualHoldHours'),
    form.field('Returns (shown before paying)', returns, 'checkout.returns'),
    form.general,
    h('div', {class: 'row'}, button, form.status),
  );
  const keys: Record<keyof checkoutForm.CheckoutFields, string> = {
    enabled: 'checkout.enabled',
    card: 'checkout.card',
    venmo: 'checkout.venmo',
    zelle: 'checkout.zelle',
    shipping: 'checkout.shippingCents',
    smallMax: 'checkout.smallMaxInches',
    returns: 'checkout.returns',
    taxPercent: 'checkout.taxBps',
    holdHours: 'checkout.manualHoldHours',
  };
  el.addEventListener('submit', async ev => {
    ev.preventDefault();
    form.clear();
    const r = checkoutForm.fromFields({
      enabled: on.i.checked,
      card: card.i.checked,
      venmo: venmo.value,
      zelle: zelle.value,
      shipping: f.shipping,
      smallMax: f.smallMax,
      returns: returns.value,
      taxPercent: tax.value,
      holdHours: hold.value,
    });
    if ('error' in r) {
      form.show({[keys[r.field]]: r.error}, r.error);
      return;
    }
    const next = current();
    next.checkout = r.value;
    button.setAttribute('disabled', '');
    await persist(form, next);
    button.removeAttribute('disabled');
  });
  return el;
}

// ---- Ping me now (Art-Talk-Back#71, D-185): a visitor on a piece can send an urgent question to the artist's phone
// through Art Show Chat. It always goes to email too. Only inside these hours, and a few a day.
const PING_LINK = /^https:\/\/[^\s/?#]+\.[^\s/?#]+\/api\/show\/[A-Za-z0-9]{4,10}\/ping\?k=[A-Za-z0-9_-]{20,80}$/;
function pingCard(saved: Ping | undefined, persist: Persist, current: () => Site): HTMLElement {
  const form = makeForm();
  const on = h('input', {type: 'checkbox', id: uid('f'), class: 'switch'});
  on.checked = !!saved?.enabled;
  const text = (v: string | undefined, o: Record<string, string> = {}) => {
    const i = h('input', {type: 'text', autocomplete: 'off', ...o});
    i.value = v ?? '';
    return i;
  };
  const link = text(saved?.showChatUrl, {inputmode: 'url', placeholder: 'https://…/api/show/…/ping?k=…'});
  const from = text(saved?.from ?? '09:00', {type: 'time'}),
    to = text(saved?.to ?? '21:00', {type: 'time'});
  const zone = h(
    'select',
    {'aria-label': 'Time zone for ping hours'},
    zoneOptions(saved?.timezone ?? 'America/New_York').map(z => h('option', {value: z.value}, z.label)),
  ) as HTMLSelectElement;
  zone.value = saved?.timezone ?? 'America/New_York';
  const hoursErr = h('p', {class: 'field-err', hidden: true});
  form.bind('ping.from', hoursErr, from);
  form.bind('ping.to', hoursErr, to);
  const button = h('button', {class: 'primary', type: 'submit'}, 'Save ping');
  const el = h(
    'form',
    {class: 'card site-card', novalidate: true, 'aria-labelledby': 'site-ping'},
    h('h2', {id: 'site-ping'}, 'Ping me now'),
    h(
      'p',
      {class: 'muted'},
      'Adds "Ping me now" to Ask about this piece. The question goes to your phone through Art Show Chat and always to your email too. At most 2 a day from one visitor and 20 a day in all. Visitors are told you may not reply right away.',
    ),
    h('div', {class: 'switch-row'}, on, h('label', {for: on.id}, 'Ping is on')),
    form.field('Site ping link (Art Show Chat → Profile → Site pings)', link, 'ping.showChatUrl'),
    h('p', {class: 'label-like'}, 'Hours you can be pinged'),
    h('div', {class: 'row'}, from, h('span', null, 'to'), to, zone),
    hoursErr,
    form.general,
    h('div', {class: 'row'}, button, form.status),
  );
  el.addEventListener('submit', async ev => {
    ev.preventDefault();
    form.clear();
    const url = link.value.trim();
    if (on.checked && !url) {
      form.show(
        {'ping.showChatUrl': 'Paste the link from Art Show Chat first.'},
        'Paste the link from Art Show Chat first.',
      );
      return;
    }
    if (url && !PING_LINK.test(url)) {
      form.show(
        {'ping.showChatUrl': 'That is not a site ping link from Art Show Chat.'},
        'That is not a site ping link from Art Show Chat.',
      );
      return;
    }
    const next = current();
    next.ping = {
      enabled: on.checked,
      ...(url ? {showChatUrl: url} : {}),
      from: from.value || '09:00',
      to: to.value || '21:00',
      timezone: zone.value || 'America/New_York',
    };
    button.setAttribute('disabled', '');
    await persist(form, next);
    button.removeAttribute('disabled');
  });
  return el;
}

// ---- Pages
interface Draft extends Section {
  headingEl: HTMLTextAreaElement;
  bodyEl: HTMLTextAreaElement;
  headingErr: HTMLElement;
  bodyErr: HTMLElement;
}

function pageCard(
  key: PageKey,
  label: string,
  page: Page | undefined,
  persist: Persist,
  current: () => Site,
  /** A page that is off the site until saved starts from this draft (D-175). */
  draft?: Page,
): HTMLElement {
  const form = makeForm();
  const isDraft = !page && !!draft;
  const shown = page ?? draft;
  const title = h('input', {type: 'text', autocomplete: 'off'});
  title.value = shown?.title ?? '';
  const lede = textarea(shown?.lede ?? '', 3);
  let drafts: Draft[] = [];
  const list = h('div', {class: 'sections'});

  const makeDraft = (s: Section): Draft => {
    const headingEl = textarea(s.heading ?? '', 1);
    const bodyEl = textarea(s.body ?? '', 3);
    return {
      ...s,
      headingEl,
      bodyEl,
      headingErr: h('p', {class: 'field-err', hidden: true}),
      bodyErr: h('p', {class: 'field-err', hidden: true}),
    };
  };
  const drawList = () => {
    list.replaceChildren(
      ...drafts.map((d, i) => {
        const hid = uid('h');
        const bid = uid('b');
        d.headingEl.id = hid;
        d.bodyEl.id = bid;
        return h(
          'div',
          {class: 'section-edit'},
          h('p', {class: 'section-no'}, `Section ${i + 1}`, d.place ? h('span', {class: 'chip'}, 'has a photo') : null),
          h('label', {for: hid}, 'Heading'),
          d.headingEl,
          d.headingErr,
          h('label', {for: bid}, 'Text'),
          d.bodyEl,
          d.bodyErr,
          h(
            'button',
            {
              type: 'button',
              class: 'small danger',
              onclick: async () => {
                if (
                  !(await confirmDialog(
                    `Remove section ${i + 1}? It is gone once you save this page.`,
                    'Remove',
                    'Keep it',
                  ))
                )
                  return;
                drafts = drafts.filter(x => x !== d);
                drawList();
              },
            },
            `Remove section ${i + 1}`,
          ),
        );
      }),
    );
  };
  drafts = (shown?.sections ?? []).map(makeDraft);
  drawList();

  const newHeading = textarea('', 1);
  const newBody = textarea('', 3);
  const nh = uid('h'),
    nb = uid('b');
  newHeading.id = nh;
  newBody.id = nb;
  const addBox = h(
    'details',
    {class: 'add-section'},
    h('summary', null, 'Add a section'),
    h('label', {for: nh}, 'Heading'),
    newHeading,
    h('label', {for: nb}, 'Text'),
    newBody,
    h(
      'button',
      {
        type: 'button',
        onclick: () => {
          if (!newHeading.value.trim() && !newBody.value.trim()) return;
          drafts.push(makeDraft({heading: newHeading.value.trim(), body: newBody.value.trim()}));
          newHeading.value = newBody.value = '';
          drawList();
        },
      },
      'Add to the page',
    ),
  );
  addBox.addEventListener('toggle', () => [newHeading, newBody].forEach(autosize));

  const button = h('button', {class: 'primary', type: 'submit'}, `Save ${label}`);
  const el = h(
    'details',
    {class: 'card site-card page-card', id: `page-${key}`},
    h(
      'summary',
      null,
      h('span', null, label),
      h(
        'small',
        {class: 'muted count'},
        isDraft
          ? 'Draft, not on your site'
          : `${page?.sections?.length ?? 0} section${page?.sections?.length === 1 ? '' : 's'}`,
      ),
    ),
    h(
      'form',
      {novalidate: true},
      isDraft
        ? h(
            'p',
            {class: 'muted draft-note'},
            LEGAL_PAGES.includes(key)
              ? 'A draft to start from, not legal advice. Read it, change anything that isn’t true for you, then save. Nothing shows on your site until you do.'
              : 'A draft. Edit it, then save. Nothing shows on your site until you do.',
          )
        : null,
      form.field('Page title', title, `pages.${key}.title`),
      form.field('Opening line', lede, `pages.${key}.lede`),
      list,
      addBox,
      form.general,
      h('div', {class: 'row'}, button, form.status),
    ),
  );
  el.addEventListener('toggle', () => {
    if (el.open) el.querySelectorAll('textarea').forEach(autosize);
  });
  el.querySelector('form')!.addEventListener('submit', async ev => {
    ev.preventDefault();
    form.clear();
    const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
    const kept = drafts.filter(d => oneLine(d.headingEl.value) || d.bodyEl.value.trim() || d.key || d.place);
    kept.forEach((d, j) => {
      form.bind(`pages.${key}.sections.${j}.heading`, d.headingErr, d.headingEl);
      form.bind(`pages.${key}.sections.${j}.body`, d.bodyErr, d.bodyEl);
    });
    const sections: Section[] = kept.map(d =>
      compact({key: d.key, place: d.place, heading: oneLine(d.headingEl.value), body: d.bodyEl.value.trim()}),
    );
    const next = current();
    const out: Page = {
      ...compact({title: title.value.trim(), lede: lede.value.trim()}),
      ...(sections.length ? {sections} : {}),
    };
    const pages = {...next.pages};
    if (Object.keys(out).length) pages[key] = out;
    else delete pages[key];
    if (Object.keys(pages).length) next.pages = pages;
    else delete next.pages;
    button.setAttribute('disabled', '');
    const ok = await persist(form, next);
    button.removeAttribute('disabled');
    if (ok) {
      drafts = drafts.filter(d => kept.includes(d));
      drawList();
    }
  });
  return el;
}

// ---- Photos
const titleOf = (a: Artwork) => a.title || 'Untitled';

function photosCard(
  st: State,
  persist: Persist,
  current: () => Site,
  getArtworks: () => Artwork[],
  setArtworks: (a: Artwork[]) => void,
): HTMLElement {
  const form = makeForm();
  const byId = () => new Map(getArtworks().map(a => [a.id, a] as const));
  const rows = h('div', {class: 'places'});

  const drawRows = () => {
    const photos = st.settings.meta.site?.photos ?? {};
    const art = byId();
    rows.replaceChildren(
      ...PLACES.map(p => {
        const ids = photos[p.place] ?? [];
        const hidden = ids.filter(id => art.get(id) && !art.get(id)!.public).length;
        return h(
          'div',
          {class: 'place', role: 'group', 'aria-label': p.label},
          h(
            'div',
            {class: 'place-head'},
            h('strong', null, p.label),
            p.multi ? h('span', {class: 'chip'}, 'several') : null,
          ),
          h(
            'div',
            {class: 'thumbs'},
            ids.length
              ? ids.map(id => {
                  const a = art.get(id);
                  return h(
                    'div',
                    {class: 'site-thumb'},
                    a?.primaryFileId
                      ? picture({id: a.primaryFileId, meta: {}}, 480, {ratio: '1 / 1', cover: true, alt: titleOf(a)})
                      : picture(null, 480, {ratio: '1 / 1'}),
                  );
                })
              : [h('span', {class: 'muted'}, 'No photo chosen')],
          ),
          hidden ? h('p', {class: 'muted'}, `${hidden} not public, so not shown.`) : null,
          h(
            'button',
            {type: 'button', class: 'small', onclick: () => choose(p), 'aria-label': `Change ${p.label}`},
            'Change',
          ),
        );
      }),
    );
  };

  async function choose(p: PlaceInfo) {
    const photos = st.settings.meta.site?.photos ?? {};
    const picked = await pickPhotos(p, photos[p.place] ?? [], getArtworks());
    if (!picked) return;
    // a photo shows only while it is public: publish what is not, after asking
    const art = byId();
    const toPublish = picked.map(id => art.get(id)).filter((a): a is Artwork => !!a && !a.public);
    if (toPublish.length) {
      const sure = await confirmDialog(
        toPublish.length === 1
          ? 'This photo will be shown on your site.'
          : `These ${toPublish.length} photos will be shown on your site.`,
        'Show on my site',
        'Cancel',
      );
      if (!sure) return;
    }
    const keep: string[] = [];
    const failed: string[] = [];
    const updated = [...getArtworks()];
    for (const id of picked) {
      const a = art.get(id);
      if (a && !a.public) {
        try {
          const done = await publishWork(a.id, a.version);
          const i = updated.findIndex(x => x.id === a.id);
          if (i >= 0) updated[i] = {...a, ...done, public: true};
        } catch (e) {
          failed.push(`${titleOf(a)}: ${plainError(e, 'it could not be made public')}`);
          continue;
        }
      }
      keep.push(id);
    }
    setArtworks(updated);
    const next = current();
    const all = {...next.photos};
    if (keep.length) all[p.place] = keep;
    else delete all[p.place];
    if (Object.keys(all).length) next.photos = all;
    else delete next.photos;
    const ok = await persist(form, next);
    if (failed.length) {
      form.general.textContent = `Not added: ${failed.join('; ')}`;
      form.general.hidden = false;
    }
    if (ok) drawRows();
  }

  drawRows();
  return h('section', {class: 'card site-card', 'aria-label': 'Photos'}, rows, form.general, form.status);
}
