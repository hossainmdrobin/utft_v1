# Plan: Persist installment fines in a separate FineTransaction collection

## Goal
When a member pays an installment that includes a fine (e.g. ৳2200 = ৳2000 monthly installment + ৳200 fine), persist the fine portion (৳200) in the `FineTransaction` model/collection instead of blending it into the Installment record.

## Context
- Fine is currently computed client-side in `installment-logic.ts` (`calculatePerInstallmentFine`) and added to the payment `amount` sent to AamarPay (`due-installments-card.tsx:91-107`).
- The AamarPay confirmation webhook is `src/app/api/aamarpay/callback/route.ts`. It computes `installmentAmount = Number(amount) / periods.length` (blending fine into every installment), upserts Installment docs with that blended `amount`, and calls `postPayment({sourceType:"installment", amount: installmentAmount})`. The fine is never persisted anywhere.
- `FineTransaction` model already exists at `src/integrations/mongodb/models/FineTransaction.ts` (collection `fine_transactions`) with fields: `member_id`, `fine_rule_id`, `fine_amount`, `paid_amount`, `status`, `reason`, `payment_date`, `applied_date`. It is registered in `src/integrations/mongodb/models/index.ts` and is only read today (financial overview, activity summary) plus used as a ledger source in `src/lib/accounting/autoPost.ts` (sourceType `"fine"` → Fine Income account `4101`). Nothing creates FineTransaction records.
- `FineRule` model holds the active fine policy; `Setting` holds fallback fine config.
- `calculatePerInstallmentFine` in `installment-logic.ts` is a pure function, safe to import server-side.

## Decisions
1. **Collection:** reuse the existing `FineTransaction` model — no new model/collection.
2. **Where fine is computed:** server-side in the AamarPay callback (authoritative), reusing `calculatePerInstallmentFine`. Fine policy resolved from the active `FineRule` (fallback to `Setting`). Client-side calc remains for display only; no client changes required because fine is already bundled in `amount`.
3. **Installment.amount:** set to the base installment amount (read from the existing Installment doc for member+month+year+day), not the blended total, so the installment ledger stays consistent.
4. **Fine records:** one FineTransaction per installment period (fine_amount = paid_amount = fine, status `"paid"`) when fine > 0.
5. **Ledger posting:** split the existing single `postPayment` call — post `baseAmount` to installment ledger (sourceType `"installment"`) and `fine` to fine ledger (sourceType `"fine"`, sourceId = FineTransaction._id). Both wrapped in try/catch (non-blocking), matching existing callback pattern.
6. **Traceability:** add `payment_reference: { type: String }` to FineTransaction schema, populated with the gateway transaction_id.
7. **Assumption:** the member paid enough to cover base + fine (the Due Installments card sends `amount = base + fine`). `FineTransaction.paid_amount`/`status` already support partial payments for future underpayment handling.

## Files to change
1. `src/integrations/mongodb/models/FineTransaction.ts` — add `payment_reference` field.
2. `src/app/api/aamarpay/callback/route.ts` — resolve base amount + fine per period, create FineTransaction records, set Installment.amount to base, split ledger posting into installment + fine portions.

## Implementation tasks
1. Add `payment_reference: { type: String }` to the FineTransaction schema.
2. In the callback, after `connectDB()` and inside the `isSuccessful` branch:
   - Import `FineTransaction`, `FineRule`, `Setting`, `calculatePerInstallmentFine`, `type FinePolicy`.
   - Resolve fine policy from active `FineRule` (is_active) else `Setting`.
   - For each deduped period: find existing Installment doc `{member, month, year, day?}` → `baseAmount = doc?.amount ?? installmentAmount`; compute `fine = calculatePerInstallmentFine({amount: baseAmount, dueDate, isPaid:false, ...}, currentDate, policy)`.
   - Upsert/save Installment with `amount: baseAmount` (not blended), `isPaid`, `transaction_id`, `payment_status:"paid"`, etc.
   - If `fine > 0`, create FineTransaction `{member_id, fine_rule_id, fine_amount: fine, paid_amount: fine, status:"paid", reason, applied_date, payment_date, payment_reference: transactionId}`.
3. Replace the single `postPayment({sourceType:"installment", amount: installmentAmount})` per installment with:
   - `postPayment({sourceType:"installment", sourceId: installment._id, amount: baseAmount, ...})` per installment.
   - `postPayment({sourceType:"fine", sourceId: String(fineTx._id), amount: fine, ...})` per created FineTransaction.
   - Keep both inside the existing try/catch (non-blocking).
4. Keep `GatewayTransaction` at the full `amount` (total paid) unchanged.

## Validation
- Run `npm run lint` and `npx tsc --noEmit` (no test runner configured; `installment-logic.test.ts` is unaffected since `installment-logic.ts` is not changed).
- Scenario check: member pays ৳2200 for one ৳2000 installment with ৳200 fine → Installment.amount = ৳2000, one FineTransaction(fine_amount=200, paid_amount=200, status="paid"), ledger posts ৳2000 to Member Contributions Payable and ৳200 to Fine Income.

## Open questions / out of scope
- `handlePayThisMonth` in `page.tsx` does not add fine to `amount`; fine persistence for that flow is unchanged (fine usually 0 for current month within grace). Leave as-is.
- Underpayment/partial fine collection: can use existing `FineTransaction.paid_amount`/`status` fields later; out of scope for this change.
