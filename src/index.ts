// Main client exports
export { Hookbase, createClient } from './client';

// Webhook verification
export { Webhook, createWebhook } from './webhooks/verify';
export type { WebhookHeadersInput, WebhookPayload } from './webhooks/verify';

// Error classes
export {
  HookbaseError,
  HookbaseApiError,
  HookbaseAuthenticationError,
  HookbaseForbiddenError,
  HookbaseNotFoundError,
  HookbaseValidationError,
  HookbaseRateLimitError,
  HookbaseTimeoutError,
  HookbaseNetworkError,
  HookbaseWebhookVerificationError,
} from './errors';

// Resource classes (for advanced use cases)
export {
  ApplicationsResource,
  EndpointsResource,
  EventTypesResource,
  SubscriptionsResource,
  MessagesResource,
  PortalTokensResource,
  SourcesResource,
  DestinationsResource,
  RoutesResource,
  EventsResource,
  DeliveriesResource,
  TransformsResource,
  FiltersResource,
  SchemasResource,
  DlqResource,
  AnalyticsResource,
  ApiKeysResource,
  TunnelsResource,
  CronJobsResource,
  ProvidersResource,
} from './resources';

// Type exports
export type {
  // Pagination
  PaginationParams,
  PaginatedResponse,
  CursorPaginatedResponse,
  ApiResponse,
  SortOrder,

  // Applications (outbound)
  Application,
  CreateApplicationInput,
  UpdateApplicationInput,
  ListApplicationsParams,

  // Endpoints (outbound)
  CircuitState,
  Endpoint,
  EndpointWithSecret,
  EndpointHeader,
  EndpointHeadersInput,
  BackoffType,
  SuccessStatusCode,
  CreateEndpointInput,
  UpdateEndpointInput,
  ListEndpointsParams,
  EndpointStats,
  RotateEndpointSecretParams,
  TestEndpointParams,
  EndpointTestResult,
  RotateEndpointSecretResult,
  RotateHmacEndpointSecretResult,
  RotateEd25519EndpointSecretResult,
  SignatureScheme,

  // Event Types (outbound)
  EventType,
  CreateEventTypeInput,
  UpdateEventTypeInput,
  ListEventTypesParams,

  // Subscriptions (outbound)
  Subscription,
  LabelFilterMode,
  LabelFilters,
  SubscriptionFilterOptions,
  BulkSubscribeOptions,
  CreateSubscriptionInput,
  UpdateSubscriptionInput,
  ListSubscriptionsParams,

  // Messages (outbound)
  MessageStatus,
  Message,
  OutboundMessage,
  MessageAttempt,
  OutboundMessageBridge,
  SendMessageInput,
  SendMessageResponse,
  MessageReplayResult,
  ListMessagesParams,
  ListOutboundMessagesParams,

  // Portal Tokens (outbound)
  PortalToken,
  CreatePortalTokenInput,

  // Sources (inbound)
  KnownSourceProvider,
  SourceProvider,
  PendingVerification,
  DedupStrategy,
  IpFilterMode,
  SourceVerificationMethod,
  Source,
  SourceWithSecret,
  CreateSourceInput,
  UpdateSourceInput,
  ListSourcesParams,

  // Source connections (inbound)
  SourceConnectionProvider,
  SourceConnectionEnvironment,
  SourceConnectionStatus,
  SourceConnectionSummary,
  SourceConnection,
  ConnectSourceInput,
  ConnectSourceResult,
  UpdateSourceConnectionInput,
  DisconnectSourceResult,
  RecoveryMethod,
  RecoveryItemStatus,
  RecoveryStoppedReason,
  RecoveryRun,
  RecoveryItem,
  ListRecoveryItemsParams,
  EventRecovery,

  // Provider catalog
  ProviderSecretSource,
  ProviderSignatureKind,
  ProviderSignatureVerificationSummary,
  ProviderSignatureVerification,
  ProviderEventType,
  CatalogProvider,
  ProviderCatalogList,
  CatalogProviderDetail,
  ProviderEvents,
  ListCatalogProvidersParams,

  // Destinations (inbound)
  HttpMethod,
  AuthType,
  DestinationType,
  DestinationPurpose,
  S3Config,
  R2Config,
  GCSConfig,
  AzureBlobConfig,
  WarehouseConfig,
  BridgeConfig,
  FieldMapping,
  Destination,
  DestinationWithSecret,
  DestinationSigningSecret,
  RotateDestinationSecretParams,
  CreateDestinationInput,
  UpdateDestinationInput,
  ListDestinationsParams,
  TestDestinationInput,
  DestinationTestResult,
  DestinationDeliveryTestResult,
  BridgeDryRunResult,

  // Routes (inbound)
  CircuitStatus,
  CircuitBreakerConfig,
  Route,
  CreateRouteInput,
  UpdateRouteInput,
  ListRoutesParams,
  CircuitStatusInfo,
  CircuitResetResult,

  // Shadow traffic (inbound)
  ShadowDelivery,
  ShadowDeliveryStatus,
  ShadowDeliveryReason,
  ListShadowDeliveriesParams,

  // Events (inbound)
  InboundEventStatus,
  DeliveryStats,
  InboundEvent,
  EventDetail,
  EventDebugInfo,
  EventDebugDelivery,
  EventDebugFilterEvaluation,
  FailurePatternHint,
  ListEventsParams,
  ExportEventsParams,

  // Deliveries (inbound)
  DeliveryStatus,
  Delivery,
  DeliveryDetail,
  ListDeliveriesParams,
  ReplayResult,
  ReplayWithEditInput,
  ReplayTransformOverride,
  BulkReplayResult,

  // Transforms (inbound)
  TransformType,
  ContentFormat,
  Transform,
  CreateTransformInput,
  UpdateTransformInput,
  ListTransformsParams,
  TransformTestInput,
  TransformTestResult,
  TransformEngine,
  TransformEnginesResponse,

  // Filters (inbound)
  FilterCondition,
  Filter,
  CreateFilterInput,
  UpdateFilterInput,
  ListFiltersParams,
  FilterTestInput,
  FilterTestResult,

  // Schemas (inbound)
  Schema,
  CreateSchemaInput,
  UpdateSchemaInput,
  ListSchemasParams,
  SchemaValidationResult,

  // DLQ (outbound)
  DlqMessage,
  DlqStats,
  DlqEndpointCount,
  ListDlqParams,
  DlqRetryResult,
  DlqBulkRetryResult,
  DlqBulkDeleteResult,

  // Outbound Stats
  OutboundStatsSummary,
  ExportOutboundParams,
  OutboundExport,
  OutboundEventExportRow,
  OutboundMessageExportRow,

  // Import/Export
  ConflictStrategy,
  ImportParams,
  ImportResult,
  ImportSummary,
  ImportDetails,
  ImportFailure,
  ImportValidationResult,

  // Webhook Verification
  WebhookHeaders,
  VerifyOptions,

  // Client Configuration
  HookbaseClientOptions,
  RequestOptions,
} from './types';

// Cron Jobs — declared alongside CronJobsResource in resources/cronJobs.ts rather than
// types/index.ts like every other resource's types, which is how they ended up missing from
// this file: nothing importing by name could ever have worked.
export type {
  CronJob,
  CronJobExecution,
  CronGroup,
  CreateCronJobInput,
  UpdateCronJobInput,
  CreateCronGroupInput,
} from './resources/cronJobs';

// Tunnels — declared alongside TunnelsResource, like the cron job types above.
export type { Tunnel, CreatedTunnel, CreateTunnelInput } from './resources/tunnels';

// API keys and analytics — declared alongside their resources, like the types above.
export type { ApiKey, ApiKeyWithSecret, CreateApiKeyInput } from './resources/apiKeys';
export type {
  DashboardData,
  DashboardParams,
  AnalyticsOverview,
  AnalyticsOverviewStats,
} from './resources/analytics';
