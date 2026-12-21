"use client";

import { useState } from "react";
import { useGetInstallmentsQuery } from "@/store/slices/paymentSlice/api.slice";
import { mapInstallmentToRecord } from "@/app/app/dashboard/payments/installment-logic";
import { getCurrentDhakaDate } from "@/lib/date/dhaka";
import { computeSettlement, formatDateBD, formatTk } from "@/lib/settlement/settlement-calculations";
import { OldAccountSettlementLeftPanel } from "./OldAccountSettlementLeftPanel";
import { OldAccountSettlementRightPanel } from "./OldAccountSettlementRightPanel";
import { TransferAuditNoteBanner } from "./TransferAuditNoteBanner";
import { MemberDoc } from "@/models/member";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const RETIREMENT_STAGES = ["retired", "closed", "inactive"];

interface OldAccountSettlementSectionProps {
  member: MemberDoc;
}

export function OldAccountSettlementSection({ member }: OldAccountSettlementSectionProps) {
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, error: queryError } = useGetInstallmentsQuery({ member: member._id }, { skip: !member._id });
// console.log(data,"USER INSTALLMENTS")
  if (queryError) {
    setError("Failed to load installment records.");
  }

  const statementDate = member.statementDate
    ? new Date(member.statementDate).toISOString().slice(0, 10)
    : `${getCurrentDhakaDate().year}-${String(getCurrentDhakaDate().month).padStart(2, "0")}-${String(getCurrentDhakaDate().day).padStart(2, "0")}`;

  let result: ReturnType<typeof computeSettlement> | null = null;

  if (!isLoading && !queryError && data?.data) {
    try {
      const installmentRecords = data.data.map((doc: Record<string, unknown>) =>
        mapInstallmentToRecord(doc),
      );
      result = computeSettlement({
        member,
        installments: installmentRecords,
        statementDate,
      });
      console.log('the result',result)
    } catch (err) {
      setError("Failed to compute settlement figures.");
      toast({
        variant: "destructive",
        title: "Settlement Calculation Failed",
        description: err instanceof Error ? err.message : "An unknown error occurred.",
      });
    }
  }

  if (isLoading) {
    return (
      <Card className="shadow-elegant border-border/40">
        <CardContent className="p-8 flex flex-col items-center justify-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading settlement details…</p>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="shadow-elegant border-border/40 border-destructive/50 bg-destructive/5">
        <CardContent className="p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-destructive">Unable to load settlement details</p>
              <p className="text-xs text-muted-foreground mt-1">{error}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="text-xl font-bold text-foreground">Old Account &amp; Retirement Settlement</h3>
          <p className="text-sm text-muted-foreground">
            Settlement as of {formatDateBD(statementDate)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs capitalize">
            {member.stage}
          </Badge>
          <span className="text-xs text-muted-foreground">{result?.installmentsUsed ?? 0} installment(s) settled</span>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <OldAccountSettlementLeftPanel member={member} result={result!} />
        <OldAccountSettlementRightPanel result={result!} />
      </div>

      <TransferAuditNoteBanner transferNote={member.transferNote ?? undefined} auditWarnings={result?.auditWarnings} />
    </section>
  );
}
