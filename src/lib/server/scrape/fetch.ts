import { lookup } from 'node:dns/promises';
import { AppError } from '#lib/i18n/index.ts';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
for (const [net, prefix] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['224.0.0.0', 4],
	['240.0.0.0', 4]
] as const) {
	blocked.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
	['::', 128],
	['::1', 128],
	['fc00::', 7],
	['fe80::', 10],
	['ff00::', 8]
] as const) {
	blocked.addSubnet(net, prefix, 'ipv6');
}

export function isBlockedAddress(address: string): boolean {
	const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
	if (mapped) address = mapped[1];
	const family = isIP(address);
	if (family === 0) return true;
	return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

export class FetchError extends AppError {}

async function assertPublicUrl(raw: string): Promise<URL> {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw new FetchError('errors.invalidUrl');
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchError('errors.onlyHttp');
	if (url.username || url.password) throw new FetchError('errors.credentialsUrl');
	const host = url.hostname.replace(/^\[|\]$/g, '');
	const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
	if (addresses.length === 0) throw new FetchError('errors.hostNotFound');
	if (addresses.some((a) => isBlockedAddress(a.address))) throw new FetchError('errors.addressNotAllowed');
	return url;
}

export const BROWSER_HEADERS = {
	'User-Agent':
		'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
	'Accept-Language': 'nb-NO,nb;q=0.9,no;q=0.8,en;q=0.7'
};

export interface FetchResult {
	url: string;
	contentType: string;
	body: Buffer;
}

/**
 * fetch() for user-supplied URLs: refuses private/loopback addresses (checked on every
 * redirect hop), enforces a timeout and a response size cap.
 */
export async function guardedFetch(
	raw: string,
	{ maxBytes = 3 * 1024 * 1024, timeoutMs = 8000, accept = 'text/html,application/xhtml+xml,*/*;q=0.8' } = {}
): Promise<FetchResult> {
	const signal = AbortSignal.timeout(timeoutMs);
	let current = raw;
	for (let hop = 0; hop < 6; hop++) {
		const url = await assertPublicUrl(current);
		const res = await fetch(url, {
			redirect: 'manual',
			signal,
			headers: { ...BROWSER_HEADERS, Accept: accept }
		}).catch((e) => {
			throw new FetchError(e?.name === 'TimeoutError' ? 'errors.timeout' : 'errors.unreachable');
		});
		if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
			current = new URL(res.headers.get('location')!, url).toString();
			await res.body?.cancel();
			continue;
		}
		if (!res.ok) {
			await res.body?.cancel();
			throw res.status === 403 || res.status === 429 ? new FetchError('errors.blocked') : new FetchError('errors.httpStatus', { status: res.status });
		}
		const length = Number(res.headers.get('content-length'));
		if (length > maxBytes) throw new FetchError('errors.pageTooLarge');
		const chunks: Uint8Array[] = [];
		let total = 0;
		const reader = res.body!.getReader();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			if (total > maxBytes) {
				await reader.cancel();
				// For HTML the head is what matters; keep what we have.
				if (accept.startsWith('text/html')) break;
				throw new FetchError('errors.fileTooLarge');
			}
			chunks.push(value);
		}
		return {
			url: url.toString(),
			contentType: res.headers.get('content-type') ?? '',
			body: Buffer.concat(chunks)
		};
	}
	throw new FetchError('errors.tooManyRedirects');
}
