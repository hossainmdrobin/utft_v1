import { calculatePerInstallmentFine, InstallmentRecord, FinePolicy } from "@/app/app/dashboard/payments/installment-logic";
import { MemberDoc } from "@/models/member";

export type SettlementInput = {
  member: MemberDoc;
  installments: InstallmentRecord[];
  statementDate?: string | Date;
  finePolicy?: FinePolicy;
};

export type AuditWarning = {
  field: string;
  message: string;
  stored: number | null;
  computed: number | null;
};

export type SettlementResult = {
  sharePaid: number;
  downpayment: number;
  finePaid: number;
  admissionFee: number;
  totalPaid: number;
  shareOutstanding: number;
  downpaymentOutstanding: number;
  fineOutstanding: number;
  otherChargesOutstanding: number;
  totalOutstanding: number;
  serviceCharge: number;
  costIncurredToRemoval: number;
  totalDeductions: number;
  subtotal: number;
  netPayment: number;
  installmentsUsed: number;
  statementDate: string;
  auditWarnings: AuditWarning[];
};

function toDateOnly(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function isBlank(v: unknown): boolean {
  return v === null || v === undefined || v === "" || (typeof v === "string" && v.trim() === "");
}

export function formatTk(n: unknown): string {
  if (isBlank(n)) return "৳0.00";
  return `৳${toNum(n).toFixed(2)}`;
}

export function formatTkOrDash(n: unknown): string {
  if (isBlank(n)) return "—";
  return `৳${toNum(n).toFixed(2)}`;
}

export function formatDateBD(value: string | Date | null | undefined): string {
  if (isBlank(value)) return "—";
  const d = new Date(value as string | Date);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

export function computeSettlement(input: SettlementInput): SettlementResult {
  const { member, installments: allInstallments, statementDate: rawStatementDate, finePolicy } = input;
console.log('all installment',allInstallments)
  const statementDate = rawStatementDate ?? new Date().toISOString();
  const statementDateOnly = toDateOnly(statementDate);

  // const activeInstallments = allInstallments.filter((inst) => {
  //   const dueOnly = inst.dueDate.slice(0, 10);
  //   return dueOnly <= statementDateOnly;
  // });
  const activeInstallments = allInstallments

  const paidInstallments = activeInstallments.filter((inst) => inst.isPaid);
  const unpaidInstallments = activeInstallments.filter((inst) => !inst.isPaid);
console.log("paid Installments",paidInstallments);
  const sharePaid = paidInstallments.reduce((sum, inst) => sum + toNum(inst.amount), 0);
  const shareOutstanding = unpaidInstallments.reduce((sum, inst) => sum + toNum(inst.amount), 0);

  const fineOutstanding = unpaidInstallments.reduce(
    (sum, inst) => sum + calculatePerInstallmentFine(inst, statementDate, finePolicy),
    0,
  );

  const downpayment = toNum(member.downpayment ?? 0);
  const admissionFee = toNum(member.admissionFee ?? 0);
  const finePaid = toNum(member.finePaid ?? 0);
  const serviceCharge = toNum(member.serviceCharge ?? 0);
  const costIncurredToRemoval = toNum(member.costIncurredToRemoval ?? 0);
  const downpaymentOutstanding = toNum(member.downpaymentOutstanding ?? 0);
  const otherChargesOutstanding = toNum(member.otherChargesOutstanding ?? 0);

  const totalPaid = sharePaid + downpayment + finePaid + admissionFee;
  const totalOutstanding = shareOutstanding + downpaymentOutstanding + fineOutstanding + otherChargesOutstanding;

  const subtotal = sharePaid + downpayment;
  const totalDeductions = serviceCharge + costIncurredToRemoval + fineOutstanding + otherChargesOutstanding;
  const netPayment = subtotal - totalDeductions;

  const auditWarnings: AuditWarning[] = [];

  if (downpayment > 0 && Math.abs(downpayment - sharePaid) > 0) {
    auditWarnings.push({
      field: "downpayment",
      message: "Stored downpayment differs from computed share-paid total.",
      stored: downpayment,
      computed: sharePaid,
    });
  }

  if (admissionFee > 0) {
    auditWarnings.push({
      field: "admissionFee",
      message: "Stored admission fee present; verify against settlement records.",
      stored: admissionFee,
      computed: null,
    });
  }

  return {
    sharePaid,
    downpayment,
    finePaid,
    admissionFee,
    totalPaid,
    shareOutstanding,
    downpaymentOutstanding,
    fineOutstanding,
    otherChargesOutstanding,
    totalOutstanding,
    serviceCharge,
    costIncurredToRemoval,
    totalDeductions,
    subtotal,
    netPayment,
    installmentsUsed: activeInstallments.length,
    statementDate: statementDateOnly,
    auditWarnings,
  };
}
