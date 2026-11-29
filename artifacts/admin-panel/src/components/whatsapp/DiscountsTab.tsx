import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2 } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage } from "@/lib/whatsapp";

type Offer = {
  id: string; name: string | null; phone: string | null; percent: number; status: string;
  expiresAt: string; usedAt: string | null; createdBy: string | null;
};
type GrantResult = { count: number; skippedPaying: number; created: number; expiresAt: string; sample: { name: string | null; phone: string | null }[] };

const PHONE = "__phone__";
// suggested starting points: change the numbers before granting if you want something else
const TARGETS = [
  { value: "trial", label: "On trial", percent: "20" },
  { value: "lapsed_dormant", label: "Paid before, now dormant", percent: "30" },
  { value: "stopped", label: "Never paid, used it then stopped", percent: "50" },
  { value: "lapsed_selling", label: "Paid before, not now, still selling", percent: "" },
  { value: "never_used", label: "Never paid, no sales yet", percent: "" },
  { value: PHONE, label: "One phone number", percent: "" },
];

export function DiscountsTab() {
  const { data, isLoading, error } = useWaQuery<{ data: Offer[] }>("/offers");
  const [target, setTarget] = useState("trial");
  const [phone, setPhone] = useState("");
  const [percent, setPercent] = useState("20");
  const [days, setDays] = useState("7");
  const [preview, setPreview] = useState<GrantResult | null>(null);

  const body = (dryRun: boolean) => ({
    percent: Number(percent), days: Number(days), dry_run: dryRun,
    ...(target === PHONE ? { phone: phone.trim() } : { segment: target }),
  });
  const check = useWaMutation(() => waFetch<GrantResult>("/offers", "POST", body(true)),
    { errorTitle: "Could not preview", onSuccess: (r) => setPreview(r) });
  const grant = useWaMutation(() => waFetch<GrantResult>("/offers", "POST", body(false)),
    { success: (r) => `Discount given to ${r.created} owner(s)`, errorTitle: "Could not give the discount", onSuccess: () => setPreview(null) });
  const cancel = useWaMutation((id: string) => waFetch<{ cancelled: number }>(`/offers/${id}`, "DELETE"),
    { success: (r) => `${r.cancelled} discount(s) cancelled`, errorTitle: "Could not cancel" });

  // any change to the form makes the preview stale: it must be run again before granting
  const edit = (set: (v: string) => void) => (v: string) => { set(v); setPreview(null); };
  const valid = /^\d+$/.test(percent) && Number(percent) >= 1 && Number(percent) <= 80
    && /^\d+$/.test(days) && Number(days) >= 1 && Number(days) <= 60 && (target !== PHONE || phone.trim().length >= 9);
  const rows = data?.data ?? [];
  const unused = rows.filter((o) => o.status === "active").length;

  return (
    <>
      <Card className="page-card">
        <CardHeader>
          <CardTitle>Give a discount</CardTitle>
          <CardDescription>
            One discounted M-Pesa payment for a 30-day period, before it expires. Longer plans, card and in-app payments are not discounted.
            Paying owners are always left out. Nothing is sent to customers from here.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Who</Label>
              <Select value={target} onValueChange={(v) => { setTarget(v); setPercent(TARGETS.find((t) => t.value === v)?.percent ?? ""); setPreview(null); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{TARGETS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="offer-percent">Discount % (1 to 80)</Label>
              <Input id="offer-percent" inputMode="numeric" value={percent} onChange={(e) => edit(setPercent)(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="offer-days">Valid for days (1 to 60)</Label>
              <Input id="offer-days" inputMode="numeric" value={days} onChange={(e) => edit(setDays)(e.target.value)} />
            </div>
          </div>
          {target === PHONE && (
            <div className="space-y-2 sm:max-w-xs">
              <Label htmlFor="offer-phone">Phone number</Label>
              <Input id="offer-phone" value={phone} placeholder="0712345678" onChange={(e) => edit(setPhone)(e.target.value)} />
            </div>
          )}
          <Button variant="outline" disabled={!valid || check.isPending} onClick={() => check.mutate(undefined)}>
            {check.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Preview who gets it
          </Button>
          {preview && (
            <div className="space-y-2 rounded-md border p-3 text-sm">
              <p className="font-medium">
                {preview.count} owner(s) would get {percent}% off until {formatDateTime(preview.expiresAt)}.
                {preview.skippedPaying > 0 && ` ${preview.skippedPaying} left out.`}
              </p>
              {preview.sample.length > 0 && (
                <p className="text-muted-foreground">For example: {preview.sample.map((s) => `${s.name ?? "?"} (${s.phone ?? "no phone"})`).join(", ")}</p>
              )}
              <p className="text-muted-foreground">Any unused discount these owners already have is replaced.</p>
              <Button disabled={!preview.count || grant.isPending} onClick={() => grant.mutate(undefined)}>
                {grant.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Give {percent}% to {preview.count} owner(s)
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="page-card">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Discounts given</CardTitle>
            <CardDescription>{unused} unused. Cancelling does not change a payment prompt that was already sent.</CardDescription>
          </div>
          {unused > 0 && (
            <Button variant="outline" disabled={cancel.isPending}
              onClick={() => { if (window.confirm(`Cancel all ${unused} unused discounts?`)) cancel.mutate("all"); }}>
              Cancel all unused
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : error ? (
            <p className="text-sm text-destructive">{waErrorMessage(error)}</p>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No discounts yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Owner</TableHead><TableHead>Phone</TableHead><TableHead className="text-right">Discount</TableHead>
                    <TableHead>Status</TableHead><TableHead>Expires</TableHead><TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">{o.name ?? "Unknown"}</TableCell>
                      <TableCell>{o.phone ?? ""}</TableCell>
                      <TableCell className="text-right">{o.percent}%</TableCell>
                      <TableCell><Badge variant={o.status === "used" ? "default" : o.status === "active" ? "outline" : "secondary"}>{o.status}</Badge></TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(o.expiresAt)}</TableCell>
                      <TableCell className="text-right">
                        {o.status === "active" && <Button size="sm" variant="ghost" disabled={cancel.isPending} onClick={() => cancel.mutate(o.id)}>Cancel</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
