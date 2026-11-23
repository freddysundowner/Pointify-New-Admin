import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertCircle, ArrowLeft, BadgeCheck, Ban, Check, CheckCheck, Clock, Loader2, RotateCw, Search, Send, Unlink } from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage, type WaConversation, type WaMessage, type WaThread } from "@/lib/whatsapp";

function Ticks({ status }: { status: string | null }) {
  if (status === "read") return <CheckCheck className="h-3.5 w-3.5 text-sky-500" aria-label="read" />;
  if (status === "delivered") return <CheckCheck className="h-3.5 w-3.5" aria-label="delivered" />;
  if (status === "sent" || status === "accepted") return <Check className="h-3.5 w-3.5" aria-label="sent" />;
  if (status === "failed" || status === "blocked_safe_mode") return <AlertCircle className="h-3.5 w-3.5 text-destructive" aria-label={status} />;
  return <Clock className="h-3.5 w-3.5" aria-label={status ?? "pending"} />;
}

function Bubble({ m, onResend, resending }: { m: WaMessage; onResend: (id: number) => void; resending: boolean }) {
  const out = m.direction === "out";
  // text, and the daily-summary template, can be rebuilt; other templates' variables and a document's url are not stored
  const canResend = out && (m.status === "failed" || m.status === "blocked_safe_mode")
    && (m.type === "text" || m.type === "interactive" || (m.type === "template" && m.source === "summary" && (m.body ?? "").startsWith("Daily summary: ")));
  return (
    <div className={cn("flex", out ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm", out ? "bg-primary/10" : "bg-muted")}>
        {m.template && <Badge variant="outline" className="mb-1">Template: {m.template}</Badge>}
        <p className="whitespace-pre-wrap break-words">{m.body ?? `(${m.type})`}</p>
        {m.error && <p className="mt-1 text-xs text-destructive">{m.error}</p>}
        {canResend && (
          <Button size="sm" variant="outline" className="mt-2 h-7" disabled={resending} onClick={() => onResend(m.id)}>
            {resending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RotateCw className="mr-1 h-3.5 w-3.5" />}Resend
          </Button>
        )}
        <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
          {m.source && out && <span>{m.source}</span>}
          <span>{formatDateTime(m.at)}</span>
          {out && <Ticks status={m.status} />}
        </div>
      </div>
    </div>
  );
}

function Thread({ id, blocked, onBack }: { id: number; blocked: boolean; onBack: () => void }) {
  const { data, isLoading, error } = useWaQuery<WaThread>(`/conversations/${id}/messages`, { refetchInterval: 5000 });
  const [text, setText] = useState("");
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const count = data?.data.length ?? 0;
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [count, id]);

  const reply = useWaMutation(() => waFetch(`/conversations/${id}/reply`, "POST", { text: text.trim() }), {
    errorTitle: "Reply not sent", onSuccess: () => setText(""),
  });
  const resend = useWaMutation((messageId: number) => waFetch<{ status: string }>(`/conversations/${id}/messages/${messageId}/resend`, "POST"), {
    errorTitle: "Message not resent",
    success: (r) => (r.status === "failed" || r.status === "blocked_safe_mode" ? "Still could not send, see the error on the message" : "Message resent"),
  });
  const block = useWaMutation((blocked: boolean) => waFetch(`/conversations/${id}/block`, "POST", { blocked }), { success: "Updated" });
  const unlink = useWaMutation(() => waFetch(`/conversations/${id}/unlink`, "POST"), {
    success: "Verification removed", onSuccess: () => setUnlinkOpen(false),
  });
  if (isLoading) return <Skeleton className="m-4 h-64" />;
  if (error || !data) return <p className="p-4 text-sm text-destructive">{waErrorMessage(error)}</p>;
  const { contact } = data;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack}><ArrowLeft className="h-4 w-4" /><span className="sr-only">Back</span></Button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 font-medium">
            <span className="truncate">{contact.name ?? contact.phone}</span>
            {contact.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-green-600" aria-label="verified owner" />}
          </div>
          <div className="truncate text-xs text-muted-foreground">{contact.phone}{contact.adminName ? ` · ${contact.adminName}` : ""}</div>
        </div>
        <Button size="sm" variant="outline" disabled={block.isPending} onClick={() => block.mutate(!blocked)}>
          <Ban className="mr-1 h-4 w-4" />{blocked ? "Unblock" : "Block"}
        </Button>
        {contact.verified && (
          <Button size="sm" variant="outline" onClick={() => setUnlinkOpen(true)}><Unlink className="mr-1 h-4 w-4" />Unlink</Button>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {data.data.map((m) => <Bubble key={m.id} m={m} onResend={(mid) => resend.mutate(mid)} resending={resend.isPending && resend.variables === m.id} />)}
        <div ref={bottom} />
      </div>
      <div className="border-t p-3">
        {contact.windowOpen ? (
          <div className="flex gap-2">
            <Textarea rows={2} value={text} placeholder="Write a reply..." onChange={(e) => setText(e.target.value)} maxLength={3900} />
            <Button className="self-end" disabled={!text.trim() || reply.isPending} onClick={() => reply.mutate(undefined)}>
              {reply.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}<span className="sr-only">Send</span>
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Outside WhatsApp's 24-hour window: send an approved template instead.</p>
        )}
      </div>

      <AlertDialog open={unlinkOpen} onOpenChange={setUnlinkOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unlink verification?</AlertDialogTitle>
            <AlertDialogDescription>
              The assistant forgets that this number belongs to {contact.adminName ?? "a shop owner"}. They must verify again before the assistant shares account data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); unlink.mutate(undefined); }}>Unlink</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function ConversationsTab() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  useEffect(() => { const t = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);

  const { data, isLoading, error } = useWaQuery<{ total: number; page: number; data: WaConversation[] }>(
    `/conversations?search=${encodeURIComponent(query)}&page=${page}`,
    { refetchInterval: 15000 },
  );
  const rows = data?.data ?? [];
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 30));

  return (
    <Card className="page-card overflow-hidden">
      <div className="grid h-[70vh] min-h-[420px] md:grid-cols-[320px_1fr]">
        <div className={cn("flex min-h-0 flex-col border-r", selected !== null && "hidden md:flex")}>
          <div className="relative border-b p-3">
            <Search className="absolute left-5 top-5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {isLoading ? <Skeleton className="m-3 h-32" /> : error ? (
              <p className="p-3 text-sm text-destructive">{waErrorMessage(error)}</p>
            ) : rows.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No conversations yet.</p>
            ) : rows.map((c) => (
              <button key={c.id} type="button" onClick={() => setSelected(c.id)}
                className={cn("w-full border-b p-3 text-left hover:bg-muted", selected === c.id && "bg-muted")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1 font-medium">
                    <span className="truncate">{c.name ?? c.phone}</span>
                    {c.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-green-600" aria-label="verified owner" />}
                    {c.blocked && <Badge variant="destructive" className="ml-1">blocked</Badge>}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{formatDateTime(c.last.at)}</span>
                </div>
                <div className="truncate text-xs text-muted-foreground">{c.phone}</div>
                <div className="truncate text-sm text-muted-foreground">{c.last.direction === "out" ? "You: " : ""}{c.last.body}</div>
              </button>
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t p-2 text-xs">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {page} of {pages}</span>
              <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </div>
        <div className={cn("min-h-0", selected === null && "hidden md:block")}>
          {selected === null ? (
            <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">Select a conversation to read it.</div>
          ) : (
            <Thread key={selected} id={selected} blocked={rows.find((c) => c.id === selected)?.blocked ?? false} onBack={() => setSelected(null)} />
          )}
        </div>
      </div>
    </Card>
  );
}
