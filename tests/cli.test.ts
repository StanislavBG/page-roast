import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const BIN = resolve(__dirname, '../bin/page-roast.js');

function run(args: string[], env: Record<string, string | undefined> = {}) {
  return spawnSync('node', [BIN, ...args], {
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      PATH: process.env.PATH,
      ...env,
    },
  });
}

describe('CLI — --help and no-arg', () => {
  it('--help exits 0', () => {
    const r = run(['--help']);
    expect(r.status).toBe(0);
  });

  it('--help prints Usage', () => {
    const r = run(['--help']);
    expect(r.stdout).toContain('Usage: page-roast');
  });

  it('--help mentions --gemini-key', () => {
    const r = run(['--help']);
    expect(r.stdout).toContain('--gemini-key');
  });

  it('no URL exits 0 (shows help)', () => {
    const r = run([]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Usage: page-roast');
  });
});

describe('CLI — missing API key', () => {
  it('exits 2 when no key in env or flags (non-TTY stdin)', () => {
    const r = run(['https://example.com'], {
      GEMINI_API_KEY: '',
      GOOGLE_API_KEY: '',
      BILKO_PAGE_ROAST_API_KEY: '',
    });
    expect(r.status).toBe(2);
  });

  it('prints error message on missing key', () => {
    const r = run(['https://example.com'], {
      GEMINI_API_KEY: '',
      GOOGLE_API_KEY: '',
      BILKO_PAGE_ROAST_API_KEY: '',
    });
    expect(r.stderr).toContain('error');
  });
});

describe('CLI — invalid URL SSRF rejection', () => {
  it('exits 1 on localhost URL', () => {
    const r = run(['http://localhost', '--gemini-key=fake_key_for_testing_1234']);
    expect(r.status).toBe(1);
  });

  it('exits 1 on private IP', () => {
    const r = run(['http://192.168.1.1', '--gemini-key=fake_key_for_testing_1234']);
    expect(r.status).toBe(1);
  });
});
