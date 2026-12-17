# OpenGifts

Self-hosted wishlists for families and friends, where gift reservations stay a surprise.

Everyone keeps their own wishlists, sees the lists of the people in their families and
reserves gifts. The owner of a list never sees what has been reserved. Everything needs a
login, sign-up is by invite only, and there is no tracking or ads. Available in English and
Norwegian.

## Features

- Wishes from a shop link: name, picture and price are filled in automatically.
- Reserve alone or together with others, and tick gifts off as bought under **My gifts**.
- People can be in several families; each list can be shown to all or some of them, or
  shared with a link.
- Countdowns to birthdays, Christmas Eve and list dates.
- Several layouts and themes, including your own theme packs.
- Import from Wishlistr.
- Admin dashboard, password links for people who are locked out, data export and account
  deletion.

## Built with

SvelteKit, SQLite (Drizzle ORM), better-auth and Tailwind CSS. Runs fine on a Raspberry Pi.

## Self-hosting with Docker

```sh
git clone https://github.com/esp-l/OpenGifts.git
cd OpenGifts
cp .env.example .env    # set ORIGIN and BETTER_AUTH_SECRET
docker compose up -d --build
```

Open the site and create the first account. It becomes the admin and starts the first
family. Invite everyone else from **Invite** in the top bar.

| Variable | Description |
|---|---|
| `ORIGIN` | Public address, e.g. `https://gifts.example.com` |
| `BETTER_AUTH_SECRET` | Random secret: `openssl rand -base64 32` |
| `DEFAULT_LANGUAGE` | `en` (default) or `nb`, used when the browser gives no language |
| `TZ` | Time zone for birthdays and nightly jobs, e.g. `Europe/Oslo` (default `UTC`) |
| `DATA_DIR` | Where the database and pictures are stored (`/data` in Docker) |
| `BODY_SIZE_LIMIT` | Maximum upload size (`15M` in Docker) |

Put it behind an HTTPS reverse proxy (Caddy, nginx, Traefik, Cloudflare Tunnel) that
forwards to port 3000. For example with Caddy:

```
gifts.example.com {
	reverse_proxy localhost:3000
}
```

If you serve it over plain `http`, set `PROTOCOL_HEADER=x-forwarded-proto` and have the proxy
send that header.

**Backup:** everything lives in `./data`. Copy the folder, or run
`sqlite3 data/wishlist.db ".backup backup.db"`.

**Forgotten passwords:** there is no email. An admin makes a one-time link under
**Admin → People**. If the admin is locked out:

```sh
docker compose exec opengifts node scripts/reset-password.mjs <username> [new-password]
```

## Development

```sh
pnpm install
cp .env.example .env    # fill in BETTER_AUTH_SECRET
pnpm dev
```

| Command | |
|---|---|
| `pnpm check` | Type-check, including that every translation is present |
| `pnpm test` | Unit and browser tests (`pnpm exec playwright install chromium` once) |
| `pnpm db:generate` | Make a migration after changing `src/lib/server/db/schema.ts` |
| `pnpm seed:demo` | Demo data in `./demo-data` (`--lang nb` for Norwegian); run with `pnpm dev:demo`, password `demo1234` |

Text lives in `src/lib/i18n/messages/`, English and Norwegian side by side.

## License

[GNU AGPL-3.0](LICENSE), with one extra term: every instance must keep a visible link to
https://github.com/esp-l/OpenGifts. The footer link already does this, so leave it in.
