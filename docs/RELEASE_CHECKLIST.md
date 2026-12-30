# Release readiness checklist

Use this checklist before tagging or describing a Linkly release as verified.

## Runtime and configuration

- [ ] Node.js 24 or later is installed.
- [ ] Backend and frontend dependencies install from their lockfiles.
- [ ] Backend environment values are local and are not committed.
- [ ] API binds only to `127.0.0.1`.
- [ ] CORS allows only the intended local frontend origin.

## Automated checks

- [ ] Backend unit tests pass.
- [ ] Frontend ESLint checks pass.
- [ ] Frontend production build succeeds.
- [ ] GitHub Actions checks pass for the release commit.

## Live behavior

- [ ] Health endpoint responds successfully.
- [ ] Database connectivity endpoint responds successfully.
- [ ] Link creation, listing, editing, and deletion work.
- [ ] Redirects record click events and expired links return HTTP 410.
- [ ] Visitor deduplication and device/browser/country analytics behave as expected.
- [ ] Global date filters and per-link analytics return valid results.
- [ ] Live verification is run only against a disposable test database.

## Privacy and repository hygiene

- [ ] No `.env`, credentials, logs, database exports, backups, or build output are tracked.
- [ ] No external font or favicon service is required by the local UI.
- [ ] Screenshots are genuine captures of the running application.
- [ ] Documentation describes the local-only deployment model accurately.
- [ ] Existing local database records are preserved; no destructive reset is used.

Do not mark an unchecked item as passed. Record any known limitation alongside
the release notes.
