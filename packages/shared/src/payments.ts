/**
 * STRICT BUSINESS RULE: 100% PREPAID ONLY.
 * Cash on Delivery, Pay on Delivery, Pay Later, and unpaid manual order confirmation
 * are strictly prohibited across the entire platform.
 */
export const ALLOWED_PREPAID_METHODS = [
  'UPI',
  'CARD',
  'DEBIT_CARD',
  'CREDIT_CARD',
  'NET_BANKING',
  'WALLET',
  'PAYPAL',
  'APPLE_PAY',
  'GOOGLE_PAY',
  'STRIPE_CHECKOUT',
  'RAZORPAY',
  'CASHFREE',
] as const;

export type AllowedPrepaidMethod = (typeof ALLOWED_PREPAID_METHODS)[number];

export const FORBIDDEN_PAYMENT_KEYWORDS = [
  'COD',
  'CASH_ON_DELIVERY',
  'PAY_ON_DELIVERY',
  'PAY_LATER',
  'POSTPAID',
  'OFFLINE_CASH',
] as const;

export function assertPrepaidOnlyMethod(method: string): AllowedPrepaidMethod {
  const normalized = method.trim().toUpperCase();
  if (
    FORBIDDEN_PAYMENT_KEYWORDS.some((bad) => normalized.includes(bad)) ||
    !(ALLOWED_PREPAID_METHODS as readonly string[]).includes(normalized)
  ) {
    throw new Error(
      `Unsupported or prohibited payment method "${method}". Only verified prepaid methods are accepted.`
    );
  }
  return normalized as AllowedPrepaidMethod;
}

export const PAYMENT_GATEWAYS = [
  'RAZORPAY',
  'CASHFREE',
  'STRIPE',
  'PAYPAL',
] as const;

export type PaymentGatewayCode = (typeof PAYMENT_GATEWAYS)[number];
