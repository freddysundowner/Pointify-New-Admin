import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ShieldCheck } from "lucide-react";
import { FeaturesCard } from "./FeaturesCard";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage, type WaSettingsResponse } from "@/lib/whatsapp";

const LABELS: Record<string, string> = {
  add_expense: "Add an expense",
  record_sale: "Record a sale",
  add_stock: "Add stock (purchase)",
  create_product: "Create a product",
  add_customer: "Add a customer",
  add_supplier: "Add a supplier",
  receive_payment: "Receive a customer payment",
  adjust_stock: "Adjust stock count",
  change_price: "Change a product price",
  add_attendant: "Add an attendant",
  remove_attendant: "Remove an attendant",
};

const RISK_VARIANT = { low: "secondary", medium: "outline", high: "destructive" } as const;

export function ActionsTab() {
  const { data, isLoading, error } = useWaQuery<WaSettingsResponse>("/settings");
  const save = useWaMutation((body: Record<string, unknown>) => waFetch("/settings", "PUT", body), {
    success: "Saved",
    errorTitle: "Could not save",
  });

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error || !data) return <p className="text-sm text-destructive">{waErrorMessage(error)}</p>;

  const catalog = data.actionCatalog ?? [];
  const masterOn = data.settings["actions.enabled"] === true;
  const enabled = new Set(Array.isArray(data.settings["actions.types"]) ? (data.settings["actions.types"] as string[]) : []);

  const setAction = (name: string, risk: string, on: boolean) => {
    if (on && risk === "high" && !window.confirm(`"${LABELS[name] ?? name}" is a high-risk action: it changes real shop data from WhatsApp. Turn it on?`)) return;
    const next = new Set(enabled);
    if (on) next.add(name); else next.delete(name);
    // keep the catalog order; names no longer in the catalog are dropped
    save.mutate({ actions_types: catalog.filter((a) => next.has(a.name)).map((a) => a.name) });
  };

  return (
    <>
      <FeaturesCard settings={data.settings} save={save} />
      <Card className="page-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-muted-foreground" />WhatsApp actions</CardTitle>
          <CardDescription>
            Let verified shop owners do things from WhatsApp, not only ask questions. The assistant only proposes an action: the owner must confirm it before anything is changed.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <span className="text-sm font-medium">{masterOn ? "Actions are ON" : "Actions are OFF for everyone"}</span>
          <Switch
            checked={masterOn}
            disabled={save.isPending}
            onCheckedChange={(v) => save.mutate({ actions_enabled: v })}
            aria-label="Actions enabled"
          />
        </CardContent>
      </Card>

      <Card className="page-card">
        <CardHeader>
          <CardTitle>Choose which actions are allowed</CardTitle>
          <CardDescription>
            {masterOn
              ? "Only the actions switched on below can run."
              : "The main switch above is off, so none of these can run until you turn it on."}
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {catalog.length === 0 && <p className="text-sm text-muted-foreground">The assistant did not return its list of actions.</p>}
          {catalog.map((a) => (
            <div key={a.name} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{LABELS[a.name] ?? a.name}</span>
                  <Badge variant={RISK_VARIANT[a.risk as keyof typeof RISK_VARIANT] ?? "outline"}>{a.risk} risk</Badge>
                  {a.ownerOnly && <Badge variant="outline">owner only</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">{a.description}</p>
              </div>
              <Switch
                checked={enabled.has(a.name)}
                disabled={save.isPending}
                onCheckedChange={(v) => setAction(a.name, a.risk, v)}
                aria-label={`${LABELS[a.name] ?? a.name} enabled`}
              />
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
