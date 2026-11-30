// The public site's addresses. Each page is one file in pages/.
import type {Render} from './page';
import {render as home} from './pages/home';
import {render as works} from './pages/works';
import {render as piece} from './pages/piece';
import {render as commissions} from './pages/commissions';
import {render as process} from './pages/process';
import {render as about} from './pages/about';
import {render as questions} from './pages/questions';
import {render as trade} from './pages/trade';
import {spec} from './pages/spec';
import {privacy, terms} from './pages/legal';
import {render as ask} from './pages/ask';
import {render as inquiry} from './pages/inquiry';
import {render as contact} from './pages/contact';
import {render as made} from './pages/made';
import {render as buy} from './pages/buy';
import {render as thanks} from './pages/thanks';
import {render as cart} from './pages/cart';
import {certificate, render as collector} from './pages/collector';
import {follower, render as follow, show as followShow} from './pages/follow';
import {render as shows, show as showPage} from './pages/shows';
import {forShow as showKiosk, render as kiosk} from './pages/kiosk';

/** `dynamic` pages answer from the request (a query, a token) and are never kept by the edge cache. */
const ROUTES: [RegExp, Render, boolean?][] = [
  [/^\/$/, home],
  [/^\/works$/, works],
  [/^\/works\/(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*)$/, piece],
  [/^\/works\/(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*)\/spec$/, spec],
  [/^\/commissions$/, commissions],
  [/^\/process$/, process],
  [/^\/about$/, about],
  [/^\/shows$/, shows],
  [/^\/shows\/(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*)$/, showPage],
  // The booth display: answered fresh each time, so a sale or a new show is on the screen at the next reload.
  [/^\/kiosk$/, kiosk, true],
  [/^\/shows\/(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*)\/kiosk$/, showKiosk, true],
  [/^\/questions$/, questions],
  [/^\/trade$/, trade],
  [/^\/privacy$/, privacy],
  [/^\/terms$/, terms],
  [/^\/ask$/, ask, true],
  [/^\/inquiry$/, inquiry],
  [/^\/contact$/, contact, true],
  [/^\/p\/(?<token>[A-Za-z0-9_-]{6,80})$/, made, true],
  [/^\/cart$/, cart, true],
  [/^\/buy\/(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*)$/, buy, true],
  [/^\/thanks\/(?<id>[0-9A-HJKMNP-TV-Z]{26})$/, thanks, true],
  // Collectors and followers (stage 6): private links, never cached or indexed.
  [/^\/c\/(?<token>[A-Za-z0-9_-]{16,80})$/, collector, true],
  [/^\/c\/(?<token>[A-Za-z0-9_-]{16,80})\/certificate\/(?<number>[A-Z]{1,4}-\d{3,4}-[0-9A-Z]{6})$/, certificate, true],
  [/^\/f\/(?<token>[A-Za-z0-9_-]{16,80})$/, follower, true],
  [/^\/follow$/, follow, true],
  [/^\/follow\/(?<id>[0-9A-HJKMNP-TV-Z]{26})$/, followShow, true],
];

export function match(path: string): {render: Render; params: Record<string, string>; dynamic: boolean} | null {
  const p = path.length > 1 ? path.replace(/\/+$/, '') : path;
  for (const [re, render, dynamic] of ROUTES) {
    const m = re.exec(p);
    if (m) return {render, params: {...m.groups}, dynamic: !!dynamic};
  }
  return null;
}
