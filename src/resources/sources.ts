import { BaseResource, NO_AMBIGUOUS_RETRY, type ApiClient } from './base';
import { importBody } from './wire';
import type {
  Source,
  SourceWithSecret,
  PendingVerification,
  SourceConnection,
  ConnectSourceInput,
  ConnectSourceResult,
  UpdateSourceConnectionInput,
  DisconnectSourceResult,
  RecoveryItem,
  ListRecoveryItemsParams,
  CreateSourceInput,
  UpdateSourceInput,
  ListSourcesParams,
  PaginatedResponse,
  RequestOptions,
  ImportParams,
  ImportResult,
} from '../types';

/**
 * Sources resource for managing inbound webhook sources
 */
export class SourcesResource extends BaseResource {
  constructor(client: ApiClient) {
    super(client);
  }

  /**
   * List all sources with page-based pagination
   */
  async list(
    params: ListSourcesParams = {},
    options?: RequestOptions
  ): Promise<PaginatedResponse<Source>> {
    const response = await this.client.request<{
      sources: Source[];
      pagination: { total: number; page: number; pageSize: number };
    }>('GET', '/api/sources', {
      query: this.buildQuery(params),
      requestOptions: options,
    });
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    return {
      data: response.sources,
      total: response.pagination.total,
      limit: response.pagination.pageSize,
      offset: (response.pagination.page - 1) * response.pagination.pageSize,
      hasMore: response.pagination.page * response.pagination.pageSize < response.pagination.total,
    };
  }

  /**
   * Async iterator to paginate through all sources
   */
  async *listAll(
    params: Omit<ListSourcesParams, 'page'> = {},
    options?: RequestOptions
  ): AsyncGenerator<Source> {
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
   * Get a source by ID or slug
   */
  async get(id: string, options?: RequestOptions): Promise<Source> {
    const response = await this.client.request<{
      source: Source;
    }>('GET', `/api/sources/${encodeURIComponent(id)}`, {
      requestOptions: options,
    });
    return response.source;
  }

  /**
   * Create a new source. With `verificationMethod` `bearer`, `basic` or `header`, it checks a
   * static credential (its `signingSecret`) instead of the provider's signature.
   */
  async create(
    data: CreateSourceInput,
    options?: RequestOptions
  ): Promise<SourceWithSecret> {
    const response = await this.client.request<{
      source: SourceWithSecret;
    }>('POST', '/api/sources', {
      body: data,
      requestOptions: options,
    });
    return response.source;
  }

  /**
   * Update a source. `verificationHeader: null` clears the header; fields left unset are not sent.
   */
  async update(
    id: string,
    data: UpdateSourceInput,
    options?: RequestOptions
  ): Promise<void> {
    await this.client.request('PATCH', `/api/sources/${encodeURIComponent(id)}`, {
      body: data,
      requestOptions: options,
    });
  }

  /**
   * Delete a source
   */
  async delete(id: string, options?: RequestOptions): Promise<void> {
    await this.client.request('DELETE', `/api/sources/${encodeURIComponent(id)}`, {
      requestOptions: options,
    });
  }

  /**
   * Replace the signing secret with a new Hookbase-generated one.
   *
   * Only for providers whose secret Hookbase can generate (catalog `secretSource` `operator`,
   * `either` or `none`). The API answers 400 when there is nothing it can generate: providers that verify
   * without a secret (`wise`, `aws-sns`), public-key providers (`discord`, `sendgrid`...),
   * vendor-issued secrets (`stripe`, `standard-webhooks`...) and secrets issued after
   * registration (`asana`, `notion`). Rotate those at the vendor, then `update()` the source.
   *
   * Not retried on a timeout, 5xx or dropped connection, even with an `idempotencyKey`: the API
   * does not deduplicate rotations, and a repeated rotation replaces the secret the first one
   * returned. A 429 is still retried.
   */
  async rotateSecret(
    id: string,
    options?: RequestOptions
  ): Promise<{ signingSecret: string }> {
    return this.client.request<{ signingSecret: string }>(
      'POST',
      `/api/sources/${encodeURIComponent(id)}/rotate-secret`,
      { requestOptions: options }
    );
  }

  /**
   * Reveal the signing secret for a source. 404 when it has none set.
   */
  async revealSecret(
    id: string,
    options?: RequestOptions
  ): Promise<{ signingSecret: string }> {
    return this.client.request<{ signingSecret: string }>(
      'GET',
      `/api/sources/${encodeURIComponent(id)}/reveal-secret`,
      { requestOptions: options }
    );
  }

  /**
   * Reveal the Meta verify token (`whatsapp` sources only; 400 for any other provider)
   */
  async verifyToken(
    id: string,
    options?: RequestOptions
  ): Promise<{ verifyToken: string }> {
    return this.client.request<{ verifyToken: string }>(
      'GET',
      `/api/sources/${encodeURIComponent(id)}/verify-token`,
      { requestOptions: options }
    );
  }

  /**
   * Generate a new Meta verify token. Update it in Meta's webhook setup afterwards.
   */
  async rotateVerifyToken(
    id: string,
    options?: RequestOptions
  ): Promise<{ verifyToken: string }> {
    return this.client.request<{ verifyToken: string }>(
      'POST',
      `/api/sources/${encodeURIComponent(id)}/rotate-verify-token`,
      { requestOptions: options }
    );
  }

  /**
   * The verification token a vendor (Notion) posted to the ingest URL, awaiting adoption.
   *
   * Throws `HookbaseNotFoundError` when none is waiting (they expire after 24 hours) as well as
   * when the source does not exist.
   */
  async getPendingVerification(
    id: string,
    options?: RequestOptions
  ): Promise<PendingVerification> {
    return this.client.request<PendingVerification>(
      'GET',
      `/api/sources/${encodeURIComponent(id)}/pending-verification`,
      { requestOptions: options }
    );
  }

  /**
   * Make the pending verification token this source's signing secret.
   *
   * Do this only after the vendor has accepted the token (Notion's Verify form): it arrived
   * unauthenticated, and that acceptance is what proves it genuine. 404 when none is waiting.
   */
  async adoptPendingVerification(
    id: string,
    options?: RequestOptions
  ): Promise<{ success: boolean }> {
    return this.client.request<{ success: boolean }>(
      'POST',
      `/api/sources/${encodeURIComponent(id)}/pending-verification/adopt`,
      { requestOptions: options }
    );
  }

  /**
   * The source's connection to its provider (Stripe, GitHub or Paddle), or null when it isn't
   * connected. The stored key is never returned, only `credentialHint`.
   */
  async getConnection(
    id: string,
    options?: RequestOptions
  ): Promise<SourceConnection | null> {
    const response = await this.client.request<{ connection: SourceConnection | null }>(
      'GET',
      `/api/sources/${encodeURIComponent(id)}/connection`,
      { requestOptions: options }
    );
    return response.connection ?? null;
  }

  /**
   * Connect the source to its provider with a least-privilege API key. Hookbase registers a
   * webhook at the source's ingest URL, takes its signing secret from the provider, and turns on
   * signature rejection and duplicate detection; recovery of missed events starts on (it runs on
   * Pro and Business plans). Read `warnings` for anything to fix at the provider.
   *
   * Errors carry the API's `code`: `INVALID_CREDENTIAL` (400, a key of the wrong kind),
   * `PROVIDER_CREDENTIAL_INVALID`, `PROVIDER_PERMISSION_DENIED`, `PROVIDER_NOT_FOUND` and
   * `PROVIDER_REJECTED` (422), `CONNECTION_CONFLICT` (409), `RATE_LIMITED` and
   * `PROVIDER_RATE_LIMITED` (429, with `retryAfter`), `PROVIDER_UNAVAILABLE` (502), and
   * `RATE_LIMIT_UNAVAILABLE` or `CONNECT_OUTCOME_UNKNOWN` (503).
   *
   * Not retried on a timeout, 5xx or dropped connection: the first attempt may have registered the
   * webhook, so a second could register another and spends the connect limit (10 an hour per
   * organization). After one of those, or a `CONNECT_OUTCOME_UNKNOWN`, call `getConnection()` to
   * see whether it went through. A 429 is still retried.
   */
  async connect(
    id: string,
    data: ConnectSourceInput,
    options?: RequestOptions
  ): Promise<ConnectSourceResult> {
    const response = await this.client.request<{
      connection: SourceConnection;
      warnings?: string[];
    }>('PUT', `/api/sources/${encodeURIComponent(id)}/connection`, {
      body: data,
      requestOptions: options,
      [NO_AMBIGUOUS_RETRY]: true,
    });
    return { connection: response.connection, warnings: response.warnings ?? [] };
  }

  /**
   * Replace the connection's API key, turn recovery on or off, or both. A new key must be for the
   * same provider account and environment; saving one sets the status back to `active` and
   * schedules a recovery run. Turning recovery on needs a Pro or Business plan.
   *
   * With a `credential`, not retried on a timeout, 5xx or dropped connection (a key update tries
   * the key at the provider and shares connect's rate limit); a 429 is still retried. With only
   * `reconcileEnabled`, retried as usual.
   */
  async updateConnection(
    id: string,
    data: UpdateSourceConnectionInput,
    options?: RequestOptions
  ): Promise<SourceConnection> {
    const response = await this.client.request<{ connection: SourceConnection }>(
      'PATCH',
      `/api/sources/${encodeURIComponent(id)}/connection`,
      {
        body: data,
        requestOptions: options,
        [NO_AMBIGUOUS_RETRY]: data.credential !== undefined,
      }
    );
    return response.connection;
  }

  /**
   * Disconnect the source: Hookbase deletes the webhook it registered and the stored key, and
   * recovery stops. The source keeps its current settings, including the signing secret. A
   * provider failure doesn't fail the call; `remoteRemoved`, `retrying` and `message` say what
   * became of the webhook. 404 when the source isn't connected.
   */
  async disconnect(
    id: string,
    options?: RequestOptions
  ): Promise<DisconnectSourceResult> {
    return this.client.request<DisconnectSourceResult>(
      'DELETE',
      `/api/sources/${encodeURIComponent(id)}/connection`,
      { requestOptions: options }
    );
  }

  /**
   * Recover missed events now instead of at the next scheduled run. The run starts within a
   * minute; read `getConnection()` for its result (`lastRun`). Pro and Business plans.
   *
   * A refusal is a 409 `HookbaseApiError` with `code` `RECONCILE_REFUSED` and a `reason`:
   * `pending`, `credential_invalid`, `disabled`, `running` or `too_soon` (a run finished in the
   * last 5 minutes). 404 when the source isn't connected.
   */
  async runRecovery(
    id: string,
    options?: RequestOptions
  ): Promise<{ queued: boolean }> {
    return this.client.request<{ queued: boolean }>(
      'POST',
      `/api/sources/${encodeURIComponent(id)}/connection/reconcile`,
      { requestOptions: options }
    );
  }

  /**
   * The recovery ledger: events recovery found missing for this source and what became of each,
   * newest first. Kept for 35 days after their last change. Empty when the source isn't
   * connected.
   */
  async listRecoveryItems(
    id: string,
    params: ListRecoveryItemsParams = {},
    options?: RequestOptions
  ): Promise<RecoveryItem[]> {
    const response = await this.client.request<{ items: RecoveryItem[] }>(
      'GET',
      `/api/sources/${encodeURIComponent(id)}/connection/items`,
      { query: this.buildQuery(params), requestOptions: options }
    );
    return response.items ?? [];
  }

  /**
   * Export sources as JSON
   */
  async export(
    params: { ids?: string[] } = {},
    options?: RequestOptions
  ): Promise<unknown> {
    return this.client.request('GET', '/api/sources/export', {
      query: params.ids ? { ids: params.ids.join(',') } : undefined,
      requestOptions: options,
    });
  }

  /**
   * Import sources from JSON
   */
  async import(
    data: { sources: Partial<Source>[]; conflictStrategy?: string; validateOnly?: boolean },
    options?: RequestOptions
  ): Promise<ImportResult> {
    return this.client.request<ImportResult>('POST', '/api/sources/import', {
      body: importBody(data),
      requestOptions: options,
    });
  }

  /**
   * Bulk delete sources
   */
  async bulkDelete(
    ids: string[],
    options?: RequestOptions
  ): Promise<{ success: boolean; deleted: number }> {
    return this.client.request<{ success: boolean; deleted: number }>(
      'DELETE',
      '/api/sources/bulk',
      { body: { ids }, requestOptions: options }
    );
  }
}
