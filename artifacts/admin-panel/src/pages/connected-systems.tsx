import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Copy, Plus } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Option = { id: string; label: string };
type Catalog = { endpoints: Option[]; events: Option[] };
type System = {
  id: string;
  clientId: string;
  name: string;
  redirectUris: string[];
  endpoints: string[];
  webhookUrl: string;
  webhookEvents: string[];
  accounts?: number;
  revokedAt: string | null;
};
type Saved = { data: System; clientSecret?: string };

const WEB_POS = "https://web.pointifypos.com";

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

const connectLink = (s: System) =>
  `${WEB_POS}/connect?client_id=${s.clientId}&redirect_uri=${encodeURIComponent(s.redirectUris[0] ?? "")}&state=RANDOM`;

export default function ConnectedSystems() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<System | "new" | null>(null);
  const [removing, setRemoving] = useState<System | null>(null);
  const [created, setCreated] = useState<Saved | null>(null);

  const catalog = useQuery({ queryKey: ["integration-catalog"], queryFn: () => send<Catalog>("/api/integration-keys/catalog", "GET") });
  const systems = useQuery({ queryKey: ["integration-apps"], queryFn: () => send<{ data: System[] }>("/api/integration-apps", "GET") });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["integration-apps"] });

  const remove = useMutation({
    mutationFn: (s: System) => send(`/api/integration-apps/${s.id}/revoke`, "POST", {}),
    onSuccess: () => {
      toast({ title: "System removed" });
      setRemoving(null);
      refresh();
    },
    onError: (error) => toast({ variant: "destructive", title: "Could not remove it", description: problem(error) }),
  });

  const label = (options: Option[] | undefined, id: string) => options?.find((o) => o.id === id)?.label ?? id;
  const live = systems.data?.data.filter((s) => !s.revokedAt) ?? [];

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeader
        title="Connected systems"
        description="Outside systems that account owners can link to with Connect Pointify, by signing in and approving."
        actions={
          <Button onClick={() => setEditing("new")} disabled={!catalog.data}>
            <Plus className="mr-1 h-4 w-4" />
            Add system
          </Button>
        }
      />

      {systems.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : systems.isError ? (
        <p className="text-sm text-destructive">Could not load: {problem(systems.error)}</p>
      ) : !live.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No systems yet.</p>
      ) : (
        live.map((s) => (
          <Card key={s.id} className="page-card">
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{s.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.accounts ?? 0} account{s.accounts === 1 ? "" : "s"} connected
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditing(s)} disabled={!catalog.data}>Edit</Button>
                  <Button variant="outline" size="sm" className="text-destructive" onClick={() => setRemoving(s)}>Remove</Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {s.endpoints.map((e) => (
                  <Badge key={e} variant="secondary">{label(catalog.data?.endpoints, e)}</Badge>
                ))}
              </div>
              <Copyable title="Client ID" value={s.clientId} />
              <Copyable title="Connect link for the developer" value={connectLink(s)} />
            </CardContent>
          </Card>
        ))
      )}

      {editing && catalog.data && (
        <SystemForm
          key={editing === "new" ? "new" : editing.id}
          existing={editing === "new" ? null : editing}
          catalog={catalog.data}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            refresh();
            if (saved.clientSecret) setCreated(saved);
            else toast({ title: "Saved" });
          }}
        />
      )}

      <Dialog open={Boolean(created)}>
        <DialogContent onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Send these to the developer</DialogTitle>
            <DialogDescription>The secret is shown only once. If it is lost, remove the system and add it again.</DialogDescription>
          </DialogHeader>
          {created && <Copyable title="Client ID" value={created.data.clientId} />}
          {created?.clientSecret && <Copyable title="Client secret" value={created.clientSecret} />}
          {created && <Copyable title="Connect link" value={connectLink(created.data)} />}
          <DialogFooter>
            <Button onClick={() => setCreated(null)}>I have copied them</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(removing)} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removing?.name}?</DialogTitle>
            <DialogDescription>Every account connected to it is disconnected at once. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
              {remove.isPending ? "Removing…" : "Remove system"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Copyable({ title, value }: { title: string; value: string }) {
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
        </label>
      ))}
    </div>
  );
}

function SystemForm({ existing, catalog, onClose, onSaved }: { existing: System | null; catalog: Catalog; onClose: () => void; onSaved: (saved: Saved) => void }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [addresses, setAddresses] = useState(existing?.redirectUris.join("\n") ?? "");
  const [endpoints, setEndpoints] = useState<string[]>(existing?.endpoints ?? []);
  const [webhookUrl, setWebhookUrl] = useState(existing?.webhookUrl ?? "");
  const [webhookEvents, setWebhookEvents] = useState<string[]>(existing?.webhookEvents ?? []);
  const redirectUris = addresses.split("\n").map((a) => a.trim()).filter(Boolean);

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), redirectUris, endpoints, webhookUrl: webhookUrl.trim(), webhookEvents };
      return existing ? send<Saved>(`/api/integration-apps/${existing.id}`, "PUT", body) : send<Saved>("/api/integration-apps", "POST", body);
    },
    onSuccess: onSaved,
    onError: (error) => toast({ variant: "destructive", title: "Could not save", description: problem(error) }),
  });

  const nothing = !endpoints.length && !(webhookUrl.trim() && webhookEvents.length);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : "Add a system"}</DialogTitle>
          <DialogDescription>
            {existing ? "Changes apply to new approvals. Accounts already connected keep what they approved." : "Owners see this name and what you tick before they approve."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="s-name">Name</Label>
            <Input id="s-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Accounting system" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-back">Return addresses, one per line</Label>
            <Textarea id="s-back" rows={2} value={addresses} onChange={(e) => setAddresses(e.target.value)} placeholder="https://their-system.com/pointify/callback" />
            <p className="text-xs text-muted-foreground">The developer gives you this. Owners are sent back only to these.</p>
          </div>
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-sm font-medium">What it may use</p>
            <Choices options={catalog.endpoints} chosen={endpoints} onChange={setEndpoints} />
          </div>
          <div className="space-y-3 rounded-md border p-3">
            <div className="space-y-1.5">
              <Label htmlFor="s-hook">Webhook address (optional)</Label>
              <Input id="s-hook" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder="https://their-system.com/pointify/events" />
            </div>
            {webhookUrl.trim() && <Choices options={catalog.events} chosen={webhookEvents} onChange={setWebhookEvents} />}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || nothing || !name.trim() || !redirectUris.length}>
            {save.isPending ? "Saving…" : existing ? "Save changes" : "Add system"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
