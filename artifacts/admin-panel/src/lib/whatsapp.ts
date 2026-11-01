import { customFetch, ApiError } from "@workspace/api-client-react";
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

/**
 * Typed helpers for the WhatsApp assistant. The browser calls /api/whatsapp/<area>/...;
 * the admin server forwards that (staff only) to the bot's /admin/<area>/... API.
 */

const BASE = "/api/whatsapp";

// ---- Response types (mirror pointify-whatsapp-bot/docs/openapi.json) ----

export type WaStatus = {
  safeMode: boolean;
  safeModeNumbers: number;
  webhookUrl: string | null;
  leadintelConfigured: boolean;
  pointifyConfigured: boolean;
  botEnabled: boolean;
  llm: { provider: string; model: string | null; keySet: boolean };
  connections: number;
  contacts: number;
  messagesLast24h: number;
};

export type WaConnection = {
  id: number;
  tenantId: string | null;
  connectionId: string;
  phoneNumberId: string | null;
  displayPhoneNumber: string | null;
  status: string;
  source: string;
  botEnabled: boolean;
  webhookUrl: string | null;
  webhookConfigured: boolean;
  updatedAt: string | null;
  createdAt: string | null;
};

export type WaTemplate = {
  id: number;
  name: string;
  language: string;
  category: string | null;
  status: string;
  bodyPreview: string | null;
  components: unknown[] | null;
  variableCount: number;
  rejectedReason?: string | null;
};

export type WaCampaignCounts = { queued: number; sent: number; failed: number; skipped: number };

export type WaCampaign = {
  id: number;
  name: string;
  status: string;
  templateId: number;
  connectionId: number;
  segment: string;
  variableMap: Record<string, string>;
  createdBy: string | null;
  createdAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  counts: WaCampaignCounts;
  delivery?: { delivered: number; read: number; failed: number };
};

export type WaRecipient = {
  adminId: string;
  name: string | null;
  phone: string;
  status: string;
  error: string | null;
  variables: Record<string, string> | null;
  messageId: string | null;
  delivery?: string | null;
};

export type WaCampaignDetail = WaCampaign & { recipients: WaRecipient[] };

export type WaConversation = {
  id: number;
  name: string | null;
  phone: string;
  language: string | null;
  verified: boolean;
  adminName: string | null;
  blocked: boolean;
  lastInboundAt: string | null;
  last: { body: string; direction: string; at: string; status: string | null };
};

export type WaMessage = {
  id: number;
  direction: "in" | "out" | string;
  type: string;
  body: string | null;
  template: string | null;
  status: string | null;
  error: string | null;
  source: string | null;
  at: string;
};

export type WaThread = {
  contact: { id: number; name: string | null; phone: string; verified: boolean; adminName: string | null; windowOpen: boolean };
  data: WaMessage[];
};

export type WaPricing = Record<string, { in?: number; out?: number }>;

export type WaSettingsResponse = {
  settings: {
    "bot.enabled"?: boolean;
    "llm.provider"?: string;
    "llm.model.openai"?: string;
    "llm.model.gemini"?: string;
    "llm.max_tokens"?: number;
    "llm.daily_budget_usd"?: number;
    "verification.days"?: number;
    "llm.pricing"?: WaPricing;
    [key: string]: unknown;
  };
  keysSet: Record<string, boolean>;
  providers: string[];
  actionCatalog?: { name: string; risk: string; ownerOnly: boolean; description: string }[];
};

export type WaModel = { id: string; name?: string; pricing?: { in?: number; out?: number } | null; [key: string]: unknown };

// ---- Errors ----

/** Turn any bot/proxy error ({detail: string | {error,message,leadintel} | validation list} or {message}) into readable text. */
export function waErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const data = err.data as { detail?: unknown; message?: unknown } | string | null;
    if (data && typeof data === "object") {
      const d = data.detail;
      if (typeof d === "string") return d;
      if (Array.isArray(d)) {
        return d
          .map((e: { loc?: unknown[]; msg?: string }) => {
            const field = Array.isArray(e.loc) ? e.loc.filter((p) => p !== "body").join(".") : "";
            return field ? `${field}: ${e.msg}` : String(e.msg ?? "invalid value");
          })
          .join("; ");
      }
      if (d && typeof d === "object") {
        const { error, message } = d as { error?: string; message?: string };
        if (error && message) return `${message} (${error})`;
        if (message || error) return String(message ?? error);
      }
      if (typeof data.message === "string") return data.message;
    }
    return `Request failed (HTTP ${err.status})`;
  }
  return err instanceof Error ? err.message : "Something went wrong";
}

/** Status code of a failed request, if any. */
export function waErrorStatus(err: unknown): number | undefined {
  return err instanceof ApiError ? err.status : undefined;
}

// ---- Fetch + hooks ----

export function waFetch<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  return customFetch<T>(`${BASE}${path}`, {
    method,
    responseType: "json",
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export const waKey = (path: string): QueryKey => ["whatsapp", path];

export function useWaQuery<T>(
  path: string,
  opts: { refetchInterval?: number | false | ((data: T | undefined) => number | false); enabled?: boolean } = {},
) {
  const { refetchInterval, enabled } = opts;
  return useQuery<T>({
    queryKey: waKey(path),
    queryFn: () => waFetch<T>(path),
    enabled,
    refetchInterval: typeof refetchInterval === "function" ? (q) => refetchInterval(q.state.data) : refetchInterval,
  });
}

/**
 * Mutation that toasts failures and invalidates every whatsapp query on success
 * (simple and safe: the data sets are small).
 */
export function useWaMutation<TVars, TRes = unknown>(
  run: (vars: TVars) => Promise<TRes>,
  opts: { success?: string | ((res: TRes) => string); onSuccess?: (res: TRes, vars: TVars) => void; errorTitle?: string; quiet?: boolean } = {},
) {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation<TRes, unknown, TVars>({
    mutationFn: run,
    onSuccess: (res, vars) => {
      qc.invalidateQueries({ queryKey: ["whatsapp"] });
      if (opts.success) toast({ title: typeof opts.success === "function" ? opts.success(res) : opts.success });
      opts.onSuccess?.(res, vars);
    },
    onError: (err) => {
      if (opts.quiet) return; // the caller reports the error itself
      toast({ title: opts.errorTitle ?? "Request failed", description: waErrorMessage(err), variant: "destructive" });
    },
  });
}

export const VARIABLE_SOURCES = [
  { value: "name", label: "Full name" },
  { value: "first_name", label: "First name" },
  { value: "shop", label: "First shop name" },
  { value: "shops", label: "All shop names" },
  { value: "subscription_status", label: "Subscription status" },
  { value: "subscription_end", label: "Subscription end date" },
  { value: "package", label: "Package" },
] as const;

/** Substitute {{1}}, {{2}}... in a template body. */
export function fillTemplate(body: string | null | undefined, vars: Record<string, string> | null | undefined): string {
  return (body ?? "").replace(/\{\{\s*(\d+)\s*\}\}/g, (m, n) => (vars && vars[n] !== undefined ? vars[n] : m));
}
