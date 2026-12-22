import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hookbase } from '../client';

describe('Inbound Resources', () => {
  const mockFetch = vi.fn();
  let client: Hookbase;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new Hookbase({
      apiKey: 'test_api_key',
      fetch: mockFetch,
      retries: 0,
    });
  });

  // Helper to create a mock response
  function mockResponse(data: unknown, status = 200) {
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Map(),
      json: () => Promise.resolve(data),
    };
  }

  // =============================================
  // Sources
  // =============================================
  describe('SourcesResource', () => {
    it('should list sources with page-based pagination', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        sources: [{ id: 'src_1', name: 'GitHub' }, { id: 'src_2', name: 'Stripe' }],
        pagination: { total: 5, page: 1, pageSize: 2 },
      }));

      const result = await client.sources.list({ page: 1, pageSize: 2 });

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(5);
      expect(result.hasMore).toBe(true);
      expect(result.limit).toBe(2);
      expect(result.offset).toBe(0);
    });

    it('should get source by ID', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        source: { id: 'src_1', name: 'GitHub', slug: 'github' },
      }));

      const result = await client.sources.get('src_1');

      expect(result.id).toBe('src_1');
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/sources/src_1'),
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('should create source and return with secret', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        source: { id: 'src_new', name: 'New Source', signingSecret: 'whsec_abc123' },
      }));

      const result = await client.sources.create({ name: 'New Source', slug: 'new-source' });

      expect(result.signingSecret).toBe('whsec_abc123');
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/sources'),
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('should update source', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ success: true }) });

      await client.sources.update('src_1', { name: 'Updated' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/sources/src_1'),
        expect.objectContaining({ method: 'PATCH' })
      );
    });

    it('should delete source', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, status: 204, headers: new Map() });

      await client.sources.delete('src_1');

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/sources/src_1'),
        expect.objectContaining({ method: 'DELETE' })
      );
    });

    it('should rotate secret', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({ signingSecret: 'whsec_new123' }));

      const result = await client.sources.rotateSecret('src_1');

      expect(result.signingSecret).toBe('whsec_new123');
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/sources/src_1/rotate-secret'),
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('should reveal secret', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({ signingSecret: 'whsec_abc123' }));

      const result = await client.sources.revealSecret('src_1');

      expect(result.signingSecret).toBe('whsec_abc123');
    });

    it('should bulk delete sources', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({ success: true, deleted: 3 }));

      const result = await client.sources.bulkDelete(['src_1', 'src_2', 'src_3']);

      expect(result.deleted).toBe(3);
    });

    it('should iterate through all sources', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        sources: [{ id: 'src_1' }, { id: 'src_2' }],
        pagination: { total: 3, page: 1, pageSize: 2 },
      }));
      mockFetch.mockResolvedValueOnce(mockResponse({
        sources: [{ id: 'src_3' }],
        pagination: { total: 3, page: 2, pageSize: 2 },
      }));

      const items: { id: string }[] = [];
      for await (const source of client.sources.listAll({ pageSize: 2 })) {
        items.push(source);
      }

      expect(items).toHaveLength(3);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  // =============================================
  // Destinations
  // =============================================
  describe('DestinationsResource', () => {
    it('should list destinations', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        destinations: [{ id: 'dst_1', name: 'My Endpoint', url: 'https://example.com' }],
        pagination: { total: 1, page: 1, pageSize: 20 },
      }));

      const result = await client.destinations.list();

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('should get destination by ID', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        destination: { id: 'dst_1', name: 'My Endpoint', url: 'https://example.com' },
      }));

      const result = await client.destinations.get('dst_1');

      expect(result.id).toBe('dst_1');
    });

    it('should create destination', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        destination: { id: 'dst_new', name: 'New Dest', url: 'https://example.com/hook' },
      }));

      const result = await client.destinations.create({
        name: 'New Dest',
        url: 'https://example.com/hook',
      });

      expect(result.name).toBe('New Dest');
    });

    it('should create warehouse destination (S3)', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        destination: {
          id: 'dst_s3', name: 'S3 Warehouse', type: 's3',
          config: { bucket: 'my-bucket', region: 'us-east-1', accessKeyId: 'AKIA...', secretAccessKey: '***' },
          fieldMapping: [{ source: '$.id', target: 'event_id', type: 'string' }],
        },
      }));

      const result = await client.destinations.create({
        name: 'S3 Warehouse',
        type: 's3',
        config: {
          bucket: 'my-bucket',
          region: 'us-east-1',
          accessKeyId: 'AKIA...',
          secretAccessKey: 'secret',
        },
        fieldMapping: [{ source: '$.id', target: 'event_id', type: 'string' }],
      });

      expect(result.name).toBe('S3 Warehouse');
      expect(result.type).toBe('s3');
      expect(result.config).toBeDefined();
      expect(result.fieldMapping).toHaveLength(1);

      // Verify body sent to API
      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.type).toBe('s3');
      expect(callBody.config.bucket).toBe('my-bucket');
      expect(callBody.fieldMapping[0].source).toBe('$.id');
    });

    it('should create warehouse destination (R2)', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        destination: {
          id: 'dst_r2', name: 'R2 Archive', type: 'r2',
          config: { bucket: 'archive', prefix: 'webhooks/', fileFormat: 'jsonl', partitionBy: 'date' },
          fieldMapping: null,
        },
      }));

      const result = await client.destinations.create({
        name: 'R2 Archive',
        type: 'r2',
        config: { bucket: 'archive', prefix: 'webhooks/', fileFormat: 'jsonl', partitionBy: 'date' },
      });

      expect(result.type).toBe('r2');
      expect(result.config).toEqual({ bucket: 'archive', prefix: 'webhooks/', fileFormat: 'jsonl', partitionBy: 'date' });
      expect(result.fieldMapping).toBeNull();
    });

    it('should return type and config on get for warehouse destination', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        destination: {
          id: 'dst_gcs', name: 'GCS Dest', type: 'gcs', url: '',
          config: { bucket: 'events', projectId: 'proj-1', serviceAccountKey: '{}' },
          fieldMapping: [
            { source: '$.payload', target: 'data', type: 'json' },
            { source: '$.timestamp', target: 'received_at', type: 'timestamp', default: 'now()' },
          ],
        },
      }));

      const result = await client.destinations.get('dst_gcs');

      expect(result.type).toBe('gcs');
      expect(result.config).toBeDefined();
      expect(result.fieldMapping).toHaveLength(2);
      expect(result.fieldMapping![1].default).toBe('now()');
    });

    it('should update warehouse destination config', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, status: 200, headers: new Map(), json: () => Promise.resolve({ success: true }) });

      await client.destinations.update('dst_s3', {
        config: { bucket: 'new-bucket', region: 'eu-west-1', accessKeyId: 'AKIA2', secretAccessKey: 'new-secret' },
        fieldMapping: [{ source: '$.body', target: 'payload', type: 'json' }],
      });

      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.config.bucket).toBe('new-bucket');
      expect(callBody.fieldMapping).toHaveLength(1);
    });

    it('should default to http type for standard destination', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        destination: {
          id: 'dst_http', name: 'HTTP Dest', type: 'http',
          url: 'https://example.com/hook',
          config: null, fieldMapping: null,
        },
      }));

      const result = await client.destinations.get('dst_http');

      expect(result.type).toBe('http');
      expect(result.config).toBeNull();
      expect(result.fieldMapping).toBeNull();
    });

    it('should delete destination', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, status: 204, headers: new Map() });

      await client.destinations.delete('dst_1');

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/destinations/dst_1'),
        expect.objectContaining({ method: 'DELETE' })
      );
    });

    it('should test destination', async () => {
      // The API answers with `status`/`latencyMs` (api/src/routes/destinations.ts). The SDK
      // returns those names and mirrors the `statusCode`/`duration` it used to rename them to.
      mockFetch.mockResolvedValueOnce(mockResponse({
        success: true,
        status: 200,
        latencyMs: 150,
        responseBody: 'OK',
      }));

      const result = await client.destinations.test('dst_1');

      expect(result.success).toBe(true);
      expect(result.status).toBe(200);
      expect(result.latencyMs).toBe(150);
      expect(result.responseBody).toBe('OK');
      expect(result.statusCode).toBe(200);
      expect(result.duration).toBe(150);
    });

    it('should surface the error message on a failed test', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        success: false,
        error: 'Network error',
      }));

      const result = await client.destinations.test('dst_1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Network error');
      expect(result.status).toBeUndefined();
      expect(result.statusCode).toBeUndefined();
    });
  });

  // =============================================
  // Routes
  // =============================================
  describe('RoutesResource', () => {
    it('should list routes', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        routes: [{ id: 'rt_1', name: 'GitHub to Slack' }],
        pagination: { total: 1, page: 1, pageSize: 20 },
      }));

      const result = await client.routes.list();

      expect(result.data).toHaveLength(1);
    });

    it('should get route by ID', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        route: { id: 'rt_1', name: 'GitHub to Slack', sourceId: 'src_1', destinationId: 'dst_1' },
      }));

      const result = await client.routes.get('rt_1');

      expect(result.id).toBe('rt_1');
    });

    it('should create route', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        route: { id: 'rt_new', name: 'New Route', sourceId: 'src_1', destinationId: 'dst_1' },
      }));

      const result = await client.routes.create({
        name: 'New Route',
        sourceId: 'src_1',
        destinationId: 'dst_1',
      });

      expect(result.name).toBe('New Route');
    });

    it('should bulk delete routes', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({ success: true, deleted: 2 }));

      const result = await client.routes.bulkDelete(['rt_1', 'rt_2']);

      expect(result.deleted).toBe(2);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/routes/bulk'),
        expect.objectContaining({ method: 'DELETE' })
      );
    });

    it('should bulk update routes', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({ success: true, updated: 2 }));

      const result = await client.routes.bulkUpdate(['rt_1', 'rt_2'], { isActive: false });

      expect(result.updated).toBe(2);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/routes/bulk'),
        expect.objectContaining({ method: 'PATCH' })
      );
    });

    it('should get circuit status', async () => {
      // The shape GET /routes/:id/circuit-status sends (api/src/routes/routes.ts).
      mockFetch.mockResolvedValueOnce(mockResponse({
        circuitState: 'open',
        circuitOpenedAt: '2024-01-01T00:00:00Z',
        cooldownSeconds: 60,
        probeAttempts: 1,
        probeSuccessThreshold: 2,
        failureThreshold: 5,
        consecutiveFailures: 7,
        timeUntilProbeSeconds: 42,
      }));

      const result = await client.routes.getCircuitStatus('rt_1');

      expect(result.circuitState).toBe('open');
      expect(result.cooldownSeconds).toBe(60);
      expect(result.probeAttempts).toBe(1);
      expect(result.probeSuccessThreshold).toBe(2);
      expect(result.failureThreshold).toBe(5);
      expect(result.consecutiveFailures).toBe(7);
      expect(result.timeUntilProbeSeconds).toBe(42);
      // The names the SDK used to declare, mirrored from the real ones.
      expect(result.circuitCooldownSeconds).toBe(60);
      expect(result.circuitFailureThreshold).toBe(5);
      expect(result.circuitProbeSuccessThreshold).toBe(2);
      expect(result.recentFailures).toBe(7);
    });

    it('should reset circuit', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        success: true,
        circuitState: 'closed',
        previousState: 'open',
      }));

      const result = await client.routes.resetCircuit('rt_1');

      expect(result.circuitState).toBe('closed');
      expect(result.previousState).toBe('open');
    });

    it('should update circuit config', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({ success: true }));

      await client.routes.updateCircuitConfig('rt_1', {
        circuitCooldownSeconds: 120,
        circuitFailureThreshold: 10,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/routes/rt_1/circuit'),
        expect.objectContaining({ method: 'PATCH' })
      );
    });
  });

  // =============================================
  // Events (inbound)
  // =============================================
  describe('EventsResource', () => {
    // A list item as GET /events sends it (api/src/routes/events.ts).
    const eventRow = (id: string) => ({
      id,
      organizationId: 'org_1',
      sourceId: 'src_1',
      eventType: 'push',
      payloadHash: 'abc',
      payloadKey: `payloads/${id}.json`,
      headers: '{"content-type":"application/json",":method":"POST"}',
      ipAddress: '203.0.113.7',
      signatureValid: true,
      receivedAt: '2026-10-20T12:00:00.000Z',
      sourceName: 'GitHub',
      sourceSlug: 'github',
      status: 'delivered',
      method: 'POST',
      deliveryStats: { total: 1, delivered: 1, failed: 0, pending: 0 },
    });

    it('should list events with cursor-based pagination', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        events: [eventRow('evt_1'), eventRow('evt_2')],
        total: null,
        limit: 2,
        hasMore: true,
        nextCursor: 'Y3Vyc29yLTE=',
      }));

      const result = await client.events.list({ limit: 2 });

      expect(result.data).toHaveLength(2);
      expect(result.data[0].signatureValid).toBe(true);
      expect(result.hasMore).toBe(true);
      expect(result.cursor).toBe('Y3Vyc29yLTE=');
      // No count was asked for, so total is the page size rather than null.
      expect(result.total).toBe(2);
    });

    it('should send includeTotal as 1 and return the exact total', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        events: [eventRow('evt_1')],
        total: 340,
        limit: 1,
        hasMore: true,
        nextCursor: 'Y3Vyc29yLTE=',
      }));

      const result = await client.events.list({ limit: 1, includeTotal: true, offset: 50 });

      const url = new URL(mockFetch.mock.calls[0][0] as string);
      expect(url.searchParams.get('includeTotal')).toBe('1');
      // The route has no offset; sending one only implied a page that never came back.
      expect(url.searchParams.has('offset')).toBe(false);
      expect(result.total).toBe(340);
    });

    it('should get event detail with the payload the API sends beside the event', async () => {
      // GET /events/:id sends `{ event, payload, transient, deliveries }`.
      mockFetch.mockResolvedValueOnce(mockResponse({
        event: {
          id: 'evt_1',
          organizationId: 'org_1',
          sourceId: 'src_1',
          eventType: 'push',
          payloadHash: 'abc',
          payloadKey: 'payloads/evt_1.json',
          headers: '{"content-type":"application/json"}',
          ipAddress: '203.0.113.7',
          signatureValid: true,
          receivedAt: '2026-10-20T12:00:00.000Z',
          sourceName: 'GitHub',
          encryptFields: null,
          maskFields: null,
          status: 'delivered',
          method: 'POST',
        },
        payload: { ref: 'main' },
        transient: false,
        deliveries: [{
          id: 'del_1',
          organizationId: 'org_1',
          eventId: 'evt_1',
          routeId: 'rt_1',
          destinationId: 'dst_1',
          status: 'delivered',
          attemptCount: 1,
          maxAttempts: 5,
          nextRetryAt: null,
          responseStatus: 200,
          responseKey: null,
          responseHeaders: null,
          responseBody: 'ok',
          latencyMs: 87,
          errorMessage: null,
          deliveredAt: '2026-10-20T12:00:01.000Z',
          createdAt: '2026-10-20T12:00:00.500Z',
          updatedAt: '2026-10-20T12:00:01.000Z',
          destinationName: 'Slack',
          destinationUrl: 'https://hooks.slack.test/x',
        }],
      }));

      const result = await client.events.get('evt_1');

      expect(result.id).toBe('evt_1');
      expect(result.payload).toEqual({ ref: 'main' });
      expect(result.transient).toBe(false);
      expect(result.deliveries).toHaveLength(1);
      expect(result.deliveries[0].responseStatus).toBe(200);
      expect(result.deliveries[0].statusCode).toBe(200);
      expect(result.deliveries[0].attempts).toBe(1);
    });

    it('should return a null payload for a transient event', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        event: { id: 'evt_t', payloadKey: 'transient:inline' },
        payload: null,
        transient: true,
        deliveries: [],
      }));

      const result = await client.events.get('evt_t');

      expect(result.payload).toBeNull();
      expect(result.transient).toBe(true);
    });

    it('should get debug info', async () => {
      // The shape api/src/routes/events.ts GET /:eventId/debug builds: the command is nested.
      mockFetch.mockResolvedValueOnce(mockResponse({
        event: { id: 'evt_1', sourceId: 'src_1', eventType: 'push', signatureValid: true, signatureIssue: null },
        request: { headers: { 'content-type': 'application/json' }, payloadSize: 2, contentType: 'application/json' },
        payload: {},
        transient: false,
        rawPayload: '{}',
        deliveries: [],
        timing: {},
        filterEvaluations: [],
        recentConfigChanges: { sinceDays: 7, entries: [] },
        debug: { curlCommand: 'curl -X POST ...' },
      }));

      const result = await client.events.debug('evt_1');

      expect(mockFetch.mock.calls[0][0]).toMatch(/\/api\/events\/evt_1\/debug$/);
      expect(result.curlCommand).toBe('curl -X POST ...');
      expect(result.debug.curlCommand).toBe('curl -X POST ...');
      expect(result.request.contentType).toBe('application/json');
    });

    it('should iterate through all events by following nextCursor', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        events: [eventRow('evt_1'), eventRow('evt_2')],
        total: null,
        limit: 2,
        hasMore: true,
        nextCursor: 'cursor-1',
      }));
      mockFetch.mockResolvedValueOnce(mockResponse({
        events: [eventRow('evt_3')],
        total: null,
        limit: 2,
        hasMore: false,
        nextCursor: null,
      }));

      const items: { id: string }[] = [];
      for await (const evt of client.events.listAll({ limit: 2 })) {
        items.push(evt);
      }

      expect(items.map((e) => e.id)).toEqual(['evt_1', 'evt_2', 'evt_3']);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      const first = new URL(mockFetch.mock.calls[0][0] as string);
      const second = new URL(mockFetch.mock.calls[1][0] as string);
      expect(first.searchParams.has('cursor')).toBe(false);
      expect(second.searchParams.get('cursor')).toBe('cursor-1');
      expect(second.searchParams.has('offset')).toBe(false);
    });
  });

  // =============================================
  // Deliveries
  // =============================================
  describe('DeliveriesResource', () => {
    // A delivery as GET /deliveries sends it (api/src/routes/deliveries.ts).
    const deliveryRow = (id: string) => ({
      id,
      organizationId: 'org_1',
      eventId: 'evt_1',
      routeId: 'rt_1',
      destinationId: 'dst_1',
      status: 'failed',
      attemptCount: 3,
      maxAttempts: 5,
      nextRetryAt: '2026-10-20T12:05:00.000Z',
      responseStatus: 502,
      responseKey: null,
      responseHeaders: '{"content-type":"text/plain"}',
      responseBody: 'Bad Gateway',
      latencyMs: 412,
      errorMessage: 'HTTP 502',
      deliveredAt: null,
      createdAt: '2026-10-20T12:00:00.000Z',
      updatedAt: '2026-10-20T12:01:00.000Z',
      destinationName: 'Slack',
      eventType: 'push',
    });

    it('should read null attemptCount/maxAttempts as 0 and 5', async () => {
      // A pending delivery the worker has not counted yet.
      mockFetch.mockResolvedValueOnce(mockResponse({
        deliveries: [{ ...deliveryRow('del_p'), status: 'pending', attemptCount: null, maxAttempts: null }],
        limit: 50,
        offset: 0,
      }));

      const [d] = (await client.deliveries.list()).data;

      expect(d.attemptCount).toBe(0);
      expect(d.maxAttempts).toBe(5);
      expect(d.attempts).toBe(0);
    });

    it('should list deliveries with the fields the API sends', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        deliveries: [deliveryRow('del_1')],
        limit: 50,
        offset: 0,
      }));

      const result = await client.deliveries.list();

      expect(result.data).toHaveLength(1);
      const [d] = result.data;
      expect(d.attemptCount).toBe(3);
      expect(d.responseStatus).toBe(502);
      expect(d.latencyMs).toBe(412);
      expect(d.errorMessage).toBe('HTTP 502');
      expect(d.eventType).toBe('push');
      // The names the SDK used to declare, mirrored from the real ones.
      expect(d.attempts).toBe(3);
      expect(d.statusCode).toBe(502);
      expect(d.duration).toBe(412);
      expect(d.error).toBe('HTTP 502');
      expect(d.completedAt).toBeNull();
      expect(result.hasMore).toBe(false);
    });

    it('should get delivery by ID', async () => {
      const { eventType: _eventType, ...row } = deliveryRow('del_1');
      mockFetch.mockResolvedValueOnce(mockResponse({
        delivery: {
          ...row,
          status: 'delivered',
          responseStatus: 200,
          deliveredAt: '2026-10-20T12:00:01.000Z',
          destinationUrl: 'https://hooks.slack.test/x',
        },
      }));

      const result = await client.deliveries.get('del_1');

      expect(result.id).toBe('del_1');
      expect(result.destinationUrl).toBe('https://hooks.slack.test/x');
      expect(result.statusCode).toBe(200);
      expect(result.completedAt).toBe('2026-10-20T12:00:01.000Z');
      expect(result.destination).toEqual({ name: 'Slack', url: 'https://hooks.slack.test/x' });
    });

    it('should advance listAll by the rows returned when the API clamps the limit', async () => {
      // Asked for 250; the API clamps to 100 and says so in `limit`.
      const page = (start: number, count: number) =>
        Array.from({ length: count }, (_, i) => deliveryRow(`del_${start + i}`));
      mockFetch.mockResolvedValueOnce(mockResponse({ deliveries: page(0, 100), limit: 100, offset: 0 }));
      mockFetch.mockResolvedValueOnce(mockResponse({ deliveries: page(100, 100), limit: 100, offset: 100 }));
      mockFetch.mockResolvedValueOnce(mockResponse({ deliveries: page(200, 30), limit: 100, offset: 200 }));

      const ids: string[] = [];
      for await (const d of client.deliveries.listAll({ limit: 250 })) {
        ids.push(d.id);
      }

      expect(ids).toHaveLength(230);
      expect(new Set(ids).size).toBe(230);
      const offsets = mockFetch.mock.calls.map((c) => new URL(c[0] as string).searchParams.get('offset'));
      expect(offsets).toEqual(['0', '100', '200']);
    });

    it('should stop listAll on an empty page', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({ deliveries: [], limit: 50, offset: 0 }));

      const items: unknown[] = [];
      for await (const d of client.deliveries.listAll()) {
        items.push(d);
      }

      expect(items).toHaveLength(0);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should replay a delivery', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        deliveryId: 'del_new',
        message: 'Replay queued',
      }));

      const result = await client.deliveries.replay('del_1');

      expect(result.deliveryId).toBe('del_new');
    });

    it('should bulk replay deliveries', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        message: '3 deliveries queued for replay',
        queued: 3,
        skipped: 0,
        results: [
          { originalId: 'del_1', newId: 'del_n1', status: 'queued' },
          { originalId: 'del_2', newId: 'del_n2', status: 'queued' },
          { originalId: 'del_3', newId: 'del_n3', status: 'queued' },
        ],
      }));

      const result = await client.deliveries.bulkReplay(['del_1', 'del_2', 'del_3']);

      expect(result.queued).toBe(3);
      expect(result.results[0]).toEqual({ originalId: 'del_1', newId: 'del_n1', status: 'queued' });
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/deliveries/bulk-replay'),
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('should bulk replay events', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        message: '2 failed deliveries queued for replay',
        queued: 2,
        skipped: 1,
        results: [],
      }));

      const result = await client.deliveries.bulkReplayEvents(['evt_1', 'evt_2']);

      expect(result.queued).toBe(2);
      expect(result.skipped).toBe(1);
    });
  });

  // =============================================
  // Transforms
  // =============================================
  describe('TransformsResource', () => {
    it('should list transforms', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        transforms: [{ id: 'tr_1', name: 'Strip headers' }],
        pagination: { total: 1, page: 1, pageSize: 20 },
      }));

      const result = await client.transforms.list();

      expect(result.data).toHaveLength(1);
    });

    it('should get transform by ID', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        transform: { id: 'tr_1', name: 'Strip headers', code: '$' },
      }));

      const result = await client.transforms.get('tr_1');

      expect(result.name).toBe('Strip headers');
    });

    it('should create transform', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        transform: { id: 'tr_new', name: 'New Transform', transformType: 'jsonata', code: '$' },
      }));

      const result = await client.transforms.create({
        name: 'New Transform',
        transformType: 'jsonata',
        code: '$',
      });

      expect(result.id).toBe('tr_new');
    });

    it('should list transform engines', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        engines: [{
          type: 'jq', label: 'jq', description: 'd', fileExtension: 'jq',
          starterCode: '.', aiGenerate: true, available: false,
        }],
        contentFormats: ['json', 'xml', 'text'],
      }));

      const result = await client.transforms.engines();

      expect(result.engines[0].type).toBe('jq');
      expect(result.engines[0].available).toBe(false);
      expect(mockFetch.mock.calls[0][0]).toContain('/api/transforms/engines');
    });

    it('should test transform', async () => {
      // POST /transforms/test sends `result` and `contentType` (api/src/routes/transforms.ts).
      mockFetch.mockResolvedValueOnce(mockResponse({
        success: true,
        result: { transformed: true },
        contentType: 'application/json',
      }));

      const result = await client.transforms.test({
        transformType: 'jsonata',
        code: '$.data',
        payload: { data: { transformed: true } },
      });

      expect(result.success).toBe(true);
      expect(result.result).toEqual({ transformed: true });
      expect(result.contentType).toBe('application/json');
      expect(result.output).toEqual({ transformed: true });
      expect(result.executionTimeMs).toBeUndefined();
    });

    it('should surface a transform that fails to run', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        success: false,
        error: 'Unexpected token',
      }));

      const result = await client.transforms.test({
        transformType: 'jsonata',
        code: '$.(',
        payload: {},
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Unexpected token');
      expect(result.result).toBeUndefined();
    });

    it('should delete transform', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, status: 204, headers: new Map() });

      await client.transforms.delete('tr_1');

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/transforms/tr_1'),
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });

  // =============================================
  // Filters
  // =============================================
  describe('FiltersResource', () => {
    it('should list filters', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        filters: [{ id: 'fl_1', name: 'Only pushes' }],
        pagination: { total: 1, page: 1, pageSize: 20 },
      }));

      const result = await client.filters.list();

      expect(result.data).toHaveLength(1);
    });

    it('should get filter by ID', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        filter: { id: 'fl_1', name: 'Only pushes', conditions: [{ field: 'type', operator: 'eq', value: 'push' }] },
      }));

      const result = await client.filters.get('fl_1');

      expect(result.conditions).toHaveLength(1);
    });

    it('should create filter', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        filter: { id: 'fl_new', name: 'New Filter', conditions: [{ field: 'type', operator: 'eq', value: 'push' }], logic: 'and' },
      }));

      const result = await client.filters.create({
        name: 'New Filter',
        conditions: [{ field: 'type', operator: 'eq', value: 'push' }],
      });

      expect(result.id).toBe('fl_new');
    });

    it('reads isActive from list and get', async () => {
      mockFetch
        .mockResolvedValueOnce(mockResponse({
          filters: [{ id: 'fl_1', conditions: '[]', logic: 'AND', isActive: false }],
          pagination: { total: 1, page: 1, pageSize: 20 },
        }))
        .mockResolvedValueOnce(mockResponse({
          filter: { id: 'fl_1', conditions: '[]', logic: 'AND', isActive: true },
        }));

      expect((await client.filters.list()).data[0].isActive).toBe(false);
      expect((await client.filters.get('fl_1')).isActive).toBe(true);
    });

    it('sends isActive on update, false included', async () => {
      mockFetch
        .mockResolvedValueOnce(mockResponse({ success: true }))
        .mockResolvedValueOnce(mockResponse({ success: true }));

      await client.filters.update('fl_1', { isActive: false });
      expect(mockFetch.mock.calls[0][1].method).toBe('PATCH');
      expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({ isActive: false });

      const conditions = [{ field: 'type', operator: 'equals', value: 'push' }];
      await client.filters.update('fl_1', { isActive: true, conditions });
      expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toEqual({ isActive: true, conditions });
    });

    it('should test filter conditions', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        matches: true,
        results: [{ passed: true }],
        logic: 'and',
      }));

      const result = await client.filters.test({
        conditions: [{ field: 'type', operator: 'eq', value: 'push' }],
        payload: { type: 'push' },
      });

      expect(result.matches).toBe(true);
      expect(result.results).toHaveLength(1);
    });
  });

  // =============================================
  // Schemas
  // =============================================
  describe('SchemasResource', () => {
    it('should list schemas', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        schemas: [{ id: 'sch_1', name: 'Webhook Event' }],
      }));

      const result = await client.schemas.list();

      expect(result.data).toHaveLength(1);
    });

    it('should get schema with routes', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        schema: {
          id: 'sch_1',
          name: 'Webhook Event',
          routes: [{ id: 'rt_1', name: 'GitHub to Slack' }],
        },
      }));

      const result = await client.schemas.get('sch_1');

      expect(result.routes).toHaveLength(1);
    });

    it('should create schema', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        schema: { id: 'sch_new', name: 'New Schema' },
      }));

      const result = await client.schemas.create({
        name: 'New Schema',
        jsonSchema: { type: 'object', properties: { event: { type: 'string' } } },
      });

      expect(result.name).toBe('New Schema');
    });

    it('should validate payload against schema', async () => {
      mockFetch.mockResolvedValueOnce(mockResponse({
        valid: false,
        errors: ['Missing required field: event'],
      }));

      const result = await client.schemas.validate('sch_1', { foo: 'bar' });

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
    });
  });
});
