import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => value || undefined;

export const variables = defineEnvVars({
	DATA_DIR: {
		description: 'Directory holding the SQLite database and uploaded images. Defaults to `./data`.',
		schema: (value) => value || './data'
	},
	DATABASE_URL: {
		description: 'Path to the SQLite database file. Defaults to `$DATA_DIR/wishlist.db`.',
		schema: optional
	},
	ORIGIN: {
		description: 'The public origin (base URL) of the app, e.g. `https://wishlist.example.com`.'
	},
	DEFAULT_LANGUAGE: {
		description: 'Language for visitors who have not picked one: `en` (default) or `nb` (Norwegian).',
		schema: (value) => (value === 'nb' ? 'nb' : 'en')
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret used to sign sessions. Generate with `openssl rand -base64 32`. See [Better Auth installation](https://www.better-auth.com/docs/installation).'
	}
});
