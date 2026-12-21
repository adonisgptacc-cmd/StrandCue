import { securityHeaders } from './security-headers.ts';

export type WaitlistPage =
  | 'thanks'
  | 'invalid_email'
  | 'missing_consent'
  | 'forbidden'
  | 'method'
  | 'content_type'
  | 'too_large'
  | 'server_error';

/**
 * The methods a waitlist resource serves. A refusal has to name them, as
 * RFC 9110 §15.5.6 requires. They are fixed strings chosen per resource —
 * never taken from the request — so the type is a closed set of the two
 * answers this site gives.
 */
export type AllowedMethods = 'GET, HEAD, POST' | 'GET, HEAD';

export const ALLOWED_METHODS: Readonly<Record<string, AllowedMethods>> = {
  '/waitlist': 'GET, HEAD, POST',
  '/waitlist/thanks': 'GET, HEAD',
};

type PageContent = {
  readonly status: number;
  readonly eyebrow: string;
  readonly title: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly action: string;
  readonly actionLabel: string;
};

/**
 * Every paragraph here is a fixed string. No submitted value is ever placed
 * in a response, so there is no injection surface and no personal
 * information in a response body, a cache or a log line.
 */
const PAGES: Readonly<Record<WaitlistPage, PageContent>> = {
  thanks: {
    status: 200,
    eyebrow: 'Waitlist',
    title: 'You are on the waitlist',
    heading: 'You are on the waitlist.',
    paragraphs: [
      'We will email you when StrandCue is ready to test.',
      'You can ask us to delete your address at any time — email <a href="mailto:privacy@strandcue.co.za">privacy@strandcue.co.za</a>.',
    ],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  invalid_email: {
    status: 400,
    eyebrow: 'Waitlist',
    title: 'Check your email address',
    heading: 'That email address does not look right.',
    paragraphs: ['Check it and try again.'],
    action: '/#waitlist',
    actionLabel: 'Try again',
  },
  missing_consent: {
    status: 400,
    eyebrow: 'Waitlist',
    title: 'Confirm your consent',
    heading: 'Please tick the box to confirm you want us to email you.',
    paragraphs: [],
    action: '/#waitlist',
    actionLabel: 'Try again',
  },
  forbidden: {
    status: 403,
    eyebrow: 'StrandCue',
    title: 'Request not accepted',
    heading: 'This request was not accepted.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  method: {
    status: 405,
    eyebrow: 'StrandCue',
    title: 'Request not supported',
    heading: 'That request is not supported here.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  content_type: {
    status: 415,
    eyebrow: 'StrandCue',
    title: 'Request not supported',
    heading: 'That request is not supported here.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  too_large: {
    status: 413,
    eyebrow: 'StrandCue',
    title: 'Request too large',
    heading: 'That request was too large.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  server_error: {
    status: 500,
    eyebrow: 'StrandCue',
    title: 'Signup not saved',
    heading: 'We could not save your signup.',
    paragraphs: ['Please try again later.'],
    action: '/#waitlist',
    actionLabel: 'Try again',
  },
};

function renderHtml(content: PageContent): string {
  const paragraphs = content.paragraphs.map(line => `      <p>${line}</p>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${content.title} | StrandCue</title>
  <meta name="robots" content="noindex">
  <link rel="icon" href="/brand/favicon.png" type="image/png">
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="site-header">
    <a class="brand-lockup" href="/" aria-label="StrandCue — Your hair record — home"><img class="brand-mark" src="/brand/strandcue-mark.png" alt="" width="44" height="44" aria-hidden="true"><span class="wordmark">strandcue<span aria-hidden="true">•</span></span><span class="brand-caption">Your hair record</span></a>
    <nav class="site-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/privacy">Privacy</a><a href="/delete-account">Delete account</a><a href="/support">Support</a><a href="/terms">Terms</a></nav>
  </header>
  <main id="main-content" class="content-shell" tabindex="-1">
    <div class="result-page">
      <p class="eyebrow">${content.eyebrow}</p>
      <h1>${content.heading}</h1>
${paragraphs}
      <div class="actions"><a class="text-link" href="${content.action}">${content.actionLabel}</a></div>
    </div>
  </main>
  <footer class="site-footer">
    <div class="footer-top">
      <a class="brand-lockup" href="/" aria-label="StrandCue — Your hair record — home"><img class="brand-mark" src="/brand/strandcue-mark.png" alt="" width="44" height="44" aria-hidden="true"><span class="wordmark">strandcue<span aria-hidden="true">•</span></span><span class="brand-caption">Your hair record</span></a>
      <nav class="site-nav" aria-label="Footer navigation"><a href="/">Home</a><a href="/privacy">Privacy</a><a href="/delete-account">Delete account</a><a href="/support">Support</a><a href="/terms">Terms</a></nav>
    </div>
    <div class="footer-details"><p>Operated by Common Sense Inc.</p><a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a></div>
  </footer>
</body>
</html>
`;
}

export function renderWaitlistPage(page: WaitlistPage, allowedMethods?: AllowedMethods): Response {
  const content = PAGES[page];
  const extra: Record<string, string> = {
    'content-type': 'text/html; charset=utf-8',
    'x-robots-tag': 'noindex',
  };
  if (allowedMethods !== undefined) {
    extra.allow = allowedMethods;
  }
  return new Response(renderHtml(content), {
    status: content.status,
    headers: securityHeaders(extra),
  });
}

export function redirectTo(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: securityHeaders({ location }),
  });
}
