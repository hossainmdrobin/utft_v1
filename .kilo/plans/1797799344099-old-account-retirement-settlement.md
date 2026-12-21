# Implementation Plan: Old Account & Retirement Settlement Section

## Context

Add a two-column "Old Account & Retirement Settlement" section to the existing User Profile page (`src/app/app/dashboard/profile/page.tsx`) for archived/closed/retired member accounts. Share payments are monthly installments, so `Share Paid` / `Share Outstanding` must be derived from settled vs. unpaid monthly installments — not hardcoded legacy totals.

No settlement/retirement code or archived-account fields exist today. The reference layout (Md. Muhibullah, as of `2026-09-27`) requires:
- Left panel — Individual Payment Details: Share Paid, Downpayment, Fine Paid, Admission Fee, Total Paid; Share Outstanding, Downpayment Outstanding, Fine Outstanding, Other Charges Outstanding, Total Outstanding.
- Right panel — Member Retirement Benefit: Share Paid, Downpayment, Subtotal; Service Charge, Cost Incurred to Removal, Fine Outstanding, Other Charges Outstanding, Total Deductions; highlighted Net Payment (Refundable Benefit).
- Optional Transfer / Audit Note banner when `transferNote` is present.

## Decisions Resolved

- **Location**: `src/app/app/dashboard/profile/page.tsx`, rendered below the existing sections for the current member (page already accepts `memberProp`).
- **Visibility gate**: Section renders only when the member is retirement-eligible: `stage` in `["retired", "closed", "inactive"]` OR any settlement field (`statementDate`, `serviceCharge`, `transferNote`) is present. Active members see no settlement section.
- **Data source**: Reuse existing RTK Query `useGetMemberByIdQuery(memberId)` + `useGetInstallmentsQuery({ member })`. Compute settlement figures client-side via a new pure helper. No new backend route required for the read path; writes reuse `useUpdateMemberMutation` (PATCH `/app/dashboard/members/api`).
- **Installment→settlement mapping** (per `installment-logic.ts`):
  - `InstallmentRecord.status === "PAID"` (from `payment_status === "paid"` / `transaction_id` / `status === "paid"`).
  - Only installments with `dueDate (year-month-day) <= statementDate` are "active" at settlement; future installments are frozen/excluded (no accrual after retirement mid-cycle).
  - `Share Paid` = sum of active PAID installment `amount`.
  - `Share Outstanding` = sum of active UNPAID installment `amount`.
  - `Fine Outstanding` = sum of `calculatePerInstallmentFine` over active UNPAID installments evaluated at `statementDate`.
  - `Fine Paid` = stored member field `finePaid` (default `0`), since installments do not track fine separately.
  - `Downpayment`, `Admission Fee`, `Other Charges Outstanding`, `Service Charge`, `Cost Incurred to Removal` = stored member fields (default `0`).
  - `Net Payment` = `(Share Paid + Downpayment) − (Service Charge + Cost Incurred to Removal + Fine Outstanding + Other Charges Outstanding)`.
- **Currency formatting**: new tiny helper `formatTk` (`৳0.00`) and `formatTkOrDash` (null/`undefined` → `"—"`); `0` formats as `৳0.00`, never `"—"`.
- **Audit warnings**: non-blocking warning when a stored total (e.g., stored `downpayment`/`admissionFee`) differs from the computed installment sum; rendered as a small badge/icon tooltip, never blocking.
- **Nullable Member ID**: render `"—"` when `member.user_id` is blank/null; never crash.

## Proposed Architecture & File Changes

### 1. `src/models/member.ts` — data model (UPDATE)
Add nullable settlement fields and extend `stage` enum:
- `stage`: add `"retired"` and `"closed"` to enum (keep `inactive` as closed alias).
- `statementDate?: string` (ISO date)
- `serviceCharge?: number`, `costIncurredToRemoval?: number`, `transferNote?: string`
- `downpayment?: number`, `downpaymentOutstanding?: number`, `admissionFee?: number`
- `finePaid?: number`, `otherChargesOutstanding?: number`
All fields optional/additive; no existing data affected.

### 2. `src/lib/settlement/settlement-calculations.ts` — NEW (~100 lines)
Pure helper, no React/Next imports:
- Types: `SettlementInput` (member, installments: InstallmentRecord[], statementDate, finePolicy), `SettlementResult` (all left/right panel figures + auditWarnings + installmentsUsed counts).
- `computeSettlement(input): SettlementResult` — implements mapping above; freezes future installments by `dueDate <= statementDate`.
- `formatTk(n)`, `formatTkOrDash(n)`, `formatDateBD(dhaka)`, `isBlank(v)`.
- Exported for unit testing.

### 3. `src/app/app/dashboard/profile/OldAccountSettlementSection.tsx` — NEW (~100 lines)
Client component. Props: `member: MemberDoc`.
- Fetches installments via `useGetInstallmentsQuery({ member: member._id })`.
- Computes `statementDate` (member.statementDate or today via `getCurrentDhakaDate`).
- Calls `computeSettlement(...)`.
- Renders left panel, right panel, and conditional banner.
- Loading/error states inline (toast + fallback), never crashes the profile page.

### 4. `src/app/app/dashboard/profile/OldAccountSettlementLeftPanel.tsx` — NEW (~100 lines)
"Individual Payment Details" card: header metadata row (Statement Date, Member ID, Member Name, Total Share) + `Total Payment Details` and `Outstanding Details` subsections using `formatTk`/`formatTkOrDash`.

### 5. `src/app/app/dashboard/profile/OldAccountSettlementRightPanel.tsx` — NEW (~100 lines)
"Member Retirement Benefit" card: header metadata + Refundable Base (Share Paid, Downpayment, Subtotal) + Deductions (Service Charge, Cost Incurred to Removal, Fine Outstanding, Other Charges Outstanding, Total Deductions) + highlighted Net Payment summary row.

### 6. `src/app/app/dashboard/profile/TransferAuditNoteBanner.tsx` — NEW (~60 lines)
Conditional banner rendered when `transferNote` present (or audit warnings exist), e.g. inter-account transfer / project removal note.

### 7. `src/app/app/dashboard/profile/page.tsx` — UPDATE
Import and render `<OldAccountSettlementSection member={member} />` below `PasswordChangeSection`, gated by the retirement-eligibility check.

## Data Contract & Edge Cases

| Case | Handling |
|------|----------|
| Settled vs. unpaid installments | `Share Paid` from PAID active installments; `Share Outstanding` from UNPAID active installments. |
| Retired mid-cycle | Installments with `dueDate > statementDate` excluded (frozen) — not counted as outstanding. |
| Nullable Member ID | `member.user_id` blank/null → `"—"` in metadata rows. |
| Mismatched share counts (0 vs 2) | `Total Share` = `member.share_quantity` (stored, may be `0`); computed installment sums shown separately; audit warning if they materially differ. |
| Stored vs. computed mismatch | Non-blocking audit warning badge + tooltip; values still render. |
| `0` vs `null` | `0` → `৳0.00`; `null`/`undefined`/blank → `"—"`. |
| No installments | All derived figures `0` / `"—"`; section still renders with empty states. |
| Missing `statementDate` | Fall back to current Dhaka date (`getCurrentDhakaDate`). |

## Backend / Migration Notes

- No migration required for existing data (all new Member fields optional).
- If backfilling `statementDate`/`stage: "retired"` for existing archived members, do via a one-off script (out of scope; optional).
- Read path: no new API route (compose existing `getMemberById` + `getInstallments`).
- Write path: admins set settlement fields via existing `updateMember` PATCH; ensure PATCH allows the new nullable fields (it uses `...updateData`, so additive fields pass through).
- Auth: server reads HTTP-only `token` cookie via `getCurrentMember`; RTK Query uses `localStorage.access_token` — preserve both paths unchanged.

## Verification Checklist

- [ ] `npx tsc --noEmit` passes.
- [ ] `npm run lint` passes on new/changed files.
- [ ] `npm run build` passes.
- [ ] Active member (`stage: "active"`) → settlement section not rendered.
- [ ] Retired/closed/inactive member with installments → two panels render; `Share Paid` + `Share Outstanding` match installment sums at `statementDate`.
- [ ] Future installments beyond `statementDate` excluded (frozen).
- [ ] Blank `user_id` → `"—"`; `0` amounts → `৳0.00`; `null` → `"—"`.
- | `transferNote` present → audit banner renders.
- [ ] Stored/computed mismatch → non-blocking warning badge, page still usable.
- [ ] Mobile: panels stack (single column); desktop: two columns (`md:grid-cols-2`).

## Open Questions

1. **Visibility (admin-only vs. member-visible)**: The section is on the current-user profile page, so a member sees their own settlement when retired/closed. Should admins/officers also be able to view another member's settlement via a member-detail route (e.g., `/app/dashboard/members/[id]`), or is current-user-only sufficient for now? **Recommended:** current-user-only on the profile page for now; cross-member viewing is a separate follow-up. Confirm or provide the target route/roles.

## Files Summary

Create:
- `src/lib/settlement/settlement-calculations.ts`
- `src/app/app/dashboard/profile/OldAccountSettlementSection.tsx`
- `src/app/app/dashboard/profile/OldAccountSettlementLeftPanel.tsx`
- `src/app/app/dashboard/profile/OldAccountSettlementRightPanel.tsx`
- `src/app/app/dashboard/profile/TransferAuditNoteBanner.tsx`

Update:
- `src/models/member.ts`
- `src/app/app/dashboard/profile/page.tsx`
