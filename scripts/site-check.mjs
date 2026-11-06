import { pathToFileURL } from 'node:url';

const PATHS = ['/', '/search', '/login', '/support'];

export function siteOrigin(value = 'https://oshi.market') {
  const url = new URL(value);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && loopback))) {
    throw new Error('SITE_CHECK_ORIGIN must be an HTTPS origin or local development origin');
  }
  return url.origin;
}

export async function checkSite(origin = 'https://oshi.market', fetcher = fetch) {
  const base = siteOrigin(origin);
  return Promise.all(PATHS.map(async path => {
    try {
      const response = await fetcher(new URL(path, base), {
        method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'OshiMarketAvailability/1.0', Accept: 'text/html' },
      });
      const html = response.headers.get('content-type')?.includes('text/html');
      const hsts = !base.startsWith('https:') || /(?:^|;)\s*max-age\s*=\s*(?:"[1-9]\d*"|[1-9]\d*)\s*(?:;|$)/i.test(response.headers.get('strict-transport-security') ?? '');
      await response.body?.cancel();
      return { path, ok: response.status === 200 && !!html && hsts, status: response.status, html: !!html, hsts };
    } catch {
      return { path, ok: false, status: null, html: false, hsts: false };
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = await checkSite(process.env.SITE_CHECK_ORIGIN);
    for (const result of results) console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.path} status=${result.status ?? 'unavailable'} html=${result.html} hsts=${result.hsts}`);
    if (results.some(result => !result.ok)) process.exitCode = 1;
  } catch {
    console.error('Invalid site check origin');
    process.exitCode = 1;
  }
}
