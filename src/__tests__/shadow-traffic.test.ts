import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hookbase } from '../client';
import { HookbaseApiError, HookbaseForbiddenError, HookbaseNotFoundError, HookbaseValidationError } from '../errors';
import type { Destination, Route, ShadowDelivery, UpdateDestinationInput, UpdateRouteInput } from '../types';

/**
 * Shadow traffic (api B6, migration 0153): `Destination.purpose`, `Route.mode` and
 * `Route.sampleRate`, `GET /api/routes/:id/shadow-deliveries`, and the debug route entries' `mode`
 * and `sampleRate`. Shapes follow api/src/routes/destinations.ts, routes.ts (`routeModeFields`,
 * the shadow-deliveries handler) and events.ts.
 */
function response(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(body),
  };
}

const ROUTE_ID = '7c1d2e3f-4a5b-4c6d-8e7f-901a2b3c4d5e';
const SHADOW_DEST_ID = '55555555-5555-4555-8555-555555555555';

const COPY: ShadowDelivery = {
  id: '0f8e7d6c-5b4a-4938-8271-605f4e3d2c1b',
  eventId: '11111111-2222-4333-8444-555555555555',
  routeId: ROUTE_ID,
  destinationId: SHADOW_DEST_ID,
  status: 'delivered',
  reason: null,
  statusCode: 200,
  latencyMs: 182,
  error: null,
  responseExcerpt: '{"ok":true}',
  scrubbedValues: 4,
  createdAt: '2026-12-04T10:00:00.000Z',
  completedAt: '2026-12-04T10:00:00.182Z',
};

describe('shadow traffic', () => {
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
      query: Object.fromEntries(url.searchParams),
      body: init.body === undefined ? undefined : JSON.parse(init.body as string),
    };
  };

  describe('destinations: purpose', () => {
    it('create sends purpose shadow and reads it back', async () => {
      mockFetch.mockResolvedValueOnce(
        response(201, {
          destination: { id: SHADOW_DEST_ID, type: 'http', purpose: 'shadow', signingSecret: 'whsec_x' },
        })
      );
      const created = await client.destinations.create({
        name: 'Stripe handler (my laptop)',
        type: 'http',
        url: 'https://api.hookbase.app/t/my-laptop/webhooks/stripe',
        purpose: 'shadow',
      });
      expect(call()).toMatchObject({
        method: 'POST',
        path: '/api/destinations',
        body: {
          name: 'Stripe handler (my laptop)',
          slug: 'stripe-handler-my-laptop',
          type: 'http',
          url: 'https://api.hookbase.app/t/my-laptop/webhooks/stripe',
          purpose: 'shadow',
        },
      });
      expect(created.purpose).toBe('shadow');
    });

    it('create without purpose sends none (the API makes a live destination)', async () => {
      mockFetch.mockResolvedValueOnce(response(201, { destination: { id: 'd1', purpose: 'live' } }));
      const created = await client.destinations.create({ name: 'Orders', url: 'https://orders.example.com/h' });
      expect(call().body).not.toHaveProperty('purpose');
      expect(created.purpose).toBe('live');
    });

    it('get and list read purpose, including a value this package does not know', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { destination: { id: 'd1', purpose: 'shadow' } }));
      expect((await client.destinations.get('d1')).purpose).toBe('shadow');

      mockFetch.mockResolvedValueOnce(
        response(200, {
          destinations: [
            { id: 'd1', purpose: 'live' },
            { id: 'd2', purpose: 'canary' },
          ],
          pagination: { total: 2, page: 1, pageSize: 20 },
        })
      );
      const list = await client.destinations.list();
      expect(list.data.map((d) => d.purpose)).toEqual(['live', 'canary']);
    });

    it('update leaves purpose out unless it is set', async () => {
      mockFetch.mockResolvedValue(response(200, { success: true }));
      await client.destinations.update('d1', { name: 'Renamed' });
      expect(call(0).body).toEqual({ name: 'Renamed' });

      const unset: UpdateDestinationInput = { name: 'Renamed', purpose: undefined };
      await client.destinations.update('d1', unset);
      expect(call(1).body).toEqual({ name: 'Renamed' });

      await client.destinations.update('d1', { name: 'Renamed', purpose: 'shadow' });
      expect(call(2).body).toEqual({ name: 'Renamed', purpose: 'shadow' });
    });

    it('import passes purpose through', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { success: true, summary: { imported: 1 } }));
      const shadow: Partial<Destination> = { name: 'Preview', slug: 'preview', type: 'http', purpose: 'shadow' };
      await client.destinations.import({ destinations: [shadow] });
      expect(call().body).toEqual({ destinations: [shadow], conflictStrategy: 'skip' });
    });

    it('a purpose change keeps the 409 PURPOSE_IMMUTABLE code', async () => {
      mockFetch.mockResolvedValueOnce(
        response(409, {
          error: 'A destination\'s purpose can\'t change (this one is "live"). Create a new destination instead.',
          code: 'PURPOSE_IMMUTABLE',
        })
      );
      const err: any = await client.destinations.update('d1', { purpose: 'shadow' }).catch((e) => e);
      expect(err).toBeInstanceOf(HookbaseApiError);
      expect(err.status).toBe(409);
      expect(err.code).toBe('PURPOSE_IMMUTABLE');
    });

    it('surfaces the shadow destination refusals with their codes', async () => {
      mockFetch.mockResolvedValueOnce(
        response(400, { error: 'A shadow destination must be an HTTP destination (type "http")', code: 'SHADOW_DESTINATION_HTTP_ONLY' })
      );
      const http: any = await client.destinations
        .create({ name: 'S3 shadow', type: 's3', purpose: 'shadow' })
        .catch((e) => e);
      expect(http).toBeInstanceOf(HookbaseValidationError);
      expect(http.code).toBe('SHADOW_DESTINATION_HTTP_ONLY');

      mockFetch.mockResolvedValueOnce(
        response(403, { error: 'Shadow routes are available on Pro and Business plans', code: 'FEATURE_DISABLED' })
      );
      const plan: any = await client.destinations
        .create({ name: 'Preview', url: 'https://preview.example.com/h', purpose: 'shadow' })
        .catch((e) => e);
      expect(plan).toBeInstanceOf(HookbaseForbiddenError);
      expect(plan.code).toBe('FEATURE_DISABLED');
    });
  });

  describe('routes: mode and sampleRate', () => {
    it('create sends sampleRate and reads mode and sampleRate back', async () => {
      mockFetch.mockResolvedValueOnce(
        response(201, { route: { id: ROUTE_ID, destinationId: SHADOW_DEST_ID, mode: 'shadow', sampleRate: 0.05 } })
      );
      const route = await client.routes.create({
        name: 'Stripe to my laptop',
        sourceId: 'src_1',
        destinationId: SHADOW_DEST_ID,
        sampleRate: 0.05,
      });
      expect(call()).toMatchObject({
        method: 'POST',
        path: '/api/routes',
        body: { name: 'Stripe to my laptop', sourceId: 'src_1', destinationId: SHADOW_DEST_ID, sampleRate: 0.05 },
      });
      expect(route.mode).toBe('shadow');
      expect(route.sampleRate).toBe(0.05);
    });

    it('create without sampleRate sends none; a shadow route then reads back 1', async () => {
      mockFetch.mockResolvedValueOnce(response(201, { route: { id: ROUTE_ID, mode: 'shadow', sampleRate: 1 } }));
      const route = await client.routes.create({ name: 'All', sourceId: 'src_1', destinationId: SHADOW_DEST_ID });
      expect(call().body).not.toHaveProperty('sampleRate');
      expect(call().body).not.toHaveProperty('mode');
      expect(route.sampleRate).toBe(1);
    });

    it('get reads a shadow route; list reads a live route with a null sampleRate and an unknown mode', async () => {
      mockFetch.mockResolvedValueOnce(
        response(200, { route: { id: ROUTE_ID, filterConditions: null, mode: 'shadow', sampleRate: 0.25 } })
      );
      const shadow = await client.routes.get(ROUTE_ID);
      expect(shadow.mode).toBe('shadow');
      expect(shadow.sampleRate).toBe(0.25);

      mockFetch.mockResolvedValueOnce(
        response(200, {
          routes: [
            { id: 'r1', filterConditions: null, mode: 'live', sampleRate: null },
            { id: 'r2', filterConditions: null, mode: 'mirror', sampleRate: 0.5 },
          ],
          pagination: { total: 2, page: 1, pageSize: 20 },
        })
      );
      const list = await client.routes.list();
      const [live, future] = list.data;
      expect(live.mode).toBe('live');
      expect(live.sampleRate).toBeNull();
      expect(future.mode).toBe('mirror');
      expect(future.sampleRate).toBe(0.5);
    });

    it('update sends sampleRate only when it is set', async () => {
      mockFetch.mockResolvedValue(response(200, { success: true }));
      await client.routes.update(ROUTE_ID, { name: 'Renamed' });
      expect(call(0)).toMatchObject({ method: 'PATCH', path: `/api/routes/${ROUTE_ID}`, body: { name: 'Renamed' } });
      expect(call(0).body).not.toHaveProperty('sampleRate');

      const unset: UpdateRouteInput = { isActive: false, sampleRate: undefined };
      await client.routes.update(ROUTE_ID, unset);
      expect(call(1).body).toEqual({ isActive: false });

      await client.routes.update(ROUTE_ID, { sampleRate: 0.5 });
      expect(call(2).body).toEqual({ sampleRate: 0.5 });
    });

    it('keeps the codes of the sample-rate and purpose refusals', async () => {
      const cases: Array<[number, string, string]> = [
        [400, 'SAMPLE_RATE_NOT_ALLOWED', 'sampleRate applies only to a route to a shadow destination; a live route delivers every matching event'],
        [400, 'SAMPLE_RATE_INVALID', 'sampleRate must be a number from 0.0001 to 1 (the share of matching events copied)'],
        [400, 'SHADOW_ROUTE_FAILOVER', "A shadow route can't have failover destinations"],
        [409, 'ROUTE_PURPOSE_CONFLICT', "A route can't move between a live and a shadow destination; create a new route instead"],
      ];
      for (const [status, code, message] of cases) {
        mockFetch.mockResolvedValueOnce(response(status, { error: message, code }));
        const err: any = await client.routes.update(ROUTE_ID, { sampleRate: 2 }).catch((e) => e);
        expect(err).toBeInstanceOf(HookbaseApiError);
        expect(err.status).toBe(status);
        expect(err.code).toBe(code);
        expect(err.message).toBe(message);
      }
    });

    it('import passes sampleRate through', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { success: true, summary: { imported: 1 } }));
      const route: Partial<Route> = { name: 'Preview copy', sampleRate: 0.1 };
      await client.routes.import({ routes: [route] });
      expect(call().body).toEqual({ routes: [route], conflictStrategy: 'skip' });
    });
  });

  describe('routes.listShadowDeliveries', () => {
    it('GETs the log with limit and cursor and maps the page', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { shadowDeliveries: [COPY], nextCursor: 'cur_2' }));
      const page = await client.routes.listShadowDeliveries('route/1', { limit: 1, cursor: 'cur_1' });
      expect(call()).toMatchObject({
        method: 'GET',
        path: '/api/routes/route%2F1/shadow-deliveries',
        query: { limit: '1', cursor: 'cur_1' },
        body: undefined,
      });
      expect(page).toEqual({ data: [COPY], total: 1, limit: 1, offset: 0, hasMore: true, cursor: 'cur_2' });
    });

    it('sends no query by default and reads the last page', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { shadowDeliveries: [COPY], nextCursor: null }));
      const page = await client.routes.listShadowDeliveries(ROUTE_ID);
      expect(call().query).toEqual({});
      expect(page.hasMore).toBe(false);
      expect(page.cursor).toBeNull();
      expect(page.limit).toBe(50);
    });

    it('reads an empty page (a live route, or a shadow route with no copies yet)', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { shadowDeliveries: [], nextCursor: null }));
      const page = await client.routes.listShadowDeliveries(ROUTE_ID);
      expect(page.data).toEqual([]);
      expect(page.hasMore).toBe(false);
      expect(page.cursor).toBeNull();
    });

    it('keeps every field, null ones and status and reason values this package does not know', async () => {
      const skipped: ShadowDelivery = {
        ...COPY,
        id: 'c2',
        status: 'skipped',
        reason: 'expired',
        statusCode: null,
        latencyMs: null,
        responseExcerpt: null,
        scrubbedValues: null,
        completedAt: '2026-12-04T10:20:00.000Z',
      };
      const failed: ShadowDelivery = { ...COPY, id: 'c3', status: 'failed', reason: 'http_status', statusCode: 502, error: 'Bad gateway' };
      const unknown: ShadowDelivery = { ...COPY, id: 'c4', status: 'unknown', reason: null, completedAt: null };
      const future = { ...COPY, id: 'c5', status: 'quarantined', reason: 'scrubber_v2_refused' };
      mockFetch.mockResolvedValueOnce(
        response(200, { shadowDeliveries: [skipped, failed, unknown, future], nextCursor: null })
      );
      const page = await client.routes.listShadowDeliveries(ROUTE_ID);
      expect(page.data).toEqual([skipped, failed, unknown, future]);
      expect(page.data.map((d) => [d.status, d.reason])).toEqual([
        ['skipped', 'expired'],
        ['failed', 'http_status'],
        ['unknown', null],
        ['quarantined', 'scrubber_v2_refused'],
      ]);
    });

    it('a response without the fields reads as an empty last page', async () => {
      mockFetch.mockResolvedValueOnce(response(200, {}));
      const page = await client.routes.listShadowDeliveries(ROUTE_ID);
      expect(page).toMatchObject({ data: [], hasMore: false, cursor: null });
    });

    it('throws HookbaseNotFoundError for an unknown route', async () => {
      mockFetch.mockResolvedValueOnce(response(404, { error: 'Route not found' }));
      await expect(client.routes.listShadowDeliveries('nope')).rejects.toBeInstanceOf(HookbaseNotFoundError);
    });

    it("debug mode doesn't print the receiver's text (responseExcerpt, error)", async () => {
      const lines: string[] = [];
      const capture = (...args: unknown[]) => {
        lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
      };
      for (const level of ['log', 'info', 'debug', 'warn', 'error'] as const) {
        vi.spyOn(console, level).mockImplementation(capture);
      }
      const debugClient = new Hookbase({ apiKey: 'k', fetch: mockFetch, retries: 0, debug: true });
      const excerpt = 'RECEIVER_BODY_6f1c';
      const error = 'RECEIVER_ERROR_8a2d';
      mockFetch.mockResolvedValueOnce(
        response(200, { shadowDeliveries: [{ ...COPY, status: 'failed', responseExcerpt: excerpt, error }], nextCursor: null })
      );
      const page = await debugClient.routes.listShadowDeliveries(ROUTE_ID, { limit: 10 });
      expect(page.data[0].responseExcerpt).toBe(excerpt);
      const output = lines.join('\n');
      expect(output).toContain(`/api/routes/${ROUTE_ID}/shadow-deliveries`);
      expect(output).not.toContain(excerpt);
      expect(output).not.toContain(error);
    });

    it('keeps the INVALID_CURSOR code', async () => {
      mockFetch.mockResolvedValueOnce(response(400, { error: 'Invalid cursor', code: 'INVALID_CURSOR' }));
      const err: any = await client.routes.listShadowDeliveries(ROUTE_ID, { cursor: 'forged' }).catch((e) => e);
      expect(err).toBeInstanceOf(HookbaseValidationError);
      expect(err.code).toBe('INVALID_CURSOR');
    });
  });

  describe('routes.listAllShadowDeliveries', () => {
    const collect = async <T>(it: AsyncIterable<T>) => {
      const out: T[] = [];
      for await (const item of it) out.push(item);
      return out;
    };

    it('follows the cursor to the last page, 100 entries a request', async () => {
      const second = { ...COPY, id: 'c2' };
      const third = { ...COPY, id: 'c3' };
      mockFetch
        .mockResolvedValueOnce(response(200, { shadowDeliveries: [COPY, second], nextCursor: 'cur_a' }))
        .mockResolvedValueOnce(response(200, { shadowDeliveries: [third], nextCursor: null }));
      const all = await collect(client.routes.listAllShadowDeliveries(ROUTE_ID));
      expect(all.map((d) => d.id)).toEqual([COPY.id, 'c2', 'c3']);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(call(0).query).toEqual({ limit: '100' });
      expect(call(1).query).toEqual({ limit: '100', cursor: 'cur_a' });
    });

    it('starts from the given cursor, keeps the given limit, and stops on an empty page', async () => {
      mockFetch
        .mockResolvedValueOnce(response(200, { shadowDeliveries: [COPY], nextCursor: 'cur_b' }))
        .mockResolvedValueOnce(response(200, { shadowDeliveries: [], nextCursor: null }));
      const all = await collect(client.routes.listAllShadowDeliveries(ROUTE_ID, { limit: 1, cursor: 'cur_a' }));
      expect(all).toEqual([COPY]);
      expect(call(0).query).toEqual({ limit: '1', cursor: 'cur_a' });
      expect(call(1).query).toEqual({ limit: '1', cursor: 'cur_b' });
    });

    it('yields nothing for an empty log', async () => {
      mockFetch.mockResolvedValueOnce(response(200, { shadowDeliveries: [], nextCursor: null }));
      expect(await collect(client.routes.listAllShadowDeliveries(ROUTE_ID))).toEqual([]);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('events.debug route entries', () => {
    it('reads mode and sampleRate, null on a live route, and the shadow note', async () => {
      const live = { routeId: 'r1', routeName: 'Production', hasFilter: false, evaluation: null, mode: 'live', sampleRate: null };
      const shadow = {
        routeId: 'r2',
        routeName: 'Laptop',
        hasFilter: true,
        evaluation: {
          conditions: [{ field: 'type', operator: 'equals', value: 'invoice.paid', actualValue: 'invoice.paid', passed: true }],
          logic: 'AND',
          passed: true,
        },
        mode: 'shadow',
        sampleRate: 0.25,
        shadow: { inSample: true, note: 'Shadow route, 25% sampled. This event is in the sample.' },
      };
      mockFetch.mockResolvedValueOnce(
        response(200, { event: { id: 'e1' }, deliveries: [], filterEvaluations: [live, shadow], debug: { curlCommand: null } })
      );
      const info = await client.events.debug('e1');
      expect(info.filterEvaluations).toEqual([live, shadow]);
      const [first, second] = info.filterEvaluations;
      expect([first.mode, first.sampleRate, first.shadow]).toEqual(['live', null, undefined]);
      expect([second.mode, second.sampleRate, second.shadow?.inSample]).toEqual(['shadow', 0.25, true]);
      expect(second.evaluation?.passed).toBe(true);
    });
  });

  it('a replay to a shadow destination surfaces SHADOW_DESTINATION_NOT_ALLOWED', async () => {
    mockFetch.mockResolvedValueOnce(
      response(400, {
        error: "Replays can't target a shadow destination; shadow destinations only receive sampled, scrubbed copies",
        code: 'SHADOW_DESTINATION_NOT_ALLOWED',
      })
    );
    const err: any = await client.deliveries
      .replayWithEdit('del_1', { destinationOverride: 'laptop-shadow' })
      .catch((e) => e);
    expect(err).toBeInstanceOf(HookbaseValidationError);
    expect(err.code).toBe('SHADOW_DESTINATION_NOT_ALLOWED');
  });
});
