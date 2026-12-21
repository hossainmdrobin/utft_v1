"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTk, formatTkOrDash, formatDateBD, isBlank } from "@/lib/settlement/settlement-calculations";
import { MemberDoc } from "@/models/member";
import { Clock, User, Hash, Building } from "lucide-react";

interface OldAccountSettlementLeftPanelProps {
  result: {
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
    installmentsUsed: number;
    statementDate: string;
  };
  member: MemberDoc;
}

export function OldAccountSettlementLeftPanel({ result, member }: OldAccountSettlementLeftPanelProps) {
  const userId = isBlank(member.user_id) ? "—" : member.user_id;
  const memberName = member.full_name || "—";
  const totalShare = member.share_quantity ?? 0;

  return (
    <Card className="shadow-elegant border-border/40">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <Building className="h-5 w-5 text-primary" /> Individual Payment Details
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm border-b border-border/40 pb-3 mb-3">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Statement Date</p>
            <p className="text-foreground font-medium">{formatDateBD(result.statementDate)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Member ID</p>
            <p className="text-foreground font-medium">{userId}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Member Name</p>
            <p className="text-foreground font-medium">{memberName}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Share</p>
            <p className="text-foreground font-medium">{totalShare}</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between border-b border-border/40 pb-2">
            <span className="text-xs text-muted-foreground">Installments Used</span>
            <span className="text-xs font-medium">{result.installmentsUsed}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-2 p-3 rounded-lg border border-border/40 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Total Payment Details</p>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Share Paid</span>
                <span className="font-medium">{formatTk(result.sharePaid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Downpayment</span>
                <span className="font-medium">{formatTkOrDash(result.downpayment)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Fine Paid</span>
                <span className="font-medium">{formatTk(result.finePaid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Admission Fee</span>
                <span className="font-medium">{formatTkOrDash(result.admissionFee)}</span>
              </div>
              <div className="flex justify-between border-t border-border/40 pt-1 text-base font-bold text-foreground">
                <span>Total Paid</span>
                <span>{formatTk(result.totalPaid)}</span>
              </div>
            </div>
          </div>
          <div className="space-y-2 p-3 rounded-lg border border-border/40 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-destructive">Outstanding Details</p>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Share Outstanding</span>
                <span className="font-medium">{formatTk(result.shareOutstanding)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Downpayment Outstanding</span>
                <span className="font-medium">{formatTkOrDash(result.downpaymentOutstanding)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Fine Outstanding</span>
                <span className="font-medium">{formatTk(result.fineOutstanding)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Other Charges Outstanding</span>
                <span className="font-medium">{formatTkOrDash(result.otherChargesOutstanding)}</span>
              </div>
              <div className="flex justify-between border-t border-border/40 pt-1 text-base font-bold text-destructive">
                <span>Total Outstanding</span>
                <span>{formatTk(result.totalOutstanding)}</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
