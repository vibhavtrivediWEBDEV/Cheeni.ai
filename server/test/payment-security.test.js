import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { verifyRazorpayWebhookSignature } from '../payment-security.js';

test('Razorpay webhook signatures require the exact raw request body', () => {
  const secret = 'webhook-test-secret';
  const rawBody = Buffer.from('{"event":"payment.failed","payload":{"payment":{"entity":{"id":"pay_test"}}}}');
  const signature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(verifyRazorpayWebhookSignature(rawBody, signature, secret), true);
  assert.equal(verifyRazorpayWebhookSignature(Buffer.from(`${rawBody.toString()} `), signature, secret), false);
  assert.equal(verifyRazorpayWebhookSignature(rawBody, 'not-a-signature', secret), false);
  assert.equal(verifyRazorpayWebhookSignature(rawBody, signature, ''), false);
});