import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hookbase } from '../client';
import { HookbaseApiError, HookbaseRateLimitError, HookbaseTimeoutError, HookbaseValidationError } from '../errors';
import { REDACTED, isSecretKey, stringifyRedacted } from '../redact';
import type { SourceConnection } from '../types';

/**
 * Connected sources (api #144-#146): `/api/sources/:id/connection*`, `Source.connection` and
 * `EventDetail.recovery`. Shapes follow `formatConnection` and the items route in
 * api/src/routes/sources.ts.
 */
function response(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json', ...headers }),
    json: () => Promise.resolve(body),
  };
}

/** A fetch that never resolves until its signal aborts, like a hung server. */
function hangingFetch() {
  return (_url: string, init: { signal: AbortSignal }) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
    });
}

const KEY = 'rk_test_51NzSuperSecretRestrictedKeyValue9f3a';

const CONNECTION: SourceConnection = {
  id: '0b9c2f7e-8a51-4c1d-9f5e-2d6c1a7b3e40',
  provider: 'stripe',
  environment: 'test',
  status: 'active',
  credentialHint: 'rk_test_…9f3a',
  credentialExpiresAt: null,
  accountLabel: 'Stripe (test mode)',
  remoteId: 'we_123',
  events: ['*'],
  priorSourceSettings: {
    provider: 'stripe',
    hadSigningSecret: false,
    rejectInvalidSignatures: false,
    dedupEnabled: false,
    dedupStrategy: null,
    dedupWindowHours: null,
    dedupCustomHeader: null,
  },
  githubTarget: null,
  reconcileEnabled: true,
  running: false,
  nextRunAt: '2026-11-27T12:15:00.000Z',
  lastRunAt: '2026-11-27T12:00:00.000Z',
  lastRun: {
    startedAt: '2026-11-27T12:00:00.000Z',
    finishedAt: '2026-11-27T12:00:02.000Z',
    found: 4,
    alreadyReceived: 0,
    recovered: 4,
    requested: 0,
    gaveUp: 0,
    behind: false,
    stoppedReason: 'caught_up',
  },
  lastError: null,
  consecutiveFailures: 0,
  recoveredTotal: 4,
  createdAt: '2026-11-27T11:59:00.000Z',
  updatedAt: '2026-11-27T12:00:02.000Z',
};

describe('source connections', () => {
  const mockFetch = vi.fn();
  let client: Hookbase;

  beforeEach(() => {
    mockFetch.mockReset();
    client = new Hookbase({ apiKey: 'k', fetch: mockFetch, retries: 0 });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const call = (i = 0) => {
    const [rawUrl, init] = mockFetch.mock.calls[i] as [string, RequestInit];
    const url = new URL(rawUrl);
    return {
      method: init.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: init.body === undefined ? undefined : JSON.parse(init.body as string),
    };
  };

  describe('routes', () => {
    it('getConnection unwraps the connection, URL-encoding the id or slug', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { connection: CONNECTION }));
      expect(await client.sources.getConnection('my source')).toEqual(CONNECTION);
      expect(call()).toMatchObject({ method: 'GET', path: '/api/sources/my%20source/connection', body: undefined });
    });

    it('getConnection returns null when the source is not connected', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { connection: null }));
      expect(await client.sources.getConnection('stripe')).toBeNull();
    });

    it('connect PUTs the body and returns the connection with its warnings', async () => {
      mockFetch.mockResolvedValueOnce(
        response(201, { connection: CONNECTION, warnings: ['Another webhook delivers to this source.'] })
      );
      const result = await client.sources.connect('stripe', {
        provider: 'stripe',
        credential: KEY,
        events: ['invoice.paid'],
      });
      expect(call()).toEqual({
        method: 'PUT',
        path: '/api/sources/stripe/connection',
        query: {},
        body: { provider: 'stripe', credential: KEY, events: ['invoice.paid'] },
      });
      expect(result.connection).toEqual(CONNECTION);
      expect(result.warnings).toEqual(['Another webhook delivers to this source.']);
    });

    it('connect sends the GitHub target and defaults warnings to []', async () => {
      const github = {
        ...CONNECTION,
        provider: 'github',
        environment: 'live',
        githubTarget: { kind: 'repo', owner: 'acme', repo: 'api' },
      };
      mockFetch.mockResolvedValueOnce(response(201, { connection: github }));
      const result = await client.sources.connect('gh', {
        provider: 'github',
        credential: 'github_pat_x',
        githubRepository: 'acme/api',
      });
      expect(call().body).toEqual({ provider: 'github', credential: 'github_pat_x', githubRepository: 'acme/api' });
      expect(result.warnings).toEqual([]);
      expect(result.connection.githubTarget).toEqual({ kind: 'repo', owner: 'acme', repo: 'api' });
    });

    it('updateConnection PATCHes and unwraps the connection', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { connection: { ...CONNECTION, reconcileEnabled: false } }));
      const updated = await client.sources.updateConnection('stripe', { reconcileEnabled: false });
      expect(call()).toMatchObject({
        method: 'PATCH',
        path: '/api/sources/stripe/connection',
        body: { reconcileEnabled: false },
      });
      expect(updated.reconcileEnabled).toBe(false);
    });

    it('disconnect DELETEs and returns what became of the webhook', async () => {
      const result = { success: true, remoteRemoved: false, retrying: true, message: null };
      mockFetch.mockResolvedValueOnce(response(200, result));
      expect(await client.sources.disconnect('stripe')).toEqual(result);
      expect(call()).toMatchObject({ method: 'DELETE', path: '/api/sources/stripe/connection', body: undefined });
    });

    it('runRecovery POSTs with no body', async () => {
      mockFetch.mockResolvedValueOnce(response(202, { queued: true }));
      expect(await client.sources.runRecovery('stripe')).toEqual({ queued: true });
      expect(call()).toMatchObject({ method: 'POST', path: '/api/sources/stripe/connection/reconcile', body: undefined });
    });

    it('listRecoveryItems sends status and limit and unwraps the items', async () => {
      const item = {
        providerEventId: 'evt_1',
        method: 'self_ingest',
        status: 'recovered',
        attempts: 1,
        providerRef: null,
        eventId: '5f0e8d4c-1111-4c1d-9f5e-2d6c1a7b3e40',
        firstSeenAt: '2026-11-27T12:00:00.000Z',
        lastAttemptAt: '2026-11-27T12:00:01.000Z',
        recoveredAt: '2026-11-27T12:00:01.000Z',
      };
      mockFetch.mockResolvedValueOnce(response(200, { items: [item] }));
      expect(await client.sources.listRecoveryItems('stripe', { status: 'recovered', limit: 10 })).toEqual([item]);
      expect(call()).toMatchObject({
        method: 'GET',
        path: '/api/sources/stripe/connection/items',
        query: { status: 'recovered', limit: '10' },
      });
    });

    it('listRecoveryItems sends no query by default', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { items: [] }));
      expect(await client.sources.listRecoveryItems('stripe')).toEqual([]);
      expect(call().query).toEqual({});
    });
  });

  describe('models', () => {
    it('reads Source.connection from get and list, and values this package does not know', async () => {
      const summary = { provider: 'stripe', status: 'active', environment: 'live', reconcileEnabled: true };
      mockFetch.mockResolvedValueOnce(response(200, { source: { id: 's1', connection: summary } }));
      expect((await client.sources.get('s1')).connection).toEqual(summary);

      const newer = { provider: 'shopify', status: 'paused', environment: 'staging', reconcileEnabled: false };
      mockFetch.mockResolvedValueOnce(
        response(200, {
          sources: [{ id: 's1', connection: newer }, { id: 's2', connection: null }],
          pagination: { total: 2, page: 1, pageSize: 20 },
        })
      );
      const list = await client.sources.list();
      expect(list.data.map((s) => s.connection)).toEqual([newer, null]);
    });

    it('reads EventDetail.recovery and the debug event recovery', async () => {
      const recovery = { method: 'redelivery', recoveredAt: '2026-11-27T12:00:00.000Z' };
      mockFetch.mockResolvedValueOnce(response(200, { event: { id: 'e1', recovery }, payload: {}, deliveries: [] }));
      expect((await client.events.get('e1')).recovery).toEqual(recovery);

      mockFetch.mockResolvedValueOnce(response(200, { event: { id: 'e1', recovery: null }, deliveries: [], debug: { curlCommand: null } }));
      expect((await client.events.debug('e1')).event.recovery).toBeNull();
    });
  });

  describe('errors', () => {
    it('keeps the code of a provider refusal', async () => {
      mockFetch.mockResolvedValueOnce(
        response(422, { error: 'Stripe refused the key', code: 'PROVIDER_CREDENTIAL_INVALID' })
      );
      const err: any = await client.sources.connect('stripe', { provider: 'stripe', credential: KEY }).catch((e) => e);
      expect(err).toBeInstanceOf(HookbaseValidationError);
      expect(err.status).toBe(422);
      expect(err.code).toBe('PROVIDER_CREDENTIAL_INVALID');
    });

    it('exposes the reason of a refused recovery run', async () => {
      mockFetch.mockResolvedValueOnce(
        response(409, { error: 'A run finished in the last 5 minutes', code: 'RECONCILE_REFUSED', reason: 'too_soon' })
      );
      const err: any = await client.sources.runRecovery('stripe').catch((e) => e);
      expect(err).toBeInstanceOf(HookbaseApiError);
      expect(err.status).toBe(409);
      expect(err.code).toBe('RECONCILE_REFUSED');
      expect(err.reason).toBe('too_soon');
      expect(err.retryAfter).toBeUndefined();
    });

    it('takes retryAfter from the body when Retry-After is hidden (CORS)', async () => {
      mockFetch.mockResolvedValueOnce(
        response(429, { error: 'Too many connect attempts', code: 'RATE_LIMITED', retryAfter: 1800 })
      );
      const err: any = await client.sources.connect('stripe', { provider: 'stripe', credential: KEY }).catch((e) => e);
      expect(err).toBeInstanceOf(HookbaseRateLimitError);
      expect(err.code).toBe('RATE_LIMITED');
      expect(err.retryAfter).toBe(1800);
    });

    it('prefers the Retry-After header to the body', async () => {
      mockFetch.mockResolvedValueOnce(
        response(429, { error: 'slow', code: 'PROVIDER_RATE_LIMITED', retryAfter: 1800 }, { 'retry-after': '1700' })
      );
      const err: any = await client.sources.connect('stripe', { provider: 'stripe', credential: KEY }).catch((e) => e);
      expect(err.retryAfter).toBe(1700);
    });
  });

  // A repeated PUT /connection (or a PATCH with a key) after a failure whose outcome is unknown can
  // register a second webhook at the provider and spends the 10/hour connect limit.
  describe('no retry after an ambiguous failure', () => {
    const retrying = () => new Hookbase({ apiKey: 'k', fetch: mockFetch, retries: 3 });
    const settle = async <T>(promise: Promise<T>) => {
      const caught = promise.catch((e: unknown) => e);
      await vi.runAllTimersAsync();
      return caught;
    };

    it('connect is attempted once on a 503 CONNECT_OUTCOME_UNKNOWN', async () => {
      vi.useFakeTimers();
      mockFetch.mockResolvedValue(
        response(503, { error: 'Could not confirm the connect finished', code: 'CONNECT_OUTCOME_UNKNOWN' })
      );
      const err: any = await settle(
        retrying().sources.connect('stripe', { provider: 'stripe', credential: KEY }, { retries: 3 })
      );
      expect(err).toBeInstanceOf(HookbaseApiError);
      expect(err.code).toBe('CONNECT_OUTCOME_UNKNOWN');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('connect is attempted once on a timeout', async () => {
      const fetchFn = vi.fn(hangingFetch());
      const c = new Hookbase({ apiKey: 'k', fetch: fetchFn as unknown as typeof fetch, retries: 3, timeout: 20 });
      await expect(c.sources.connect('stripe', { provider: 'stripe', credential: KEY })).rejects.toBeInstanceOf(
        HookbaseTimeoutError
      );
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('connect is attempted once on a dropped connection', async () => {
      vi.useFakeTimers();
      mockFetch.mockRejectedValue(new TypeError('fetch failed'));
      await settle(retrying().sources.connect('stripe', { provider: 'stripe', credential: KEY }));
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('connect still retries a 429', async () => {
      vi.useFakeTimers();
      mockFetch
        .mockResolvedValueOnce(response(429, { error: 'slow down', code: 'RATE_LIMITED', retryAfter: 2 }, { 'retry-after': '2' }))
        .mockResolvedValueOnce(response(201, { connection: CONNECTION, warnings: [] }));
      const result: any = await settle(retrying().sources.connect('stripe', { provider: 'stripe', credential: KEY }));
      expect(result.connection).toEqual(CONNECTION);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('updateConnection with a credential is attempted once on a 502', async () => {
      vi.useFakeTimers();
      mockFetch.mockResolvedValue(response(502, { error: 'Stripe is unavailable', code: 'PROVIDER_UNAVAILABLE' }));
      const err: any = await settle(retrying().sources.updateConnection('stripe', { credential: KEY }));
      expect(err.code).toBe('PROVIDER_UNAVAILABLE');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('updateConnection with a credential still retries a 429', async () => {
      vi.useFakeTimers();
      mockFetch
        .mockResolvedValueOnce(response(429, { error: 'slow down' }, { 'retry-after': '1' }))
        .mockResolvedValueOnce(response(200, { connection: CONNECTION }));
      expect(await settle(retrying().sources.updateConnection('stripe', { credential: KEY }))).toEqual(CONNECTION);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('updateConnection with only reconcileEnabled retries a 503 as usual', async () => {
      vi.useFakeTimers();
      mockFetch
        .mockResolvedValueOnce(response(503, { error: 'unavailable' }))
        .mockResolvedValueOnce(response(200, { connection: CONNECTION }));
      expect(await settle(retrying().sources.updateConnection('stripe', { reconcileEnabled: true }))).toEqual(CONNECTION);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('getConnection still retries a 503', async () => {
      vi.useFakeTimers();
      mockFetch
        .mockResolvedValueOnce(response(503, { error: 'unavailable' }))
        .mockResolvedValueOnce(response(200, { connection: CONNECTION }));
      expect(await settle(retrying().sources.getConnection('stripe'))).toEqual(CONNECTION);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('the flag is per request: a PUT through request() still retries a 503', async () => {
      vi.useFakeTimers();
      mockFetch
        .mockResolvedValueOnce(response(503, { error: 'unavailable' }))
        .mockResolvedValueOnce(response(200, { ok: true }));
      expect(await settle(retrying().request('PUT', '/api/sources/stripe/connection', { body: {} }))).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('the provider key is never printed', () => {
    it('debug mode logs the connect body with the credential redacted', async () => {
      const lines: string[] = [];
      const capture = (...args: unknown[]) => {
        lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
      };
      for (const level of ['log', 'info', 'debug', 'warn', 'error'] as const) {
        vi.spyOn(console, level).mockImplementation(capture);
      }
      vi.useFakeTimers();
      const debugClient = new Hookbase({ apiKey: 'k', fetch: mockFetch, retries: 2, debug: true });
      mockFetch
        .mockResolvedValueOnce(response(429, { error: 'slow down' }, { 'retry-after': '1' }))
        .mockResolvedValueOnce(response(400, { error: 'That is a full secret key', code: 'INVALID_CREDENTIAL' }))
        .mockResolvedValueOnce(response(502, { error: 'Stripe is unavailable', code: 'PROVIDER_UNAVAILABLE' }));

      const first = debugClient.sources
        .connect('stripe', { provider: 'stripe', credential: KEY, events: ['invoice.paid'] })
        .catch((e: Error) => e);
      await vi.runAllTimersAsync();
      const err = await first;
      const second = await debugClient.sources.updateConnection('stripe', { credential: KEY }).catch((e: Error) => e);

      const output = lines.join('\n');
      expect(output).toContain('[Hookbase] PUT');
      expect(output).toContain('"provider": "stripe"');
      expect(output).toContain('invoice.paid');
      expect(output).toContain(`"credential": "${REDACTED}"`);
      expect(output).not.toContain(KEY);
      // Not in the errors either.
      for (const e of [err, second] as Error[]) {
        expect(e).toBeInstanceOf(HookbaseApiError);
        expect(`${e.message} ${String(e)} ${JSON.stringify(e)}`).not.toContain(KEY);
      }
      // The request itself still carries the key.
      expect(JSON.parse(mockFetch.mock.calls[0][1].body).credential).toBe(KEY);
    });

    it('redacts the other secrets request bodies carry', () => {
      const out = stringifyRedacted({
        name: 'Orders',
        signingSecret: 'whsec_abc',
        verifyToken: 'vt_abc',
        rejectInvalidSignatures: true,
        authType: 'bearer',
        authConfig: { token: 'tok_abc' },
        headers: { Authorization: 'Bearer abc', 'X-Api-Key': 'key_abc', 'X-Trace': 'keep' },
        endpointHeaders: [{ name: 'Authorization', value: 'Bearer def' }, { name: 'X-Trace', value: 'keep2' }],
        config: { bucket: 'b', accessKeyId: 'AKIA_abc', secretAccessKey: 'sak_abc', serviceAccountKey: '{"k":1}', accountKey: 'ak_abc' },
        cleared: { signingSecret: null },
        list: [{ credential: 'rk_live_abc' }],
      })!;
      for (const secret of ['whsec_abc', 'vt_abc', 'tok_abc', 'Bearer abc', 'key_abc', 'Bearer def', 'AKIA_abc', 'sak_abc', '"k"', 'ak_abc', 'rk_live_abc']) {
        expect(out).not.toContain(secret);
      }
      const parsed = JSON.parse(out);
      expect(parsed).toMatchObject({
        name: 'Orders',
        rejectInvalidSignatures: true,
        authType: 'bearer',
        authConfig: REDACTED,
        headers: { 'X-Trace': 'keep' },
        endpointHeaders: [{ name: 'Authorization', value: REDACTED }, { name: 'X-Trace', value: 'keep2' }],
        config: { bucket: 'b' },
        cleared: { signingSecret: null },
      });
    });

    it('matches secret keys however they are spelled, and leaves ordinary ones', () => {
      for (const key of ['credential', 'signingSecret', 'secret', 'x-api-key', 'api_key', 'Authorization', 'password', 'privateKey']) {
        expect(isSecretKey(key)).toBe(true);
      }
      for (const key of ['provider', 'events', 'name', 'url', 'reconcileEnabled', 'githubRepository', 'author']) {
        expect(isSecretKey(key)).toBe(false);
      }
    });
  });
});
