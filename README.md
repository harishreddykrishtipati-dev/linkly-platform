# Linkly — URL Shortener with Analytics

Linkly is a single-user, local-first URL shortener with an analytics dashboard. The React frontend talks to a local Express API, which stores links and click events in PostgreSQL. It is intended to run on the developer's laptop; it is not a hosted service.

## Features

- Create short links with generated codes or custom aliases.
- Edit, search, sort, paginate, expire, restore, and delete links.
- Redirect through short URLs and track clicks and distinct browser visitors.
- View global and per-link analytics, including daily clicks, devices, browsers, and estimated countries.
- Filter global analytics by today, 7 days, 30 days, 90 days, or all time.

## Technologies

- Frontend: React and Vite
- Backend: Node.js and Express
- Database: PostgreSQL
- Other backend packages: `pg`, `nanoid`, `geoip-lite`, `dotenv`, and `cors`

## Prerequisites

- Windows 10/11 (the commands below use PowerShell)
- Node.js 24 or later, with npm (required by the current backend dependency set).
- PostgreSQL installed locally and its Windows service running

Install PostgreSQL for Windows from [the official PostgreSQL downloads page](https://www.postgresql.org/download/windows/). Keep the database password local; never commit it.

## Installation

### 1. Create a local database

From the project root, create a **new empty** database and apply the verified schema:

```powershell
createdb -h localhost -p 5432 -U postgres link_shortener
psql -X -h localhost -p 5432 -U postgres -d link_shortener -v ON_ERROR_STOP=1 -f backend\sql\schema.sql
```

PostgreSQL may prompt for the local password; do not put it in the command line. The script reproduces the reported schema, including identity IDs and indexes. The project owner reports that it was successfully tested against a separate temporary database named `linkly_schema_test`; do not run these commands against or in place of the existing `link_shortener` database.

### 2. Configure the backend

From the project root:

```powershell
Copy-Item backend\.env.example backend\.env
```

Edit `backend\.env` for your local PostgreSQL instance. Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` to your own local database values. `PORT` defaults to `5000`; `CORS_ORIGIN` should list only the local frontend origins you use. Keep `backend\.env` private and untracked.

### 3. Configure the frontend

The default API URL is `http://127.0.0.1:5000`. If you need to change it, copy and edit the example:

```powershell
Copy-Item frontend\.env.example frontend\.env
```

Set `VITE_API_URL` to the local backend URL, without a trailing slash.

### 4. Install dependencies

Run in separate PowerShell commands:

```powershell
Set-Location backend
npm install

Set-Location ..\frontend
npm install
```

## Run locally

Open two PowerShell terminals from the project root.

Backend terminal:

```powershell
Set-Location backend
npm run dev
```

The API binds to `127.0.0.1` and uses port `5000` by default.

Frontend terminal:

```powershell
Set-Location frontend
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`.

## API endpoints

All API routes use the local backend at `http://127.0.0.1:5000`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | API health check |
| `GET` | `/api/db-test` | PostgreSQL connectivity check |
| `GET` | `/api/links` | List links and click totals |
| `POST` | `/api/links` | Create a link |
| `PUT` | `/api/links/:id` | Edit a link |
| `DELETE` | `/api/links/:id` | Delete a link and its click records |
| `GET` | `/api/analytics?range=today\|7d\|30d\|90d\|all` | Global analytics |
| `GET` | `/api/analytics/link/:id` | Analytics for one link |
| `GET` | `/:shortCode` | Redirect to the destination and record a click |

Expired short links return an HTTP `410` response. Link creation, editing, and deletion are rate-limited. These endpoints are intended for the local single-user app; there is no account or authentication system.

## Project documentation

- [Local development guide](docs/LOCAL_DEVELOPMENT.md)
- [Operations runbook](docs/OPERATIONS.md)
- [Testing and verification](docs/TESTING.md)
- [Security and local threat model](docs/SECURITY.md)

## Tests and production build

Backend unit tests:

```powershell
Set-Location backend
npm test
```

Live verification requires the local database and backend to be running. It creates a unique temporary link and click records, then attempts cleanup limited to that test link:

```powershell
Set-Location backend
npm run verify:live
```

Frontend checks:

```powershell
Set-Location frontend
npm run lint
npm run build
```

To preview the production frontend build locally:

```powershell
npm run preview
```

## Troubleshooting

- **Database connection refused:** confirm the PostgreSQL Windows service is running and `DB_HOST`/`DB_PORT` in `backend\.env` match it.
- **Database authentication failed:** check the local database name, user, and password in `backend\.env`; do not paste credentials into logs or issue reports.
- **Missing relation/table errors:** confirm that the schema script was applied to the intended new, empty database and that `DB_NAME` in `backend\.env` points to it. Do not run the setup script against an existing database.
- **CORS origin rejected:** set `CORS_ORIGIN` to the exact local Vite origin, such as `http://localhost:5173`.
- **Port already in use:** stop the process using the configured port or set a different `PORT`, then update `VITE_API_URL` and `SHORT_URL_BASE_URL` consistently.
- **Frontend cannot reach API:** confirm the backend is running and `VITE_API_URL` points to `http://127.0.0.1:<port>`.

## Screenshots

- Dashboard: _Add a screenshot from a local run._
- My Links: _Add a screenshot from a local run._
- Analytics: _Add a screenshot from a local run._

## Privacy and repository safety

The backend listens only on loopback and accepts configured local frontend origins. CORS is a browser policy, not authentication: local processes running as the same user can still call the API. Linkly intentionally has no authentication or access-control layer because it is a single-user local application; do not expose it through a public interface, reverse proxy, port forward, or shared network.

Linkly accepts valid HTTP and HTTPS destinations because redirecting to arbitrary URLs is its core feature. That behavior can be abused to create misleading redirects if an untrusted person or process can use the local API. Use it only on a trusted laptop and create links only for destinations you trust.

The links table uses the locally served Linkly icon as a generic destination icon. It does not send destination hostnames to an external favicon service. The interface uses locally available system font fallbacks and makes no external font request. Country lookup is performed locally with the bundled GeoIP database.

The application uses no hosted database, paid API, cloud deployment, registration, or multi-user features. Do not commit `.env` files, database credentials, backups, dumps, logs, or `node_modules`.

The repository does not run schema migrations automatically. Back up your local database before any schema work; never drop or recreate an existing database to install this project.
