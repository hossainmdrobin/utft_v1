"use client";

import { useEffect, useMemo, useState } from "react";
import { CircleDollarSign, Minus, Plus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentDhakaDate, monthArray } from "@/lib/date/dhaka";
import { useGetSettingsQuery } from "@/store/slices/settingSlice/api.setting";
import { useCreateAamarPayPaymentMutation, useGetInstallmentsQuery } from "@/store/slices/paymentSlice/api.slice";
import { useGetCurrentUserQuery } from "@/store/slices/authSlice/api.auth";

type AdvanceInstallmentsCardProps = {
  currency: (amount: number) => string;
};

function isInstallmentPaid(item: { payment_status?: string; status?: string; transaction_id?: string }): boolean {
  return (
    item.payment_status === "paid" ||
    String(item.status || "").toLowerCase() === "paid" ||
    Boolean(item.transaction_id)
  );
}

function getErrorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    if ("data" in error && error.data && typeof error.data === "object" && "error" in error.data) {
      return String((error.data as { error: unknown }).error);
    }
    if ("message" in error && typeof (error as { message: unknown }).message === "string") {
      return (error as { message: string }).message;
    }
  }
  return "Failed to initiate payment. Please try again.";
}

export function AdvanceInstallmentsCard({ currency }: AdvanceInstallmentsCardProps) {
  const currentDhaka = getCurrentDhakaDate();
  const { data: settings, isLoading: settingLoading } = useGetSettingsQuery();
  const { data: currentUserData, isLoading: userLoading } = useGetCurrentUserQuery();
  const memberId = currentUserData?.data?._id;

  const {
    data: installmentData,
    isLoading: installmentsLoading,
  } = useGetInstallmentsQuery({ member: String(memberId) }, { skip: !memberId });

  const [count, setCount] = useState<number>(1);
  const [createInstallment, { data: newInstallmentData, error: paymentError, isLoading: isPaying }] =
    useCreateAamarPayPaymentMutation();

  useEffect(() => {
    if (newInstallmentData?.paymentUrl) {
      window.location.replace(newInstallmentData.paymentUrl);
    }
  }, [newInstallmentData]);

  const defaultDueDay = Number(settings?.data?.default_due_day) || 10;
  const shareQuantity = Number(currentUserData?.data?.share_quantity) > 0 ? Number(currentUserData?.data?.share_quantity) : 1;
  const shareValue = Number(settings?.data?.share_value) || 0;
  const monthlyAmount =
    shareValue > 0
      ? shareQuantity * shareValue
      : Number(settings?.data?.default_contribution_amount) || 0;

  const startPeriod = useMemo(() => {
    const currentPeriod = currentDhaka.year * 12 + currentDhaka.month;
    const paidPeriods = (installmentData?.data || [])
      .filter((item) => isInstallmentPaid(item))
      .map((item) => (Number(item.year) || 0) * 12 + (Number(item.month) || 0));

    const maxPaidPeriod = paidPeriods.length > 0 ? Math.max(...paidPeriods) : 0;
    return Math.max(currentPeriod, maxPaidPeriod) + 1;
  }, [currentDhaka.year, currentDhaka.month, installmentData]);

  const installments = useMemo(() => {
    return Array.from({ length: Math.max(1, count) }, (_, index) => {
      const period = startPeriod + index;
      const month = ((period - 1) % 12) + 1;
      const year = Math.floor((period - 1) / 12);
      return {
        month,
        year,
        day: defaultDueDay,
      };
    });
  }, [count, startPeriod, defaultDueDay]);

  const totalAmount = monthlyAmount * installments.length;

  const handleAdvancePayment = () => {
    if (installments.length === 0 || totalAmount <= 0 || isPaying) return;
    createInstallment({
      installments: installments.map((i) => ({
        month: i.month,
        year: i.year,
        day: i.day,
      })),
      amount: totalAmount,
      description: `Advance installment payment (${installments.length} month${installments.length > 1 ? "s" : ""})`,
      name: currentUserData?.data?.full_name || currentUserData?.data?.user_id || "Member",
      status: "advance",
    });
  };

  const loading = settingLoading || userLoading || (Boolean(memberId) && installmentsLoading);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CircleDollarSign className="h-5 w-5 text-primary" /> Pay future installments in advance
        </CardTitle>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardDescription>
            Select unpaid future installments and pay them together. Only unpaid future records are eligible.
          </CardDescription>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCount(1)}
            disabled={count === 1 || isPaying}
            className="w-fit"
          >
            Reset
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Number of months</span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setCount((prev) => Math.max(1, prev - 1))}
                  disabled={count <= 1 || isPaying}
                  aria-label="Select one fewer month"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="min-w-8 text-center text-lg font-semibold">{installments.length}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setCount((prev) => prev + 1)}
                  disabled={isPaying}
                  aria-label="Select one more month"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[2, 3, 6].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant={count === preset ? "default" : "outline"}
                  onClick={() => setCount(preset)}
                  disabled={isPaying}
                >
                  {preset} months
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Selected installments</p>
            <p className="text-xl font-semibold">
              {installments.length} month{installments.length > 1 ? "s" : ""}
            </p>
            {installments.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {installments.length === 1
                  ? `${monthArray[installments[0].month - 1]} ${installments[0].year}`
                  : `${monthArray[installments[0].month - 1]} ${installments[0].year} – ${monthArray[installments[installments.length - 1].month - 1]} ${installments[installments.length - 1].year}`}
              </p>
            )}
          </div>
          <div className="text-left sm:text-right">
            <p className="text-sm text-muted-foreground">Total</p>
            <p className="text-2xl font-bold">{currency(totalAmount)}</p>
          </div>
          <Button
            type="button"
            onClick={handleAdvancePayment}
            disabled={isPaying || installments.length === 0 || totalAmount <= 0}
          >
            <ShieldCheck className="mr-2 h-4 w-4" />
            {isPaying ? "Processing..." : `Pay ${currency(totalAmount)}`}
          </Button>
        </div>

        {paymentError && (
          <p className="text-sm text-destructive">
            {getErrorMessage(paymentError)}
          </p>
        )}

        {monthlyAmount <= 0 && (
          <p className="text-xs text-amber-600">
            Monthly contribution amount is not configured in settings.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
