import { connectDB } from "@/integrations/mongodb/connection";
import { Account } from "@/models/Account";
import { JournalEntry } from "@/models/JournalEntry";
import { createTransaction } from "@/lib/accounting/transactions";
import { seedAccounts } from "@/lib/accounting/seedAccounts";
import { getCurrentDhakaDate } from "@/lib/date/dhaka";
import { Setting } from "@/integrations/mongodb/models/Setting";
import { Member } from "@/models/member";
import { Installment } from "@/models/Installment";
import { ShareReceivable } from "@/integrations/mongodb/models/ShareReceivable";
import { FineTransaction } from "@/integrations/mongodb/models/FineTransaction";
import { MonthlyDonation } from "@/integrations/mongodb/models/MonthlyDonation";
import { MemberCharge } from "@/integrations/mongodb/models/MemberCharge";
import { Types } from "mongoose";

const AccountModel = Account as any;
const JournalEntryModel = JournalEntry as any;

const DEFAULT_CASH_CODE = "1211";

const CREDIT_ACCOUNT_BY_SOURCE: Record<string, { code: string; name: string; type: string }> = {
  installment: { code: "2101", name: "Member Contributions Payable", type: "liability" },
  share: { code: "3101", name: "Share Capital", type: "equity" },
  fine: { code: "4101", name: "Fine Income", type: "income" },
  donation: { code: "4102", name: "Donation Income", type: "income" },
  charge: { code: "2101", name: "Member Contributions Payable", type: "liability" },
};

const SOURCE_MODELS: Record<string, any> = {
  installment: Installment,
  share: ShareReceivable,
  fine: FineTransaction,
  donation: MonthlyDonation,
  charge: MemberCharge,
};

export interface PostPaymentInput {
  sourceType: "installment" | "share" | "fine" | "donation" | "charge";
  sourceId: string;
  paymentReference?: string;
  memberId: string;
  paymentDate: Date | string;
  amount: number;
  description: string;
  user: { _id?: string; id?: string; full_name?: string; user_id?: string; role?: string };
  lines?: Array<{ accountId: string; debit: number; credit: number; description?: string }>;
}

export interface PostPaymentResult {
  journalEntry: any;
  isDuplicate: boolean;
}

function sourceMemberField(sourceType: string): string {
  return sourceType === "installment" ? "member" : "member_id";
}

export async function postPayment(input: PostPaymentInput): Promise<PostPaymentResult> {
  await connectDB();
  await seedAccounts();

  const { sourceType, sourceId, paymentReference, memberId, paymentDate, amount, description, user, lines: overrideLines } = input;

  if (!sourceType || !sourceId) {
    throw new Error("Source type and source ID are required");
  }
  if (!amount || Number(amount) <= 0) {
    throw new Error("Amount must be greater than zero");
  }
  if (!memberId) {
    throw new Error("Member ID is required");
  }
  if (!user || (!user._id && !user.id)) {
    throw new Error("User is required");
  }

  const SourceModel = SOURCE_MODELS[sourceType];
  if (!SourceModel) {
    throw new Error(`Unknown source type: ${sourceType}`);
  }

  const sourceRecord = await SourceModel.findById(sourceId).lean();
  if (!sourceRecord) {
    throw new Error(`${sourceType} record not found: ${sourceId}`);
  }

  const memberField = sourceMemberField(sourceType);
  const sourceMember = sourceRecord[memberField];
  const sourceMemberStr = sourceMember ? (sourceMember._id ? String(sourceMember._id) : String(sourceMember)) : "";
  if (sourceMemberStr && sourceMemberStr !== String(memberId)) {
    const matches = await Member.findOne({
      $or: [
        { _id: Types.ObjectId.isValid(sourceMemberStr) ? sourceMemberStr : undefined, user_id: memberId },
        { _id: Types.ObjectId.isValid(memberId) ? memberId : undefined, user_id: sourceMemberStr },
      ].filter((q): q is { _id: string; user_id: string } => q._id !== undefined),
    }).lean();
    if (!matches) {
      throw new Error(`Member mismatch: source belongs to ${sourceMemberStr}, expected ${memberId}`);
    }
  }

  const dhakaDate = getCurrentDhakaDate(paymentDate instanceof Date ? paymentDate : new Date(paymentDate));
  const dateStr = `${dhakaDate.year}-${String(dhakaDate.month).padStart(2, "0")}-${String(dhakaDate.day).padStart(2, "0")}`;
  const ref = paymentReference || Number(amount).toFixed(2);
  const idempotencyKey = `${sourceType}:${sourceId}:${ref}:${dateStr}`;

  const existing = await JournalEntryModel.findOne({ reference: idempotencyKey, status: "posted" }).lean();
  if (existing) {
    return { journalEntry: existing, isDuplicate: true };
  }

  let lines: Array<{ account: string; debit: number; credit: number; description?: string }>;

  if (sourceType === "installment") {
    // Installment postings must be trusted from server-side config.
    // Requirements: ignore any `overrideLines` from the request.
    const setting = await Setting.findOne({}).sort({ created_at: 1 }).lean();
    const config = setting?.installmentAccounting;
    let debitAccountId = config?.debitAccount ? String(config.debitAccount) : null;
    let creditAccountId = config?.creditAccount ? String(config.creditAccount) : null;

    let debitAccount: any = null;
    let creditAccount: any = null;

    if (debitAccountId && creditAccountId && debitAccountId !== creditAccountId) {
      const [dAcc, cAcc] = await Promise.all([
        AccountModel.findById(debitAccountId).lean(),
        AccountModel.findById(creditAccountId).lean(),
      ]);
      if (
        dAcc &&
        cAcc &&
        dAcc.isActive &&
        cAcc.isActive &&
        dAcc.type === "asset" &&
        (cAcc.type === "liability" || cAcc.type === "equity")
      ) {
        debitAccount = dAcc;
        creditAccount = cAcc;
      }
    }

    if (!debitAccount || !creditAccount) {
      const [defaultDebit, defaultCredit] = await Promise.all([
        AccountModel.findOne({ code: DEFAULT_CASH_CODE }).lean(),
        AccountModel.findOne({ code: CREDIT_ACCOUNT_BY_SOURCE.installment.code }).lean(),
      ]);
      if (!defaultDebit) throw new Error(`Default debit account not found: ${DEFAULT_CASH_CODE}`);
      if (!defaultCredit) throw new Error(`Default credit account not found: ${CREDIT_ACCOUNT_BY_SOURCE.installment.code}`);
      debitAccount = defaultDebit;
      creditAccount = defaultCredit;
      debitAccountId = String(defaultDebit._id);
      creditAccountId = String(defaultCredit._id);
    }

    lines = [
      { account: debitAccountId, debit: Number(amount), credit: 0, description: `${debitAccount.name || "Cash at Bank"} - ${description}` },
      { account: creditAccountId, debit: 0, credit: Number(amount), description: `${creditAccount.name || "Member Contributions Payable"} - ${description}` },
    ];
  } else {
    if (overrideLines && overrideLines.length > 0) {
      lines = overrideLines.map((l) => ({
        account: l.accountId,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        description: l.description,
      }));
    } else {
      const creditInfo = CREDIT_ACCOUNT_BY_SOURCE[sourceType];
      if (!creditInfo) {
        throw new Error(`No default mapping for source type: ${sourceType}`);
      }

      const cashAccount = await AccountModel.findOne({ code: DEFAULT_CASH_CODE }).lean();
      const creditAccount = await AccountModel.findOne({ code: creditInfo.code }).lean();
      if (!cashAccount) {
        throw new Error(`Cash account not found: ${DEFAULT_CASH_CODE}`);
      }
      if (!creditAccount) {
        throw new Error(`Credit account not found: ${creditInfo.code}`);
      }

      lines = [
        { account: String(cashAccount._id), debit: Number(amount), credit: 0, description: `Cash at Bank - ${description}` },
        { account: String(creditAccount._id), debit: 0, credit: Number(amount), description: `${creditInfo.name} - ${description}` },
      ];
    }
  }

  let validMemberId: string | undefined = Types.ObjectId.isValid(memberId) ? memberId : undefined;
  if (!validMemberId && memberId) {
    const m = await Member.findOne({ user_id: memberId }).select("_id").lean();
    if (m?._id) validMemberId = String(m._id);
  }

  const entry = await createTransaction(
    {
      date: paymentDate,
      reference: idempotencyKey,
      member: validMemberId,
      description,
      lines,
      status: "posted",
    },
    user,
  );

  return { journalEntry: entry, isDuplicate: false };
}
