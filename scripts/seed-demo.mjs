#!/usr/bin/env node
/**
 * Fills a database with a demo family so every feature has something to show.
 *
 *   node scripts/seed-demo.mjs                      # writes to ./demo-data (separate from your real data)
 *   node scripts/seed-demo.mjs --data-dir ./data --join <your-username>
 *   node scripts/seed-demo.mjs --lang nb             # Norwegian demo content
 *                                                   # adds the demo families to your real database and
 *                                                   # makes you a member so you can browse them
 *
 * Every demo user has the password "demo1234". Refuses to run twice on the same database.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { generateNKeysBetween } from 'fractional-indexing';
import { hashPassword } from 'better-auth/crypto';

// ---------- arguments ----------
const args = process.argv.slice(2);
const arg = (name) => {
	const i = args.indexOf(name);
	return i >= 0 ? args[i + 1] : undefined;
};
const dataDir = resolve(arg('--data-dir') ?? process.env.DEMO_DATA_DIR ?? './demo-data');
const joinUsername = arg('--join')?.normalize('NFC').toLowerCase();
const PASSWORD = 'demo1234';
/** Demo content language: English by default, `--lang nb` for Norwegian. */
const lang = arg('--lang') === 'nb' ? 'nb' : 'en';
const L = (en, nb) => (lang === 'nb' ? nb : en);

mkdirSync(join(dataDir, 'uploads'), { recursive: true });
const sqlite = new Database(join(dataDir, 'wishlist.db'));
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');
migrate(drizzle(sqlite), { migrationsFolder: resolve('drizzle') });

if (sqlite.prepare(`select 1 from user where email like '%@demo.gaver'`).get()) {
	console.error(`The demo family is already in ${dataDir}. Delete that folder to start over.`);
	process.exit(1);
}
const joiner = joinUsername ? sqlite.prepare('select id, name from user where username = ?').get(joinUsername) : null;
if (joinUsername && !joiner) {
	console.error(`No user called "${joinUsername}" in ${dataDir}`);
	process.exit(1);
}

// All or nothing: a failure halfway must not leave half a family behind.
sqlite.exec('BEGIN');
process.on('exit', () => {
	if (sqlite.open && sqlite.inTransaction) sqlite.exec('ROLLBACK');
});

// ---------- helpers ----------
const ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const id = (n = 12) => [...randomBytes(n)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const now = Date.now();
const DAY = 86_400_000;
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const inDays = (days) => iso(new Date(now + days * DAY));
/** A birthday `days` from today, for someone born in `year`. */
const birthdayIn = (days, year) => `${year}${inDays(days).slice(4)}`;
const kr = (n) => Math.round(n * 100);

const insert = (table, row) => {
	const cols = Object.keys(row);
	sqlite.prepare(`insert into ${table} (${cols.join(',')}) values (${cols.map(() => '?').join(',')})`).run(
		...cols.map((c) => (typeof row[c] === 'boolean' ? Number(row[c]) : row[c]))
	);
	return row;
};

// ---------- pictures (drawn, so no network or fonts needed) ----------
const PICTURES = {
	headphones: (c) => `<path d="M260 330a140 140 0 0 1 280 0" fill="none" stroke="${c}" stroke-width="28" stroke-linecap="round"/><rect x="226" y="310" width="70" height="120" rx="30" fill="${c}"/><rect x="504" y="310" width="70" height="120" rx="30" fill="${c}"/>`,
	book: (c) => `<rect x="270" y="170" width="250" height="300" rx="10" fill="${c}"/><rect x="290" y="190" width="210" height="260" rx="6" fill="#fff" opacity=".25"/><rect x="250" y="190" width="30" height="290" rx="6" fill="#000" opacity=".2"/>`,
	box: (c) => `<rect x="250" y="250" width="300" height="200" rx="12" fill="${c}"/><rect x="235" y="215" width="330" height="60" rx="10" fill="${c}"/><rect x="385" y="215" width="30" height="235" fill="#fff" opacity=".7"/><path d="M400 215c-40-70-110-60-90-15 15 30 90 15 90 15zm0 0c40-70 110-60 90-15-15 30-90 15-90 15z" fill="#fff" opacity=".7"/>`,
	mug: (c) => `<rect x="280" y="200" width="200" height="240" rx="24" fill="${c}"/><path d="M480 260h30a50 50 0 0 1 0 100h-30" fill="none" stroke="${c}" stroke-width="26"/><path d="M330 170c0-30 30-30 30-60M400 170c0-30 30-30 30-60" stroke="${c}" stroke-width="10" fill="none" opacity=".5" stroke-linecap="round"/>`,
	plant: (c) => `<path d="M310 380h180l-20 100H330z" fill="#b5653a"/><ellipse cx="400" cy="270" rx="40" ry="110" fill="${c}"/><ellipse cx="330" cy="300" rx="34" ry="90" fill="${c}" transform="rotate(-30 330 300)"/><ellipse cx="470" cy="300" rx="34" ry="90" fill="${c}" transform="rotate(30 470 300)"/>`,
	keyboard: (c) => `<rect x="170" y="240" width="460" height="170" rx="20" fill="${c}"/>${Array.from({ length: 24 }, (_, i) => `<rect x="${195 + (i % 12) * 36}" y="${265 + Math.floor(i / 12) * 44}" width="28" height="32" rx="5" fill="#fff" opacity=".55"/>`).join('')}<rect x="270" y="355" width="260" height="30" rx="6" fill="#fff" opacity=".55"/>`,
	bike: (c) => `<circle cx="280" cy="380" r="80" fill="none" stroke="${c}" stroke-width="16"/><circle cx="520" cy="380" r="80" fill="none" stroke="${c}" stroke-width="16"/><path d="M280 380l90-150h130l20 150M370 230l60 150h90M470 230l30-40h40" fill="none" stroke="${c}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/>`,
	lego: (c) => `<rect x="230" y="270" width="340" height="170" rx="12" fill="${c}"/>${[290, 370, 450, 530].map((x) => `<rect x="${x - 30}" y="230" width="60" height="48" rx="10" fill="${c}"/><ellipse cx="${x}" cy="232" rx="30" ry="10" fill="#fff" opacity=".35"/>`).join('')}`,
	camera: (c) => `<rect x="220" y="240" width="360" height="230" rx="26" fill="${c}"/><rect x="300" y="200" width="110" height="60" rx="12" fill="${c}"/><circle cx="400" cy="355" r="80" fill="#fff" opacity=".35"/><circle cx="400" cy="355" r="50" fill="#000" opacity=".35"/>`,
	plate: (c) => `<ellipse cx="400" cy="340" rx="200" ry="150" fill="#fff"/><ellipse cx="400" cy="340" rx="140" ry="100" fill="${c}" opacity=".25"/><rect x="170" y="210" width="16" height="270" rx="8" fill="#ccc"/><rect x="614" y="210" width="16" height="270" rx="8" fill="#ccc"/>`,
	ticket: (c) => `<path d="M200 240h400v60a40 40 0 0 0 0 80v60H200v-60a40 40 0 0 0 0-80z" fill="${c}"/><path d="M460 250v180" stroke="#fff" stroke-width="6" stroke-dasharray="14 12" opacity=".7"/>`
};

async function picture(kind, color, bg) {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/>${PICTURES[kind](color)}</svg>`;
	const name = `${id(16)}.webp`;
	writeFileSync(join(dataDir, 'uploads', name), await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer());
	return `/uploads/${name}`;
}

// ---------- people ----------
const passwordHash = await hashPassword(PASSWORD);
const people = {};
function person(key, name, opts = {}) {
	const userId = id();
	const username = (opts.username ?? key).normalize('NFC').toLowerCase();
	insert('user', {
		id: userId,
		name,
		email: `${username.replace(/[^a-z0-9]/g, 'x')}@demo.gaver`,
		email_verified: false,
		image: null,
		created_at: now - 40 * DAY,
		updated_at: now - 40 * DAY,
		username,
		display_username: opts.username ?? key,
		birthday: opts.birthday ?? null,
		location: opts.location ?? null,
		is_admin: false,
		invited_by_id: null,
		last_seen_updates_at: now - 6 * DAY,
		sharing_chosen_at: now - 40 * DAY,
		language: lang
	});
	insert('account', {
		id: id(),
		account_id: userId,
		provider_id: 'credential',
		user_id: userId,
		password: passwordHash,
		created_at: now - 40 * DAY,
		updated_at: now - 40 * DAY
	});
	return (people[key] = { id: userId, name, username });
}

person('kari', 'Kari Nordmann', { birthday: birthdayIn(9, 1972), location: 'Bergen' });
person('ola', 'Ola Nordmann', { birthday: birthdayIn(140, 1970), location: 'Bergen' });
person('ingrid', 'Ingrid Nordmann', { birthday: birthdayIn(75, 1998), location: 'Oslo' });
person('emil', 'Emil Nordmann', { birthday: '2016-02-29', location: 'Bergen' });
person('åshild', L('Aunt Åshild', 'Tante Åshild'), { username: 'Åshild', birthday: '1958-12-24', location: 'Voss' });
person('jonas', 'Jonas Berg', { birthday: birthdayIn(200, 1996), location: 'Oslo' });
person('per', 'Per Berg', { birthday: birthdayIn(30, 1965), location: 'Trondheim' });

// ---------- families ----------
function family(name, adminKey, memberKeys) {
	const familyId = id();
	insert('family', { id: familyId, name, created_at: now - 40 * DAY });
	insert('family_member', { family_id: familyId, user_id: people[adminKey].id, role: 'admin', created_at: now - 40 * DAY });
	memberKeys.forEach((k, i) =>
		insert('family_member', { family_id: familyId, user_id: people[k].id, role: 'member', created_at: now - (30 - i) * DAY })
	);
	return familyId;
}
const nordmann = family(L('The Nordmann family', 'Familien Nordmann'), 'kari', ['ola', 'ingrid', 'emil', 'åshild']);
// Jonas is engaged to Ingrid: he's in his own family and has just joined hers.
family(L('The Berg family', 'Familien Berg'), 'per', ['jonas']);
insert('family_member', { family_id: nordmann, user_id: people.jonas.id, role: 'member', created_at: now - 2 * DAY });
if (joiner) insert('family_member', { family_id: nordmann, user_id: joiner.id, role: 'member', created_at: now - DAY });
sqlite.prepare('update user set is_admin = 1 where id = ?').run(people.kari.id);
insert('invite', { code: id(12), kind: 'join', family_id: nordmann, created_by_id: people.kari.id, max_uses: 5, uses: 1, expires_at: now + 20 * DAY, created_at: now - 3 * DAY });

// ---------- lists ----------
function list(ownerKey, title, opts = {}) {
	const slug = title.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
	const row = insert('wishlist', {
		id: id(),
		owner_id: people[ownerKey].id,
		title,
		slug,
		description: opts.description ?? null,
		is_default: !!opts.isDefault,
		layout: opts.layout ?? 'grid',
		share_code: opts.shareCode ?? null,
		theme: opts.theme ?? 'enkel',
		event_date: opts.eventDate ?? null,
		position: opts.position ?? 0,
		created_at: now - 35 * DAY
	});
	const tiers = (opts.tiers ?? []).map((t, i) => insert('tier', { id: id(), wishlist_id: row.id, name: t[1], emoji: t[0], position: i }));
	return { ...row, tiers };
}

/** Items in display order. `t` = tier index, `ago` = days since it was added. */
async function items(l, defs) {
	const keys = generateNKeysBetween(null, null, defs.length);
	const out = [];
	for (const [i, d] of defs.entries()) {
		out.push(
			insert('item', {
				id: id(),
				wishlist_id: l.id,
				title: d.title,
				description: d.description ?? null,
				url: d.url ?? null,
				image_path: d.pic ? await picture(d.pic[0], d.pic[1], d.pic[2]) : null,
				price_min: d.price != null ? kr(d.price) : null,
				price_max: d.priceTo != null ? kr(d.priceTo) : null,
				currency: d.currency ?? 'NOK',
				kind: d.kind ?? 'product',
				quantity: d.quantity ?? 1,
				unlimited: !!d.unlimited,
				reservable: d.reservable ?? true,
				group_gift: !!d.groupGift,
				position: keys[i],
				tier_id: d.t != null ? l.tiers[d.t].id : null,
				tile_size: d.size ?? 'm',
				archived_at: d.archived ? now - DAY : null,
				created_at: now - (d.ago ?? 20) * DAY
			})
		);
	}
	return out;
}

function reserve(item, reserverKey, opts = {}) {
	const r = insert('reservation', {
		id: id(),
		item_id: item.id,
		reserver_id: people[reserverKey].id,
		quantity: opts.quantity ?? 1,
		visibility: opts.anonymous ? 'anonymous' : 'named',
		purchased_at: opts.purchased ? now - 2 * DAY : null,
		seeking_partners: !!opts.seeking,
		note: opts.note ?? null,
		created_at: now - (opts.ago ?? 5) * DAY
	});
	for (const k of opts.with ?? []) insert('reservation_partner', { reservation_id: r.id, user_id: people[k].id, created_at: now - 3 * DAY });
	return r;
}

const BG = {
	warm: ['#fde6d2', '#f8c9a8'],
	cool: ['#dbeaf2', '#b9d5e6'],
	green: ['#e3efdc', '#c4dcb5'],
	sand: ['#f4ead9', '#e5d3b3'],
	lilac: ['#ece4f4', '#d6c7ea'],
	grey: ['#eceef1', '#d6dae0']
};

// Kari: ranked, birthday theme. Mix of prices, a range, foreign currency, unlimited books, an experience.
const kariMain = list('kari', L('Wishlist', 'Ønskeliste'), {
	isDefault: true,
	layout: 'ranked',
	theme: 'bursdag',
	description: L('Birthday soon! The ones at the top I want the most.', 'Bursdag snart! Det øverste ønsker jeg meg mest.')
});
const [kHeadphones, kSpa, kBooks, kPlant, kMug, kCamera] = await items(kariMain, [
	{ title: L('Sony WH-1000XM6 headphones', 'Sony WH-1000XM6 hodetelefoner'), price: 4290, description: L('Black. Noise cancelling for flights.', 'Svart. Støydemping til flyturer.'), url: 'https://www.komplett.no/', pic: ['headphones', '#2b2b33', BG.cool], ago: 3 },
	{ title: L('Spa day at Solstrand', 'Spa-dag på Solstrand'), kind: 'experience', groupGift: true, price: 1500, priceTo: 2500, description: L('Ideally with someone!', 'Gjerne sammen med noen!'), url: 'https://www.solstrand.com/', pic: ['ticket', '#2f6f73', BG.green] },
	{ title: L('Good crime novels', 'Gode krimbøker'), unlimited: true, description: L('Jo Nesbø, Anne Holt, Jørn Lier Horst. Check my shelf first 😄', 'Jo Nesbø, Anne Holt, Jørn Lier Horst. Sjekk hylla mi først 😄'), pic: ['book', '#8c2f39', BG.sand] },
	{ title: L('Monstera in a big pot', 'Monstera i stor potte'), price: 499, pic: ['plant', '#3f7d3b', BG.green] },
	{ title: L('Figgjo coffee cups', 'Kaffekopper fra Figgjo'), quantity: 4, price: 289, description: L('Turi Design, blue. I would like four.', 'Turi Design, blå. Ønsker meg fire.'), pic: ['mug', '#335c99', BG.cool] },
	{ title: 'Fujifilm X100VI', price: 1599, currency: 'EUR', description: L('The dream. Don\'t expect this one!', 'Drømmen. Ikke forvent denne!'), url: 'https://www.fujifilm-x.com/', pic: ['camera', '#555', BG.grey], ago: 1 }
]);

// Ola: grid, plain. Not-reservable tips, a favour, quantity, an item he removed after someone reserved it.
const olaMain = list('ola', L('Wishlist', 'Ønskeliste'), { isDefault: true, layout: 'grid', theme: 'enkel' });
const [oKeyboard, oFavour, oSocks, oTips, oRemoved] = await items(olaMain, [
	{ title: 'Wooting 60HE v2', price: 2799, url: 'https://wooting.io/', pic: ['keyboard', '#26262c', BG.grey], description: 'ISO Nordic' },
	{ title: L('Help staining the deck', 'Hjelp til å beise terrassen'), kind: 'favour', description: L('A Saturday in May. Pizza is on me.', 'En lørdag i mai. Jeg spanderer pizza.') },
	{ title: L('Wool socks', 'Ullsokker'), quantity: 3, price: 199, description: L('Size 44–46, Devold if possible.', 'Str. 44–46, gjerne Devold.'), pic: ['box', '#7a5c3e', BG.sand] },
	{ title: L('Tips: books about fly fishing', 'Tips: bøker om fluefiske'), kind: 'other', reservable: false, description: L('Just ideas, nothing to reserve. Tell me what you\'d recommend!', 'Bare tips, ikke noe å reservere. Si gjerne ifra hva du anbefaler!') },
	{ title: L('Barbecue set', 'Grillsett'), price: 899, archived: true, pic: ['box', '#444', BG.grey] }
]);
// Ola's second list: a dated list for the new flat, with its share link turned on (/s/demo-new-flat).
const olaFlat = list('ola', L('New flat', 'Ny leilighet'), {
	layout: 'grid',
	shareCode: 'demo-new-flat',
	eventDate: inDays(45),
	description: L('We\'re moving! There\'ll be a housewarming too.', 'Vi flytter! Innflyttingsfest blir det også.'),
	position: 1
});
const [fPlates] = await items(olaFlat, [
	{ title: L('Dinner plates', 'Middagstallerkener'), quantity: 8, price: 149, pic: ['plate', '#c9a27a', BG.sand] },
	{ title: L('Plants for the living room', 'Potteplanter til stua'), unlimited: true, pic: ['plant', '#2f6a34', BG.green], ago: 2 }
]);

// Ingrid: pinboard with tile sizes, Christmas theme.
const ingridMain = list('ingrid', L('Wishlist', 'Ønskeliste'), { isDefault: true, layout: 'pinboard', theme: 'jul' });
const [iBike, iMug, iBook] = await items(ingridMain, [
	{ title: L('Road bike', 'Racersykkel'), price: 12000, groupGift: true, priceTo: 18000, size: 'l', pic: ['bike', '#c0392b', BG.warm], description: L('Second-hand is perfectly fine!', 'Brukt er helt fint!') },
	{ title: L('Travel mug', 'Termokopp'), price: 349, size: 's', pic: ['mug', '#2c3e50', BG.cool] },
	{ title: L('Knitting book: Summer knits', 'Strikkebok: Sommerstrikk'), price: 399, size: 'm', pic: ['book', '#d4a017', BG.sand], ago: 4 },
	{ title: L('Aurora concert', 'Konsert med Aurora'), kind: 'experience', size: 'm', pic: ['ticket', '#6c4ab6', BG.lilac] }
]);

// Ingrid + Jonas: shared wedding list, tiers, wedding theme, two families.
const wedding = list('ingrid', L('Wedding', 'Bryllup'), {
	layout: 'tiers',
	theme: 'bryllup',
	eventDate: inDays(220),
	description: L('We\'re getting married! What matters most is that you come. 💍', 'Vi gifter oss! Det viktigste er at dere kommer. 💍'),
	position: 1,
	tiers: [
		['🌟', L('Dream gift', 'Drømmegave')],
		['❤️', L('Would love', 'Ønsker oss veldig')],
		['👍', L('Nice to have', 'Hadde vært fint')]
	]
});
insert('wishlist_owner', { wishlist_id: wedding.id, user_id: people.jonas.id, created_at: now - 2 * DAY });
const [wSofa, wPlates, wTrip, wTowels] = await items(wedding, [
	{ title: L('Bolia sofa', 'Sofa fra Bolia'), price: 24990, groupGift: true, t: 0, pic: ['box', '#8e8e8e', BG.grey], description: L('Ideally as a group gift!', 'Gjerne som fellesgave!') },
	{ title: L('Tableware: Figgjo Flyt', 'Servise: Figgjo Flyt'), quantity: 12, price: 199, t: 1, pic: ['plate', '#9bb7c9', BG.cool] },
	{ title: L('Towards the honeymoon', 'Bidrag til bryllupsreisen'), kind: 'other', unlimited: true, t: 1, description: L('We\'re going to Japan!', 'Vi drar til Japan!'), pic: ['ticket', '#c0392b', BG.warm] },
	{ title: L('Towels', 'Håndklær'), quantity: 6, price: 249, t: 2, ago: 1 }
]);

// Emil (8): tiers, birthday theme, born on 29 February.
const emilMain = list('emil', L('Wishlist', 'Ønskeliste'), {
	isDefault: true,
	layout: 'tiers',
	theme: 'bursdag',
	tiers: [
		['🌟', L('Dream gift', 'Drømmegave')],
		['❤️', L('Would love', 'Ønsker meg veldig')],
		['👍', L('Nice to have', 'Hadde vært fint')],
		['🧦', L('Stocking stuffers', 'Småtteri')]
	]
});
const [eLego, eBike, eCandy] = await items(emilMain, [
	{ title: L('LEGO Technic excavator', 'LEGO Technic gravemaskin'), price: 1299, t: 0, pic: ['lego', '#f1c40f', BG.warm] },
	{ title: L('20" bike', 'Sykkel 20"'), price: 2999, priceTo: 3999, t: 0, pic: ['bike', '#2980b9', BG.cool] },
	{ title: L('Sweets', 'Smågodt'), unlimited: true, t: 3 },
	{ title: L('Pokémon cards', 'Pokémon-kort'), price: 99, quantity: 5, t: 2, pic: ['box', '#e67e22', BG.warm] }
]);

// Åshild: birthday on julaften. Grid, Christmas theme, plus a christening list.
const ashildMain = list('åshild', L('Wishlist', 'Ønskeliste'), { isDefault: true, theme: 'jul', description: L('Birthday and Christmas on the same day. One present is plenty! 🎄', 'Bursdag og jul på samme dag. Én gave holder! 🎄') });
const [aMug] = await items(ashildMain, [
	{ title: L('Coffee from Kaffebrenneriet', 'Kaffe fra Kaffebrenneriet'), price: 129, unlimited: true, pic: ['mug', '#6b3e26', BG.sand] },
	{ title: L('Bird box', 'Fuglekasse'), kind: 'product', price: 249, pic: ['box', '#7d5a3c', BG.green] }
]);
const christening = list('åshild', L('Christening for little Sofie', 'Dåp for lille Sofie'), {
	theme: 'dap',
	eventDate: inDays(60),
	description: L('I\'m collecting wishes for my grandchild.', 'Jeg samler ønsker for barnebarnet mitt.'),
	position: 1
});
await items(christening, [
	{ title: L('Engraved silver spoon', 'Sølvskje med gravering'), price: 1290, pic: ['box', '#9aa4ad', BG.grey] },
	{ title: L('Wool baby blanket', 'Babyteppe i ull'), price: 699, pic: ['box', '#e3c4d2', BG.lilac] }
]);

// Jonas and Per (Familien Berg) have small lists too.
const jonasMain = list('jonas', L('Wishlist', 'Ønskeliste'), { isDefault: true });
await items(jonasMain, [{ title: L('Touring skis', 'Turski'), price: 3500, pic: ['box', '#1f4e79', BG.cool] }]);
const perMain = list('per', L('Wishlist', 'Ønskeliste'), { isDefault: true });
await items(perMain, [{ title: L('Coffee grinder', 'Kaffekvern'), price: 1199, pic: ['mug', '#333', BG.grey] }]);

// ---------- reservations ----------
reserve(kHeadphones, 'ola', { with: ['ingrid'], purchased: true }); // shared gift, bought
reserve(kSpa, 'ingrid', { seeking: true, note: L('Happy to split three ways!', 'Deler gjerne på tre!') }); // asking for co-givers
reserve(kBooks, 'emil'); // unlimited: several people
reserve(kBooks, 'åshild', { anonymous: true });
reserve(kMug, 'åshild', { quantity: 2 }); // 2 of 4
reserve(oKeyboard, 'kari', { anonymous: true, seeking: true, note: L('Anyone want to chip in?', 'Noen som vil spleise?') }); // anonymous + seeking
reserve(oSocks, 'emil', { quantity: 1 });
reserve(oRemoved, 'ingrid'); // Ola removed it afterwards: shows on Ingrid's "Mine gaver"
reserve(fPlates, 'åshild', { quantity: 4 });
reserve(iBike, 'kari', { with: ['ola'], note: null }); // parents together
reserve(iBook, 'åshild', { purchased: true });
reserve(wSofa, 'per', { seeking: true, note: L('A group gift from the Berg side?', 'Fellesgave fra Berg-siden?') }); // from the groom's family
reserve(wPlates, 'kari', { quantity: 6 });
reserve(wTrip, 'ola');
reserve(eLego, 'ingrid', { with: ['jonas'] });
reserve(eCandy, 'kari');
reserve(aMug, 'emil');
reserve(eBike, 'ola');

sqlite.exec('COMMIT');
sqlite.close();
console.log(`Demo family added to ${dataDir}`);
console.log(`Log in as kari, ola, ingrid, emil, åshild, jonas or per. Password: ${PASSWORD}`);
if (joiner) console.log(`${joiner.name} is now a member of Familien Nordmann.`);
