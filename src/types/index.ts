// ============================================
// Common Types
// ============================================

export interface PaginationParams {
  limit?: number;
  /**
   * Opaque cursor from a previous page's `cursor` (the API's `pagination.nextCursor`). Pass it
   * back verbatim to get the next page; never build or parse one.
   */
  cursor?: string;
  /**
   * @deprecated The outbound list endpoints page by cursor and have never read an offset, so
   * every request with one returned page one again. No longer sent; pass `cursor` instead.
   */
  offset?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

/**
 * A `PaginatedResponse` for an endpoint that pages by opaque cursor rather than offset (every
 * outbound list: applications, endpoints, event types, subscriptions, messages and the DLQ).
 * `cursor` is the value to pass back in as the next request's `cursor` param; `null` once
 * `hasMore` is `false`. `total` is the size of this page, not of the whole result set, and
 * `offset` is always 0.
 */
export interface CursorPaginatedResponse<T> extends PaginatedResponse<T> {
  cursor: string | null;
}

export interface ApiResponse<T> {
  data: T;
}

export type SortOrder = 'asc' | 'desc';

// ============================================
// Application Types
// ============================================

export interface Application {
  id: string;
  name: string;
  organizationId: string;
  /** Your own id for this application; null when it was created without one. */
  externalId: string | null;
  metadata: Record<string, unknown> | null;

  /** Null when unset. `null` and `0` are different answers, so this is not defaulted. */
  rateLimitPerSecond: number | null;
  rateLimitPerMinute: number | null;
  rateLimitPerHour: number | null;

  isDisabled: boolean;
  disabledAt: string | null;
  disabledReason: string | null;

  totalEndpoints: number;
  totalMessagesSent: number;
  totalMessagesFailed: number;
  lastEventAt: string | null;

  createdBy: string | null;
  apiKeyId: string | null;
  createdAt: string;
  updatedAt: string;

  /**
   * @deprecated The API calls this `externalId` and has never sent a key named `uid`, so this
   * property was typed `string` while being `undefined` at runtime. Read `externalId`. The SDK
   * fills this in from `externalId` on every response so existing code keeps working.
   */
  uid: string | null;

  /** Present on list and get responses. */
  endpointCount?: number;

  /** The application's `send-event` URL. */
  sendEventUrl?: string;
}

export interface CreateApplicationInput {
  name: string;
  /** Your own id for the application; sent as `externalId`. */
  uid?: string;
  metadata?: Record<string, unknown>;
  rateLimitPerSecond?: number;
  rateLimitPerMinute?: number;
  rateLimitPerHour?: number;
}

export interface UpdateApplicationInput {
  name?: string;
  metadata?: Record<string, unknown>;
  rateLimitPerSecond?: number | null;
  rateLimitPerMinute?: number | null;
  rateLimitPerHour?: number | null;
  isDisabled?: boolean;
  disabledReason?: string;
}

export interface ListApplicationsParams extends PaginationParams {
  search?: string;
  isDisabled?: boolean;
  order?: SortOrder;
}

// ============================================
// Endpoint Types
// ============================================

export type CircuitState = 'closed' | 'open' | 'half_open';

/**
 * How an endpoint's deliveries are signed (Standard Webhooks):
 * - `hmac-sha256` (default): `v1,<base64>` entries, verified with the endpoint's shared `whsec_` secret.
 * - `ed25519`: `v1a,<base64>` entries, verified with the endpoint's `whpk_` public key. Hookbase
 *   generates the key pair and never returns the private key.
 */
export type SignatureScheme = 'hmac-sha256' | 'ed25519';

export interface Endpoint {
  id: string;
  applicationId: string;
  url: string;
  description: string | null;

  /** First twelve characters of the signing secret, followed by `...`. */
  secretPrefix: string;
  hasSecret: boolean;
  /** Increments on every rotation. */
  secretVersion: number;
  /** `hmac-sha256` (`v1` signatures) or `ed25519` (`v1a` signatures). */
  signatureScheme: SignatureScheme;
  /**
   * The `whpk_` Ed25519 public key that verifies this endpoint's `v1a` signatures (pass it to
   * `createWebhook`). Null for `hmac-sha256` endpoints.
   */
  publicKey: string | null;

  /**
   * Custom delivery headers.
   *
   * The API sends these as an array of `{name, value}` and `[]` when there are none. The SDK folds
   * that into a record, in the order the array arrived, because this property has always been typed
   * as one — the array is on `headerList` if you need the wire shape.
   */
  headers: Record<string, string> | null;
  /** The headers exactly as the API sends them. */
  headerList: EndpointHeader[];

  /** Per-delivery HTTP timeout in seconds. */
  timeoutSeconds: number;

  isDisabled: boolean;
  disabledAt: string | null;
  disabledReason: string | null;

  /** Delivery rate cap in requests per second. 0 means unlimited. */
  rateLimitPerSecond: number;
  /** Status codes counted as success, or null for the 200-299 default. */
  successStatusCodes: SuccessStatusCode[] | null;
  /** Null means the platform default (exponential). */
  backoffType: BackoffType | null;
  /** Explicit retry delays in seconds, or null for the default schedule. */
  retryDelays: number[] | null;
  /** Informational note recording which IPs this endpoint expects traffic from. */
  ipAllowlistNotes: string | null;
  /** Whether deliveries go through the dedicated static-IP proxy. */
  useStaticIp: boolean;

  circuitState: CircuitState;
  circuitOpenedAt: string | null;
  circuitFailureCount: number;
  circuitFailureThreshold: number;
  circuitSuccessThreshold: number;
  circuitCooldownSeconds: number;
  /**
   * Whether messages wait as `held` while the circuit is open, instead of each spending attempts
   * against an endpoint known to be down. Defaults to true. False does not mean retrying: a message
   * that meets the open circuit is then dead-lettered at once (reason `circuit_breaker_open`).
   * Messages on a FIFO endpoint, replays and DLQ retries are neither held nor dead-lettered early.
   */
  holdOnCircuitOpen: boolean;
  /** Get only. Messages held right now, counted up to 10,000. */
  heldCount?: number;
  /** Get only. True when there are more held messages than `heldCount` counted. */
  heldCountCapped?: boolean;

  totalMessages: number;
  totalSuccesses: number;
  totalFailures: number;
  avgResponseTimeMs: number | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastResponseStatus: number | null;

  isVerified: boolean;
  verifiedAt: string | null;

  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  apiKeyId: string | null;

  /** Present on list responses only. */
  subscriptionCount?: number;

  /**
   * @deprecated Only `endpoints.create` returns the signing secret, and only once. Every other
   * response masks it, so this property was typed `string` while being `undefined` at runtime
   * everywhere except a create. Read it off the `EndpointWithSecret` a create returns, or read
   * `secretPrefix`.
   */
  secret?: string;
  /** @deprecated The API has no such column and has never returned it; always null. Event-type filtering lives on subscriptions. */
  filterTypes: string[] | null;
  /** @deprecated The API has no such column and has never returned it; always null. Read `rateLimitPerSecond`. */
  rateLimit: number | null;
  /** @deprecated The API has no such column and has never returned it; always null. The endpoint rate limit is per second. */
  rateLimitPeriod: number | null;
  /** @deprecated The API has no such column and has never returned it; always null. Applications carry metadata, endpoints do not. */
  metadata: Record<string, unknown> | null;
}

/**
 * What `endpoints.create` returns: an endpoint plus the one plaintext view of its secret.
 *
 * An endpoint created with `signatureScheme: 'ed25519'` has no shareable secret: the API leaves
 * `secret` out of that response, and the key to verify with is `publicKey` (`whpk_...`).
 */
export interface EndpointWithSecret extends Endpoint {
  /** The `whsec_` signing secret, shown once. Absent for `ed25519` endpoints, which return `publicKey` instead. */
  secret?: string;
}

/** Backoff curve used between delivery retries. */
export type BackoffType = 'exponential' | 'linear' | 'fixed';

/**
 * One custom delivery header.
 *
 * The API takes headers as an array of name/value pairs — a `Record<string, string>` body has
 * always been a 400, not a silent drop, so this is the one field here that was failing out loud.
 * A record is still accepted by the inputs below and converted to this shape for you, in
 * insertion order.
 */
export interface EndpointHeader {
  name: string;
  value: string;
}

/** Headers as an endpoint input accepts them: the wire shape, or a record converted to it. */
export type EndpointHeadersInput = EndpointHeader[] | Record<string, string>;

/**
 * A status code that counts as a successful delivery: an exact code (`200`) or a class pattern
 * (`'2xx'`).
 */
export type SuccessStatusCode = number | string;

export interface CreateEndpointInput {
  url: string;
  /** Max 500 characters. */
  description?: string;
  /** Custom headers sent with every delivery, max 10. A record is converted to `[{name, value}]`. */
  headers?: EndpointHeadersInput;
  /** Per-delivery HTTP timeout in seconds, 1-120. The API defaults to 30. */
  timeoutSeconds?: number;
  /** Delivery rate cap in requests per second, 0-1000. 0 means unlimited. */
  rateLimitPerSecond?: number;
  /** Status codes that count as success, max 20. Exact codes, or patterns like `'2xx'`. */
  successStatusCodes?: SuccessStatusCode[];
  backoffType?: BackoffType;
  /** Retry delays in seconds, max 10 entries, each 1-86400. */
  retryDelays?: number[];
  /** Informational note recording which IPs this endpoint expects traffic from, max 1000. */
  ipAllowlistNotes?: string;
  /** Deliver through the dedicated static-IP proxy. */
  useStaticIp?: boolean;
  /** Consecutive failures that open the circuit, 1-100. */
  circuitFailureThreshold?: number;
  /** Consecutive successes that close a half-open circuit, 1-100. */
  circuitSuccessThreshold?: number;
  /** Seconds an open circuit waits before it probes again, 10-3600. */
  circuitCooldownSeconds?: number;
  /**
   * Hold messages while the circuit is open (status `held`) instead of letting each spend attempts
   * against an endpoint known to be down. Held messages are sent once it recovers, and dead-lettered
   * if it hasn't by the end of their retry window. The API defaults to true.
   *
   * False does not mean retrying: a message that meets the open circuit is then dead-lettered at
   * once (reason `circuit_breaker_open`). See `Endpoint.holdOnCircuitOpen` for the exceptions.
   */
  holdOnCircuitOpen?: boolean;
  /**
   * `hmac-sha256` (the API default) or `ed25519`. An `ed25519` endpoint is created with a key pair
   * Hookbase generates; the response carries `publicKey` and no `secret`.
   */
  signatureScheme?: SignatureScheme;

  /** @deprecated Never accepted by the API and no longer sent; subscribe the endpoint to event types instead (`client.subscriptions.create`). */
  filterTypes?: string[];
  /** @deprecated Renamed to `rateLimitPerSecond`; the value is sent under that name, and `rateLimitPerSecond` wins if both are set. */
  rateLimit?: number;
  /** @deprecated Never accepted by the API and no longer sent; the rate limit is always per second. */
  rateLimitPeriod?: number;
  /** @deprecated Never accepted by the API on endpoints and no longer sent; endpoints have no metadata column. */
  metadata?: Record<string, unknown>;
}

export interface UpdateEndpointInput {
  url?: string;
  /** Max 500 characters. Null clears it. */
  description?: string | null;
  isDisabled?: boolean;
  /** Why the endpoint was disabled, max 500 characters. Only read when `isDisabled` is true. */
  disabledReason?: string;
  /** Custom headers sent with every delivery, max 10. A record is converted to `[{name, value}]`. Pass `[]` to clear. */
  headers?: EndpointHeadersInput;
  /** Per-delivery HTTP timeout in seconds, 1-120. */
  timeoutSeconds?: number;
  /** Delivery rate cap in requests per second, 0-1000. 0 means unlimited. */
  rateLimitPerSecond?: number;
  /** Status codes that count as success, max 20. Null resets to the 2xx default. */
  successStatusCodes?: SuccessStatusCode[] | null;
  backoffType?: BackoffType | null;
  /** Retry delays in seconds, max 10 entries, each 1-86400. Null resets to the default schedule. */
  retryDelays?: number[] | null;
  /** Informational note recording which IPs this endpoint expects traffic from, max 1000. */
  ipAllowlistNotes?: string | null;
  /** Deliver through the dedicated static-IP proxy. */
  useStaticIp?: boolean;
  /** Consecutive failures that open the circuit, 1-100. */
  circuitFailureThreshold?: number;
  /** Consecutive successes that close a half-open circuit, 1-100. */
  circuitSuccessThreshold?: number;
  /** Seconds an open circuit waits before it probes again, 10-3600. */
  circuitCooldownSeconds?: number;
  /** Hold messages while the circuit is open (see `CreateEndpointInput.holdOnCircuitOpen`). */
  holdOnCircuitOpen?: boolean;
  /**
   * Switch the signature scheme. A different scheme generates a new key of that kind at once, bumps
   * `secretVersion` and ends any rotation grace period (the previous key stops signing). Switching
   * to `hmac-sha256` returns the new secret once, as `secret` on the response; switching to
   * `ed25519` returns the new `publicKey`.
   */
  signatureScheme?: SignatureScheme;

  /** @deprecated Never accepted by the API and no longer sent; subscribe the endpoint to event types instead (`client.subscriptions.create`). */
  filterTypes?: string[];
  /** @deprecated Renamed to `rateLimitPerSecond`; the value is sent under that name, and `rateLimitPerSecond` wins if both are set. */
  rateLimit?: number;
  /** @deprecated Never accepted by the API and no longer sent; the rate limit is always per second. */
  rateLimitPeriod?: number;
  /** @deprecated Never accepted by the API on endpoints and no longer sent; endpoints have no metadata column. */
  metadata?: Record<string, unknown>;
}

export interface ListEndpointsParams extends PaginationParams {
  applicationId?: string;
  isDisabled?: boolean;
}

/** What `endpoints.rotateSecret` returns for an `hmac-sha256` endpoint. */
export interface RotateHmacEndpointSecretResult {
  signatureScheme: 'hmac-sha256';
  /** The new signing secret (`whsec_...`). Shown once. */
  secret: string;
  /**
   * Until this time deliveries are signed with both the new and the previous secret, so a
   * receiver still holding the old one keeps verifying.
   */
  previousSecretExpiresAt: string;
  /** The endpoint's secret version after the rotation. */
  secretVersion: number;
}

/**
 * What `endpoints.rotateSecret` returns for an `ed25519` endpoint: a new key pair, of which only
 * the public half is ever returned.
 */
export interface RotateEd25519EndpointSecretResult {
  signatureScheme: 'ed25519';
  /** The new `whpk_` public key. Verify with it once you have switched over. */
  publicKey: string;
  /**
   * The `whpk_` public key being rotated out. Until `previousSecretExpiresAt` the
   * `webhook-signature` header carries `v1a,<old> v1a,<new>`, so this key keeps verifying.
   */
  previousPublicKey: string | null;
  /** Ed25519 endpoints have no shareable secret; the private key never leaves Hookbase. */
  secret?: undefined;
  /** Until this time deliveries are signed with both the new and the previous private key. */
  previousSecretExpiresAt: string;
  /** The endpoint's secret version after the rotation. */
  secretVersion: number;
}

/**
 * What `endpoints.rotateSecret` returns. Narrow on `signatureScheme`: HMAC endpoints get a new
 * `secret`, Ed25519 endpoints a new `publicKey` (and the outgoing `previousPublicKey`).
 */
export type RotateEndpointSecretResult =
  | RotateHmacEndpointSecretResult
  | RotateEd25519EndpointSecretResult;

/** Options for `endpoints.rotateSecret`. */
export interface RotateEndpointSecretParams {
  /** How long the previous key keeps signing alongside the new one, 0-86400 seconds. The API defaults to 3600. */
  gracePeriodSeconds?: number;
}

/** Options for `endpoints.test`. */
export interface TestEndpointParams {
  /** The event type to label the test with. */
  eventType?: string;
  /** The test payload; the API generates one when omitted. */
  payload?: Record<string, unknown>;
}

/** What `endpoints.test` returns. */
export interface EndpointTestResult {
  success: boolean;
  testEvent: { id: string; type: string; timestamp: string };
  delivery: {
    status: 'success' | 'failed';
    responseStatus: number;
    responseTimeMs: number;
    /** First 1000 characters. */
    responseBody: string;
    errorMessage: string | null;
    /** Provider-kind endpoints only. */
    providerMessageId?: string | null;
    /** Provider-kind endpoints only. */
    errorCode?: string | null;
  };
  signature: { header: string; value: string; timestamp: number };
}

export interface EndpointStats {
  totalMessages: number;
  totalSuccesses: number;
  totalFailures: number;
  successRate: number;
  averageLatency: number;
  recentFailures: number;
}

// ============================================
// Event Type Types
// ============================================

export interface EventType {
  id: string;
  organizationId: string;
  name: string;
  displayName: string | null;
  description: string | null;
  category: string | null;
  schema: Record<string, unknown> | null;
  schemaVersion: number | null;
  examplePayload: unknown;
  documentationUrl: string | null;
  /** 0=Critical, 1=High, 2=Normal, 3=Low, 4=Bulk; null for the platform default. */
  defaultPriority: number | null;
  isEnabled: boolean;
  isDeprecated: boolean;
  deprecatedAt: string | null;
  deprecatedMessage: string | null;
  isPublic: boolean;
  publishedAt: string | null;
  /** Present on list responses only. */
  subscriptionCount?: number;
  /** @deprecated The API has never sent this; `archive()` toggles `isEnabled`. Read `isEnabled`. */
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEventTypeInput {
  /** Lowercase, optionally dot-separated (e.g. `order.created`), max 100. */
  name: string;
  displayName?: string;
  description?: string;
  category?: string;
  /** JSON Schema for the payload; sent as the JSON string the API takes. */
  schema?: Record<string, unknown>;
  /** Example payload; sent as the JSON string the API takes. */
  examplePayload?: unknown;
  documentationUrl?: string;
  /** The API defaults to true. */
  isEnabled?: boolean;
  /** 0=Critical, 1=High, 2=Normal, 3=Low, 4=Bulk. */
  defaultPriority?: number;
}

export interface UpdateEventTypeInput {
  displayName?: string;
  description?: string;
  /** Null clears it. */
  category?: string | null;
  /** Null clears it. */
  schema?: Record<string, unknown> | null;
  /** Null clears it. */
  examplePayload?: unknown;
  /** Null clears it. */
  documentationUrl?: string | null;
  isEnabled?: boolean;
  isDeprecated?: boolean;
  /** Max 500. */
  deprecatedMessage?: string;
  isPublic?: boolean;
  /** 0=Critical, 1=High, 2=Normal, 3=Low, 4=Bulk. Null resets to the default. */
  defaultPriority?: number | null;
}

export interface ListEventTypesParams extends PaginationParams {
  category?: string;
  isEnabled?: boolean;
  search?: string;
}

// ============================================
// Subscription Types
// ============================================

/** How `labelFilters` combine: every filter must match (`all`, the default) or any one (`any`). */
export type LabelFilterMode = 'all' | 'any';

/** Label filters: a label must equal the value, or one of the values in an array (max 20). */
export type LabelFilters = Record<string, string | string[]>;

export interface Subscription {
  id: string;
  endpointId: string;
  eventTypeId: string;
  /**
   * The event type's name. List items carry it directly; `get` returns it nested as
   * `eventType.name` and the SDK copies it here. Create and update responses do not include it.
   */
  eventTypeName?: string;
  /** List only. */
  eventTypeDisplayName?: string | null;
  isEnabled: boolean;
  /** JSONata expression evaluated on the payload; the event is delivered only when it is truthy. */
  filterExpression?: string | null;
  labelFilters?: LabelFilters | null;
  labelFilterMode?: LabelFilterMode | null;
  /** Transform applied to the payload before delivery. */
  transformId?: string | null;
  /** 0=Critical … 4=Bulk; overrides the event type's default priority. */
  priorityOverride?: number | null;
  /** `latest`, or the version label the subscription is pinned to. */
  eventVersion?: string;
  eventVersionDeprecated?: boolean;
  eventVersionSunsetAt?: string | null;
  createdBy?: string | null;
  apiKeyId?: string | null;
  /** List only. */
  endpointUrl?: string;
  /** List only. */
  applicationId?: string;
  /** List only. */
  applicationName?: string;
  /** Get only. */
  endpoint?: { id: string; url: string };
  /** Get only. */
  eventType?: { id: string; name: string; displayName: string | null };
  /** Get only. */
  application?: { id: string; name: string };
  createdAt: string;
  /** @deprecated The API has never returned this; always undefined. */
  updatedAt?: string;
}

/** Filtering and routing options a subscription can carry. */
export interface SubscriptionFilterOptions {
  /** JSONata expression (max 1000 characters); validated by the API. */
  filterExpression?: string;
  /** Max 50 filters; keys max 64 characters, values max 256. */
  labelFilters?: LabelFilters;
  labelFilterMode?: LabelFilterMode;
  /** A transform's UUID. */
  transformId?: string;
}

export interface CreateSubscriptionInput extends SubscriptionFilterOptions {
  endpointId: string;
  eventTypeId: string;
  /** The API defaults to true. */
  isEnabled?: boolean;
  /** 0=Critical, 1=High, 2=Normal, 3=Low, 4=Bulk. */
  priorityOverride?: number | null;
  /** `latest` (follow new versions) or a version label to pin. Omitted pins the current latest. */
  eventVersion?: string;
}

export interface UpdateSubscriptionInput {
  isEnabled?: boolean;
  /** Null clears it. */
  filterExpression?: string | null;
  /** Null clears it. */
  labelFilters?: LabelFilters | null;
  labelFilterMode?: LabelFilterMode | null;
  /** Null clears it. */
  transformId?: string | null;
  /** Null resets to the event type's default. */
  priorityOverride?: number | null;
  /** `latest` or a version label. */
  eventVersion?: string;
}

/** Options for `subscriptions.bulkSubscribe` / `subscribeToMany`, applied to every subscription created. */
export interface BulkSubscribeOptions extends SubscriptionFilterOptions {
  /** Only `latest` is accepted for a bulk subscribe (labels differ per event type). */
  eventVersion?: 'latest';
}

export interface ListSubscriptionsParams extends PaginationParams {
  endpointId?: string;
  eventTypeId?: string;
  isEnabled?: boolean;
}

// ============================================
// Message Types
// ============================================

/**
 * Outbound message status. Open-ended: the statuses below are the ones the API uses today, and a
 * status added later still type-checks rather than being treated as impossible.
 *
 * - `awaiting_retry`: between attempts, waiting for the retry sweep.
 * - `awaiting_pull`: on a polling endpoint, waiting for its consumer to pull it.
 * - `fifo_waiting`: on a FIFO endpoint, queued behind the messages sent before it.
 * - `held`: the endpoint's circuit is open and it holds messages (`holdOnCircuitOpen`); sent when
 *   the circuit recovers, or dead-lettered at `holdExpiresAt`.
 */
export type MessageStatus =
  | 'pending'
  | 'processing'
  | 'success'
  | 'failed'
  | 'awaiting_retry'
  | 'awaiting_pull'
  | 'fifo_waiting'
  | 'held'
  | 'exhausted'
  | 'dlq'
  | (string & {});

export interface Message {
  id: string;
  applicationId: string;
  eventType: string;
  eventId: string | null;
  payload: Record<string, unknown>;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

/**
 * One delivery of an event to one endpoint, as `GET /outbound-messages` and
 * `GET /outbound-messages/:id` return it. The fields marked "get only" are on the single-message
 * response and absent from list items.
 */
export interface OutboundMessage {
  id: string;
  /** The outbound event this message delivers (what `send` returned as `eventId`). */
  eventId: string;
  eventType: string;
  applicationId: string;
  applicationName?: string;
  endpointId: string;
  /** Undefined when the endpoint has since been deleted. */
  endpointUrl?: string;
  status: MessageStatus;
  attempts: number;
  maxAttempts: number;
  lastResponseStatus: number | null;
  lastErrorMessage: string | null;
  /**
   * When a `held` message's hold ends. It is released to be sent as soon as the endpoint's circuit
   * recovers; one still held at this time goes to the DLQ. Null for every other status.
   */
  holdExpiresAt: string | null;
  createdAt: string;
  completedAt: string | null;

  /** Get only. */
  subscriptionId?: string | null;
  /** Get only. */
  eventTypeId?: string | null;
  /** Get only. */
  lastErrorType?: string | null;
  /** Get only. */
  payloadKey?: string;
  /** Get only. */
  payloadSizeBytes?: number | null;
  /** Get only. */
  payloadHash?: string | null;
  /** Get only. */
  metadata?: unknown;
  /** Get only. */
  priority?: number | null;
  /** Get only. */
  endpointDescription?: string | null;
  /** Get only. The stored payload, or null once retention has removed it. */
  payload?: unknown;
  /** Get only. W3C trace id of the send this message belongs to. */
  traceId?: string | null;
  /** Get only. The version label the payload was published in; null for an unversioned event type. */
  eventVersion?: string | null;
  /** Get only. The version the latest attempt delivered, after conversion to the subscription's pin. */
  deliveredEventVersion?: string | null;
  /**
   * Get only. The inbound event and delivery a bridge destination published this message's event
   * from, or null when the event was not sent by a bridge.
   */
  bridge?: OutboundMessageBridge | null;

  /** @deprecated The API calls this `eventId`; the SDK mirrors it here. Read `eventId`. */
  messageId: string;
  /** @deprecated The API calls this `lastErrorMessage`; the SDK mirrors it here. Read `lastErrorMessage`. */
  lastError: string | null;
  /** @deprecated The API has never sent this; always null. Read the attempts (`listAttempts`). */
  lastAttemptAt: string | null;
  /** @deprecated The API has never sent this; always null. */
  nextAttemptAt: string | null;
  /** @deprecated The API has never sent this; always null. Read `responseBody` on the attempts. */
  lastResponseBody: string | null;
  /** @deprecated The API has never sent this; always null. Read `completedAt`. */
  deliveredAt: string | null;
  /** @deprecated The API has never sent this; always null. */
  updatedAt: string | null;
}

/** Where a bridge destination's outbound event came from (`OutboundMessage.bridge`). */
export interface OutboundMessageBridge {
  /** The inbound event the bridge published. */
  inboundEventId: string;
  /** The inbound delivery that published it; null if the API could not link it. */
  deliveryId: string | null;
  /** How many bridges the event has crossed, counting this one; null if not recorded. */
  hop: number | null;
}

/** One delivery attempt, as `GET /outbound-messages/:id/attempts` returns it. */
export interface MessageAttempt {
  id: string;
  /** The outbound message this attempt belongs to. */
  messageId: string;
  attemptNumber: number;
  status: string;
  responseStatus: number | null;
  responseHeaders: Record<string, string> | null;
  responseBody: string | null;
  responseTimeMs: number | null;
  totalTimeMs: number | null;
  errorType: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  requestUrl: string | null;
  requestHeaders: Record<string, string> | null;
  requestBodySize: number | null;
  triggeredBy: string | null;
  triggeredByUser: string | null;
  createdAt: string;
  completedAt: string | null;

  /** @deprecated The API calls this `messageId`; the SDK mirrors it here. */
  outboundMessageId: string;
  /** @deprecated The API calls this `errorMessage`; the SDK mirrors it here. */
  error: string | null;
  /** @deprecated The API calls this `responseTimeMs`; the SDK mirrors it here. */
  latencyMs: number | null;
  /** @deprecated The API calls this `createdAt`; the SDK mirrors it here. */
  attemptedAt: string;
}

export interface SendMessageInput {
  eventType: string;
  payload: Record<string, unknown>;
  /** Labels subscriptions can filter on (`labelFilters`). Max 20; values max 255 characters. */
  labels?: Record<string, string>;
  /** 0=Critical, 1=High, 2=Normal, 3=Low, 4=Bulk. Defaults to the event type's priority. */
  priority?: number;
  /** The event version the payload is in: `latest` (the default) or a version label. */
  eventVersion?: string;
  /**
   * Deliver to these endpoints only (max 100) instead of every subscribed endpoint. Sent as
   * `endpointIds`, and also as `endpointId` when there is exactly one.
   */
  endpointIds?: string[];
  /** Deliver to this one endpoint only. Merged with `endpointIds`. */
  endpointId?: string;
  /**
   * Makes the send safe to repeat: the API returns the first send's result for a repeated key
   * instead of sending again. Max 255. Wins over `RequestOptions.idempotencyKey`. When neither is
   * set the SDK generates one per `send` call, so its own retries cannot send twice.
   */
  idempotencyKey?: string;
  /** Flat key/value pairs; values must be strings (max 1000), numbers, booleans or null. Max 50 keys. */
  metadata?: Record<string, unknown>;
  /** @deprecated The API has never accepted this field and stripped it. No longer sent; use `idempotencyKey` to deduplicate. */
  eventId?: string;
}

export interface SendMessageResponse {
  /** The outbound event created (or, for a repeated idempotency key, the original one). */
  eventId: string;
  /** How many outbound messages were queued — one per targeted endpoint. */
  messagesQueued: number;
  /** The endpoints the event was queued for. */
  endpoints: Array<{ id: string; url: string }>;
  /**
   * How many of the queued messages were created `held`, because their endpoint's circuit is open
   * and it holds messages (`holdOnCircuitOpen`). Absent when none were, and on a repeated
   * idempotency key. The response does not say which endpoints' messages are held.
   */
  messagesHeld?: number;
  /** The version label the payload was published in. Absent for an unversioned event type. */
  eventVersion?: string;

  /** @deprecated The API calls this `eventId`; the SDK mirrors it here. Read `eventId`. */
  messageId: string;
  /**
   * @deprecated The send response carries endpoints, not outbound messages: each entry's `id`
   * is the ENDPOINT id, not a message id. Read `endpoints`, and list messages by `eventId`'s
   * endpoints for message ids.
   *
   * `status` is derived from `messagesHeld`, the only status the response carries: `held` when
   * every message was held, `pending` when none was, and `unknown` when only some were (the
   * response does not say which). On a repeated idempotency key the API omits `messagesHeld`, so
   * every entry reads `pending` there even if messages were held. `pending` also covers messages
   * that started as `awaiting_pull` (polling endpoints) or `fifo_waiting` (FIFO endpoints). List
   * the messages for their real status.
   */
  outboundMessages: Array<{
    id: string;
    endpointId: string;
    status: MessageStatus | 'unknown';
  }>;
}

/** What replaying an outbound message (or retrying a DLQ one) returns. */
export interface MessageReplayResult {
  originalMessageId: string;
  /** The id of the NEW outbound message carrying the replay. */
  newMessageId: string;
  /** `queued` today. */
  status: string;
}

export interface ListMessagesParams extends PaginationParams {
  applicationId?: string;
  endpointId?: string;
  status?: MessageStatus;
  eventType?: string;
  /** @deprecated The message list does not filter by date; ignored by the API. `export` does take it. */
  startDate?: string;
  /** @deprecated The message list does not filter by date; ignored by the API. `export` does take it. */
  endDate?: string;
}

export interface ListOutboundMessagesParams extends PaginationParams {
  endpointId?: string;
  /** @deprecated The message list has no event filter; this is ignored by the API. */
  messageId?: string;
  status?: MessageStatus;
  eventType?: string;
  /** @deprecated The message list does not filter by date; ignored by the API. `export` does take it. */
  startDate?: string;
  /** @deprecated The message list does not filter by date; ignored by the API. `export` does take it. */
  endDate?: string;
}

// ============================================
// Portal Token Types
// ============================================

export interface PortalToken {
  id: string;
  /** The application the token is for. The API omits it; the SDK fills it from the call's argument. */
  applicationId: string;
  /** The plaintext token: on `create` only, shown once. */
  token?: string;
  tokenPrefix?: string;
  name?: string;
  scopes: string[];
  expiresAt: string;
  createdAt: string;
  /** List only. */
  lastUsedAt?: string | null;
  /** List only. */
  useCount?: number;
  /** List only. */
  revokedAt?: string | null;
  apiKeyId?: string | null;
  revokedByApiKeyId?: string | null;
  isExpired?: boolean;
  isRevoked?: boolean;
}

export interface CreatePortalTokenInput {
  /** Optional name for the token */
  name?: string;
  /** Token scopes (default: ['read', 'write']) */
  scopes?: Array<'read' | 'write'>;
  /** Token expiration in days (1-365, default: 30) */
  expiresInDays?: number;
  /** IP whitelist */
  allowedIps?: string[];
}

// ============================================
// Webhook Verification Types
// ============================================

export interface WebhookHeaders {
  'webhook-id': string;
  'webhook-timestamp': string;
  'webhook-signature': string;
}

export interface VerifyOptions {
  /** Tolerance for timestamp validation in seconds (default: 300 = 5 minutes) */
  tolerance?: number;
}

// ============================================
// Source Types (Inbound)
// ============================================

/**
 * Providers the API accepts for a source today.
 *
 * Mirrors `SUPPORTED_SIGNATURE_PROVIDERS` in the API (`api/src/utils/signature-schemes.ts`): 71
 * signature schemes plus the aliases `svix`, `clerk`, `resend`, `render`, `etsy`, `stytch` (all of
 * `standard-webhooks`) and `generic` (of `custom`). Regenerate with
 * `npx tsx scripts/print-source-enums.ts` in the api package.
 */
export type KnownSourceProvider =
  | 'adyen'
  | 'airtable'
  | 'asana'
  | 'auth0'
  | 'aws-sns'
  | 'bigcommerce'
  | 'bitbucket'
  | 'braintree'
  | 'calendly'
  | 'chargebee'
  | 'circleci'
  | 'clerk'
  | 'clickup'
  | 'cloudflare'
  | 'coinbase-commerce'
  | 'custom'
  | 'datadog'
  | 'discord'
  | 'docusign'
  | 'etsy'
  | 'freshdesk'
  | 'generic'
  | 'github'
  | 'gitlab'
  | 'gitlab-signing-token'
  | 'gocardless'
  | 'grafana'
  | 'grafana-hmac'
  | 'grafana-hmac-timestamped'
  | 'heroku'
  | 'hubspot'
  | 'intercom'
  | 'jira'
  | 'klaviyo'
  | 'launchdarkly'
  | 'lemonsqueezy'
  | 'linear'
  | 'mailchimp'
  | 'mailgun'
  | 'mollie'
  | 'netlify'
  | 'newrelic'
  | 'notion'
  | 'okta'
  | 'paddle'
  | 'pagerduty'
  | 'paypal'
  | 'pipedrive'
  | 'postmark'
  | 'railway'
  | 'razorpay'
  | 'render'
  | 'resend'
  | 'segment'
  | 'sendgrid'
  | 'sentry'
  | 'shopify'
  | 'slack'
  | 'square'
  | 'standard-webhooks'
  | 'stripe'
  | 'stytch'
  | 'supabase'
  | 'supabase-auth-hooks'
  | 'svix'
  | 'telegram'
  | 'terraform-cloud'
  | 'trello'
  | 'twilio'
  | 'typeform'
  | 'vercel'
  | 'whatsapp'
  | 'wise'
  | 'wise-sandbox'
  | 'woocommerce'
  | 'workos'
  | 'zendesk'
  | 'zoom';

/**
 * A source's provider: any of {@link KnownSourceProvider}, which editors still autocomplete, or
 * any other string. The API adds providers faster than this package ships, so a closed union
 * would make a source with a newer provider a type error in code that only reads it. The API
 * validates the value on create and update and answers an unknown one with a 400.
 */
export type SourceProvider = KnownSourceProvider | (string & {});

/**
 * Corrected in 2026-09: `header` and `event_id` were never accepted, and the
 * three values the API actually defaults to and documents were missing. `auto` is the default.
 */
export type DedupStrategy = 'auto' | 'provider_id' | 'payload_hash' | 'idempotency_key' | 'none';
export type IpFilterMode = 'none' | 'allowlist' | 'denylist' | 'both';

/**
 * How a source checks the requests it receives (header auth, API migration 0154):
 *
 * - `signature`: the provider's own signature scheme. The default, and what a source the API has
 *   no method for reads as.
 * - `bearer`: `Authorization: Bearer <token>`.
 * - `basic`: HTTP Basic auth (`Authorization: Basic <base64(username:password)>`).
 * - `header`: `<verificationHeader>: <token>`, a header you name.
 *
 * For the last three the credential is the source's `signingSecret`, revealed and rotated like a
 * signing secret. Any other string is allowed so a method added later still reads; the API answers
 * an unknown one with a 400.
 */
export type SourceVerificationMethod = 'signature' | 'bearer' | 'basic' | 'header' | (string & {});

/**
 * A source as the API returns it.
 *
 * The signing secret is never included: GET and PATCH responses carry `hasSigningSecret` and the
 * last four characters instead. The full value is returned exactly twice — by `create()`, which
 * resolves to a {@link SourceWithSecret}, and by `revealSecret()`.
 *
 * `hasSigningSecret: false` is not always a problem; check the two flags beside it.
 * `verifiesWithoutSecret` means the provider signs with a key Hookbase already holds (Wise, AWS
 * SNS), so events are verified with nothing set. `awaitingSigningSecret` means the vendor issues
 * the secret only after the URL is registered with it (Asana, Notion) and it has not been set yet.
 */
export interface Source {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  provider: SourceProvider | null;
  /**
   * The provider-catalog entry (`providers.list()` id) the source was made from, or null. Set on
   * create only; nothing changes it later. Null on sources created before the API recorded it.
   */
  catalogProvider: string | null;
  description: string | null;
  /** Whether a signing secret is set. The secret itself is not returned here. */
  hasSigningSecret: boolean;
  /** Last four characters of the signing secret, prefixed with `...`, or null if none is set. */
  signingSecretLast4: string | null;
  /** The provider verifies with a key Hookbase already holds (`wise`, `wise-sandbox`, `aws-sns`):
   *  there is no secret to set, and `hasSigningSecret` stays false on a fully verified source. */
  verifiesWithoutSecret: boolean;
  /** The vendor issues the secret only once this URL is registered with it (`asana`, `notion`) and
   *  it has not been set yet; events are unverified until it is. For Notion, see
   *  `sources.getPendingVerification()`. */
  awaitingSigningSecret: boolean;
  /** Reject events whose signature fails verification. Defaults to false: a failing event is
   *  flagged with `signatureValid: false` and delivered anyway. */
  rejectInvalidSignatures: boolean;
  /**
   * How requests are checked: the provider's `signature`, or a static credential in a header
   * (`bearer`, `basic` or `header`), which is the source's signing secret.
   */
  verificationMethod: SourceVerificationMethod;
  /** The header a `header` source reads its token from, stored lowercase. Null for every other method. */
  verificationHeader: string | null;
  rateLimitPerMinute: number | null;
  isActive: boolean;
  customDomainId: string | null;
  ipFilterMode: IpFilterMode;
  ipAllowlist: string[];
  ipDenylist: string[];
  encryptFields: string[];
  maskFields: string[];
  dedupEnabled: boolean;
  dedupStrategy: DedupStrategy;
  dedupWindowHours: number;
  dedupCustomHeader: string | null;
  /** Transient mode - payloads never stored at rest (HIPAA/GDPR compliance) */
  transientMode: boolean;
  /** HTTP verbs the ingest endpoint accepts. Empty array means any method. */
  allowedMethods: IngestMethod[];
  eventCount: number;
  routeCount: number;
  /** Returned by `get()` and `create()`. Not included in `list()` responses. */
  ingestUrl?: string;
  /**
   * The source's provider connection (`sources.connect()`), or null when it isn't connected.
   * Sent by `get()` and `list()` only. `sources.getConnection()` has the full connection.
   */
  connection?: SourceConnectionSummary | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * HTTP verbs an ingest endpoint can be restricted to.
 */
export type IngestMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';

/** What `create()` returns: a source plus the one look at its signing secret you get. */
export interface SourceWithSecret extends Source {
  /** The signing secret in full, this once. `null` when there is none to show: the provider
   *  verifies without one (`verifiesWithoutSecret`), the vendor issues it after registration
   *  (`awaitingSigningSecret`), or the provider does not sign. */
  signingSecret: string | null;
  /** Meta providers (`whatsapp`) only: the verify token to paste into Meta's webhook setup, in
   *  full, this once. `sources.verifyToken()` reveals it later. */
  verifyToken?: string;
  ingestUrl: string;
}

/**
 * A verification token a vendor (Notion) delivered to the ingest URL during registration. The
 * request carrying it was unauthenticated, so it is held: paste `token` into the vendor's verify
 * form, and once the vendor accepts it call `sources.adoptPendingVerification()`.
 */
export interface PendingVerification {
  provider: string;
  token: string;
  receivedAt: string;
  clientIp: string | null;
}

// ============================================
// Source Connections (Inbound)
// ============================================

/**
 * A provider a source can be connected to. The API accepts `stripe`, `github` and `paddle`; any
 * other string is allowed so a provider added later still reads (and the API answers an unknown
 * one with a 400).
 */
export type SourceConnectionProvider = 'stripe' | 'github' | 'paddle' | (string & {});

/** From the key's prefix: `live` or `test` (Stripe), `live` (GitHub), `live` or `sandbox` (Paddle). */
export type SourceConnectionEnvironment = 'live' | 'test' | 'sandbox' | (string & {});

/**
 * - `pending`: a connect is in progress.
 * - `active`: registered and in use.
 * - `error`: the last recovery run failed (see `lastError`).
 * - `credential_invalid`: the provider refused the stored key; replace it with
 *   `sources.updateConnection(id, { credential })`.
 */
export type SourceConnectionStatus =
  | 'pending'
  | 'active'
  | 'error'
  | 'credential_invalid'
  | (string & {});

/**
 * How recovery got an event to the source: `self_ingest` (Hookbase fetched the Stripe event and
 * ingested it), `redelivery` (GitHub was asked to redeliver) or `replay` (Paddle was asked to
 * replay the notification).
 */
export type RecoveryMethod = 'self_ingest' | 'redelivery' | 'replay' | (string & {});

/**
 * - `pending`: requested or to be retried, not arrived yet.
 * - `recovered`: it reached the source.
 * - `gave_up`: 3 attempts failed, or the provider no longer has it.
 */
export type RecoveryItemStatus = 'pending' | 'recovered' | 'gave_up' | (string & {});

/**
 * Why a recovery run ended. `needs_action`: something on the provider or source has to change (a
 * permission, a missing webhook, the source's IP allowlist); `lastError` says what.
 * `source_unavailable`: the source is disabled.
 */
export type RecoveryStoppedReason =
  | 'caught_up'
  | 'behind'
  | 'rate_limited'
  | 'credential_invalid'
  | 'provider_error'
  | 'needs_action'
  | 'source_unavailable'
  | 'ingest_error'
  | 'internal_error'
  | (string & {});

/** What `Source.connection` shows about a source's provider connection. */
export interface SourceConnectionSummary {
  provider: SourceConnectionProvider;
  status: SourceConnectionStatus;
  environment: SourceConnectionEnvironment;
  /** Recovery is on. */
  reconcileEnabled: boolean;
}

/** The result of one recovery run (`SourceConnection.lastRun`). */
export interface RecoveryRun {
  startedAt: string;
  finishedAt: string;
  /** Events the provider listed as not delivered. */
  found: number;
  /** Events the source turned out to have received after all. */
  alreadyReceived: number;
  /**
   * Events that reached the source: Stripe events Hookbase ingested, and earlier redeliveries or
   * replays that have since arrived.
   */
  recovered: number;
  /** Redeliveries (GitHub) and replays (Paddle) requested. */
  requested: number;
  /** Events given up on: 3 attempts failed, or the provider no longer has them. */
  gaveUp: number;
  /** There is more to scan; the next run is due within 2 minutes instead of 15. */
  behind: boolean;
  stoppedReason: RecoveryStoppedReason;
  /** Stripe only, when set: the scan skipped events from before this time (past the lookback window). */
  droppedBefore?: string;
}

/**
 * A source's connection to its provider: the webhook Hookbase registered with the stored API key,
 * and the state of recovery. The key itself is never returned, only `credentialHint`.
 */
export interface SourceConnection {
  id: string;
  provider: SourceConnectionProvider;
  environment: SourceConnectionEnvironment;
  status: SourceConnectionStatus;
  /** The key's prefix and its last 4 characters, e.g. `rk_live_…a1b2`. */
  credentialHint: string;
  /** When the key expires, where the provider says (GitHub fine-grained tokens); null otherwise. */
  credentialExpiresAt: string | null;
  /**
   * The provider account: `Stripe (live mode)`, the GitHub `owner/repo` or organization,
   * `Paddle (sandbox)`. Null while a connect is pending.
   */
  accountLabel: string | null;
  /** The provider's id for the webhook Hookbase created. Null until it is registered. */
  remoteId: string | null;
  /**
   * The event types the webhook was registered with; `['*']` for every event. For Paddle, `*` is
   * stored as the list of event names it stood for.
   */
  events: string[];
  /**
   * The source's settings before connect changed them. Disconnecting doesn't restore them. Null
   * while a connect is pending.
   */
  priorSourceSettings: {
    provider: string | null;
    hadSigningSecret: boolean;
    rejectInvalidSignatures: boolean | null;
    dedupEnabled: boolean | null;
    dedupStrategy: string | null;
    dedupWindowHours: number | null;
    dedupCustomHeader: string | null;
  } | null;
  /**
   * GitHub only: where the webhook is. `kind: 'repo'` has `owner` and `repo`; `kind: 'org'` has
   * `org`. Null for other providers.
   */
  githubTarget: {
    kind: 'repo' | 'org' | (string & {});
    owner?: string;
    repo?: string;
    org?: string;
  } | null;
  /** Recovery is on. On from connect; recovery runs only on Pro and Business plans. */
  reconcileEnabled: boolean;
  /** A recovery run (or a cleanup attempt) is in progress. */
  running: boolean;
  /**
   * When recovery is next due. Null when recovery is off or the status is `pending` or
   * `credential_invalid`.
   */
  nextRunAt: string | null;
  lastRunAt: string | null;
  /** The last recovery run's result. Null before the first run. */
  lastRun: RecoveryRun | null;
  /** Why the last run failed, while the status is `error` or `credential_invalid`. */
  lastError: string | null;
  consecutiveFailures: number;
  /** Events recovery has got to the source since connect. */
  recoveredTotal: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * `sources.connect()` input. The key goes to Hookbase only: it is stored encrypted, never
 * returned, and never written to the SDK's debug log.
 */
export interface ConnectSourceInput {
  /** Must match the source's provider when it has one. */
  provider: SourceConnectionProvider;
  /**
   * The provider API key (1-300 characters). Its prefix sets the connection's environment.
   * - Stripe: a restricted key (`rk_live_` or `rk_test_`) with Webhook Endpoints: Write and
   *   Events: Read. A full secret key (`sk_...`) is refused.
   * - GitHub: a fine-grained personal access token (`github_pat_`) limited to the repository or
   *   organization, with Webhooks: Read and write.
   * - Paddle: an API key (`pdl_live_apikey_` or `pdl_sdbx_apikey_`) with
   *   `notification_setting.write` and `notification.write`.
   */
  credential: string;
  /**
   * Event types to subscribe the webhook to (1-300), in the provider's names: `invoice.paid`
   * (Stripe), `pull_request` (GitHub), `transaction.completed` (Paddle). `['*']` alone, the
   * default, subscribes to every event.
   */
  events?: string[];
  /** GitHub only: `owner/repo`. Give this or `githubOrganization`, not both. */
  githubRepository?: string;
  /** GitHub only: an organization name, for a webhook on all its repositories. */
  githubOrganization?: string;
}

/** What `sources.connect()` returns. */
export interface ConnectSourceResult {
  connection: SourceConnection;
  /**
   * Anything to fix at the provider or on the source: other webhooks that already deliver to this
   * source (they sign with a different secret, so their deliveries now fail verification), or a
   * Stripe source's IP allowlist, which would block recovered events.
   */
  warnings: string[];
}

/** `sources.updateConnection()` input: give `credential`, `reconcileEnabled`, or both. */
export interface UpdateSourceConnectionInput {
  /**
   * A replacement API key for the same provider account and environment, with the permissions
   * connect needs. Saving one sets the status back to `active` and schedules a recovery run.
   */
  credential?: string;
  /** Turn recovery on or off. `true` needs a Pro or Business plan. */
  reconcileEnabled?: boolean;
}

/** What `sources.disconnect()` returns. A provider failure doesn't fail the disconnect. */
export interface DisconnectSourceResult {
  success: boolean;
  /** The provider's webhook is gone (or was already). */
  remoteRemoved: boolean;
  /**
   * The webhook couldn't be removed now (the provider was unreachable or rate-limited, or a
   * stalled connect is being cleaned up); Hookbase keeps trying in the background.
   */
  retrying: boolean;
  /**
   * What happened to the webhook when it wasn't removed, e.g. that it must be deleted at the
   * provider. Null when it was removed.
   */
  message: string | null;
}

/** An event recovery found missing for a source (the recovery ledger). */
export interface RecoveryItem {
  /** The provider's event id: `evt_...` (Stripe), the delivery guid (GitHub), the event id (Paddle). */
  providerEventId: string;
  method: RecoveryMethod;
  status: RecoveryItemStatus;
  attempts: number;
  /**
   * The provider's id for the delivery (GitHub) or notification (Paddle) that was retried. Null
   * for Stripe.
   */
  providerRef: string | null;
  /** The Hookbase event it arrived as, when known. */
  eventId: string | null;
  firstSeenAt: string;
  lastAttemptAt: string | null;
  recoveredAt: string | null;
}

export interface ListRecoveryItemsParams {
  /** Only items with this status. Omit for all. */
  status?: RecoveryItemStatus;
  /** 1 to 100. The API defaults to 50. */
  limit?: number;
}

/** How connected-source recovery got an event to its source (`EventDetail.recovery`). */
export interface EventRecovery {
  method: RecoveryMethod;
  recoveredAt: string;
}

export interface CreateSourceInput {
  name: string;
  /** Required: it forms the ingest URL, `/ingest/<org>/<slug>`, and cannot be changed later. */
  slug: string;
  provider?: SourceProvider;
  /**
   * The provider-catalog entry (`providers.list()` id) this source is made from, max 100
   * characters; an id the catalog doesn't have is a 400. Set it when the source is for a catalog
   * vendor, even one saved under another `provider` (several are saved as Custom HMAC). For those,
   * the vendor's published IP ranges in `ipAllowlist` no longer count as a verified sender for
   * bridge destinations, since the vendor sends every customer's webhooks from them. Create only:
   * it cannot be changed later.
   */
  catalogProvider?: string | null;
  description?: string;
  /**
   * What to supply depends on the provider (the catalog's `signatureVerification.secretSource`;
   * see `providers.get()`):
   * - `provider`: the vendor issues it. Required for several (`standard-webhooks` and its
   *   aliases, `airtable`, `gitlab-signing-token`, `supabase-auth-hooks`, `discord`, `sendgrid`);
   *   a missing or malformed one is a 400.
   * - `operator`: omit it and the API generates one, returned once on the created source.
   * - `either` (`tally`, `sumsub`, `launchdarkly`, `bitbucket`, `jira`, `heroku`, `calendly`): the
   *   vendor issues a secret and also accepts one typed in. Omit it and the API generates one,
   *   returned once on the created source, to paste into the vendor; or paste the vendor's.
   * - `public_key`: the vendor's public key (PEM or base64).
   * - `built_in` (`wise`, `wise-sandbox`, `aws-sns`): send nothing; any secret is a 400.
   *
   * With a `verificationMethod` other than `signature` it is the credential instead: the token
   * (`bearer`, `header`), or `username:password` or its base64 (`basic`). Omit it and the API
   * generates one, returned once on the created source.
   */
  signingSecret?: string;
  /** Meta providers (`whatsapp`) only; a 400 for any other. Omit it and the API generates one. */
  verifyToken?: string;
  /**
   * Reject events whose signature fails verification. Defaults to false, or to true with a
   * `verificationMethod` other than `signature`.
   */
  rejectInvalidSignatures?: boolean;
  /**
   * How requests are checked; `signature` (the provider's scheme) when omitted. `bearer`, `basic`
   * and `header` check `signingSecret` as a static credential instead. Not for providers verified
   * with a key they publish (`wise`, `wise-sandbox`, `aws-sns`): the API answers 400.
   */
  verificationMethod?: SourceVerificationMethod;
  /**
   * The header a `header` source reads its token from, such as `X-Webhook-Token` (stored
   * lowercase). Required with `verificationMethod: 'header'` and refused with any other method.
   */
  verificationHeader?: string | null;
  rateLimitPerMinute?: number | null;
  ipFilterMode?: IpFilterMode;
  ipAllowlist?: string[];
  ipDenylist?: string[];
  /** JSONPath expressions whose values are encrypted at rest. */
  encryptFields?: string[];
  /** JSONPath expressions whose values are masked in stored payloads. */
  maskFields?: string[];
  dedupEnabled?: boolean;
  dedupStrategy?: DedupStrategy;
  /** Deduplication window in hours, 1 to 168. */
  dedupWindowHours?: number;
  /** Header to deduplicate on when dedupStrategy is 'idempotency_key'. */
  dedupCustomHeader?: string;
  /** Enable transient mode - payloads never stored at rest (HIPAA/GDPR compliance) */
  transientMode?: boolean;
  /** Restrict the ingest endpoint to these HTTP verbs. Omit or [] to accept any method. */
  allowedMethods?: IngestMethod[] | null;
}

export interface UpdateSourceInput {
  name?: string;
  description?: string | null;
  provider?: SourceProvider | null;
  isActive?: boolean;
  /**
   * `null` removes the secret, except on a source with a `verificationMethod` other than
   * `signature`, which always needs its credential (400).
   */
  signingSecret?: string | null;
  /** Meta providers (`whatsapp`) only. `''` or `null` generates a fresh one. */
  verifyToken?: string | null;
  rejectInvalidSignatures?: boolean;
  /**
   * Change how requests are checked. Moving between `signature` and a header method, or into or
   * out of `basic`, needs the new credential as `signingSecret` in the same update (on the way back
   * to `signature`, the provider's own secret); `bearer` and `header` share a token, so moving
   * between them keeps it. Moving off `header` clears `verificationHeader`.
   */
  verificationMethod?: SourceVerificationMethod;
  /**
   * The header a `header` source reads its token from. Needed when switching to `header` unless
   * the source already has one; refused with any other method. `null` clears it.
   */
  verificationHeader?: string | null;
  rateLimitPerMinute?: number | null;
  ipFilterMode?: IpFilterMode;
  ipAllowlist?: string[] | null;
  ipDenylist?: string[] | null;
  encryptFields?: string[] | null;
  maskFields?: string[] | null;
  dedupEnabled?: boolean;
  dedupStrategy?: DedupStrategy | null;
  dedupWindowHours?: number | null;
  dedupCustomHeader?: string | null;
  /** Enable transient mode - payloads never stored at rest (HIPAA/GDPR compliance) */
  transientMode?: boolean;
  /** Restrict the ingest endpoint to these HTTP verbs. Pass [] to accept any method again. */
  allowedMethods?: IngestMethod[] | null;
}

// ============================================
// Provider Catalog (public, no auth)
// ============================================

/**
 * Who produces a provider's credential. `provider`: the vendor issues it, paste it as
 * `signingSecret`. `operator`: Hookbase generates it when omitted, paste it into the vendor.
 * `either`: the vendor issues one and also accepts one typed in; omit it and Hookbase generates
 * one (returned once on create) to paste into the vendor, or paste the vendor's. `rotateSecret()`
 * is allowed, as for `operator`. `public_key`: paste the vendor's public key. `built_in`: nothing
 * to enter, events are still verified. `none`: the vendor does not sign. Open-ended, like
 * {@link SourceProvider}.
 */
export type ProviderSecretSource =
  | 'provider' | 'operator' | 'either' | 'public_key' | 'built_in' | 'none' | (string & {});

/** The verification scheme's kind. Open-ended for the same reason. */
export type ProviderSignatureKind =
  | 'hmac' | 'shared_secret' | 'bespoke' | 'asymmetric' | (string & {});

/** The secret fields a create flow needs, as catalog list items carry them. */
export interface ProviderSignatureVerificationSummary {
  supported: boolean;
  /** Absent for catalog entries with no scheme (those that fall back to `custom`). */
  kind?: ProviderSignatureKind;
  secretSource: ProviderSecretSource;
  secretLabel: string;
  secretPlaceholder?: string;
  /** The vendor issues the secret only after the source's URL is registered with it. */
  secretAfterRegistration?: boolean;
}

/** The full block from `providers.get()`. */
export interface ProviderSignatureVerification extends ProviderSignatureVerificationSummary {
  algorithm: string;
  headerName: string;
  secretLocationHint: string;
  /** One sentence on where the value comes from or goes, in the vendor's own UI wording. */
  secretInstruction: string;
  /** A required shape: `whsec_`-prefixed base64, or a generated HTTP Basic auth pair. */
  secretFormat?: 'whsec' | 'basic_auth' | (string & {});
  /** Present for Meta providers, which also use a verify token. */
  verifyToken?: { label: string; instruction: string };
}

export interface ProviderEventType {
  type: string;
  description: string;
}

/**
 * A provider as the catalog list returns it. `id` is the catalog's id; `hookbaseProvider` is the
 * value to use as a source's `provider`. They differ for some entries (catalog `mollie-nextgen`
 * is provider `mollie`, and several entries map to `custom`).
 */
export interface CatalogProvider {
  id: string;
  name: string;
  category: string;
  description: string;
  icon: string;
  eventTypeCount: number;
  hookbaseProvider: SourceProvider;
  hasSignatureVerification: boolean;
  hasIpRanges: boolean;
  /** `null` when the provider has none. Absent from API versions that predate the summary on
   *  list items; fall back to `providers.get(id)` then. */
  signatureVerification?: ProviderSignatureVerificationSummary | null;
}

export interface ProviderCatalogList {
  providers: CatalogProvider[];
  categories: string[];
  total: number;
}

/** One provider in full, from `providers.get()`. */
export interface CatalogProviderDetail {
  id: string;
  name: string;
  category: string;
  description: string;
  website: string;
  docsUrl: string;
  icon: string;
  hookbaseProvider: SourceProvider;
  signatureVerification: ProviderSignatureVerification | null;
  eventTypes: ProviderEventType[];
  /** Example payloads keyed by event type. */
  samplePayloads: Record<string, unknown>;
  ipRanges: string[] | null;
  setupGuide: string[];
}

export interface ProviderEvents {
  providerId: string;
  providerName: string;
  eventTypes: ProviderEventType[];
  samplePayloads: Record<string, unknown>;
}

export interface ListCatalogProvidersParams {
  category?: string;
  /** Matched against name, description and category. */
  search?: string;
}

export interface ListSourcesParams {
  page?: number;
  pageSize?: number;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  search?: string;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  provider?: SourceProvider;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  isActive?: boolean;
}

// ============================================
// Destination Types (Inbound)
// ============================================

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type AuthType = 'none' | 'basic' | 'bearer' | 'api_key' | 'custom_header';
export type DestinationType =
  | 'http'
  | 's3'
  | 'r2'
  | 'gcs'
  | 'azure_blob'
  | 'sqs'
  | 'eventbridge'
  | 'servicebus'
  | 'pubsub'
  | 'oci_queue'
  | 'bridge';

/**
 * What a destination is for, set on create and never changed (shadow traffic, API migration 0153):
 *
 * - `live`: it gets deliveries. The default.
 * - `shadow`: it gets sampled copies of the events its routes match, with personal data replaced
 *   by fakes, and never a production delivery. For a tunnel or a preview deployment. A route's
 *   `mode` is its destination's purpose.
 *
 * Any other string is allowed so a purpose added later still reads.
 */
export type DestinationPurpose = 'live' | 'shadow' | (string & {});

export interface S3Config {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  prefix?: string;
  fileFormat?: 'json' | 'jsonl';
  partitionBy?: 'date' | 'hour' | 'source';
}

export interface R2Config {
  bucket: string;
  prefix?: string;
  fileFormat?: 'json' | 'jsonl';
  partitionBy?: 'date' | 'hour' | 'source';
}

export interface GCSConfig {
  bucket: string;
  projectId: string;
  serviceAccountKey: string;
  prefix?: string;
  fileFormat?: 'json' | 'jsonl';
  partitionBy?: 'date' | 'hour' | 'source';
}

export interface AzureBlobConfig {
  accountName: string;
  accountKey: string;
  containerName: string;
  prefix?: string;
  fileFormat?: 'json' | 'jsonl';
  partitionBy?: 'date' | 'hour' | 'source';
}

export type WarehouseConfig = S3Config | R2Config | GCSConfig | AzureBlobConfig;

/**
 * A bridge destination's config (`type: 'bridge'`). A bridge publishes each delivery as an outbound
 * event to the endpoints subscribed to its event type, instead of sending it to a URL.
 *
 * Each mode's fields are refused in the other mode, and any other key is refused (400).
 */
export interface BridgeConfig {
  /** `fixed`: always publish `eventType`. `field`: publish the type named in each payload. */
  eventTypeSource: 'fixed' | 'field';
  /** Fixed mode, required: an existing, enabled outbound event type. */
  eventType?: string;
  /** Field mode, required: a dot path into the payload (max 5 segments, e.g. `data.type`). */
  eventTypeField?: string;
  /**
   * Field mode, optional: put in front of the field's value (e.g. `stripe.`), max 50 characters,
   * lowercase letters, digits and dots, starting with a letter.
   */
  eventTypePrefix?: string;
  /** Publish to this application's endpoints only. Unset or null: every application's. */
  applicationId?: string | null;
  /**
   * Also publish events whose sender the source did not verify (no valid signature with the
   * source's own secret, and no IP allowlist that counts). Off by default; turning it on lets
   * anyone who can reach the source URL publish to your endpoints.
   */
  allowUnverifiedSources?: boolean;
}

export interface FieldMapping {
  source: string;
  target: string;
  type: 'string' | 'number' | 'boolean' | 'timestamp' | 'json';
  default?: string;
}

export interface Destination {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  /**
   * @deprecated Always null. `destinations` has no description column, so the API never returns
   * one -- see the same field on CreateDestinationInput. Reading it renders an empty value, not
   * the destination's description.
   */
  description: string | null;
  type: DestinationType;
  url: string;
  method: HttpMethod;
  headers: Record<string, string> | null;
  authType: AuthType;
  authConfig: Record<string, unknown> | null;
  /** Request timeout in milliseconds. This is the field the API returns. */
  timeoutMs: number;
  /**
   * @deprecated Always undefined at runtime despite this type. The API returns `timeoutMs`; this
   * name was never in a response. Use {@link Destination.timeoutMs}.
   */
  timeout: number;
  /** @deprecated Always undefined at runtime. There is no retry-count column; the API never sends it. */
  retryCount: number;
  /** @deprecated Always undefined at runtime. There is no retry-interval column; the API never sends it. */
  retryInterval: number;
  throttle: {
    mode: 'off' | 'rate' | 'concurrency';
    rateLimit: number | null;
    rateUnit: 'second' | 'minute' | 'hour' | null;
    maxConcurrency: number | null;
    queueLimit: number | null;
  } | null;
  isActive: boolean;
  useStaticIp: boolean;
  /**
   * `live`, or `shadow` for a destination that gets sampled, scrubbed copies instead of
   * deliveries. Set on create and never changed.
   */
  purpose: DestinationPurpose;
  /**
   * Whether the destination has a signing secret. Every `http` destination has one: each delivery
   * is signed with it (Standard Webhooks headers), so the receiver can check it came from Hookbase.
   * See `destinations.revealSecret()` and `rotateSecret()`.
   */
  hasSigningSecret: boolean;
  /**
   * A warehouse destination's config (credentials redacted) or a bridge's. Narrow with `in`
   * (`'bucket' in config`, `'eventTypeSource' in config`). Queue destinations (`sqs`,
   * `eventbridge`, `servicebus`, `pubsub`, `oci_queue`) return their own shape here, also redacted,
   * which the SDK does not type: read it as `config as Record<string, unknown> | null`, or
   * `config as unknown as YourQueueConfig`.
   */
  config: WarehouseConfig | BridgeConfig | null;
  fieldMapping: FieldMapping[] | null;
  batchSize?: number;
  batchWindowSeconds?: number;
  deliveryCount: number;
  /** Routes pointing at this destination. */
  routeCount?: number;
  successCount?: number;
  failureCount?: number;
  /**
   * @deprecated Always undefined at runtime. There is no last_delivery_at column anywhere in the
   * schema and no response includes this key, so anything rendering it shows a permanent blank.
   */
  lastDeliveryAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What `destinations.create` returns: the destination plus the one look at its signing secret. */
export type DestinationWithSecret = Destination & {
  /**
   * The `whsec_` secret that signs this destination's deliveries, in full, this once
   * (`revealSecret()` shows it again). Null for every type but `http`.
   */
  signingSecret: string | null;
};

/** What `destinations.revealSecret` and `destinations.rotateSecret` return. */
export interface DestinationSigningSecret {
  /** The current `whsec_` signing secret. */
  signingSecret: string;
  /**
   * While a rotation's grace period lasts, deliveries are signed with both the previous and the
   * current secret, and this is when the previous one stops. Null when there is no grace period.
   */
  previousSecretExpiresAt: string | null;
}

export interface RotateDestinationSecretParams {
  /**
   * Seconds the previous secret keeps signing alongside the new one, 0-86400. The API defaults to
   * 3600; 0 retires it at once.
   */
  gracePeriodSeconds?: number;
}

/** Body for `destinations.test`. */
export interface TestDestinationInput {
  /**
   * Bridge destinations only: the sample payload the dry run resolves the event type from. Must be
   * a JSON object. Other destination types send their own test payload and ignore this.
   */
  payload?: Record<string, unknown>;
}

export interface CreateDestinationInput {
  name: string;
  /**
   * URL-safe identifier, `^[a-z0-9-]+$`, max 50 characters.
   *
   * Required by the API. Omit it and one is derived from `name` rather than letting the request
   * 400 — pass it explicitly whenever the slug matters, since it is part of how the destination
   * is addressed and cannot be changed afterwards.
   */
  slug?: string;
  type?: DestinationType;
  /** Required for `type: 'http'`; warehouse, queue and bridge destinations leave it unset. */
  url?: string;
  method?: HttpMethod;
  /** Sent as a record — this is the shape the destinations API takes, unlike endpoint headers. */
  headers?: Record<string, string>;
  authType?: AuthType;
  /** Credentials for `authType`; every value is a string (the API rejects others). */
  authConfig?: Record<string, string>;
  /** Request timeout in milliseconds, 1000-60000. The API defaults to 30000. */
  timeoutMs?: number;
  throttle?: {
    mode: 'off' | 'rate' | 'concurrency';
    rateLimit?: number;
    rateUnit?: 'second' | 'minute' | 'hour';
    maxConcurrency?: number;
    queueLimit?: number;
  };
  /**
   * Warehouse, queue and bridge destinations: the type's config (`WarehouseConfig`, `BridgeConfig`,
   * or a queue type's own fields).
   */
  config?: WarehouseConfig | BridgeConfig | Record<string, unknown>;
  fieldMapping?: FieldMapping[];
  useStaticIp?: boolean;
  batchSize?: number;
  batchWindowSeconds?: number;
  /**
   * `shadow` makes a shadow destination: its routes send it sampled copies of matching events,
   * with personal data replaced by fakes, instead of deliveries. Omit it for a live destination.
   * It can't be changed later.
   *
   * A shadow destination must be `type: 'http'` (400 `SHADOW_DESTINATION_HTTP_ONLY`), can't use
   * a static IP (400 `SHADOW_STATIC_IP_UNSUPPORTED`), and its URL must be an external host or one
   * of the organization's own tunnel URLs, `.../t/<subdomain>...` (400 `SHADOW_URL_REFUSED`,
   * `SHADOW_TUNNEL_NOT_FOUND`). Pro and Business plans (403 `FEATURE_DISABLED` otherwise).
   */
  purpose?: DestinationPurpose;

  /** @deprecated Never accepted by the API and no longer sent; destinations have no description column. */
  description?: string;
  /**
   * @deprecated Renamed to `timeoutMs`; the value is sent under that name, and `timeoutMs` wins
   * if both are set. Milliseconds, 1000-60000, as everywhere else in this SDK — the value was
   * never reaching the API before, so a call that passed seconds here landed on the 30000
   * default and now 400s instead. Multiply by 1000.
   */
  timeout?: number;
  /** @deprecated Never accepted by the API and no longer sent; retries are configured per route, not per destination. */
  retryCount?: number;
  /** @deprecated Never accepted by the API and no longer sent; retries are configured per route, not per destination. */
  retryInterval?: number;
}

export interface UpdateDestinationInput {
  name?: string;
  url?: string;
  method?: HttpMethod;
  /** Sent as a record — this is the shape the destinations API takes, unlike endpoint headers. */
  headers?: Record<string, string>;
  authType?: AuthType;
  /** Credentials for `authType`; every value is a string (the API rejects others). */
  authConfig?: Record<string, string>;
  /** Request timeout in milliseconds, 1000-60000. */
  timeoutMs?: number;
  throttle?: {
    mode: 'off' | 'rate' | 'concurrency';
    rateLimit?: number;
    rateUnit?: 'second' | 'minute' | 'hour';
    maxConcurrency?: number;
    queueLimit?: number;
  };
  isActive?: boolean;
  /**
   * Warehouse, queue and bridge destinations: the type's config (`WarehouseConfig`, `BridgeConfig`,
   * or a queue type's own fields).
   */
  config?: WarehouseConfig | BridgeConfig | Record<string, unknown>;
  fieldMapping?: FieldMapping[];
  useStaticIp?: boolean;
  batchSize?: number;
  batchWindowSeconds?: number;
  /**
   * A destination's purpose can't change. Sent only when you set it, as a check: the API accepts
   * the destination's current purpose and answers any other with 409 `PURPOSE_IMMUTABLE`.
   */
  purpose?: DestinationPurpose;

  /** @deprecated Never accepted by the API and no longer sent; destinations have no description column. */
  description?: string;
  /**
   * @deprecated Renamed to `timeoutMs`; the value is sent under that name, and `timeoutMs` wins
   * if both are set. Milliseconds, 1000-60000, as everywhere else in this SDK — the value was
   * never reaching the API before, so a call that passed seconds here landed on the 30000
   * default and now 400s instead. Multiply by 1000.
   */
  timeout?: number;
  /** @deprecated Never accepted by the API and no longer sent; retries are configured per route, not per destination. */
  retryCount?: number;
  /** @deprecated Never accepted by the API and no longer sent; retries are configured per route, not per destination. */
  retryInterval?: number;
}

export interface ListDestinationsParams {
  page?: number;
  pageSize?: number;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  search?: string;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  isActive?: boolean;
}

// ============================================
// Route Types (Inbound)
// ============================================

/**
 * `POST /destinations/:id/test` for an HTTP, warehouse or queue destination: a real test request or
 * upload. A failed test (network error, missing warehouse config, a queue type, which can't be
 * tested yet) is still a 200, with `success: false` and `error` set and no `status`.
 */
export interface DestinationDeliveryTestResult {
  success: boolean;
  /** Absent: only a bridge's test is a dry run. */
  dryRun?: false;
  /** HTTP status the destination answered with. */
  status?: number;
  latencyMs?: number;
  /** First 1000 characters of the response body. */
  responseBody?: string;
  error?: string;

  /** @deprecated The API calls this `status`; the SDK mirrors it here. */
  statusCode?: number;
  /** @deprecated The API calls this `latencyMs`; the SDK mirrors it here. */
  duration?: number;
}

/**
 * `POST /destinations/:id/test` for a bridge destination: a dry run. It resolves the event type
 * from the sample payload, checks the type exists and is enabled, and counts the endpoints
 * subscribed to it. Nothing is published, written or charged.
 */
export interface BridgeDryRunResult {
  /** True when the resolved event type exists and is enabled. */
  success: boolean;
  dryRun: true;
  /** The event type the payload resolved to, or null if it could not be resolved. */
  eventType: string | null;
  eventTypeExists: boolean;
  /**
   * Endpoints subscribed to the event type (in `applicationId`'s application, if set). An upper
   * bound: subscription filters and circuit state are not applied.
   */
  matchingEndpoints: number;
  /** Why the event type could not be resolved, or that the bridge's stored config is invalid. */
  error?: string;

  /** Never set on a dry run; declared so code reading the delivery test's fields still compiles. */
  status?: undefined;
  /** Never set on a dry run. */
  latencyMs?: undefined;
  /** Never set on a dry run. */
  responseBody?: undefined;
  /** @deprecated Never set on a dry run. */
  statusCode?: undefined;
  /** @deprecated Never set on a dry run. */
  duration?: undefined;
}

/** What `destinations.test` returns. Check `dryRun` to tell a bridge's dry run apart. */
export type DestinationTestResult = DestinationDeliveryTestResult | BridgeDryRunResult;

export type CircuitStatus = 'closed' | 'open' | 'half_open';

export interface CircuitBreakerConfig {
  circuitCooldownSeconds?: number;
  circuitFailureThreshold?: number;
  circuitProbeSuccessThreshold?: number;
}

export interface Route {
  id: string;
  organizationId: string;
  name: string;
  sourceId: string;
  destinationId: string;
  filterId: string | null;
  filterConditions: FilterCondition[] | null;
  filterLogic: string | null;
  transformId: string | null;
  schemaId: string | null;
  priority: number;
  isActive: boolean;
  circuitState: CircuitStatus | null;
  circuitOpenedAt: string | null;
  circuitCooldownSeconds: number | null;
  circuitFailureThreshold: number | null;
  circuitProbeSuccessThreshold: number | null;
  /**
   * Whether deliveries wait as `held` while the route's circuit is open, instead of each spending
   * attempts against a destination known to be down. Defaults to true. False does not mean
   * retrying: a delivery that meets the open circuit is then dead-lettered at once (reason
   * `circuit_breaker_open`).
   *
   * Takes effect on plans with the circuit breaker. A route with failover destinations, and a
   * failover or redirected replay delivery, neither holds nor dead-letters early either way.
   */
  holdOnCircuitOpen: boolean;
  /** Get only. Deliveries held right now, counted up to 10,000. */
  heldCount?: number;
  /** Get only. True when there are more held deliveries than `heldCount` counted. */
  heldCountCapped?: boolean;
  /**
   * Read-only: the destination's purpose. A `shadow` route sends a sample of matching events to
   * its shadow destination as scrubbed copies, logged by `routes.listShadowDeliveries()`, and
   * makes no deliveries.
   */
  mode: DestinationPurpose;
  /** A shadow route's share of matching events copied, 0.0001 to 1. Null on a live route. */
  sampleRate: number | null;
  notifyOnFailure: boolean;
  notifyOnSuccess: boolean;
  notifyOnRecovery: boolean;
  notifyEmails: string | null;
  failureThreshold: number | null;
  failoverDestinationIds: string[] | null;
  failoverAfterAttempts: number | null;
  /** Parsed by the API, so any JSON value. */
  expectedResponse: unknown;
  consecutiveFailures?: number;
  circuitProbeAttempts?: number;
  sourceName?: string | null;
  sourceSlug?: string | null;
  destinationName?: string | null;
  destinationSlug?: string | null;
  transformName?: string | null;
  filterName?: string | null;
  schemaName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRouteInput {
  name: string;
  sourceId: string;
  destinationId: string;
  filterId?: string;
  filterConditions?: FilterCondition[];
  filterLogic?: string;
  transformId?: string;
  schemaId?: string;
  priority?: number;
  isActive?: boolean;
  notifyOnFailure?: boolean;
  notifyOnSuccess?: boolean;
  notifyOnRecovery?: boolean;
  notifyEmails?: string;
  failureThreshold?: number;
  failoverDestinationIds?: string[];
  failoverAfterAttempts?: number;
  expectedResponse?: string;
  /**
   * Hold deliveries while the route's circuit is open (status `held`) instead of letting each spend
   * attempts against a destination known to be down. Held deliveries are sent once it recovers, and
   * dead-lettered if it hasn't by the end of their retry window. The API defaults to true.
   *
   * False does not mean retrying: a delivery that meets the open circuit is then dead-lettered at
   * once (reason `circuit_breaker_open`). See `Route.holdOnCircuitOpen` for where it applies.
   */
  holdOnCircuitOpen?: boolean;
  /**
   * Shadow routes only (a route to a destination with `purpose: 'shadow'`): the share of matching
   * events copied, from 0.0001 (one in 10,000) to 1 (every event, the default). Kept in steps of
   * 0.0001; other values are rounded to the nearest step. Sampling is deterministic per event and
   * route. A route to a live destination refuses it (400 `SAMPLE_RATE_NOT_ALLOWED`), and a value
   * out of range is a 400 `SAMPLE_RATE_INVALID`.
   *
   * A shadow route can't have failover destinations (400 `SHADOW_ROUTE_FAILOVER`), and a live
   * route can't fail over to a shadow destination (400 `SHADOW_FAILOVER_NOT_ALLOWED`). Shadow routes
   * need a Pro or Business plan (403 `FEATURE_DISABLED` otherwise).
   */
  sampleRate?: number;
}

export interface UpdateRouteInput {
  name?: string;
  sourceId?: string;
  destinationId?: string;
  filterId?: string | null;
  filterConditions?: FilterCondition[] | null;
  filterLogic?: string | null;
  transformId?: string | null;
  schemaId?: string | null;
  priority?: number;
  isActive?: boolean;
  notifyOnFailure?: boolean;
  notifyOnSuccess?: boolean;
  notifyOnRecovery?: boolean;
  notifyEmails?: string | null;
  failureThreshold?: number | null;
  failoverDestinationIds?: string[] | null;
  failoverAfterAttempts?: number | null;
  expectedResponse?: string | null;
  /** Hold deliveries while the circuit is open (see `CreateRouteInput.holdOnCircuitOpen`). */
  holdOnCircuitOpen?: boolean;
  /**
   * Shadow routes only: a new share of matching events copied, 0.0001 to 1. Omit it to leave the
   * rate as it is. Raising it keeps every event the lower rate copied and adds more; lowering it
   * keeps a subset. A live route refuses it (400 `SAMPLE_RATE_NOT_ALLOWED`).
   *
   * A route's mode never changes: a `destinationId` with the other purpose is a 409
   * `ROUTE_PURPOSE_CONFLICT`.
   */
  sampleRate?: number;
}

export interface ListRoutesParams {
  page?: number;
  pageSize?: number;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  sourceId?: string;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  destinationId?: string;
  /** @deprecated The API does not filter on this; it is ignored and the full list comes back. */
  isActive?: boolean;
}

/**
 * - `sending`: being prepared or sent.
 * - `delivered`: the receiver answered 2xx.
 * - `failed`: sent, and it failed (`reason` says how).
 * - `skipped`: not sent (`reason` says why).
 * - `unknown`: still `sending` an hour after it started, with no outcome recorded. It may or may
 *   not have been sent, and is never resent.
 *
 * Any other string is allowed so a status added later still reads.
 */
export type ShadowDeliveryStatus =
  | 'sending'
  | 'delivered'
  | 'failed'
  | 'skipped'
  | 'unknown'
  | (string & {});

/**
 * Why a shadow copy was skipped or failed.
 *
 * Skipped: `expired` (its event was over 15 minutes old by its turn), `paused` (the route had a
 * network error, timeout or 502-504 in the last 60 seconds), `route_unavailable`, `inactive`,
 * `source_mismatch`, `url_refused`, `tunnel_unavailable`, `scrubber_unavailable`,
 * `payload_unavailable`, `undecryptable`, `too_large` (over 256 KB), `redaction_failed`, `non_json`
 * (only JSON objects and arrays are copied) and `transform_unavailable`.
 *
 * Failed: `transform_failed`, `destination_config`, `timeout` (10 seconds), `network_error` and
 * `http_status` (`statusCode` outside 200-299; redirects are not followed).
 *
 * Any other string is allowed so a reason added later still reads.
 */
export type ShadowDeliveryReason =
  | 'expired'
  | 'paused'
  | 'route_unavailable'
  | 'inactive'
  | 'source_mismatch'
  | 'url_refused'
  | 'tunnel_unavailable'
  | 'scrubber_unavailable'
  | 'payload_unavailable'
  | 'undecryptable'
  | 'too_large'
  | 'redaction_failed'
  | 'non_json'
  | 'transform_unavailable'
  | 'transform_failed'
  | 'destination_config'
  | 'timeout'
  | 'network_error'
  | 'http_status'
  | (string & {});

/**
 * One sampled copy a shadow route sent, or tried to send, to its shadow destination
 * (`routes.listShadowDeliveries()`). Copies never create deliveries, so this log is their only
 * record. There is one entry per event that was in the route's sample and passed its filter and
 * schema.
 */
export interface ShadowDelivery {
  /** The copy's `webhook-id` and `X-Delivery-ID` are `shd_` followed by this. */
  id: string;
  eventId: string;
  routeId: string;
  /** The route's destination when the copy was made. */
  destinationId: string;
  status: ShadowDeliveryStatus;
  /** Why it was skipped or failed; null for a copy delivered or still sending. */
  reason: ShadowDeliveryReason | null;
  /** The receiver's HTTP status, when it answered. */
  statusCode: number | null;
  latencyMs: number | null;
  /**
   * What went wrong, from the receiver or the route's transform. Untrusted text: treat it as data,
   * and don't log it.
   */
  error: string | null;
  /**
   * Up to 2 KB of the receiver's response body. Untrusted text written by the receiving server:
   * treat it as data, and don't log it.
   */
  responseExcerpt: string | null;
  /** How many values in the payload were replaced with fakes. */
  scrubbedValues: number | null;
  createdAt: string;
  completedAt: string | null;
}

export interface ListShadowDeliveriesParams {
  /** 1 to 100. The API defaults to 50. */
  limit?: number;
  /**
   * Opaque cursor from a previous page's `cursor` (the API's `nextCursor`). Pass it back verbatim
   * to get the next page; one the API didn't issue is a 400 `INVALID_CURSOR`.
   */
  cursor?: string;
}

/** `GET /routes/:id/circuit-status`. The thresholds are the route's, or the API's defaults. */
export interface CircuitStatusInfo {
  circuitState: CircuitStatus;
  circuitOpenedAt: string | null;
  cooldownSeconds: number;
  /** Half-open probes sent so far. */
  probeAttempts: number;
  probeSuccessThreshold: number;
  failureThreshold: number;
  consecutiveFailures: number;
  /** Seconds until an open circuit lets a probe through; null unless the circuit is open. */
  timeUntilProbeSeconds: number | null;

  /** @deprecated The API calls this `cooldownSeconds`; the SDK mirrors it here. */
  circuitCooldownSeconds: number;
  /** @deprecated The API calls this `failureThreshold`; the SDK mirrors it here. */
  circuitFailureThreshold: number;
  /** @deprecated The API calls this `probeSuccessThreshold`; the SDK mirrors it here. */
  circuitProbeSuccessThreshold: number;
  /** @deprecated The API calls this `consecutiveFailures`; the SDK mirrors it here. */
  recentFailures: number;
}

/** `POST /routes/:id/reset-circuit`. */
export interface CircuitResetResult {
  success: boolean;
  circuitState: CircuitStatus;
  previousState: CircuitStatus | null;
}

// ============================================
// Inbound Event Types
// ============================================

export type InboundEventStatus =
  | 'delivered'
  | 'failed'
  | 'pending'
  | 'partial'
  | 'duplicate'
  | 'no_routes';

export interface DeliveryStats {
  total: number;
  delivered: number;
  failed: number;
  pending: number;
}

export interface InboundEvent {
  id: string;
  sourceId: string;
  organizationId: string;
  eventType: string | null;
  payloadHash: string | null;
  payloadKey: string;
  /** The request headers as stored: a JSON object serialised to a string. */
  headers: string | null;
  signatureValid: boolean | null;
  receivedAt: string;
  ipAddress: string | null;
  sourceName: string;
  sourceSlug: string;
  status: InboundEventStatus;
  /** The HTTP verb the webhook arrived with. */
  method: string;
  deliveryStats: DeliveryStats | null;
}

/**
 * `GET /events/:id`. The API sends the event, its payload and its deliveries as three siblings;
 * the SDK flattens them into one object.
 */
export interface EventDetail {
  id: string;
  organizationId: string;
  sourceId: string;
  eventType: string | null;
  payloadHash: string | null;
  payloadKey: string;
  /** The request headers as stored: a JSON object serialised to a string. */
  headers: string | null;
  signatureValid: boolean | null;
  receivedAt: string;
  ipAddress: string | null;
  sourceName: string;
  encryptFields: unknown;
  maskFields: unknown;
  status: InboundEventStatus;
  /** The HTTP verb the webhook arrived with. */
  method: string;
  /**
   * The payload, decrypted and with the source's mask fields applied. Null when it was never
   * stored (a transient source) or retention has removed it.
   */
  payload: unknown;
  /** True when the source does not store payloads. */
  transient: boolean;
  deliveries: Delivery[];
  /**
   * Set when the provider had failed to deliver the event and connected-source recovery got it to
   * the source; otherwise null.
   */
  recovery?: EventRecovery | null;
}

/** A known failure pattern a failed delivery matched (`EventDebugDelivery.patternHints`). */
export interface FailurePatternHint {
  id: string;
  category: string;
  title: string;
  /** What probably went wrong. */
  hypothesis: string;
  suggestedFix: string;
}

/** One of an event's deliveries, as `events.debug()` returns it. */
export interface EventDebugDelivery {
  id: string;
  status: DeliveryStatus;
  /** HTTP status the destination answered with, or null. */
  statusCode: number | null;
  durationMs: number | null;
  /** Attempts made so far. */
  attempt: number | null;
  maxAttempts: number | null;
  /** When the next retry is scheduled; null when none is, and while the delivery is `held`. */
  nextRetryAt: string | null;
  /**
   * When a `held` delivery's hold ends. It is released as soon as the route's circuit recovers;
   * one still held at this time is dead-lettered. Null for every other status.
   */
  holdExpiresAt: string | null;
  error: string | null;
  responseBody: string | null;
  responseHeaders: Record<string, string>;
  /** The payload after the route's transform, or null. */
  transformedPayload: unknown;
  routeId: string;
  destinationId: string;
  destination: { name: string | null; url: string | null; method: string | null };
  startedAt: string;
  completedAt: string | null;
  /** 0 for the route's own destination, 1+ for its failovers in order. */
  failoverIndex: number;
  /** For a failover or replay delivery, the delivery it came from. */
  parentDeliveryId: string | null;
  /** Groups deliveries that failed the same way. */
  fingerprint: string | null;
  /** The destination's `Retry-After` response header, if it sent one. */
  retryAfter: string | null;
  /** How many deliveries share `fingerprint`, or null without one. */
  clusterCount: number | null;
  /** Known failure patterns a failed, retrying or held delivery matched. */
  patternHints: FailurePatternHint[];
  /**
   * The route's circuit breaker as it is now. Null when the route has been deleted or disabled,
   * its destination is disabled, or it no longer takes this event's source: the API reads it from
   * the routes the source would deliver to now.
   */
  routeCircuit: {
    state: CircuitStatus;
    openedAt: string | null;
    cooldownSeconds: number;
    failureThreshold: number;
    consecutiveFailures: number;
  } | null;
  /** Fields the API adds later still reach you; this also keeps `Record`-style reads compiling. */
  [key: string]: unknown;
}

/**
 * How one of the source's routes treated the event (`EventDebugInfo.filterEvaluations`): one entry
 * per route the source delivers to now.
 */
export interface EventDebugFilterEvaluation {
  routeId: string;
  routeName: string;
  hasFilter: boolean;
  /** The filter's verdict, condition by condition. Null without a filter, or when it couldn't be read. */
  evaluation: {
    conditions: Array<{
      field: string;
      operator: string;
      value: unknown;
      /** The value found at `field` in the payload. */
      actualValue: unknown;
      passed: boolean;
    }>;
    logic: 'AND' | 'OR';
    passed: boolean;
  } | null;
  /** Set when the route's filter conditions couldn't be parsed. */
  parseError?: string;
  /** The route's mode: `shadow` for a route to a shadow destination, which copies a sample and makes no deliveries. */
  mode: DestinationPurpose;
  /** A shadow route's share of matching events copied, 0.0001 to 1. Null on a live route. */
  sampleRate: number | null;
  /**
   * Shadow routes only: whether this event is in the route's sample at its current settings, and
   * a sentence saying whether it gets a copy.
   */
  shadow?: { inSample: boolean; note: string };
  /** Fields the API adds later still reach you; this also keeps `Record`-style reads compiling. */
  [key: string]: unknown;
}

/** `GET /events/:id/debug`: everything needed to reproduce and diagnose one inbound event. */
export interface EventDebugInfo {
  event: {
    id: string;
    sourceId: string;
    sourceName: string | null;
    sourceSlug: string | null;
    provider: string | null;
    eventType: string | null;
    payloadHash: string | null;
    ipAddress: string | null;
    signatureValid: boolean | null;
    receivedAt: string;
    /** `unsigned` when the sender attached no signature at all (as opposed to a wrong one). */
    signatureIssue: 'unsigned' | null;
    /**
     * Set when the provider had failed to deliver the event and connected-source recovery got it
     * to the source; otherwise null.
     */
    recovery?: EventRecovery | null;
    /** @deprecated Never sent here; read `request.headers`. */
    headers?: Record<string, string>;
    /** @deprecated Never sent here; read the top-level `payload`. */
    payload?: unknown;
  };
  request: { headers: Record<string, string>; payloadSize: number; contentType: string };
  /** The parsed payload, or null once retention removed it. */
  payload: unknown;
  /** True for a transient (not stored) event. */
  transient: boolean;
  /** The raw body, truncated to 10,000 characters. */
  rawPayload: string;
  deliveries: EventDebugDelivery[];
  timing: Record<string, unknown>;
  /** How each of the source's routes treated the event, including each route's `mode` and `sampleRate`. */
  filterEvaluations: EventDebugFilterEvaluation[];
  recentConfigChanges: { sinceDays: number; entries: unknown[] };
  debug: { curlCommand: string | null };
  /**
   * A curl command that replays the request against the ingest URL; null for transient events.
   * The API nests it as `debug.curlCommand`; the SDK copies it here.
   */
  curlCommand: string | null;
}

export interface ListEventsParams {
  limit?: number;
  /**
   * Opaque cursor from a previous page's `cursor` (the API's `nextCursor`). Pass it back
   * verbatim to get the next page; never build or parse one.
   */
  cursor?: string;
  /**
   * @deprecated The events list pages by cursor and has never read an offset, so every request
   * with one returned page one again. No longer sent; pass `cursor` instead.
   */
  offset?: number;
  /**
   * Ask for an exact `total`. The count is expensive on a large org, so the API skips it unless
   * asked, and always skips it when `status` is set; without it `total` is the size of the page.
   */
  includeTotal?: boolean;
  /** A source id or slug. One that matches no source is a 404, not an empty list. */
  sourceId?: string;
  eventType?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  signatureValid?: '0' | '1';
  status?: InboundEventStatus;
}

export interface ExportEventsParams {
  format?: 'json' | 'csv';
  /** A source id or slug. One that matches no source is a 404. */
  sourceId?: string;
  eventType?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  signatureValid?: '0' | '1';
  status?: InboundEventStatus;
}

// ============================================
// Delivery Types (Inbound)
// ============================================

/**
 * `success` and `retrying` were never values the API sends — a delivered delivery is
 * `delivered`, and one waiting on a retry is `awaiting_retry` (`pending` with an `attemptCount`
 * above zero before the API's 0132 migration). The set is the `deliveries.status` CHECK
 * constraint (api/migrations/pg/0132_inbound_long_retries.sql); `circuit_open` is a route
 * notification type, not a delivery status.
 *
 * - `held`: the route's circuit is open and it holds deliveries (`holdOnCircuitOpen`); sent when
 *   the circuit recovers, or dead-lettered at `holdExpiresAt`.
 *
 * Filtering `deliveries.list` on `pending` also returns `awaiting_retry` and `held` deliveries.
 */
export type DeliveryStatus =
  | 'pending'
  | 'delivered'
  | 'failed'
  | 'failed_over'
  | 'schema_failed'
  | 'throttled'
  | 'awaiting_retry'
  | 'held'
  | (string & {});

export interface Delivery {
  id: string;
  organizationId: string;
  eventId: string;
  routeId: string;
  destinationId: string;
  status: DeliveryStatus;
  attemptCount: number;
  maxAttempts: number;
  /** When the next retry is scheduled; null when none is, and while the delivery is `held`. */
  nextRetryAt: string | null;
  /**
   * When a `held` delivery's hold ends. It is released as soon as the route's circuit recovers;
   * one still held at this time is dead-lettered. Null for every other status.
   */
  holdExpiresAt: string | null;
  /** HTTP status the destination answered with; null before the first attempt or on a network error. */
  responseStatus: number | null;
  /** R2 key of the stored response, when one was kept. */
  responseKey: string | null;
  /** The destination's response headers as stored: a JSON object serialised to a string. */
  responseHeaders: string | null;
  responseBody: string | null;
  latencyMs: number | null;
  errorMessage: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  destinationName: string;
  /** Sent by `deliveries.get` and on the deliveries of `events.get`; not on `deliveries.list`. */
  destinationUrl?: string;
  /** Sent by `deliveries.list` only. */
  eventType?: string | null;

  /** @deprecated The API calls this `responseStatus`; the SDK mirrors it here. */
  statusCode: number | null;
  /** @deprecated The API calls this `attemptCount`; the SDK mirrors it here. */
  attempts: number;
  /** @deprecated The API calls this `errorMessage`; the SDK mirrors it here. */
  error: string | null;
  /** @deprecated The API calls this `latencyMs`; the SDK mirrors it here. */
  duration: number | null;
  /** @deprecated The API calls this `deliveredAt`; the SDK mirrors it here. */
  completedAt: string | null;
}

export interface DeliveryDetail extends Delivery {
  /** @deprecated The API has never sent a nested event; read `eventId`. Always undefined. */
  event?: {
    id: string;
    eventType: string | null;
    receivedAt: string;
  };
  /**
   * @deprecated The API sends `destinationName` and `destinationUrl` flat; the SDK mirrors them
   * here. Read those.
   */
  destination?: {
    name: string;
    url: string;
  };
}

export interface ListDeliveriesParams {
  limit?: number;
  offset?: number;
  eventId?: string;
  routeId?: string;
  destinationId?: string;
  status?: DeliveryStatus;
}

export interface ReplayResult {
  /** The NEW delivery carrying the replay. */
  deliveryId: string;
  message: string;
  /** True when the payload was edited (`modifiedPayload` or `payloadPatch`). */
  modified?: boolean;
  /** True when the replay went to `destinationOverride` instead of the original destination. */
  destinationOverridden?: boolean;
  /** True when the replay ran `transformOverride` instead of the route's transform. */
  transformOverridden?: boolean;
  /** True when `persistTransform` saved the override as the route's transform. */
  transformPersisted?: boolean;
  /** True when `headersOverride` was applied. */
  headersOverridden?: boolean;
  /** The destination the replay is going to. */
  targetDestinationId?: string;
}

/**
 * Body for `deliveries.replayWithEdit`: replay one delivery with changes. Every field is optional,
 * and an empty input replays the delivery as it was.
 *
 * A replay into a bridge destination with a destination override or an edited payload or
 * transform also needs the `events:send` permission.
 */
export interface ReplayWithEditInput {
  /**
   * Replace the stored payload with this one. Exclusive with `payloadPatch`. Don't use it on a
   * source that masks or encrypts fields: you only see the masked view, so a full replacement
   * would send the placeholders on. Use `payloadPatch` there.
   */
  modifiedPayload?: unknown;
  /**
   * An RFC 7386 JSON merge patch applied to the STORED payload: keys you set are added or replaced
   * (objects merge recursively), keys set to null are removed. Must be an object, the stored payload
   * must be a JSON object, and the patch may not change or remove an encrypted field. Exclusive
   * with `modifiedPayload`.
   */
  payloadPatch?: Record<string, unknown>;
  /** Send the replay to this destination (id or slug, in the same organization) instead. */
  destinationOverride?: string;
  /**
   * Run this transform for the replay instead of the route's. Not saved unless `persistTransform`
   * is set. Checked like creating a transform (plan, type, formats, compile).
   */
  transformOverride?: ReplayTransformOverride;
  /**
   * Headers to add or replace on this delivery only, max 50. The framing headers, the signature
   * headers (`webhook-*`, `x-hookbase-id`, `-timestamp`, `-signature`) and `x-hookbase-hop` are
   * refused (400).
   */
  headersOverride?: Record<string, string>;
  /**
   * With `transformOverride`, also save it as the route's transform. The route must already have
   * one, and the caller needs the `transforms:update` permission.
   */
  persistTransform?: boolean;
}

/** A one-shot transform for `ReplayWithEditInput.transformOverride`. */
export interface ReplayTransformOverride {
  code: string;
  /**
   * The transform language. Omitted, the route's own transform type is used, and the code is not
   * compiled before the replay is queued.
   */
  type?: TransformType;
  inputFormat?: ContentFormat;
  outputFormat?: ContentFormat;
}

export interface BulkReplayResult {
  message: string;
  queued: number;
  skipped: number;
  /** One entry per requested delivery: the replay's new delivery id, or why it was skipped. */
  results: Array<{ originalId: string; newId: string; status: 'queued' | 'skipped'; reason?: string }>;
}

// ============================================
// Transform Types (Inbound)
// ============================================

/**
 * The transform engines the API runs (api/src/transforms/catalog.ts). `mapping` was never one:
 * the API rejects it with a 400. `jq` needs transform isolation on the server; without it the API
 * answers `TRANSFORM_ENGINE_UNAVAILABLE`. Call `transforms.engines()` to see what a deployment offers.
 */
export type TransformType =
  | 'jsonata'
  | 'javascript'
  | 'typescript'
  | 'liquid'
  | 'xslt'
  | 'jmespath'
  | 'jsonlogic'
  | 'jq';
/** Payload formats a transform reads and writes. `form` was never accepted (400). */
export type ContentFormat = 'json' | 'xml' | 'text';

export interface Transform {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  transformType: TransformType;
  code: string;
  inputFormat: ContentFormat;
  outputFormat: ContentFormat;
  isActive?: boolean;
  /** @deprecated The API has never returned a version; always undefined. */
  version?: number;
  /** Absent on the create response. */
  createdAt: string;
  updatedAt: string;
}

export interface CreateTransformInput {
  name: string;
  slug?: string;
  description?: string;
  transformType: TransformType;
  code: string;
  inputFormat?: ContentFormat;
  outputFormat?: ContentFormat;
}

export interface UpdateTransformInput {
  name?: string;
  description?: string;
  isActive?: boolean;
  transformType?: TransformType;
  code?: string;
  inputFormat?: ContentFormat;
  outputFormat?: ContentFormat;
}

export interface ListTransformsParams {
  page?: number;
  pageSize?: number;
}

export interface TransformTestInput {
  transformType: TransformType;
  code: string;
  inputFormat?: ContentFormat;
  outputFormat?: ContentFormat;
  payload: unknown;
}

/** One transform language, from `GET /transforms/engines`. */
export interface TransformEngine {
  type: TransformType;
  label: string;
  description: string;
  /** File extension editors use for this language, without the dot. */
  fileExtension: string;
  /** A minimal working transform. */
  starterCode: string;
  /** Whether `POST /transforms/generate` supports this language. */
  aiGenerate: boolean;
  /** False when this deployment cannot run the language (e.g. jq without transform isolation). */
  available: boolean;
}

/** `GET /transforms/engines`. */
export interface TransformEnginesResponse {
  engines: TransformEngine[];
  contentFormats: ContentFormat[];
}

/**
 * `POST /transforms/test`. A transform that fails to run is still a 200, with `success: false`
 * and `error` set.
 */
export interface TransformTestResult {
  success: boolean;
  /** The transform's output: parsed when `contentType` is JSON, the raw text otherwise. */
  result?: unknown;
  /** Content type of the output, e.g. `application/json`. */
  contentType?: string;
  error?: string;

  /** @deprecated The API calls this `result`; the SDK mirrors it here. */
  output?: unknown;
  /** @deprecated The API has never sent a timing; always undefined. */
  executionTimeMs?: number;
}

// ============================================
// Filter Types (Inbound)
// ============================================

export interface FilterCondition {
  field: string;
  operator: string;
  value: unknown;
}

export interface Filter {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  conditions: FilterCondition[];
  logic: string;
  /**
   * Whether the filter is on. While it is off, routes that use it by filter id stop applying it
   * and forward every event that passes their schema; inline route conditions are unaffected.
   */
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFilterInput {
  name: string;
  slug?: string;
  description?: string;
  conditions: FilterCondition[];
  logic?: string;
}

export interface UpdateFilterInput {
  name?: string;
  description?: string;
  conditions?: FilterCondition[];
  logic?: string;
  /**
   * Turn the filter off or back on (a filter is always created on). While it is off, routes that
   * use it by filter id forward every event that passes their schema, which can mean more
   * deliveries; inline route conditions are unaffected. `true` re-checks the saved conditions and
   * is a 400 if a saved regex is unsafe: send new `conditions` with it.
   */
  isActive?: boolean;
}

export interface ListFiltersParams {
  page?: number;
  pageSize?: number;
}

export interface FilterTestInput {
  conditions: FilterCondition[];
  logic?: string;
  payload: unknown;
}

export interface FilterTestResult {
  matches: boolean;
  results: Array<{ passed: boolean }>;
  logic: string;
}

// ============================================
// Schema Types (Inbound)
// ============================================

export interface Schema {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  /** The JSON Schema, parsed (the list endpoint sends it as a string; the SDK parses it). */
  jsonSchema: Record<string, unknown> | null;
  /** @deprecated The API has never returned a version; always undefined. */
  version?: number;
  /** @deprecated The API has never returned the routes using a schema; always undefined. */
  routes?: Array<{ id: string; name: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSchemaInput {
  name: string;
  slug?: string;
  description?: string;
  jsonSchema: Record<string, unknown>;
}

export interface UpdateSchemaInput {
  name?: string;
  description?: string;
  jsonSchema?: Record<string, unknown>;
}

export interface ListSchemasParams {
  page?: number;
  pageSize?: number;
}

export interface SchemaValidationResult {
  valid: boolean;
  /** One entry per violation; `path` is the JSON path (`root` for the root). */
  errors: Array<{ path: string; message: string }>;
  /** The payload that was validated, echoed back. */
  payload?: unknown;
}

// ============================================
// DLQ Types (Outbound)
// ============================================

export interface DlqMessage {
  id: string;
  /** The outbound event this message delivers. */
  eventId: string;
  eventType: string;
  applicationId: string;
  applicationName?: string;
  endpointId: string;
  /** Undefined when the endpoint has since been deleted. */
  endpointUrl?: string;
  status: MessageStatus;
  attempts: number;
  maxAttempts: number;
  lastResponseStatus: number | null;
  lastErrorType: string | null;
  lastErrorMessage: string | null;
  dlqReason: string | null;
  dlqMovedAt: string | null;
  dlqRetryCount: number | null;
  dlqLastRetryAt: string | null;
  createdAt: string;
  completedAt: string | null;

  /** @deprecated The API calls this `eventId`; the SDK mirrors it here. Read `eventId`. */
  messageId: string;
  /** @deprecated The API calls this `lastErrorMessage`; the SDK mirrors it here. Read `lastErrorMessage`. */
  lastError: string | null;
  /** @deprecated The API has never sent this; always null. */
  lastAttemptAt: string | null;
  /** @deprecated The API has never sent this; always null. */
  updatedAt: string | null;
}

export interface DlqEndpointCount {
  endpointId: string;
  /** Undefined when the endpoint has since been deleted. */
  endpointUrl?: string;
  count: number;
}

export interface DlqStats {
  total: number;
  /** Count per DLQ reason; a message with no reason is counted under `unknown`. */
  byReason: Record<string, number>;
  /** The ten endpoints with the most DLQ messages, most first. */
  byEndpoint: DlqEndpointCount[];
  /** The ten event types with the most DLQ messages, most first. */
  byEventType: Array<{ eventType: string; count: number }>;
  /** @deprecated The API calls this `byEndpoint`; the SDK mirrors it here. Read `byEndpoint`. */
  topFailingEndpoints: DlqEndpointCount[];
}

export interface ListDlqParams {
  limit?: number;
  /** Opaque cursor from the previous page's `cursor`; pass it back verbatim. */
  cursor?: string;
  endpointId?: string;
  applicationId?: string;
  /** Sent as the API's `reason` query param. */
  reason?: string;
  eventType?: string;
  /** ISO timestamp; DLQ messages moved there at or after this. */
  startDate?: string;
  /** ISO timestamp; DLQ messages moved there at or before this. */
  endDate?: string;
  /** @deprecated The API reads this filter as `reason` and ignored `dlqReason`. Sent as `reason`; `reason` wins if both are set. */
  dlqReason?: string;
}

export type DlqRetryResult = MessageReplayResult;

export interface DlqBulkRetryResult {
  /** How many messages were queued for retry. */
  queued: number;
  /** How many of the ids asked for were not in the DLQ (or not found) and were skipped. */
  skipped: number;
  /** One entry per queued message. */
  messages: Array<{ originalMessageId: string; newMessageId: string }>;

  /** @deprecated The API calls this `queued + skipped`; the SDK fills it in. */
  total: number;
  /** @deprecated The API calls this `queued`; the SDK mirrors it here. */
  retried: number;
  /** @deprecated The API calls this `skipped`; the SDK mirrors it here. */
  failed: number;
  /** @deprecated The API calls this `messages`; the SDK fills it in from them (queued entries only). */
  results: Array<{
    messageId: string;
    status: string;
    newMessageId?: string;
    error?: string;
  }>;
}

export interface DlqBulkDeleteResult {
  /** How many of the ids were in the DLQ and were removed. Unknown ids are not counted. */
  deleted: number;
  /** @deprecated The API does not send this; the SDK mirrors `deleted` here. */
  total: number;
}

// ============================================
// Outbound Stats Types
// ============================================

export interface OutboundStatsSummary {
  pending: number;
  processing: number;
  success: number;
  failed: number;
  /** Retries handed to the cron sweep between attempts. */
  awaitingRetry: number;
  /** Waiting while their endpoint's circuit is open; sent when it recovers. */
  held: number;
  exhausted: number;
  dlq: number;
  total: number;
}

export interface ExportOutboundParams {
  /** The API defaults to json. With csv, `export` resolves to the CSV text. */
  format?: 'json' | 'csv';
  type?: 'events' | 'messages';
  startDate?: string;
  endDate?: string;
  status?: string;
  eventType?: string;
  applicationId?: string;
  limit?: number;
}

export interface OutboundEventExportRow {
  id: string;
  eventType: string;
  applicationId: string | null;
  labels: string | null;
  status: string | null;
  endpointsTargeted: number | null;
  endpointsFiltered: number | null;
  payloadSizeBytes: number | null;
  idempotencyKey: string | null;
  sourceIp: string | null;
  createdAt: string;
}

export interface OutboundMessageExportRow {
  id: string;
  eventId: string;
  eventType: string;
  applicationId: string;
  endpointId: string;
  endpointUrl?: string;
  status: MessageStatus;
  attempts: number;
  maxAttempts: number;
  lastResponseStatus: number | null;
  lastErrorMessage: string | null;
  completedAt: string | null;
  createdAt: string;
}

/** A JSON export. `events` is set for `type: 'events'` (the default), `messages` for `type: 'messages'`. */
export interface OutboundExport {
  exportedAt: string;
  /** The organization's slug. */
  organization: string;
  count: number;
  events?: OutboundEventExportRow[];
  messages?: OutboundMessageExportRow[];
}

// ============================================
// Import/Export Types
// ============================================

export type ConflictStrategy = 'skip' | 'rename' | 'overwrite';

export interface ImportParams {
  conflictStrategy?: ConflictStrategy;
  validateOnly?: boolean;
}

/** One item that failed to import. */
export interface ImportFailure {
  name: string;
  error: string;
}

/** Per-item verdict from the validation pass that runs before every import. */
export interface ImportValidationResult {
  index: number;
  name: string;
  /** Sources and destinations only; routes are matched by name. */
  slug?: string;
  status: 'valid' | 'error' | 'skip' | 'rename' | 'overwrite';
  errors: string[];
  warnings: string[];
  /** The slug a `rename` will use (sources, destinations). */
  resolvedSlug?: string;
  /** The name a `rename` will use (routes). */
  resolvedName?: string;
}

/**
 * Counts. Which keys are present depends on the resource and on `validateOnly`:
 *
 *  - sources/destinations import: `imported`, `skipped`, `overwritten`, `failed`
 *  - sources/destinations validate: `total`, `toCreate`, `toOverwrite`, `toSkip`, `errors`
 *  - routes import: `total`, `imported`, `skipped`, `errors`
 *  - routes validate: `total`, `valid`, `skipped`, `overwrite`, `errors`
 */
export interface ImportSummary {
  total?: number;
  imported?: number;
  skipped?: number;
  overwritten?: number;
  failed?: number;
  errors?: number;
  toCreate?: number;
  toOverwrite?: number;
  toSkip?: number;
  valid?: number;
  overwrite?: number;
}

/** Sources/destinations import only: which items landed where, by name or slug. */
export interface ImportDetails {
  imported: string[];
  skipped: string[];
  overwritten: string[];
  failed: ImportFailure[];
}

/**
 * Result of `sources.import`, `destinations.import` and `routes.import`. The three endpoints do
 * not answer in quite the same shape, so most fields are optional; see each one.
 */
export interface ImportResult {
  /** Absent on a sources/destinations `validateOnly` run, which sends `valid` instead. */
  success?: boolean;
  /** Sources/destinations `validateOnly`: true when no item failed validation. */
  valid?: boolean;
  /** Routes `validateOnly` only. */
  validateOnly?: boolean;
  summary: ImportSummary;
  /** Sources/destinations import (not validate). */
  details?: ImportDetails;
  /** Any `validateOnly` run. */
  validationResults?: ImportValidationResult[];
  /** Routes import (not validate): names of the routes created or overwritten. */
  imported?: string[];
  /** Routes import (not validate): names of the routes skipped. */
  skipped?: string[];
  /** Routes import (not validate). */
  errors?: ImportFailure[];
}

// ============================================
// Client Configuration Types
// ============================================

export interface HookbaseClientOptions {
  /** API key for authentication */
  apiKey: string;
  /** Base URL for the API (default: https://api.hookbase.app) */
  baseUrl?: string;
  /** Request timeout in milliseconds (default: 30000) */
  timeout?: number;
  /** Number of retry attempts for failed requests (default: 3) */
  retries?: number;
  /** Custom fetch implementation */
  fetch?: typeof fetch;
  /** Debug mode - logs requests and responses */
  debug?: boolean;
}

export interface RequestOptions {
  /** Override timeout for this request */
  timeout?: number;
  /** Override retries for this request */
  retries?: number;
  /** Abort signal for cancellation */
  signal?: AbortSignal;
  /**
   * Sent as the `Idempotency-Key` header. The API deduplicates on it only when sending an event
   * (`messages.send()`, `POST /api/send-event` and `POST /v1/events`), so only there does it make a
   * POST safe to retry after a timeout, 5xx or dropped connection. Other endpoints ignore it, and
   * a POST to them is not retried on those failures whether or not you pass a key.
   */
  idempotencyKey?: string;
}
