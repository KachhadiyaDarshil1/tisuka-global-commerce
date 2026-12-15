const KNOWN_DEV_SECRETS = new Set<string>([
  'dev-access-secret-change-in-production-32chars',
  'dev-refresh-secret-change-in-production-32chars',
  'dev-admin-jwt-secret-change-in-production-32c',
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  'dev-csrf-secret-change-in-production-32chars',
  'dev-gateway-hmac-secret-key',
  'dev-shipping-label-signing-secret-32chars',
  'changeme',
  'change-me',
  'secret',
  'password',
]);

const DEV_ONLY_FALLBACKS = {
  JWT_ACCESS_SECRET: 'dev-access-secret-change-in-production-32chars',
  JWT_REFRESH_SECRET: 'dev-refresh-secret-change-in-production-32chars',
  ADMIN_JWT_SECRET: 'dev-admin-jwt-secret-change-in-production-32c',
  ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  CSRF_SECRET: 'dev-csrf-secret-change-in-production-32chars',
  PAYMENT_WEBHOOK_SECRET: 'dev-gateway-hmac-secret-key',
  SHIPPING_LABEL_SECRET: 'dev-shipping-label-signing-secret-32chars',
} as const;

export const MANDATORY_PRODUCTION_SECRETS = [
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'ADMIN_JWT_SECRET',
  'ENCRYPTION_KEY',
  'CSRF_SECRET',
  'SHIPPING_LABEL_SECRET',
] as const;

function isLowEntropy(value: string): boolean {
  return new Set(value).size < 8;
}

function assertValidSecretValue(
  name: string,
  value: string | undefined,
  options: { hex64?: boolean; minLength?: number },
): string {
  const trimmed = (value || '').trim();
  if (!trimmed) {
    throw new Error(`Security configuration error: ${name} is required in production and cannot be empty.`);
  }
  if (KNOWN_DEV_SECRETS.has(trimmed.toLowerCase()) || KNOWN_DEV_SECRETS.has(trimmed)) {
    throw new Error(`Security configuration error: ${name} must not use a known development/default value in production.`);
  }
  if (options.hex64) {
    if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      throw new Error(`Security configuration error: ${name} must be a 64-character hexadecimal AES-256 key in production.`);
    }
    if (isLowEntropy(trimmed)) {
      throw new Error(`Security configuration error: ${name} lacks sufficient entropy for AES-256 encryption.`);
    }
    return trimmed;
  }
  const minLen = options.minLength ?? 32;
  if (trimmed.length < minLen || isLowEntropy(trimmed)) {
    throw new Error(`Security configuration error: ${name} must be at least ${minLen} characters with sufficient entropy in production.`);
  }
  return trimmed;
}

export function isProductionMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production';
}

export function validateProductionSecrets(
  env: NodeJS.ProcessEnv = process.env,
  enforce = isProductionMode(env),
): void {
  if (!enforce) return;

  const validatedCore: Array<{ name: string; val: string }> = [
    { name: 'JWT_ACCESS_SECRET', val: assertValidSecretValue('JWT_ACCESS_SECRET', env.JWT_ACCESS_SECRET, { minLength: 32 }) },
    { name: 'JWT_REFRESH_SECRET', val: assertValidSecretValue('JWT_REFRESH_SECRET', env.JWT_REFRESH_SECRET, { minLength: 32 }) },
    { name: 'ADMIN_JWT_SECRET', val: assertValidSecretValue('ADMIN_JWT_SECRET', env.ADMIN_JWT_SECRET, { minLength: 32 }) },
    { name: 'CSRF_SECRET', val: assertValidSecretValue('CSRF_SECRET', env.CSRF_SECRET, { minLength: 32 }) },
    { name: 'ENCRYPTION_KEY', val: assertValidSecretValue('ENCRYPTION_KEY', env.ENCRYPTION_KEY, { hex64: true }) },
    { name: 'SHIPPING_LABEL_SECRET', val: assertValidSecretValue('SHIPPING_LABEL_SECRET', env.SHIPPING_LABEL_SECRET, { minLength: 32 }) },
  ];

  const gatewaySecretKeys = [
    'PAYMENT_WEBHOOK_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
    'CASHFREE_WEBHOOK_SECRET',
    'STRIPE_WEBHOOK_SECRET',
    'PAYPAL_WEBHOOK_SECRET',
  ];
  const configuredWebhooks = gatewaySecretKeys.filter((k) => Boolean(env[k]?.trim()));
  if (configuredWebhooks.length === 0) {
    throw new Error(
      'Security configuration error: At least one gateway webhook secret (e.g. PAYMENT_WEBHOOK_SECRET or RAZORPAY_WEBHOOK_SECRET) is required in production.',
    );
  }
  for (const k of configuredWebhooks) {
    validatedCore.push({
      name: k,
      val: assertValidSecretValue(k, env[k], { minLength: 24 }),
    });
  }

  // Enforce secret separation across cryptographic domains
  const seen = new Map<string, string>();
  for (const item of validatedCore) {
    const existing = seen.get(item.val);
    if (existing) {
      throw new Error(
        `Security configuration error: ${item.name} must not reuse the same secret value as ${existing}.`,
      );
    }
    seen.set(item.val, item.name);
  }
}

export function getCustomerJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  if (isProductionMode(env)) {
    return assertValidSecretValue('JWT_ACCESS_SECRET', env.JWT_ACCESS_SECRET, { minLength: 32 });
  }
  return env.JWT_ACCESS_SECRET?.trim() || DEV_ONLY_FALLBACKS.JWT_ACCESS_SECRET;
}

export function getAdminJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  if (isProductionMode(env)) {
    return assertValidSecretValue('ADMIN_JWT_SECRET', env.ADMIN_JWT_SECRET, { minLength: 32 });
  }
  return env.ADMIN_JWT_SECRET?.trim() || DEV_ONLY_FALLBACKS.ADMIN_JWT_SECRET;
}

export function getCsrfSecret(env: NodeJS.ProcessEnv = process.env): string {
  if (isProductionMode(env)) {
    return assertValidSecretValue('CSRF_SECRET', env.CSRF_SECRET, { minLength: 32 });
  }
  return env.CSRF_SECRET?.trim() || DEV_ONLY_FALLBACKS.CSRF_SECRET;
}

export function getEncryptionKeyHex(env: NodeJS.ProcessEnv = process.env): string {
  if (isProductionMode(env)) {
    return assertValidSecretValue('ENCRYPTION_KEY', env.ENCRYPTION_KEY, { hex64: true });
  }
  return env.ENCRYPTION_KEY?.trim() || DEV_ONLY_FALLBACKS.ENCRYPTION_KEY;
}

export function getShippingLabelSecret(env: NodeJS.ProcessEnv = process.env): string {
  if (isProductionMode(env)) {
    return assertValidSecretValue('SHIPPING_LABEL_SECRET', env.SHIPPING_LABEL_SECRET, { minLength: 32 });
  }
  return env.SHIPPING_LABEL_SECRET?.trim() || DEV_ONLY_FALLBACKS.SHIPPING_LABEL_SECRET;
}

export function getGatewayWebhookSecretValue(
  gatewayCode: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const envKey = `${gatewayCode.toUpperCase()}_WEBHOOK_SECRET`;
  const specific = env[envKey]?.trim();
  const shared = env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (isProductionMode(env)) {
    const chosen = specific || shared;
    return assertValidSecretValue(specific ? envKey : 'PAYMENT_WEBHOOK_SECRET', chosen, {
      minLength: 24,
    });
  }
  return specific || shared || DEV_ONLY_FALLBACKS.PAYMENT_WEBHOOK_SECRET;
}

export function getCourierWebhookSecretValue(
  carrierCode: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const clean = carrierCode.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  const envKey = `${clean}_WEBHOOK_SECRET`;
  const specific = env[envKey]?.trim();
  const shared = env.COURIER_WEBHOOK_SECRET?.trim() || env.PAYMENT_WEBHOOK_SECRET?.trim();
  if (isProductionMode(env)) {
    const chosen = specific || env.COURIER_WEBHOOK_SECRET?.trim() || env.PAYMENT_WEBHOOK_SECRET?.trim();
    return assertValidSecretValue(
      specific ? envKey : env.COURIER_WEBHOOK_SECRET?.trim() ? 'COURIER_WEBHOOK_SECRET' : 'PAYMENT_WEBHOOK_SECRET',
      chosen,
      { minLength: 24 },
    );
  }
  return specific || shared || DEV_ONLY_FALLBACKS.PAYMENT_WEBHOOK_SECRET;
}
