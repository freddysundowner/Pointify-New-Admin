import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Loader2 } from "lucide-react";
import { waFetch, useWaMutation, useWaQuery } from "@/lib/whatsapp";

type LeadIntelInfo = { keySet: boolean; keySource: "console" | "env" | null; tenantId: string; baseUrl: string; webhookUrl: string | null };

export function LeadIntelCard() {
  const { data } = useWaQuery<LeadIntelInfo>("/leadintel");
  const [key, setKey] = useState("");
  const [tenant, setTenant] = useState("");
  useEffect(() => { if (data) setTenant(data.tenantId); }, [data?.tenantId]);

  const save = useWaMutation(
    (body: { platform_key?: string; tenant_id?: string }) => waFetch("/leadintel", "PUT", body),
    { success: "Lead Intel settings saved", errorTitle: "Could not save Lead Intel settings", onSuccess: () => setKey("") },
  );
  const changed = key.trim() !== "" || (data !== undefined && tenant.trim() !== "" && tenant.trim() !== data.tenantId);

  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-muted-foreground" />Lead Intel connection</CardTitle>
        <CardDescription>
          The platform key is write-only: it is stored encrypted on the assistant server and never shown again. It is used to claim numbers, register the webhook and send messages.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="li-key">Platform key</Label>
            <Badge variant={data?.keySet ? "default" : "destructive"}>
              {data?.keySet ? (data.keySource === "env" ? "Key set (server file)" : "Key set") : "Not set"}
            </Badge>
          </div>
          <div className="flex gap-2">
            <Input id="li-key" type="password" autoComplete="new-password" value={key} placeholder={data?.keySet ? "Enter a new key to replace it" : "li_platform_..."}
              onChange={(e) => setKey(e.target.value)} />
            {data?.keySource === "console" && (
              <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate({ platform_key: "" })}>Remove</Button>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="li-tenant">Tenant id</Label>
          <Input id="li-tenant" value={tenant} onChange={(e) => setTenant(e.target.value)} placeholder="pointify" />
          <p className="text-xs text-muted-foreground">The platform tenant id Lead Intel knows Pointify by (externalPlatformTenantId).</p>
        </div>
        <Button disabled={save.isPending || !changed}
          onClick={() => save.mutate({ ...(key.trim() ? { platform_key: key.trim() } : {}), ...(tenant.trim() ? { tenant_id: tenant.trim() } : {}) })}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
        </Button>
      </CardContent>
    </Card>
  );
}
