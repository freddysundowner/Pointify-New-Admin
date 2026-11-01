import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ArrowLeft, Ban, Loader2, Send } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import {
  fillTemplate, waFetch, useWaMutation, useWaQuery, waErrorMessage,
  type WaCampaignDetail, type WaStatus, type WaTemplate,
} from "@/lib/whatsapp";
import { statusVariant } from "./CampaignsTab";

export function CampaignDetail({ id, onBack }: { id: number; onBack: () => void }) {
  // refresh every 3 seconds while the campaign is sending
  const { data, isLoading, error } = useWaQuery<WaCampaignDetail>(`/campaigns/${id}`, {
    refetchInterval: (d) => (d?.status === "sending" ? 3000 : false),
  });
  const templates = useWaQuery<{ data: WaTemplate[] }>("/templates");
  const status = useWaQuery<WaStatus>("/status");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const send = useWaMutation(() => waFetch(`/campaigns/${id}/send`, "POST"), {
    success: "Sending started", errorTitle: "Could not start sending", onSuccess: () => setConfirmOpen(false),
  });
  const cancel = useWaMutation(() => waFetch(`/campaigns/${id}/cancel`, "POST"), { success: "Campaign cancelled", errorTitle: "Could not cancel" });

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (error || !data) {
    return (
      <Card className="page-card">
        <CardContent className="space-y-3 p-6">
          <p className="text-sm text-destructive">{waErrorMessage(error)}</p>
          <Button variant="outline" onClick={onBack}>Back to campaigns</Button>
        </CardContent>
      </Card>
    );
  }

  const template = templates.data?.data.find((t) => t.id === data.templateId);
  const first = data.recipients[0];
  const total = data.counts.queued + data.counts.sent + data.counts.failed + data.counts.skipped;
  const canSend = ["draft", "cancelled", "failed"].includes(data.status) && data.counts.queued > 0;
  const safe = status.data?.safeMode;

  return (
    <div className="space-y-4">
      <Card className="page-card">
        <CardHeader className="space-y-3">
          <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={onBack}><ArrowLeft className="mr-1 h-4 w-4" />All campaigns</Button>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2">{data.name}<Badge variant={statusVariant(data.status)}>{data.status}</Badge></CardTitle>
              <CardDescription>
                Template {template ? `${template.name} (${template.language})` : `#${data.templateId}`} · segment {data.segment} · created {formatDateTime(data.createdAt)}
                {data.createdBy ? ` by ${data.createdBy}` : ""}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.status === "sending" && (
                <Button variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate(undefined)}>
                  <Ban className="mr-2 h-4 w-4" />Cancel
                </Button>
              )}
              {canSend && <Button onClick={() => setConfirmOpen(true)}><Send className="mr-2 h-4 w-4" />Send</Button>}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
            {(["queued", "sent", "failed", "skipped"] as const).map((k) => (
              <div key={k} className="rounded-md border p-2">
                <div className="text-xl font-bold">{data.counts[k]}</div>
                <div className="text-xs capitalize text-muted-foreground">{k}</div>
              </div>
            ))}
          </div>
          {data.counts.sent > 0 && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md border p-2">
                <div className="text-xl font-bold">{Math.max(0, data.counts.sent - (data.delivery?.delivered ?? 0))}</div>
                <div className="text-xs text-muted-foreground">✓ Sent, not yet delivered</div>
              </div>
              <div className="rounded-md border p-2">
                <div className="text-xl font-bold">{data.delivery?.delivered ?? 0}</div>
                <div className="text-xs text-muted-foreground">✓✓ Delivered</div>
              </div>
              <div className="rounded-md border p-2">
                <div className="text-xl font-bold text-sky-600">{data.delivery?.read ?? 0}</div>
                <div className="text-xs text-muted-foreground"><span className="text-sky-600">✓✓</span> Read</div>
              </div>
            </div>
          )}
          {template?.bodyPreview && (
            <div>
              <p className="mb-1 text-sm font-medium">Preview{first ? ` for ${first.name ?? first.phone}` : ""}</p>
              <p className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{fillTemplate(template.bodyPreview, first?.variables)}</p>
            </div>
          )}
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Owner</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Delivery</TableHead>
                  <TableHead>Variables</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recipients.map((r) => (
                  <TableRow key={r.adminId}>
                    <TableCell className="font-medium">{r.name ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.phone}</TableCell>
                    <TableCell><Badge variant={r.status === "failed" ? "destructive" : r.status === "sent" ? "default" : "secondary"}>{r.status}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {r.delivery === "read" ? <span className="text-sky-600" title="Read">✓✓ Read</span>
                        : r.delivery === "delivered" ? <span title="Delivered">✓✓ Delivered</span>
                        : r.delivery === "sent" ? <span className="text-muted-foreground" title="Sent">✓ Sent</span>
                        : r.delivery === "failed" ? <span className="text-destructive" title="Failed">✗ Failed</span>
                        : r.status === "sent" ? <span className="text-muted-foreground" title="Waiting for WhatsApp to confirm">…</span> : ""}
                    </TableCell>
                    <TableCell className="min-w-[160px] text-xs text-muted-foreground">
                      {Object.entries(r.variables ?? {}).map(([k, v]) => `{{${k}}} = ${v}`).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="min-w-[140px] text-xs text-destructive">{r.error ?? ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {total > data.recipients.length && (
            <p className="text-xs text-muted-foreground">Showing the first {data.recipients.length} of {total} recipients.</p>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this campaign?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  {data.counts.queued} recipient{data.counts.queued === 1 ? "" : "s"} will receive the WhatsApp template{" "}
                  <strong>{template?.name ?? `#${data.templateId}`}</strong>. Recipients will receive a WhatsApp message, and each
                  business-initiated message may be charged by WhatsApp. This cannot be undone once messages are delivered.
                </p>
                <p>Only send to shop owners who have agreed to receive messages from Pointify.</p>
                {safe ? (
                  <p className="font-medium text-amber-700 dark:text-amber-300">
                    Safe mode is ON: only the {status.data?.safeModeNumbers} allow-listed number(s) will actually get a message. All other recipients are skipped.
                  </p>
                ) : null}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); send.mutate(undefined); }}>
              {send.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send to {data.counts.queued}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
