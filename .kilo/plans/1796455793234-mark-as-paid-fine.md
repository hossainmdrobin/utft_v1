# Plan: Include Fine in "Mark as Paid" Amount

## Goal

When marking a due installment as paid from the member installments page, the paid amount should include the installment amount plus the applicable fine (for due/overdue installments), instead of showing/using `0.00`.

## Definition

- installment = member.share_quantity × setting.share_value (fallback default_contribution_amount when share_value is 0)
- fine = calculated per existing fine policy (fine mode + fine_value + grace period)
- amount = installment + fine (fine only when installment is due/overdue per fine policy)

## Affected Boundaries

- `MemberInstallmentsSection.tsx` — `handleMarkAsPaid` action payload; display of due installment amount
- installment action route `/api/installments/manual/[id]` — ensure `amount` is persisted when marking paid
- fine calculation logic in `installment-logic.ts` (`calculatePerInstallmentFine`)
- settings/member data already available in component

## Tasks

1. Compute fine for the installment in `MemberInstallmentsSection` using `calculatePerInstallmentFine(installmentRecord, currentDate, finePolicy)` with `shareQuantity` from member.
2. In `handleMarkAsPaid`, pass `amount: installment.amount + fine` (or `amount` field) in the action payload so backend persists the paid amount.
3. Update due installment row display to show `installment amount + fine` when applicable (fine > 0).
4. Ensure fine only applies to due/overdue installments (fine policy grace period already handles this).
5. Verify backend route `/api/installments/manual/[id]` accepts and persists `amount` on mark-as-paid.

## Validation

- `npm run lint` and `npx tsc --noEmit`
- Manual: mark a due installment as paid → paid amount reflects installment + fine; mark a non-due → no fine added.

## Open Questions

- Does the backend route accept an `amount` override on mark-as-paid? Need to inspect `/api/installments/manual/[id]/route.ts`.
