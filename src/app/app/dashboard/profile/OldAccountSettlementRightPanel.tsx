"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatTk, formatTkOrDash } from "@/lib/settlement/settlement-calculations";
import { ShieldCheck, MinusCircle, ArrowRight } from "lucide-react";

interface OldAccountSettlementRightPanelProps {
  result: {
    sharePaid: number;
    downpayment: number;
    subtotal: number;
    serviceCharge: number;
    costIncurredToRemoval: number;
    fineOutstanding: number;
    otherChargesOutstanding: number;
    totalDeductions: number;
    netPayment: number;
  };
}

export function OldAccountSettlementRightPanel({ result }: OldAccountSettlementRightPanelProps) {
  const isRefundable = result.netPayment >= 0;

  return (
    <Card className="shadow-elegant border-border/40">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" /> Member Retirement Benefit
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-2 p-3 rounded-lg border border-border/40 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Refundable Base</p>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Share Paid</span>
                <span className="font-medium">{formatTk(result.sharePaid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Downpayment</span>
                <span className="font-medium">{formatTkOrDash(result.downpayment)}</span>
              </div>
              <div className="flex justify-between border-t border-border/40 pt-1 text-base font-bold text-foreground">
                <span>Subtotal</span>
                <span>{formatTk(result.subtotal)}</span>
              </div>
            </div>
          </div>
          <div className="space-y-2 p-3 rounded-lg border border-border/40 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-destructive">Deductions</p>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Service Charge</span>
                <span className="font-medium">{formatTkOrDash(result.serviceCharge)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Cost Incurred to Removal</span>
                <span className="font-medium">{formatTkOrDash(result.costIncurredToRemoval)}</span>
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
                <span>Total Deductions</span>
                <span>{formatTk(result.totalDeductions)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className={`rounded-lg border p-4 ${isRefundable ? "border-green-200/50 bg-green-50/40" : "border-destructive/50 bg-destructive/10"}`}>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider">
                {isRefundable ? "Net Payment (Refundable Benefit)" : "Net Payment (Payable)"}
              </span>
              <Badge variant={isRefundable ? "default" : "destructive"} className="text-xs">
                {isRefundable ? "Refundable" : "Payable"}
              </Badge>
            </div>
            <span className={`text-base font-bold ${isRefundable ? "text-green-700" : "text-destructive"}`}>
              {formatTk(result.netPayment)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Subtotal − Total Deductions
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
