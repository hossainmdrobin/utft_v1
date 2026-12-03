"use client";

import { useMemo, useState } from "react";
import { DollarSign, CheckCircle2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetCurrentUserQuery } from "@/store/slices/authSlice/api.auth";
import { useGetSettingsQuery } from "@/store/slices/settingSlice/api.setting";
import { useGetMembersQuery } from "@/store/slices/memberSlice/api.member";
import { useGetInstallmentsQuery, type Installment } from "@/store/slices/paymentSlice/api.slice";
import { getCurrentDhakaDate, monthArray } from "@/lib/date/dhaka";
import { getInstallmentStatus, mapInstallmentToRecord, type InstallmentRecord } from "../payments/installment-logic";

type StatusFilter = "ALL" | "PAID" | "DUE" | "OVERDUE" | "UPCOMING";

interface MemberItem {
  _id: string;
  stage?: string;
  share_quantity?: number;
  full_name?: string;
}

function getMemberIdFromDoc(doc: Installment): string {
  if (typeof doc.member === "object" && doc.member !== null && "_id" in doc.member) {
    return String(doc.member._id);
  }
  if (typeof doc.member === "string") {
    return doc.member;
  }
  return "";
}

function getMemberNameFromDoc(doc: Installment): string | undefined {
  if (typeof doc.member === "object" && doc.member !== null && "full_name" in doc.member) {
    const name = doc.member.full_name;
    if (typeof name === "string") return name;
  }
  return undefined;
}

function parseMonthKey(monthKey: string): { year: number; month: number } {
  const [yearStr, monthStr] = monthKey.split("-");
  return {
    year: Number(yearStr),
    month: Number(monthStr),
  };
}

function getStatusBadgeVariant(status: string) {
  status = status.toUpperCase();
  switch (status) {
    case "PAID":
      return "default";
    case "OVERDUE":
      return "destructive";
    case "DUE":
      return "secondary";
    case "UPCOMING":
      return "secondary";
    default:
      return "outline";
  }
}

function formatPaidAt(value?: string) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;

  return new Intl.DateTimeFormat("en-BD", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export default function InstallmentsPage() {
  const { data: currentUserData, isLoading: userLoading } = useGetCurrentUserQuery();
  const { data: settings, isLoading: settingsLoading } = useGetSettingsQuery();

  const currentUserRole = currentUserData?.data?.role;
  const isAdmin = ["admin", "president", "director", "accountant", "auditor"].includes(currentUserRole);

  const dhakaNow = getCurrentDhakaDate();
  const defaultMonthKey = useMemo(() => {
    const m = String(dhakaNow.month).padStart(2, "0");
    return `${dhakaNow.year}-${m}`;
  }, [dhakaNow.month, dhakaNow.year]);

  const [monthKey, setMonthKey] = useState(defaultMonthKey);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const { year: selectedYear, month: selectedMonth } = useMemo(() => parseMonthKey(monthKey), [monthKey]);
  const defaultDueDay = settings?.data?.default_due_day ?? 10;
  const shareValue = Number(settings?.data?.share_value) || 0;

  const currencySymbol = settings?.data?.currency_symbol ?? "৳";
  const currency = (amount: number) => `${currencySymbol}${Number(amount ?? 0).toLocaleString()}`;

  const monthOptions = useMemo(() => {
    // Build a range around the current month (Dhaka time): 12 months back + 6 months forward.
    const totalMonthsBack = 12;
    const totalMonthsForward = 6;
    const result: Array<{ key: string; label: string; year: number; month: number }> = [];

    const baseYear = dhakaNow.year;
    const baseMonth = dhakaNow.month; // 1..12

    const addMonths = (y: number, m: number, delta: number) => {
      // y*12 + (m-1) is a monotonic month index.
      const idx = y * 12 + (m - 1) + delta;
      const newY = Math.floor(idx / 12);
      const newM = (idx % 12) + 1;
      return { year: newY, month: newM };
    };

    for (let delta = -totalMonthsBack; delta <= totalMonthsForward; delta++) {
      const { year, month } = addMonths(baseYear, baseMonth, delta);
      const key = `${year}-${String(month).padStart(2, "0")}`;
      const label = `${monthArray[month - 1] ?? `Month ${month}`} ${year}`;
      result.push({ key, label, year, month });
    }

    return result;
  }, [dhakaNow.month, dhakaNow.year]);

  const { data: installmentData, isLoading: installmentsLoading } = useGetInstallmentsQuery(
    { month: selectedMonth, year: selectedYear },
    {
      skip: !isAdmin,
    },
  );

  const { data: membersData, isLoading: membersLoading } = useGetMembersQuery(
    { stage: "approved" },
    {
      skip: !isAdmin,
    },
  );

  const { summary, allRows } = useMemo(() => {
    const rawDocs: Installment[] = installmentData?.data ?? [];
    const membersList: MemberItem[] = (membersData?.data as MemberItem[]) ?? [];

    const approvedList = membersList.filter(
      (m) => m.stage === "approved" && (Number(m.share_quantity) || 0) > 0,
    );

    // Map existing installment docs by member ID, preferring paid doc if multiple exist
    const installmentByMemberId = new Map<string, Installment>();
    for (const doc of rawDocs) {
      const mId = getMemberIdFromDoc(doc);
      if (!mId) continue;
      const isPaid =
        Boolean(doc.transaction_id) ||
        doc.payment_status === "paid" ||
        String(doc.status ?? "").toLowerCase() === "paid";
      if (!installmentByMemberId.has(mId) || isPaid) {
        installmentByMemberId.set(mId, doc);
      }
    }

    let totalExpected = 0;
    let totalPaid = 0;
    let totalDue = 0;
    let paidCount = 0;
    let dueCount = 0;

    const usedDocIds = new Set<string>();
    const unifiedRows: Array<{ record: InstallmentRecord; memberName?: string }> = [];

    const period = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;
    const dueDate = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}-${String(defaultDueDay).padStart(2, "0")}`;

    for (const member of approvedList) {
      const memberId = String(member._id);
      const expectedAmount = (Number(member.share_quantity) || 0) * shareValue;
      totalExpected += expectedAmount;

      const doc = installmentByMemberId.get(memberId);
      const isPaid = doc
        ? Boolean(doc.transaction_id) ||
          doc.payment_status === "paid" ||
          String(doc.status ?? "").toLowerCase() === "paid"
        : false;

      if (doc) {
        usedDocIds.add(String(doc._id));
        const record = mapInstallmentToRecord(doc as unknown as Record<string, unknown>, defaultDueDay);
        const memberName = member.full_name || getMemberNameFromDoc(doc);
        unifiedRows.push({ record, memberName });

        if (isPaid) {
          const paidAmount = Number(doc.amount) || expectedAmount;
          totalPaid += paidAmount;
          const dueAmount = Math.max(0, expectedAmount - paidAmount);
          totalDue += dueAmount;
          paidCount++;
          if (dueAmount > 0) {
            dueCount++;
          }
        } else {
          totalDue += expectedAmount;
          dueCount++;
        }
      } else {
        // Virtual unpaid installment record
        const record: InstallmentRecord = {
          id: `virtual-${member._id}-${selectedYear}-${selectedMonth}`,
          memberId,
          period,
          dueDate,
          amount: expectedAmount,
          status: "UNPAID",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        unifiedRows.push({ record, memberName: member.full_name });
        totalDue += expectedAmount;
        dueCount++;
      }
    }

    // Preserve any recorded installment from database that wasn't included above
    // (e.g. non-approved members or additional payments)
    for (const doc of rawDocs) {
      if (!usedDocIds.has(String(doc._id))) {
        const record = mapInstallmentToRecord(doc as unknown as Record<string, unknown>, defaultDueDay);
        const memberName = (() => {
          const docName = getMemberNameFromDoc(doc);
          if (docName) return docName;
          const mId = getMemberIdFromDoc(doc);
          const found = membersList.find((m) => String(m._id) === mId);
          return found?.full_name;
        })();
        unifiedRows.push({ record, memberName });
      }
    }

    return {
      summary: {
        totalExpected,
        totalPaid,
        totalDue,
        paidCount,
        dueCount,
        approvedCount: approvedList.length,
      },
      allRows: unifiedRows,
    };
  }, [defaultDueDay, installmentData?.data, membersData?.data, selectedMonth, selectedYear, shareValue]);

  const rows = useMemo(() => {
    return allRows.filter(({ record }) => {
      if (statusFilter === "ALL") return true;
      if (statusFilter === "PAID") return record.status === "PAID";

      // Paid status is handled above; for other filters we use due-date derived status.
      if (record.status === "PAID") return false;

      const derived = getInstallmentStatus(record);
      const normalized = derived === "DUE_SOON" ? "DUE" : derived;
      return normalized === statusFilter;
    });
  }, [allRows, statusFilter]);

  const loading = userLoading || settingsLoading || installmentsLoading || membersLoading;

  if (!isAdmin) {
    if (loading) return <Skeleton className="h-40 w-full" />;
    return (
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Access denied.
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Installments</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-[320px] w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 py-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">Installment management</p>
          <h1 className="mt-1 text-3xl font-bold">Installments</h1>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-[220px]">
            <p className="text-xs text-muted-foreground mb-1">Month</p>
            <Select value={monthKey} onValueChange={setMonthKey}>
              <SelectTrigger>
                <SelectValue placeholder="Select month" />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map((opt) => (
                  <SelectItem key={opt.key} value={opt.key}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[220px]">
            <p className="text-xs text-muted-foreground mb-1">Status</p>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
              <SelectTrigger>
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All</SelectItem>
                <SelectItem value="PAID">Paid</SelectItem>
                <SelectItem value="DUE">Due</SelectItem>
                <SelectItem value="OVERDUE">Overdue</SelectItem>
                <SelectItem value="UPCOMING">Upcoming</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expected</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency(summary.totalExpected)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.approvedCount} approved {summary.approvedCount === 1 ? "member" : "members"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Paid</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {currency(summary.totalPaid)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.paidCount} {summary.paidCount === 1 ? "member" : "members"} paid
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Due</CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {currency(summary.totalDue)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.dueCount} {summary.dueCount === 1 ? "member" : "members"} pending
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Results</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {([
              { key: "ALL", label: "All" },
              { key: "PAID", label: "Paid" },
              { key: "DUE", label: "Due" },
              { key: "OVERDUE", label: "Overdue" },
              { key: "UPCOMING", label: "Upcoming" },
            ] as Array<{ key: StatusFilter; label: string }>).map((s) => (
              <Button
                key={s.key}
                size="sm"
                variant={statusFilter === s.key ? "default" : "outline"}
                onClick={() => setStatusFilter(s.key)}
              >
                {s.label}
              </Button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Member</th>
                  <th className="pb-3 pr-4 font-medium">Period</th>
                  <th className="pb-3 pr-4 font-medium">Due date</th>
                  <th className="pb-3 pr-4 font-medium">Amount</th>
                  <th className="pb-3 pr-4 font-medium">Paid at</th>
                  <th className="pb-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                        {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      No installments found for this month.
                    </td>
                  </tr>
                ) : (
                        rows.map(({ record, memberName }) => {
                    const derived = record.status === "PAID" ? "PAID" : getInstallmentStatus(record);
                    const normalized = derived === "DUE_SOON" ? "DUE" : derived;

                    return (
                      <tr key={record.id} className="border-b last:border-0">
                        <td className="py-3 pr-4">{memberName ?? "Unknown member"}</td>
                        <td className="py-3 pr-4">{record.period}</td>
                        <td className="py-3 pr-4">{record.dueDate}</td>
                        <td className="py-3 pr-4">{currency(record.amount)}</td>
                        <td className="py-3 pr-4 text-muted-foreground">{formatPaidAt(record.paidAt)}</td>
                        <td className="py-3">
                          <Badge variant={getStatusBadgeVariant(normalized)}>{String(normalized).toLowerCase().replace("_", " ")}</Badge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="text-sm text-muted-foreground">
            Showing {rows.length} installment{rows.length === 1 ? "" : "s"} for {monthOptions.find((m) => m.key === monthKey)?.label ?? monthKey}.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
