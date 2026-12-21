import { readFileSync } from 'node:fs';

import { describe, expect, it, vi } from 'vitest';

import { WAITLIST_HONEYPOT_BODY } from '../../scripts/check-website.ts';
import worker, { handleRequest, type WorkerEnv } from '../../website/src/index.ts';
import { CONTENT_SECURITY_POLICY, securityHeaders } from '../../website/src/security-headers.ts';
import type { WaitlistDatabase } from '../../website/src/waitlist.ts';
import { isAllowedSiteUrl } from './allowed-links.ts';

const ORIGIN = 'https://strandcue.co.za';

function assetsStub(status = 200) {
  const fetch = vi.fn(async () => new Response('asset', {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  }));
  return { fetch };
}

function databaseStub(rows: readonly unknown[] = [{ id: 1 }]) {
  const calls: { query: string; values: unknown[] }[] = [];
  const database: WaitlistDatabase = {
    prepare(query: string) {
      let bound: unknown[] = [];
      return {
        bind(...values: unknown[]) {
          bound = [...values];
          return {
            async run() {
              calls.push({ query, values: bound });
              return { meta: { changes: rows.length > 0 ? 1 : 0 } };
            },
          };
        },
      };
    },
  };
  return { database, calls };
}

function environment(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return { ASSETS: assetsStub(), WAITLIST: databaseStub().database, ...overrides };
}

function dependencies() {
  return { now: () => Date.parse('2026-12-06T10:00:00.000Z'), log: vi.fn() };
}

function postRequest(body: string, options: {
  origin?: string | null;
  contentType?: string;
  contentLength?: string;
  url?: string;
  secFetchSite?: string;
  secFetchMode?: string;
  secFetchDest?: string;
} = {}) {
  const headers = new Headers();
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  if (origin !== null) headers.set('Origin', origin);
  headers.set('Content-Type', options.contentType ?? 'application/x-www-form-urlencoded');
  if (options.contentLength) headers.set('Content-Length', options.contentLength);
  if (options.secFetchSite) headers.set('Sec-Fetch-Site', options.secFetchSite);
  if (options.secFetchMode) headers.set('Sec-Fetch-Mode', options.secFetchMode);
  if (options.secFetchDest) headers.set('Sec-Fetch-Dest', options.secFetchDest);
  return new Request(options.url ?? 'https://strandcue.co.za/waitlist', { method: 'POST', headers, body });
}

const VALID_BODY = 'email=person%40example.com&source=instagram&consent_email=yes&company=';

describe('website Worker routing', () => {
  it('passes every other path to the assets binding', async () => {
    const env = environment();
    const response = await handleRequest(new Request('https://strandcue.co.za/privacy'), env);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it('sends a visit to the waitlist path back to the form', async () => {
    const response = await handleRequest(new Request('https://strandcue.co.za/waitlist'), environment());
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/#waitlist');
    const trailing = await handleRequest(new Request('https://strandcue.co.za/waitlist/'), environment());
    expect(trailing.status).toBe(303);
    expect(trailing.headers.get('location')).toBe('/#waitlist');
  });

  it('exposes a default export that serves the site', async () => {
    const env = environment();
    const response = await worker.fetch(new Request('https://strandcue.co.za/'), env);
    expect(response.status).toBe(200);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects a method it does not serve', async () => {
    const response = await handleRequest(
      new Request('https://strandcue.co.za/waitlist', { method: 'PUT' }),
      environment(),
    );
    expect(response.status).toBe(405);
  });

  it('names the methods each waitlist route serves when it refuses another', async () => {
    // RFC 9110 §15.5.6: a 405 answer has to say which methods would have worked.
    const refused = await handleRequest(
      new Request('https://strandcue.co.za/waitlist', { method: 'PUT' }),
      environment(),
    );
    expect(refused.status).toBe(405);
    expect(refused.headers.get('allow')).toBe('GET, HEAD, POST');
    const refusedThanks = await handleRequest(
      new Request('https://strandcue.co.za/waitlist/thanks', { method: 'POST' }),
      environment(),
    );
    expect(refusedThanks.status).toBe(405);
    expect(refusedThanks.headers.get('allow')).toBe('GET, HEAD');
  });

  it('serves the confirmation page and refuses a post to it', async () => {
    const thanks = await handleRequest(new Request('https://strandcue.co.za/waitlist/thanks'), environment());
    expect(thanks.status).toBe(200);
    expect(thanks.headers.get('x-robots-tag')).toBe('noindex');
    expect(await thanks.text()).toContain('You are on the waitlist.');
    const refused = await handleRequest(
      new Request('https://strandcue.co.za/waitlist/thanks', { method: 'POST' }),
      environment(),
    );
    expect(refused.status).toBe(405);
  });
});

describe('website Worker signup gates', () => {
  it('refuses a request from another origin and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'https://evil.test' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a request with no origin and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: null }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('enforces the actual byte limit on multibyte form data', async () => {
    const prefix = VALID_BODY + '&extra=';
    const atLimit = prefix + 'é'.repeat(Math.floor((4096 - prefix.length) / 2));
    const exact = atLimit.padEnd(atLimit.length + 4096 - new TextEncoder().encode(atLimit).length, 'x');
    const { database, calls } = databaseStub();
    const env = environment({ WAITLIST: database });
    expect((await handleRequest(postRequest(exact), env)).status).toBe(303);
    expect((await handleRequest(postRequest(exact + 'x'), env)).status).toBe(413);
    expect(calls).toHaveLength(1);
  });

  it('checks the complete form media type while allowing charset parameters', async () => {
    const type = 'application/x-www-form-urlencoded';
    const { database, calls } = databaseStub();
    const env = environment({ WAITLIST: database });
    expect((await handleRequest(postRequest(VALID_BODY, { contentType: type + '; charset=utf-8' }), env)).status).toBe(303);
    expect((await handleRequest(postRequest(VALID_BODY, { contentType: type + '-extra' }), env)).status).toBe(415);
    expect(calls).toHaveLength(1);
  });

  it('refuses a content type it does not accept', async () => {
    const response = await handleRequest(
      postRequest(VALID_BODY, { contentType: 'application/json' }),
      environment(),
    );
    expect(response.status).toBe(415);
  });

  it('refuses an oversized body', async () => {
    const declared = await handleRequest(
      postRequest(VALID_BODY, { contentLength: '9000' }),
      environment(),
    );
    expect(declared.status).toBe(413);
    const actual = await handleRequest(postRequest(`email=${'a'.repeat(5000)}`), environment());
    expect(actual.status).toBe(413);
  });

  it('stores a valid signup and sends the visitor to the confirmation page', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(postRequest(VALID_BODY), environment({ WAITLIST: database }));
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.values[0]).toBe('person@example.com');
    expect(calls[0]?.values[1]).toBe('instagram');
  });

  it('gives a duplicate signup the same answer as a new one and stores no second row', async () => {
    const { database, calls } = databaseStub([]);
    const response = await handleRequest(postRequest(VALID_BODY), environment({ WAITLIST: database }));
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(1);
  });

  it('stores nothing when the honeypot is filled and still answers as a success', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest('email=person%40example.com&consent_email=yes&company=acme'),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(0);
  });

  it('refuses an invalid email address and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest('email=not-an-address&consent_email=yes'),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('refuses a signup without consent and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest('email=person%40example.com'),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('answers a storage failure with a plain error and no internal detail', async () => {
    const failing: WaitlistDatabase = {
      prepare() {
        return {
          bind() {
            return { run: async () => { throw new Error('D1 secret internal detail'); } };
          },
        };
      },
    };
    const deps = dependencies();
    const response = await handleRequest(
      postRequest(VALID_BODY),
      environment({ WAITLIST: failing }),
      deps,
    );
    expect(response.status).toBe(500);
    const body = await response.text();
    expect(body).not.toContain('D1 secret internal detail');
    expect(deps.log).toHaveBeenCalledTimes(1);
  });
});

describe('website Worker origin gate', () => {
  it('accepts the production origin on a production request', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'https://strandcue.co.za' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(calls).toHaveLength(1);
  });

  it.each(['http://localhost:8787', 'http://127.0.0.1:8787'])(
    'refuses a local development origin on a production request: %s',
    async origin => {
      // A page served from a local port must never be able to write a row on
      // the live site for an address whose owner never consented.
      const { database, calls } = databaseStub();
      const response = await handleRequest(
        postRequest(VALID_BODY, { origin }),
        environment({ WAITLIST: database }),
      );
      expect(response.status).toBe(403);
      expect(calls).toHaveLength(0);
    },
  );

  it.each([
    ['http://localhost:8787', 'http://localhost:8787/waitlist'],
    ['http://127.0.0.1:8787', 'http://127.0.0.1:8787/waitlist'],
  ])('accepts a local development origin on a local request: %s', async (origin, url) => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin, url }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(calls).toHaveLength(1);
  });
});

describe('website Worker null origin gate', () => {
  // A browser that cannot serialise the origin sends the literal string
  // `null`. It is admitted only when the browser's own fetch metadata proves
  // the request was a same-origin navigation. A present but wrong origin is
  // never rescued by those headers, and an absent origin is still refused.
  it('accepts the production origin and stores the signup', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'https://strandcue.co.za' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(1);
  });

  it('accepts a null origin when the browser proves a same-origin navigation', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'null', secFetchSite: 'same-origin', secFetchMode: 'navigate' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(1);
  });

  it('refuses a null origin from another site and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'null', secFetchSite: 'cross-site', secFetchMode: 'navigate' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a null origin from a sibling site and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'null', secFetchSite: 'same-site', secFetchMode: 'navigate' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a null origin on a request that is not a navigation and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'null', secFetchSite: 'same-origin', secFetchMode: 'cors' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a null origin with no fetch metadata and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'null' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a request with no origin at all and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: null }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('never rescues a wrong origin with the fetch metadata', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, {
        origin: 'https://evil.test',
        secFetchSite: 'same-origin',
        secFetchMode: 'navigate',
      }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });
});

describe('website Worker responses', () => {
  const pages = [
    { request: () => new Request('https://strandcue.co.za/waitlist/thanks'), status: 200 },
    { request: () => postRequest('email=bad'), status: 400 },
    { request: () => postRequest(VALID_BODY, { origin: 'https://evil.test' }), status: 403 },
    { request: () => postRequest(VALID_BODY, { contentType: 'application/json' }), status: 415 },
    { request: () => new Request('https://strandcue.co.za/waitlist', { method: 'PUT' }), status: 405 },
    { request: () => postRequest(VALID_BODY), status: 303 },
  ];

  it('carries the full security-header set on every response it builds', async () => {
    for (const page of pages) {
      const response = await handleRequest(page.request(), environment());
      expect(response.status).toBe(page.status);
      expect(response.headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('referrer-policy')).toBe('same-origin');
      expect(response.headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=(), payment=()');
      expect(response.headers.get('x-frame-options')).toBe('DENY');
      expect(response.headers.get('strict-transport-security')).toBe('max-age=86400');
    }
  });

  it('never reflects submitted input back to the browser', async () => {
    // A rejected signup renders a page, so the assertion has real content to
    // inspect. A successful signup answers with a redirect and no body at all,
    // which is asserted separately below.
    const injected = '<script>alert(1)</script>';
    const rejected = await handleRequest(
      postRequest(`email=${encodeURIComponent(injected)}&source=${encodeURIComponent(injected)}&consent_email=yes`),
      environment(),
    );
    expect(rejected.status).toBe(400);
    const body = await rejected.text();
    expect(body.length).toBeGreaterThan(0);
    expect(body).not.toContain(injected);
    expect(body).not.toContain('<script');
    expect(body).not.toContain('alert');
    const accepted = await handleRequest(postRequest(VALID_BODY), environment());
    expect(accepted.status).toBe(303);
    expect(await accepted.text()).toBe('');
  });

  it('links only to what the site is allowed to link to', async () => {
    for (const page of pages) {
      const response = await handleRequest(page.request(), environment());
      const body = await response.text();
      const urls = [...body.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(match => match[1]);
      expect(urls.every(url => isAllowedSiteUrl(url))).toBe(true);
    }
  });

  it('sends a waitlist deletion request to the privacy address', async () => {
    const response = await handleRequest(new Request('https://strandcue.co.za/waitlist/thanks'), environment());
    const body = await response.text();
    expect(body).toContain('You can ask us to delete your address at any time — email <a href="mailto:privacy@strandcue.co.za">privacy@strandcue.co.za</a>.');
    // The Worker's own footer keeps the operator contact.
    expect(body).toContain('<a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>');
  });

  it('uses the same content security policy as the static site', () => {
    const headers = readFileSync('website/public/_headers', 'utf8');
    expect(headers).toContain(CONTENT_SECURITY_POLICY);
  });

  it('uses the StrandCue favicon on the confirmation page', async () => {
    const response = await handleRequest(new Request('https://strandcue.co.za/waitlist/thanks'), environment());
    expect(await response.text()).toContain('<link rel="icon" href="/brand/favicon.png" type="image/png">');
  });

  it('applies the base header set on its own when no extra header is given', () => {
    const headers = securityHeaders();
    expect(headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('strict-transport-security')).toBe('max-age=86400');
  });
});

describe('the live waitlist check body', () => {
  it('stores nothing when the live checker posts its own body', async () => {
    // The live check posts this exact body to the production Worker on every
    // run, and it relies on the filled honeypot field to store nothing. If
    // the honeypot field were renamed in the Worker and not in the checker,
    // every live run would quietly write a row to the live database and no
    // gate would notice. The body is imported from the checker, so the two
    // cannot drift apart.
    expect(new URLSearchParams(WAITLIST_HONEYPOT_BODY).get('company'),
      'the live check body must fill the honeypot field').toBeTruthy();
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(WAITLIST_HONEYPOT_BODY, {
        origin: 'null',
        secFetchSite: 'same-origin',
        secFetchMode: 'navigate',
      }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(0);
  });

  it('stores nothing when the live checker posts its own body from the production origin', async () => {
    // The live gate posts this exact body from the production origin, with
    // the fetch metadata a browser sends, because that — not the null-origin
    // path — is the request a real visitor makes. The honeypot branch has to
    // answer it with the ordinary success redirect and store nothing, or the
    // live check would write a row on every run.
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(WAITLIST_HONEYPOT_BODY, {
        origin: 'https://strandcue.co.za',
        secFetchSite: 'same-origin',
        secFetchMode: 'navigate',
        secFetchDest: 'document',
      }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(0);
  });
});
