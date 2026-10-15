import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { useWaQuery, waErrorMessage, type WaCampaign } from "@/lib/whatsapp";
import { NewCampaignDialog } from "./NewCampaignDialog";
import { CampaignDetail } from "./CampaignDetail";

export function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "done" || status === "sent") return "default";
  if (status === "failed") return "destructive";
  if (status === "sending") return "outline";
  return "secondary";
}

export function CampaignsTab() {
  const { data, isLoading, error } = useWaQuery<{ data: WaCampaign[] }>("/campaigns", {
    refetchInterval: (d) => (d?.data.some((c) => c.status === "sending") ? 3000 : false),
  });
  const [newOpen, setNewOpen] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  if (openId !== null) return <CampaignDetail id={openId} onBack={() => setOpenId(null)} />;

  const rows = data?.data ?? [];
  return (
    <Card className="page-card">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Campaigns</CardTitle>
          <CardDescription>Broadcast an approved template to shop owners. You review every recipient before anything is sent.</CardDescription>
        </div>
        <Button onClick={() => setNewOpen(true)}><Plus className="mr-2 h-4 w-4" />New campaign</Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : error ? (
          <p className="text-sm text-destructive">{waErrorMessage(error)}</p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No campaigns yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Segment</TableHead>
                  <TableHead className="text-right">Queued</TableHead>
                  <TableHead className="text-right">Sent</TableHead>
                  <TableHead className="text-right">Failed</TableHead>
                  <TableHead className="text-right">Skipped</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => setOpenId(c.id)}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell><Badge variant={statusVariant(c.status)}>{c.status}</Badge></TableCell>
                    <TableCell className="capitalize">{c.segment}</TableCell>
                    <TableCell className="text-right">{c.counts.queued}</TableCell>
                    <TableCell className="text-right">{c.counts.sent}</TableCell>
                    <TableCell className="text-right">{c.counts.failed}</TableCell>
                    <TableCell className="text-right">{c.counts.skipped}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(c.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
      <NewCampaignDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(id) => { setNewOpen(false); setOpenId(id); }} />
    </Card>
  );
}
