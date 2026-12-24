import { Installment } from "@/models/Installment";
import type { InstallmentDoc } from "@/models/Installment";
import { GatewayTransaction } from "@/models/GatewayTransaction";
import { Member } from "@/models/member";
import { AuditLog } from "@/integrations/mongodb/models/AuditLog";
import { FineTransaction } from "@/integrations/mongodb/models/FineTransaction";
import { FineRule } from "@/integrations/mongodb/models/FineRule";
import { Setting } from "@/integrations/mongodb/models/Setting";
import { connectDB } from "@/integrations/mongodb/connection";
import { postPayment } from "@/lib/accounting/autoPost";
import { getCurrentDhakaDate } from "@/lib/date/dhaka";
import { calculatePerInstallmentFine, type FinePolicy } from "@/app/app/dashboard/payments/installment-logic";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  try {
    await connectDB();
    const url = new URL(request.url);
    const formData = await request.formData();
    const status = String(formData.get("pay_status") || formData.get("status") || "").toLowerCase();
    const isSuccessful = status === "success" || status === "successful" || status === "completed";
    if (isSuccessful) {
      const transaction_id = url.searchParams.get("transactionId") || String(formData.get("mer_txnid") || formData.get("tran_id") || "");
      const amount = url.searchParams.get('amount') || String(formData.get("amount") || "");
      const member = url.searchParams.get('user_id') || String(formData.get("opt_a") || "");
      const installmentStatus = url.searchParams.get('installmentStatus');
      const description = url.searchParams.get('description');
      const { month, year } = getCurrentDhakaDate();
      const parsedInstallments = JSON.parse(url.searchParams.get('installments') || "[]");
      const installments = Array.isArray(parsedInstallments)
        ? parsedInstallments.filter(
            (installment): installment is { month: number; year: number; day?: number } =>
              Number.isInteger(installment?.month) &&
              installment.month >= 1 &&
              installment.month <= 12 &&
              Number.isInteger(installment?.year) &&
              installment.year >= 2000,
          )
        : [];
      const periods = Array.from(
        new Map(
          (installments.length > 0 ? installments : [{ month, year, day: undefined }]).map((installment) => [
            `${installment.year}-${installment.month}-${installment.day ?? "default"}`,
            installment,
          ]),
        ).values(),
      );
      const normalizedStatus = installmentStatus === "due" || installmentStatus === "regular" || installmentStatus === "advance"
        ? installmentStatus
        : (installments.length === 0 ? "regular" : "advance");
      const installmentAmount = Number(amount) / Math.max(periods.length, 1);
      const currentDate = new Date().toISOString();

      const fineRuleDoc = await FineRule.findOne({ is_active: true }).lean();
      let finePolicy: FinePolicy = {};
      let fineRuleId: string | undefined;
      if (fineRuleDoc) {
        fineRuleId = String(fineRuleDoc._id);
        finePolicy = {
          fine_enabled: true,
          fine_type: fineRuleDoc.fine_type,
          fine_value: fineRuleDoc.fine_value,
          grace_period_days: fineRuleDoc.grace_period_days,
          max_fine_amount: fineRuleDoc.max_fine_amount ?? null,
          is_cumulative: fineRuleDoc.is_cumulative,
          cumulative_frequency: fineRuleDoc.cumulative_frequency,
        };
      } else {
        const settingDoc = await Setting.findOne({}).lean();
        if (settingDoc) {
          finePolicy = {
            fine_enabled: settingDoc.fine_enabled,
            fine_type: settingDoc.fine_type,
            fine_value: settingDoc.fine_value,
          };
        }
      }

      const memberDoc = member
        ? await Member.findOne(
            Types.ObjectId.isValid(member)
              ? { $or: [{ _id: member }, { user_id: member }] }
              : { user_id: member }
          ).lean()
        : null;
      const memberObjectId = memberDoc?._id;
      const changedBy = memberObjectId ? String(memberObjectId) : undefined;
      const changedByName = memberDoc?.full_name || memberDoc?.user_id || member || "system";

      type SavedInstallment = { installment: InstallmentDoc; baseAmount: number };
      let savedInstallments: SavedInstallment[] = [];
      const fineTxs: Array<{ _id: Types.ObjectId; fine_amount: number; payment_date?: string; reason?: string }> = [];

      if (memberObjectId) {
        savedInstallments = (await Promise.all(
          periods.map(async ({ month: installmentMonth, year: installmentYear, day: installmentDay }) => {
            const query = {
              member: memberDoc._id,
              month: installmentMonth,
              year: installmentYear,
              ...(installmentDay !== undefined ? { day: installmentDay } : {}),
            };

            const existing = await Installment.findOne(query).lean();
            const baseAmount = existing?.amount ?? installmentAmount;

            const dueDate = `${installmentYear}-${String(installmentMonth).padStart(2, "0")}-${String(installmentDay ?? 10).padStart(2, "0")}`;
            const fine = calculatePerInstallmentFine(
              {
                id: `${installmentYear}-${installmentMonth}-${installmentDay ?? "default"}`,
                memberId: String(memberObjectId),
                period: `${installmentYear}-${String(installmentMonth).padStart(2, "0")}`,
                dueDate,
                amount: baseAmount,
                status: normalizedStatus,
                isPaid: false,
                createdAt: currentDate,
                updatedAt: currentDate,
              },
              currentDate,
              finePolicy,
            );

            const update = {
              $set: {
                isPaid: true,
                transaction_id,
                payment_status: "paid",
                paid_at: new Date().toISOString(),
                amount: baseAmount,
                member: memberObjectId,
                month: installmentMonth,
                year: installmentYear,
                day: installmentDay ?? undefined,
                status: normalizedStatus,
                date: new Date().toISOString(),
                method: "aamarpay",
                description: description || `Installment payment for ${installmentMonth}/${installmentYear}`,
              },
            };

            const saved = await Installment.findOneAndUpdate(query, update, {
              upsert: true,
              new: true,
              setDefaultsOnInsert: true,
            });

            if (fine > 0) {
              const fineTx = await FineTransaction.create({
                member_id: String(memberObjectId),
                fine_rule_id: fineRuleId,
                fine_amount: fine,
                paid_amount: fine,
                status: "paid",
                reason: `Fine for installment ${installmentMonth}/${installmentYear}`,
                applied_date: currentDate,
                payment_date: currentDate,
                payment_reference: transaction_id || undefined,
              });
              fineTxs.push(fineTx);
            }

            return { installment: saved as InstallmentDoc, baseAmount };
          }),
        )) as SavedInstallment[];
      } else {
        savedInstallments = await Installment.create(
          periods.map(({ month: installmentMonth, year: installmentYear, day: installmentDay }) => ({
            isPaid: true,
            transaction_id,
            payment_status: "paid",
            paid_at: new Date().toISOString(),
            amount: installmentAmount,
            member,
            month: installmentMonth,
            year: installmentYear,
            day: installmentDay ?? undefined,
            status: normalizedStatus,
            date: new Date().toISOString(),
            method: "aamarpay",
            description: description || `Installment payment for ${installmentMonth}/${installmentYear}`,
          })),
        );
      }

      try {
        await Promise.all(
          savedInstallments.map(({ installment }) =>
            AuditLog.create({
              table_name: "Installment",
              record_id: String(installment._id),
              action: "UPDATE",
              action_type: "installment_payment",
              description: `Installment paid for member ${changedByName} via aamarpay: ${transaction_id}`,
              changed_by: changedBy,
              changed_at: new Date().toISOString(),
              new_data: {
                transaction_id,
                amount: installmentAmount,
                month: installment.month,
                year: installment.year,
                status: normalizedStatus,
              },
            }),
          ),
        );
      } catch (e) {
        console.log("Audit log error:", e);
      }

      if (transaction_id && memberObjectId) {
        await GatewayTransaction.create({
          transaction_id,
          member: String(memberObjectId),
          amount: Number(amount),
          description: description || "",
          status: "success",
        });
      }

      const postingUser = {
        _id: memberObjectId ? String(memberObjectId) : undefined,
        id: memberObjectId ? String(memberObjectId) : undefined,
        full_name: memberDoc?.full_name || memberDoc?.user_id || "system",
        user_id: memberDoc?.user_id,
        role: memberDoc?.role || "member",
      };

      try {
        await Promise.all([
          ...savedInstallments.map(({ installment, baseAmount }) =>
            postPayment({
              sourceType: "installment",
              sourceId: String(installment._id),
              paymentReference: transaction_id || undefined,
              memberId: String(memberObjectId || member),
              paymentDate: installment.date || new Date().toISOString(),
              amount: baseAmount,
              description: installment.description || `Installment payment for ${installment.month}/${installment.year}`,
              user: postingUser,
            }),
          ),
          ...fineTxs.map((fineTx) =>
            postPayment({
              sourceType: "fine",
              sourceId: String(fineTx._id),
              paymentReference: transaction_id || undefined,
              memberId: String(memberObjectId || member),
              paymentDate: fineTx.payment_date || currentDate,
              amount: fineTx.fine_amount,
              description: fineTx.reason || "Fine payment",
              user: postingUser,
            }),
          ),
        ]);
      } catch (e) {
        console.error("Auto-post journal entry error (non-blocking):", e);
        try {
          await AuditLog.create({
            table_name: "JournalEntry",
            record_id: transaction_id || "aamarpay-callback",
            action: "AUTO_POST_FAILED",
            description: `Auto-post journal entry failed for AamarPay payment: ${e instanceof Error ? e.message : String(e)}`,
            changed_by: changedBy,
            changed_at: new Date().toISOString(),
          });
        } catch (logErr) {
          console.error("Audit log error:", logErr);
        }
      }
    }
    return NextResponse.redirect(`${baseUrl}/app/dashboard/payments`, 303);
  } catch (error) {
    console.error("Error processing AamarPay callback:", error);
    try {
      await AuditLog.create({
        table_name: "Payment",
        record_id: "callback-error",
        action: "CALLBACK_FAILED",
        description: `AamarPay callback failed: ${error instanceof Error ? error.message : String(error)}`,
        changed_at: new Date().toISOString(),
      });
    } catch (e) {
      console.log("Audit log error:", e);
    }
    return NextResponse.redirect(`${baseUrl}/app/dashboard/payments`, 303);
  }
}
