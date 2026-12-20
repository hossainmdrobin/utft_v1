# Replace member stage "approved" with "active"

## Goal
Approved members use only the `active` stage. Approving a member sets `stage: "active"`. No `stage: "approved"` values should exist or be writable.

## Confirmed decisions
- Include a one-off idempotent migration of existing `approved` → `active` records.
- Normalize any write containing `stage: "approved"` to `"active"` (schema setter), so the old value cannot persist and stale clients/generic routes do not reintroduce it.

## Current state
- `src/models/member.ts:39` already excludes `approved` and includes `active`, but the database may still contain `approved` because updates do not run validators.
- Read/filter/approval logic still uses `approved`:
  - `src/components/members/MembersTable.tsx:171,192,207`
  - `src/app/app/dashboard/Dashboard.tsx:23,26,181`
  - `src/app/app/dashboard/MemberDashboard.tsx:272`
  - `src/app/app/dashboard/installments/page.tsx:138,149,250,358`
  - `src/app/app/dashboard/members/MemberFilter.tsx:19`
  - `src/app/app/dashboard/members/api/route.ts:121-122`
  - `src/lib/ai_service/tools/member/types.ts:7`
  - `src/lib/ai_service/tools/member/search-members.ts:22,104`
  - `src/lib/ai_service/tools/member/get-member-list.ts:18`
  - `src/lib/ai_service/tools/member/get-member-count-summary.ts:14,87`

## Tasks
1. Model safeguard — `src/models/member.ts`
   - Add a setter on `stage` that maps string `"approved"` to `"active"`; leave other values and `undefined` unchanged. Keep the enum without `approved` and the default `initiated`.
   - Verify setters apply to updates in Mongoose 9. If they do not, also normalize in the members PATCH route and document that the generic `/api/db` route needs the same treatment.
2. Update application code to `active`
   - `MembersTable.tsx`: approve button sends `stage: "active"`; receivables gate on `stage === "active"`; rename `isApproved` to `isActive` (recommended).
   - `Dashboard.tsx`: active count and total shares filter `stage === "active"`; badge condition `"active"`; keep pending filters unchanged.
   - `MemberDashboard.tsx`: badge condition `"active"`.
   - `installments/page.tsx`: fetch `{ stage: "active" }`, filter `m.stage === "active"`, rename `approvedList` to `activeList` and `approvedCount` to `activeCount`, label "active members", and update the stale comment "non-approved" to "non-active".
   - `MemberFilter.tsx`: replace `Approved`/`approved` with `Active`/`active`; accounting filters inherit this list.
   - `members/api/route.ts` PATCH: audit when `updateData.stage === "active"` and the old stage is not active, with a "Member ACTIVATED by ..." message. Keep the rejected branch unchanged.
3. AI tools
   - `types.ts`: `MemberStage` includes `active` and not `approved`.
   - `search-members.ts`, `get-member-list.ts`, `get-member-count-summary.ts`: change the zod enum and any stage lists in descriptions to `active`; `approved` is not a valid filter value.
4. Migration — `scripts/migrate-approved-to-active.ts`
   - Connect with the existing DB helper, count before, run `updateMany({ stage: "approved" }, { $set: { stage: "active" } })`, count after, log before/after/remaining, and close. Re-running is a no-op.
   - Run via `npx tsx scripts/migrate-approved-to-active.ts` with project environment variables; take a database backup/snapshot first.
5. Rollout
   - Back up the database.
   - Run the migration and deploy in the same short window: migrate immediately before deploy, then verify. Avoid a long overlap where old UI reads `approved` and new UI reads `active`.
   - Re-run the migration after deploy as a no-op check.

## Verification
- `npm run lint`, `npx tsc --noEmit`, `npm run build`.
- Data: `countDocuments({ stage: "approved" }) === 0`; active count increases by the migrated count; re-running the migration reports 0 modifications.
- UI: Active filter includes former approved members; approving a pending member yields `active`, appears in the Active filter, and is included in installments/dashboard counts with receivables applied.
- AI: `status: "active"` returns those members; `status: "approved"` is rejected by the schema.
- Safeguard: attempt an update containing `stage: "approved"` and confirm the stored value is `active` (or the write is blocked, per implementation).

## Out of scope / notes
- Keep "Approve" button/labels as workflow wording; only the stored stage and Active filter change. Relabeling the action to "Activate" is a separate copy change.
- Unused legacy components (`PendingApprovalsTable`, `DeceasedMembersTable`) and the separate `status`-based model/Supabase migrations are not changed.
- Observed but not changed: `createMonthlyInstallments` uses the legacy `status`-based model and does not filter by active stage; that is a separate issue.
- No test runner exists; use lint/tsc/build plus manual checks.
