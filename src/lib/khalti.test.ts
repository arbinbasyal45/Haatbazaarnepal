import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKhaltiInitiatePayload,
  isKhaltiPaymentCompleted,
  toKhaltiAmountPaisa,
} from './khalti';
import {
  formatOrderStatusLabel,
  formatPaymentStatusLabel,
  isPaidStatus,
  resolveBankAccountDetails,
} from '../config/payments';

test('toKhaltiAmountPaisa converts NPR to rounded integer paisa', () => {
  assert.equal(toKhaltiAmountPaisa(100), 10000);
  assert.equal(toKhaltiAmountPaisa(1499.5), 149950);
  assert.equal(toKhaltiAmountPaisa(0), 0);
  assert.equal(toKhaltiAmountPaisa(-50), 0);
});

test('buildKhaltiInitiatePayload sets exact KPG-2 fields', () => {
  const payload = buildKhaltiInitiatePayload({
    orderId: 'order-uuid-123',
    orderNumber: 'HB-2027-100100',
    totalAmountNpr: 1250,
    returnUrl: 'https://haatbazaar.example/khalti-callback',
    websiteUrl: 'https://haatbazaar.example',
    customer: {
      name: 'Sita Sharma',
      email: 'sita@example.com',
      phone: '9800000000',
    },
  });

  assert.equal(payload.amount, 125000);
  assert.equal(payload.purchase_order_id, 'order-uuid-123');
  assert.equal(payload.purchase_order_name, 'HaatBazaar Order HB-2027-100100');
  assert.equal(payload.return_url, 'https://haatbazaar.example/khalti-callback');
  assert.equal(payload.website_url, 'https://haatbazaar.example');
  assert.deepEqual(payload.customer_info, {
    name: 'Sita Sharma',
    email: 'sita@example.com',
    phone: '9800000000',
  });
});

test('isKhaltiPaymentCompleted matches Completed strictly', () => {
  assert.equal(isKhaltiPaymentCompleted('Completed'), true);
  assert.equal(isKhaltiPaymentCompleted('completed'), true);
  assert.equal(isKhaltiPaymentCompleted('Pending'), false);
  assert.equal(isKhaltiPaymentCompleted('User canceled'), false);
  assert.equal(isKhaltiPaymentCompleted(undefined), false);
});

test('payment config helpers resolve placeholders and format labels cleanly', () => {
  const defaults = resolveBankAccountDetails();
  assert.equal(defaults.bankName, 'Nabil Bank Limited');
  assert.equal(defaults.accountName, 'Arbin Basyal');
  assert.equal(defaults.accountNumber, '12210017500868');
  assert.equal(defaults.branch, 'Dulegauda Branch (0401)');
  const resolved = resolveBankAccountDetails({ bankName: '  ', accountNumber: '9999' });
  assert.equal(resolved.bankName, 'Nabil Bank Limited');
  assert.equal(resolved.accountNumber, '9999');
  assert.equal(isPaidStatus('paid'), true);
  assert.equal(isPaidStatus('completed'), true);
  assert.equal(isPaidStatus('pending_verification'), false);
  assert.equal(formatOrderStatusLabel('handed_to_courier'), 'Handed to Courier');
  assert.equal(formatPaymentStatusLabel('cod_pending'), 'COD Pending');
  assert.equal(formatPaymentStatusLabel('pending_verification'), 'Pending Verification');
});
