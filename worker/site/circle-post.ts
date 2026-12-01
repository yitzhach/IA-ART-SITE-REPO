// The /circle form's two steps, with no scripts needed (IA-ART-SITE-REPO#18): `join` emails a six-digit code through
// studio-api's follow flow; `code` checks it and joins with the perks the person ticked (Art-Talk-Back D-184).
// Uses the visitor cookie like every other visitor call (worker/site/visitor.ts); answers the page's next state.
import type {CirclePerk, CircleState} from './pages/circle';
import {visitorKey} from './visitor';

const PERK_KEYS: CirclePerk[] = ['shows', 'previews', 'showings'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BODY = 8 * 1024;

const str = (f: FormData, k: string, max: number) => {
  const v = f.get(k);
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
};

export async function circlePost(
  request: Request,
  api: Fetcher,
  slug: string,
): Promise<{state: CircleState; key: ReturnType<typeof visitorKey>}> {
  const key = visitorKey(request);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY)
    return {state: {step: 'join', error: 'That was too much to send.'}, key};
  let f: FormData;
  try {
    f = await request.formData();
  } catch {
    return {state: {step: 'join', error: 'Please fill in the form again.'}, key};
  }
  const perks = f
    .getAll('perks')
    .filter((p): p is CirclePerk => typeof p === 'string' && PERK_KEYS.includes(p as CirclePerk));
  const s: CircleState = {
    step: 'join',
    name: str(f, 'name', 80),
    email: str(f, 'email', 200),
    phone: str(f, 'phone', 30),
    city: str(f, 'city', 80),
    perks: [...new Set(perks)],
  };
  const base = `https://studio-api/v1/public/studios/${encodeURIComponent(slug)}`;
  const call = async (path: string, body: unknown) => {
    const res = await api.fetch(base + path, {
      method: 'POST',
      headers: {'content-type': 'application/json', accept: 'application/json', 'x-visitor-key': key.key},
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let data: {path?: string; error?: {message?: string}} | null = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON */
    }
    return {ok: res.ok, data, message: data?.error?.message ?? 'Something went wrong. Please try again.'};
  };

  if (!s.name) return {state: {...s, error: 'Please add your name.'}, key};
  if (!EMAIL.test(s.email ?? '')) return {state: {...s, error: 'Please check your email address.'}, key};

  if (str(f, 'step', 10) === 'code') {
    const code = str(f, 'code', 10);
    if (!/^\d{6}$/.test(code)) return {state: {...s, step: 'code', error: 'The code is six digits.'}, key};
    const r = await call('/follow/verify', {
      email: s.email,
      code,
      circle: {
        name: s.name,
        ...(s.phone ? {phone: s.phone} : {}),
        ...(s.city ? {city: s.city} : {}),
        perks: s.perks,
        source: 'site',
      },
    });
    if (!r.ok) return {state: {...s, step: 'code', error: r.message}, key};
    return {state: {step: 'done', name: s.name, path: r.data?.path}, key};
  }

  const r = await call('/follow/email-code', {email: s.email, website: str(f, 'website', 200) || undefined});
  if (!r.ok) return {state: {...s, error: r.message}, key};
  return {state: {...s, step: 'code'}, key};
}
