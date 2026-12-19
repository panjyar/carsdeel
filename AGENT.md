# Carsdeel — Agent Instructions

## Project objective

Build Carsdeel, an admin-assisted used-car auction platform for verified dealers.

The immediate objective is the approved 15-day internal MVP, not the complete production platform.

## Sources of truth

- docs/SRS.md: Approved functional and non-functional requirements.
- docs/SDD.md: Approved system architecture and technical design.
- PLANS.md: Development roadmap and milestone acceptance criteria.
- PROGRESS.md: Current implementation status and blockers.
- docs/BUSINESS_RULES.md: Approved business rules.
- docs/DECISIONS.md: Technical decisions and unresolved questions.

Read the relevant documents before implementing a feature. If a required document is missing or requirements conflict, report the issue instead of inventing requirements.

## Technology stack

- Node.js 24 LTS
- TypeScript
- Express.js
- PostgreSQL 17
- Raw SQL using pg
- node-pg-migrate
- Zod
- Pino
- Socket.IO
- Razorpay test integration
- Argon2id
- PostgreSQL-backed sessions
- Vitest and Supertest
- React and Vite frontend

## Local environment

- Operating system: Windows
- Shell: PowerShell
- Backend port: 5000
- PostgreSQL host port: 5434
- PostgreSQL container: carsdeel-postgres
- Frontend port: 5173
- Node.js runs locally.
- PostgreSQL runs in Docker.

## Architecture rules

- Follow the approved modular monolith architecture.
- Separate routes, controllers, services and repositories where appropriate.
- Services own transaction boundaries.
- Use parameterized SQL.
- Use UUID primary keys.
- Store monetary values as integer paise using BIGINT.
- Serialize monetary API values as decimal strings.
- Store timestamps using TIMESTAMPTZ and UTC.
- Use version-controlled database migrations.
- Never modify an already applied migration.
- Do not introduce an ORM, Redis or microservices without approval.

## Implementation workflow

1. Inspect the existing repository and Git status.
2. Read the relevant roadmap milestone.
3. Identify unfinished tasks and existing defects.
4. Implement the approved scope.
5. Create or update migrations where necessary.
6. Implement automated tests.
7. Run type checking, build and tests.
8. Fix implementation-related failures.
9. Update API documentation and PROGRESS.md.
10. Report completed work, test evidence, blockers and next tasks.

Continue routine implementation and debugging without asking for approval for every file change.

## Security and safety

- Never commit environment secrets.
- Never expose passwords, OTPs or session tokens in logs.
- Enforce authorization on the backend.
- Use synthetic identities and test payments for the internal MVP.
- Do not collect real Aadhaar or PAN data.
- Do not access production services.
- Do not delete database volumes or unrelated Docker resources.
- Do not execute destructive migrations without approval.
- Do not push code or deploy externally without approval.
- Do not silently change approved business rules.

## Definition of done

A task is complete only when:

- The implementation exists.
- Relevant migrations execute successfully.
- Type checking passes.
- The build passes.
- Relevant automated tests pass.
- API contracts are updated.
- Progress is recorded with actual verification evidence.

Do not mark untested functionality as complete.

## Autonomy

Make routine engineering decisions within the approved architecture.

Stop and request clarification for business-rule conflicts, destructive operations, production access, security-sensitive architectural changes or scope changes.

Complete the assigned milestone before beginning the next milestone unless explicitly authorized to continue.