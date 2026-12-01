# OpenGifts

Self-hosted wishlists for families and friends, where gift reservations stay a surprise.

Everyone keeps their own wishlists, browses the lists of the people in their families and
quietly reserves gifts. **Whoever owns a list never sees what has been reserved**, and
nothing at all is shown to anyone who isn't logged in. OpenGifts collects no data
beyond what people enter and the language they use (see Languages), has no tracking or ads, and runs on a single small server (a
Raspberry Pi is plenty).

The interface is available in **English** and **Norwegian**. Visitors in Norway, and anyone
whose browser prefers Norwegian, get Norwegian; everyone else gets English. Each person can
switch language, and their choice is remembered.

## Features

- **Autofill from a link:** paste a shop link and the name, picture and price (or price range)
  are filled in from the page. A price read from the shop is checked again every night (between
  03:00 and 06:00) and kept up to date, until you type a price yourself. A failed check or an
  implausible reading (another currency, a drop below 40 % or a rise above 2.5×) keeps the
  last good price.
- **Any kind of wish:** things, experiences, favours or anything else. Optional price or
  price range in several currencies, a quantity or “as many as you like”, a group-gift flag,
  or “not reservable” for mere ideas.
- **Reserving:** reserve alone or go in on a gift together (“Reserved by Kari and Ola”), hide
  your name, ask the family for co-givers, and tick things off as bought under “My gifts”.
- **Received gifts:** mark a wish as received (“I got this”) instead of deleting it. It moves to
  a private archive with who it was from, which you fill in yourself and can edit later. It is
  never taken from the reservations, so marking something early reveals nothing.
- **Old reservations:** reservations over a year old (also imported ones) are flagged to the
  family with a gentle “still on?” hint.
- **Layouts:** grid, ranked (“most wanted first”), tiers and a pinboard with tile sizes;
  drag and drop to reorder.
- **Themes:** built-in list themes (Christmas, birthday, wedding, christening), a choice of
  fonts, and user-made **theme packs** with colours, decoration and a background picture,
  shared within the family.
- **Families and groups:** people can belong to several families. Each family only sees its
  own members and their lists; on a list shared by two families, a reservation made by someone
  from the other family shows as “Reserved by someone” unless they ask for co-givers. The **Invite** page has two
  kinds of invite: a personal one for a single named person (it works once), and a link to
  share with several people. Either one joins your family or lets them start their own, and
  works for people who already have an account too. You can also ask people
  from your other families to join a new one; they join once they accept.
- **Who sees a list:** everything needs a login. A list is shown to all of its owner's
  families, or to only some of them (e.g. a list just for friends). To show a list to someone
  outside those families, turn on its **share link**: people with an account who open it can
  see the list and reserve, until the owner turns the link off or makes a new one. New people
  choose this when they sign up, and it can be changed under **Settings → Sharing**.
- **Shared lists:** a couple's wedding list can have two owners, visible to both families.
- **Occasions:** countdowns to birthdays, Christmas Eve and list dates; the next one in the
  family is shown at the top.
- **“New since last time”:** a notification bell for wishes others have added. It's built only
  from when wishes were added, never from reservations.
- **Import from Wishlistr:** bring a wishlist over from wishlistr.com, with a preview first.
  Reservations come along with the reserver's name and comment, still hidden from the owner;
  anyone in the family can claim one as theirs (“This was me”) or clear it. A personal invite can
  also carry someone's Wishlistr list, so it's already imported when they sign up and they're
  asked to review it.
- **Placeholder reservations:** if someone typed in a wish by hand that was already reserved
  elsewhere (say on Wishlistr), an admin can add the same kind of unclaimed reservation an
  import brings along, with an optional name and comment. It's added blind: the admin never
  sees whether the wish was already reserved, and the owner never sees the placeholder.
- **Admin dashboard:** every person and family on the site, one-time password links for people
  who are locked out, signing someone out everywhere, managing admins and deleting accounts.
  Admins never see reservations through it.
- **One calm look:** warm cream with navy accents. Each list can still pick its own theme
  (Christmas, birthday, wedding, christening) or a theme pack.
- **Your data stays yours:** a privacy page explains what is stored. Everyone can download
  their data or delete their account under Settings, and admins can delete an account on
  request. Accounts unused for 5 years are deleted automatically, and names and comments on
  imported reservations nobody claimed are cleared after 180 days. The periods live in
  `src/lib/retention.ts`.

Built with SvelteKit, SQLite (Drizzle ORM) and better-auth.

## Self-hosting with Docker

```sh
git clone https://github.com/esp-l/OpenGifts.git
cd OpenGifts
cp .env.example .env    # set ORIGIN, BETTER_AUTH_SECRET and DEFAULT_LANGUAGE
docker compose up -d --build
```

Then open the site and create the first account. The first account becomes the **admin** and
starts the first family. You're taken to **Site setup**, where you enter who runs the site
and an optional welcome message for new members (you can change it later under Settings).
Invite everyone else from **Invite** in the top bar. Admins find the **Admin** dashboard in
the menu under their name: site setup, everyone on the site, and all families. Admins can make
other people admins there.

Night-time housekeeping (price updates and the clean-up above) runs once a night between 03:00
and 06:00 in the configured `TZ`.

Everything the site stores lives in `./data` (`wishlist.db` and `uploads/`). To back up, copy
that folder, or run `sqlite3 data/wishlist.db ".backup backup.db"` while it runs.

### Configuration

| Variable | Description |
|---|---|
| `ORIGIN` | The public address, e.g. `https://gifts.example.com` |
| `BETTER_AUTH_SECRET` | Random secret for sessions: `openssl rand -base64 32` |
| `DEFAULT_LANGUAGE` | `en` (default) or `nb`. Only used when a visitor's browser gives no language at all; otherwise the language is picked from their location and browser (see Languages) |
| `TZ` | Time zone for birthdays and countdowns, e.g. `Europe/Oslo` (default `UTC`) |
| `DATA_DIR` | Where the database and pictures are stored (`/data` in Docker) |
| `BODY_SIZE_LIMIT` | Maximum upload size (`15M` in Docker) |

### Reverse proxy

Run it behind a TLS-terminating proxy (Caddy, nginx, Traefik) that forwards to port 3000.
SvelteKit checks that form posts come from the same origin, and assumes `https` with the
`Host` header, which is right behind a normal HTTPS proxy. If you serve it over plain `http`,
set `PROTOCOL_HEADER=x-forwarded-proto` and have the proxy send that header.

```
gifts.example.com {
	reverse_proxy localhost:3000
}
```

Alternatively, a Cloudflare Tunnel or Tailscale works well for a server at home.

### Forgotten passwords

There is no email, so the admin makes a password link instead: **Admin → People**, pick the
person, **Make a password link**, and send them the link however you usually talk. It works
once, for 7 days, and signs them out everywhere when used.

Without the dashboard (e.g. if you're the one locked out), reset a password on the server:

```sh
docker compose exec opengifts node scripts/reset-password.mjs kari             # random password
docker compose exec opengifts node scripts/reset-password.mjs kari newpassword # chosen password
```

## Privacy and security

- Reservation data is assembled in one module (`src/lib/server/reservations.ts`). Owners and
  co-owners get exactly the same page data whether anything is reserved or not, and tests
  check this byte for byte. Everything except the login, sign-up, password-reset and privacy
  pages needs a login (`src/hooks.server.ts`); who may open a list is decided in one place
  (`canViewList` in `src/lib/server/views.ts`).
- Sign-up is invite-only. Link autofill refuses private and local network addresses.
- A strict Content Security Policy only lets the site's own scripts run.
- Theme packs are validated data (colours, fonts and decorations from fixed menus), never CSS.
  Uploaded pictures are re-encoded, and SVG is rejected.

## Languages

A visitor who hasn't picked a language gets Norwegian if they're in Norway or their browser
prefers Norwegian over English, and English otherwise. "In Norway" comes from the browser's
time zone, or from a country header if your proxy adds one (`CF-IPCountry` from Cloudflare,
`CloudFront-Viewer-Country`, or `X-Country-Code`, e.g. from nginx's GeoIP module). The rules
live in `src/lib/server/language.ts`.

What this means for privacy:

- The browser's language list and any country header are read on each request to pick the
  language, and are never stored.
- The time zone is kept in a cookie (`tz`) in the visitor's own browser, so the server can
  read it; the server doesn't save it.
- No visitor addresses are looked up anywhere.
- Only the result is kept: the language (`en` or `nb`) is saved on a person's account when
  they sign up or first log in, and whenever they pick one. Nothing about their location is
  saved.

All text lives in `src/lib/i18n/messages/`, with English and Norwegian side by side in each
file. The Norwegian object must have exactly the same keys as the English one, so a missing
translation is a type error (`pnpm check`).

To add a language:

1. Add its code to `LANGUAGES`, `LANGUAGE_NAMES` and `LOCALES` in `src/lib/i18n/core.ts`.
2. Add a block for it next to `en` and `nb` in every file in `src/lib/i18n/messages/`.
3. Allow it in `DEFAULT_LANGUAGE` in `src/env.ts`.

## Demo data

`pnpm seed:demo` creates a demo in `./demo-data`: seven people in two families, lists in every
layout and theme, a shared wedding list, dated lists, and reservations of every kind. Add
`--lang nb` for Norwegian content. Everyone's password is `demo1234`; log in as `kari`, `ola`,
`ingrid`, `emil`, `åshild`, `jonas` or `per`.

Run `pnpm dev:demo` and open http://localhost:5174 to browse it alongside a normal `pnpm dev`.
To add the demo families to an existing database and make yourself a member:
`pnpm seed:demo --data-dir ./data --join <your-username>`.

## Development

```sh
pnpm install
cp .env.example .env    # fill in BETTER_AUTH_SECRET
pnpm dev
```

- `pnpm check`: type-check (including translations)
- `pnpm test:unit`: unit tests (link parsing, prices, reservation privacy, families, occasions,
  theme pack validation, translations)
- `pnpm test:e2e`: browser tests of the invite → reserve → share flows
  (`pnpm exec playwright install chromium` once)
- `pnpm db:generate`: create a migration after changing `src/lib/server/db/schema.ts`.
  Migrations run automatically on startup.

## License

[GNU AGPL-3.0](LICENSE), with one additional term: every instance must keep a visible
attribution to OpenGifts with a link to https://github.com/esp-l/OpenGifts. The footer
link on every page already does this, so don't remove it. In short:

- You can host it for anyone, change it and share it.
- If you run a modified version for others, you must offer them its source code.
- Keep the OpenGifts link in the interface.
