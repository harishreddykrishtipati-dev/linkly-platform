# Linkly — Local URL Management & Analytics

Linkly is a local-first URL shortener with a React dashboard, an Express API, and PostgreSQL. It is designed to run on the owner's computer rather than as a hosted SaaS service.

## Features

- Create short URLs with generated codes or custom aliases.
- Edit and delete links, search the link library, and sort by date or clicks.
- Optional link expiration.
- Redirect tracking with hashed visitor identifiers.
- Analytics for total clicks, unique visitors, daily activity, top links, devices, browsers, and approximate country.
- IST-aware date filters: today, 7 days, 30 days, 90 days, and all time.
- Local-only backend binding and local-origin CORS validation.

## Stack

- React 19 + Vite
- Node.js + Express 5
- PostgreSQL
- pg, nanoid, geoip-lite, cors, dotenv

## Repository structure

```text
.
├── .github/workflows/quality.yml
├── backend/
│   ├── sql/
│   ├── src/config/
│   ├── src/controllers/
│   ├── src/middleware/
│   ├── src/routes/
│   └── tests/
├── docs/
└── frontend/
    ├── public/
    └── src/
```

## Requirements

- Node.js 24 or later
- npm
- PostgreSQL running locally

## Local setup

### 1. Configure PostgreSQL

Create a new, empty local database named `link_shortener` (or choose another name and update the environment file).

Apply the schema only to a fresh database:

```bash
psql -U postgres -d link_shortener -f backend/sql/schema.sql
```

**Do not apply the schema to an existing database containing records you need to keep.** The schema is intended for initial setup.

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` with your local PostgreSQL credentials. Then install and start:

```bash
npm install
npm run dev
```

The API binds to `127.0.0.1:5000`. Useful endpoints:

- `GET /api/health`
- `GET /api/db-test`
- `GET /api/links`
- `GET /api/analytics?range=7d`

### 3. Configure the frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Vite prints the local dashboard URL (normally `http://localhost:5173`).

### 4. Run checks

Backend:

```bash
cd backend
npm test
```

Frontend:

```bash
cd frontend
npm run lint
npm run build
```

The GitHub Actions workflow runs backend tests, JavaScript syntax checks, frontend lint, and a production build. Check the Actions tab for the actual result of each run.

## Privacy and security notes

- Linkly is a single-user local application; it does not implement account registration or hosted synchronization.
- The API binds to loopback. Do not expose it with `0.0.0.0`, LAN sharing, router port forwarding, or a public reverse proxy.
- Keep credentials in local `.env` files. Never commit secrets, database dumps, backups, logs, `node_modules`, or build output.
- Visitor identifiers are hashed before storage. Country analytics are approximate GeoIP estimates and can be missing or inaccurate.
- Only use a disposable local database when running live integration verification because that test writes and removes temporary records.

## Documentation

- [Local development and privacy](docs/LOCAL_DEVELOPMENT.md)
- [Testing and verification](docs/TESTING.md)
- [Database schema requirements](backend/sql/SCHEMA_REQUIREMENTS.md)

## Project delivery roadmap

1. Foundation and source publication
2. Backend validation, errors, rate limiting, and database reliability
3. Analytics correctness and visitor insights
4. Frontend polish, responsive behavior, and accessibility
5. Integration testing, security review, and release readiness

## License

No license has been selected yet. Until a license is added, all rights are reserved by default.
