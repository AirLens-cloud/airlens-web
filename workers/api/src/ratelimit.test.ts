import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Env } from './index';
import { checkProxyRateLimit, checkSubmissionRateLimit } from './ratelimit';
import wranglerToml from '../wrangler.toml?raw';
import assistantWranglerToml from '../../assistant/wrangler.toml?raw';
import publicApiWranglerToml from '../../public-api/wrangler.toml?raw';

/** Minimal in-memory KVNamespace stand-in — enough of the surface ratelimit.ts uses. */
function mockKv(): KVNamespace {
  const store = new Map<string, string>();
  return {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
  } as unknown as KVNamespace;
}

function stubEnv(overrides: Partial<Env> = {}): Env {
  return {
    airlens_db: {} as unknown as D1Database,
    TURNSTILE_SECRET_KEY: 'secret',
    SUBMITTER_HASH_SECRET: 'secret',
    ALLOWED_ORIGINS: 'https://airlens.cloud',
    OBS_RATE_PER_MIN: '3',
    OBS_RATE_PER_DAY: '20',
    ...overrides,
  };
}

describe('checkSubmissionRateLimit', () => {
  it('allows requests under both the per-minute and per-day limits', async () => {
    // Arrange
    const env = stubEnv({ RL_KV: mockKv() });

    // Act
    const result = await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');

    // Assert
    expect(result).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  it('denies once the per-minute limit is exceeded', async () => {
    // Arrange
    const env = stubEnv({ RL_KV: mockKv(), OBS_RATE_PER_MIN: '2' });

    // Act — first two calls consume the per-minute budget, the third is denied
    await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');
    await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');
    const third = await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');

    // Assert
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThanOrEqual(0);
  });

  it('does not deny a different IP after one IP exhausts its limit', async () => {
    // Arrange
    const env = stubEnv({ RL_KV: mockKv(), OBS_RATE_PER_MIN: '1' });

    // Act
    await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');
    const other = await checkSubmissionRateLimit(env, '5.6.7.8', 'obs');

    // Assert
    expect(other.allowed).toBe(true);
  });

  it('tracks kind counters independently — exhausting "obs" does not deny "ts" for the same IP', async () => {
    // Arrange
    const env = stubEnv({ RL_KV: mockKv(), OBS_RATE_PER_MIN: '1' });

    // Act
    await checkSubmissionRateLimit(env, '1.2.3.4', 'obs'); // consumes obs budget
    const obsThird = await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');
    const tsFirst = await checkSubmissionRateLimit(env, '1.2.3.4', 'ts');

    // Assert
    expect(obsThird.allowed).toBe(false);
    expect(tsFirst.allowed).toBe(true);
  });

  it('normalizes IPv6 addresses to their /64 prefix, so rotating within it cannot bypass the limit', async () => {
    // Arrange
    const env = stubEnv({ RL_KV: mockKv(), OBS_RATE_PER_MIN: '1' });
    const ipA = '2001:db8:1234:5678:aaaa:bbbb:cccc:0001';
    const ipB = '2001:db8:1234:5678:1111:2222:3333:4444'; // same /64 as ipA

    // Act
    await checkSubmissionRateLimit(env, ipA, 'obs');
    const second = await checkSubmissionRateLimit(env, ipB, 'obs');

    // Assert
    expect(second.allowed).toBe(false);
  });

  it('does not conflate two different IPv6 /64 prefixes', async () => {
    // Arrange
    const env = stubEnv({ RL_KV: mockKv(), OBS_RATE_PER_MIN: '1' });
    const ipA = '2001:db8:1234:5678::1';
    const ipC = '2001:db8:9999:9999::1'; // different /64

    // Act
    await checkSubmissionRateLimit(env, ipA, 'obs');
    const other = await checkSubmissionRateLimit(env, ipC, 'obs');

    // Assert
    expect(other.allowed).toBe(true);
  });

  it('fails open when RL_KV is unbound', async () => {
    // Arrange
    const env = stubEnv();

    // Act
    const result = await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');

    // Assert
    expect(result).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  it('fails open when the rate limit vars are not valid numbers', async () => {
    // Arrange
    const env = stubEnv({ RL_KV: mockKv(), OBS_RATE_PER_MIN: 'not-a-number' });

    // Act
    const result = await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');

    // Assert
    expect(result).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  it('fails open when the KV binding throws', async () => {
    // Arrange
    const brokenKv = {
      get: async () => {
        throw new Error('KV unavailable');
      },
      put: async () => {
        throw new Error('KV unavailable');
      },
    } as unknown as KVNamespace;
    const env = stubEnv({ RL_KV: brokenKv });

    // Act
    const result = await checkSubmissionRateLimit(env, '1.2.3.4', 'obs');

    // Assert
    expect(result).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });
});

/** Native Rate Limiting binding stand-in: `limit({ key })` → `{ success }`. */
function limiterStub(success: boolean) {
  return { limit: vi.fn(async (_opts: { key: string }) => ({ success })) };
}

describe('checkProxyRateLimit', () => {
  const IP = '203.0.113.7';

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lets a request the binding allows pass', async () => {
    const limiter = limiterStub(true);
    const env = stubEnv({ PROXY_RATE_LIMIT: limiter });

    const result = await checkProxyRateLimit(env, IP, 'weather');

    expect(result).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(limiter.limit).toHaveBeenCalledTimes(1);
  });

  it('refuses what the binding refuses, with the whole window as the wait', async () => {
    const env = stubEnv({ PROXY_RATE_LIMIT: limiterStub(false) });

    const result = await checkProxyRateLimit(env, IP, 'weather');

    expect(result).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it('counts weather and aq under different keys', async () => {
    const limiter = limiterStub(true);
    const env = stubEnv({ PROXY_RATE_LIMIT: limiter });

    await checkProxyRateLimit(env, IP, 'weather');
    await checkProxyRateLimit(env, IP, 'aq');

    expect(limiter.limit.mock.calls).toEqual([[{ key: `weather:${IP}` }], [{ key: `aq:${IP}` }]]);
  });

  it.each(['unknown', ''])('lets a request without a client IP (%j) pass without asking', async (ip) => {
    const limiter = limiterStub(false);
    const env = stubEnv({ PROXY_RATE_LIMIT: limiter });

    const result = await checkProxyRateLimit(env, ip, 'weather');

    expect(result.allowed).toBe(true);
    expect(limiter.limit).not.toHaveBeenCalled();
  });

  it('fails open on a missing binding and warns once per isolate', async () => {
    // A fresh module, so the once-per-isolate flag starts unset.
    vi.resetModules();
    const fresh = await import('./ratelimit');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const env = stubEnv({ RL_KV: mockKv() });

    const first = await fresh.checkProxyRateLimit(env, IP, 'weather');
    const second = await fresh.checkProxyRateLimit(env, IP, 'aq');

    expect([first.allowed, second.allowed]).toEqual([true, true]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0])).toContain('PROXY_RATE_LIMIT');
    expect(String(warn.mock.calls[0])).not.toContain(IP);
  });

  it('fails open when the binding throws, and keeps the IP out of the log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const env = stubEnv({
      PROXY_RATE_LIMIT: {
        limit: async ({ key }) => {
          throw new Error(`limiter down for ${key}`);
        },
      },
    });

    const result = await checkProxyRateLimit(env, IP, 'weather');

    expect(result).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.join(' ')).not.toContain(IP);
  });

  it('keeps google-aq on the KV counter with its own limit of 15, never the binding', async () => {
    const limiter = limiterStub(false);
    const env = stubEnv({ RL_KV: mockKv(), PROXY_RATE_LIMIT: limiter });
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:10Z') });

    const results = [];
    for (let i = 0; i < 16; i += 1) results.push(await checkProxyRateLimit(env, IP, 'google-aq'));
    vi.useRealTimers();

    expect(results.map((r) => r.allowed)).toEqual([...Array(15).fill(true), false]);
    expect(results[15]?.retryAfterSeconds).toBe(50);
    expect(limiter.limit).not.toHaveBeenCalled();
  });
});

// A binding that is dropped or renamed fails open without an error, and nothing
// but these tests ties the file to the code — so read the file.
describe('wrangler.toml', () => {
  const namespaceIds = (toml: string) => [...toml.matchAll(/^namespace_id\s*=\s*"(\d+)"/gm)].map((m) => m[1]);

  // The real table, not a comment that mentions it: its header must start a
  // line, and the table ends at the next table header.
  const headerAt = wranglerToml.search(/^\[\[ratelimits\]\]/m);
  const afterHeader = headerAt >= 0 ? wranglerToml.slice(headerAt + '[[ratelimits]]'.length) : '';
  const nextHeaderAt = afterHeader.search(/^\[/m);
  const block = nextHeaderAt >= 0 ? afterHeader.slice(0, nextHeaderAt) : afterHeader;
  const name = /^name\s*=\s*"(\w+)"/m.exec(block)?.[1] ?? '';
  const simple = /^simple\s*=.*$/m.exec(block)?.[0] ?? '';

  it('declares the binding under the name ratelimit.ts reads', async () => {
    const limiter = limiterStub(false);

    const result = await checkProxyRateLimit(stubEnv({ [name]: limiter }), '203.0.113.7', 'weather');

    expect(name).toBe('PROXY_RATE_LIMIT');
    expect(result.allowed).toBe(false);
    // The code's Retry-After is the period the binding enforces.
    expect(result.retryAfterSeconds).toBe(Number(/\bperiod\s*=\s*(\d+)/.exec(simple)?.[1]));
  });

  it('enforces 30 requests per 60 seconds', () => {
    expect(simple).toMatch(/\blimit\s*=\s*30\b/);
    expect(simple).toMatch(/\bperiod\s*=\s*60\b/);
  });

  it('does not share its namespace_id with another Worker — they would share counters', () => {
    const mine = namespaceIds(wranglerToml);
    const theirs = [...namespaceIds(assistantWranglerToml), ...namespaceIds(publicApiWranglerToml)];

    expect(mine).toHaveLength(1);
    // Both were really found, or the check below would prove nothing.
    expect(theirs).toHaveLength(2);
    expect(mine.filter((id) => theirs.includes(id))).toEqual([]);
  });
});
