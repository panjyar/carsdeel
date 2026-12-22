# Carsdeel progress — 19 December 2026

## Day 1 — Foundation (accepted and closed)

- User independently confirmed PostgreSQL connectivity through PowerShell and DBeaver, the six identity tables plus `pgmigrations`, successful application of `1760000000000_identity_foundation`, and successful health/readiness endpoints.
- Agent verified TypeScript 5.9.3, backend typecheck and build, and health tests (3 passing).
- Root/backend ignore rules cover `.env`, generated output, dependencies, coverage and logs. `.env.example` remains trackable. `git check-ignore` confirmed `backend/.env`, `backend/node_modules`, and `backend/dist` are ignored.
- Added auth API draft and frontend mock handoff fixtures to close the Day 1 contract gap.

### TypeScript diagnosis

The original compiler expected `@typescript/typescript-win32-x64` but only the Linux compiler binary was installed. `npm config get os` returned `linux`; the source is the user-level `.npmrc` setting `os=linux`. I did not modify that global file. The lockfile retains platform optionals; use `npm ci --os=win32 --cpu=x64` on Windows and native/explicit Linux platform in CI. A repeated clean install in this live Windows workspace hit `EPERM` while unlinking a locked `esbuild.exe`; `npm install --include=optional --os=win32 --cpu=x64` restored the tree and `npm ls --depth=0` passed. This was an OS file lock, not a package-lock mismatch.

## Day 2 — Authentication (implemented; ready for review)

### Implementation and review

- The current branch already contained the core OTP/admin/session routes, Argon2id dependency, admin provisioning function, additive session-expiry migration, and Day 1 health test. I reviewed this existing implementation against the assigned scope rather than duplicating it.
- This turn tightened the synthetic OTP allowlist (also enforced in test mode), removed a fixed OTP fallback in favor of a cryptographically random six-digit code, added same-phone transaction advisory locking, bounded the in-memory rate-limit map, and added request IDs to auth errors. Production requires configured session/hash secrets and `OTP_TEST_MODE=false`.
- Existing routes cover OTP request/verify, admin login, `/me`, logout, role checks, HMAC OTP hashes, hashed opaque sessions, HttpOnly cookies and CSRF. Added tests exercise those paths. Provisioning prompts interactively; no credentials are hardcoded.
- Applied the existing additive migration `1760000001000_auth_session_absolute_expiry`; the Day 1 identity migration was not changed. Local PostgreSQL now shows both migration rows.
- Test OTP is returned only by the restricted non-production adapter for explicitly allowlisted synthetic accounts. No SMS provider is connected.
- Added the auth OpenAPI draft, frontend mock fixtures, root `.gitignore`, read-only DB inspection script, and automated auth tests. No frontend UI was added.

### Verification evidence

- `npm run db:inspect` before the Day 2 migration — read-only confirmation of the six identity tables and original migration.
- `npm run migrate:up` — applied only `1760000001000_auth_session_absolute_expiry`.
- `npm run db:inspect` after migration — confirmed both migration rows and `sessions.absolute_expires_at`.
- `npm ls --depth=0` — passed; installed package tree matches declared dependencies.
- `npm run typecheck` — passed.
- `npm run build` — passed.
- `npm test -- --reporter=dot` — passed: 2 files, 13 tests. Auth tests mock PostgreSQL transactions and do not mutate development records.
- Initial dependency audit reported one moderate and two critical dev-only advisories in Vitest/Tinypool. Updated to patched Vitest `4.1.12` and pinned Vite `7.3.8` to avoid the Vite 8/Rolldown Windows native binding path. Final `npm audit` — 0 vulnerabilities; final typecheck, build, and all 13 tests passed on the patched stack.
- Repository already existed on branch `backend` at `1473056 carsdeel project folder setup`. `git init` reinitialized that repository after an ownership check; no global Git safe-directory setting was changed and no push was performed.
- Staged-file scan found no high-confidence credential patterns; `git diff --cached --check` passed. `.env`, `node_modules` and `dist` are ignored.

### Changed files in this turn

- `.gitignore`
- `PROGRESS.md`
- `backend/.env.example`
- `backend/package.json` (inspection and utility scripts)
- `backend/src/app.ts`, `backend/src/config/env.ts`, `backend/src/modules/auth/auth.routes.ts`
- `backend/openapi/auth.yaml`
- `backend/scripts/inspect-db.js`, `backend/scripts/provision-admin.js`
- `backend/tests/auth.test.ts`
- `frontend/mocks/auth.json`

The auth session expiry migration and core route implementation were present in the checked-out branch before this turn; the migration was applied but not edited here.

### Remaining limitations

- OTP throttling is process-local; multi-instance deployment needs shared persistence or a shared limiter.
- Test OTP response adapter is not SMS. Keep the service private and allowlist only synthetic accounts.
- Auth route tests mock PostgreSQL. Schema/migration were verified on local PostgreSQL, but OTP concurrency and session lifecycle were not run end-to-end on a separate test database.
- Clean `npm ci` hit a Windows file lock. Platform-specific `npm install` restored dependencies; `npm ls` confirmed consistency.
- `npm ci` was not rerun after the final Vitest/Vite patch because Windows previously denied unlinking the in-use `esbuild.exe`; the final lockfile-backed `npm install`, `npm ls --depth=0`, full audit, build and tests succeeded.

## Day 3 — Profiles (implementation complete; ready for review)

- Owner approval received on 2026-12-21; Day 4 work authorized. No code was pushed.

### Implementation

- Added authenticated `PATCH /api/v1/auth/me/profile` with session-derived ownership, input validation, role-specific editable fields and CSRF enforcement.
- Added dealer-only `POST /api/v1/auth/me/terms`, recording the submitted terms version and timestamp. The approved legal wording/version remains owner-provided; no legal text was invented.
- New dealer OTP registration requires dealership name and business address, creates a `PENDING` dealer profile and synthetic pending verification record in the same transaction. Seller name remains required for new seller registration.
- `/auth/me` and successful OTP verification now return profile and terms-completion state. Updated the auth OpenAPI contract and frontend mock fixtures.
- Existing applied identity schema already supplies all required tables. `npm run db:inspect` confirmed `dealer_profiles`, `verification_records`, `terms_acceptances`, and both prior migration records. No migration was needed or run; applied migrations were not edited.

### Verification evidence

- `npm run db:inspect` — confirmed expected profile/terms tables and existing Day 1/Day 2 migration history; read-only.
- `npm test -- --reporter=dot` — passed: 2 files, 15 tests, including dealer pending profile creation, role field isolation, terms acceptance, and unauthenticated/seller denial.
- `npm run typecheck` — passed.
- `npm run build` — passed.
- One new test initially failed because its mocked `UPDATE users` query was incorrectly placed in the pool mock rather than the transaction mock. Moved the handler; rerun passed.
- No push was performed. Existing user edits in `.env.example`, `app.ts`, and `logger.ts` were preserved.

### Remaining limits

- Legal terms content/version is not approved in the source documents. The endpoint records the version supplied by the client; the UI/owner must supply the approved terms before treating acceptance as a business/legal sign-off.
- Dealer approval/rejection and admin review are Day 5 roadmap scope. Day 3 exposes the current `PENDING` state; it does not implement admin review.
- Automated route tests use mocked database transactions. The database schema/history were inspected, but these profile flows were not exercised end-to-end against a separate test database.

## Next action

Review Day 3 profile behavior and contract. Do not begin Day 4 until approved.
