# Approved SRS v1.0 — text transcription

User subsequently approved this baseline. Original document wording (including historical pending sign-off statements) is retained. Embedded graphics are not transcribed; consult the original DOCX for diagrams.

Carsdeel

## Software Requirements Specification

Version 1.0  •  17 December 2026  •  Baseline for review

Admin-assisted used-car auction platform | Bengaluru, India

## Document control

Audience: project owner, backend technical lead and frontend developer. Scope decision: Option A approved in the final discovery exchange. Formal document sign-off remains pending. This version supersedes conflicting earlier discovery decisions, not the original business objectives.

## Purpose and sources

Define required product behavior, delivery scope, quality targets and acceptance evidence. Sources: Car_Auction_MVP_PRD.docx.pdf, pages 1–2 (PRD sections 1–9); discovery rounds 1–6 and final Option A confirmation. Later confirmed decisions override earlier PRD wording. BR, TR, NFR and PC references refer to the working discovery registers; FR identifiers below are the consolidated specification identifiers.

## Contents

2  Scope and governance
3  Accounts and permissions
4  Seller leads and inspections
5  Vehicle listings and discovery
6  Membership and payments
7  Auction engine
8  Auction administration and sale
9  Notifications and interfaces
10  Quality, security and recovery
11  Acceptance and launch gates
12  Open decisions and sign-off

## Reading convention

D15 = mandatory internal delivery target; PROD = mandatory before public launch; BOTH = applies to both milestones. Acceptance statements describe expected evidence, not completed tests. Proposed interpretations and unresolved details are explicitly identified.

## 2  Scope and governance

Carsdeel shall enable owners to submit sale requests, admins to inspect and publish vehicles, and verified dealers to bid using paid membership. The highest valid bidder is provisional; the actual sale and settlement occur offline. Membership is the only approved revenue stream.

## Delivery boundaries

D15: private hosted test deployment; seller, dealer and admin journeys; test OTP, synthetic verification, Razorpay test payments, basic appointments, full listing data and six photo categories, basic search, live auction engine, cancellation, blocking, basic bid history, notification sandbox/simulation and sale outcome. Functional responsive UI using existing components.

PROD: full calendar, approved real identity verification, live OTP/payment/WhatsApp, refund administration, advanced filters, bid invalidation, manual extension, alternative winner, relisting, complete won history, notification retries and failure review, production readiness checks. No approved production feature is discarded.

Phase 2 / excluded: owner document uploads, digital inspection approvals or dedicated inspector accounts, watchlist, email notifications, chat, vehicle payments and seller settlement, referral rewards/redemption, complaints/disputes. No Google Maps integration, videos or listing drafts in MVP.

## Delivery constraints (PC-001–030)

One experienced backend lead and one junior frontend developer; each available 2–4 hours/day for 15 calendar days. No existing code, dedicated designer or QA. Frontend developer designs UI; both test; backend lead handles infrastructure, registrations and API coordination. Daily short meeting and shared spreadsheet; owner responds within one working day. Owner has business authority; technical lead accepts internal MVP; both approve frozen scope changes.

Gross capacity 30–60 hours per developer; illustrative 75% productive allocation yields 22.5–45 hours each. Reduced scope is aggressive, not a guaranteed completion forecast. All-inclusive monthly operating budget target ₹2,000, exceptional ceiling ₹3,000 if justified. Public launch requires separate approval.

## 3  Accounts and permissions

FR-AUTH-01  |  BOTH  |  BR-005,017,018,042; PRD §2,5

Sellers and dealers shall register and sign in by phone OTP with separate phone numbers across roles. Seller name and phone are mandatory; email is optional.

Acceptance: Valid OTP grants the correct role; invalid OTP or conflicting role phone is rejected.

FR-AUTH-02  |  D15 / PROD  |  TR-019; Q161

D15 shall restrict test OTP to internal test accounts. PROD shall use approved real SMS OTP; test authentication shall not be usable by public users.

Acceptance: Internal accounts work; public deployment rejects test credentials.

FR-AUTH-03  |  BOTH  |  BR-048–051,053; TR-029

Admin accounts shall be privately created, use email/password and have full operational access. Initially one admin; future additional authorized accounts supported.

Acceptance: Seller/dealer cannot perform admin operations even by bypassing frontend routes.

FR-DEAL-01  |  BOTH  |  BR-015–019,083,090

Dealer shall provide basic profile, dealership name and business address, with optional email. Admin approval is required before membership purchase. Rejected verification may be resubmitted for review. D15 uses synthetic details only; real document collection is pending policy approval.

Acceptance: Unapproved dealer cannot purchase; approval enables purchase; rejected profile can return to pending review.

FR-DEAL-02  |  BOTH  |  BR-053,084

Admin shall block/unblock dealers. Blocked dealers cannot submit new bids; existing accepted bids remain valid unless separately invalidated.

Acceptance: Blocked active member is denied bidding; unblock restores eligibility if other conditions hold.

FR-ACCESS-01  |  BOTH  |  BR-025,063,064,069

Public visitors and inactive dealers shall see limited previews (main photo, make, model, year); active approved dealers access full auction details. Seller contact information shall never be exposed to dealers.

Acceptance: Check each role and direct requests for restricted details; no seller contact leakage.

## 4  Seller leads and inspections

FR-LEAD-01  |  BOTH  |  BR-043–047; PRD §3,5

Authenticated seller shall submit registration number, phone from profile, and manual address or one-time browser GPS. Unlimited submissions permitted; duplicate registration rejected while a lead or auction is active.

Acceptance: Create a lead with required inputs; reject active duplicate; permit a new submission after prior active process ends.

FR-LEAD-02  |  BOTH  |  BR-046,047,051,052

New leads shall be visible in shared admin queue and only their own submission status visible to sellers. Only admin may modify or cancel submitted leads.

Acceptance: Seller cannot see another seller’s lead or edit submitted lead; admin can update status.

FR-LEAD-03  |  BOTH  |  BR-052; Q81

Support lifecycle New → Contacted → Visit Scheduled → Inspected → Ready to Publish → Published → Auction Completed → Sold/Unsold; exceptional Cancelled, Rejected and Inspection Failed. Rescheduling retains scheduled status.

Acceptance: Admin can record normal progression and exceptional outcomes; seller sees updated status.

FR-INSP-01  |  D15  |  BR-055,057; Q165

Admin shall record appointment date, time, location, status, rescheduling and inspection notes. Physical inspection remains offline.

Acceptance: Admin schedules and reschedules appointment, records inspection outcome and notes.

FR-INSP-02  |  PROD  |  BR-055; Q80,165

Provide admin-managed inspection calendar and appointment management; no dedicated inspector account or digital approval workflow.

Acceptance: Admin can view appointments by date and manage scheduled visits.

## Operational boundaries

Seller consent to the starting price is obtained offline and recorded by admin. Sellers do not publish listings. Admin performs verification, physical inspection and sale coordination. One-city operations initially in Bengaluru; actual staffing capacity for 20–100 daily leads is not established.

## 5  Vehicle listings and discovery

FR-LIST-01  |  BOTH  |  BR-056–062; PRD §6

Admin shall enter registration, make, model, variant, year, fuel, transmission, colour, kilometre reading, owner count (first/second/third or later), exterior/interior/tyre and visible condition, insurance and loan status as stated or verified, location, inspection date and notes, starting price, minimum increment and auction start/end. Record offline seller consent.

Acceptance: Incomplete required listing cannot be saved/published; completed listing displays recorded information.

FR-LIST-02  |  BOTH  |  BR-058–061

Require images for front, rear, left, right, interior and odometer; images only. No listing drafts. Material changes after publication require cancellation and republication.

Acceptance: Missing photo category or non-image rejected; material edit cannot silently alter published auction.

FR-FEED-01  |  BOTH  |  BR-063–069; PRD §5

Show live auctions in dealer feed with images, vehicle summary, current highest bid, minimum next bid and remaining time. Public previews remain limited.

Acceptance: Published live vehicle appears for eligible dealer; unpublished or closed auction absent from live feed.

FR-FEED-02  |  D15 / PROD  |  BR-065; Q166

D15 filters: make, model, price and location. PROD adds all approved vehicle specification and auction-status filters; status filtering outside live feed requires final clarification.

Acceptance: Each basic filter returns matching authorized listings; combined filters preserve visibility restrictions.

FR-HIST-01  |  D15 / PROD  |  BR-067; Q169

D15 dealer dashboard shall show active bids and basic history. PROD shall include complete won-auction and historical participation views.

Acceptance: Dealer sees own participation and cannot access another dealer’s private history.

## 6  Membership and payments

FR-MEM-01  |  BOTH  |  BR-002,003,004,015,019,020

Approved dealer shall purchase ₹1,000 membership through Razorpay. D15 uses test mode; PROD uses live verified payments. Activation occurs only after independently verified successful payment.

Acceptance: Successful verified payment grants entitlement; failed, pending or forged success does not.

FR-MEM-02  |  BOTH  |  BR-021,022,082

Membership lasts 30 days and renews manually. Active renewal adds 30 days to existing expiry; expired renewal starts fresh 30 days from successful payment.

Acceptance: With 10 days remaining renewal yields 40 days; expired renewal yields fresh 30 days.

FR-MEM-03  |  BOTH  |  BR-023–025

Expiry prevents new bids and restricts full listing access; previously accepted bids remain valid.

Acceptance: Expire membership during auction; prior bid remains eligible for winner selection, new bid rejected.

FR-MEM-04  |  BOTH  |  NFR-010; TR-018

Repeated payment callbacks or notifications shall not grant duplicate entitlement. Payment state shall remain recoverable after interruption.

Acceptance: Replay verified payment event; entitlement granted exactly once. Disconnect client after payment and verify eventual correct status.

FR-MEM-05  |  PROD  |  BR-085,087; Q168

Admin may approve exceptional refunds. Revoke the refunded entitlement while preserving other valid purchased periods. Support payment reconciliation.

Acceptance: Refund a qualifying payment and verify access reflects remaining valid entitlement; retain financial record.

## Payment boundary

No vehicle purchase payment, seller settlement or recurring billing. Exact partial refund policy, multiple-period refund calculations and reconciliation procedures remain open; no real refunds are required for D15.

## 7  Auction engine

FR-AUC-01  |  BOTH  |  BR-006,026,030,032,076

Admin sets seller-agreed starting price and minimum increment. No separate reserve. Initial duration is exactly 24 hours; first bid may equal starting price.

Acceptance: First bid at starting price accepted; below starting price rejected.

FR-AUC-02  |  BOTH  |  BR-019,031,033,053

Only verified, active, unblocked dealers may bid. Subsequent bids must meet or exceed highest valid bid plus increment. Current highest dealer cannot outbid themselves.

Acceptance: Reject ineligible, below-minimum and self-outbids; accept valid higher bid from another dealer.

FR-AUC-03  |  BOTH  |  BR-027–029,077

A valid bid in final five minutes adds one hour to existing deadline, up to 24 automatic extensions. After cap, bidding continues until final deadline without further extension.

Acceptance: Bid in final window extends exactly one hour; 24th extension succeeds; later qualifying bid does not extend.

FR-AUC-04  |  BOTH  |  BR-034; NFR-001,009

Expose highest bid, anonymous history, minimum next bid and authoritative remaining time. Concurrent bids shall be validated consistently against current accepted state.

Acceptance: Simultaneous competing bids never violate minimum increment or eligibility; connected clients converge on accepted state.

FR-AUC-05  |  BOTH  |  BR-035,094; PRD §5,9

At recorded deadline stop accepting bids and record highest valid bidder as provisional winner, or unsold if none. Outage does not extend deadline; finalize after recovery if necessary.

Acceptance: Reject bids at/after deadline; no-bid auction unsold; restart/outage preserves accepted bids and winner selection.

Interpretation for acceptance review: exactly five minutes remaining qualifies; deadline itself does not. Server-side acceptance time governs validity. Currency precision and tie/order semantics for competing requests are to be specified without weakening these rules. Maximum automatic duration is 48 hours excluding manual extensions.

## 8  Auction administration and sale

FR-ADM-01  |  BOTH  |  BR-038,054

Admin may cancel auction even after valid bids; mandatory reason and bidder notification event. Critical action record shall retain actor, timestamp, reason and affected record.

Acceptance: Cancel with reason; bidding stops, history retained, notification event recorded; missing reason rejected.

FR-ADM-02  |  PROD  |  BR-035–037,078

Admin may reopen/extend unsold auction by selecting new closing time; preserve automatic extension count.

Acceptance: Extend eligible unsold auction and verify prior count unchanged.

FR-ADM-03  |  PROD  |  BR-079,054

Only admin may invalidate a bid with mandatory reason. Preserve original record and recalculate highest valid bid.

Acceptance: Invalidate highest bid; next valid bid becomes highest and reason remains available.

FR-ADM-04  |  PROD  |  BR-039,074,080

If provisional winner refuses, admin contacts next distinct dealer ranked by highest valid bid.

Acceptance: Multiple bids by same dealer do not produce duplicate alternative candidates.

FR-ADM-05  |  PROD  |  BR-040,081; Q85

Seller may reject auction result; admin may create independent new auction for same vehicle, preserving old auction and bids.

Acceptance: New auction has independent duration and extension allowance; old history unchanged.

FR-SALE-01  |  BOTH  |  BR-012,041

Admin shall coordinate sale offline and record sold/unsold, final price where applicable and completion date. Provisional winner is not equivalent to completed sale.

Acceptance: Record sale outcome without processing vehicle money; unsold result remains distinguishable from sold.

D15 does not require dedicated invalidation, manual extension, alternative winner or relisting operations. Basic cancellation and sale recording remain mandatory. Exact cancellation/republication interaction and permitted transitions after invalidation require review before PROD.

## 9  Notifications and interfaces

FR-NOT-01  |  BOTH  |  BR-070–074; PRD §7

Generate notification events for new lead (admin: registration, phone, location), major seller milestones (seller), auction publication (active dealers, auction link), membership activation/expiry (dealer), outbid (affected dealer), auction ending (participating dealers), cancellation (affected bidders), and closure (winner and admin, offline next steps).

Acceptance: Trigger each event and verify correct recipient and permitted content; no seller contact sent to dealers.

FR-NOT-02  |  BOTH  |  BR-073,074,086

Auction-ending reminder is one hour before current closing time for participating dealers; reschedule when deadline changes and prevent duplicate reminders for same scheduled event. Extensions update live screen only.

Acceptance: Extend auction; old pending reminder superseded, no dedicated extension message, no duplicate scheduled reminder.

FR-NOT-03  |  D15 / PROD  |  BR-095; Q163

D15 uses WhatsApp sandbox if available, otherwise simulated events with records. PROD sends real WhatsApp messages, retries failures and records failures for admin review. Notification failure shall not undo valid bids or payments.

Acceptance: Simulate failure; business operation remains valid. PROD retry and failure review verified.

## External interface requirements

Responsive web interface for seller, dealer, admin and public previews; admin routes in same React application. Browser location permission may be declined; manual address remains available. Razorpay test/live environments must remain separate. SMS and WhatsApp providers and object storage pending selection. API documentation and mock responses shared with frontend; endpoint and event contracts reserved for SDD.

## Technology constraints (TR-001–033)

Node.js, Express.js, TypeScript, PostgreSQL, React/Vite, Razorpay, GitHub Actions. Raw SQL via pg and Socket.IO are preferred candidates, not final architecture. Render or Railway preferred; avoid extra infrastructure unless justified. Local development plus private hosted internal deployment; no separate permanent staging environment approved. Production must remain isolated from test data and credentials.

## 10  Quality, security and recovery

NFR-001–005  |  BOTH  |  Q102,125–128,153,170

Live updates within 2–3 seconds under normal conditions; fewer than 100 initial registered dealers; test target 50 concurrent bidders per auction and 20 simultaneous auctions internally; 20–100 daily leads. Production 50–200 live auctions remains a planning target.

Acceptance: Measure update latency and correctness under agreed load; report actual test conditions and results, not unverified capacity claims.

NFR-006–008,019–020  |  PROD  |  Q124,130,132,173

99% monthly availability target; daily automated database backups; preserve recorded auction deadlines. RPO/RTO pending hosting evaluation.

Acceptance: Verify restoration and outage behavior; measure availability after launch. No recovery guarantee until approved and tested.

NFR-009–014  |  BOTH  |  BR-054,091; TR-029

Enforce backend role and membership authorization, secure password handling, login rate limiting, restricted identity access, payment integrity and critical admin records. Admin password-only login is approved; MFA recommended for production review.

Acceptance: Negative authorization tests, payment replay tests, critical action record review and credential isolation pass.

NFR-015–018,021  |  BOTH  |  TR-010–017; PC-025–028

Responsive desktop/tablet/mobile UI; SEO for marketing/landing pages; maintainable TypeScript and minimal infrastructure; budget ₹2,000 target, ₹3,000 exceptional all-inclusive ceiling; support future additional admins.

Acceptance: Review representative viewport sizes, operating cost estimate, and authorized admin expansion capability.

## Privacy and retention

Identity documents retained only as necessary for verification subject to legal obligations; exact collection and deletion policy pending. Auction/payment records retained indefinitely unless deletion required, subject to legal review. Privacy requests handled offline. Dealer terms accepted during registration or membership activation. D15 uses synthetic data only. Production access to real documents requires approved policy and security validation.

## 11  Acceptance and launch gates

## D15 acceptance evidence

Technical lead reviews a private hosted demonstration and test results. Required scenarios: seller login/submission/status; duplicate lead rejection; admin appointment and complete listing; dealer registration/approval; test payment success, failure and replay; renewal and expiry; public preview restrictions; valid/invalid/concurrent bids; self-outbid rejection; extension boundary and cap; deadline and no-bid closure; restart recovery; cancellation; blocking; anonymous history; notification event recording; sold/unsold outcome; mobile and desktop journeys. Include API documentation, setup instructions and known defects.

Use controlled test data/time to exercise 24-hour and extension rules without waiting days; production behavior must retain approved durations. Record results for 50 concurrent bidders and 20 live auctions, including failures and actual latency. Any unmet mandatory D15 requirement requires joint scope change or explicit non-acceptance, not silent omission.

## Production readiness gates

Complete all PROD requirements; approve identity policy and legal documents; obtain live Razorpay, SMS and WhatsApp approvals; purchase/configure domain; verify hosting/storage cost and availability; approve and test recovery objectives; validate authorization, privacy, payments, load and notification reliability; complete separate owner/technical readiness approval before real users. If approvals are late, deliver tested internal application and postpone public launch.

## Traceability index

PRD §1–4 → scope, FR-AUTH, FR-LEAD, FR-DEAL, FR-MEM, FR-AUC. PRD §5 → FR-AUTH through FR-NOT. PRD §6 → FR-LIST. PRD §7 → FR-NOT. PRD §8 → exclusions in section 2. PRD §9 → FR-LEAD, FR-LIST, FR-MEM, FR-FEED, FR-AUC and acceptance above. Individual FR entries cite working BR/TR or discovery question identifiers; this is grouped traceability, not a one-to-one reproduction of every working register entry.

## 12  Open decisions and sign-off

## Outstanding decisions

OD-01 Identity collection: owner/legal review of Aadhaar/PAN method, verification, lawful handling and retention. Production blocker.
OD-02 Legal policies: privacy, auction terms (including outage fairness), membership and refunds. Production blocker.
OD-03 Providers: SMS, WhatsApp, object storage, hosting selection, actual pricing and approvals. Backend lead; hosting feasibility also affects D15.
OD-04 Recovery: RPO/RTO and backup capabilities; five-minute RPO and one-hour RTO are recommendations only.
OD-05 Detailed acceptance: load profile, latency measurement, money precision, exact concurrent ordering, status-filter scope, exceptional transition rules, refund entitlement calculation and reminder behavior after already-sent reminders. Resolve before affected feature acceptance.
OD-06 Production domain not purchased; live Razorpay approval not confirmed; OTP and WhatsApp onboarding not started.
OD-07 Operational capacity: one admin may not handle expected daily leads; staffing review required.

## Assumptions and risks

The 15-day reduced scope is approved but effort remains uncertain with 30–60 gross hours per developer. Provider pricing and recovery capabilities are unverified. No staging and password-only admin login increase risk. A private hosted test environment is mandatory for D15; budget feasibility is not yet proven. No real identity documents or payments in internal testing. Detailed architecture, schema, API endpoints, folder structure and roadmap are intentionally excluded.

## Approval

Scope baseline: Option A confirmed by technical lead in discovery. Formal SRS review and business approval remain pending. Any frozen scope change requires project owner and technical lead jointly.

Project owner: ____________________  Date: __________
Technical lead: ____________________  Date: __________
Frontend acknowledgement: __________  Date: __________

Next deliverable after SRS approval: System Design Document. Development roadmap follows SDD approval.
