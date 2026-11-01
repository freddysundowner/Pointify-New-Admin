import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { waFetch, useWaMutation, useWaQuery } from "@/lib/whatsapp";

type Setup = {
  requestId: string; phone: string; businessName: string | null; status: string;
  errorCode: string | null; errorMessage: string | null; connectionId: number | null; createdAt: string;
};

const FINAL = ["connected", "failed", "cancelled"];
const HOURS_SHOWN = 24;

// Number setups that Lead Intel is still processing. They continue in the background, so closing the "Connect a number"
// dialog never loses one: it stays here until it is connected (then it appears in the table above), failed or cancelled.
export function PendingSetups() {
  const { data } = useWaQuery<{ data: Setup[] }>("/connections/setups", {
    refetchInterval: (d) => (d?.data.some((s) => !FINAL.includes(s.status)) ? 10000 : false),
  });
  // when a setup finishes, the new number must show up in the table above without a manual reload
  const qc = useQueryClient();
  const connected = (data?.data ?? []).filter((s) => s.status === "connected").length;
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (data === undefined) return;
    if (seen.current !== null && connected > seen.current) void qc.invalidateQueries({ queryKey: ["whatsapp", "/connections"] });
    seen.current = connected;
  }, [connected, data, qc]);

  const cancel = useWaMutation((id: string) => waFetch(`/connections/setup/${id}`, "DELETE"), {
    success: "Setup cancelled", errorTitle: "Could not cancel",
  });

  const rows = (data?.data ?? []).filter(
    (s) => !FINAL.includes(s.status) || (s.status !== "connected" && Date.now() - new Date(s.createdAt).getTime() < HOURS_SHOWN * 3600_000),
  );
  if (rows.length === 0) return null;

  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle>Numbers being set up</CardTitle>
        <CardDescription>Lead Intel is still processing these. This list updates by itself; you can leave this page.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.map((s) => {
          const open = !FINAL.includes(s.status);
          return (
            <div key={s.requestId} className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{s.phone}</span>
                  <Badge variant={s.status === "failed" ? "destructive" : "secondary"}>{s.status}</Badge>
                  {open && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>
                <div className="text-xs text-muted-foreground">Started {formatDate(s.createdAt)}</div>
                {(s.errorCode || s.errorMessage) && (
                  <p className="mt-1 text-xs text-destructive">{s.errorCode && <strong>{s.errorCode}: </strong>}{s.errorMessage}</p>
                )}
              </div>
              {open && (
                <Button variant="outline" size="sm" disabled={cancel.isPending} onClick={() => cancel.mutate(s.requestId)}>Cancel</Button>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
