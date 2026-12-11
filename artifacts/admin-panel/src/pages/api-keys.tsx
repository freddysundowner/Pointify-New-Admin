import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Copy, KeyRound, Plus } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSearch } from "wouter";
import { formatDateTime } from "@/lib/utils";

type Option = { id: string; label: string; method?: string; path?: string };
type Catalog = { endpoints: Option[]; events: Option[]; basePath: string };
type ApiKey = {
  id: string;
  keyHint: string;
  name: string;
  endpoints: string[];
  webhookUrl: string;
  webhookEvents: string[];
  createdAt: string;
  createdBy: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};
type Saved = { data: ApiKey; key?: string; webhookSecret: string | null };

const API_HOST = "https://api.pointifypos.com";

const send = <T,>(url: string, method: string, body?: unknown) =>
  customFetch<T>(url, {
    method,
    responseType: "json",
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });

const problem = (error: unknown) => {
  const data = (error as { data?: { message?: string } } | null)?.data;
  return data?.message || (error as Error)?.message || "Please try again";
};

export default function ApiKeys() {
  const query = new URLSearchParams(useSearch());
  const ownerId = query.get("owner") || undefined;
  const ownerName = query.get("ownerName") || undefined;
  const from = query.get("from") || undefined;
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ApiKey | "new" | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [secrets, setSecrets] = useState<Saved | null>(null);

  const catalog = useQuery({
    queryKey: ["integration-catalog"],
    queryFn: () => send<Catalog>("/api/integration-keys/catalog", "GET"),
  });
  const keys = useQuery({
    queryKey: ["integration-keys", ownerId],
    enabled: Boolean(ownerId),
    queryFn: () => send<{ data: ApiKey[] }>(`/api/integration-keys?ownerId=${ownerId}`, "GET"),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["integration-keys", ownerId] });

  const revoke = useMutation({
    mutationFn: (key: ApiKey) => send(`/api/integration-keys/${key.id}/revoke`, "POST", {}),
    onSuccess: () => {
      toast({ title: "Key revoked" });
      setRevoking(null);
      refresh();
    },
    onError: (error) => toast({ variant: "destructive", title: "Could not revoke the key", description: problem(error) }),
  });

  const label = (options: Option[] | undefined, id: string) => options?.find((o) => o.id === id)?.label ?? id;

  if (!ownerId) {
    return (
      <div className="space-y-4">
        <PageHeader title="API keys" description="Open an account's menu on the Platform Users page and choose API keys." backHref="/users" />
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeader
        title="API keys"
        description={
          <>
            Let an outside system work with the shops of <span className="font-medium">{ownerName || "this account"}</span>
          </>
        }
        backHref={from || "/users"}
        actions={
          <Button onClick={() => setEditing("new")} disabled={!catalog.data}>
            <Plus className="mr-1 h-4 w-4" />
            New key
          </Button>
        }
      />

      <p className="break-all text-sm text-muted-foreground">
        Address: <code className="font-mono">{API_HOST}{catalog.data?.basePath}</code>. The system sends its key as{" "}
        <code className="font-mono">Authorization: Bearer &lt;key&gt;</code>.
      </p>

      <Card className="page-card">
        <CardHeader>
          <CardTitle>Keys for this account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {keys.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : keys.isError ? (
            <p className="text-sm text-destructive">Could not load the keys: {problem(keys.error)}</p>
          ) : !keys.data?.data.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No keys yet.</p>
          ) : (
            keys.data.data.map((key) => (
              <div key={key.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-semibold">
                      <KeyRound className="h-4 w-4 shrink-0 text-primary" />
                      <span className="truncate">{key.name}</span>
                      {key.revokedAt && <Badge variant="destructive">Revoked</Badge>}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">{key.keyHint}</p>
                  </div>
                  {!key.revokedAt && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditing(key)} disabled={!catalog.data}>
                        Edit
                      </Button>
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => setRevoking(key)}>
                        Revoke
                      </Button>
                    </div>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {key.endpoints.map((e) => (
                    <Badge key={e} variant="secondary">{label(catalog.data?.endpoints, e)}</Badge>
                  ))}
                </div>
                {key.webhookUrl && (
                  <p className="mt-2 break-all text-xs text-muted-foreground">
                    Notifies {key.webhookUrl}: {key.webhookEvents.map((e) => label(catalog.data?.events, e)).join(", ")}
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  Created {formatDateTime(key.createdAt)}
                  {key.createdBy ? ` by ${key.createdBy}` : ""} · Last used {key.lastUsedAt ? formatDateTime(key.lastUsedAt) : "never"}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {editing && catalog.data && (
        <KeyForm
          key={editing === "new" ? "new" : editing.id}
          ownerId={ownerId}
          existing={editing === "new" ? null : editing}
          catalog={catalog.data}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            refresh();
            if (saved.key || saved.webhookSecret) setSecrets(saved);
            else toast({ title: "Key updated" });
          }}
        />
      )}

      <Dialog open={Boolean(secrets)}>
        <DialogContent onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Copy this now</DialogTitle>
            <DialogDescription>It is shown only once. If it is lost, revoke the key and make a new one.</DialogDescription>
          </DialogHeader>
          {secrets?.key && <Secret title="API key" value={secrets.key} />}
          {secrets?.webhookSecret && <Secret title="Webhook signing secret" value={secrets.webhookSecret} />}
          <DialogFooter>
            <Button onClick={() => setSecrets(null)}>I have copied it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(revoking)} onOpenChange={(open) => !open && setRevoking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke {revoking?.name}?</DialogTitle>
            <DialogDescription>The system using it stops working at once. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevoking(null)}>Cancel</Button>
            <Button variant="destructive" disabled={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking)}>
              {revoke.isPending ? "Revoking…" : "Revoke key"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Secret({ title, value }: { title: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <Label>{title}</Label>
      <div className="flex gap-2">
        <Input readOnly value={value} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
        <Button
          variant="outline"
          size="icon"
          aria-label={`Copy ${title}`}
          onClick={() =>
            navigator.clipboard.writeText(value).then(
              () => toast({ title: "Copied" }),
              () => toast({ variant: "destructive", title: "Select the text and copy it" }),
            )
          }
        >
          <Copy className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function Choices({ options, chosen, onChange }: { options: Option[]; chosen: string[]; onChange: (next: string[]) => void }) {
  return (
    <div className="space-y-2">
      {options.map((option) => (
        <label key={option.id} className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox
            checked={chosen.includes(option.id)}
            onCheckedChange={(on) => onChange(on ? [...chosen, option.id] : chosen.filter((id) => id !== option.id))}
          />
          <span>{option.label}</span>
          {option.path && (
            <code className="ml-auto font-mono text-xs text-muted-foreground">
              {option.method} {option.path}
            </code>
          )}
        </label>
      ))}
    </div>
  );
}

function KeyForm({
  ownerId,
  existing,
  catalog,
  onClose,
  onSaved,
}: {
  ownerId: string;
  existing: ApiKey | null;
  catalog: Catalog;
  onClose: () => void;
  onSaved: (saved: Saved) => void;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [endpoints, setEndpoints] = useState<string[]>(existing?.endpoints ?? []);
  const [webhookUrl, setWebhookUrl] = useState(existing?.webhookUrl ?? "");
  const [webhookEvents, setWebhookEvents] = useState<string[]>(existing?.webhookEvents ?? []);

  const save = useMutation({
    mutationFn: () => {
      const body = { endpoints, webhookUrl: webhookUrl.trim(), webhookEvents };
      return existing
        ? send<Saved>(`/api/integration-keys/${existing.id}`, "PUT", body)
        : send<Saved>("/api/integration-keys", "POST", { ...body, ownerId, name: name.trim() });
    },
    onSuccess: onSaved,
    onError: (error) => toast({ variant: "destructive", title: "Could not save the key", description: problem(error) }),
  });

  const nothing = !endpoints.length && !(webhookUrl.trim() && webhookEvents.length);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : "New API key"}</DialogTitle>
          <DialogDescription>The key works for all shops of this account, and only for what you tick. The connected system chooses the shop.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!existing && (
            <div className="space-y-1.5">
              <Label htmlFor="k-name">Name</Label>
              <Input id="k-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Online shop, accounting…" />
            </div>
          )}
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-sm font-medium">Endpoints to expose</p>
            <Choices options={catalog.endpoints} chosen={endpoints} onChange={setEndpoints} />
          </div>
          <div className="space-y-3 rounded-md border p-3">
            <div className="space-y-1.5">
              <Label htmlFor="k-hook">Webhook address (optional)</Label>
              <Input id="k-hook" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder="https://their-system.com/pointify" />
              <p className="text-xs text-muted-foreground">Pointify sends a message here when something happens.</p>
            </div>
            {webhookUrl.trim() && <Choices options={catalog.events} chosen={webhookEvents} onChange={setWebhookEvents} />}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || nothing || (!existing && !name.trim())}>
            {save.isPending ? "Saving…" : existing ? "Save changes" : "Create key"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
