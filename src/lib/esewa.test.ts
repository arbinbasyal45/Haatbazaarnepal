import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  buildEsewaPaymentPayload,
  createEsewaTransactionUuid,
  decodeAndVerifyEsewaResponse,
  extractOrderIdFromTransactionUuid,
  generateEsewaSignature,
} from './esewa';

const TEST_SECRET = '8gBm/:&EnhH.1/q';

test('generateEsewaSignature produces deterministic HMAC-SHA256 Base64 signature', async () => {
  const message = 'total_amount=100,transaction_uuid=11-201-13,product_code=EPAYTEST';
  const sig = await generateEsewaSignature(message, TEST_SECRET);
  const expected = createHmac('sha256', TEST_SECRET).update(message).digest('base64');
  assert.equal(sig, expected);
  assert.equal(sig, '5DZywcrTKD0gia/rsSMcrRHmJl+4Tbol6S+lWgdJ94E=');
});

test('buildEsewaPaymentPayload sets exact v2 fields and valid signature', async () => {
  const payload = await buildEsewaPaymentPayload({
    amount: 1000,
    deliveryFee: 100,
    transactionUuid: '11111111-2222-3333-4444-555555555555',
    successUrl: 'https://example.com/payment-success',
    failureUrl: 'https://example.com/payment-failed',
    config: {
      productCode: 'EPAYTEST',
      secretKey: TEST_SECRET,
      formUrl: 'https://rc-epay.esewa.com.np/api/epay/main/v2/form',
    },
  });

  assert.equal(payload.amount, '1000');
  assert.equal(payload.tax_amount, '0');
  assert.equal(payload.product_service_charge, '0');
  assert.equal(payload.product_delivery_charge, '100');
  assert.equal(payload.total_amount, '1100');
  assert.equal(payload.product_code, 'EPAYTEST');
  assert.equal(payload.signed_field_names, 'total_amount,transaction_uuid,product_code');

  const expectedSig = await generateEsewaSignature(
    'total_amount=1100,transaction_uuid=11111111-2222-3333-4444-555555555555,product_code=EPAYTEST',
    TEST_SECRET
  );
  assert.equal(payload.signature, expectedSig);
});

test('decodeAndVerifyEsewaResponse verifies valid COMPLETE callback and rejects tampering', async () => {
  const body = {
    transaction_code: '000AWEO',
    status: 'COMPLETE',
    total_amount: '1100.0',
    transaction_uuid: '11111111-2222-3333-4444-555555555555',
    product_code: 'EPAYTEST',
    signed_field_names: 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names',
  };
  const message =
    'transaction_code=000AWEO,status=COMPLETE,total_amount=1100.0,transaction_uuid=11111111-2222-3333-4444-555555555555,product_code=EPAYTEST,signed_field_names=transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names';
  const signature = await generateEsewaSignature(message, TEST_SECRET);
  const encoded = Buffer.from(JSON.stringify({ ...body, signature }), 'utf8').toString('base64');

  const ok = await decodeAndVerifyEsewaResponse(encoded, TEST_SECRET);
  assert.equal(ok.valid, true);
  assert.equal(ok.complete, true);
  assert.equal(ok.data?.transaction_code, '000AWEO');

  const tampered = Buffer.from(
    JSON.stringify({ ...body, total_amount: '1.0', signature }),
    'utf8'
  ).toString('base64');
  const bad = await decodeAndVerifyEsewaResponse(tampered, TEST_SECRET);
  assert.equal(bad.valid, false);
});

test('transaction uuid round-trips order UUID cleanly on retries', () => {
  const orderId = '11111111-2222-3333-4444-555555555555';
  assert.equal(createEsewaTransactionUuid(orderId, false), orderId);
  const retryUuid = createEsewaTransactionUuid(orderId, true);
  assert.ok(retryUuid.startsWith(`${orderId}-`));
  assert.equal(extractOrderIdFromTransactionUuid(retryUuid), orderId);
});
