import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Sparkles } from "lucide-react";
import type { UseMutationResult } from "@tanstack/react-query";
import type { WaSettingsResponse } from "@/lib/whatsapp";

type Save = UseMutationResult<unknown, unknown, Record<string, unknown>>;
type SummaryTemplate = { name?: string; language?: string; inline?: boolean };

const SWITCHES = [
  { field: "summary_enabled", key: "summary.enabled", title: "Daily sales summary", text: "Send owners who asked for it a sales summary every day. Outside WhatsApp's 24-hour window it needs an approved template (set below)." },
  { field: "reports_enabled", key: "reports.enabled", title: "PDF reports", text: "Offer Full statement, Sales list and a menu of reports (stock, debtors, expenses, best sellers) as PDFs, from the summary buttons." },
  { field: "media_enabled", key: "media.enabled", title: "Voice notes, photos and Excel", text: "Understand voice notes, invoice photos and Excel/CSV files that owners send to the assistant." },
] as const;

export function FeaturesCard({ settings, save }: { settings: WaSettingsResponse["settings"]; save: Save }) {
  const tpl = (settings["summary.template"] && typeof settings["summary.template"] === "object" ? settings["summary.template"] : {}) as SummaryTemplate;
  const savedHide = Array.isArray(settings["templates.hide_patterns"]) ? (settings["templates.hide_patterns"] as string[]) : [];
  const requireCode = settings["verification.require_otp"] !== false;
  const [name, setName] = useState(tpl.name ?? "");
  const [language, setLanguage] = useState(tpl.language ?? "en");
  const [inline, setInline] = useState(tpl.inline === true);
  const [hide, setHide] = useState(savedHide.join("\n"));

  // follow the server after a save / refresh
  useEffect(() => { setName(tpl.name ?? ""); setLanguage(tpl.language ?? "en"); setInline(tpl.inline === true); }, [tpl.name, tpl.language, tpl.inline]);
  useEffect(() => { setHide(savedHide.join("\n")); }, [savedHide.join("\n")]);

  const saveTemplate = () => {
    const n = name.trim();
    // an empty object clears it: with no template, owners outside the 24-hour window are skipped
    save.mutate({ summary_template: n ? { name: n, language: language.trim() || "en", inline } : {} });
  };
  const saveHide = () => save.mutate({ templates_hide_patterns: hide.split("\n").map((l) => l.trim()).filter(Boolean) });

  return (
    <Card className="page-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-muted-foreground" />Assistant features</CardTitle>
        <CardDescription>Switch whole features on or off for every owner. Everything here is off until you turn it on.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <span className="text-sm font-medium">Require an SMS code to sign in</span>
            <p className="text-xs text-muted-foreground">
              {requireCode
                ? "ON: an owner whose number is in Pointify must enter a 6-digit code texted to their phone."
                : "OFF: a WhatsApp number that belongs to exactly one Pointify account goes straight to that shop, with no code. Numbers shared by several accounts still need to pick one and prove it."}
            </p>
          </div>
          <Switch
            checked={requireCode}
            disabled={save.isPending}
            onCheckedChange={(v) => {
              if (!v && !window.confirm("Turn the sign-in code OFF? Anyone who controls a registered phone number (including a number that was reassigned or a SIM swap) will see that shop's figures and can do actions from WhatsApp without a code.")) return;
              save.mutate({ verification_require_otp: v });
            }}
            aria-label="Require an SMS code to sign in"
          />
        </div>

        <div className="divide-y border-t pt-4">
          {SWITCHES.map((s) => (
            <div key={s.field} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 space-y-1">
                <span className="text-sm font-medium">{s.title}</span>
                <p className="text-xs text-muted-foreground">{s.text}</p>
              </div>
              <Switch checked={settings[s.key] === true} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ [s.field]: v })} aria-label={`${s.title} enabled`} />
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t pt-4">
          <div>
            <p className="text-sm font-medium">Summary template (for owners outside the 24-hour window)</p>
            <p className="text-xs text-muted-foreground">The name of an approved template from the Templates tab. Leave the name empty to skip those owners.</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="sum-name">Template name</Label>
              <Input id="sum-name" value={name} placeholder="daily_summary_report" onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sum-lang">Language</Label>
              <Input id="sum-lang" value={language} onChange={(e) => setLanguage(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="sum-inline" checked={inline} onCheckedChange={(v) => setInline(v === true)} />
            <Label htmlFor="sum-inline" className="text-sm font-normal">The template puts the day's figures in {"{{2}}"} (otherwise it only says the summary is ready)</Label>
          </div>
          <Button size="sm" disabled={save.isPending} onClick={saveTemplate}>Save template</Button>
        </div>

        <div className="space-y-3 border-t pt-4">
          <div>
            <p className="text-sm font-medium">Hide templates from the Templates list</p>
            <p className="text-xs text-muted-foreground">One name per line; * matches anything (for example prosuite_*). Useful when the WhatsApp account is shared with another product. Hidden templates still exist, they are only left out of the list.</p>
          </div>
          <Textarea rows={5} value={hide} onChange={(e) => setHide(e.target.value)} className="font-mono text-xs" aria-label="Template names to hide" />
          <Button size="sm" disabled={save.isPending} onClick={saveHide}>Save list</Button>
        </div>
      </CardContent>
    </Card>
  );
}
