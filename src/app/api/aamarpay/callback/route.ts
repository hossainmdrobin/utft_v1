import { Installment } from "@/models/Installment";
import type { InstallmentDoc } from "@/models/Installment";
import { GatewayTransaction } from "@/models/GatewayTransaction";
import { Member } from "@/models/member";
import { AuditLog } from "@/integrations/mongodb/models/AuditLog";
import { connectDB } from "@/integrations/mongodb/connection";
import { postPayment } from "@/lib/accounting/autoPost";
import { getCurrentDhakaDate } from "@/lib/date/dhaka";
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

      const memberDoc = member
        ? await Member.findOne(
            Types.ObjectId.isValid(member)
              ? { $or: [{ _id: member }, { user_id: member }] }
              : { user_id: member }
          ).lean()
        : null;
      const memberObjectId = memberDoc?._id || (member && Types.ObjectId.isValid(member) ? member : undefined);
      const changedBy = memberObjectId ? String(memberObjectId) : undefined;
      const changedByName = memberDoc?.full_name || memberDoc?.user_id || member || "system";

      let savedInstallments: InstallmentDoc[] = [];
      if (memberObjectId) {
        savedInstallments = (await Promise.all(
          periods.map(async ({ month: installmentMonth, year: installmentYear, day: installmentDay }) => {
            const query = {
              ...(memberDoc
                ? { $or: [{ member: memberDoc._id }, { member: memberDoc.user_id }] }
                : { member: memberObjectId }),
              month: installmentMonth,
              year: installmentYear,
              ...(installmentDay !== undefined ? { day: installmentDay } : {}),
            };

            const update = {
              $set: {
                transaction_id,
                payment_status: "paid",
                paid_at: new Date().toISOString(),
                amount: installmentAmount,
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

            return Installment.findOneAndUpdate(query, update, {
              upsert: true,
              new: true,
              setDefaultsOnInsert: true,
            });
          }),
        )) as InstallmentDoc[];
      } else {
        savedInstallments = await Installment.create(
          periods.map(({ month: installmentMonth, year: installmentYear, day: installmentDay }) => ({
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
          savedInstallments.map((installment) =>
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
        await Promise.all(
          savedInstallments.map(async (installment) => {
            await postPayment({
              sourceType: "installment",
              sourceId: String(installment._id),
              paymentReference: transaction_id || undefined,
              memberId: String(memberObjectId || member),
              paymentDate: installment.date || new Date().toISOString(),
              amount: installmentAmount,
              description: installment.description || `Installment payment for ${installment.month}/${installment.year}`,
              user: postingUser,
            });
          }),
        );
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
