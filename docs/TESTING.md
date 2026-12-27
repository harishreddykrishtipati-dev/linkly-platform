# Testing and verification

Linkly has automated backend tests and an optional live verification script.
Run commands from the relevant application directory.

## Backend automated tests

From `backend/`:

```bash
npm install
npm test
```

The Node.js test runner discovers files matching `tests/*.test.js`. These
tests cover the backend behavior that can be exercised without running the
complete application against a live PostgreSQL instance.

## Frontend quality checks

From `frontend/`:

```bash
npm ci
npm run lint
npm run build
```

The lint command checks the frontend source with ESLint. The build command
creates the production bundle in `frontend/dist/`; generated output should
not be committed.

## Live application verification

The live verification script exercises the API and PostgreSQL together. It
creates a uniquely named temporary link, checks redirect and analytics
behavior, and then attempts to remove only the temporary link created by that
run.

Before running it:

1. Configure `backend/.env` for a disposable local test database.
2. Apply the schema from `backend/sql/schema.sql`.
3. Start the backend locally.
4. In a second terminal, run from `backend/`:

   ```bash
   npm run verify:live
   ```

The script performs database writes and cleanup. Use a local test database,
not a production database or a database containing records you cannot risk
changing. Review the script before running it.

## CI

The GitHub Actions workflow runs backend tests and frontend lint/build checks
on pushes and pull requests. A workflow definition being present in the
repository does not mean a run has passed; check the Actions tab for the
actual result.
