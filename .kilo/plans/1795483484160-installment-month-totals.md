# Plan: Show Total Paid and Total Due on Installment Page

## Problem Summary
On the Installments management page (`src/app/app/dashboard/installments/page.tsx`), admins need visibility into the overall financial picture for the selected month:
1. Total paid amount across all eligible members for that month.
2. Total due amount across all eligible members for that month.
3. Single member installment calculation: `Single member installment = member.share_quantity * setting.share_value`.
4. Consistent table display showing both paid and unpaid members for the selected month.

---

## Technical Context & Decisions

1. **Member Eligibility Scope**:
   - Totals and expected installments consider approved active members (`stage === "approved"` and `share_quantity > 0`), aligned with conventions in `Dashboard.tsx` and `MembersTable.tsx`.
   - Any historical installment documents recorded in the database for non-approved members in that month are preserved and displayed in the table so that no real payment record is hidden.

2. **Formulas & Calculation Logic**:
   - `shareValue = Number(settings?.data?.share_value) || 0`
   - For each member $m$:
     - Expected monthly installment $E_m = (\text{member.share\_quantity} \text{ or } 0) \times \text{shareValue}$.
     - If member has paid installment for that month (`payment_status === "paid"` or `status === "paid"` or `transaction_id` present):
       - $\text{Paid}_m = \text{recorded amount (defaulting to } E_m \text{ if not set)}$
       - $\text{Due}_m = \max(0, E_m - \text{Paid}_m)$
     - If member has no paid installment:
       - $\text{Paid}_m = 0$
       - $\text{Due}_m = E_m$
   - Aggregates for Selected Month:
     - $\text{Total Expected} = \sum E_m$
     - $\text{Total Paid} = \sum \text{Paid}_m$
     - $\text{Total Due} = \sum \text{Due}_m$

3. **UI Layout**:
   - Stat cards placed between the month/filter headers and the results table:
     - **Total Expected / Receivable**: Formatted amount + subtext indicating number of approved members.
     - **Total Paid**: Formatted amount (green accent) + subtext with count of members paid.
     - **Total Due**: Formatted amount (amber/red accent) + subtext with count of members due.
   - Comprehensive Table:
     - Merges recorded installments from database with virtual unpaid installments for approved members who have not yet paid for that month.
     - Calculates status badge dynamically (`PAID`, `DUE`, `OVERDUE`, `UPCOMING`) based on `default_due_day` and current Dhaka date.
     - Status filter buttons (`ALL`, `PAID`, `DUE`, `OVERDUE`, `UPCOMING`) filter across all members.

---

## Affected Files
- `src/app/app/dashboard/installments/page.tsx` — Main installment page component.

---

## Step-by-Step Implementation Tasks

### 1. Integrate `useGetMembersQuery` in `InstallmentsPage`
- Import `useGetMembersQuery` from `@/store/slices/memberSlice/api.member`.
- Call `useGetMembersQuery({ stage: "approved" }, { skip: !isAdmin })`.
- Update loading state: `const loading = userLoading || settingsLoading || installmentsLoading || membersLoading;`.

### 2. Implement Summary Totals & Virtual Row Merging in `useMemo`
- Parse `shareValue = Number(settings?.data?.share_value) || 0`.
- Parse `defaultDueDay = Number(settings?.data?.default_due_day) || 10`.
- Filter approved members from `membersData?.data`:
  ```ts
  const approvedMembers = (membersData?.data ?? []).filter(
    (m: any) => m.stage === "approved" && (Number(m.share_quantity) || 0) > 0
  );
  ```
- Build lookup map of existing installments for the selected month keyed by member ID:
  ```ts
  const installmentByMemberId = new Map<string, Installment>();
  for (const doc of (installmentData?.data ?? [])) {
    const mId = typeof doc.member === "object" && doc.member !== null ? String(doc.member._id) : String(doc.member ?? "");
    if (mId) installmentByMemberId.set(mId, doc);
  }
  ```
- Calculate:
  - `totalExpected`, `totalPaid`, `totalDue`, `paidCount`, `dueCount`.
- Construct merged list of row records:
  - For each approved member, use existing installment record if present; otherwise generate virtual unpaid installment record (`status: "UNPAID"`, amount: `member.share_quantity * shareValue`, dueDate: `${selectedYear}-${selectedMonth}-${defaultDueDay}`).
  - Add any recorded installment from `installmentData?.data` whose member is not in the approved member map to avoid dropping existing payment records.
  - Apply `statusFilter` to the unified row list.

### 3. Add Stat Cards to the Page
- Render a 3-card grid above the Results card:
  - **Total Expected**: Currency formatted `totalExpected`, icon `DollarSign` or `Calculator`, subtext `"${approvedMembers.length} approved members"`.
  - **Total Paid**: Currency formatted `totalPaid`, icon `CheckCircle2`, subtext `"${paidCount} members paid"`.
  - **Total Due**: Currency formatted `totalDue`, icon `AlertTriangle`, subtext `"${dueCount} members pending"`.
- Use existing Card, CardHeader, CardTitle, and CardContent primitives.

### 4. Verification & Testing
- Run `npx tsc --noEmit` to verify type safety.
- Run `npm run lint` on the modified file to adhere to project linting rules.
- Manually verify across months:
  - Selected month with advance payments: verify total paid reflects recorded amounts and total due reflects remaining unpaid members.
  - Selected future month: verify total due reflects all approved members $\times (\text{share\_quantity} \times \text{share\_value})$.
  - Changing filters (`ALL`, `PAID`, `DUE`) filters the table rows without affecting the header stat cards.
