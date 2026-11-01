import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, Plus, RefreshCw, Trash2, Webhook } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage, type WaConnection } from "@/lib/whatsapp";
import { PendingSetups } from "./PendingSetups";
import { ConnectNumberDialog } from "./ConnectNumberDialog";

type ConnectionsResponse = { data: WaConnection[]; webhookUrl: string | null; safeMode: boolean };

export function ConnectionsTab() {
  const { data, isLoading, error } = useWaQuery<ConnectionsResponse>("/connections");
  const [connectOpen, setConnectOpen] = useState(false);
  const [removing, setRemoving] = useState<WaConnection | null>(null);
  const [deregister, setDeregister] = useState(false);

  const toggleBot = useWaMutation(
    ({ id, botEnabled }: { id: number; botEnabled: boolean }) => waFetch(`/connections/${id}`, "PATCH", { botEnabled }),
    { success: "Connection updated" },
  );
  const refresh = useWaMutation((id: number) => waFetch(`/connections/${id}/refresh`, "POST"), { success: "Status refreshed" });
  const webhook = useWaMutation(
    (id: number) => waFetch<{ webhookConfigured: boolean; note?: string }>(`/connections/${id}/webhook`, "POST"),
    { success: (r) => (r.webhookConfigured ? "Webhook re-applied" : r.note ?? "Webhook not applied"), errorTitle: "Could not apply webhook" },
  );
  const remove = useWaMutation(
    ({ id, dereg }: { id: number; dereg: boolean }) =>
      waFetch(`/connections/${id}?confirm=true${dereg ? "&deregister=true" : ""}`, "DELETE"),
    { success: "Connection removed", errorTitle: "Could not remove connection", onSuccess: () => setRemoving(null) },
  );

  const rows = data?.data ?? [];

  return (
    <div className="space-y-4">
    <PendingSetups />
    <Card className="page-card">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>WhatsApp numbers</CardTitle>
          <CardDescription>Numbers connected through Lead Intel. Messages arrive at the webhook shown on the Overview tab.</CardDescription>
        </div>
        <Button onClick={() => setConnectOpen(true)}><Plus className="mr-2 h-4 w-4" />Connect a number</Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : error ? (
          <p className="text-sm text-destructive">{waErrorMessage(error)}</p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No numbers connected yet. Use "Connect a number" to add one.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Number</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Bot</TableHead>
                  <TableHead>Webhook</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="font-medium">{c.displayPhoneNumber ?? "(unknown)"}</div>
                      <div className="text-xs text-muted-foreground">Added {formatDate(c.createdAt)}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.status === "active" ? "default" : "secondary"}>{c.status}</Badge>
                    </TableCell>
                    <TableCell className="capitalize">{c.source}</TableCell>
                    <TableCell>
                      <Switch
                        checked={c.botEnabled}
                        disabled={toggleBot.isPending}
                        onCheckedChange={(v) => toggleBot.mutate({ id: c.id, botEnabled: v })}
                        aria-label={`Bot enabled for ${c.displayPhoneNumber}`}
                      />
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.webhookConfigured ? "default" : "destructive"}>{c.webhookConfigured ? "Configured" : "Not set"}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" title="Refresh status" disabled={refresh.isPending} onClick={() => refresh.mutate(c.id)}>
                          <RefreshCw className="h-4 w-4" /><span className="sr-only">Refresh</span>
                        </Button>
                        <Button size="icon" variant="ghost" title="Re-apply webhook" disabled={webhook.isPending} onClick={() => webhook.mutate(c.id)}>
                          <Webhook className="h-4 w-4" /><span className="sr-only">Re-apply webhook</span>
                        </Button>
                        <Button
                          size="icon" variant="ghost" title="Remove"
                          onClick={() => { setDeregister(false); setRemoving(c); }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" /><span className="sr-only">Remove</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <ConnectNumberDialog open={connectOpen} onOpenChange={setConnectOpen} />

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.displayPhoneNumber ?? "this connection"}?</AlertDialogTitle>
            <AlertDialogDescription>
              The assistant stops answering on this number and it disappears from this list. The number stays connected on Lead Intel unless you tick the box below.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 p-3">
            <Checkbox id="deregister" checked={deregister} onCheckedChange={(v) => setDeregister(v === true)} className="mt-0.5" />
            <Label htmlFor="deregister" className="text-sm font-normal leading-snug">
              Also deregister from Meta / Lead Intel (irreversible). The number is permanently deleted there and must be set up again to be reused.
            </Label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (removing) remove.mutate({ id: removing.id, dereg: deregister });
              }}
            >
              {remove.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {deregister ? "Remove and deregister" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
    </div>
  );
}
