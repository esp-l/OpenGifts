import * as cheerio from 'cheerio';
import { parseMachinePrice, parsePrice } from '#lib/price.ts';

export interface ProductInfo {
	title: string | null;
	shortTitle: string | null;
	description: string | null;
	images: string[];
	priceMin: number | null;
	priceMax: number | null;
	currency: string | null;
	siteName: string | null;
}

type Json = Record<string, unknown>;

const asArray = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function decodeEntities(text: string): string {
	return cheerio.load(`<p>${text}</p>`)('p').text();
}

function clean(text: string | null | undefined, max = 0): string | null {
	if (!text) return null;
	let s = decodeEntities(text.replace(/<[^>]*>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();
	if (!s) return null;
	if (max && s.length > max) s = s.slice(0, s.lastIndexOf(' ', max) > max * 0.6 ? s.lastIndexOf(' ', max) : max) + '…';
	return s;
}

function isType(node: Json, type: string): boolean {
	return asArray(node['@type'] as string | string[]).some((t) => typeof t === 'string' && t.toLowerCase() === type.toLowerCase());
}

/** Depth-first search of JSON-LD for the first node matching one of the types. */
function findNode(root: unknown, types: string[]): Json | null {
	const stack: unknown[] = [root];
	let guard = 0;
	while (stack.length && guard++ < 5000) {
		const node = stack.shift();
		if (Array.isArray(node)) {
			stack.push(...node);
			continue;
		}
		if (!node || typeof node !== 'object') continue;
		const obj = node as Json;
		if (types.some((t) => isType(obj, t))) return obj;
		for (const v of Object.values(obj)) if (v && typeof v === 'object') stack.push(v);
	}
	return null;
}

function imageUrls(v: unknown): string[] {
	return asArray(v as unknown[]).flatMap((i) => {
		if (typeof i === 'string') return [i];
		if (i && typeof i === 'object') {
			const o = i as Json;
			return [str(o.contentUrl) ?? str(o.url)].filter((x): x is string => !!x);
		}
		return [];
	});
}

function fromJsonLd($: cheerio.CheerioAPI): Partial<ProductInfo> {
	const blocks: unknown[] = [];
	$('script[type="application/ld+json"]').each((_, el) => {
		const raw = $(el).text().trim();
		if (!raw) return;
		try {
			blocks.push(JSON.parse(raw));
		} catch {
			try {
				blocks.push(JSON.parse(raw.replace(/,\s*([}\]])/g, '$1').replace(/[\u0000-\u001f]+/g, ' ')));
			} catch {
				/* ignore malformed block */
			}
		}
	});
	let product = findNode(blocks, ['Product', 'IndividualProduct', 'ProductModel']);
	if (!product) {
		const group = findNode(blocks, ['ProductGroup']);
		product = group ? (findNode(group.hasVariant, ['Product']) ?? group) : null;
	}
	if (!product) return {};

	const info: Partial<ProductInfo> = {
		title: str(product.name),
		description: str(product.description),
		images: imageUrls(product.image)
	};

	const offers = asArray(product.offers as Json | Json[]).flatMap((o) =>
		o && typeof o === 'object' && Array.isArray((o as Json).offers) ? asArray((o as Json).offers as Json[]) : [o]
	) as Json[];
	const prices: number[] = [];
	for (const offer of offers) {
		if (!offer || typeof offer !== 'object') continue;
		info.currency ??= str(offer.priceCurrency);
		const low = parseMachinePrice(offer.lowPrice);
		const high = parseMachinePrice(offer.highPrice);
		if (low != null) prices.push(low);
		if (high != null) prices.push(high);
		let price = parseMachinePrice(offer.price);
		if (price == null) {
			const spec = asArray(offer.priceSpecification as Json | Json[])[0];
			if (spec) {
				price = parseMachinePrice(spec.price);
				info.currency ??= str(spec.priceCurrency);
			}
		}
		if (price != null) prices.push(price);
	}
	const positive = prices.filter((p) => p > 0);
	if (positive.length) {
		info.priceMin = Math.min(...positive);
		const hi = Math.max(...positive);
		info.priceMax = hi !== info.priceMin ? hi : null;
	}
	return info;
}

function meta($: cheerio.CheerioAPI, ...keys: string[]): string | null {
	for (const key of keys) {
		const v = $(`meta[property="${key}"], meta[name="${key}"], meta[itemprop="${key}"]`).first().attr('content');
		if (v?.trim()) return v.trim();
	}
	return null;
}

function fromMeta($: cheerio.CheerioAPI): Partial<ProductInfo> {
	const amount = meta($, 'product:price:amount', 'og:price:amount', 'product:sale_price:amount', 'twitter:data1');
	const price = amount ? parseMachinePrice(amount) : null;
	return {
		title: meta($, 'og:title', 'twitter:title'),
		description: meta($, 'og:description', 'twitter:description', 'description'),
		images: [meta($, 'og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src')].filter(
			(x): x is string => !!x
		),
		priceMin: price && price > 0 ? price : null,
		currency: meta($, 'product:price:currency', 'og:price:currency', 'product:sale_price:currency'),
		siteName: meta($, 'og:site_name', 'application-name')
	};
}

const PRICE_SELECTORS = [
	'[itemprop="price"]',
	'[data-price]',
	'.a-price .a-offscreen',
	'#priceblock_ourprice',
	'[class*="product-price"]',
	'[class*="ProductPrice"]',
	'[data-testid*="price"]'
];

function fromMarkup($: cheerio.CheerioAPI): Partial<ProductInfo> {
	let price: number | null = null;
	for (const sel of PRICE_SELECTORS) {
		const el = $(sel).first();
		if (!el.length) continue;
		const raw = el.attr('content') ?? el.attr('data-price') ?? el.text();
		price = el.attr('content') ? parseMachinePrice(raw) : parsePrice(raw);
		if (price) break;
	}
	const images: string[] = [];
	const itempropImg = $('[itemprop="image"]').first();
	const src = itempropImg.attr('content') ?? itempropImg.attr('src') ?? itempropImg.attr('href');
	if (src) images.push(src);
	const linkImg = $('link[rel="image_src"]').attr('href');
	if (linkImg) images.push(linkImg);

	// Largest declared <img> as a last resort.
	let best: { src: string; area: number } | null = null;
	$('img').each((_, el) => {
		const img = $(el);
		const s = img.attr('src') ?? img.attr('data-src');
		if (!s || s.startsWith('data:') || /logo|icon|sprite|avatar|pixel|tracking/i.test(s)) return;
		const area = (Number(img.attr('width')) || 0) * (Number(img.attr('height')) || 0);
		if (area >= 150 * 150 && (!best || area > best.area)) best = { src: s, area };
	});
	if (best) images.push((best as { src: string }).src);

	return {
		title: clean($('[itemprop="name"]').first().text()) ?? clean($('h1').first().text()) ?? clean($('title').text()),
		images,
		priceMin: price && price > 0 ? price : null,
		currency: str($('[itemprop="priceCurrency"]').first().attr('content'))
	};
}

/** Strips "| Shop.no"-style prefixes/suffixes and trims to a card-friendly length. */
export function shortenTitle(title: string | null, siteName: string | null, host: string): string | null {
	if (!title) return null;
	const bareHost = host.replace(/^www\./, '').toLowerCase();
	const hostWord = bareHost.split('.')[0];
	const site = siteName?.toLowerCase().trim() ?? '';
	const isSite = (p: string) => {
		const l = p.toLowerCase().trim();
		const squashed = l.replace(/[\s.-]/g, '');
		return (
			(!!site && l === site) ||
			l === bareHost ||
			squashed === hostWord.replace(/-/g, '') ||
			/^(www\.)?[\wæøå-]+\.(no|com|se|dk|de|co\.uk|net|org|eu)$/.test(l)
		);
	};
	let parts = title
		.split(/\s+[|–—·•]\s+/)
		.map((p) => p.trim())
		.filter(Boolean);
	parts = parts.filter((p) => !isSite(p));
	let s = parts[0] ?? title;
	// "Product name - Shop" with a plain hyphen
	const dash = /^(.*\S)\s+-\s+([^-]+)$/.exec(s);
	if (dash && isSite(dash[2])) s = dash[1];
	s = s.replace(/^(kjøp|buy)\s+/i, '').replace(/\s+/g, ' ').trim();
	if (s.length > 60) {
		const cut = s.lastIndexOf(' ', 60);
		s = s.slice(0, cut > 30 ? cut : 60).replace(/[\s,;:\-–(]+$/, '');
	}
	return s;
}

function absolutise(src: string, base: string): string | null {
	try {
		const u = new URL(src.trim(), base);
		return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
	} catch {
		return null;
	}
}

export function extractProduct(html: string, pageUrl: string): ProductInfo {
	const $ = cheerio.load(html);
	const base = absolutise($('base[href]').attr('href') ?? '', pageUrl) ?? pageUrl;
	const ld = fromJsonLd($);
	const og = fromMeta($);
	const mk = fromMarkup($);

	const host = new URL(pageUrl).hostname;
	const siteName = clean(og.siteName) ?? host.replace(/^www\./, '');
	const title = clean(ld.title) ?? clean(og.title) ?? clean(mk.title);
	const images = [...new Set([...(ld.images ?? []), ...(og.images ?? []), ...(mk.images ?? [])])]
		.map((src) => absolutise(src, base))
		.filter((x): x is string => !!x)
		.slice(0, 6);

	const priceMin = ld.priceMin ?? og.priceMin ?? mk.priceMin ?? null;
	return {
		title,
		shortTitle: shortenTitle(title, siteName, host),
		description: clean(ld.description, 280) ?? clean(og.description, 280),
		images,
		priceMin,
		priceMax: ld.priceMin != null ? (ld.priceMax ?? null) : null,
		currency: (ld.currency ?? og.currency ?? mk.currency ?? null)?.toUpperCase() ?? null,
		siteName
	};
}

export function decodeHtml(body: Buffer, contentType: string): string {
	let charset = /charset=([\w-]+)/i.exec(contentType)?.[1];
	if (!charset) {
		const head = body.subarray(0, 2048).toString('latin1');
		charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
	}
	try {
		return new TextDecoder(charset ?? 'utf-8').decode(body);
	} catch {
		return new TextDecoder('utf-8').decode(body);
	}
}
