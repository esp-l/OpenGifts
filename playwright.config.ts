import { defineConfig } from '@playwright/test';

const env = 'DATA_DIR=.e2e-data ORIGIN=http://localhost:4173 BETTER_AUTH_SECRET=e2e-only-secret-not-for-production PORT=4173 PROTOCOL_HEADER=x-forwarded-proto DEFAULT_LANGUAGE=nb';

export default defineConfig({
	webServer: {
		command: `rm -rf .e2e-data && pnpm build && ${env} node build`,
		port: 4173,
		reuseExistingServer: false,
		timeout: 180_000
	},
	use: {
		baseURL: 'http://localhost:4173',
		locale: 'nb-NO',
		// Plain-http test server; in production the reverse proxy terminates TLS.
		extraHTTPHeaders: { 'x-forwarded-proto': 'http' }
	},
	testMatch: '**/*.e2e.{ts,js}',
	workers: 1
});
