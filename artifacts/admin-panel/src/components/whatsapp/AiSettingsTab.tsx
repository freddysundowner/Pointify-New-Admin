import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { KeyRound, Loader2, PlayCircle } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import { waFetch, useWaMutation, useWaQuery, waErrorMessage, type WaModel, type WaSettingsResponse } from "@/lib/whatsapp";

type Provider = "openai" | "gemini";
type TestResult = { provider: string; model: string; text: string; inputTokens: number; outputTokens: number; estimatedCostUsd: number | null };
type Usage = { days: number; data: { provider: string; model: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number | null }[] };

const usd = (n: number | null | undefined, digits = 4) => (n === null || n === undefined ? "n/a" : `$${n.toFixed(digits)}`);

function ModelSettings({ settings }: { settings: WaSettingsResponse }) {
  const s = settings.settings;
  const [provider, setProvider] = useState<Provider>((s["llm.provider"] as Provider) ?? "openai");
  const [models, setModels] = useState({ openai: String(s["llm.model.openai"] ?? ""), gemini: String(s["llm.model.gemini"] ?? "") });
  const [maxTokens, setMaxTokens] = useState(String(s["llm.max_tokens"] ?? 600));
  const [budget, setBudget] = useState(String(s["llm.daily_budget_usd"] ?? 5));
  const [days, setDays] = useState(String(s["verification.days"] ?? 30));
  const [pricing, setPricing] = useState(s["llm.pricing"] ?? {});
  const [live, setLive] = useState<WaModel[]>([]);
  const model = models[provider];
  const price = pricing[model] ?? {};

  useEffect(() => { setLive([]); }, [provider]);

  const load = useWaMutation((p: Provider) => waFetch<{ models: WaModel[] }>(`/llm/models?provider=${p}`), {
    errorTitle: "Could not load models",
    onSuccess: (r) => setLive(r.models),
  });
  const save = useWaMutation(
    () =>
      waFetch("/settings", "PUT", {
        provider,
        model_openai: models.openai.trim() || undefined,
        model_gemini: models.gemini.trim() || undefined,
        max_tokens: Number(maxTokens),
        daily_budget_usd: Number(budget),
        verification_days: Number(days),
        pricing,
      }),
    { success: "AI settings saved", errorTitle: "Could not save settings" },
  );

  const setPrice = (k: "in" | "out", v: string) => {
    const next = { ...price } as { in?: number; out?: number };
    if (v === "" || Number.isNaN(Number(v))) delete next[k]; else next[k] = Number(v);
    setPricing({ ...pricing, [model]: next });
  };

  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle>Model and limits</CardTitle>
        <CardDescription>Which AI answers shop owners, and how much it may spend.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Provider</Label>
            <Select value={provider} onValueChange={(v) => setProvider(v as Provider)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="openai">OpenAI</SelectItem>
                <SelectItem value="gemini">Gemini</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ai-model">Model ({provider})</Label>
            <Input id="ai-model" value={model} placeholder="model id" onChange={(e) => setModels({ ...models, [provider]: e.target.value })} />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={load.isPending || !settings.keysSet[provider]} onClick={() => load.mutate(provider)}>
              {load.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Load available models
            </Button>
            {!settings.keysSet[provider] && <span className="text-xs text-muted-foreground">Add the {provider} API key first.</span>}
          </div>
          {live.length > 0 && (
            <Select value={live.some((m) => m.id === model) ? model : ""} onValueChange={(v) => setModels({ ...models, [provider]: v })}>
              <SelectTrigger><SelectValue placeholder={`${live.length} models available: pick one`} /></SelectTrigger>
              <SelectContent>
                {live.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.id}{m.pricing ? ` (in $${m.pricing.in ?? "?"} / out $${m.pricing.out ?? "?"} per 1M)` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="ai-max">Max tokens per reply (100-4000)</Label>
            <Input id="ai-max" type="number" min={100} max={4000} value={maxTokens} onChange={(e) => setMaxTokens(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ai-budget">Daily budget (USD)</Label>
            <Input id="ai-budget" type="number" min={0} max={1000} step="0.5" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ai-days">Verification valid for (days)</Label>
            <Input id="ai-days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
        </div>

        <div className="space-y-2 rounded-md border p-3">
          <p className="text-sm font-medium">Pricing for {model || "the selected model"} (USD per 1M tokens)</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="price-in">Input</Label>
              <Input id="price-in" type="number" min={0} step="0.01" disabled={!model} value={price.in ?? ""} onChange={(e) => setPrice("in", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="price-out">Output</Label>
              <Input id="price-out" type="number" min={0} step="0.01" disabled={!model} value={price.out ?? ""} onChange={(e) => setPrice("out", e.target.value)} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Prices are estimates that you maintain: the provider does not send them. Cost figures and the daily budget use these numbers.</p>
        </div>

        <Button disabled={save.isPending} onClick={() => save.mutate(undefined)}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save settings
        </Button>
      </CardContent>
    </Card>
  );
}

function KeysCard({ keysSet }: { keysSet: Record<string, boolean> }) {
  const [keys, setKeys] = useState({ openai: "", gemini: "" });
  const save = useWaMutation(
    (body: Partial<Record<Provider, string>>) => waFetch("/llm/keys", "PUT", body),
    { success: "API keys updated", errorTitle: "Could not update keys", onSuccess: () => setKeys({ openai: "", gemini: "" }) },
  );
  const clear = (p: Provider) => save.mutate({ [p]: "" });

  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-muted-foreground" />API keys</CardTitle>
        <CardDescription>Keys are write-only: they are stored encrypted and never shown again. Leave a field empty to keep the current key.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {(["openai", "gemini"] as const).map((p) => (
          <div key={p} className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor={`key-${p}`} className="capitalize">{p} key</Label>
              <Badge variant={keysSet[p] ? "default" : "secondary"}>{keysSet[p] ? "Key set" : "Not set"}</Badge>
            </div>
            <div className="flex gap-2">
              <Input id={`key-${p}`} type="password" autoComplete="new-password" value={keys[p]} placeholder={keysSet[p] ? "Enter a new key to replace it" : "Paste key"}
                onChange={(e) => setKeys({ ...keys, [p]: e.target.value })} />
              {keysSet[p] && <Button variant="outline" disabled={save.isPending} onClick={() => clear(p)}>Remove</Button>}
            </div>
          </div>
        ))}
        <Button disabled={save.isPending || (!keys.openai.trim() && !keys.gemini.trim())}
          onClick={() => save.mutate({ ...(keys.openai.trim() ? { openai: keys.openai.trim() } : {}), ...(keys.gemini.trim() ? { gemini: keys.gemini.trim() } : {}) })}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save keys
        </Button>
      </CardContent>
    </Card>
  );
}

function TestCard() {
  const [msg, setMsg] = useState("Reply with the single word: ready");
  const test = useWaMutation((m: string) => waFetch<TestResult>("/llm/test", "POST", { message: m }), { errorTitle: "Model test failed" });
  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle>Test the saved model</CardTitle>
        <CardDescription>Sends one short message with the saved provider and model. Save settings first if you changed them.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input value={msg} maxLength={500} onChange={(e) => setMsg(e.target.value)} />
          <Button disabled={!msg.trim() || test.isPending} onClick={() => test.mutate(msg.trim())}>
            {test.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}Test model
          </Button>
        </div>
        {test.data && (
          <div className="space-y-1 rounded-md bg-muted p-3 text-sm">
            <p className="whitespace-pre-wrap">{test.data.text}</p>
            <p className="text-xs text-muted-foreground">
              {test.data.provider} / {test.data.model} · {test.data.inputTokens} in, {test.data.outputTokens} out tokens · estimated cost {usd(test.data.estimatedCostUsd, 6)}
              {test.data.estimatedCostUsd === null ? " (no price set for this model)" : ""}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function UsageCard() {
  const { data, isLoading, error } = useWaQuery<Usage>("/llm/usage?days=7");
  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle>Usage, last 7 days</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? <Skeleton className="h-20 w-full" /> : error ? (
          <p className="text-sm text-destructive">{waErrorMessage(error)}</p>
        ) : !data || data.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No AI calls recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead className="text-right">Calls</TableHead>
                  <TableHead className="text-right">Input tokens</TableHead>
                  <TableHead className="text-right">Output tokens</TableHead>
                  <TableHead className="text-right">Est. cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((r) => (
                  <TableRow key={`${r.provider}/${r.model}`}>
                    <TableCell className="capitalize">{r.provider}</TableCell>
                    <TableCell>{r.model}</TableCell>
                    <TableCell className="text-right">{formatNumber(r.calls)}</TableCell>
                    <TableCell className="text-right">{formatNumber(r.inputTokens)}</TableCell>
                    <TableCell className="text-right">{formatNumber(r.outputTokens)}</TableCell>
                    <TableCell className="text-right">{usd(r.costUsd)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AiSettingsTab() {
  const { data, isLoading, error } = useWaQuery<WaSettingsResponse>("/settings");
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error || !data) return <p className="text-sm text-destructive">{waErrorMessage(error)}</p>;
  return (
    <>
      {/* keyed on the saved values so the form resets when fresh settings arrive */}
      <ModelSettings key={JSON.stringify(data.settings)} settings={data} />
      <KeysCard keysSet={data.keysSet} />
      <TestCard />
      <UsageCard />
    </>
  );
}
