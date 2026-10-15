import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CheckCircle2, Loader2, PhoneCall, Search, Smartphone } from "lucide-react";
import {
  waFetch, useWaMutation, useWaQuery, waErrorMessage,
  type WaConnection,
} from "@/lib/whatsapp";

type Mode = "menu" | "claim" | "lookup" | "setup";

const PHONE_HINT = "+254700000000 or 0700000000";

/** Key/value rows for whatever Lead Intel returned (never contains secrets: the bot strips them). */
function Facts({ data }: { data: Record<string, unknown> }) {
  const rows = Object.entries(data).filter(([, v]) => v !== null && typeof v !== "object");
  return (
    <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 rounded-md bg-muted p-3 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="break-all">{String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function ConnectionResult({ connection, note }: { connection: WaConnection; note?: string }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-green-700 dark:text-green-400">
        <CheckCircle2 className="h-5 w-5" />
        <span className="font-medium">{connection.displayPhoneNumber ?? "Number"} is connected</span>
      </div>
      <div className="flex items-center gap-2 text-sm">
        Webhook:
        <Badge variant={connection.webhookConfigured ? "default" : "destructive"}>
          {connection.webhookConfigured ? "Configured" : "Not set"}
        </Badge>
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

function ClaimWizard() {
  const [phone, setPhone] = useState("");
  const [claimId, setClaimId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [checked, setChecked] = useState<Record<string, unknown> | null>(null);

  const check = useWaMutation((p: string) => waFetch<Record<string, unknown>>("/connections/claim/check", "POST", { phone: p }), {
    errorTitle: "Lookup failed",
    onSuccess: setChecked,
  });
  const start = useWaMutation((p: string) => waFetch<{ claimId: string }>("/connections/claim", "POST", { phone: p }), {
    success: "Code sent by SMS",
    errorTitle: "Could not start the claim",
    onSuccess: (r) => setClaimId(String(r.claimId)),
  });
  const verify = useWaMutation(
    (v: { id: string; code: string }) =>
      waFetch<{ connection: WaConnection; webhookConfigured: boolean; note?: string }>(`/connections/claim/${encodeURIComponent(v.id)}/verify`, "POST", { code: v.code }),
    { errorTitle: "Code not accepted" },
  );

  if (verify.data) return <ConnectionResult connection={verify.data.connection} note={verify.data.note} />;

  if (claimId) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Lead Intel sent a 6-digit code by SMS to {phone}. It is valid for 10 minutes and allows 5 attempts.
        </p>
        <div className="space-y-2">
          <Label htmlFor="claim-code">Verification code</Label>
          <Input id="claim-code" inputMode="numeric" maxLength={6} value={code} placeholder="123456"
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        </div>
        <Button className="w-full" disabled={code.length !== 6 || verify.isPending} onClick={() => verify.mutate({ id: claimId, code })}>
          {verify.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Verify and connect
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="claim-phone">Phone number</Label>
        <Input id="claim-phone" value={phone} placeholder={PHONE_HINT} onChange={(e) => { setPhone(e.target.value); setChecked(null); }} />
      </div>
      {checked && (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            {checked.claimable === false ? "This number cannot be claimed." : "Lead Intel can claim this number."}
          </p>
          <Facts data={checked} />
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="outline" className="flex-1" disabled={phone.trim().length < 7 || check.isPending} onClick={() => check.mutate(phone.trim())}>
          {check.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Check number
        </Button>
        <Button className="flex-1" disabled={!checked || checked.claimable === false || start.isPending} onClick={() => start.mutate(phone.trim())}>
          {start.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send SMS code
        </Button>
      </div>
    </div>
  );
}

function LookupForm() {
  const [phone, setPhone] = useState("");
  const lookup = useWaMutation(
    (p: string) => waFetch<{ connection: WaConnection; next: string | null }>("/connections/lookup", "POST", { phone: p }),
    { errorTitle: "Lookup failed" },
  );
  if (lookup.data) {
    return <ConnectionResult connection={lookup.data.connection} note={lookup.data.next ? "Use the Re-apply webhook action on the Connections tab so Lead Intel sends messages to the assistant." : undefined} />;
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Finds a number that is already connected to this platform on Lead Intel and adds it here.</p>
      <div className="space-y-2">
        <Label htmlFor="lookup-phone">Phone number</Label>
        <Input id="lookup-phone" value={phone} placeholder={PHONE_HINT} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <Button className="w-full" disabled={phone.trim().length < 7 || lookup.isPending} onClick={() => lookup.mutate(phone.trim())}>
        {lookup.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Find number
      </Button>
    </div>
  );
}

type SetupStatus = { status: string; requestId?: string; errorCode?: string | null; errorMessage?: string | null; [k: string]: unknown };

function SetupForm() {
  const [form, setForm] = useState({ countryCode: "254", phoneNumber: "", businessName: "", displayName: "" });
  const [requestId, setRequestId] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const create = useWaMutation(
    () =>
      waFetch<{ requestId: string }>("/connections/setup", "POST", {
        countryCode: form.countryCode.replace(/\D/g, ""),
        // accept a national number written with a leading 0
        phoneNumber: form.phoneNumber.replace(/\D/g, "").replace(/^0+/, ""),
        businessName: form.businessName.trim(),
        displayName: form.displayName.trim(),
      }),
    { success: "Setup request submitted", errorTitle: "Setup failed", onSuccess: (r) => setRequestId(r.requestId) },
  );
  const cancel = useWaMutation(() => waFetch(`/connections/setup/${requestId}`, "DELETE"), {
    success: "Setup cancelled",
    errorTitle: "Could not cancel",
    onSuccess: () => setRequestId(null),
  });

  // Poll until the request reaches a final state.
  const status = useWaQuery<SetupStatus>(`/connections/setup/${requestId}`, { enabled: !!requestId });
  const state = status.data?.status;
  const final = state === "connected" || state === "failed" || state === "cancelled";
  const { refetch } = status;
  useEffect(() => {
    if (!requestId || final) return;
    const t = setInterval(() => void refetch(), 4000);
    return () => clearInterval(t);
  }, [requestId, final, refetch]);

  if (requestId) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm">
          Status:
          <Badge variant={state === "connected" ? "default" : state === "failed" ? "destructive" : "secondary"}>{state ?? "pending"}</Badge>
          {!final && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        {state === "awaiting_code" && (
          <p className="text-sm text-muted-foreground">Lead Intel is waiting for the verification code to be completed for this number. This page updates by itself.</p>
        )}
        {state === "connected" && <p className="text-sm text-green-700 dark:text-green-400">The number is connected. It now appears on the Connections tab.</p>}
        {(status.data?.errorCode || status.data?.errorMessage) && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {status.data?.errorCode && <strong>{status.data.errorCode}: </strong>}{status.data?.errorMessage}
          </p>
        )}
        {status.error && <p className="text-sm text-destructive">{waErrorMessage(status.error)}</p>}
        <div className="flex gap-2">
          {!final && (
            <Button variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate(undefined)}>
              {cancel.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Cancel request
            </Button>
          )}
          {final && <Button variant="outline" onClick={() => setRequestId(null)}>Start over</Button>}
        </div>
      </div>
    );
  }

  const valid = /^\d{1,4}$/.test(form.countryCode) && /^\d{6,14}$/.test(form.phoneNumber.replace(/\D/g, "").replace(/^0+/, "")) && form.businessName.trim() && form.displayName.trim();
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Registers a brand-new number with WhatsApp through Lead Intel. The number must not already be on WhatsApp.</p>
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-2">
          <Label htmlFor="setup-cc">Country code</Label>
          <Input id="setup-cc" inputMode="numeric" value={form.countryCode} onChange={set("countryCode")} />
        </div>
        <div className="col-span-2 space-y-2">
          <Label htmlFor="setup-phone">Phone number</Label>
          <Input id="setup-phone" inputMode="numeric" value={form.phoneNumber} placeholder="700000000" onChange={set("phoneNumber")} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="setup-biz">Business name</Label>
        <Input id="setup-biz" value={form.businessName} onChange={set("businessName")} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="setup-display">Display name (shown on WhatsApp)</Label>
        <Input id="setup-display" value={form.displayName} onChange={set("displayName")} />
      </div>
      <Button className="w-full" disabled={!valid || create.isPending} onClick={() => create.mutate(undefined)}>
        {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Start setup
      </Button>
    </div>
  );
}

const OPTIONS: { mode: Exclude<Mode, "menu">; title: string; text: string; icon: typeof Search }[] = [
  { mode: "claim", title: "Claim an existing Lead Intel number", text: "Verify ownership with an SMS code.", icon: Smartphone },
  { mode: "lookup", title: "Find a number already connected", text: "Add a number that is already linked to this platform.", icon: Search },
  { mode: "setup", title: "Set up a fresh number", text: "Register a new number with WhatsApp.", icon: PhoneCall },
];

export function ConnectNumberDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [mode, setMode] = useState<Mode>("menu");
  useEffect(() => { if (!open) setMode("menu"); }, [open]);
  const current = OPTIONS.find((o) => o.mode === mode);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{current ? current.title : "Connect a number"}</DialogTitle>
          <DialogDescription>{current ? current.text : "Choose how the number is connected today."}</DialogDescription>
        </DialogHeader>
        {mode === "menu" ? (
          <div className="space-y-2">
            {OPTIONS.map((o) => (
              <button key={o.mode} type="button" onClick={() => setMode(o.mode)}
                className="flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted">
                <o.icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                <span>
                  <span className="block text-sm font-medium">{o.title}</span>
                  <span className="block text-xs text-muted-foreground">{o.text}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setMode("menu")}>
              <ArrowLeft className="mr-1 h-4 w-4" />Back
            </Button>
            {mode === "claim" && <ClaimWizard />}
            {mode === "lookup" && <LookupForm />}
            {mode === "setup" && <SetupForm />}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
