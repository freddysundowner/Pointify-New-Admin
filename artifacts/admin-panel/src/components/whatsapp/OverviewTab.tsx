import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Bot, Link2, Sparkles } from "lucide-react";
import { LeadIntelCard } from "./LeadIntelCard";
import { formatNumber } from "@/lib/utils";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage, type WaStatus } from "@/lib/whatsapp";

function YesNo({ ok, yes = "Yes", no = "No" }: { ok: boolean; yes?: string; no?: string }) {
  return <Badge variant={ok ? "default" : "destructive"}>{ok ? yes : no}</Badge>;
}

export function OverviewTab() {
  const { data, isLoading, error } = useWaQuery<WaStatus>("/status", { refetchInterval: 15000 });
  const toggle = useWaMutation((botEnabled: boolean) => waFetch("/settings", "PUT", { bot_enabled: botEnabled }), {
    success: "Assistant updated",
  });

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (error || !data) {
    return (
      <Card className="page-card">
        <CardContent className="p-6 text-sm text-destructive">
          Could not reach the WhatsApp assistant: {waErrorMessage(error)}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {data.safeMode && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold">
              Safe mode is ON: the assistant only sends WhatsApp messages to {data.safeModeNumbers} allow-listed number
              {data.safeModeNumbers === 1 ? "" : "s"}.
            </p>
            <p className="mt-1">
              This protects real shop owners while the system runs on staging. Messages to any other number (replies and
              campaigns) are blocked and recorded as skipped.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="page-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Bot className="h-5 w-5 text-muted-foreground" />Assistant</CardTitle>
            <CardDescription>Turn the WhatsApp assistant on or off for every number.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium">{data.botEnabled ? "Bot is ON" : "Bot is OFF"}</span>
            <Switch
              checked={data.botEnabled}
              disabled={toggle.isPending}
              onCheckedChange={(v) => toggle.mutate(v)}
              aria-label="Bot enabled"
            />
          </CardContent>
        </Card>

        <Card className="page-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Link2 className="h-5 w-5 text-muted-foreground" />Integrations</CardTitle>
            <CardDescription>What the assistant needs to run.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Webhook URL</span>
              <code className="min-w-0 break-all text-right text-xs">{data.webhookUrl ?? "not set"}</code>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Lead Intel configured</span>
              <YesNo ok={data.leadintelConfigured} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Pointify API configured</span>
              <YesNo ok={data.pointifyConfigured} />
            </div>
          </CardContent>
        </Card>

        <LeadIntelCard />

        <Card className="page-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-muted-foreground" />AI model</CardTitle>
            <CardDescription>Change these in the AI settings tab.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Provider</span>
              <span className="font-medium">{data.llm.provider}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Model</span>
              <span className="break-all text-right font-medium">{data.llm.model ?? "not chosen"}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">API key</span>
              <YesNo ok={data.llm.keySet} yes="Key set" no="Not set" />
            </div>
          </CardContent>
        </Card>

        <Card className="page-card">
          <CardHeader>
            <CardTitle>Activity</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Connections", data.connections],
              ["Contacts", data.contacts],
              ["Messages (24h)", data.messagesLast24h],
            ].map(([label, n]) => (
              <div key={label as string}>
                <div className="text-2xl font-bold">{formatNumber(n)}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
