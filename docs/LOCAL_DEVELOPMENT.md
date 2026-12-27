# Local development

Linkly is designed to run as a local application on the machine that owns its
PostgreSQL database. It is not a hosted multi-user service.

## Requirements

- Node.js (use a current LTS release)
- npm
- PostgreSQL

## Configure the backend

1. Open a terminal in `backend/`.
2. Copy `.env.example` to `.env`.
3. Set the PostgreSQL connection values for your local database.
4. Keep the backend host bound to loopback. Do not expose the service to a
   public interface, forward its port, or place it behind a public proxy.
5. Install dependencies and start the API:

   ```bash
   npm ci
   npm run dev
   ```

The backend defaults to `http://127.0.0.1:5000`. The health endpoint is
`GET /api/health`; the database connectivity check is `GET /api/db-test`.

## Configure the frontend

1. Open another terminal in `frontend/`.
2. Copy `.env.example` to `.env` if the frontend environment file is needed.
3. Install dependencies and start Vite:

   ```bash
   npm ci
   npm run dev
   ```

Vite prints the local development URL when it starts.

## Data and privacy

- PostgreSQL remains on the developer's machine.
- Do not commit `.env` files, database exports, credentials, or visitor data.
- Visitor identifiers are hashed before they are stored by the analytics
  implementation.
- Country analytics are approximate GeoIP estimates, not precise location
  tracking.
- There is no account registration or hosted synchronization in this project.

## Safe operation

Use the app only on the local machine. Do not bind the API to `0.0.0.0`, share
the development server over a LAN, configure router port forwarding, or expose
the PostgreSQL port to the internet.
