import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hookbase } from '../client';
import { HookbaseValidationError } from '../errors';
import { REDACTED } from '../redact';
import type { Source, SourceVerificationMethod } from '../types';

/**
 * Source header auth (api migration 0154): `verificationMethod` and `verificationHeader` on
 * sources. Shapes follow `createSourceSchema`, `updateSourceSchema`, `resolveVerification` and the
 * response mapper in api/src/routes/sources.ts.
 */
function response(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(body),
  };
}

const TOKEN = 'tok_9f8e7d6c5b4a39281706';

describe('source header auth', () => {
  const mockFetch = vi.fn();
  let client: Hookbase;

  beforeEach(() => {
    mockFetch.mockReset();
    client = new Hookbase({ apiKey: 'k', fetch: mockFetch, retries: 0 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const call = (i = 0) => {
    const [rawUrl, init] = mockFetch.mock.calls[i] as [string, RequestInit];
    const url = new URL(rawUrl);
    return {
      method: init.method,
      path: url.pathname,
      body: init.body === undefined ? undefined : JSON.parse(init.body as string),
    };
  };

  it('create sends the method, header and credential and reads them back', async () => {
    mockFetch.mockResolvedValueOnce(
      response(201, {
        source: {
          id: 's1',
          slug: 'orders',
          verificationMethod: 'header',
          verificationHeader: 'x-webhook-token',
          rejectInvalidSignatures: true,
          signingSecret: TOKEN,
        },
      })
    );
    const created = await client.sources.create({
      name: 'Orders',
      slug: 'orders',
      verificationMethod: 'header',
      verificationHeader: 'X-Webhook-Token',
      signingSecret: TOKEN,
    });
    expect(call()).toMatchObject({
      method: 'POST',
      path: '/api/sources',
      body: {
        name: 'Orders',
        slug: 'orders',
        verificationMethod: 'header',
        verificationHeader: 'X-Webhook-Token',
        signingSecret: TOKEN,
      },
    });
    expect(created.verificationMethod).toBe('header');
    expect(created.verificationHeader).toBe('x-webhook-token');
  });

  it('create without them sends neither (the API uses the signature)', async () => {
    mockFetch.mockResolvedValueOnce(
      response(201, { source: { id: 's1', verificationMethod: 'signature', verificationHeader: null } })
    );
    const created = await client.sources.create({ name: 'Stripe', slug: 'stripe', provider: 'stripe' });
    expect(call().body).toEqual({ name: 'Stripe', slug: 'stripe', provider: 'stripe' });
    expect(created.verificationMethod).toBe('signature');
    expect(created.verificationHeader).toBeNull();
  });

  it('get and list read both fields, including a method this package does not know', async () => {
    mockFetch.mockResolvedValueOnce(
      response(200, { source: { id: 's1', verificationMethod: 'basic', verificationHeader: null } })
    );
    const one = await client.sources.get('s1');
    expect([one.verificationMethod, one.verificationHeader]).toEqual(['basic', null]);

    mockFetch.mockResolvedValueOnce(
      response(200, {
        sources: [
          { id: 's1', verificationMethod: 'signature', verificationHeader: null },
          { id: 's2', verificationMethod: 'header', verificationHeader: 'x-api-token' },
          { id: 's3', verificationMethod: 'mtls', verificationHeader: null },
        ],
        pagination: { total: 3, page: 1, pageSize: 20 },
      })
    );
    const list = await client.sources.list();
    expect(list.data.map((s) => [s.verificationMethod, s.verificationHeader])).toEqual([
      ['signature', null],
      ['header', 'x-api-token'],
      ['mtls', null],
    ]);
  });

  it('an unknown method is accepted as a string on input', () => {
    const future: SourceVerificationMethod = 'hmac-jwt';
    expect(future).toBe('hmac-jwt');
  });

  it('update sends only the fields set, and an explicit null to clear the header', async () => {
    mockFetch.mockResolvedValue(response(200, { success: true }));

    await client.sources.update('s1', { name: 'Renamed' });
    expect(call(0)).toMatchObject({ method: 'PATCH', path: '/api/sources/s1', body: { name: 'Renamed' } });
    expect(call(0).body).not.toHaveProperty('verificationMethod');
    expect(call(0).body).not.toHaveProperty('verificationHeader');

    await client.sources.update('s1', { verificationMethod: 'bearer', verificationHeader: null });
    expect(call(1).body).toEqual({ verificationMethod: 'bearer', verificationHeader: null });

    await client.sources.update('s1', { verificationMethod: 'header', verificationHeader: 'X-Api-Token' });
    expect(call(2).body).toEqual({ verificationMethod: 'header', verificationHeader: 'X-Api-Token' });

    await client.sources.update('s1', { verificationMethod: undefined, verificationHeader: undefined, isActive: true });
    expect(call(3).body).toEqual({ isActive: true });
  });

  it('import passes both fields through', async () => {
    mockFetch.mockResolvedValueOnce(response(200, { success: true, summary: { imported: 1 } }));
    const source: Partial<Source> = {
      name: 'Orders',
      slug: 'orders',
      verificationMethod: 'header',
      verificationHeader: 'x-webhook-token',
    };
    await client.sources.import({ sources: [source] });
    expect(call().body).toEqual({ sources: [source], conflictStrategy: 'skip' });
  });

  it("surfaces the API's refusal as a validation error with its message", async () => {
    const message =
      'verificationMethod "header" needs verificationHeader: the header the sender puts the token in, e.g. X-Webhook-Token.';
    mockFetch.mockResolvedValueOnce(response(400, { error: message }));
    const err: any = await client.sources.update('s1', { verificationMethod: 'header' }).catch((e) => e);
    expect(err).toBeInstanceOf(HookbaseValidationError);
    expect(err.message).toBe(message);

    mockFetch.mockResolvedValueOnce(
      response(400, {
        error: 'aws-sns is verified with the key it publishes, so it can\'t use bearer auth. Keep verificationMethod "signature".',
      })
    );
    const sns: any = await client.sources
      .create({ name: 'SNS', slug: 'sns', provider: 'aws-sns', verificationMethod: 'bearer' })
      .catch((e) => e);
    expect(sns).toBeInstanceOf(HookbaseValidationError);
    expect(sns.message).toContain('aws-sns');
  });

  it('debug mode logs the method and header but never the credential', async () => {
    const lines: string[] = [];
    const capture = (...args: unknown[]) => {
      lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    };
    for (const level of ['log', 'info', 'debug', 'warn', 'error'] as const) {
      vi.spyOn(console, level).mockImplementation(capture);
    }
    const debugClient = new Hookbase({ apiKey: 'k', fetch: mockFetch, retries: 0, debug: true });
    mockFetch
      .mockResolvedValueOnce(response(201, { source: { id: 's1', signingSecret: TOKEN } }))
      .mockResolvedValueOnce(response(200, { success: true }));

    await debugClient.sources.create({
      name: 'Orders',
      slug: 'orders',
      verificationMethod: 'header',
      verificationHeader: 'X-Webhook-Token',
      signingSecret: TOKEN,
    });
    await debugClient.sources.update('s1', { verificationMethod: 'bearer', verificationHeader: null, signingSecret: TOKEN });

    const output = lines.join('\n');
    expect(output).toContain('"verificationMethod": "header"');
    expect(output).toContain('"verificationHeader": "X-Webhook-Token"');
    expect(output).toContain('"verificationMethod": "bearer"');
    expect(output).toContain(`"signingSecret": "${REDACTED}"`);
    expect(output).not.toContain(TOKEN);
  });
});
