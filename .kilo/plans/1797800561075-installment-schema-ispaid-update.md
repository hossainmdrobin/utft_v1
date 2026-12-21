# Plan: Installment Schema — `status` = regular|due|advance, `isPaid` boolean

## Goal
Align all TypeScript types and runtime logic with the installment schema where `status` is `regular | due | advance` (never `"paid"`) and `isPaid: boolean` is the canonical paid/unpaid indicator. `payment_status` remains stored but is no longer the source of truth for paid state.

## Context / Current State
- `src/models/Installment.ts` Mongoose schema already declares `status: { enum: ["regular","due","advance"] }` and `isPaid: { type: Boolean }`. Interface `IInstallment` already has `isPaid: boolean`.
- `installment-logic.ts` still treats `status === "PAID"` as paid and derives `isPaid` from `payment_status === "paid" || status.toLowerCase() === "paid"`. `mapInstallmentToRecord` emits `status: "PAID"/"UNPAID"`.
- `api.slice.ts` `Installment` interface lacks `isPaid`.
- ~13 components read `record.status === "PAID"` / `payment_status === "paid"`.
- Write paths (`installmentPost.ts`, MemberInstallmentsSection, manual route, aamarpay callback, installmentSlice) set `payment_status: "paid"` without `isPaid`.

## Decisions
1. `InstallmentRecord.status` holds the raw DB value `"regular" | "due" | "advance"`. Paid/unpaid is read exclusively from `InstallmentRecord.isPaid`.
2. `getInstallmentStatus`, `calculatePerInstallmentFine`, `calculateFinancialSummary`, `applyInstallmentPayment` switch from `status === "PAID"` to `isPaid`.
3. `mapInstallmentToRecord` sets `status` from `doc?.status` (raw) and `isPaid` from `Boolean(doc?.isPaid)`. No longer derives paid from `payment_status`/`status`.
4. `InstallmentStatus` return type of `getInstallmentStatus` keeps `"PAID"` as a derived display label (not a stored value).
5. Write paths add `isPaid: true` alongside `payment_status: "paid"` where they mark an installment paid.
6. `payment_status` field itself is left in the model/interface (not removed) to avoid breaking other consumers; only its use as a paid-indicator is deprecated in logic.
7. New settlement helper `src/lib/settlement/settlement-calculations.ts` already uses `inst.isPaid`; no change needed there beyond confirming the import type.

## Affected Files & Changes

### 1. `src/store/slices/paymentSlice/api.slice.ts`
- Add `isPaid?: boolean` to the `Installment` interface (RTK Query read type).

### 2. `src/app/app/dashboard/payments/installment-logic.ts` (core)
- `InstallmentRecord.status`: type as `"regular" | "due" | "advance"` (keep `string`-compatible).
- `getInstallmentStatus`: `if (installment.isPaid) return "PAID";` (line 60).
- `calculatePerInstallmentFine`: `if (installment.isPaid) return 0;` (line 145).
- `calculateFinancialSummary`: replace all `status === "PAID"` → `installment.isPaid` and `status !== "PAID"` → `!installment.isPaid` (lines 187, 189, 194, 199, 202, 206).
- `applyInstallmentPayment`: guard `installment.isPaid` (line 237); set `isPaid: true` instead of `status: "PAID"` (line 243).
- `mapInstallmentToRecord`: `isPaid = Boolean(doc?.isPaid)` (line 256); `status: String(doc?.status ?? "regular")` raw (line 263); `isPaid: Boolean(doc?.isPaid)` (line 264).

### 3. Consumer components — `status === "PAID"` / `!== "PAID"` → `isPaid`
- `src/app/app/dashboard/MemberDashboard.tsx`: lines 68, 72, 82, 420.
- `src/app/app/dashboard/payments/page.tsx`: lines 126, 130, 134; line 46 local `isPaid` should read `item.isPaid`.
- `src/app/app/dashboard/payments/installment-history-card.tsx`: lines 42, 80.
- `src/app/app/dashboard/installments/page.tsx`: lines 259, 262, 439; local `isPaid` computation (lines 157-196) should read `doc.isPaid`.
- `src/app/app/dashboard/Dashboard.tsx`: `isUnpaid` (line 49) → `!installment.isPaid`.
- `src/app/app/dashboard/members/[id]\MemberInstallmentsSection.tsx`: lines 68-69 → `item.isPaid`.
- `src/app/app/dashboard/members\Members.tsx`: lines 23-24 → `item.isPaid`.
- `src/app/app/dashboard/payments/advance-installments-card.tsx`: `isInstallmentPaid` (lines 17-22) → `item.isPaid`.

### 4. Write paths — add `isPaid: true` alongside `payment_status: "paid"`
- `src/lib/accounting/installmentPost.ts`: lines 197 (check), 204, 233 (write).
- `src/app/app/dashboard/members/[id]\MemberInstallmentsSection.tsx`: lines 186, 205.
- `src/app/api/installments/manual\route.ts`: lines 53, 74.
- `src/app/api\aamarpay\callback\route.ts`: lines 80, 105.
- `src/store\slices\installmentSlice\api.installment.ts`: line 69.

### 5. `src/app/app/dashboard/payments/installment-logic.test.ts`
- Update assertions at lines 80, 82 (`result[].status === "PAID"`) to assert `isPaid === true` / raw `status` value.

### 6. `src/models/Installment.ts` (minor)
- Fix `isPaid` schema default from string `'true'` to boolean `true` (line 38).

## Validation Checklist
- `npx tsc --noEmit` passes (no new errors beyond pre-existing `.next/types` artifacts).
- `npm run lint` clean on changed files.
- `npm run build` passes.
- `mapInstallmentToRecord` with `isPaid: true, status: "regular"` → `InstallmentRecord { isPaid: true, status: "regular" }`.
- `calculateFinancialSummary` counts paid via `isPaid`, not `status === "PAID"`.
- `applyInstallmentPayment` sets `isPaid: true` and preserves original `status`.
- Settlement section (recently added) still computes correctly using `inst.isPaid`.
- Write paths persist `isPaid: true` when marking an installment paid.

## Open Questions (defer if out of scope)
- Should `payment_status` enum/field be removed entirely? Decision: leave it in place; only stop using it as the paid indicator.
- Any server route that filters installments by `payment_status: "paid"` in MongoDB queries should also consider `isPaid: true`. Not addressed in this plan unless found during grep.
