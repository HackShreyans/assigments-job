# Field Ops

Field Ops is a monorepo for dispatching jobs to field workers. It contains a NestJS API, PostgreSQL database, Next.js dispatcher dashboard, shared Zod contracts, and an Expo React Native worker app.

## Features

- Lifecycle: `ASSIGNED → EN_ROUTE → ON_SITE → COMPLETED`; any non-terminal job can become `CANCELED`.
- Server-side transition enforcement and an immutable timestamped event history.
- Retry-safe status writes using idempotency keys.
- Worker/status filters and cursor pagination.
- A polling web board for creating, assigning, viewing, and updating jobs.
- A mobile worker flow with assigned jobs, lifecycle actions, notes, and an offline outbox.

## Structure

```text
apps/api             NestJS API, PostgreSQL adapter, migrations, seed, tests
apps/web             Next.js dispatcher dashboard
apps/mobile          Expo React Native worker app
packages/contracts   Shared Zod schemas and TypeScript types
```

## Prerequisites and installation

Install Node.js 20.19.4+ (Node 22 recommended), npm 10+, Docker Desktop/Compose, and Expo Go if using a phone. With nvm, run `nvm use`; `.nvmrc` selects Node 22.

```bash
npm install
cp .env.example .env
```

Default environment:

```dotenv
DATABASE_URL=postgres://fieldops:fieldops@localhost:5432/fieldops
PORT=4000
WEB_ORIGIN=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Do not commit `.env`; it is ignored by Git.

## Start PostgreSQL and the API

This command waits for PostgreSQL, applies migrations, seeds data, and starts the API:

```bash
docker compose up --build
```

Use `docker compose up -d --build` for background mode. Verify everything with:

```bash
docker compose ps
curl http://localhost:4000/health
curl http://localhost:4000/workers
curl "http://localhost:4000/jobs?limit=100"
```

Stop without deleting database data using `docker compose down`.

To run NestJS outside Docker:

```bash
docker compose up -d db
npm run db:migrate
npm run db:seed
npm run dev:api
```

The API runs at `http://localhost:4000`.

## Start and use the web dashboard

Keep the API running, then open a second terminal:

```bash
npm run dev:web
```

Open `http://localhost:3000`. Click **Create job** to create and assign work. Click a card to see its timeline. For an active job, enter an optional note and click **Move to En route**, **Move to On site**, **Move to Completed**, or **Cancel job**. Completed and canceled jobs are terminal. The board polls every five seconds.

## Start the mobile app

The API address must be reachable from the device.

### Physical phone

Connect the computer and phone to the same Wi-Fi. On macOS, find the LAN IP with:

```bash
ipconfig getifaddr en0
```

Start Expo with that IP:

```bash
EXPO_PUBLIC_API_URL=http://YOUR_LAN_IP:4000 npm run dev:mobile -- --clear
```

Example:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.7:4000 npm run dev:mobile -- --clear
```

First open `http://YOUR_LAN_IP:4000/workers` in the phone browser. If worker JSON appears, scan the newly generated QR code with Expo Go.

### Android emulator

```bash
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000 npm run dev:mobile -- --clear
```

### iOS simulator

```bash
EXPO_PUBLIC_API_URL=http://localhost:4000 npm run dev:mobile -- --clear
```

### Mobile workflow

Select a worker, tap an assigned job, enter an optional note, and use the lifecycle or cancel button. Failed writes remain in an AsyncStorage outbox with their original idempotency keys and retry after refresh/reconnection.

Demo workers:

- Alex Rivera: `11111111-1111-4111-8111-111111111111`
- Sam Chen: `22222222-2222-4222-8222-222222222222`

### Mobile troubleshooting

If only names appear, read the error box and confirm its API URL is the LAN IP, not `localhost`. Stop the previous Expo process before changing the environment variable, restart with `--clear`, and scan the new QR code. If `/workers` does not open in the phone browser, ensure Docker is running, both devices use the same Wi-Fi, and the macOS firewall allows port 4000.

## REST API

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Service health |
| `GET` | `/workers` | List workers |
| `GET` | `/jobs` | Paginated jobs; accepts `workerId`, `status`, `cursor`, `limit` |
| `GET` | `/jobs/:id` | Job and complete event timeline |
| `POST` | `/jobs` | Create and assign a job |
| `POST` | `/jobs/:id/advance` | Advance or cancel a job |

Create a job:

```bash
curl -X POST http://localhost:4000/jobs \
  -H "content-type: application/json" \
  -d '{"title":"Inspect HVAC","description":"Check filter","address":"10 Market Street","workerId":"11111111-1111-4111-8111-111111111111","actor":"dispatcher"}'
```

Advance a job:

```bash
curl -X POST http://localhost:4000/jobs/JOB_ID/advance \
  -H "content-type: application/json" \
  -d '{"toStatus":"EN_ROUTE","actor":"Alex Rivera","note":"Leaving now","idempotencyKey":"advance-request-001"}'
```

Use a new idempotency key for each new transition; reuse a key only when retrying that same transition.

## Tests and builds

```bash
npm test
npm run build
```

The first command runs backend endpoint/domain tests. The second builds or type-checks the API, web app, mobile app, and shared contracts.

## Database design

- `workers` stores worker identity.
- `jobs` stores current state and assignment for board/queue reads.
- `job_status_events` stores immutable history.
- `(status, id)` and `(worker_id, status, id)` support board and worker pagination.
- `(job_id, created_at, id)` supports ordered timelines.
- Unique `(job_id, idempotency_key)` prevents duplicate transition events.

See [DECISIONS.md](DECISIONS.md) for architecture choices, concurrency handling, trade-offs, and known gaps.
