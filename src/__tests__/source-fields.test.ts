import { describe, it, expect } from 'vitest';
import type {
  CreateSourceInput,
  UpdateSourceInput,
  Source,
  SourceWithSecret,
  SourceProvider,
  KnownSourceProvider,
} from '../types';

/**
 * The field names this SDK puts on the wire, as POST/PATCH /api/sources accept them.
 *
 * These lists exist because they were wrong for months and nothing said so. The SDK's types named
 * `verifySignature`, `dedupWindow`, `dedupHeaderName`, `rateLimit` and `rateLimitWindow`; the API's
 * create schema was a plain zod object, which strips unknown keys rather than refusing them, so
 * every one of those calls returned 201 having quietly dropped the setting. A source created with
 * `verifySignature: true` came back with verification off and raised no error.
 *
 * The create schema is strict now, so a stale name is a 400 rather than a silent drop — which is
 * why a rename here has to be deliberate.
 */
const CREATE_FIELDS = [
  'name', 'slug', 'provider', 'description', 'signingSecret', 'verifyToken', 'rejectInvalidSignatures',
  'rateLimitPerMinute', 'ipFilterMode', 'ipAllowlist', 'ipDenylist', 'encryptFields',
  'maskFields', 'dedupEnabled', 'dedupStrategy', 'dedupWindowHours', 'dedupCustomHeader',
  'transientMode', 'allowedMethods', 'catalogProvider', 'verificationMethod', 'verificationHeader',
] as const;

const UPDATE_FIELDS = [
  'name', 'description', 'provider', 'isActive', 'signingSecret', 'verifyToken', 'rejectInvalidSignatures',
  'rateLimitPerMinute', 'ipFilterMode', 'ipAllowlist', 'ipDenylist', 'encryptFields',
  'maskFields', 'dedupEnabled', 'dedupStrategy', 'dedupWindowHours', 'dedupCustomHeader',
  'transientMode', 'allowedMethods', 'verificationMethod', 'verificationHeader',
] as const;

// Interfaces are erased at runtime, so the check has to be a type-level one: these objects are
// exhaustive by construction, and tsc fails the build if a key is missing, misspelled or surplus.
const FULL_CREATE: Required<{ [K in typeof CREATE_FIELDS[number]]: CreateSourceInput[K] }> = {
  name: 'Stripe Production',
  slug: 'stripe',
  provider: 'stripe',
  description: 'Live charge events',
  signingSecret: 'whsec_abc',
  verifyToken: 'vt_abc',
  rejectInvalidSignatures: true,
  rateLimitPerMinute: 600,
  ipFilterMode: 'allowlist',
  ipAllowlist: ['203.0.113.0/24'],
  ipDenylist: [],
  encryptFields: ['$.data.object.customer_email'],
  maskFields: ['$.data.object.last4'],
  dedupEnabled: true,
  dedupStrategy: 'provider_id',
  dedupWindowHours: 24,
  dedupCustomHeader: 'X-Idempotency-Key',
  transientMode: false,
  allowedMethods: ['POST'],
  catalogProvider: 'stripe',
  verificationMethod: 'header',
  verificationHeader: 'X-Webhook-Token',
};

const FULL_UPDATE: Required<{ [K in typeof UPDATE_FIELDS[number]]: UpdateSourceInput[K] }> = {
  name: 'Stripe Production',
  description: null,
  provider: 'stripe',
  isActive: false,
  signingSecret: null,
  verifyToken: null,
  rejectInvalidSignatures: true,
  rateLimitPerMinute: null,
  ipFilterMode: 'none',
  ipAllowlist: null,
  ipDenylist: null,
  encryptFields: null,
  maskFields: null,
  dedupEnabled: false,
  dedupStrategy: null,
  dedupWindowHours: null,
  dedupCustomHeader: null,
  transientMode: false,
  allowedMethods: [],
  verificationMethod: 'bearer',
  verificationHeader: null,
};

describe('the fields this SDK sends are the fields the API accepts', () => {
  it('a fully populated create input has exactly the documented keys', () => {
    expect(Object.keys(FULL_CREATE).sort()).toEqual([...CREATE_FIELDS].sort());
  });

  it('a fully populated update input has exactly the documented keys', () => {
    expect(Object.keys(FULL_UPDATE).sort()).toEqual([...UPDATE_FIELDS].sort());
  });

  // slug and catalogProvider are set once: the API's update schema is strict and has neither.
  it('create and update differ only by slug, catalogProvider and isActive', () => {
    expect(CREATE_FIELDS.filter((f) => !UPDATE_FIELDS.includes(f as never))).toEqual(['slug', 'catalogProvider']);
    expect(UPDATE_FIELDS.filter((f) => !CREATE_FIELDS.includes(f as never))).toEqual(['isActive']);
  });

  it('update has no catalogProvider', () => {
    // @ts-expect-error - a source's catalog entry cannot be changed after create
    const update: UpdateSourceInput = { catalogProvider: 'plaid' };
    expect(update).toBeDefined();
  });

  // slug is part of the ingest URL and cannot be changed afterwards, so create requires it.
  it('create requires a slug', () => {
    // @ts-expect-error - slug is not optional
    const missing: CreateSourceInput = { name: 'No slug' };
    expect(missing.name).toBe('No slug');
  });

  // Every other response masks the secret. Only create hands back the full value.
  it('a listed source exposes the masked pair, not the secret', () => {
    const source = { hasSigningSecret: true, signingSecretLast4: '...c123' } as Source;
    expect(source.hasSigningSecret).toBe(true);
    // @ts-expect-error - Source has no signingSecret; SourceWithSecret does
    expect(source.signingSecret).toBeUndefined();
  });

  it('a created source exposes the secret and the ingest URL', () => {
    const created = {
      signingSecret: 'whsec_abc',
      ingestUrl: 'https://api.hookbase.app/ingest/acme/stripe',
    } as SourceWithSecret;
    expect(created.signingSecret).toBe('whsec_abc');
    expect(created.ingestUrl).toContain('/ingest/');
  });

  it('a created source may have no secret to show', () => {
    const created = { signingSecret: null, verifiesWithoutSecret: true } as SourceWithSecret;
    expect(created.signingSecret).toBeNull();
  });
});

describe('provider is an open string', () => {
  it('accepts every known provider and any other string', () => {
    const known: KnownSourceProvider[] = ['wise', 'whatsapp', 'sendgrid', 'mailgun', 'linear'];
    const future: SourceProvider = 'some-provider-added-next-month';
    const input: CreateSourceInput = { name: 'X', slug: 'x', provider: future };
    expect(known).toHaveLength(5);
    expect(input.provider).toBe(future);
  });

  it('still rejects a known-provider typo where only known providers are allowed', () => {
    // @ts-expect-error - 'stripee' is not a KnownSourceProvider
    const typo: KnownSourceProvider = 'stripee';
    expect(typo).toBe('stripee');
  });
});
