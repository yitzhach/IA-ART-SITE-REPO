# Changelog

## Unreleased

- Booth display, for fair wifi: every picture is fetched once the first piece is on screen, so no slide waits on the
  network; the 20-minute reload happens only after the page answered a check (never the browser's offline page on the
  iPad); an idle Ask sheet is closed instead of reloading (`StudioSheet.close`); while offline the Ask buttons step
  back, and the QR codes keep working on visitors' own phones.
- Booth display in Spanish for Miami: `?lang=es` (an **Español / English** switch in its header) says the display's
  own words in Spanish, sets `<html lang="es">`, and asks the tap-to-ask questions in Spanish, so the assistant
  answers in Spanish; titles, media and the pieces' own pages stay as the studio wrote them, and the English dates are
  left out rather than half-translated.
- **Pieces like this** under each piece (`worker/site/related.ts`): up to four other works on the same uneven wall as
  Works, closest first by collection, shared colours (from the stored palettes), shared tags, the same medium and a
  similar size, available pieces ahead of sold ones; a work that shares nothing is left out. By code, no model call.
- Questions for the assistant on every piece: under the buttons, "Ask the studio assistant" with four questions
  ("How was it made?", "Could you make one in another size?" or "…one like it?" when sold, "What wall or room suits
  it?", "How do I care for it?"). A tap opens the chat about that piece and asks the question at once (`data-q`,
  `ask.js`); without scripts each links to `/ask`. The booth display shows them as buttons under **Ask about this
  piece**, so a visitor at the iPad taps instead of typing; on a phone-sized screen the display leaves them and the QR
  code out so the picture keeps its room. The stylesheet is 16,123 bytes of its 16,384.
- Faster first paint: the saved light / dark choice is applied by a one-line inline script (allowed by its hash in the
  CSP, `worker/site/boot.ts`) instead of `/site/theme.js` in the head, which blocked the first paint for a round trip
  (Lighthouse counted 300 ms on a phone; first paint on a piece page is now 0.76 s in the local check). The switch itself (`theme.js`) now
  loads deferred with the other scripts. The local copy the checks run against (`tests/site/serve.mjs`) now gzips
  HTML, CSS and JS for a browser that accepts it, as Cloudflare's edge does for visitors: the checks were measuring
  pages about four times the size visitors download, which put the piece page's LCP right at its 2.0 s limit
  (1.95 or 2.1 s from run to run; now about 1.65–1.8 s).
- Search as a visitor talks (`worker/site/search.ts`): "something blue under $5,000", "large sculptural", "small
  available works in gold". By code, no model call: a price ceiling, floor or range ("under 5k", "$2,000 to $4,000",
  "affordable" is the lower third of the prices), size words by the longest side (small ≤ 24 in, large ≥ 48 in, huge
  ≥ 72 in), available or sold, and colour words by family from each piece's stored palette ("blue" finds navy and
  teal); the rest are words in the title, collection, medium, tags and blurb, plurals too. When nothing matches every
  word, the works matching the most come back as "the closest". `/ask?q=` shows what it understood ("Looking for:
  blue · under $5,000"); the sheet's search (when the chat is resting) asks the new `GET /ask/search?q=` and falls back
  to the plain word search. `/ask` now links `ask.css`, so its search form is styled instead of a bare browser input.
- See it in person: while a show is on, or opens within 30 days, home says so right under the name ("See it in
  person · Red Dot Miami 2026 · dates · venue · booth", linking the show's page), and each piece the show brought adds
  an **On view** line to its facts with the show, booth and dates. The dates are written out, so a page the edge
  still keeps for a few hours after the show never reads as wrong. The stylesheet is 15.97 KB of its 16 KB.
- Booth display for Red Dot Miami: `/kiosk` shows, full screen and one at a time, the works of the show that is on now
  (or opens within three days), else the available works; `/shows/{slug}/kiosk` names the show. Each piece at its true
  shape with its number, title, size, medium, year, price or a red sold dot, a QR code to its own page ("Scan to take it
  with you": see it on your wall, ask, hold it) and **Ask about this piece**, which opens the assistant about that
  piece. The loop ends on a **Follow** card (a QR code to `/follow`: new work by email before the site), so a
  visitor who isn't buying today still leaves on the list. A new piece every 12 s (a 0.8 s fade; still under reduced motion), swipe, arrows or buttons to move, Pause;
  the screen is kept awake; after two minutes untouched it goes back to playing, and every 20 minutes untouched it
  reloads so a sale shows. On the shared screen each chat starts new and can't be kept, so one visitor never sees
  another's questions. Never cached or indexed; no header or footer; runs from the home screen. Studio → Shows links
  each published show's display. Tests: `tests/site/kiosk.test.ts`.
- Shows (Art-Talk-Back D-182): `/shows` lists every show with a published page, coming up first, and
  `/shows/{slug}` gives each one its own page with the dates, venue, city and booth, the booth photos, the works shown,
  and `ExhibitionEvent` and breadcrumb markup. Titles and descriptions name the show and the city. The menu shows a
  Shows link only once a page is published; the sitemap and llms.txt list the pages. Studio → **Shows** adds a show,
  edits its details, puts its page on the site or takes it off, sets the address and words, adds booth photos (new
  uploads or chosen from existing photos) and the works shown. The photo picker moved to
  `src/components/pick-photos.ts` so Site and Shows share it. Tests: `tests/site/shows.test.ts`, `tests/shows.test.ts`.

- Search and AI readiness (Art-Talk-Back D-181): every public page carries one `WebSite` and one `Person` (the
  artist, `@id` `{origin}/#artist`) that a piece's `creator`, About's new `ProfilePage`, Commissions' new `Service` and
  later a show's data all point at (`worker/site/schema.ts`); a `BreadcrumbList` on every listed page; Works as a
  `CollectionPage` with an `ItemList` of its pieces. A piece's `VisualArtwork` gains an `@id`, every picture as an
  `ImageObject` with its alt text as caption and true size, `keywords` (its tags), `genre` (its collection) and unit
  codes; the page says "Artist" in its facts and links its collection. Descriptions say what and who first ("Strata by
  Isaac Anderson, cement, plaster, 36 × 24 in. …") and end on a whole word. Home's title is the name and what the artist
  makes, from the studio's description. Previews give the picture's size and alt text and a Twitter title. The
  sitemap lists each piece's pictures; `/llms.txt` gives each piece's first words and links the new `/llms-full.txt`
  (every page's words, the saved answers, every piece with its facts). `robots.txt` also names DuckAssistBot,
  MistralAI-User and Meta-ExternalFetcher. New setting `SITE_ORIGIN` for the domain move: when set, canonical links,
  previews, data, the sitemap and llms files name it and every other host (workers.dev) answers `noindex`.
- "Gallery wall, lighter" (Art-Talk-Back D-180): the public site's new look, chosen by Isaac from three trials. Words,
  section order and data are unchanged. Home opens on a full-width photo with the header on it and the studio name
  across its foot; with two or more hero photos they cross-fade slowly (CSS only, still under reduced motion or with
  scripts off). Below: the description as a large italic statement, collections at three sizes, available works on
  an uneven column wall, "The work, closely" as rows with the picture to the screen edge, the three rooms in one row
  sized by their shape, "Seen in" as one line, and a dark closing band that runs into a new dark footer. Works uses
  the same wall, every piece at its true shape. A piece page keeps its cover uncropped beside a ruled list of facts
  and moves previous / next into a dark "More works" band. The design system is written down in `docs/DESIGN.md`;
  the stylesheet limit is now 16 KB (15.8 KB).
- Final pass, card H (Art-Talk-Back D-178): Workers Logs on for `studio-site` (every request, kept by Cloudflare for a
  few days), so a failure on the public site has a record to read.
- Final pass, card G (D-177): visitor numbers. A person's view of a piece page counts once (bots, link previews,
  prefetches and scripted browsers left out by agent); Ask, the wall tool and Add to inquiry send a count through
  `POST /count`, which passes on no cookie, visitor key or address. Studio → Site shows a **Visitors** card: the last
  30 days' totals and the pieces seen most. The privacy draft now says the `sv` cookie serves more than the
  assistant, that a scrambled internet address is kept with questions and inquiries, and that counts are kept. The
  live smoke checks `/count` with a robot's agent, so it never adds to the numbers.
- Final pass, card E (D-176): `robots.txt` welcomes the search and answer crawlers of OpenAI, Anthropic, Perplexity,
  Google, Apple and Microsoft by name, with everyone's rules; `/llms.txt` says who the artist is, what is for sale,
  the main pages and how to ask, from public things only (never the phone); About carries the artist as a `Person`
  with `sameAs` from a new **Links** box in Site → Contact (one a line, saved as https). The live smoke checks all
  three. A piece page now asks whether checkout is open only after it has loaded: that request was found as the
  picture painted and made CI's largest-paint reading one round trip late (2.10 s against 2.0 s) about half the time.
- Final pass, card F (D-175): `/privacy` and `/terms`, the artist's own words from Site → Pages, shown and linked
  from the footer and sitemap only once saved. Site → Pages starts each as a draft: privacy says only what the
  platform keeps (the `sv` cookie for a year, assistant chats, inquiries, holds, follows, orders; kept until someone
  asks), terms takes the saved return terms, shipping and deposit answers and the Venmo/Zelle hold. The drafts say
  once that they are a starting point, not legal advice.
- Final pass, card D: each piece says its colours in words on its page ("Colors: rust, deep blue and cream") and as
  `color` in its `VisualArtwork` data, from the stored palette: the nearest of 38 named colours in CIE Lab, the top
  three by share, by code (no model call). Piece pages also preload the price's Bodoni 500 face, so it no longer arrives late.
- Final pass, card C: `/trade`, "For designers and architects": the page's own words from Site → Pages, then the
  trade, commission, installation and shipping answers. Off the site, the footer and the sitemap until Isaac saves it
  (Site → Pages starts it as a draft). Each piece links a **spec sheet** (`/works/{slug}/spec`): one page to print with
  the picture, title, size in both units, medium, year, price or "Price on request", email and address; no phone.
- Final pass, card B: `/questions`, the answers saved under Site → Assistant → Answers, each under a plain question,
  with `FAQPage` data. In the footer and the sitemap only while at least one answer is saved; none saved: 404.
- Final pass, before Isaac's test (D-171, D-172): a **Listen** button on each assistant answer in the Ask sheet reads
  it aloud with the browser's own voice (speech synthesis; only on a tap, one answer at a time, stops when the sheet
  closes or the view changes; no button where the browser has no voice). The footer of every public page shows the
  deploy: `Version 2026-11-13 06:32 PST · 8ad56c05` (upload time in the studio's time zone, then the start of the
  Worker version id as Cloudflare's Deployments list shows it), from the `version_metadata` binding; left out in
  tests and local runs.
- Stage 6, collectors (D-163…D-168): `/c/{token}`, a collector's private page (works they own with certificates,
  care notes, their commission on the five-stage line, first look with Add to cart when checkout is on);
  `/c/{token}/certificate/{number}`, a certificate laid out to print; `/follow` (footer link) and `/follow/{show}` (a
  show's QR code) with an emailed code; `/f/{token}`, a follower's page with Stop following. Studio: Collectors
  (add a collector, their link, invite, works they own, commissions, care notes, followers, first-look email, show QR
  codes) and a Collectors card on each work (Sold to, First look). The cart shows first-look pieces kept by the
  collector page. Smoke: the follow page and a made-up collector link.
- Stage 5, see it on your wall (D-157…D-160): "See it on your wall" on every piece with a size and a picture. On an
  iPhone or iPad, a live camera view at true size (a USDZ made in the browser from AR-WALLE's builder, pinch locked);
  on any device, a photo of the wall (stays in the browser) sized from two taps on something of known length (dm-t1's
  calibration), the piece dragged into place and saved as a picture. Its code (`/site/wall.js`, `wall-core.js`,
  `wall.css`) loads on the tap. Checks: size within 2% on test photos, drag frames at a 4× slower CPU, the model's
  size in meters.
- Stage 4, shipping and the cart (D-146…D-154): piece pages say how each piece ships and offer Add to cart (any piece
  with a tier that isn't a quote); `/cart` keeps the cart in the browser, asks for a ZIP when a large piece needs an
  estimate, shows the studio's offer and suggestions, and sends the shipping it showed (a change is caught, not
  charged). `/buy/{slug}` now adds to the cart. Studio: Site → Shipping (prices, the offer, UPS rates) and Shipping
  tiers (accept the size's suggestions); a Shipping section on each work; Orders list every piece of a cart.
- Stage 4 (buying, D-144): a Buy button on priced, available small pieces when the studio's checkout is on; `/buy/{slug}`
  (card on Square's page, or Venmo / Zelle with name, email and address); `/thanks/{id}` (the buyer's own order, waits
  for Square's confirmation); the owner's Orders screen (Mark paid, Add tracking, More time, Cancel) and Site →
  Checkout settings.
- Leads: a visitor's own pictures showed "Couldn't load" (they have no WebP sizes, so the 480 px link was a 404). The
  picture loader now falls back to the original file.
- The Ask sheet's thank-you after a lead or hold starts with a capital ("Thank you. The artist will reply…") while the
  studio has no artist name yet.
- Site 3.0 stage 3 (cards D and F): an Ask button in every page's header and "Ask about this piece" / "Hold for 48
  hours" on a piece open a bottom sheet (loaded on a tap, `/site/ask.js`): the assistant's greeting and questions, answers
  with up to six cards (Add to inquiry), "Open these as a page" (`/p/{token}`, noindex), Ask Isaac / Send to Isaac leads,
  hold requests, Keep this chat (email code), and plain search when the chat is off or capped. `/ask` works without
  scripts (search form). `/inquiry` is the list like a cart (note, Email form with up to 5 pictures, Download as PDF, PNG or
  JPEG). Text / Call / Email everywhere open one contact sheet; the phone number is never whole in any page (two reversed
  halves assembled on a tap; `/contact` without scripts asks one question first). The Worker sets the `sv` visitor cookie
  and the `x-visitor-key` / studio / address headers for `/v1`, `/ask/chat` and `/assistant/visitor`. Tests:
  `tests/site/worker-visitor.test.ts`, `tests/site/visitor-pages.test.ts`, new checks in `npm run test:site`.
- Site 3.0 stage 3 (card E): a Leads screen at `/studio/leads` (newest first, Open or All; a lead's page with tap to
  email / text / call, the pieces, their note and pictures, and the chat it came from; Approve hold (48 hours),
  Decline and Done, each after a plain-words confirm and sent with `If-Match`), a count of new leads on the
  navigation item, and a Site screen section "Assistant" (name, greeting, three questions, reply time, monthly
  budget, on/off, the answers by topic, this month's spend). On start the app fills the assistant's starting words
  once if the studio has none (D-139; never overwrites). The import's words step now treats a site that holds only
  the assistant as having no profile yet. Tests: `tests/leads.test.ts`, `tests/assistant-defaults.test.ts`.
- Works page no longer jumps while fonts load (CI measured layout shift 0.22, Lighthouse performance 88): the
  filter rows stay on one line (they scroll sideways if a studio has many collections), and the layout preloads
  the header's Archivo 600 and Plex Mono as well.
- Site 3.0 stage 2: the public site (D-116…D-123). The Worker now serves `/`, `/works`, `/works/{slug}`,
  `/commissions`, `/process`, `/about`, `/sitemap.xml`, `/robots.txt` and 301s for the old site's addresses, from
  studio-api's public routes for the studio in `STUDIO_SLUG` (staging: Isaac's). Plain TypeScript templates
  (`worker/site/`), the "Plaster" template in one file (`plaster.ts`: palette, self-hosted fonts in `public/fonts/`,
  both themes), pages readable with scripts off; three small scripts (`public/site/theme.js`, `lightbox.js`,
  `inquiry.js`: "several pieces, one inquiry"). Text / Email / Call are `sms:` / `mailto:` / `tel:` links with the
  piece written in. Edge cache keyed on the catalogue version. Tests in `tests/site/` (fake studio-api), pictures
  (`tests/site/shots.mjs`) and the gate's checks (`npm run test:site`: scripts off, no sideways scroll, budgets,
  Lighthouse mobile ≥ 95), run by CI.
- Site 3.0 stage 2 (card F): a Site screen at `/studio/site` (site name with Copy, contact details and call hours,
  time zone, the words of Home / Commissions / Process / About, and a photo picker per place that publishes a chosen
  draft after asking); an import step "words and photos" (`src/import/site.ts`) that runs once after the photos,
  marks site photos `kind: site_photo`, builds `settings.meta.site` from the old site's words and places, publishes
  the placed photos and sets the time zone to Pacific; site photos get their own chip on Works and stay out of the
  default list. The import's record keeps `siteImport.siteStep`.
- CI: if Ubuntu's mirrors can't be reached, Playwright installs Chromium without system packages.
- Stage 1 scaffold: `studio-site` Worker (`/studio` SPA, `/v1/*` to studio-api, `/assistant/*` to studio-assistant,
  `/` to `/studio` (stage 2: `/` is the public site), CSP and security headers), email-code and password sign-in, router, API client, UI helpers,
  placeholder screens, CI and tests.
- Owner screens: Works grid with filters and drafts banner, Add a work (photos, progress, assistant draft), a work
  (edit, reorder photos, approve/unpublish, redo draft, delete with undo), Review drafts. Signed picture links
  (`pictures.ts`), draft polling, shared form fields, contrast test, `npm run test:screens` (Playwright, both themes)
  and its CI step. `post()` in `api.ts` takes an optional `If-Match` version.
- Review fixes: the Worker runs first for `/studio` (security headers on the SPA HTML), CSP allows WebAssembly,
  the router starts when the app opens signed out, safer retries in Add / Review / the work screen, archived works
  are not drafts, malformed URLs are "not found", and a new cover gets its own palette.
