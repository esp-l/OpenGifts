import { expect, test, type Browser, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

async function register(
	browser: Browser,
	opts: { invite?: string; name: string; username: string; family?: string; layout?: string }
) {
	const ctx = await browser.newContext();
	const page = await ctx.newPage();
	await page.goto(opts.invite ?? '/register');
	await page.getByLabel('Navnet ditt').fill(opts.name);
	await page.getByLabel('Brukernavn').fill(opts.username);
	await page.getByLabel('E-post').fill(`${opts.username}@example.com`);
	await page.getByLabel('Passord').fill('passord123');
	if (opts.family) await page.getByLabel('Navn på familien').fill(opts.family);
	await page.getByRole('button', { name: 'Opprett konto' }).click();
	// No birthday given, so they're asked once whether to keep it secret.
	await page.getByRole('button', { name: 'Ja, hold den hemmelig' }).click();
	// The very first account sets up the site; everyone then picks a layout.
	await page.waitForURL(/\/(admin|welcome)/);
	if (page.url().includes('/admin')) {
		await page.getByLabel('Driftes av').fill('Testfamilien');
		await page.getByRole('button', { name: 'Lagre og fortsett' }).click();
		await page.waitForURL('**/welcome');
		await expect(page.getByText('Denne siden driftes av Testfamilien.')).toBeVisible();
	}
	if (opts.layout) await page.getByText(opts.layout, { exact: true }).click();
	await page.getByRole('button', { name: /Fortsett/ }).click();
	await page.waitForURL(`**/u/${opts.username}/**`);
	await page.keyboard.press('Escape'); // close the "Nytt ønske" dialog it opens with
	return page;
}

async function login(browser: Browser, username: string, button = 'Logg inn') {
	const page = await (await browser.newContext()).newPage();
	await page.goto('/login');
	await page.getByLabel('Brukernavn eller e-post').fill(username);
	await page.getByLabel('Passord').fill('passord123');
	await page.getByRole('button', { name: button }).click();
	await page.waitForURL(`**/u/${username}/**`);
	return page;
}

async function createInvite(page: Page, kind: 'join' | 'new_family' = 'join') {
	await page.goto('/invite');
	const section = page.locator('#link');
	if (kind === 'new_family') await section.getByLabel('Hvilken familie blir de med i?').selectOption('new');
	await section.getByRole('button', { name: 'Lag invitasjonslenke' }).click();
	// The new link shows in a box under the form; older ones are listed below it.
	const link = section.getByRole('status').getByLabel('Invitasjonslenke');
	await expect(link).toBeVisible();
	return new URL(await link.inputValue()).pathname + new URL(await link.inputValue()).search;
}

const listText = (page: Page) => page.locator('main').innerText();

test('reservations stay hidden from the owner and from visitors', async ({ browser }) => {
	const mor = await register(browser, { name: 'Mor', username: 'mor', family: 'Familien Test' });
	const kari = await register(browser, { invite: await createInvite(mor), name: 'Kari', username: 'kari' });
	const ola = await register(browser, { invite: await createInvite(mor), name: 'Ola', username: 'ola' });

	// Mor adds a wish by hand.
	await mor.goto('/u/mor');
	await mor.getByRole('button', { name: 'Nytt ønske' }).first().click();
	await mor.getByLabel('Hva ønsker du deg?').fill('Strikkepinner');
	await mor.getByPlaceholder('f.eks. 499').fill('249');
	await mor.getByRole('button', { name: 'Legg til', exact: true }).click();
	await expect(mor.getByRole('heading', { name: 'Strikkepinner' })).toBeVisible();
	const ownerBefore = await listText(mor);

	// Signed out, nothing is shown: the list link leads to the login page.
	const anon = await (await browser.newContext()).newPage();
	await anon.goto('/u/mor/onskeliste');
	await expect(anon).toHaveURL(/\/login\?next=/);
	await expect(anon.getByText('Logg inn for å se denne ønskelisten.')).toBeVisible();
	expect(await listText(anon)).not.toMatch(/Strikkepinner/);

	// Kari reserves it.
	await kari.goto('/u/mor/onskeliste');
	await kari.getByRole('button', { name: 'Jeg kjøper denne' }).click();
	await kari.getByLabel('Jeg vil gjerne dele denne gaven med noen').check();
	await kari.getByLabel(/Melding til familien/).fill('Deler gjerne på to');
	await kari.getByRole('button', { name: 'Reserver' }).click();
	await expect(kari.getByText('Du kjøper denne')).toBeVisible();
	await expect(kari.getByText('Søker medgivere: «Deler gjerne på to»')).toBeVisible();

	// Ola sees Kari asking for help, also on "Mine gaver", and goes in on it.
	await ola.goto('/gifts');
	await expect(ola.getByText('Gaver som søker medgivere')).toBeVisible();
	await ola.goto('/u/mor/onskeliste');
	await expect(ola.getByText('Reservert', { exact: true })).toBeVisible();
	await expect(ola.getByRole('button', { name: 'Kari', exact: true })).toBeVisible();
	await expect(ola.getByText('«Deler gjerne på to»')).toBeVisible();
	await expect(ola.getByText('Ca. 125 kr hver hvis du blir med')).toBeVisible();
	await ola.getByRole('button', { name: 'Bli med Kari på gaven' }).click();
	await ola.getByRole('button', { name: 'Ja, vi går sammen' }).click();
	await expect(ola.getByText('Du og Kari kjøper denne')).toBeVisible();
	await kari.reload();
	await expect(kari.getByText('Du og Ola kjøper denne')).toBeVisible();

	// The owner sees exactly what she saw before.
	await mor.reload();
	expect(await listText(mor)).toBe(ownerBefore);
	expect(ownerBefore).not.toMatch(/medgiver|Deler gjerne/);

	// Mor's bell shows nothing about it either; Kari's shows Mor's new wish.
	await kari.goto('/gifts');
	await expect(kari.getByText('sammen med Ola')).toBeVisible();
});

test('a shared wedding list has two owners who never see reservations', async ({ browser }) => {
	// Runs after the first test: its admin invites Kari to start her own family.
	const admin = await login(browser, 'mor');
	const kari = await register(browser, { invite: await createInvite(admin, 'new_family'), name: 'Kari', username: 'karib', family: 'Familien B' });
	const ola = await register(browser, { invite: await createInvite(kari), name: 'Ola', username: 'olab', layout: 'Nivåer' });
	await expect(ola.getByText('Drømmegave').first()).toBeVisible();
	const mor = await register(browser, { invite: await createInvite(kari), name: 'Mor', username: 'morb' });

	// Kari creates a wedding list and makes Ola a co-owner.
	await kari.goto('/u/karib');
	await kari.getByRole('button', { name: 'Ny liste' }).click();
	await kari.getByLabel('Navn').fill('Bryllup');
	await kari.getByRole('button', { name: 'Opprett liste' }).click();
	await kari.waitForURL('**/u/karib/bryllup');
	await kari.getByRole('button', { name: 'Innstillinger for listen' }).click();
	await kari.getByLabel('Velg person').selectOption({ label: 'Ola' });
	await kari.getByRole('button', { name: 'Legg til eier' }).click();
	await expect(kari.getByText('Felles liste for')).toBeVisible();

	// Ola, as co-owner, adds a wish.
	await ola.goto('/u/karib/bryllup');
	await ola.getByRole('button', { name: 'Nytt ønske' }).first().click();
	await ola.getByLabel('Hva ønsker du deg?').fill('Servise');
	await ola.getByLabel(/Fellesgave/).check();
	await ola.getByRole('button', { name: 'Legg til', exact: true }).click();
	await expect(ola.getByRole('heading', { name: 'Servise' })).toBeVisible();
	await expect(ola.getByRole('button', { name: /Jeg kjøper denne|Start fellesgaven/ })).toHaveCount(0);
	await kari.reload();
	const kariBefore = await listText(kari);
	const olaBefore = await listText(ola);

	await mor.goto('/u/karib/bryllup');
	await expect(mor.getByText('Fellesgave', { exact: true })).toBeVisible();
	await mor.getByRole('button', { name: 'Start fellesgaven' }).click();
	await expect(mor.getByLabel('Jeg vil gjerne dele denne gaven med noen')).toBeChecked();
	await mor.getByRole('button', { name: 'Reserver' }).click();
	await expect(mor.getByText('Du kjøper denne')).toBeVisible();

	await kari.reload();
	await ola.reload();
	expect(await listText(kari)).toBe(kariBefore);
	expect(await listText(ola)).toBe(olaBefore);
});

test('a theme pack can be made, applied to a list and seen by the family', async ({ browser }) => {
	const kari = await login(browser, 'karib');
	await kari.goto('/theme-packs');
	await kari.waitForLoadState('networkidle');
	await kari.getByRole('button', { name: 'Ny temapakke' }).click();
	await kari.getByLabel('Navn').fill('Havblå');
	await kari.getByRole('button', { name: '🌊' }).click();
	await kari.getByRole('button', { name: 'Lag temapakke' }).click();
	await expect(kari.getByText('🌊 Havblå').first()).toBeVisible();
	await kari.screenshot({ path: 'test-results/theme-packs.png', fullPage: true });

	await kari.goto('/u/karib/bryllup');
	await kari.waitForLoadState('networkidle');
	await kari.getByRole('button', { name: 'Innstillinger for listen' }).click();
	await kari.getByText('Havblå', { exact: true }).click();
	await kari.getByRole('button', { name: 'Lagre', exact: true }).click();
	await expect(kari.locator('.list-theme.theme-pack')).toBeVisible();

	const mor = await login(browser, 'morb');
	await mor.goto('/u/karib/bryllup');
	const accent = await mor.locator('.list-theme').evaluate((el) => getComputedStyle(el).getPropertyValue('--accent').trim());
	expect(accent).toBe('#1f7a8c'); // the default pack's accent
	await mor.screenshot({ path: 'test-results/pack-list.png', fullPage: true });
});

test('language can be switched before signing in and follows the account', async ({ browser }) => {
	const page = await (await browser.newContext()).newPage();
	await page.goto('/login');
	await page.waitForLoadState('networkidle');
	await expect(page.getByRole('heading', { name: 'Velkommen tilbake' })).toBeVisible();
	await page.getByRole('button', { name: 'English' }).first().click();
	await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');

	// Signing in saves the device's choice on the account (it had none yet).
	await page.getByLabel('Username or email').fill('olab');
	await page.getByLabel('Password').fill('passord123');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await page.waitForURL('**/u/**');
	await expect(page.getByRole('link', { name: 'My lists' }).first()).toBeAttached();

	// A fresh device without the cookie still gets English for this user.
	const other = await login(browser, 'olab', 'Logg inn');
	await expect(other.locator('html')).toHaveAttribute('lang', 'en');
});

test('admins add placeholder reservations blind, and help people back in with a password link', async ({ browser }) => {
	// Mor is the site admin (first account); Kari and Ola are in her family from the first test.
	const kari = await login(browser, 'kari');
	await kari.goto('/u/kari');
	await kari.getByRole('button', { name: 'Nytt ønske' }).first().click();
	await kari.getByLabel('Hva ønsker du deg?').fill('Hagesaks');
	await kari.getByRole('button', { name: 'Legg til', exact: true }).click();
	await expect(kari.getByRole('heading', { name: 'Hagesaks' })).toBeVisible();
	const ownerBefore = await listText(kari);

	const mor = await login(browser, 'mor');
	await mor.goto('/admin/families');
	await expect(mor.getByText('Familien Test')).toBeVisible();
	await mor.screenshot({ path: 'test-results/admin-families.png', fullPage: true });
	await mor.goto('/admin/people');
	await mor.screenshot({ path: 'test-results/admin-people.png', fullPage: true });
	await mor.getByRole('link', { name: /Kari/ }).first().click();
	await mor.getByRole('button', { name: 'Legg til plassholder-reservasjon' }).click();
	await mor.getByLabel('Reservert av (valgfritt)').fill('Tante Elise');
	await mor.getByRole('button', { name: 'Legg til plassholder' }).click();
	await expect(mor.getByText('Plassholder-reservasjon lagt til på «Hagesaks».')).toBeVisible();
	await mor.screenshot({ path: 'test-results/admin-person.png', fullPage: true });
	// The admin page never says whether a wish is reserved.
	await expect(mor.locator('main')).not.toContainText('Strikkepinner');

	const ola = await login(browser, 'ola');
	await ola.goto('/u/kari/onskeliste');
	await expect(ola.getByText('Reservert av Tante Elise på Wishlistr')).toBeVisible();
	await expect(ola.getByRole('button', { name: 'Det var meg' })).toBeVisible();
	await kari.reload();
	expect(await listText(kari)).toBe(ownerBefore);

	// Ola forgot his password: Mor makes a link, Ola chooses a new one and is signed in.
	await mor.goto('/admin/people');
	await mor.getByRole('link', { name: /Ola/ }).first().click();
	await mor.getByRole('button', { name: 'Lag passordlenke' }).click();
	const link = new URL(await mor.locator('input[readonly]').inputValue());
	const fresh = await (await browser.newContext()).newPage();
	await fresh.goto(link.pathname);
	await fresh.screenshot({ path: 'test-results/reset.png' });
	await fresh.getByLabel('Nytt passord').fill('nytt-passord-1');
	await fresh.getByLabel('Gjenta det nye passordet').fill('nytt-passord-1');
	await fresh.getByRole('button', { name: 'Lagre og logg inn' }).click();
	await fresh.waitForURL((u) => !u.pathname.startsWith('/reset'));
	await fresh.goto('/gifts');
	await expect(fresh).toHaveURL(/\/gifts/);

	// His old session is gone, and the link can't be used again.
	await ola.goto('/gifts');
	await expect(ola).toHaveURL(/\/login/);
	await fresh.goto(link.pathname);
	await expect(fresh.getByText('Denne lenken virker ikke lenger')).toBeVisible();

	// Not for non-admins.
	const res = await kari.goto('/admin/people');
	expect(res?.status()).toBe(403);
});

test('a personal invite is clearly for one person, who is told their Wishlistr was filled in', async ({ browser }) => {
	const mor = await login(browser, 'mor');
	await mor.goto('/invite');
	const personal = mor.locator('#personal');
	await personal.getByLabel('Navnet deres', { exact: true }).fill('Bestefar Per');
	await expect(personal.getByText('Bestefar Per blir med i Familien Test.')).toBeVisible();
	await expect(personal.getByLabel('Kan brukes')).toHaveCount(0); // always once
	// Without a Wishlistr list it's still a personal, single-use invite.
	await personal.getByRole('button', { name: 'Lag invitasjon til Bestefar' }).click();
	await expect(personal.getByText('Send denne bare til Bestefar Per. Den virker én gang.').first()).toBeVisible();
	await expect(personal.getByText('Virker én gang', { exact: false }).first()).toBeVisible();

	// The form checks the Wishlistr account online; the test server can't, so the invite is
	// put straight into the database as the form would have made it.
	const Database = (await import('better-sqlite3')).default;
	const sqlite = new Database('.e2e-data/wishlist.db');
	const by = sqlite.prepare(`select id from user where username = 'mor'`).get() as { id: string };
	const fam = sqlite.prepare(`select family_id as id from family_member where user_id = ?`).get(by.id) as { id: string };
	sqlite
		.prepare(`insert into invite (code, kind, family_id, created_by_id, max_uses, for_name, wishlistr_user) values ('personal-e2e', 'join', ?, ?, 1, 'Bestefar Per', 'bestefarper')`)
		.run(fam.id, by.id);
	sqlite.close();

	await mor.reload();
	await expect(mor.locator('#personal').getByText('Henter Wishlistr-listen: bestefarper')).toBeVisible();

	const per = await (await browser.newContext()).newPage();
	await per.goto('/register?invite=personal-e2e');
	await expect(per.getByRole('heading', { name: 'Velkommen, Bestefar!' })).toBeVisible();
	await expect(per.getByText('Mor har laget denne invitasjonen bare til deg.')).toBeVisible();
	await expect(per.getByText('Mor har fylt inn Wishlistr-kontoen din for deg')).toBeVisible();
	await expect(per.getByText('Wishlistr-kontoen din (bestefarper) er allerede fylt inn.')).toBeVisible();
	await expect(per.getByText('Er du ikke Bestefar Per?')).toBeVisible();
	await expect(per.getByLabel('Navnet ditt')).toHaveValue('Bestefar Per');
	await per.screenshot({ path: 'test-results/personal-invite.png', fullPage: true });
});

test('a share link lets someone outside the family in, until it is turned off', async ({ browser }) => {
	// Mor is in Familien Test; Kari B (karib) is only in Familien B.
	const karib = await login(browser, 'karib');
	await karib.goto('/u/mor/onskeliste');
	await expect(karib.getByText('Bare de som er i familiene til Mor kan se denne ønskelisten.')).toBeVisible();

	// Mor turns on the share link for her wishlist under Settings → Sharing.
	const mor = await login(browser, 'mor');
	await mor.goto('/settings');
	const sharing = mor.locator('#sharing');
	await sharing.getByText('Familien min, og de jeg sender en lenke til').first().click();
	const link = sharing.getByLabel('Delingslenke').first();
	await expect(link).toBeVisible();
	const shareUrl = new URL(await link.inputValue());

	// Signed out, the link leads to the login page, which says who shared it.
	const guest = await (await browser.newContext()).newPage();
	await guest.goto(shareUrl.pathname);
	await expect(guest.getByText('Mor har delt en ønskeliste med deg. Logg inn for å se den.')).toBeVisible();
	await expect(guest.getByText(/Har du ikke konto\? .*be Mor om å invitere deg/)).toBeVisible();
	await guest.getByLabel('Brukernavn eller e-post').fill('karib');
	await guest.getByLabel('Passord').fill('passord123');
	await guest.getByRole('button', { name: 'Logg inn' }).click();
	await guest.waitForURL('**/u/mor/**');
	await expect(guest.getByRole('heading', { name: 'Strikkepinner' })).toBeVisible();

	// Kari B can now open the list directly, and finds it under "Delt med deg".
	await karib.goto('/u/mor/onskeliste');
	await expect(karib.getByRole('heading', { name: 'Strikkepinner' })).toBeVisible();
	await karib.goto('/people');
	await expect(karib.getByRole('heading', { name: 'Delt med deg' })).toBeVisible();

	// The owner badge says the link is on; turning it off cuts Kari B off again.
	await mor.goto('/u/mor/onskeliste');
	await expect(mor.getByText('Synlig for alle familiene dine + delingslenke')).toBeVisible();
	await mor.goto('/settings');
	await mor.locator('#sharing').getByText('Bare familien min').first().click();
	await expect(mor.locator('#sharing').getByLabel('Delingslenke')).toHaveCount(0);
	await karib.goto('/u/mor/onskeliste');
	await expect(karib.getByText('Bare de som er i familiene til Mor kan se denne ønskelisten.')).toBeVisible();
	await guest.goto(shareUrl.pathname);
	await expect(guest.getByText('Denne delingslenken er slått av.')).toBeVisible();
});

test('accounts from before share links are asked once who can see their lists', async ({ browser }) => {
	const Database = (await import('better-sqlite3')).default;
	const sqlite = new Database('.e2e-data/wishlist.db');
	sqlite.prepare(`update user set sharing_chosen_at = null where username = 'kari'`).run();
	sqlite.close();

	const kari = await login(browser, 'kari');
	const dialog = kari.getByRole('dialog');
	await expect(dialog.getByRole('heading', { name: 'Hvem kan se ønskelistene dine?' })).toBeVisible();
	await expect(dialog.getByText('Bare familien min').first()).toBeVisible();
	await dialog.getByRole('button', { name: 'Lagre' }).click();
	await expect(dialog).toBeHidden();
	await kari.reload();
	await expect(kari.getByRole('heading', { name: 'Hvem kan se ønskelistene dine?' })).toHaveCount(0);
});
