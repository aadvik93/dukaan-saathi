# Dukaan Saathi

Dukaan Saathi is a mobile-first Hindi/Hinglish Udhaar ledger for kirana shops. This repository is a fresh, independently rebuilt implementation based on the publicly visible app and the supplied feature description; it is **not the original Lovable source export**.

## What works

- Email/password signup and login through Supabase Auth.
- Per-user customers and transactions, protected by Postgres Row Level Security.
- Customer add/edit/search, balances, customer history, and manual credit/payment entries.
- Dashboard with outstanding balances, today's collections, and recent transactions.
- Hindi/Hinglish voice entry with Web Speech API when available, typed fallback, parser, and a confirmation step before saving.
- Ledger filters, shop settings, and a browser-local demo that does not share demo data with other users.
- Docker setup; the app can start without credentials in demo mode.

## Run locally

Requires Node.js 20+.

```sh
npm ci
cp .env.example .env
npm run dev
```

Open the URL Vite prints. The Demo Sign-in works without Supabase; it stores demo data in this browser only.

To enable signup, login, and cloud persistence, create a Supabase project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`, then apply `supabase/migrations/20261201000000_create_ledger.sql` in the Supabase SQL editor or with the Supabase CLI. The browser anon key is designed to be public; never put the service-role key in this app.

With the Supabase CLI installed, link the project and apply the migration with `supabase link --project-ref YOUR_PROJECT_REF` followed by `supabase db push`. In Supabase Auth settings, set the site URL and redirect URLs to your deployed app origin. This repository does not contain your Supabase project credentials; configure them in the hosting provider's environment settings.

## Docker

```sh
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). Without Supabase build arguments, demo mode remains usable. To build with a Supabase project, set the two `VITE_SUPABASE_*` variables in the environment first.

## Tests

```sh
npm test
npm run build
```

Microphone support depends on browser/device permissions and speech-recognition availability. Use Chrome over HTTPS or localhost. If recognition is unavailable, the Speak screen offers a text command field.

## Hackathon pitch deck

`pitch-deck.pdf` is the current submission deck. Regenerate it with `python3 scripts/make_pitch_deck.py`.

## Architecture

- `src/` — React/TypeScript application, voice parser, and Supabase client.
- `supabase/migrations/` — database schema, profile trigger, balance view, indexes, and RLS.
- `Dockerfile`, `docker-compose.yml`, `nginx.conf` — container build and SPA hosting.
