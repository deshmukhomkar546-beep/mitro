import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addressSchema,
  deleteAccountSchema,
  feedbackSchema,
  getPasswordStrength,
  indianPhoneSchema,
  pincodeSchema,
  registerSchema,
} from '../src/shared/validation.ts';
import { createRateLimit } from '../server/rateLimit.ts';
import { verifyCsrfForCookieMutation } from '../server/auth.ts';
import type { Request, Response } from 'express';

test('validates Indian mobile numbers and PIN codes strictly', () => {
  assert.equal(indianPhoneSchema.safeParse('9876543210').success, true);
  assert.equal(indianPhoneSchema.safeParse('5876543210').success, false);
  assert.equal(indianPhoneSchema.safeParse('98765').success, false);

  assert.equal(pincodeSchema.safeParse('400001').success, true);
  assert.equal(pincodeSchema.safeParse('012345').success, false);
  assert.equal(pincodeSchema.safeParse('40001').success, false);
});

test('enforces password complexity and rejects unknown registration fields', () => {
  const weak = getPasswordStrength('abc');
  assert.equal(weak.score < 4, true);

  const strong = getPasswordStrength('Mitro2026');
  assert.equal(strong.score, 4);
  assert.equal(strong.label, 'Strong');

  const ok = registerSchema.safeParse({
    name: 'Aarav Shah',
    email: 'aarav@example.com',
    password: 'StrongPassword1',
    phone: '9876543210',
    acceptTerms: true,
  });
  assert.equal(ok.success, true);

  const withRoleInjection = registerSchema.safeParse({
    name: 'Aarav Shah',
    email: 'aarav@example.com',
    password: 'StrongPassword1',
    acceptTerms: true,
    role: 'admin',
  });
  assert.equal(withRoleInjection.success, false);
});

test('validates address, feedback screenshot limits, and DELETE confirmation', () => {
  assert.equal(
    addressSchema.safeParse({
      fullName: 'Meera Nair',
      phone: '9820123456',
      line1: '14 Bandra West',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400050',
      label: 'Home',
    }).success,
    true,
  );

  assert.equal(
    feedbackSchema.safeParse({
      rating: 5,
      category: 'Product',
      message: 'Lovely fabric drape and stitching.',
      screenshotDataUrl: 'data:text/html;base64,PHNjcmlwdD4=',
    }).success,
    false,
  );

  assert.equal(deleteAccountSchema.safeParse({ confirmation: 'delete' }).success, false);
  assert.equal(deleteAccountSchema.safeParse({ confirmation: 'DELETE' }).success, true);
});

test('verifies CSRF guard rejects untrusted cross-origin cookie mutations', () => {
  const untrustedReq = {
    method: 'POST',
    headers: {
      origin: 'https://evil.example',
      host: 'mitro.in',
    },
  } as unknown as Request;
  assert.equal(verifyCsrfForCookieMutation(untrustedReq), false);

  const trustedReq = {
    method: 'POST',
    headers: {
      origin: 'https://mitro.in',
      host: 'mitro.in',
    },
  } as unknown as Request;
  assert.equal(verifyCsrfForCookieMutation(trustedReq), true);
});

test('rate limiter returns 429 with retryAfter once threshold is exceeded', async () => {
  const limiter = createRateLimit({
    name: 'unit_test_rl',
    max: 2,
    windowSeconds: 60,
    keyGenerator: () => 'test-client',
  });

  const makeRes = () =>
    ({
      setHeader: () => {},
    }) as unknown as Response;

  const makeReq = () => ({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }) as unknown as Request;

  const results: (Error | undefined)[] = [];
  for (let i = 0; i < 3; i += 1) {
    await new Promise<void>((resolve) => {
      void limiter(makeReq(), makeRes(), (err?: unknown) => {
        results.push(err as Error | undefined);
        resolve();
      });
    });
  }

  assert.equal(results[0], undefined);
  assert.equal(results[1], undefined);
  assert.ok(results[2] instanceof Error);
  assert.match(results[2]!.message, /Too many attempts/i);
});
