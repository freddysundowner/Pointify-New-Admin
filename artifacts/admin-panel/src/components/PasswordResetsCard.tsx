import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { KeyRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/utils";

type Reset = {
  at: string;
  kind: "owner" | "attendant";
  targetId: string;
  targetName?: string;
  staffId: string;
  staffEmail: string;
  ip: string;
  status: number;
};

/** Who reset whose password from this console, newest first (recorded by the console's API; the password itself is never kept). */
export function PasswordResetsCard() {
  const { data, isLoading, error } = useQuery<{ data: Reset[] }>({
    queryKey: ["audit", "password-resets"],
    queryFn: () => customFetch<{ data: Reset[] }>("/api/audit/password-resets?limit=50", { method: "GET", responseType: "json" }),
    refetchInterval: 30000,
  });
  const rows = data?.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="h-4 w-4" />Password resets
        </CardTitle>
        <p className="text-sm text-muted-foreground">Every password changed from this console: who did it, for whom, and whether it went through.</p>
      </CardHeader>
      <CardContent>
        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : error ? (
          <p className="text-sm text-destructive">Could not load the reset history.</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No resets recorded yet. Resets made from now on appear here.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Done by</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={`${r.at}-${i}`}>
                    <TableCell className="whitespace-nowrap">{formatDateTime(r.at)}</TableCell>
                    <TableCell>
                      <div className="font-medium">{r.targetName ?? r.targetId}</div>
                      <div className="text-xs text-muted-foreground">{r.kind === "owner" ? "Shop owner" : "Attendant"}{r.targetName ? ` · ${r.targetId}` : ""}</div>
                    </TableCell>
                    <TableCell>{r.staffEmail || <span className="text-muted-foreground">unknown</span>}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{r.ip || "—"}</TableCell>
                    <TableCell>
                      {r.status >= 200 && r.status < 300
                        ? <Badge variant="secondary">Changed</Badge>
                        : <Badge variant="destructive">Failed ({r.status})</Badge>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
