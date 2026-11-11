import { mkdirSync } from 'node:fs';
import { AppError } from '#lib/i18n/index.ts';
import { unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { DATA_DIR } from '$app/env/private';
import { newId } from './id';
import { guardedFetch } from './scrape/fetch';

export const UPLOAD_DIR = join(DATA_DIR, 'uploads');
mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

/** Normalises any image to a WebP file and returns its public path (`/uploads/<file>`). */
export async function saveImage(input: Buffer | Uint8Array, size = 800): Promise<string> {
	const out = await sharp(input, { failOn: 'error', animated: false })
		.rotate()
		.resize(size, size, { fit: 'inside', withoutEnlargement: true })
		.flatten({ background: '#ffffff' })
		.webp({ quality: 82 })
		.toBuffer();
	const name = `${newId(16)}.webp`;
	await writeFile(join(UPLOAD_DIR, name), out);
	return `/uploads/${name}`;
}

export async function saveImageFromFile(file: File, size?: number) {
	if (file.size > MAX_IMAGE_BYTES) throw new AppError('errors.imageTooLarge', { mb: 12 });
	return saveImage(Buffer.from(await file.arrayBuffer()), size);
}

export async function saveImageFromUrl(url: string, size?: number) {
	if (url.startsWith('data:')) {
		const m = /^data:image\/[\w.+-]+;base64,(.+)$/.exec(url);
		if (!m) throw new AppError('errors.unsupportedImage');
		return saveImage(Buffer.from(m[1], 'base64'), size);
	}
	const res = await guardedFetch(url, { maxBytes: MAX_IMAGE_BYTES, accept: 'image/avif,image/webp,image/*,*/*;q=0.8' });
	return saveImage(res.body, size);
}

export async function deleteImage(path: string | null | undefined) {
	if (!path?.startsWith('/uploads/')) return;
	const name = path.slice('/uploads/'.length);
	if (!/^[\w-]+\.webp$/.test(name)) return;
	await unlink(join(UPLOAD_DIR, name)).catch(() => {});
}
