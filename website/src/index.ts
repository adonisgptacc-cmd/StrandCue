import {
  storeSignup,
  validateSignup,
  type SignupFields,
  type WaitlistDatabase,
} from './waitlist.ts';
import { redirectTo, renderWaitlistPage, ALLOWED_METHODS } from './waitlist-pages.ts';

export type WorkerEnv = {
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
  readonly WAITLIST: WaitlistDatabase;
};

export type WaitlistDependencies = {
  readonly now: () => number;
  readonly log: (message: string) => void;
};

export const defaultDependencies: WaitlistDependencies = {
  now: () => Date.now(),
  log: message => console.log(message),
};

/**
 * The only origins a signup may come from.
 *
 * A browser sends an `Origin` header on a form POST, but under a referrer
 * policy of `no-referrer` it cannot serialise the origin and sends the
 * literal string `null` instead. An absent `Origin` header is therefore not
 * something a browser produces on a POST, and a request without one is
 * refused; a `null` origin is a separate case, handled below.
 */
const PRODUCTION_ORIGINS: ReadonlySet<string> = new Set(['https://strandcue.co.za']);

/**
 * The origin a browser sends when it cannot serialise the real one: the
 * literal string `null`, which is not the same thing as an absent header.
 */
const NULL_ORIGIN = 'null';

/**
 * The origins a local development server may post from. They are accepted
 * only when the request itself was served from a localhost address, so a page
 * running on a local port can never write a row on the live site for an
 * address whose owner never consented.
 */
const LOCAL_ORIGINS: ReadonlySet<string> = new Set([
  'http://localhost:8787',
  'http://127.0.0.1:8787',
]);

const LOCAL_HOSTNAMES: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);

function isAllowedOrigin(origin: string, requestUrl: URL): boolean {
  if (PRODUCTION_ORIGINS.has(origin)) {
    return true;
  }
  return LOCAL_ORIGINS.has(origin) && LOCAL_HOSTNAMES.has(requestUrl.hostname);
}

/**
 * Whether the browser's own fetch metadata proves that a request carrying
 * `Origin: null` was initiated by this site's own page.
 *
 * `Sec-Fetch-Site` and `Sec-Fetch-Mode` are forbidden header names: no
 * script, form, iframe or redirect running in a browser can set them, and
 * the browser derives `Sec-Fetch-Site` from the real relationship between the
 * initiator's URL and the request URL. A request initiated by any other site
 * — including one from a sandboxed iframe on another site — therefore always
 * carries `cross-site` or `same-site`, never `same-origin`. Only a
 * navigation initiated by this site's own page produces `same-origin` and
 * `navigate` together.
 *
 * This is a CSRF control, not an authentication control: it exists to stop a
 * malicious page in a visitor's browser, which is the threat the origin gate
 * exists for. A non-browser client could forge both headers, but such a
 * client could equally send `Origin: https://strandcue.co.za`, which the
 * gate has always accepted, so this is not a new exposure.
 */
function isSameOriginNavigation(request: Request): boolean {
  return request.headers.get('Sec-Fetch-Site') === 'same-origin'
    && request.headers.get('Sec-Fetch-Mode') === 'navigate';
}

/**
 * The origin gate. An allowed origin is accepted outright. A request with no
 * `Origin` header is refused: a browser always sends one on a POST. An
 * origin that is present but wrong is refused and is never rescued by the
 * fetch metadata. Only the literal `null` origin — the value a browser sends
 * when it cannot serialise the real one — may be admitted, and only when the
 * browser itself states that the request was a same-origin navigation.
 */
function isAcceptedOrigin(request: Request, requestUrl: URL): boolean {
  const origin = request.headers.get('Origin');
  if (origin === null) {
    return false;
  }
  if (isAllowedOrigin(origin, requestUrl)) {
    return true;
  }
  return origin === NULL_ORIGIN && isSameOriginNavigation(request);
}

const MAX_BODY_LENGTH = 4096;

async function readFormBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const bytes = new Uint8Array(MAX_BODY_LENGTH);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return new TextDecoder().decode(bytes.subarray(0, length));
      if (value.byteLength > bytes.length - length) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

function normalisePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

function parseFields(body: string): SignupFields {
  const params = new URLSearchParams(body);
  return {
    email: params.get('email'),
    source: params.get('source'),
    consentEmail: params.get('consent_email'),
    company: params.get('company'),
  };
}

async function handleSignup(
  request: Request,
  env: WorkerEnv,
  dependencies: WaitlistDependencies,
  requestUrl: URL,
): Promise<Response> {
  if (!isAcceptedOrigin(request, requestUrl)) {
    return renderWaitlistPage('forbidden');
  }
  const contentType = request.headers.get('Content-Type') ?? '';
  if (contentType.split(';', 1)[0]?.trim().toLowerCase() !== 'application/x-www-form-urlencoded') {
    return renderWaitlistPage('content_type');
  }
  const declaredLength = Number(request.headers.get('Content-Length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_LENGTH) {
    return renderWaitlistPage('too_large');
  }
  const body = await readFormBody(request);
  if (body === null) {
    return renderWaitlistPage('too_large');
  }
  const fields = parseFields(body);
  // A filled honeypot is a bot. It gets the ordinary success answer and
  // nothing is stored, so the bot learns nothing from the response.
  if ((fields.company ?? '').trim() !== '') {
    return redirectTo('/waitlist/thanks');
  }
  const validation = validateSignup(fields);
  if (!validation.ok) {
    return renderWaitlistPage(validation.failure);
  }
  const timestamp = new Date(dependencies.now()).toISOString();
  try {
    await storeSignup(env.WAITLIST, {
      email: validation.email,
      source: validation.source,
      consentedAt: timestamp,
      createdAt: timestamp,
    });
  } catch {
    dependencies.log('waitlist_signup_failed');
    return renderWaitlistPage('server_error');
  }
  return redirectTo('/waitlist/thanks');
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  dependencies: WaitlistDependencies = defaultDependencies,
): Promise<Response> {
  const requestUrl = new URL(request.url);
  const path = normalisePath(requestUrl.pathname);
  if (path === '/waitlist') {
    if (request.method === 'GET' || request.method === 'HEAD') {
      return redirectTo('/#waitlist');
    }
    if (request.method !== 'POST') {
      return renderWaitlistPage('method', ALLOWED_METHODS['/waitlist']);
    }
    return handleSignup(request, env, dependencies, requestUrl);
  }
  if (path === '/waitlist/thanks') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return renderWaitlistPage('method', ALLOWED_METHODS['/waitlist/thanks']);
    }
    return renderWaitlistPage('thanks');
  }
  return env.ASSETS.fetch(request);
}

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env, defaultDependencies);
  },
};
