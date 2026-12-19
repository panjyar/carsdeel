# 15 calendar day roadmap
Approved scope: D15 private test MVP; production and phase 2 as SRS. Each developer 2–4h/day; target 4h. Backend 57h, frontend 55.5h timeboxes; at 75% productive only 45h each, so aggressive and likely overrun. No silent scope cuts. Daily 10min sync, shared spreadsheet (requirement, endpoint, mock, owner, status, evidence, blocker). Owner response one working day. Start hosting/CI evaluation Day 1, test DB Day 2, storage Day 3, Razorpay webhook Days 2–7, hosted smoke Day 8. Do not wait until Day 15.

| Day | Milestone | BE h | FE h | Backend | Frontend | Exit evidence |
|---|---|---|---|---|---|---|
| 1 | Foundation | 3.5 | 3.5 | Express TS pg config migrations identity health OpenAPI draft | Vite routes query client layouts mocks | DB health, migration, build, tests |
| 2 | Auth | 4 | 3.5 | Restricted OTP admin Argon2id sessions CSRF guards | OTP/login/session screens | OTP expiry/replay, role denial, logout |
| 3 | Profiles | 3.5 | 3.5 | Profile completion terms role/ownership dealer status | Profile and pending approval | Phone uniqueness and role isolation |
| 4 | Leads | 3.5 | 3.5 | Lead migration normalized registration duplicate prevention GPS/address | Submission and own status | Concurrent duplicate rejected, own status only |
| 5 | Admin/inspection | 3.5 | 4 | Transitions appointments dealer review/block audit | Admin queues and forms | Reschedule, reject/resubmit, block audit |
| 6 | Vehicles | 4 | 4 | Media uploads validation six categories consent listing | Listing and photo forms | Incomplete/nonimage rejected |
| 7 | Publication | 3.5 | 4 | Auction schema 24h publication previews filters | Feed and publish screens | Visibility and filter tests |
| 8 | Payments | 4 | 4 | Razorpay test orders capture webhook entitlement renewal | Checkout and pending status | Forged/replayed events no grant; renewal correct |
| 9 | Bids | 4 | 3.5 | Locking eligibility deadline increment idempotency | Mock bid form | Parallel bids consistent |
| 10 | Concurrency | 4 | 3.5 | Extensions cap version and concurrency tests | Real bid API countdown history | Exact boundaries and cap |
| 11 | Closure | 4 | 4 | Jobs close restart cancel audit sale history | Admin auction and dealer history | Winner/unsold restart and cancel |
| 12 | Realtime | 4 | 3.5 | Sockets outbox simulated notifications reminders reconciliation | Reconnect and live state | Version convergence and no leakage |
| 13 | Integration | 3.5 | 4 | Feature freeze E2E replay durability | Remove mocks responsive E2E | All mandatory journeys |
| 14 | QA | 4 | 3.5 | Load security restore tests | Cross-role browser regression | 50 bidders, 20 auctions, restore evidence |
| 15 | Deployment | 4 | 3.5 | Private hosted deploy CI migration smoke acceptance | Hosted smoke | Private access and acceptance report |

## Coordination
Backend publishes versioned OpenAPI and mock JSON before integration; frontend uses fixtures then switches to real endpoints. Day 2 auth, 3 profile/terms, 4 leads, 5 admin, 6 media/vehicle, 7 auctions, 8 membership, 9 bids, 10 history, 11 sale/cancel, 12 sockets. React Router, TanStack Query, RHF/Zod recommended; no Redux. Clear cache on logout; credentials/CSRF; no optimistic bid; retain UUID retry; refresh on conflicts and reconnect. Review batches 1, 2–3, 4–6, 7–8, 9–11, 12–13, 14–15. Escalate missed milestones at 3,6,8,11,13,14; Day 15 honest acceptance. Scope changes joint approval. Budget ₹2000 target ₹3000 justified all inclusive; quotes pending.
