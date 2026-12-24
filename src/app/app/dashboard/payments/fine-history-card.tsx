import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetCurrentUserQuery } from "@/store/slices/authSlice/api.auth";
import { useGetFineTransactionsQuery } from "@/store/slices/paymentSlice/api.slice";
import { Skeleton } from "@/components/ui/skeleton";

type FineStatus = "ALL" | "PAID" | "PENDING";

type FineTransactionView = {
  _id?: string;
  member_id?: string;
  fine_rule_id?: string;
  fine_amount?: number;
  paid_amount?: number;
  status?: string;
  reason?: string;
  payment_date?: string;
  applied_date?: string;
  payment_reference?: string;
  created_at?: string;
  updated_at?: string;
};

type FineHistoryCardProps = {
  filter: FineStatus;
  onFilterChange: (status: FineStatus) => void;
  currency: (amount: number) => string;
  currentDate?: Date;
};

function formatTableDate(dateString?: string) {
  if (!dateString) return "N/A";

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("en-BD", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function FineHistoryCard({
  filter,
  onFilterChange,
  currency,
  currentDate = new Date(),
}: FineHistoryCardProps) {
  const { data: currentUserData } = useGetCurrentUserQuery();
  const memberId = currentUserData?.data?._id;

  const {
    data: fineData,
    isLoading: finesLoading,
    isError: finesError,
    error: finesErrorData,
    refetch: refetchFines,
  } = useGetFineTransactionsQuery(
    { member: String(memberId) },
    { skip: !memberId },
  );

  const fines: FineTransactionView[] = (fineData?.data ?? []).map((fine) => ({
    ...fine,
  }));

  const filteredFines = fines.filter((fine) => {
    if (filter === "ALL") return true;
    const status = String(fine.status ?? "").toUpperCase();
    if (filter === "PAID") return status === "PAID";
    if (filter === "PENDING") return status !== "PAID";
    return true;
  });

  const totalFineAmount = fines.reduce((sum, fine) => sum + Number(fine.fine_amount ?? 0), 0);
  const totalPaidAmount = fines.reduce((sum, fine) => sum + Number(fine.paid_amount ?? 0), 0);

  if (finesLoading) return <Skeleton className="h-64" />;

  if (finesError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Fines</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 py-8 text-center">
          <p className="text-sm text-red-600">
            {"message" in (finesErrorData ?? {})
              ? String((finesErrorData as { message?: string }).message)
              : "Failed to load fines."}
          </p>
          <Button variant="outline" onClick={() => refetchFines()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Fines</CardTitle>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Total</p>
            <p className="text-sm font-semibold">{currency(totalFineAmount)}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(["ALL", "PAID", "PENDING"] as const).map((status) => (
            <Button
              key={status}
              variant={filter === status ? "default" : "outline"}
              size="sm"
              onClick={() => onFilterChange(status)}
            >
              {status}
            </Button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="pb-3 pr-4 font-medium">Applied At</th>
                <th className="pb-3 pr-4 font-medium">Amount</th>
                <th className="pb-3 pr-4 font-medium">Paid</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Reference</th>
              </tr>
            </thead>
            <tbody>
              {filteredFines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-sm text-muted-foreground">
                    No fines found.
                  </td>
                </tr>
              ) : (
                filteredFines.map((fine) => {
                  const status = String(fine.status ?? "").toUpperCase();
                  return (
                    <tr key={fine._id} className="border-b last:border-0">
                      <td className="py-3 pr-4">{formatTableDate(fine.applied_date ?? fine.created_at)}</td>
                      <td className="py-3 pr-4">{currency(Number(fine.fine_amount ?? 0))}</td>
                      <td className="py-3 pr-4">{currency(Number(fine.paid_amount ?? 0))}</td>
                      <td className="py-3">
                        <Badge
                          variant={
                            status === "PAID"
                              ? "default"
                              : status === "PENDING"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-sm text-muted-foreground truncate max-w-[140px]">
                        {fine.payment_reference || "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t pt-3 space-y-1 text-xs text-muted-foreground">
          <p>Total fine amount: {currency(totalFineAmount)}</p>
          <p>Total paid: {currency(totalPaidAmount)}</p>
          <p>Outstanding: {currency(totalFineAmount - totalPaidAmount)}</p>
        </div>
      </CardContent>
    </Card>
  );
}
