# Codex prompts
## First run
Read AGENTS.md, PROGRESS.md, PLANS.md and relevant approved specs. Complete Day 1 only. Inspect repository and diagnose missing TypeScript Windows binary; use exact 5.9.3 fallback if appropriate. Execute local commands, fix errors, verify migration history without rollback, typecheck/build/test, review secrets and update progress. Stop with evidence; no unrelated Docker changes or push.

## Next batch
Read instructions and current progress. Implement next unfinished milestone through [approved end day]. Inspect existing code, use approved scope, execute migrations/tests, fix failures, update OpenAPI/mocks and progress after each day. Stop for policy conflict, destructive operation or external access. Report changed files and actual results. Do not claim completion on skipped tests.

## Review
Review diff against SRS/SDD and milestone acceptance. Prioritize security, authorization, concurrency, payment idempotency, data loss and regressions. Report severity, file/line, reproduction and proposed fix. Do not change scope.

## Frontend handoff
Publish endpoint schemas, authorized projections, mock JSON, error cases, integration status and acceptance checks for current milestone. Flag unresolved contract differences before merge.
