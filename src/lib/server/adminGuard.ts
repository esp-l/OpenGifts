import { error, redirect } from '@sveltejs/kit';
import { msg } from './i18n';

/** For every admin load and action. Layout loads don't guard form actions, so each one calls this. */
export function requireAdmin(locals: App.Locals, next = '/admin') {
	if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(next)}`);
	if (!locals.user.isAdmin) error(403, msg('errors.adminsOnly'));
	return locals.user;
}
