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
 * The only origins a signup may come from. A browser always sends `Origin`
 * on a POST, so a request without one is not from this site.
 */
const PRODUCTION_ORIGINS: ReadonlySet<string> = new Set(['https://strandcue.co.za']);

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

const MAX_BODY_LENGTH = 4096;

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
  const origin = request.headers.get('Origin');
  if (!origin || !isAllowedOrigin(origin, requestUrl)) {
    return renderWaitlistPage('forbidden');
  }
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/x-www-form-urlencoded')) {
    return renderWaitlistPage('content_type');
  }
  const declaredLength = Number(request.headers.get('Content-Length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_LENGTH) {
    return renderWaitlistPage('too_large');
  }
  const body = await request.text();
  if (body.length > MAX_BODY_LENGTH) {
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
