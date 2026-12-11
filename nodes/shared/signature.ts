import { createHmac, timingSafeEqual } from 'crypto';

export const SIGNATURE_TOLERANCE_SECONDS = 300;

export interface ParsedSignatureHeader {
	timestamp: number | null;
	signatures: string[];
}

export interface SignatureCheck {
	rawBody: Buffer | string;
	header: string | undefined;
	secret: string;
	nowSeconds?: number;
	toleranceSeconds?: number;
}

export function parseSignatureHeader(header: string): ParsedSignatureHeader {
	let timestamp: number | null = null;
	const signatures: string[] = [];

	for (const part of header.split(',')) {
		const separator = part.indexOf('=');

		if (separator === -1) {
			continue;
		}

		const key = part.slice(0, separator).trim();
		const value = part.slice(separator + 1).trim();

		if (key === 't' && /^\d+$/.test(value)) {
			timestamp = Number(value);
		}

		if (key === 'v1' && value !== '') {
			signatures.push(value);
		}
	}

	return { timestamp, signatures };
}

export function computeSignature(
	secret: string,
	timestamp: number,
	rawBody: Buffer | string,
): string {
	return createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
}

function sameSignature(expected: Buffer, received: string): boolean {
	const receivedBuffer = Buffer.from(received);

	return receivedBuffer.length === expected.length && timingSafeEqual(receivedBuffer, expected);
}

export function isValidSignature(check: SignatureCheck): boolean {
	if (check.header === undefined || check.header === '' || check.secret === '') {
		return false;
	}

	const { timestamp, signatures } = parseSignatureHeader(check.header);
	const nowSeconds = check.nowSeconds ?? Math.floor(Date.now() / 1000);
	const tolerance = check.toleranceSeconds ?? SIGNATURE_TOLERANCE_SECONDS;

	if (timestamp === null || Math.abs(nowSeconds - timestamp) > tolerance) {
		return false;
	}

	const expected = Buffer.from(computeSignature(check.secret, timestamp, check.rawBody));

	return signatures.some((signature) => sameSignature(expected, signature));
}
