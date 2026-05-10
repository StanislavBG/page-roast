import { describe, it, expect } from 'vitest';
import { validatePublicUrl, SsrfError } from '../src/fetch-page.js';

function rejects(raw: string) {
  return () => validatePublicUrl(raw);
}

describe('validatePublicUrl — SSRF rejection', () => {
  it('accepts public HTTPS URL', () => {
    expect(() => validatePublicUrl('https://example.com')).not.toThrow();
  });

  it('accepts public HTTP URL', () => {
    expect(() => validatePublicUrl('http://example.com')).not.toThrow();
  });

  it('auto-prefixes https for bare hostname', () => {
    const url = validatePublicUrl('example.com');
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('example.com');
  });

  it('rejects localhost', () => {
    expect(rejects('http://localhost')).toThrow(SsrfError);
  });

  it('rejects 127.0.0.1', () => {
    expect(rejects('http://127.0.0.1')).toThrow(SsrfError);
  });

  it('rejects 127.0.0.x range', () => {
    expect(rejects('http://127.0.0.254')).toThrow(SsrfError);
  });

  it('rejects 10.0.0.1', () => {
    expect(rejects('http://10.0.0.1')).toThrow(SsrfError);
  });

  it('rejects 10.255.255.255', () => {
    expect(rejects('http://10.255.255.255')).toThrow(SsrfError);
  });

  it('rejects 172.16.0.1 (lower bound of private range)', () => {
    expect(rejects('http://172.16.0.1')).toThrow(SsrfError);
  });

  it('rejects 172.31.255.255 (upper bound of private range)', () => {
    expect(rejects('http://172.31.255.255')).toThrow(SsrfError);
  });

  it('does NOT reject 172.15.x.x (outside private range)', () => {
    expect(() => validatePublicUrl('http://172.15.0.1')).not.toThrow();
  });

  it('does NOT reject 172.32.x.x (outside private range)', () => {
    expect(() => validatePublicUrl('http://172.32.0.1')).not.toThrow();
  });

  it('rejects 192.168.0.1', () => {
    expect(rejects('http://192.168.0.1')).toThrow(SsrfError);
  });

  it('rejects 192.168.255.255', () => {
    expect(rejects('http://192.168.255.255')).toThrow(SsrfError);
  });

  it('rejects 169.254.0.1 link-local', () => {
    expect(rejects('http://169.254.0.1')).toThrow(SsrfError);
  });

  it('rejects 169.254.169.254 (metadata endpoint)', () => {
    expect(rejects('http://169.254.169.254')).toThrow(SsrfError);
  });

  it('rejects 0.0.0.0', () => {
    expect(rejects('http://0.0.0.0')).toThrow(SsrfError);
  });

  it('rejects IPv6 loopback [::1]', () => {
    expect(rejects('http://[::1]')).toThrow(SsrfError);
  });

  it('rejects IPv6 [::ffff:127.0.0.1]', () => {
    expect(rejects('http://[::ffff:127.0.0.1]')).toThrow(SsrfError);
  });

  it('rejects file:// protocol', () => {
    expect(rejects('file:///etc/passwd')).toThrow();
  });

  it('rejects data: protocol', () => {
    expect(rejects('data:text/html,<h1>xss</h1>')).toThrow();
  });

  it('throws SsrfError (not generic Error) for private IPs', () => {
    let err: unknown;
    try { validatePublicUrl('http://127.0.0.1'); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(SsrfError);
    expect((err as SsrfError).code).toBe('SSRF');
  });
});
