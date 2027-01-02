/**
 * Khalti ePayment v2 (KPG-2) Sandbox & Production Helper
 *
 * Security & CORS note:
 * - Keep only sandbox test credentials in client-side VITE_ env vars.
 * - For production/live Khalti merchant secret keys, proxy initiate/lookup
 *   requests through a server-side endpoint so the secret key is never
 *   exposed in the browser bundle (and to avoid browser CORS restrictions).
 */

export interface KhaltiConfig {
  secretKey: string;
  initiateUrl: string;
  lookupUrl: string;
}

export interface KhaltiInitiatePayload {
  return_url: string;
  website_url: string;
  amount: number; // in paisa (1 NPR = 100 paisa)
  purchase_order_id: string;
  purchase_order_name: string;
  customer_info?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}

export interface KhaltiInitiateResponse {
  pidx: string;
  payment_url: string;
  expires_at?: string;
  expires_in?: number;
}

export interface KhaltiLookupResponse {
  pidx: string;
  total_amount: number;
  status: string;
  transaction_id: string | null;
  fee?: number;
  refunded?: boolean;
}

export interface PendingKhaltiSession {
  orderId: string;
  orderNumber: string;
  pidx: string;
  totalAmount: number;
}

export const PENDING_KHALTI_STORAGE_KEY = 'haatbazaar_pending_khalti';

const DEFAULT_KHALTI_INITIATE_URL = 'https://dev.khalti.com/api/v2/epayment/initiate/';
const DEFAULT_KHALTI_LOOKUP_URL = 'https://dev.khalti.com/api/v2/epayment/lookup/';

export function getKhaltiConfig(): KhaltiConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return {
    secretKey: env.VITE_KHALTI_SECRET_KEY?.trim() || '',
    initiateUrl: env.VITE_KHALTI_INITIATE_URL?.trim() || DEFAULT_KHALTI_INITIATE_URL,
    lookupUrl: env.VITE_KHALTI_LOOKUP_URL?.trim() || DEFAULT_KHALTI_LOOKUP_URL,
  };
}

export function toKhaltiAmountPaisa(nprAmount: number): number {
  const safe = Math.max(0, Number.isFinite(nprAmount) ? nprAmount : 0);
  return Math.round(safe * 100);
}

export function buildKhaltiInitiatePayload(params: {
  orderId: string;
  orderNumber: string;
  totalAmountNpr: number;
  returnUrl: string;
  websiteUrl: string;
  customer?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}): KhaltiInitiatePayload {
  const payload: KhaltiInitiatePayload = {
    return_url: params.returnUrl,
    website_url: params.websiteUrl,
    amount: toKhaltiAmountPaisa(params.totalAmountNpr),
    purchase_order_id: params.orderId,
    purchase_order_name: `HaatBazaar Order ${params.orderNumber}`,
  };

  if (params.customer && (params.customer.name || params.customer.email || params.customer.phone)) {
    payload.customer_info = {
      ...(params.customer.name ? { name: params.customer.name } : {}),
      ...(params.customer.email ? { email: params.customer.email } : {}),
      ...(params.customer.phone ? { phone: params.customer.phone } : {}),
    };
  }

  return payload;
}

export function isKhaltiPaymentCompleted(status: string | undefined | null): boolean {
  return String(status || '').trim().toLowerCase() === 'completed';
}

function buildKhaltiErrorMessage(status: number, bodyText: string): string {
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText) as { detail?: string; message?: string };
      if (parsed.detail) return parsed.detail;
      if (parsed.message) return parsed.message;
    } catch {
      // fall through
    }
  }
  return `Khalti API returned HTTP ${status}.`;
}

export async function initiateKhaltiPayment(
  payload: KhaltiInitiatePayload,
  config?: KhaltiConfig
): Promise<KhaltiInitiateResponse> {
  const resolved = config ?? getKhaltiConfig();
  if (!resolved.secretKey) {
    throw new Error(
      'Missing VITE_KHALTI_SECRET_KEY. Add your Khalti sandbox secret key to your environment variables.'
    );
  }

  let response: Response;
  try {
    response = await fetch(resolved.initiateUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${resolved.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Unable to reach Khalti API from the browser (network or CORS blocked). Configure a server proxy endpoint for Khalti initiate calls.'
    );
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(buildKhaltiErrorMessage(response.status, text));
  }

  const data = JSON.parse(text) as KhaltiInitiateResponse;
  if (!data?.pidx || !data?.payment_url) {
    throw new Error('Khalti response was missing pidx or payment_url.');
  }
  return data;
}

export async function lookupKhaltiPayment(
  pidx: string,
  config?: KhaltiConfig
): Promise<KhaltiLookupResponse> {
  const resolved = config ?? getKhaltiConfig();
  if (!resolved.secretKey) {
    throw new Error(
      'Missing VITE_KHALTI_SECRET_KEY. Add your Khalti sandbox secret key to verify the transaction.'
    );
  }
  if (!pidx?.trim()) {
    throw new Error('Missing Khalti pidx reference.');
  }

  let response: Response;
  try {
    response = await fetch(resolved.lookupUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${resolved.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pidx: pidx.trim() }),
    });
  } catch {
    throw new Error(
      'Unable to reach Khalti lookup API from the browser (network or CORS blocked). Configure a server proxy endpoint for Khalti verification.'
    );
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(buildKhaltiErrorMessage(response.status, text));
  }

  return JSON.parse(text) as KhaltiLookupResponse;
}

export function savePendingKhaltiSession(session: PendingKhaltiSession): void {
  try {
    sessionStorage.setItem(PENDING_KHALTI_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getPendingKhaltiSession(): PendingKhaltiSession | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KHALTI_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingKhaltiSession;
    return parsed?.orderId ? parsed : null;
  } catch {
    return null;
  }
}

export function clearPendingKhaltiSession(): void {
  try {
    sessionStorage.removeItem(PENDING_KHALTI_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
