import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import {
  VARIABLE_SOURCES, waFetch, useWaMutation, useWaQuery,
  type WaConnection, type WaTemplate,
} from "@/lib/whatsapp";

const SEGMENTS = [
  { value: "lapsed_selling", label: "Paid before, not now, still selling" },
  { value: "trial", label: "On trial" },
  { value: "lapsed_dormant", label: "Paid before, now dormant (no sale in 30 days)" },
  { value: "stopped", label: "Never paid, used it then stopped" },
  { value: "never_used", label: "Never paid, no sales yet" },
  { value: "active", label: "Paying now" },
  { value: "expired", label: "All with an ended plan or trial" },
  { value: "none", label: "Never had a plan or trial" },
  { value: "all", label: "All owners (including paying)" },
];

const STATIC = "__static__";

export function NewCampaignDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: number) => void }) {
  const templates = useWaQuery<{ data: WaTemplate[] }>("/templates", { enabled: open });
  const connections = useWaQuery<{ data: WaConnection[] }>("/connections", { enabled: open });
  const [name, setName] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [segment, setSegment] = useState("lapsed_selling");
  // per variable number: a field name, or STATIC with the text kept in staticText
  const [sources, setSources] = useState<Record<string, string>>({});
  const [staticText, setStaticText] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) { setName(""); setConnectionId(""); setTemplateId(""); setSegment("lapsed_selling"); setSources({}); setStaticText({}); }
  }, [open]);

  const template = templates.data?.data.find((t) => String(t.id) === templateId);
  const vars = Array.from({ length: template?.variableCount ?? 0 }, (_, i) => String(i + 1));
  const specFor = (n: string) => (sources[n] === STATIC ? `static:${staticText[n] ?? ""}` : sources[n]);
  const mappingDone = vars.every((n) => sources[n] && (sources[n] !== STATIC || (staticText[n] ?? "").trim()));

  const create = useWaMutation(
    () =>
      waFetch<{ id: number }>("/campaigns", "POST", {
        name: name.trim(),
        template_id: Number(templateId),
        connection_id: Number(connectionId),
        segment,
        variable_map: Object.fromEntries(vars.map((n) => [n, specFor(n)])),
      }),
    { success: "Campaign created. Review the recipients before sending.", errorTitle: "Could not create campaign", onSuccess: (r) => onCreated(r.id) },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New campaign</DialogTitle>
          <DialogDescription>Nothing is sent yet. After creating, you review the recipients and confirm the send.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="camp-name">Campaign name</Label>
            <Input id="camp-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="October renewal reminders" />
          </div>
          <div className="space-y-2">
            <Label>Send from</Label>
            <Select value={connectionId} onValueChange={setConnectionId}>
              <SelectTrigger><SelectValue placeholder="Choose a connected number" /></SelectTrigger>
              <SelectContent>
                {(connections.data?.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.displayPhoneNumber ?? c.connectionId}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Template</Label>
            <Select value={templateId} onValueChange={(v) => { setTemplateId(v); setSources({}); setStaticText({}); }}>
              <SelectTrigger><SelectValue placeholder="Choose an approved template" /></SelectTrigger>
              <SelectContent>
                {(templates.data?.data ?? []).filter((t) => t.status === "APPROVED").map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>{t.name} ({t.language})</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {template?.bodyPreview && <p className="whitespace-pre-wrap rounded-md bg-muted p-2 text-xs text-muted-foreground">{template.bodyPreview}</p>}
          </div>
          <div className="space-y-2">
            <Label>Segment</Label>
            <Select value={segment} onValueChange={setSegment}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{SEGMENTS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {vars.length > 0 && (
            <div className="space-y-3 rounded-md border p-3">
              <p className="text-sm font-medium">Fill the template variables</p>
              {vars.map((n) => (
                <div key={n} className="space-y-2">
                  <Label>{`{{${n}}}`}</Label>
                  <Select value={sources[n] ?? ""} onValueChange={(v) => setSources({ ...sources, [n]: v })}>
                    <SelectTrigger><SelectValue placeholder="Take the value from..." /></SelectTrigger>
                    <SelectContent>
                      {VARIABLE_SOURCES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                      <SelectItem value={STATIC}>Static text</SelectItem>
                    </SelectContent>
                  </Select>
                  {sources[n] === STATIC && (
                    <Input value={staticText[n] ?? ""} placeholder="Text sent to everyone"
                      onChange={(e) => setStaticText({ ...staticText, [n]: e.target.value })} />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!name.trim() || !connectionId || !templateId || !mappingDone || create.isPending} onClick={() => create.mutate(undefined)}>
            {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create and review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
