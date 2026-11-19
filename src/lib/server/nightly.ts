/**
 * Night-time housekeeping, run once a night between 03:00 and 06:00 local time (TZ):
 * refreshing tracked prices, clearing old names from unclaimed imported reservations,
 * deleting accounts that have been inactive for longer than the retention period, and
 * forgetting password links that have run out.
 */
import { eq } from 'drizzle-orm';
import { importedNamesCutoff } from '#lib/retention.ts';
import { purgeInactiveAccounts } from './accounts';
import { purgeExpiredResets } from './admin';
import { db } from './db';
import { siteSetting } from './db/schema';
import { refreshPrices } from './prices';
import { scrubImportedNames } from './reservations';
import { scrapeProduct } from './scrape';

const LAST_RUN = 'nightly_ran_on';
const RUN_FROM_HOUR = 3;
const RUN_UNTIL_HOUR = 6;

function localDay(d: Date) {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Everything the night does. Each part runs even if another one fails. */
export async function runNightly(now = new Date(), scrape: Parameters<typeof refreshPrices>[0] = scrapeProduct) {
	const safely = async <T>(name: string, fn: () => T | Promise<T>) => {
		try {
			return await fn();
		} catch (e) {
			console.error(`nightly ${name} failed`, e);
			return null;
		}
	};
	return {
		accountsDeleted: await safely('account clean-up', () => purgeInactiveAccounts(now)),
		importedNamesCleared: await safely('imported names', () => scrubImportedNames(importedNamesCutoff(now))),
		prices: await safely('prices', () => refreshPrices(scrape, now)),
		resetLinksExpired: await safely('password links', () => purgeExpiredResets(now))
	};
}

/** Runs the night's jobs if they're due. Safe to call often. */
export async function maybeRunNightly(now = new Date(), scrape?: Parameters<typeof refreshPrices>[0]) {
	if (now.getHours() < RUN_FROM_HOUR || now.getHours() >= RUN_UNTIL_HOUR) return null;
	const today = localDay(now);
	const last = db.select().from(siteSetting).where(eq(siteSetting.key, LAST_RUN)).get()?.value;
	if (last === today) return null;
	// Claimed before running, so a restart mid-run doesn't start a second pass the same night.
	db.insert(siteSetting)
		.values({ key: LAST_RUN, value: today })
		.onConflictDoUpdate({ target: siteSetting.key, set: { value: today } })
		.run();
	return runNightly(now, scrape);
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Started once from hooks.server.ts. Wakes every 15 minutes to see whether tonight's run is due. */
export function startNightlyJobs() {
	if (timer) return;
	const tick = () =>
		maybeRunNightly()
			.then((r) => {
				if (!r) return;
				const p = r.prices;
				console.log(
					`nightly: ${r.accountsDeleted ?? '?'} inactive accounts deleted, ${r.importedNamesCleared ?? '?'} imported names cleared` +
						(p ? `, prices ${p.checked} checked / ${p.changed} changed / ${p.rejected} odd readings ignored` : '')
				);
			})
			.catch((e) => console.error('nightly jobs failed', e));
	timer = setInterval(tick, 15 * 60 * 1000);
	timer.unref?.();
	void tick();
}
