import { Fragment, useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FilterBar } from "@/components/layout/FilterBar";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatKes } from "@/lib/utils";

type Applied = { owner: string; shops: string[]; subscriptionId?: string; endDate?: string | null; paid?: boolean; createdAt?: string | null };
type Payment = {
  id: string;
  transId: string;
  reference: string;
  amount: number;
  payerName: string;
  payerPhone: string;
  paidAt: string | null;
  receivedAt: string;
  source: "received" | "log_import" | "records";
  key?: string;
  kind: "subscription" | "withdrawal" | "wallet" | "unassigned";
  outcome: "subscription" | "wallet" | "other" | "unmatched" | "not_applied" | "accepted" | "withdrawal";
  review?: { by: string; at: string; note?: string };
  appliedTo: Applied[];
  candidates: Applied[];
  note: string;
  warnings: string[];
  attention: boolean;
};
type Response = {
  data: Payment[];
  count: number;
  totalPages: number;
  currentPage: number;
  summary: { count: number; attention: number };
  unassigned: Payment[];
  truncated: boolean;
};

const ANY = "all";
const TYPES = [
  { value: "subscription", label: "Subscription" },
  { value: "withdrawal", label: "Withdrawal" },
  { value: "wallet", label: "Wallet top-up" },
  { value: "unassigned", label: "Not assigned" },
];
const RESULTS = [
  { value: "attention", label: "Needs attention" },
  { value: "accepted", label: "Accepted, not assigned" },
  { value: "unmatched", label: "Not matched" },
  { value: "not_applied", label: "Not applied" },
];
const KIND: Record<Payment["kind"], string> = {
  subscription: "Subscription",
  withdrawal: "Withdrawal",
  wallet: "Wallet top-up",
  unassigned: "Not assigned",
};
// money in or out, so a withdrawal is never read as a payment
const money = (p: Payment) => `${p.kind === "withdrawal" ? "− " : ""}${formatKes(p.amount)}`;

const who = (a: Applied) => `${a.owner}${a.shops.length ? ` · ${a.shops.join(", ")}` : ""}`;

// one short line: who the money is for. Everything else is in the row's details.
function summary(p: Payment): string {
  const a = p.appliedTo[0];
  if (p.kind === "withdrawal") return a ? a.owner.replace(/^Partner: /, "") : "No partner";
  if (!a) return p.outcome === "accepted" ? "Accepted without assigning" : p.outcome === "other" ? "Not on a subscription" : "—";
  const first = a.shops[0];
  if (!first) return a.owner;
  const name = first.trim().toLowerCase() === a.owner.trim().toLowerCase() ? first : `${a.owner} · ${first}`;
  return a.shops.length > 1 ? `${name} +${a.shops.length - 1}` : name;
}

function Flags({ p }: { p: Payment }) {
  return (
    <>
      {p.kind === "withdrawal" && p.note.startsWith("Not recorded") && (
        <span className="shrink-0 text-xs text-amber-600 dark:text-amber-500">Not completed</span>
      )}
      {p.warnings.length > 0 && (
        <span className="shrink-0 text-amber-600 dark:text-amber-500" title={p.warnings.join("\n")}>
          <AlertTriangle className="h-4 w-4" />
          <span className="sr-only">Needs checking</span>
        </span>
      )}
    </>
  );
}

function TypeBadge({ p }: { p: Payment }) {
  return (
    <Badge
      className="whitespace-nowrap"
      variant={p.kind === "withdrawal" ? "outline" : p.kind === "unassigned" && p.outcome !== "accepted" ? "destructive" : "secondary"}
    >
      {KIND[p.kind]}
    </Badge>
  );
}

const SOURCE: Record<Payment["source"], string> = {
  received: "Confirmation received by the server",
  log_import: "Imported from the server log",
  records: "From payment records",
};

function Details({ p, onUndo }: { p: Payment; onUndo: (p: Payment) => void }) {
  const facts: [string, string][] = [
    ["Reference", p.reference],
    ["Payer ID", p.payerPhone],
    ["Source", SOURCE[p.source]],
    ["Status", p.note],
  ];
  return (
    <div className="space-y-2 text-sm">
      {p.warnings.map((w) => (
        <div key={w} className="flex items-start gap-1 text-amber-600 dark:text-amber-500">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{w}</span>
        </div>
      ))}
      {p.review && (
        <div>
          Accepted without assigning by {p.review.by}, {formatDateTime(p.review.at)}
          {p.review.note ? `: ${p.review.note}` : ""}{" "}
          <button type="button" className="underline" onClick={() => onUndo(p)}>Undo</button>
        </div>
      )}
      {p.appliedTo.map((a, i) => (
        <div key={i}>
          {who(a)}
          {a.endDate ? <span className="text-muted-foreground"> · until {formatDateTime(a.endDate)}</span> : null}
        </div>
      ))}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-all">{v}</dd>
          </Fragment>
        ))}
      </dl>
      {p.candidates.length > 0 && (
        <div className="text-xs">
          <div className="text-muted-foreground">Checkouts with this reference</div>
          <ul className="mt-1 space-y-1">
            {p.candidates.map((c) => (
              <li key={c.subscriptionId}>{who(c)} · {c.paid ? "paid" : "unpaid"} · made {formatDateTime(c.createdAt)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function PaymentsReceived() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [outcome, setOutcome] = useState(ANY);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [type, setType] = useState(ANY);
  const [accepting, setAccepting] = useState<Payment | null>(null);
  const [reason, setReason] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const toggle = (id: string) => setOpenId((v) => (v === id ? null : id));
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (body: { key?: string; action: "accept" | "undo"; note?: string }) =>
      customFetch<{ message: string }>("/api/payments/received/review", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), responseType: "json",
      }),
    onSuccess: (r) => { setAccepting(null); setReason(""); toast({ title: r.message }); client.invalidateQueries({ queryKey: ["payments-received"] }); },
    onError: () => { toast({ title: "Could not save that. Reload the page and try again.", variant: "destructive" }); client.invalidateQueries({ queryKey: ["payments-received"] }); },
  });
  const undo = (p: Payment) => save.mutate({ key: p.key, action: "undo" });

  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => setPage(1), [term, type, outcome, from, to]);

  const params = new URLSearchParams({ page: String(page), limit: "25" });
  if (term) params.set("search", term);
  if (type !== ANY) params.set("type", type);
  if (outcome !== ANY) params.set("outcome", outcome);
  if (from) params.set("from", from);
  if (to) params.set("to", to);

  const { data, isLoading, error, isFetching } = useQuery<Response>({
    queryKey: ["payments-received", params.toString()],
    queryFn: () => customFetch<Response>(`/api/payments/received?${params}`, { method: "GET", responseType: "json" }),
    placeholderData: keepPreviousData,
    refetchInterval: 60000,
  });
  const rows = data?.data ?? [];
  const waiting = data?.unassigned ?? [];
  const hasFilters = !!(search || from || to || type !== ANY || outcome !== ANY);
  const clear = () => { setSearch(""); setTerm(""); setType(ANY); setOutcome(ANY); setFrom(""); setTo(""); };
  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeader title="Payments" description="M-Pesa payments received or recorded, what each one paid for, and withdrawals." />

      {data && (
        <Card className="page-card">
          <CardHeader>
            <CardTitle>
              Waiting to be assigned
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {waiting.length} · {formatKes(waiting.reduce((n, p) => n + p.amount, 0))}
              </span>
            </CardTitle>
            <p className="text-sm text-muted-foreground">Payments attached to no subscription, wallet or other transaction. Check the receipt on M-Pesa before accepting one.</p>
          </CardHeader>
          <CardContent>
            {waiting.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing is waiting.</p>
            ) : (
              <div className="max-h-96 divide-y overflow-y-auto rounded-lg border">
                {waiting.map((p) => (
                  <div key={p.key} className="flex flex-col gap-2 px-3 py-2 md:flex-row md:items-center md:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3">
                        <span className="font-mono text-sm font-medium">{p.transId || "No receipt"}</span>
                        <span className="font-medium">{formatKes(p.amount)}</span>
                        <span className="text-sm">{p.payerName}</span>
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {formatDateTime(p.paidAt ?? p.receivedAt)} · ref {p.reference || "—"}
                        {p.candidates[0] ? ` · likely ${summary({ ...p, appliedTo: [p.candidates[0]] })}` : ""}
                      </div>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => { setReason(""); setAccepting(p); }}>Accept without assigning</Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={!!accepting} onOpenChange={(open) => !open && setAccepting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Accept without assigning?</DialogTitle>
            <DialogDescription>
              {accepting ? `${accepting.transId || "This payment"}, ${formatKes(accepting.amount)}. ` : ""}
              It leaves the waiting list and is marked as accepted. No subscription or wallet changes, and you can undo this.
            </DialogDescription>
          </DialogHeader>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Note (optional)</label>
            <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="For example: payment for another service" />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAccepting(null)}>Cancel</Button>
            <Button disabled={save.isPending} onClick={() => save.mutate({ key: accepting?.key, action: "accept", note: reason })}>
              {save.isPending ? "Saving…" : "Accept payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card className="page-card">
        <CardHeader>
          <CardTitle>
            All records
            {data && <span className="ml-2 text-sm font-normal text-muted-foreground">{data.summary.count} found · {data.summary.attention} need attention</span>}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FilterBar className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end" active={hasFilters}>
            <div className="lg:w-72">
              <label className="mb-1 block text-xs text-muted-foreground">Search</label>
              <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Receipt, reference, shop, owner, payer…" />
            </div>
            <div className="lg:w-44">
              <label className="mb-1 block text-xs text-muted-foreground">Type</label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>All</SelectItem>
                  {TYPES.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="lg:w-48">
              <label className="mb-1 block text-xs text-muted-foreground">Result</label>
              <Select value={outcome} onValueChange={setOutcome}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>All</SelectItem>
                  {RESULTS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="lg:w-40">
              <label className="mb-1 block text-xs text-muted-foreground">From</label>
              <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="lg:w-40">
              <label className="mb-1 block text-xs text-muted-foreground">To</label>
              <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            </div>
            {hasFilters && <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}
          </FilterBar>

          {data?.truncated && <p className="mb-3 text-sm text-muted-foreground">Only the newest entries are searched. Use the dates to look further back.</p>}
          {isLoading ? (
            <div className="p-4">Loading payments...</div>
          ) : error ? (
            <div className="p-4 text-sm text-destructive">Could not load the payments. If you have been signed in for a long time, sign out and in again.</div>
          ) : rows.length === 0 ? (
            <div className="rounded-lg border p-8 text-center text-muted-foreground">No payments found.</div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8" />
                      <TableHead>Date</TableHead>
                      <TableHead>Receipt</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>For</TableHead>
                      <TableHead>Payer</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((p) => (
                      <Fragment key={p.id}>
                        <TableRow className="cursor-pointer" onClick={() => toggle(p.id)}>
                          <TableCell className="pr-0">
                            <button type="button" aria-expanded={openId === p.id} aria-label={`Details of ${p.transId || "payment"}`} className="flex text-muted-foreground">
                              <ChevronRight className={`h-4 w-4 transition-transform ${openId === p.id ? "rotate-90" : ""}`} />
                            </button>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(p.paidAt ?? p.receivedAt)}</TableCell>
                          <TableCell className="whitespace-nowrap font-mono">{p.transId || "—"}</TableCell>
                          <TableCell><TypeBadge p={p} /></TableCell>
                          <TableCell className="w-full max-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate">{summary(p)}</span>
                              <Flags p={p} />
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{p.payerName || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{money(p)}</TableCell>
                        </TableRow>
                        {openId === p.id && (
                          <TableRow className="bg-muted/30 hover:bg-muted/30">
                            <TableCell />
                            <TableCell colSpan={6}><Details p={p} onUndo={undo} /></TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y rounded-lg border md:hidden">
                {rows.map((p) => (
                  <div key={p.id} className="p-3">
                    <button type="button" aria-expanded={openId === p.id} className="w-full text-left" onClick={() => toggle(p.id)}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{summary(p)}</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums">{money(p)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        <TypeBadge p={p} />
                        <span className="truncate">{formatDateTime(p.paidAt ?? p.receivedAt)}</span>
                        <Flags p={p} />
                      </div>
                    </button>
                    {openId === p.id && (
                      <div className="mt-2 space-y-2 border-t pt-2">
                        <div className="text-sm"><span className="font-mono">{p.transId || "No receipt"}</span>{p.payerName ? ` · ${p.payerName}` : ""}</div>
                        <Details p={p} onUndo={undo} />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <Button variant="outline" size="sm" onClick={() => setPage((n) => Math.max(1, n - 1))} disabled={page <= 1 || isFetching}>Previous</Button>
                <span className="text-sm text-muted-foreground">Page {data?.currentPage ?? 1} of {data?.totalPages ?? 1}</span>
                <Button variant="outline" size="sm" onClick={() => setPage((n) => n + 1)} disabled={page >= (data?.totalPages ?? 1) || isFetching}>Next</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
