# Approved SDD v1.0 — text transcription

User subsequently approved this baseline. Original document wording (including historical pending sign-off statements) is retained. Embedded graphics are not transcribed; consult the original DOCX for diagrams.

Carsdeel

System Design Document

Version 1.0  |  Proposed for technical review  |  17 December 2026

Baseline: approved Carsdeel SRS v1.0, sections 1–12. Day 15 internal test deployment; production features explicitly separated. No development roadmap.

## Design summary

Single TypeScript Express process serves REST, Socket.IO and a bounded database-backed worker. React/Vite serves seller, dealer, admin and public views. PostgreSQL is authoritative for bids, deadlines, memberships and durable jobs. Object storage holds images; Razorpay handles membership payments only.

## Reading guide

| Section | Coverage |
| --- | --- |
| 1 | Architecture and trade-offs |
| 2 | Module boundaries and repository |
| 3 | Data model and ERD |
| 4 | Database constraints and indexes |
| 5 | Auction transaction and state machine |
| 6 | Membership and payment processing |
| 7 | Authentication and security |
| 8 | REST contract: identity and leads |
| 9 | REST contract: auctions and membership |
| 10 | Realtime and background jobs |
| 11 | Frontend integration |
| 12 | Deployment and operations |
| 13 | Verification and traceability |
| 14 | Open decisions and sign-off |

Design proposals resolve technical choices, not business policy. Unapproved edge-case interpretations are identified in section 14. No real identity documents or live payments in internal deployment.

## 1  Architecture and trade-offs

| Option | Decision / trade-off |
| --- | --- |
| Layered modular monolith | Selected: domain modules, shared transaction boundary; simpler deployment and debugging. |
| Microservices | Reject initially: distributed transactions, deployment overhead and cost. |
| Raw pg vs ORM | pg selected for explicit locking and existing expertise; requires disciplined parameterization and migrations. |
| Socket.IO vs polling/SSE | Socket.IO for familiar push and reconnect; REST remains authoritative and polling fallback is possible. |
| DB jobs vs Redis | DB jobs avoid extra service; poll/index carefully. Redis adapter only if multiple instances justified. |
| Server sessions vs JWT | Opaque sessions simplify revocation and role changes; database lookup overhead acceptable at target scale. |

Single instance is a cost-conscious starting point, not HA. Avoid relying on local disk or process memory for durable state. Separate test and live credentials/data.

## 2  Module boundaries and repository

carsdeel/

backend/

src/

app.ts                 # middleware and routes

server.ts              # HTTP, socket, worker lifecycle

config/                # validated environment

db/                    # pool, transaction helper

common/                # errors, validation, auth, logging

modules/

auth/                # OTP, sessions, admin login

dealers/             # approval, blocking

leads/               # seller submissions, appointments

vehicles/            # listings, media, consent

auctions/            # bid, close, cancel, history

memberships/         # entitlement, renewals

payments/            # Razorpay orders and webhook

notifications/       # templates, delivery adapters

sales/               # offline outcomes

admin/               # admin queries, critical audit

jobs/                  # claims, retries, reconciliation

realtime/              # socket auth, rooms, snapshots

migrations/  tests/  openapi/  scripts/

frontend/

src/ app/ features/ components/ api/ hooks/ types/

.github/workflows/

Each backend module contains routes.ts, schemas.ts, controller.ts, service.ts, repository.ts and types.ts only where useful. Controller validates and maps HTTP; service owns business rules and transactions; repository runs parameterized SQL on supplied client. No generic repository abstraction. Cross-module calls use explicit services and shared transaction client; no nested independent commits.

## Dependencies and lifecycle

Auth → identity/session; auction → dealer eligibility, vehicle, notification outbox; payment → membership and outbox; sale → auction/lead. Notification adapters never execute inside business transactions. Startup validates env, checks migration compatibility, starts HTTP and worker; shutdown stops claims, drains requests, closes sockets and pool. Use bounded pool (initial proposal 5–10 connections, verify provider limits).

## 3  Data model and ERD

Supporting entities: otp_challenges, terms_acceptances, payment_events, jobs, notifications, admin_audit, auction_candidates (PROD). Auction highest_bid_id references a bid belonging to that auction; provisional winner derives from accepted bid. Jobs and audit use explicit entity references plus validated payloads, not cascading deletion.

## Conventions

UUID primary keys; timestamptz UTC; money BIGINT in integer paise, JSON decimal strings; INR only. Created/updated timestamps; no floating-point money. All foreign keys indexed where queried. Use restrictive deletion for financial and auction history. State values constrained with CHECK; migrations versioned. Internal identity records synthetic only.

## 4  Database dictionary

| Table | Principal columns and constraints |
| --- | --- |
| users | id, role SELLER/DEALER/ADMIN, phone_e164 unique when present, email nullable, name, password_hash admin only, created_at; admin email normalized unique. |
| sessions | id_hash PK, user_id FK, expires_at, revoked_at, last_seen_at; opaque token hash only. |
| otp_challenges | id, phone, role, purpose, code_hash, expires_at, attempts, consumed_at; rate limit by phone/IP. |
| dealer_profiles | user_id PK/FK, dealership_name, business_address, verification_status, blocked_at, blocked_reason, membership_expires_at cache. |
| verification_records | id, dealer_id, status, synthetic flag, reviewer_id, reviewed_at, reason; real document fields deferred until policy approval. |
| terms_acceptances | id, user_id, version, accepted_at; unique user/version. |
| leads | id, seller_id, registration_normalized, address, lat/lng nullable, status, active boolean, timestamps; partial unique active registration. |
| appointments | id, lead_id, scheduled_at, status, notes, admin_id; history retained on reschedule. |
| vehicles | id, lead_id unique, make/model/variant/year/fuel/transmission/colour, odometer_km, owner_count, exterior/interior/tyres/condition_notes, insurance_status, loan_status, inspection_at, location, consent_at/by, agreed_start_paise. |
| vehicle_photos | id, vehicle_id, category, object_key unique, mime, size_bytes; six required categories, extra photos optional subject to approval. |
| auctions | id, vehicle_id, status, starts_at, ends_at, starting_paise, increment_paise, extension_count, highest_bid_id nullable, version, closed_at, cancellation_reason, provisional_winner_id nullable. |
| bids | id, auction_id, dealer_id, amount_paise, accepted_at, sequence, request_id, invalidated_at/by/reason nullable; unique auction/sequence and dealer/request_id. |
| sale_outcomes | auction_id PK, status SOLD/UNSOLD, final_price_paise nullable, completed_at, admin_id, notes. |

## 4.1  Supporting tables and indexes

| Table | Principal columns and constraints |
| --- | --- |
| payments | id, dealer_id, amount_paise=100000, currency INR, provider_order_id unique, provider_payment_id unique nullable, status, created_at, captured_at, refund_id nullable (PROD). |
| entitlements | id, payment_id unique, dealer_id, starts_at, ends_at, revoked_at; one grant per captured payment. |
| payment_events | provider_event_id unique, type, payload_redacted, received_at, processed_at, error; no card data. |
| jobs | id, kind, dedupe_key unique, payload jsonb, run_at, state, attempts, lease_until, last_error. |
| notifications | id, event_key, recipient_id, template, state, provider_id, attempts, last_error; unique event/recipient/template. |
| admin_audit | id, actor_id, action, entity_type, entity_id, reason, before_redacted, after_redacted, created_at. |
| auction_candidates (PROD) | auction_id, dealer_id, bid_id, rank, contact_status, updated_at; unique auction/dealer. |

## Constraints and indexes

CREATE UNIQUE INDEX leads_active_reg_uq

ON leads(registration_normalized) WHERE active;

CREATE UNIQUE INDEX auction_vehicle_active_uq

ON auctions(vehicle_id) WHERE status IN ('SCHEDULED','LIVE');

CREATE INDEX auctions_due_idx ON auctions(ends_at)

WHERE status IN ('SCHEDULED','LIVE');

CREATE INDEX bids_rank_idx ON bids(auction_id, amount_paise DESC,

sequence ASC) WHERE invalidated_at IS NULL;

CREATE INDEX jobs_due_idx ON jobs(run_at) WHERE state='PENDING';

Additional indexes: leads(seller_id,created_at), appointments(scheduled_at), bids(dealer_id,accepted_at), payments(dealer_id,created_at), entitlements(dealer_id,ends_at), sessions(expires_at), auctions(status,starts_at), notifications(state). CHECK amount > 0, increment > 0, ends_at > starts_at, extension_count BETWEEN 0 AND 24, valid coordinates, positive odometer/owner count. Composite FK (auction_id, highest_bid_id) → bids(auction_id,id) prevents cross-auction pointer. Listing completeness and six photos enforced transactionally on publication. Active lead flag updated atomically with lifecycle; retain active through unresolved sale.

## 5  Auction engine and transaction design

FR-AUC-01–05, FR-ADM-01–05. Scheduled → LIVE → CLOSED (winner) or UNSOLD; CANCELLED terminal. PROD: UNSOLD with no bids may reopen same auction preserving extension count; seller rejection creates independent auction. Sale outcome is separate from auction state. All bid, close, cancel and invalidation paths lock the same auction row.

BEGIN;

-- lock dealer first; then auction (global lock order)

SELECT ... FROM dealer_profiles WHERE user_id=$1 FOR UPDATE;

SELECT ... FROM auctions WHERE id=$2 FOR UPDATE;

-- read clock_timestamp() AFTER acquiring locks

-- check request_id replay; return original if identical

-- verify approved, unblocked, membership expiry > now

-- verify LIVE or due SCHEDULED, starts_at <= now < ends_at

-- reject same highest dealer; min = start or highest + step

-- insert bid with next sequence; update highest pointer

-- if ends_at - now <= 5 min and extensions < 24:

--     ends_at += 1 hour; extensions += 1

-- increment version; insert durable notification/outbox jobs

COMMIT;

-- only after commit emit authoritative snapshot

Use READ COMMITTED with explicit row locks. Accepted ordering is lock acquisition/validation order, not browser click or network arrival. clock_timestamp() avoids stale transaction-start time. Deadline exact equality rejects; five-minute equality qualifies. These are proposed precise interpretations of OD-05. No external calls inside transaction. On deadlock/serialization error retry boundedly with same request ID. Request ID reuse with different payload returns 409.

## Closure and recovery

Worker finds due auctions, locks each row and rechecks current deadline; commits winner pointer, status and notification jobs once. If worker is late, bids still reject by deadline. No-bid auction becomes UNSOLD. Restart scans overdue rows. Cancellation uses same lock, reason and audit; accepted history retained. PROD invalidation recomputes highest valid bid without rolling back deadline or extension count; closed-result changes require approved transition policy.

## Concurrency example

A and B submit ₹305,000 when highest is ₹300,000 and increment ₹5,000. First locked transaction accepts; second reads new highest and rejects with minimum ₹310,000. A retry with same request ID returns original accepted bid, not a second bid.

## 6  Membership and Razorpay

FR-MEM-01–05. Payment lifecycle: CREATED → CAPTURED or FAILED; PROD REFUNDED. Client callback is not proof of capture. Create order server-side for 100000 paise INR after dealer approval; store local payment ID and provider order ID. Use provider receipt/local correlation and reconcile uncertain order creation before retrying.

## Verification sequence

1. Client opens Razorpay Checkout with public key and server-created order. 2. Client submits order ID, payment ID and signature; server verifies HMAC using stored order ID and secret, constant-time compare. 3. Fetch provider payment/order to confirm captured status, amount, currency and matching order. 4. Webhook verifies signature over raw request bytes using webhook secret before JSON parsing; persist unique event ID. 5. Both paths call the same idempotent grant transaction.

BEGIN;

-- lock dealer then payment; check capture facts

-- if entitlement exists for payment: return existing grant

-- now = clock_timestamp(); base = max(now, current_expiry)

-- insert entitlement [base, base + interval '30 days')

-- update dealer expiry; mark payment captured

-- enqueue membership activation notification

COMMIT;

Use UTC elapsed 30-day periods (720 hours). Active membership iff approved and current expiry > database time; blocking separately prohibits bids. Existing bids remain valid after expiry or block. Reconciliation worker queries pending orders/payments with bounded retry; late capture activates from verified processing time as proposed, pending business confirmation. Failed or pending payment grants nothing.

## Refunds (PROD)

Admin reason and audit; initiate provider refund outside transaction with durable operation record; verify confirmed refund before revocation. Preserve other paid periods; proposed recomputation compacts remaining unused paid time from now, excluding refunded entitlement. Exact partially consumed and future-period refund semantics require owner approval before implementation. No vehicle payment or settlement.

## 7  Authentication and security

| Area | Design |
| --- | --- |
| Seller/dealer OTP | E.164 phone, role binding, one-time challenge, 5-minute expiry, max 5 attempts proposed; resend cooldown and IP/phone throttles. Test OTP only allowlisted synthetic accounts in private test deployment. |
| Admin | Privately provision email/password; Argon2id hash; generic errors, rate limits, session rotation. MFA recommended but not approved. |
| Sessions | Random 256-bit opaque token, hash stored in DB, HttpOnly Secure SameSite=Lax cookie; rotate on login; revoke on logout/password change. Proposed 24h idle/7d absolute, admin shorter 8h absolute. |
| CSRF/CORS | Same-origin frontend/API preferred; CSRF token and Origin validation for mutations; exact origin allowlist if split; no wildcard credentials. |
| Authorization | Role guard plus ownership and current dealer eligibility on server; no reliance on frontend routes or socket room alone. |
| Data protection | TLS, encrypted managed storage, least privilege DB and object credentials, no sensitive logs; no real ID collection before policy approval. |
| Uploads | Authenticated admin, short-lived signed upload, size/type limits, inspect actual image bytes, strip EXIF, reject SVG/executables, private bucket and signed reads; public preview only sanitized main image. |
| Audit | Critical admin action actor/time/reason/entity in same transaction; redact personal and payment secrets. |
| Abuse | Rate limits OTP/login/bids/uploads; bounded JSON and pagination; parameterized SQL; dependency scanning and secret rotation. |

Internal deployment access gate plus application auth; test mode fails startup if live keys or production mode conflict. Admin blocking immediately prevents new bids and restricted socket access where applicable. Do not store raw OTP, session tokens, payment secrets or full webhook bodies in logs. Privacy requests offline; deletion and retention subject to approved legal policy.

## 8  REST API contract — identity and leads

Base /api/v1; JSON; UTC ISO 8601; money paise as decimal strings. Cookie session + X-CSRF-Token for mutations except login/OTP and signed webhook. Responses {data, meta?}; errors {error:{code,message,details?,requestId}}. 400 malformed, 401 unauthenticated, 403 forbidden, 404 inaccessible/missing, 409 conflict, 422 validation, 429 throttled, 503 temporary failure. Cursor pagination default 20 max 100; stable created_at/id ordering. D = Day 15, P = production addition.

| Method / path | Access | Request → response |
| --- | --- | --- |
| POST /auth/otp/request | Public D | phone, role → challengeId, expiresAt |
| POST /auth/otp/verify | Public D | challengeId, code → user, profileComplete; cookie |
| POST /auth/admin/login | Public D | email,password → user; cookie |
| GET /auth/me | Session D | → role, profile, membership, csrfToken |
| POST /auth/logout | Session D | → 204 |
| PATCH /me/profile | Seller/dealer D | name,email?, dealershipName?, businessAddress? → profile |
| POST /me/terms | Dealer D | version → acceptedAt |
| GET /admin/dealers | Admin D | status,cursor → dealer list |
| POST /admin/dealers/:id/review | Admin D | decision,reason? → status |
| POST /admin/dealers/:id/block | Admin D | blocked,reason → status |
| POST /leads | Seller D | registration,address?,lat?,lng? → lead |
| GET /leads; GET /leads/:id | Seller D | own status only → lead summary |
| GET /admin/leads; GET /admin/leads/:id | Admin D | status,cursor → full lead |
| PATCH /admin/leads/:id/status | Admin D | status,reason? → lead |
| POST /admin/leads/:id/appointments | Admin D | scheduledAt,notes → appointment |
| PATCH /admin/appointments/:id | Admin D | scheduledAt?,status?,notes? → appointment |
| GET /admin/appointments | Admin P | from,to → calendar entries |
| POST /admin/media/uploads | Admin D | category,mime,size → uploadId,signedUrl |
| POST /admin/media/:id/complete | Admin D | → validated mediaId |
| POST /admin/leads/:id/vehicle | Admin D | all specs, consent, photoIds → vehicle |

Vehicle request includes make, model, variant, year, fuel, transmission, colour, odometerKm, ownerCount, condition fields, insurance/loan status, inspectionAt, location, agreedStartPaise, consentRecorded, photoIds. No incomplete listing saved; orphan uploads expire. Admin status transitions validated; seller cannot edit/cancel.

## 9  REST API contract — auctions and payments

| Method / path | Access | Request → response |
| --- | --- | --- |
| GET /auctions | Public/member D | make,model,minPrice,maxPrice,location,cursor → authorized live previews/full summaries |
| GET /auctions/:id | Public/member D | → preview or full auction snapshot |
| GET /auctions/:id/bids | Active dealer D | cursor → anonymous amount/time history |
| POST /auctions/:id/bids | Eligible dealer D | amountPaise,requestId → accepted bid + snapshot |
| GET /me/bids | Dealer D | active/history,cursor → own bids; won view P |
| POST /admin/vehicles/:id/auctions | Admin D | startsAt,startingPaise,incrementPaise → auction |
| GET /admin/auctions; GET /admin/auctions/:id | Admin D | status,cursor → full admin view |
| POST /admin/auctions/:id/cancel | Admin D | reason → cancelled snapshot |
| PUT /admin/auctions/:id/sale | Admin D | status,finalPricePaise?,completedAt,notes? → outcome |
| POST /admin/auctions/:id/extend | Admin P | endsAt,reason → reopened snapshot |
| POST /admin/auctions/:id/bids/:bidId/invalidate | Admin P | reason → recomputed snapshot |
| GET /admin/auctions/:id/candidates | Admin P | → distinct ranked dealers |
| PATCH /admin/auctions/:id/candidates/:dealerId | Admin P | contactStatus,reason → candidate |
| POST /admin/vehicles/:id/auctions | Admin P | new independent auction after rejection |
| GET /me/membership | Dealer D | → status,expiresAt,pricePaise |
| POST /membership/orders | Approved dealer D | requestId → localPaymentId,orderId,keyId,amountPaise,currency |
| POST /membership/verify | Dealer D | orderId,paymentId,signature → status,expiresAt? |
| GET /me/payments/:id | Dealer D | → own payment status |
| POST /webhooks/razorpay | Signed provider D | raw body → 200 after durable receipt |
| POST /admin/payments/:id/refund | Admin P | reason → refund operation |
| GET /admin/notifications | Admin P | state,cursor → delivery failures |

Public projection strictly main photo, make, model, year; public price/location filters must not leak restricted data: restrict those filters to eligible members pending owner approval. Admin gets identities; dealer history anonymous. Closed auctions absent from live feed; own history remains accessible.

## 9.1  API payload examples and errors

POST /api/v1/auctions/{id}/bids

{"amountPaise":"30500000","requestId":"<uuid>"}

201 {"data":{"bidId":"<uuid>","acceptedAt":"2026-12-17T12:00:00Z",

"auction":{"id":"<uuid>","status":"LIVE","version":12,

"highestPaise":"30500000","minimumNextPaise":"31000000",

"endsAt":"2026-12-18T12:00:00Z","extensionCount":0,

"serverTime":"2026-12-17T12:00:00Z"}}}

409 {"error":{"code":"BID_TOO_LOW","message":"Bid below minimum",

"details":{"minimumNextPaise":"31000000","version":12},

"requestId":"<correlation-id>"}}

Other auction errors: AUCTION_CLOSED, AUCTION_NOT_STARTED, SELF_OUTBID, MEMBERSHIP_INACTIVE, DEALER_BLOCKED, DEALER_UNVERIFIED, IDEMPOTENCY_CONFLICT. Use 403 for eligibility, 409 for changing auction state. Return original result for identical replay (200). Client refreshes snapshot on 409.

POST /api/v1/membership/orders

{"requestId":"<uuid>"}

201 {"data":{"localPaymentId":"<uuid>","orderId":"order_...",

"keyId":"rzp_test_...","amountPaise":"100000","currency":"INR"}}

POST /api/v1/membership/verify

{"orderId":"order_...","paymentId":"pay_...","signature":"..."}

200 {"data":{"status":"CAPTURED","expiresAt":"2027-01-16T12:00:00Z"}}

202 {"data":{"status":"PENDING"}}

Frontend converts paise to safe integer only for Razorpay SDK after range validation. Server uses BigInt or validated decimal string; no JS floating arithmetic for bids. All endpoint IDs UUID except provider identifiers. OpenAPI schemas should encode field lengths, enum values, role projections and examples; this document is the design contract, not a generated machine-validated OpenAPI file.

## 10  Real-time events and background processing

| Event | Contract |
| --- | --- |
| auction:subscribe | Client {auctionId}; server checks session, membership and visibility; ack snapshot/version or error. |
| auction:unsubscribe | Client {auctionId}; leave room. |
| auction:updated | Server {auctionId,version,status,highestPaise,minimumNextPaise,endsAt,extensionCount,serverTime}; no dealer identity. |
| auction:closed | Server same snapshot with final status; own winner status via authorized REST. |
| membership:updated | Private user room {status,expiresAt}; re-evaluate room eligibility. |
| connect/reconnect | Reauthenticate cookie; rejoin authorized rooms; fetch snapshot and own history; ignore stale versions. |

Bids submitted via REST only. Emit after commit; durable outbox permits retry after crash. At-least-once delivery, version dedupe; clients refresh on version gap, reconnect, tab focus and periodic fallback (proposed 5–10 seconds when disconnected). Server clock offset drives countdown display, never authorization. Public rooms receive no restricted snapshots. Recheck membership/blocked state on room join and before restricted broadcasts; evict expired sessions.

## Worker jobs

| Job | Behavior |
| --- | --- |
| auction.close | Poll due rows every 1s initially; recheck under lock; idempotent closure. |
| notification.deliver | Claim due jobs with FOR UPDATE SKIP LOCKED; lease, commit claim, send outside transaction; bounded exponential retry, terminal failure record. |
| auction.reminder | Key auction/deadline/recipient; supersede old pending deadline; recheck current deadline and participant before sending. |
| membership.expiry | Generate expiry event once per expiry; recheck current expiry; eligibility never depends on job. |
| payment.reconcile | Verify pending provider payments; use same grant service. |
| outbox.broadcast | Emit committed snapshot; dedupe by auction version. |
| cleanup | Expire sessions/OTP and unreferenced media; never delete financial records automatically. |

Worker lease expiry enables restart recovery. External messaging cannot guarantee exactly-once delivery if provider accepts then connection fails; use provider idempotency if available, log ambiguity. Proposed reminder rule: if first bid occurs within final hour, send once promptly; after extension allow one reminder for new deadline even if old reminder sent. Owner approval required.

## 11  Frontend integration

| Route group | Screens and behavior |
| --- | --- |
| / | Public landing and limited preview cards; SEO metadata. |
| /seller | OTP, profile, submit vehicle, own status list. |
| /dealer | OTP, registration, pending approval, membership checkout, feed, detail, active bids/history. |
| /admin | Login, leads, appointment form, listing form, dealer approval/block, auction management, sale outcome. |
| PROD additions | Calendar, complete filters/history, refund and advanced auction administration, notification failures. |

Use React Router, TanStack Query for server state, React Hook Form + Zod for forms (recommendations). No Redux initially. API client handles credentials, CSRF, errors and correlation IDs. Route guards improve UX only. Keep query cache scoped to user; clear on logout/role change. Never expose secrets in VITE_* variables.

## Integration contract

Backend publishes versioned OpenAPI draft and mock JSON for each screen; frontend uses mock service worker or static fixtures until endpoint available. Shared spreadsheet tracks requirement ID, endpoint, mock, owner, status, acceptance evidence and blockers. Contract changes communicated before merge; generated types optional.

## Auction screen

Render server snapshot, minimum bid and countdown; disable invalid input locally but trust server. No optimistic accepted bid. Pending request retains UUID on retry. On success merge newer version only; on conflict display current minimum and refresh. Reconnect shows stale indicator until snapshot received. Membership expiry hides restricted details and disables bidding.

## Payment screen

Order creation → Checkout → verification → poll local payment status if pending; never activate membership from client callback alone. Handle abandoned checkout and refresh. Admin forms upload photos before final save; show required category completeness and validation errors. Responsive functional components, accessible labels, keyboard focus and readable errors.

## 12  Deployment and operations

Recommend one paid always-on application service plus managed PostgreSQL, private object storage and same-origin static React build served by Express for internal deployment. Render or Railway selection pending actual quotes, connection limits, backups and persistent socket support. No provider pricing verified. Budget ₹2,000 target / ₹3,000 exceptional ceiling includes messaging and payment charges.

## Environment and release

Local + private hosted test initially; production later isolated DB, credentials, buckets and provider accounts. GitHub Actions: install locked dependencies, lint/typecheck, unit/integration tests with PostgreSQL service, build, migration check, deploy protected branch with approval, smoke test. Run migrations once under advisory lock; use backward-compatible expand/contract changes. Roll back app version if compatible; do not blindly reverse destructive migrations.

## Configuration inventory

NODE_ENV, APP_MODE, PORT, APP_ORIGIN, DATABASE_URL

SESSION_SECRET, CSRF_SECRET, TEST_ACCOUNT_ALLOWLIST

OTP_PROVIDER, OTP_PROVIDER_KEY, OTP_TEST_MODE

RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET

WA_PROVIDER, WA_TOKEN, WA_MODE, STORAGE_ENDPOINT,

STORAGE_BUCKET, STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY

LOG_LEVEL, DB_POOL_MAX, JOB_POLL_MS

Secrets in hosting secret store and CI protected secrets; never repository. /health/live process status; /health/ready DB connectivity and schema compatibility. Structured logs with request ID, auction ID, payment ID (not sensitive payload). Monitor 5xx, latency, DB pool saturation, overdue closures, job backlog, payment reconciliation failures and disk/storage usage.

## Recovery and incident handling

Daily automated backups and restoration exercise; RPO/RTO remain pending. Record outage start/end; on recovery close overdue auctions at recorded deadlines, reconcile payments and resume jobs. No automatic outage extension. 99% monthly production objective, not guaranteed by single instance. Production launch requires approved recovery policy and evidence; daily backup alone may lose nearly 24 hours.

## 13  Verification and traceability

| SRS reference | Design verification |
| --- | --- |
| FR-AUTH-01–03, FR-ACCESS-01 | OTP expiry/replay, role phone conflict, admin auth, cross-role and cross-owner denial, preview redaction. |
| FR-DEAL-01–02 | Approval/rejection/resubmit; block/unblock; accepted bids remain valid. |
| FR-LEAD-01–03, FR-INSP-01–02 | Concurrent duplicate registration, lifecycle, appointment reschedule, PROD calendar. |
| FR-LIST-01–02, FR-FEED-01–02 | Six images, incomplete save rejection, visibility, filters, material change rejection. |
| FR-HIST-01 | Own history only; anonymous auction history; PROD won view. |
| FR-MEM-01–05 | Capture verification, forged signature, replay, concurrent renewal, expiry, late callback, PROD refund. |
| FR-AUC-01–05 | First bid, increment, self-outbid, exact deadline, five-minute boundary, cap 24, concurrency, restart, no-bid closure. |
| FR-ADM-01–05, FR-SALE-01 | Cancel reason/audit, PROD invalidation/reopen/alternative/relist; sold/unsold independent of winner. |
| FR-NOT-01–03 | Recipient/content, reminder reschedule, simulated failure, PROD retry/failure review. |
| NFR-001–021 | Load, security, responsive UI, recovery, cost and operational evidence. |

## Test strategy

Vitest unit tests for pure business rules; Supertest integration against real PostgreSQL (not SQLite) for locking, uniqueness and transactions. Parallel clients submit competing bids; verify accepted sequence and no invalid increments. Use injected test clock only in isolated tests; production uses DB clock. Razorpay sandbox plus signed webhook fixtures. Frontend smoke journeys on mobile/desktop.

Proposed load profile: 50 authenticated dealers on one auction, then 20 simultaneous auctions with 50 total active dealers distributed across them; do not assume 1,000 unique users. Measure committed-to-visible latency p95 ≤3s as proposed threshold, errors, DB pool and closure lag. Report actual results and hardware. No capacity claim until tested. Acceptance by technical lead; unmet mandatory scope requires joint approval.

## 14  Decisions requiring review and sign-off

| Decision | Status / proposed resolution |
| --- | --- |
| Architecture, pg, Socket.IO, sessions, DB jobs | Recommended design; technical lead approval required. |
| Hosting, SMS, WhatsApp, storage | Render/Railway and MSG91 shortlist; S3-compatible storage. Verify current prices, approvals and capabilities before commitment. |
| Identity collection / retention | Production blocker; synthetic data only until owner/legal approval. |
| Recovery objectives | Pending hosting evaluation; no RPO/RTO promise. |
| Money and time boundaries | Integer paise, DB lock-time ordering, inclusive five-minute trigger, exclusive deadline; proposed OD-05 resolution. |
| Late capture and refund allocation | Grant from verified processing time; refund compaction proposal requires owner approval. |
| Reminder after prior send | One reminder per updated deadline; first participant inside hour gets prompt reminder; owner approval. |
| Public filter visibility | Only basic public preview fields; price/location filters restricted to eligible members; confirm. |
| Exceptional transitions | Confirm closed bid invalidation, seller rejection, material edit/cancel-republish, active lead release and no-bid reopen policy before affected PROD features. |
| Production readiness | Legal terms, domain, live integrations, security, recovery and load validation remain mandatory. |

Day 15 includes core auction, test OTP, synthetic verification, Razorpay test, simulated/sandbox WhatsApp, basic admin and private hosted deployment. PROD adds full calendar, advanced filters/history, refund, invalidation, manual extension, alternative winner, relisting and live services. Phase 2 remains excluded.

Limitations: this is a design specification, not executed SQL migrations, tested code, verified provider pricing or a machine-validated OpenAPI file. No development roadmap has been prepared.

Technical lead approval: __________________  Date: __________

Project owner approval of policy decisions: __________________  Date: __________

Frontend acknowledgement: __________________  Date: __________
