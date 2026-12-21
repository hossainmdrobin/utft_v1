import { connectDB } from "@/integrations/mongodb/connection";
import { Member } from "@/integrations/mongodb/models/Member";
import { Setting } from "@/integrations/mongodb/models/Setting";
import { Installment } from "@/models/Installment";
import { getCurrentDhakaDate } from "@/lib/date/dhaka";
import { MonthlyInstallmentCornSchema } from "@/models/MonthlyInstallmentCorn";

export type MonthlyInstallmentResult =
  | { ran: false; reason: "not_due_day"; today: ReturnType<typeof getCurrentDhakaDate> }
  | { ran: true; created: number; month: number; year: number };

export async function createMonthlyInstallments(): Promise<MonthlyInstallmentResult> {
  await connectDB();
  const today = getCurrentDhakaDate();
  try {

    const setting = await Setting.findOne({}).sort({ created_at: 1 }).lean();

    if (!setting || setting.default_due_day !== today.day) {
      return { ran: false, reason: "not_due_day", today };
    }

    const members = await Member.find({}).select("_id share_quantity").lean();
    const paidMemberIds = await Installment.distinct("member", {
      month: today.month,
      year: today.year,
    });
    const paidMemberIdSet = new Set(paidMemberIds.map(String));
    const unpaidMembers = members
      .filter((member) => !paidMemberIdSet.has(String(member._id)))
      .map(({ _id, share_quantity }) => ({
        _id,
        share_quantity,
      }));
      
    if (unpaidMembers.length === 0) {
      return { ran: true, created: 0, month: today.month, year: today.year };
    }

    const result = await Installment.bulkWrite(
      unpaidMembers.map((member) => ({
        updateOne: {
          filter: { member: member._id, month: today.month, year: today.year },
          update: {
            $setOnInsert: {
              member: member._id,
              month: today.month,
              year: today.year,
              day: setting.default_due_day,
              status: "due",
              isPaid: false,
              amount: setting.default_contribution_amount * member.share_quantity,
              currency: setting.currency_code,
              description: `Monthly installment for ${today.month}/${today.year}`,
              method: "scheduled",
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );

    await MonthlyInstallmentCornSchema.create({ success: true, ...today })

    return { ran: true, created: result.upsertedCount, month: today.month, year: today.year };

  } catch (e) {
    await MonthlyInstallmentCornSchema.create({ success: false, ...today })
    return { ran: false, reason: "not_due_day", today };
    console.log(e)
  }

}