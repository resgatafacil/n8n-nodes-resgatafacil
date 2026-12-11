import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';

import {
	computeSignature,
	isValidSignature,
	parseSignatureHeader,
} from '../nodes/shared/signature';

const secret = 'whsec_test_secret';
const previousSecret = 'whsec_previous_secret';
const now = 1_793_000_000;
const rawBody =
	'{"id":"evt_1","object":"event","type":"message.received","data":{"message":{"text":"Olá"}}}';

function sign(signingSecret: string, timestamp: number, body: string): string {
	return createHmac('sha256', signingSecret).update(`${timestamp}.${body}`).digest('hex');
}

describe('parseSignatureHeader', () => {
	it('reads the timestamp and every v1 signature', () => {
		expect(parseSignatureHeader('t=123, v1=aaa ,v1=bbb,v0=ccc')).toEqual({
			timestamp: 123,
			signatures: ['aaa', 'bbb'],
		});
	});

	it('ignores malformed parts', () => {
		expect(parseSignatureHeader('garbage,t=abc,v1=')).toEqual({ timestamp: null, signatures: [] });
	});
});

describe('computeSignature', () => {
	it('matches HMAC-SHA256 of timestamp, dot and raw body', () => {
		expect(computeSignature(secret, now, rawBody)).toBe(sign(secret, now, rawBody));
	});

	it('gives the same result for a Buffer body', () => {
		expect(computeSignature(secret, now, Buffer.from(rawBody))).toBe(sign(secret, now, rawBody));
	});
});

describe('isValidSignature', () => {
	const validHeader = `t=${now},v1=${sign(secret, now, rawBody)}`;

	it('accepts a correct signature', () => {
		expect(isValidSignature({ rawBody, header: validHeader, secret, nowSeconds: now })).toBe(true);
	});

	it('accepts a Buffer raw body', () => {
		expect(
			isValidSignature({
				rawBody: Buffer.from(rawBody),
				header: validHeader,
				secret,
				nowSeconds: now,
			}),
		).toBe(true);
	});

	it('rejects a body changed after signing', () => {
		expect(
			isValidSignature({
				rawBody: rawBody.replace('Olá', 'Oi'),
				header: validHeader,
				secret,
				nowSeconds: now,
			}),
		).toBe(false);
	});

	it('rejects a reformatted JSON body', () => {
		const reformatted = JSON.stringify(JSON.parse(rawBody), null, 2);
		expect(
			isValidSignature({ rawBody: reformatted, header: validHeader, secret, nowSeconds: now }),
		).toBe(false);
	});

	it('rejects the wrong secret', () => {
		expect(
			isValidSignature({ rawBody, header: validHeader, secret: 'whsec_other', nowSeconds: now }),
		).toBe(false);
	});

	it('accepts timestamps up to 300 seconds away in both directions', () => {
		expect(isValidSignature({ rawBody, header: validHeader, secret, nowSeconds: now + 300 })).toBe(
			true,
		);
		expect(isValidSignature({ rawBody, header: validHeader, secret, nowSeconds: now - 300 })).toBe(
			true,
		);
	});

	it('rejects timestamps more than 300 seconds away', () => {
		expect(isValidSignature({ rawBody, header: validHeader, secret, nowSeconds: now + 301 })).toBe(
			false,
		);
		expect(isValidSignature({ rawBody, header: validHeader, secret, nowSeconds: now - 301 })).toBe(
			false,
		);
	});

	it('accepts when any of several v1 signatures matches, in any position', () => {
		const oldSignature = sign(previousSecret, now, rawBody);
		const newSignature = sign(secret, now, rawBody);

		expect(
			isValidSignature({
				rawBody,
				header: `t=${now},v1=${oldSignature},v1=${newSignature}`,
				secret,
				nowSeconds: now,
			}),
		).toBe(true);
		expect(
			isValidSignature({
				rawBody,
				header: `t=${now},v1=${newSignature},v1=${oldSignature}`,
				secret,
				nowSeconds: now,
			}),
		).toBe(true);
	});

	it('rejects when no v1 signature matches', () => {
		expect(
			isValidSignature({
				rawBody,
				header: `t=${now},v1=${sign(previousSecret, now, rawBody)},v1=deadbeef`,
				secret,
				nowSeconds: now,
			}),
		).toBe(false);
	});

	it('rejects a signature computed with another timestamp', () => {
		expect(
			isValidSignature({
				rawBody,
				header: `t=${now},v1=${sign(secret, now - 1, rawBody)}`,
				secret,
				nowSeconds: now,
			}),
		).toBe(false);
	});

	it('rejects missing headers, missing timestamps and an empty secret', () => {
		expect(isValidSignature({ rawBody, header: undefined, secret, nowSeconds: now })).toBe(false);
		expect(isValidSignature({ rawBody, header: '', secret, nowSeconds: now })).toBe(false);
		expect(
			isValidSignature({
				rawBody,
				header: `v1=${sign(secret, now, rawBody)}`,
				secret,
				nowSeconds: now,
			}),
		).toBe(false);
		expect(isValidSignature({ rawBody, header: validHeader, secret: '', nowSeconds: now })).toBe(
			false,
		);
	});
});
