import { decodeHtml, extractProduct, type ProductInfo } from './extract';
import { FetchError, guardedFetch } from './fetch';

export type { ProductInfo };
export { FetchError };

export async function scrapeProduct(url: string): Promise<ProductInfo & { url: string }> {
	const res = await guardedFetch(url);
	if (/^image\//.test(res.contentType)) {
		return {
			url: res.url,
			title: null,
			shortTitle: null,
			description: null,
			images: [res.url],
			priceMin: null,
			priceMax: null,
			currency: null,
			siteName: new URL(res.url).hostname
		};
	}
	const html = decodeHtml(res.body, res.contentType);
	return { url: res.url, ...extractProduct(html, res.url) };
}
