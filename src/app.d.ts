import type { SessionUser } from '#lib/server/auth.ts';
import type { Session } from 'better-auth';

declare global {
	namespace App {
		interface Locals {
			user?: SessionUser;
			session?: Session;
			/** UI language for this request: the user's choice, else the device cookie, else DEFAULT_LANGUAGE. */
			lang: import('#lib/i18n/index.ts').Lang;
		}
	}
}

export {};
