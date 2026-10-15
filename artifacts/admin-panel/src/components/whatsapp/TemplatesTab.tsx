import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Download, FileJson, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage, waErrorStatus, type WaTemplate } from "@/lib/whatsapp";

type TemplatesResponse = { data: WaTemplate[]; syncConfigured: boolean };

const CATEGORIES = ["UTILITY", "MARKETING", "AUTHENTICATION"];
const STATUSES = ["APPROVED", "PENDING", "REJECTED"];
const EMPTY = { name: "", language: "en", category: "UTILITY", status: "APPROVED", body_preview: "" };

const IMPORT_EXAMPLE = `[
  {
    "name": "renewal_reminder",
    "language": "en",
    "category": "UTILITY",
    "body_preview": "Hi {{1}}, your Pointify plan ends on {{2}}."
  }
]`;

function TemplateDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (o: boolean) => void; initial: typeof EMPTY }) {
  const [form, setForm] = useState(initial);
  const save = useWaMutation(
    () => waFetch("/templates", "POST", { ...form, name: form.name.trim(), body_preview: form.body_preview.trim() || null }),
    { success: "Template saved", errorTitle: "Could not save template", onSuccess: () => onOpenChange(false) },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add / edit template</DialogTitle>
          <DialogDescription>
            Use the name and language exactly as approved on WhatsApp. Saving an existing name and language updates it.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 space-y-2">
              <Label htmlFor="tpl-name">Name</Label>
              <Input id="tpl-name" value={form.name} placeholder="renewal_reminder" onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tpl-lang">Language</Label>
              <Input id="tpl-lang" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tpl-body">Body preview</Label>
            <Textarea id="tpl-body" rows={4} value={form.body_preview} onChange={(e) => setForm({ ...form, body_preview: e.target.value })}
              placeholder="Hi {{1}}, your Pointify plan ends on {{2}}." />
            <p className="text-xs text-muted-foreground">Write variables as {"{{1}}"}, {"{{2}}"} ... in the order the approved template uses them.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!form.name.trim() || save.isPending} onClick={() => save.mutate(undefined)}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [text, setText] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const imp = useWaMutation((templates: unknown[]) => waFetch<{ imported: number }>("/templates/import", "POST", { templates }), {
    success: (r) => `Imported ${r.imported} template${r.imported === 1 ? "" : "s"}`,
    errorTitle: "Import failed",
    onSuccess: () => { setText(""); onOpenChange(false); },
  });

  const submit = () => {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.templates) ? parsed.templates : null;
      if (!list || list.length === 0) throw new Error("Expected a JSON array of templates");
      setParseError(null);
      imp.mutate(list);
    } catch (e) {
      setParseError(e instanceof Error ? e.message : "Invalid JSON");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import templates (JSON)</DialogTitle>
          <DialogDescription>Paste a JSON array. Each item needs a name; language, category, status and body_preview are optional.</DialogDescription>
        </DialogHeader>
        <Textarea rows={10} className="font-mono text-xs" value={text} placeholder={IMPORT_EXAMPLE} onChange={(e) => setText(e.target.value)} />
        {parseError && <p className="text-sm text-destructive">{parseError}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!text.trim() || imp.isPending} onClick={submit}>
            {imp.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TemplatesTab() {
  const { toast } = useToast();
  const { data, isLoading, error } = useWaQuery<TemplatesResponse>("/templates");
  const [editing, setEditing] = useState<typeof EMPTY | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState<WaTemplate | null>(null);

  const sync = useWaMutation(() => waFetch<{ synced: number }>("/templates/sync", "POST"), { success: (r) => `Synced ${r.synced} templates`, quiet: true });
  const del = useWaMutation((id: number) => waFetch(`/templates/${id}`, "DELETE"), {
    success: "Template deleted", errorTitle: "Could not delete", onSuccess: () => setDeleting(null),
  });

  const rows = data?.data ?? [];

  return (
    <Card className="page-card">
      <CardHeader className="space-y-3">
        <div>
          <CardTitle>Message templates</CardTitle>
          <CardDescription>
            WhatsApp only lets the assistant start a conversation with an approved template. Variables are written {"{{1}}"}, {"{{2}}"} in the body preview and filled per recipient in campaigns.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setEditing(EMPTY)}><Plus className="mr-2 h-4 w-4" />Add / edit template</Button>
          <Button variant="outline" onClick={() => setImportOpen(true)}><FileJson className="mr-2 h-4 w-4" />Import JSON</Button>
          <Button variant="outline" disabled={sync.isPending} onClick={() => {
            sync.mutate(undefined, {
              onError: (err) => {
                if (waErrorStatus(err) === 400) {
                  toast({
                    title: "Sync is not available yet",
                    description: "Lead Intel has not given us the template list endpoint yet. Add templates by hand or paste them with Import JSON.",
                  });
                } else {
                  toast({ title: "Sync failed", description: waErrorMessage(err), variant: "destructive" });
                }
              },
            });
          }}>
            {sync.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}Sync from Lead Intel
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : error ? (
          <p className="text-sm text-destructive">{waErrorMessage(error)}</p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No templates yet. Add one or import a JSON list.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Language</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Variables</TableHead>
                  <TableHead>Preview</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.name}</TableCell>
                    <TableCell>{t.language}</TableCell>
                    <TableCell>{t.category ?? "—"}</TableCell>
                    <TableCell><Badge variant={t.status === "APPROVED" ? "default" : "secondary"}>{t.status}</Badge></TableCell>
                    <TableCell className="text-right">{t.variableCount}</TableCell>
                    <TableCell className="min-w-[220px] max-w-xs whitespace-pre-wrap text-sm text-muted-foreground">{t.bodyPreview ?? "—"}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" title="Edit" onClick={() => setEditing({
                          name: t.name, language: t.language, category: t.category ?? "UTILITY", status: t.status, body_preview: t.bodyPreview ?? "",
                        })}>
                          <Pencil className="h-4 w-4" /><span className="sr-only">Edit</span>
                        </Button>
                        <Button size="icon" variant="ghost" title="Delete" onClick={() => setDeleting(t)}>
                          <Trash2 className="h-4 w-4 text-destructive" /><span className="sr-only">Delete</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {editing && <TemplateDialog open onOpenChange={(o) => !o && setEditing(null)} initial={editing} />}
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>This only removes it from this list. The template itself on WhatsApp is not touched.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => { e.preventDefault(); if (deleting) del.mutate(deleting.id); }}>
              {del.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
