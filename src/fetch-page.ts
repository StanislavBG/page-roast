import * as https from 'node:https';
import * as http from 'node:http';
import { lookup as dnsLookup } from 'node:dns/promises';

// Matches IPv4 private/loopback ranges and bracket-wrapped IPv6 loopback in URLs.
// Note: url.hostname wraps IPv6 in brackets (e.g. [::1]), so bare ::1 won't match —
// that case is handled separately in isPrivateAddress() for raw DNS results.
const BLOCKED_HOST_RE =
  /^(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|0\.|localhost|169\.254\.|\[::)/i;

const MAX_FETCH_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;
const UA = 'Mozilla/5.0 (compatible; PageRoast/1.0)';

export class SsrfError extends Error {
  readonly code = 'SSRF' as const;
  constructor(message: string) {
    super(message);
    this.name = 'SsrfError';
  }
}

function isPrivateAddress(addr: string): boolean {
  if (BLOCKED_HOST_RE.test(addr)) return true;
  // Raw IPv6 (without brackets) from DNS results
  const lc = addr.toLowerCase();
  return (
    lc === '::1' ||
    lc.startsWith('fc') ||
    lc.startsWith('fd') ||
    lc.startsWith('fe80:') ||
    lc.startsWith('::ffff:127.') ||
    lc.startsWith('::ffff:10.') ||
    lc.startsWith('::ffff:172.1') ||
    lc.startsWith('::ffff:192.168.')
  );
}

const HAS_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;

export function validatePublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(HAS_SCHEME_RE.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new SsrfError('Invalid URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new SsrfError('Only HTTP/HTTPS URLs are allowed.');
  }
  if (BLOCKED_HOST_RE.test(url.hostname)) {
    throw new SsrfError('Internal/private URLs are not allowed.');
  }
  return url;
}

async function checkDns(hostname: string): Promise<void> {
  let addrs: { address: string }[];
  try {
    addrs = await dnsLookup(hostname, { all: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`Could not resolve ${hostname}: ${msg}`);
  }
  for (const { address } of addrs) {
    if (isPrivateAddress(address)) {
      throw new SsrfError(`DNS resolved to private/internal address: ${address}`);
    }
  }
}

function doFetch(
  url: URL,
  redirectsLeft: number,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const proto = url.protocol === 'https:' ? https : http;
    const req = proto.get(
      url.toString(),
      { headers: { 'User-Agent': UA }, timeout: TIMEOUT_MS } as Parameters<typeof https.get>[1],
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects.'));
            return;
          }
          let redirectUrl: URL;
          try {
            redirectUrl = validatePublicUrl(
              new URL(res.headers.location, url.toString()).toString(),
            );
          } catch (e) {
            reject(e);
            return;
          }
          checkDns(redirectUrl.hostname)
            .then(() => doFetch(redirectUrl, redirectsLeft - 1))
            .then(resolve, reject);
          return;
        }
        if (!res.statusCode || res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let data = '';
        let bytes = 0;
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > MAX_FETCH_BYTES) {
            req.destroy();
            reject(new Error('Page too large (> 5 MB).'));
            return;
          }
          data += chunk.toString();
        });
        res.on('end', () => resolve(data));
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out.'));
    });
  });
}

function sanitizeHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 8000);
}

export async function fetchPageSafely(rawOrUrl: string | URL): Promise<string> {
  const url = typeof rawOrUrl === 'string' ? validatePublicUrl(rawOrUrl) : rawOrUrl;
  await checkDns(url.hostname);
  const raw = await doFetch(url, MAX_REDIRECTS);
  return sanitizeHtml(raw);
}
