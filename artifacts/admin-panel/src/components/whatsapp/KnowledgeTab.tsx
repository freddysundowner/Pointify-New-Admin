import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2 } from "lucide-react";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage } from "@/lib/whatsapp";

type Kb = { lang: string; overridden: boolean; text: string };

function KnowledgeEditor({ lang, label }: { lang: "en" | "sw"; label: string }) {
  const { data, isLoading, error } = useWaQuery<Kb>(`/knowledge/${lang}`);
  const [text, setText] = useState("");
  useEffect(() => { if (data) setText(data.text); }, [data]);

  const save = useWaMutation((t: string | null) => waFetch<Kb>(`/knowledge/${lang}`, "PUT", { text: t }), {
    success: (r) => (r.overridden ? `${label} knowledge saved` : `${label} knowledge restored to default`),
    errorTitle: "Could not save",
  });

  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{label}{data && <Badge variant={data.overridden ? "default" : "secondary"}>{data.overridden ? "Edited" : "Default"}</Badge>}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? <Skeleton className="h-48 w-full" /> : error ? (
          <p className="text-sm text-destructive">{waErrorMessage(error)}</p>
        ) : (
          <>
            <Textarea rows={16} className="font-mono text-xs" value={text} maxLength={40000} onChange={(e) => setText(e.target.value)} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{text.length.toLocaleString()} / 40,000 characters</span>
              <div className="flex gap-2">
                <Button variant="outline" disabled={save.isPending || !data?.overridden} onClick={() => save.mutate(null)}>Restore default</Button>
                <Button disabled={save.isPending || text === data?.text || !text.trim()} onClick={() => save.mutate(text)}>
                  {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function KnowledgeTab() {
  return (
    <>
      <p className="text-sm text-muted-foreground">
        This text is what the assistant uses to explain Pointify to shop owners (features, pricing, how to get help). Keep it accurate: the assistant repeats it.
      </p>
      <div className="grid gap-4 xl:grid-cols-2">
        <KnowledgeEditor lang="en" label="English" />
        <KnowledgeEditor lang="sw" label="Swahili" />
      </div>
    </>
  );
}
