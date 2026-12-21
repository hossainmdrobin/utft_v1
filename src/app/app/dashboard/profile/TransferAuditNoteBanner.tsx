"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";

interface TransferAuditNoteBannerProps {
  transferNote?: string | null;
  auditWarnings?: Array<{ field: string; message: string }>;
}

export function TransferAuditNoteBanner({ transferNote, auditWarnings }: TransferAuditNoteBannerProps) {
  const hasNote = Boolean(transferNote);
  const warnings = auditWarnings || [];
  const hasWarnings = warnings.length > 0;

  if (!hasNote && !hasWarnings) return null;

  return (
    <Card className="border-warning/30 bg-warning/5">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-warning-foreground" />
          {hasNote ? "Transfer / Audit Note" : "Audit Notes"}
        </CardTitle>
        <Badge variant="outline" className="text-xs capitalize">
          {hasNote ? "Present" : warnings.length.toString()}
        </Badge>
      </CardHeader>
      <CardContent className="pt-4">
        {hasNote && (
          <div className="mb-2 text-sm text-muted-foreground">
            <p className="font-medium">Transfer Note:</p>
            <p className="mt-1">{transferNote}</p>
          </div>
        )}
        {hasWarnings && (
          <div className="space-y-1 text-sm">
            {warnings.map((w, i) => (
              <div key={i} className="text-warning-foreground/80">
                <span className="font-semibold">{w.field}:</span> {w.message}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
