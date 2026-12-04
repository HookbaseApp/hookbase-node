import { BaseResource, type ApiClient } from './base';
import { importBody, withCircuitStatusAliases, withParsedRoute } from './wire';
import type {
  Route,
  CreateRouteInput,
  UpdateRouteInput,
  ListRoutesParams,
  CircuitStatusInfo,
  CircuitResetResult,
  CircuitBreakerConfig,
  CursorPaginatedResponse,
  ListShadowDeliveriesParams,
  PaginatedResponse,
  RequestOptions,
  ImportResult,
  ShadowDelivery,
} from '../types';

/**
 * Routes resource for managing webhook routing rules
 */
export class RoutesResource extends BaseResource {
  constructor(client: ApiClient) {
    super(client);
  }

  /**
   * List all routes with page-based pagination
   */
  async list(
    params: ListRoutesParams = {},
    options?: RequestOptions
  ): Promise<PaginatedResponse<Route>> {
    const response = await this.client.request<{
      routes: Route[];
      pagination: { total: number; page: number; pageSize: number };
    }>('GET', '/api/routes', {
      query: this.buildQuery(params),
      requestOptions: options,
    });
    return {
      data: (response.routes ?? []).map(withParsedRoute),
      total: response.pagination.total,
      limit: response.pagination.pageSize,
      offset: (response.pagination.page - 1) * response.pagination.pageSize,
      hasMore: response.pagination.page * response.pagination.pageSize < response.pagination.total,
    };
  }

  /**
   * Async iterator to paginate through all routes
   */
  async *listAll(
    params: Omit<ListRoutesParams, 'page'> = {},
    options?: RequestOptions
  ): AsyncGenerator<Route> {
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const response = await this.list({ ...params, page }, options);
      for (const item of response.data) {
        yield item;
      }
      hasMore = response.hasMore;
      page++;
    }
  }

  /**
   * Get a route by ID
   */
  async get(id: string, options?: RequestOptions): Promise<Route> {
    const response = await this.client.request<{
      route: Route;
    }>('GET', `/api/routes/${encodeURIComponent(id)}`, {
      requestOptions: options,
    });
    return withParsedRoute(response.route);
  }

  /**
   * Create a new route. A route to a shadow destination is a shadow route (`mode: 'shadow'`): it
   * takes a `sampleRate` (default 1) and copies that share of matching events instead of
   * delivering them.
   */
  async create(
    data: CreateRouteInput,
    options?: RequestOptions
  ): Promise<Route> {
    const response = await this.client.request<{
      route: Route;
    }>('POST', '/api/routes', {
      body: data,
      requestOptions: options,
    });
    return response.route;
  }

  /**
   * Update a route. `sampleRate` is sent only when you set it, and only a shadow route takes it.
   * A route can't move between a live and a shadow destination (409 `ROUTE_PURPOSE_CONFLICT`).
   */
  async update(
    id: string,
    data: UpdateRouteInput,
    options?: RequestOptions
  ): Promise<void> {
    await this.client.request('PATCH', `/api/routes/${encodeURIComponent(id)}`, {
      body: data,
      requestOptions: options,
    });
  }

  /**
   * Delete a route
   */
  async delete(id: string, options?: RequestOptions): Promise<void> {
    await this.client.request('DELETE', `/api/routes/${encodeURIComponent(id)}`, {
      requestOptions: options,
    });
  }

  /**
   * Bulk delete routes
   */
  async bulkDelete(
    ids: string[],
    options?: RequestOptions
  ): Promise<{ success: boolean; deleted: number }> {
    return this.client.request<{ success: boolean; deleted: number }>(
      'DELETE',
      '/api/routes/bulk',
      { body: { ids }, requestOptions: options }
    );
  }

  /**
   * Bulk update routes (enable/disable)
   */
  async bulkUpdate(
    ids: string[],
    data: { isActive: boolean },
    options?: RequestOptions
  ): Promise<{ success: boolean; updated: number }> {
    return this.client.request<{ success: boolean; updated: number }>(
      'PATCH',
      '/api/routes/bulk',
      { body: { ids, ...data }, requestOptions: options }
    );
  }

  /**
   * Export routes as JSON
   */
  async export(
    params: { ids?: string[] } = {},
    options?: RequestOptions
  ): Promise<unknown> {
    return this.client.request('GET', '/api/routes/export', {
      query: params.ids ? { ids: params.ids.join(',') } : undefined,
      requestOptions: options,
    });
  }

  /**
   * Import routes from JSON
   */
  async import(
    data: { routes: Partial<Route>[]; conflictStrategy?: string; validateOnly?: boolean },
    options?: RequestOptions
  ): Promise<ImportResult> {
    return this.client.request<ImportResult>('POST', '/api/routes/import', {
      body: importBody(data),
      requestOptions: options,
    });
  }

  /**
   * Get circuit breaker status for a route
   */
  async getCircuitStatus(
    routeId: string,
    options?: RequestOptions
  ): Promise<CircuitStatusInfo> {
    const status = await this.client.request<CircuitStatusInfo>(
      'GET',
      `/api/routes/${encodeURIComponent(routeId)}/circuit-status`,
      { requestOptions: options }
    );
    return withCircuitStatusAliases(status);
  }

  /**
   * Reset (close) the circuit breaker for a route
   */
  async resetCircuit(
    routeId: string,
    options?: RequestOptions
  ): Promise<CircuitResetResult> {
    return this.client.request(
      'POST',
      `/api/routes/${encodeURIComponent(routeId)}/reset-circuit`,
      { requestOptions: options }
    );
  }

  /**
   * Update circuit breaker configuration for a route
   */
  async updateCircuitConfig(
    routeId: string,
    config: CircuitBreakerConfig,
    options?: RequestOptions
  ): Promise<void> {
    await this.client.request(
      'PATCH',
      `/api/routes/${encodeURIComponent(routeId)}/circuit-config`,
      { body: config, requestOptions: options }
    );
  }

  /**
   * A shadow route's copy log, newest first, one page at a time. Pass the returned `cursor` back
   * in as `{ cursor }` for the next page; it is null on the last page.
   *
   * A shadow route (`mode: 'shadow'`) sends sampled, scrubbed copies of matching events instead of
   * deliveries, and this log is their only record. A live route's log is empty. 404 for an unknown
   * route, and 400 `INVALID_CURSOR` for a cursor the API didn't issue.
   *
   * `error` and `responseExcerpt` are text from the receiving server: don't log them.
   */
  async listShadowDeliveries(
    routeId: string,
    params: ListShadowDeliveriesParams = {},
    options?: RequestOptions
  ): Promise<CursorPaginatedResponse<ShadowDelivery>> {
    const query = this.buildQuery(params);
    const response = await this.client.request<{
      shadowDeliveries?: ShadowDelivery[];
      nextCursor?: string | null;
    }>('GET', `/api/routes/${encodeURIComponent(routeId)}/shadow-deliveries`, {
      query,
      requestOptions: options,
    });
    const data = response.shadowDeliveries ?? [];
    const cursor = response.nextCursor ?? null;
    return {
      data,
      total: data.length,
      limit: typeof query.limit === 'number' ? query.limit : 50,
      offset: 0,
      // The API sends a cursor whenever a page is full, so the page after it may be empty.
      hasMore: cursor !== null,
      cursor,
    };
  }

  /**
   * Async iterator over a shadow route's whole copy log, newest first, following the cursor until
   * the last page. Starts from `params.cursor` when one is given. Fetches 100 entries a request
   * unless `params.limit` says otherwise.
   */
  async *listAllShadowDeliveries(
    routeId: string,
    params: ListShadowDeliveriesParams = {},
    options?: RequestOptions
  ): AsyncGenerator<ShadowDelivery> {
    let cursor = params.cursor;
    const limit = params.limit ?? 100;
    for (;;) {
      const page = await this.listShadowDeliveries(routeId, { limit, cursor }, options);
      for (const item of page.data) {
        yield item;
      }
      if (!page.hasMore || page.cursor === null) return;
      cursor = page.cursor;
    }
  }
}
