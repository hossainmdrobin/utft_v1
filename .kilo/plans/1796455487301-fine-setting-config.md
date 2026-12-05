# Plan: Update Fine Setting Configuration

## Goal
Allow admin to configure automatic fine calculation in three modes:
1. **Percentage of installment** — fine = installment_amount × fine_value / 100
2. **Fixed amount per share** — fine = fine_value × member.share_quantity
3. **Fixed amount per installment** — fine = fine_value (flat)

Where installment_amount = member.share_quantity × setting.share_value.

## Affected Boundaries
- MongoDB `Setting` model (single source of truth for org-wide settings)
- FineSection UI on the Settings page
- Fine calculation logic used by the payments dashboard
- FinePolicy construction in the payments page

## Files to Change

| File | Change |
|------|--------|
| `src/integrations/mongodb/models/Setting.ts` | Replace `fine_per_share` (bool) + `amount` (number) with `fine_type` (enum) + `fine_value` (number) |
| `src/models/settingAndStates.ts` | Add `fine_type` and `fine_value` to `SettingInput` interface; remove `fine_per_share`/`amount` if present |
| `src/app/app/dashboard/settings/components/FineSection.tsx` | Rewrite: enable toggle + fine type radio (3 modes) + fine value input + save |
| `src/app/app/dashboard/payments/installment-logic.ts` | Extend `FinePolicy` with `fineType: "percentage" \| "fixed_per_share" \| "fixed_per_installment"` + `shareQuantity?: number`; update `normalizePolicy` and `calculatePerInstallmentFine` |
| `src/app/app/dashboard/payments/page.tsx` | Build finePolicy from `settings.fine_type`/`settings.fine_value`; pass `shareQuantity` from current member |
| `src/app/app/dashboard/payments/installment-logic.test.ts` | Add tests for all three fine modes |

## Design Decisions

### Schema
- `fine_type`: `"percentage" \| "fixed_per_share" \| "fixed_per_installment"`, default `"fixed_per_installment"` (preserves current fixed-flat behavior)
- `fine_value`: `number`, default `200` (matches current `amount` default)
- `fine_enabled`: kept unchanged (bool, default true)
- Remove `fine_per_share` and `amount` from schema (superseded by `fine_type`/`fine_value`); existing DB documents may retain them but they will be ignored by code

### Calculation (installment-logic.ts)
- `percentage`: `baseFine = installment.amount × (fineValue / 100)` — already supported, just needs wiring from settings
- `fixed_per_installment`: `baseFine = fineValue` — current behavior
- `fixed_per_share`: `baseFine = fineValue × shareQuantity` — NEW; `shareQuantity` defaults to 1 when unavailable (matches `MemberInstallmentsSection.tsx:92` pattern)
- Grace period, cumulative, max fine amount remain unchanged (hardcoded defaults as today)

### FinePolicy type
Add `fineType: "percentage" \| "fixed_per_share" \| "fixed_per_installment"` and optional `shareQuantity?: number`. Keep backward-compatible aliases (`fine_type`, `fineValue`, `fine_value`, `amount`) in `normalizePolicy` for any external callers.

### UI (FineSection)
- Enable/Disable toggle (unchanged)
- Radio group for fine type:
  - "Percentage of installment" → fine_type `percentage`, input label "Fine %"
  - "Fixed amount per share" → fine_type `fixed_per_share`, input label "Fine per share (৳)"
  - "Fixed amount per installment" → fine_type `fixed_per_installment`, input label "Fine per installment (৳)"
- Number input for fine value (min 0)
- Save button (admin only), disabled during save
- Follow existing `SerialShareSection.tsx` pattern: react-hook-form + zod + shadcn/ui Form components

### Out of scope
- `src/components/settings/ContributionSettings.tsx` — separate Supabase-based fine rules system, not part of the MongoDB Settings page
- `FineRule` model / fine_rules API — no dedicated routes exist; fine rules are read from Supabase in payments page (active rule overrides settings fine config)
- Grace period / cumulative / max fine amount UI — calculation supports them but they are not in the user's specification

## Tasks

1. **Setting schema**: Replace `fine_per_share`/`amount` with `fine_type` + `fine_value` in `Setting.ts`
2. **SettingInput interface**: Add `fine_type` + `fine_value` in `settingAndStates.ts`
3. **FineSection UI**: Rewrite with fine type radio group and fine value input
4. **FinePolicy type**: Extend in `installment-logic.ts` with new fineType values + shareQuantity
5. **normalizePolicy**: Read `fine_type`/`fine_value` from settings/policy; default fine_type to `fixed_per_installment`
6. **calculatePerInstallmentFine**: Implement `fixed_per_share` branch using `shareQuantity`
7. **Payments page**: Construct finePolicy from `settings.fine_type`/`settings.fine_value` + `currentUserData.share_quantity`
8. **Tests**: Add unit tests for percentage, fixed_per_share, fixed_per_installment modes
9. **Validate**: Run `npm run lint` and `npx tsc --noEmit`

## Validation Plan
- `npm run lint` — must pass
- `npx tsc --noEmit` — must pass
- Existing `installment-logic.test.ts` tests must still pass; new tests for all three fine modes
- Manual: Settings page fine section saves fine_type/fine_value; payments page reflects configured fine in summary

## Open Questions (resolved by plan)
- `share_quantity` is per-member (on Member model), not on Setting — it is sourced from `currentUserData.share_quantity` in the payments page at fine-calc time, not stored in settings.