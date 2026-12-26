# Linkly — Local URL Management & Analytics

Linkly is a local-first URL management application. The planned application combines a React dashboard, an Express API, and PostgreSQL to create short links and understand their traffic.

> **Repository status:** Day 1 foundation is being published. The backend controllers, analytics implementation, and complete dashboard source are still being added. Do not treat this repository snapshot as a complete runnable release yet.

## Product goals

- Create short URLs with generated codes or custom aliases.
- Manage saved links, including editing and expiration.
- Redirect visitors and record click events.
- Explore click totals, unique visitors, device/browser breakdowns, country estimates, and daily trends.
- Run locally on the owner's computer without a hosted SaaS dependency.

## Technology

- Frontend: React 19 and Vite
- Backend: Node.js, Express 5
- Database: PostgreSQL
- Supporting libraries: pg, nanoid, geoip-lite, cors, and dotenv

## Repository layout

    linkly-platform/
    ├── backend/
    │   ├── sql/schema.sql
    │   ├── src/config/
    │   ├── src/middleware/
    │   ├── src/routes/
    │   ├── src/server.js
    │   └── tests/
    └── frontend/
        ├── public/
        └── src/

The remaining controllers, UI components, styles, lockfiles, and setup documentation are being published in the next foundation updates.

## Local-first design

- The backend is configured to bind to 127.0.0.1.
- CORS accepts local frontend origins only by default.
- Database credentials belong in a private .env file.
- The repository contains .env.example templates only.
- Do not expose the local API through port forwarding, a reverse proxy, or a shared network.

## Planned setup

Prerequisites: Node.js/npm and a local PostgreSQL installation.

Once the complete source publication is finished, setup will use:

1. Copy backend/.env.example to backend/.env and configure local PostgreSQL credentials.
2. Copy frontend/.env.example to frontend/.env if a non-default local API URL is needed.
3. Install backend and frontend dependencies with npm install in each directory.
4. Create a fresh local database and apply backend/sql/schema.sql.
5. Start the backend and frontend in separate terminals.

**Database caution:** apply the schema only to a new, empty database. Never run schema setup against an existing database containing user data.

## Development roadmap

This repository is being delivered in a five-day sequence:

1. Foundation, source publication, environment templates, and project documentation.
2. Backend quality: validation, errors, rate limiting, and database reliability.
3. Analytics correctness: visitor tracking, geographic estimates, and date boundaries.
4. Frontend quality: dashboard states, responsive layout, and accessibility.
5. Verification, security review, and release documentation.

## Security and privacy

- Never commit .env, credentials, database dumps, backups, logs, node_modules, or build output.
- Visitor identifiers should be hashed before storage; raw IP addresses should not be persisted in click records.
- Country lookup is an estimate based on IP geolocation and may be unavailable or inaccurate.
- Linkly is designed as a single-user local application; it does not provide account registration or multi-user access control.

## License

No license has been selected yet. Until one is added, all rights are reserved by default.
