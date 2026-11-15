import { getSiteSettings } from '#lib/server/site.ts';
import type { PageServerLoad } from './$types';

/** Public: anyone can read how data is handled, also before signing up. */
export const load: PageServerLoad = () => ({ operator: getSiteSettings().operator });
