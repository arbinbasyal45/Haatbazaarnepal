import type { OrderStatus, PaymentStatus } from '../types';

/**
 * Editable HaatBazaar bank account placeholder details shown at checkout
 * when Bank Transfer is selected (used if Supabase platform settings are blank).
 */
export const BANK_ACCOUNT_DETAILS = {
  bankName: 'Nabil Bank Limited',
  accountName: 'HaatBazaar E-Commerce Pvt. Ltd.',
  accountNumber: '01234567890123',
  branch: 'Durbar Marg Branch, Kathmandu',
};

export const FULFILLMENT_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'pending_confirmation', label: 'Pending Confirmation' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'handed_to_courier', label: 'Handed to Courier' },
  { value: 'out_for_delivery', label: 'Out for Delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const COURIER_PARTNERS_HINT = 'Nepal Can Move / Upaya / Pick & Drop';

export function resolveBankAccountDetails(settingsBank?: Partial<typeof BANK_ACCOUNT_DETAILS>) {
  return {
    bankName: settingsBank?.bankName?.trim() || BANK_ACCOUNT_DETAILS.bankName,
    accountName: settingsBank?.accountName?.trim() || BANK_ACCOUNT_DETAILS.accountName,
    accountNumber: settingsBank?.accountNumber?.trim() || BANK_ACCOUNT_DETAILS.accountNumber,
    branch: settingsBank?.branch?.trim() || BANK_ACCOUNT_DETAILS.branch,
  };
}

export function isPaidStatus(status: PaymentStatus): boolean {
  return status === 'paid' || status === 'completed';
}

export function formatOrderStatusLabel(status: string): string {
  const match = FULFILLMENT_STATUS_OPTIONS.find((opt) => opt.value === status);
  if (match) return match.label;
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatPaymentStatusLabel(status: string): string {
  if (status === 'cod_pending') return 'COD Pending';
  if (status === 'pending_verification') return 'Pending Verification';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
