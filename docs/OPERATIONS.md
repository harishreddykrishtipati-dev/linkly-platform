# Local operations guide

## Start the application

Use two terminals from the repository root.

Backend:

```powershell
Set-Location backend
npm run dev
```

Frontend:

```powershell
Set-Location frontend
npm run dev
```

Open the local Vite URL printed by the frontend process. The API defaults to
`http://127.0.0.1:5000`.

## Verify service health

From PowerShell:

```powershell
Invoke-RestMethod http://127.0.0.1:5000/api/health
Invoke-RestMethod http://127.0.0.1:5000/api/db-test
```

The first endpoint confirms that Express is responding. The second confirms
that the API can query PostgreSQL.

## Routine quality checks

Run from the relevant application directory:

```powershell
# backend
Set-Location backend
npm test

# frontend (from repository root)
Set-Location ..\frontend
npm run lint
npm run build
```

The live verification command creates a uniquely named temporary link and
click events, then attempts cleanup restricted to that test link. Use a
disposable test database for live verification, not a database containing
records you cannot risk changing.

## Database care

- Keep PostgreSQL local.
- Back up the database before schema changes.
- Never run setup SQL against an existing populated database.
- Do not use destructive reset commands to troubleshoot the app.
- Keep database credentials in the ignored local `backend/.env` file.

## Stop services

Use `Ctrl+C` in each terminal running the backend and frontend. The backend
handles shutdown signals and closes its PostgreSQL pool.
