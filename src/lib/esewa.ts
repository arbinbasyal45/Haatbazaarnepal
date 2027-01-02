/**
 * eSewa ePay v2 Sandbox & Production Integration Helper
 * Builds signed payment payloads, submits the redirect form, and verifies callback responses.
 *
 * Security note: Keep only sandbox test credentials in client-side VITE_ env vars.
 * For production/live merchant keys, move HMAC signing and verification to a server endpoint.
 */

export interface EsewaConfig {
  productCode: string;
  secretKey: string;
  formUrl: string;
}

export interface EsewaFormPayload {
  amount: string;
  tax_amount: string;
  total_amount: string;
  transaction_uuid: string;
  product_code: string;
  product_service_charge: string;
  product_delivery_charge: string;
  success_url: string;
  failure_url: string;
  signed_field_names: string;
  signature: string;
}

export interface EsewaCallbackData {
  transaction_code?: string;
  status?: string;
  total_amount?: string | number;
  transaction_uuid?: string;
  product_code?: string;
  signed_field_names?: string;
  signature?: string;
  [key: string]: unknown;
}

export interface EsewaVerificationResult {
  valid: boolean;
  complete: boolean;
  data: EsewaCallbackData | null;
  reason?: string;
}

export interface PendingEsewaSession {
  orderId: string;
  orderNumber: string;
  transactionUuid: string;
  amount: number;
  deliveryFee: number;
  totalAmount: number;
}

export const PENDING_ESEWA_STORAGE_KEY = 'haatbazaar_pending_esewa';

const DEFAULT_SANDBOX_PRODUCT_CODE = 'EPAYTEST';
const DEFAULT_SANDBOX_SECRET_KEY = '8gBm/:&EnhH.1/q';
const DEFAULT_SANDBOX_FORM_URL = 'https://rc-epay.esewa.com.np/api/epay/main/v2/form';
const SIGNED_FIELD_NAMES = 'total_amount,transaction_uuid,product_code';

export function getEsewaConfig(): EsewaConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return {
    productCode: env.VITE_ESEWA_PRODUCT_CODE?.trim() || DEFAULT_SANDBOX_PRODUCT_CODE,
    secretKey: env.VITE_ESEWA_SECRET_KEY?.trim() || DEFAULT_SANDBOX_SECRET_KEY,
    formUrl: env.VITE_ESEWA_FORM_URL?.trim() || DEFAULT_SANDBOX_FORM_URL,
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof globalThis.btoa === 'function') {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return globalThis.btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function base64ToUtf8(base64: string): string {
  // Handle URL-safe base64 variants and whitespace
  const normalized = base64.trim().replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');

  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function generateEsewaSignature(message: string, secretKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBuffer = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return bytesToBase64(new Uint8Array(signatureBuffer));
}

export function createEsewaTransactionUuid(orderId: string, isRetry = false): string {
  if (!isRetry) return orderId;
  return `${orderId}-${Date.now().toString(36)}`;
}

export function extractOrderIdFromTransactionUuid(transactionUuid: string | undefined): string | null {
  if (!transactionUuid) return null;
  const trimmed = transactionUuid.trim();
  const uuidMatch = trimmed.match(
    /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-[a-z0-9]+)?$/i
  );
  if (uuidMatch) return uuidMatch[1];
  return trimmed || null;
}

function formatEsewaAmount(value: number): string {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  const rounded = Number(safe.toFixed(2));
  return String(rounded);
}

export async function buildEsewaPaymentPayload(params: {
  amount: number;
  deliveryFee: number;
  transactionUuid: string;
  successUrl: string;
  failureUrl: string;
  config?: EsewaConfig;
}): Promise<EsewaFormPayload> {
  const config = params.config ?? getEsewaConfig();
  const amountNum = Number(Math.max(0, params.amount).toFixed(2));
  const deliveryNum = Number(Math.max(0, params.deliveryFee).toFixed(2));
  const taxNum = 0;
  const serviceChargeNum = 0;
  const totalNum = Number((amountNum + taxNum + serviceChargeNum + deliveryNum).toFixed(2));

  const totalAmountStr = formatEsewaAmount(totalNum);
  const message = `total_amount=${totalAmountStr},transaction_uuid=${params.transactionUuid},product_code=${config.productCode}`;
  const signature = await generateEsewaSignature(message, config.secretKey);

  return {
    amount: formatEsewaAmount(amountNum),
    tax_amount: '0',
    total_amount: totalAmountStr,
    transaction_uuid: params.transactionUuid,
    product_code: config.productCode,
    product_service_charge: '0',
    product_delivery_charge: formatEsewaAmount(deliveryNum),
    success_url: params.successUrl,
    failure_url: params.failureUrl,
    signed_field_names: SIGNED_FIELD_NAMES,
    signature,
  };
}

export function savePendingEsewaSession(session: PendingEsewaSession): void {
  try {
    sessionStorage.setItem(PENDING_ESEWA_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getPendingEsewaSession(): PendingEsewaSession | null {
  try {
    const raw = sessionStorage.getItem(PENDING_ESEWA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingEsewaSession;
    return parsed?.orderId ? parsed : null;
  } catch {
    return null;
  }
}

export function clearPendingEsewaSession(): void {
  try {
    sessionStorage.removeItem(PENDING_ESEWA_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function submitEsewaForm(formUrl: string, payload: EsewaFormPayload): void {
  const parsedUrl = new URL(formUrl);
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('Invalid eSewa payment URL.');
  }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = parsedUrl.toString();
  form.style.display = 'none';

  for (const [key, value] of Object.entries(payload)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = String(value);
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}

export async function decodeAndVerifyEsewaResponse(
  dataParam: string,
  secretKey?: string
): Promise<EsewaVerificationResult> {
  const key = secretKey ?? getEsewaConfig().secretKey;
  if (!dataParam?.trim()) {
    return { valid: false, complete: false, data: null, reason: 'Missing payment response data.' };
  }

  let data: EsewaCallbackData;
  try {
    const decodedJson = base64ToUtf8(dataParam);
    data = JSON.parse(decodedJson) as EsewaCallbackData;
  } catch {
    return { valid: false, complete: false, data: null, reason: 'Unable to decode eSewa response.' };
  }

  if (!data || typeof data !== 'object') {
    return { valid: false, complete: false, data: null, reason: 'Invalid eSewa response payload.' };
  }

  const receivedSignature = typeof data.signature === 'string' ? data.signature.trim() : '';
  const signedFields =
    typeof data.signed_field_names === 'string'
      ? data.signed_field_names
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean)
      : [];

  if (!receivedSignature || signedFields.length === 0) {
    return {
      valid: false,
      complete: false,
      data,
      reason: 'Payment response is missing signature metadata.',
    };
  }

  const message = signedFields.map((field) => `${field}=${String(data[field] ?? '')}`).join(',');
  const expectedSignature = await generateEsewaSignature(message, key);
  const valid = timingSafeEqualString(receivedSignature, expectedSignature);
  const complete = String(data.status || '').toUpperCase() === 'COMPLETE';

  if (!valid) {
    return {
      valid: false,
      complete,
      data,
      reason: 'Signature verification failed. Payment could not be confirmed.',
    };
  }

  if (!complete) {
    return {
      valid: true,
      complete: false,
      data,
      reason: `Payment status is "${String(data.status || 'UNKNOWN')}".`,
    };
  }

  return { valid: true, complete: true, data };
}
